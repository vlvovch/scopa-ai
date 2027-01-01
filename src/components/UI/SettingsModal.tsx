// Step 10.2: Settings Modal Component

import { useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { keepOnMainThread } from './mainThreadMotion';
import { OPPONENT_VOICES, TABLE_CLOTHS, VIEW_3D_QUALITIES, type GameSettings, type DeckType, type TableStyle, type TableView } from '../../hooks/useSettings';
import { validateGeminiKey, validateOpenAIKey, validateClaudeKey, validateOpenRouterKey, type ValidationStatus } from '../../ai/validateApiKey';
import { assetUrl } from '../../assetUrl';
import { clearApiKeyCaches } from '../../ai/apiKeyCaches';
import { MAIN_SITE_URL } from '../../platform/links';
import { aiDataConsentDate, revokeAIDataConsent } from '../../ai/consent';
import type { OpenRouterLogin } from '../../hooks/useOpenRouterLogin';
import { useLanguage } from '../../i18n/LanguageContext';
import type { Language } from '../../i18n/LanguageContext';
import styles from './SettingsModal.module.css';

const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: 'en', label: '🇬🇧 English' },
  { value: 'it', label: '🇮🇹 Italiano' },
];

const DECK_OPTIONS: { value: DeckType; label: string }[] = [
  { value: 'napoletane', label: 'Napoletane' },
  { value: 'siciliane', label: 'Siciliane' },
  { value: 'sarde', label: 'Sarde' },
  { value: 'piacentine', label: 'Piacentine' },
  { value: 'bergamasche', label: 'Bergamasche' },
  { value: 'romagnole', label: 'Romagnole' },
];

const TABLE_STYLE_OPTIONS: TableStyle[] = ['green', 'tablecloth'];

const PRESET_SCORES = [11, 16, 21] as const;

// The BYOK providers: each has a key field, a validity flag and a checker.
type ApiKeyField = 'geminiApiKey' | 'openaiApiKey' | 'claudeApiKey' | 'openrouterApiKey';
type ApiKeyProviderId = 'gemini' | 'openai' | 'claude' | 'openrouter';
const API_KEY_PROVIDER: Record<ApiKeyField, ApiKeyProviderId> = {
  geminiApiKey: 'gemini',
  openaiApiKey: 'openai',
  claudeApiKey: 'claude',
  openrouterApiKey: 'openrouter',
};
const KEY_VALIDITY_FIELD: Record<
  ApiKeyProviderId,
  'geminiKeyValid' | 'openaiKeyValid' | 'claudeKeyValid' | 'openrouterKeyValid'
> = {
  gemini: 'geminiKeyValid',
  openai: 'openaiKeyValid',
  claude: 'claudeKeyValid',
  openrouter: 'openrouterKeyValid',
};
const KEY_VALIDATORS: Record<ApiKeyProviderId, (key: string) => Promise<{ valid: boolean; error?: string }>> = {
  gemini: validateGeminiKey,
  openai: validateOpenAIKey,
  claude: validateClaudeKey,
  openrouter: validateOpenRouterKey,
};

// Text Size slider stops (multiplier applied to the root font via
// --font-scale). 1.2 (Normal) is the default.
const FONT_SIZE_STEPS = [
  { value: 1.0, labelKey: 'sizeSmall' },
  { value: 1.2, labelKey: 'sizeNormal' },
  { value: 1.4, labelKey: 'sizeLarge' },
  { value: 1.6, labelKey: 'sizeXLarge' },
] as const;

/** Closest slider index for a stored fontScale (robust to legacy values). */
function fontSizeIndex(scale: number | undefined): number {
  const s = scale ?? 1.2;
  let best = 0;
  let bestDelta = Infinity;
  FONT_SIZE_STEPS.forEach((step, i) => {
    const d = Math.abs(step.value - s);
    if (d < bestDelta) {
      bestDelta = d;
      best = i;
    }
  });
  return best;
}

import { GameSwitcher } from './GameSwitcher';
import { TableViewToggle } from './TableViewToggle';
import { HAS_TABLE_3D, IS_NATIVE_BUILD } from '../../platform/native';
import { hasMotor, tryFeeling } from '../../platform/vibration';
import { useBackButton } from '../../platform/backButton';
import type { GameId } from '../../games/gameSelection';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSetting: <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => void;
  onResetSettings: () => void;
  /** Which game's settings are being shown. Controls the "Default ..."
   *  section (Target Score for Scopa vs First To for Briscola) and which
   *  game-specific sections are visible. Defaults to 'scopa'. */
  game?: 'scopa' | 'briscola';
  /** Runtime Scopa ⇄ Briscola switch. Undefined = unavailable (itch builds);
   *  the "Game" row is then hidden. The modal closes itself first so the
   *  app's leave-game confirmation (if a game is in progress) is visible. */
  onSwitchGame?: (game: GameId) => void;
  /** The 3D table is the one shown: not so after a failure, whatever the setting says. */
  shows3D: boolean;
  /** "Sign in with OpenRouter" (PKCE); undefined hides the button. */
  openrouterLogin?: OpenRouterLogin;
}

const PRESET_BEST_OF = [1, 2, 3] as const;

// Session storage key for API key warning dismissal
const API_KEY_WARNING_KEY = 'scopa-api-key-warning-shown';

// Check if running in itch.io mode (API keys disabled)
const ITCH_MODE = import.meta.env.VITE_ITCH_MODE === 'true';

export function SettingsModal({
  isOpen,
  onClose,
  settings,
  onUpdateSetting,
  onResetSettings,
  game = 'scopa',
  onSwitchGame,
  shows3D,
  openrouterLogin,
}: SettingsModalProps) {
  const { language, setLanguage, t } = useLanguage();
  // The AI data notice's remembered answer, read on every render (one storage
  // read); a reset bumps the counter only to render again.
  const [, bumpConsentVersion] = useState(0);
  const consentDate = aiDataConsentDate();
  // Track if warning popup should be shown
  const [showApiKeyWarning, setShowApiKeyWarning] = useState(false);
  // Track if deck selector modal should be shown
  const [showDeckSelector, setShowDeckSelector] = useState(false);
  const [pendingKeyUpdate, setPendingKeyUpdate] = useState<{
    key: ApiKeyField;
    value: string;
  } | null>(null);

  // Validation status for each provider
  const [geminiStatus, setGeminiStatus] = useState<ValidationStatus>('idle');
  const [openaiStatus, setOpenaiStatus] = useState<ValidationStatus>('idle');
  const [claudeStatus, setClaudeStatus] = useState<ValidationStatus>('idle');
  const [openrouterStatus, setOpenrouterStatus] = useState<ValidationStatus>('idle');

  // Some switches change the height of what is above them: the table's row is
  // higher in 3D, and what it says about the voices depends on the sound. Scroll by
  // as much, so that the switch stays under the finger.
  const viewRow = useRef<HTMLDivElement>(null);
  const soundRow = useRef<HTMLDivElement>(null);
  const keepInPlace = (row: HTMLDivElement, change: () => void) => {
    const { top } = row.getBoundingClientRect();
    flushSync(change);
    row.parentElement!.scrollTop += row.getBoundingClientRect().top - top;
  };
  const chooseView = (view: TableView) => keepInPlace(viewRow.current!, () => onUpdateSetting('tableView', view));

  // Validate API key and save validity status to settings
  const validateKey = useCallback(async (
    provider: ApiKeyProviderId,
    key: string
  ) => {
    const validityKey = KEY_VALIDITY_FIELD[provider];
    const setStatus = {
      gemini: setGeminiStatus,
      openai: setOpenaiStatus,
      claude: setClaudeStatus,
      openrouter: setOpenrouterStatus,
    }[provider];

    if (!key) {
      setStatus('idle');
      // Mark as invalid when key is empty
      onUpdateSetting(validityKey, false);
      return;
    }

    setStatus('validating');

    const result = await KEY_VALIDATORS[provider](key);
    const isValid = result.valid;
    setStatus(isValid ? 'valid' : 'invalid');
    // Save validity status to settings
    onUpdateSetting(validityKey, isValid);
  }, [onUpdateSetting]);

  // Validate keys when modal opens or keys change (with debounce)
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      if (settings.geminiApiKey) validateKey('gemini', settings.geminiApiKey);
      if (settings.openaiApiKey) validateKey('openai', settings.openaiApiKey);
      if (settings.claudeApiKey) validateKey('claude', settings.claudeApiKey);
      if (settings.openrouterApiKey) validateKey('openrouter', settings.openrouterApiKey);
    }, 500);

    return () => clearTimeout(timer);
  }, [isOpen, settings.geminiApiKey, settings.openaiApiKey, settings.claudeApiKey, settings.openrouterApiKey, validateKey]);

  // Reset validation status when modal closes
  useEffect(() => {
    if (!isOpen) {
      setGeminiStatus('idle');
      setOpenaiStatus('idle');
      setClaudeStatus('idle');
      setOpenrouterStatus('idle');
    }
  }, [isOpen]);

  // Check if warning was already shown this session
  const wasWarningShown = () => {
    try {
      return sessionStorage.getItem(API_KEY_WARNING_KEY) === 'true';
    } catch {
      return false;
    }
  };
  const markWarningShown = () => {
    try {
      sessionStorage.setItem(API_KEY_WARNING_KEY, 'true');
    } catch {
      // storage denied: the notice simply shows again next time
    }
  };

  // Clear AI caches for a specific provider (call when key changes).
  // Both Scopa and Briscola maintain their own per-(model, useThinking)
  // bot caches — clearing only Scopa's would leave Briscola holding an
  // instance built with the stale (or missing) key. Every loaded bot
  // module registers its clearer in src/ai/apiKeyCaches.ts (a game that
  // has not been loaded yet has nothing to clear).
  const clearCacheForProvider = useCallback((key: ApiKeyField) => {
    clearApiKeyCaches(API_KEY_PROVIDER[key]);
  }, []);

  // Handle API key input - show warning on first input if not shown before
  const handleApiKeyChange = (
    key: ApiKeyField,
    value: string
  ) => {
    // Clear cache when key changes (so new key is used on next AI request)
    clearCacheForProvider(key);

    // Mark the key as invalid until validation completes
    const validityKey = KEY_VALIDITY_FIELD[API_KEY_PROVIDER[key]];
    onUpdateSetting(validityKey, false);

    // If clearing the key, just do it
    if (value === '') {
      onUpdateSetting(key, value);
      return;
    }

    // If warning was already shown this session, just update
    if (wasWarningShown()) {
      onUpdateSetting(key, value);
      return;
    }

    // Show warning and store pending update
    setPendingKeyUpdate({ key, value });
    setShowApiKeyWarning(true);
  };

  // Handle warning confirmation
  const handleWarningConfirm = () => {
    markWarningShown();
    if (pendingKeyUpdate) {
      onUpdateSetting(pendingKeyUpdate.key, pendingKeyUpdate.value);
    }
    setShowApiKeyWarning(false);
    setPendingKeyUpdate(null);
  };

  // Handle warning cancel
  const handleWarningCancel = () => {
    setShowApiKeyWarning(false);
    setPendingKeyUpdate(null);
  };

  // Render validation status indicator
  const renderValidationStatus = (status: ValidationStatus, hasKey: boolean) => {
    if (!hasKey) return null;

    switch (status) {
      case 'validating':
        return <span className={`${styles.apiKeyStatus} ${styles.validating}`}>{t.settings.keyChecking}</span>;
      case 'valid':
        return <span className={`${styles.apiKeyStatus} ${styles.valid}`}>{t.settings.keyValid}</span>;
      case 'invalid':
        return <span className={`${styles.apiKeyStatus} ${styles.invalid}`}>{t.settings.keyInvalid}</span>;
      default:
        return <span className={`${styles.apiKeyStatus} ${styles.configured}`}>{t.settings.keyConfigured}</span>;
    }
  };

  useBackButton(isOpen, onClose);
  useBackButton(showDeckSelector, () => setShowDeckSelector(false));
  useBackButton(showApiKeyWarning, handleWarningCancel);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="settings"
          className={styles.overlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onUpdate={keepOnMainThread}
          onClick={onClose}
        >
          <motion.div
            className={styles.modal}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onUpdate={keepOnMainThread}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className={styles.title}>{t.settings.title}</h2>

            {onSwitchGame && (
              <div className={styles.setting}>
                <label className={styles.label}>{t.settings.game}</label>
                <div>
                  <GameSwitcher
                    value={game}
                    onChange={(target) => {
                      onClose();
                      onSwitchGame(target);
                    }}
                  />
                </div>
                <p className={styles.settingHint}>{t.settings.gameSwitchHint}</p>
              </div>
            )}

            {game === 'briscola' ? (
              <div className={styles.setting}>
                <label className={styles.label}>{t.settings.defaultFirstTo}</label>
                <div className={styles.options}>
                  {PRESET_BEST_OF.map((n) => (
                    <button
                      key={n}
                      className={`${styles.option} ${settings.defaultBestOf === n ? styles.selected : ''}`}
                      onClick={() => onUpdateSetting('defaultBestOf', n)}
                    >
                      {n}
                    </button>
                  ))}
                  <input
                    type="number"
                    min="1"
                    max="99"
                    className={`${styles.customInput} ${!(PRESET_BEST_OF as readonly number[]).includes(settings.defaultBestOf) ? styles.selected : ''}`}
                    value={settings.defaultBestOf}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val) && val >= 1) onUpdateSetting('defaultBestOf', val);
                    }}
                    title={t.settings.customBestOf}
                  />
                </div>
              </div>
            ) : (
              <div className={styles.setting}>
                <label className={styles.label}>{t.settings.defaultTargetScore}</label>
                <div className={styles.options}>
                  {PRESET_SCORES.map((score) => (
                    <button
                      key={score}
                      className={`${styles.option} ${settings.defaultTargetScore === score ? styles.selected : ''}`}
                      onClick={() => onUpdateSetting('defaultTargetScore', score)}
                    >
                      {score}
                    </button>
                  ))}
                  <input
                    type="number"
                    min="1"
                    max="999"
                    className={`${styles.customInput} ${!PRESET_SCORES.includes(settings.defaultTargetScore as 11 | 16 | 21) ? styles.selected : ''}`}
                    value={settings.defaultTargetScore}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val) && val >= 1) {
                        onUpdateSetting('defaultTargetScore', val);
                      }
                    }}
                    title={t.settings.customTargetScore}
                  />
                </div>
              </div>
            )}

            <div className={styles.setting}>
              <label className={styles.label}>{t.settings.animationSpeed}</label>
              <div className={styles.options}>
                {(['instant', 'fast', 'normal', 'slow'] as const).map((speed) => (
                  <button
                    key={speed}
                    className={`${styles.option} ${settings.animationSpeed === speed ? styles.selected : ''}`}
                    onClick={() => onUpdateSetting('animationSpeed', speed)}
                    title={speed === 'instant' ? t.settings.instantHint : undefined}
                  >
                    {speed === 'instant'
                      ? '⚡'
                      : speed === 'fast'
                        ? t.settings.speedFast
                        : speed === 'normal'
                          ? t.settings.speedNormal
                          : t.settings.speedSlow}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.setting}>
              <label className={styles.label}>{t.settings.textSize}</label>
              <div className={styles.fontSizeRow}>
                <input
                  type="range"
                  min={0}
                  max={FONT_SIZE_STEPS.length - 1}
                  step={1}
                  value={fontSizeIndex(settings.fontScale)}
                  onChange={(e) =>
                    onUpdateSetting(
                      'fontScale',
                      FONT_SIZE_STEPS[Number(e.target.value)].value
                    )
                  }
                  className={styles.fontSlider}
                  aria-label={t.settings.textSize}
                />
                <div className={styles.sliderTicks}>
                  {FONT_SIZE_STEPS.map((s, i) => (
                    <span
                      key={s.value}
                      className={
                        i === fontSizeIndex(settings.fontScale)
                          ? styles.sliderTickActive
                          : ''
                      }
                    >
                      {t.settings[s.labelKey]}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className={styles.setting}>
              <label className={styles.label}>{t.settings.language}</label>
              <div className={styles.options}>
                {LANGUAGE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    className={`${styles.option} ${language === option.value ? styles.selected : ''}`}
                    onClick={() => setLanguage(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.setting}>
              <label className={styles.label}>{t.settings.cardDeck}</label>
              <button
                className={styles.deckSelectorButton}
                onClick={() => setShowDeckSelector(true)}
              >
                <img
                  src={assetUrl(`/cards/${settings.deck}/coins-1.webp`)}
                  alt={settings.deck}
                  className={styles.deckPreviewThumb}
                />
                <span>{DECK_OPTIONS.find(d => d.value === settings.deck)?.label}</span>
              </button>
            </div>

            <div className={styles.setting}>
              <label className={styles.label}>{t.settings.tableStyle}</label>
              {!shows3D ? (
                <div className={styles.tableStyleOptions}>
                  {TABLE_STYLE_OPTIONS.map((option) => (
                    <button
                      key={option}
                      className={`${styles.tableStyleOption} ${settings.tableStyle === option ? styles.tableStyleSelected : ''}`}
                      onClick={() => onUpdateSetting('tableStyle', option)}
                    >
                      <div className={`${styles.tableStylePreview} ${styles[`tablePreview${option.charAt(0).toUpperCase() + option.slice(1)}`]}`} />
                      <span>{option === 'green' ? t.settings.tableGreen : t.settings.tableTablecloth}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div role="group" aria-label={t.settings.tableStyle} className={styles.clothOptions}>
                  {TABLE_CLOTHS.map((cloth) => (
                    <button
                      key={cloth}
                      type="button"
                      className={`${styles.tableStyleOption} ${styles.clothOption} ${settings.tableCloth === cloth ? styles.tableStyleSelected : ''}`}
                      aria-pressed={settings.tableCloth === cloth}
                      data-cloth={cloth}
                      onClick={() => onUpdateSetting('tableCloth', cloth)}
                    >
                      <span className={styles.clothSwatch} />
                      {t.table3d.cloths[cloth]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {HAS_TABLE_3D && <div ref={viewRow} className={styles.setting}>
              <div className={styles.toggleRow}>
                <label className={styles.label}>{t.table3d.view}</label>
                <TableViewToggle value={settings.tableView} onChange={chooseView} />
              </div>
              {settings.tableView === '3d' && (
                <>
                  <div className={`${styles.toggleRow} ${styles.choiceRow}`}>
                    <span className={styles.toggleLabel}>{t.table3d.quality}</span>
                    <div className={styles.compactOptions}>
                      {VIEW_3D_QUALITIES.map((quality) => (
                        <button
                          key={quality}
                          className={`${styles.option} ${settings.view3dQuality === quality ? styles.selected : ''}`}
                          onClick={() => onUpdateSetting('view3dQuality', quality)}
                        >
                          {t.table3d.qualities[quality]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className={styles.settingHint}>{t.table3d.qualityHint}</p>
                  <div className={`${styles.toggleRow} ${styles.choiceRow}`}>
                    <span className={styles.toggleLabel}>{t.table3d.voices}</span>
                    <div role="group" aria-label={t.table3d.voices} className={styles.compactOptions}>
                      {OPPONENT_VOICES.map((voice) => (
                        <button
                          key={voice}
                          type="button"
                          className={`${styles.option} ${settings.opponentVoice === voice ? styles.selected : ''}`}
                          aria-pressed={settings.opponentVoice === voice}
                          onClick={() => onUpdateSetting('opponentVoice', voice)}
                        >
                          {t.table3d.voiceOptions[voice]}
                        </button>
                      ))}
                    </div>
                  </div>
                  {!settings.soundEnabled && <p className={styles.settingHint}>{t.table3d.voicesNeedSound}</p>}
                  {/* Without spoken words there is a bubble anyway */}
                  {settings.soundEnabled && settings.opponentVoice === 'speech' && (
                    <>
                      <div className={styles.toggleRow}>
                        <span className={styles.toggleLabel}>{t.table3d.bubbles}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={settings.speechBubbles}
                          aria-label={t.table3d.bubbles}
                          className={`${styles.toggle} ${settings.speechBubbles ? styles.on : ''}`}
                          onClick={() => onUpdateSetting('speechBubbles', !settings.speechBubbles)}
                        >
                          <span className={styles.toggleKnob} />
                        </button>
                      </div>
                      <p className={styles.settingHint}>{t.table3d.bubblesHint}</p>
                    </>
                  )}
                  <div className={styles.toggleRow}>
                    <span className={styles.toggleLabel}>{t.table3d.music}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.tableMusic}
                      aria-label={t.table3d.music}
                      className={`${styles.toggle} ${settings.tableMusic ? styles.on : ''}`}
                      onClick={() => onUpdateSetting('tableMusic', !settings.tableMusic)}
                    >
                      <span className={styles.toggleKnob} />
                    </button>
                  </div>
                  {!settings.soundEnabled && <p className={styles.settingHint}>{t.table3d.musicNeedsSound}</p>}
                </>
              )}
            </div>}

            {/* Watch Mode: auto-advance rounds when both players are bots. */}
            <div className={styles.setting}>
              <label className={styles.label}>{t.settings.watchMode}</label>
              <div className={styles.toggleRow}>
                <span className={styles.toggleLabel}>{t.settings.autoAdvance}</span>
                <button
                  className={`${styles.toggle} ${settings.autoAdvanceSpectator ? styles.on : ''}`}
                  onClick={() => onUpdateSetting('autoAdvanceSpectator', !settings.autoAdvanceSpectator)}
                  title={settings.autoAdvanceSpectator ? t.settings.autoAdvanceOn : t.settings.autoAdvanceOff}
                >
                  <span className={styles.toggleKnob} />
                </button>
              </div>
              <p className={styles.settingHint}>
                {settings.autoAdvanceSpectator
                  ? t.settings.autoAdvanceOnHint
                  : t.settings.autoAdvanceOffHint}
              </p>
            </div>

            <div ref={soundRow} className={styles.setting}>
              <label className={styles.label}>{t.settings.sound}</label>
              <div className={styles.toggleRow}>
                <span className={styles.toggleLabel}>{t.settings.soundEffects}</span>
                <button
                  className={`${styles.toggle} ${settings.soundEnabled ? styles.on : ''}`}
                  onClick={() => keepInPlace(soundRow.current!, () => onUpdateSetting('soundEnabled', !settings.soundEnabled))}
                  title={settings.soundEnabled ? t.settings.soundOn : t.settings.soundOff}
                >
                  <span className={styles.toggleKnob} />
                </button>
              </div>
              {IS_NATIVE_BUILD && hasMotor() && (
                <>
                  <div className={styles.toggleRow}>
                    <span className={styles.toggleLabel}>{t.settings.vibration}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.vibration}
                      aria-label={t.settings.vibration}
                      className={`${styles.toggle} ${settings.vibration ? styles.on : ''}`}
                      onClick={() => {
                        if (!settings.vibration) tryFeeling('strong');
                        onUpdateSetting('vibration', !settings.vibration);
                      }}
                    >
                      <span className={styles.toggleKnob} />
                    </button>
                  </div>
                  <p className={styles.settingHint}>{t.settings.vibrationHint}</p>
                </>
              )}
            </div>

            <div className={styles.setting}>
              <label className={styles.label}>{t.settings.display}</label>
              <div className={styles.toggleRow}>
                <span className={styles.toggleLabel}>{t.settings.showPileStats}</span>
                <button
                  className={`${styles.toggle} ${settings.showPileStats ? styles.on : ''}`}
                  onClick={() => onUpdateSetting('showPileStats', !settings.showPileStats)}
                  title={settings.showPileStats ? t.settings.pileStatsOn : t.settings.pileStatsOff}
                >
                  <span className={styles.toggleKnob} />
                </button>
              </div>
              <p className={styles.settingHint}>
                {settings.showPileStats
                  ? game === 'briscola'
                    ? t.settings.pileStatsHintBriscola
                    : t.settings.pileStatsHintScopa
                  : t.settings.pileStatsHintOff}
              </p>

              {(game === 'briscola' || game === 'scopa') && (
                <>
                  <div className={styles.toggleRow}>
                    <span className={styles.toggleLabel}>{t.settings.winOdds}</span>
                    <button
                      className={`${styles.toggle} ${settings.showWinOdds ? styles.on : ''}`}
                      onClick={() => onUpdateSetting('showWinOdds', !settings.showWinOdds)}
                      title={settings.showWinOdds ? t.settings.winOddsOn : t.settings.winOddsOff}
                    >
                      <span className={styles.toggleKnob} />
                    </button>
                  </div>
                  <p className={styles.settingHint}>
                    {settings.showWinOdds
                      ? t.settings.winOddsOnHint(game === 'briscola' ? 'Esperto' : 'Expert')
                      : t.settings.winOddsOffHint}
                  </p>

                  {settings.showWinOdds && (
                    <div
                      style={{
                        marginTop: '0.5rem',
                        paddingLeft: '0.85rem',
                        borderLeft: '2px solid var(--color-accent)',
                        opacity: 0.95,
                      }}
                    >
                      <div className={styles.toggleRow}>
                        <span className={styles.toggleLabel}>
                          {t.settings.perCardOdds}
                        </span>
                        <button
                          className={`${styles.toggle} ${settings.showWinOddsPerCard ? styles.on : ''}`}
                          onClick={() =>
                            onUpdateSetting(
                              'showWinOddsPerCard',
                              !settings.showWinOddsPerCard
                            )
                          }
                          title={
                            settings.showWinOddsPerCard
                              ? t.settings.perCardOddsOn
                              : t.settings.perCardOddsOff
                          }
                        >
                          <span className={styles.toggleKnob} />
                        </button>
                      </div>
                      <p className={styles.settingHint}>
                        {settings.showWinOddsPerCard
                          ? game === 'briscola'
                            ? t.settings.perCardOddsHintBriscola
                            : t.settings.perCardOddsHintScopa
                          : t.settings.perCardOddsHintOff}
                      </p>

                      {game === 'scopa' && (
                        <>
                          <div className={styles.toggleRow}>
                            <span className={styles.toggleLabel}>
                              {t.settings.deepSearch}
                            </span>
                            <button
                              className={`${styles.toggle} ${settings.winOddsDeep ? styles.on : ''}`}
                              onClick={() =>
                                onUpdateSetting(
                                  'winOddsDeep',
                                  !settings.winOddsDeep
                                )
                              }
                              title={
                                settings.winOddsDeep
                                  ? t.settings.deepSearchOn
                                  : t.settings.deepSearchOff
                              }
                            >
                              <span className={styles.toggleKnob} />
                            </button>
                          </div>
                          <p className={styles.settingHint}>
                            {settings.winOddsDeep
                              ? t.settings.deepSearchOnHint
                              : t.settings.deepSearchOffHint}
                          </p>
                        </>
                      )}

                      {/* NOTE: deliberately NOT styles.setting / styles.options.
                          The stylesheet has `.setting:has(.options)
                          { flex-direction: row }` and :has() matches ANY
                          ancestor — using .options here would flip the whole
                          parent Display setting into a row (broken columnar
                          layout). Plain elements + inline flex keep it scoped. */}
                      <div style={{ marginTop: '0.6rem' }}>
                        <label className={styles.label}>{t.settings.simulations}</label>
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '0.4rem',
                            alignItems: 'center',
                            marginTop: '0.35rem',
                          }}
                        >
                          {[100, 300, 600, 1000].map((n) => (
                            <button
                              key={n}
                              className={`${styles.option} ${settings.winOddsSamples === n ? styles.selected : ''}`}
                              onClick={() => onUpdateSetting('winOddsSamples', n)}
                            >
                              {n}
                            </button>
                          ))}
                          <input
                            type="number"
                            min="20"
                            max="5000"
                            step="50"
                            className={`${styles.customInput} ${![100, 300, 600, 1000].includes(settings.winOddsSamples) ? styles.selected : ''}`}
                            value={settings.winOddsSamples}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              if (!isNaN(val)) {
                                onUpdateSetting(
                                  'winOddsSamples',
                                  Math.max(20, Math.min(5000, val))
                                );
                              }
                            }}
                            title={t.settings.simulationsTitle}
                          />
                        </div>
                        <p className={styles.settingHint}>
                          {t.settings.simulationsHint}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* API Keys — shared by both games (one settings object); on iOS
                they live in the Keychain (src/platform/storage.ts). */}
            <h3 className={styles.sectionTitle}>{t.settings.apiKeysTitle}</h3>

            {ITCH_MODE ? (
              <div className={styles.itchModeNotice}>
                <p>{t.settings.itchDisabled}</p>
                <p>
                  {t.settings.itchVisitMain}
                </p>
                <a
                  href={MAIN_SITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.itchModeLink}
                >
                  {MAIN_SITE_URL}
                </a>
              </div>
            ) : (
              <>
                <div className={styles.apiKeyGroup}>
                  <label className={styles.apiKeyLabel}>
                    OpenRouter
                    {renderValidationStatus(openrouterStatus, !!settings.openrouterApiKey)}
                  </label>
                  {openrouterLogin?.available && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
                      <button
                        type="button"
                        className={styles.resetButton}
                        onClick={openrouterLogin.start}
                        disabled={openrouterLogin.status === 'redirecting' || openrouterLogin.status === 'exchanging'}
                      >
                        {t.settings.openrouterSignIn}
                      </button>
                      <span className={styles.settingHint} style={{ margin: 0 }} data-openrouter-login={openrouterLogin.status}>
                        {openrouterLogin.status === 'redirecting'
                          ? t.settings.openrouterOpening
                          : openrouterLogin.status === 'exchanging'
                            ? t.settings.openrouterConnecting
                            : openrouterLogin.status === 'connected'
                              ? t.settings.openrouterConnected
                              : openrouterLogin.status === 'error'
                                ? t.settings.openrouterConnectFailed(openrouterLogin.error ?? '')
                                : t.settings.openrouterSignInHint}
                      </span>
                    </div>
                  )}
                  <input
                    type="password"
                    className={`${styles.apiKeyInput} ${openrouterStatus === 'invalid' ? styles.inputInvalid : ''}`}
                    placeholder={t.settings.enterApiKey('OpenRouter')}
                    value={settings.openrouterApiKey}
                    onChange={(e) => handleApiKeyChange('openrouterApiKey', e.target.value)}
                  />
                  <p className={styles.settingHint}>{t.settings.openrouterHint}</p>
                </div>

                <p className={styles.settingHint} style={{ marginTop: '0.9rem' }}>{t.settings.vendorKeysCaption}</p>

                <div className={styles.apiKeyGroup}>
                  <label className={styles.apiKeyLabel}>
                    Gemini
                    {renderValidationStatus(geminiStatus, !!settings.geminiApiKey)}
                  </label>
                  <input
                    type="password"
                    className={`${styles.apiKeyInput} ${geminiStatus === 'invalid' ? styles.inputInvalid : ''}`}
                    placeholder={t.settings.enterApiKey('Gemini')}
                    value={settings.geminiApiKey}
                    onChange={(e) => handleApiKeyChange('geminiApiKey', e.target.value)}
                  />
                </div>

                <div className={styles.apiKeyGroup}>
                  <label className={styles.apiKeyLabel}>
                    OpenAI
                    {renderValidationStatus(openaiStatus, !!settings.openaiApiKey)}
                  </label>
                  <input
                    type="password"
                    className={`${styles.apiKeyInput} ${openaiStatus === 'invalid' ? styles.inputInvalid : ''}`}
                    placeholder={t.settings.enterApiKey('OpenAI')}
                    value={settings.openaiApiKey}
                    onChange={(e) => handleApiKeyChange('openaiApiKey', e.target.value)}
                  />
                </div>

                <div className={styles.apiKeyGroup}>
                  <label className={styles.apiKeyLabel}>
                    Claude
                    {renderValidationStatus(claudeStatus, !!settings.claudeApiKey)}
                  </label>
                  <input
                    type="password"
                    className={`${styles.apiKeyInput} ${claudeStatus === 'invalid' ? styles.inputInvalid : ''}`}
                    placeholder={t.settings.enterApiKey('Claude')}
                    value={settings.claudeApiKey}
                    onChange={(e) => handleApiKeyChange('claudeApiKey', e.target.value)}
                  />
                </div>

                <p className={styles.apiKeyHint}>
                  {t.settings.apiKeyHint}
                </p>
              </>
            )}

            {/* The AI data notice (src/ai/consent.ts): its state, and a way to see it again */}
            <h3 className={styles.sectionTitle}>{t.settings.aiConsentTitle}</h3>
            <p className={styles.settingHint}>
              {consentDate ? t.settings.aiConsentGranted(consentDate.getTime() > 0 ? consentDate.toLocaleDateString(language === 'it' ? 'it-IT' : 'en-US') : '?') : t.settings.aiConsentNotGranted}
            </p>
            {consentDate && (
              <button
                type="button"
                className={styles.resetButton}
                onClick={() => { revokeAIDataConsent(); bumpConsentVersion((v) => v + 1); }}
              >
                {t.settings.aiConsentReset}
              </button>
            )}

            <div className={styles.actions}>
              <button className={styles.resetButton} onClick={onResetSettings}>
                {t.settings.resetDefaults}
              </button>
              <button className={styles.closeButton} onClick={onClose}>
                {t.common.close}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* API Key Security Warning Popup */}
      {showApiKeyWarning && (
        <motion.div
          key="api-warning"
          className={styles.warningOverlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onUpdate={keepOnMainThread}
          onClick={handleWarningCancel}
        >
          <motion.div
            className={styles.warningModal}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onUpdate={keepOnMainThread}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className={styles.warningTitle}>{t.settings.warningTitle}</h3>
            <div className={styles.warningContent}>
              <p>{t.settings.warningIntro}</p>
              <ul>
                <li>{t.settings.warningStoredPrefix}<strong>{t.settings.warningStoredStrong}</strong></li>
                <li>{t.settings.warningNoServer}</li>
                <li>{t.settings.warningDirect}</li>
                <li>{t.settings.warningCaution}</li>
                <li>{t.settings.warningLimits}</li>
              </ul>
            </div>
            <div className={styles.warningActions}>
              <button className={styles.warningCancel} onClick={handleWarningCancel}>
                {t.common.cancel}
              </button>
              <button className={styles.warningConfirm} onClick={handleWarningConfirm}>
                {t.settings.warningUnderstand}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {showDeckSelector && (
        <motion.div
          key="deck-selector"
          className={styles.deckSelectorOverlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onUpdate={keepOnMainThread}
          onClick={() => setShowDeckSelector(false)}
        >
          <motion.div
            className={styles.deckSelectorModal}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onUpdate={keepOnMainThread}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className={styles.deckSelectorTitle}>{t.settings.selectCardDeck}</h3>
            <div className={styles.deckGrid}>
              {DECK_OPTIONS.map((deck) => (
                <button
                  key={deck.value}
                  className={`${styles.deckOption} ${settings.deck === deck.value ? styles.deckSelected : ''}`}
                  onClick={() => {
                    onUpdateSetting('deck', deck.value);
                    setShowDeckSelector(false);
                  }}
                >
                  <img
                    src={assetUrl(`/cards/${deck.value}/coins-1.webp`)}
                    alt={deck.label}
                    className={styles.deckPreview}
                  />
                  <span className={styles.deckLabel}>{deck.label}</span>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
