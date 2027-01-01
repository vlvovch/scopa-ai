// Step 10.1: Settings Hook with localStorage persistence

import { useState, useEffect, useCallback } from 'react';
import type { ExtendedAIType } from '../games/scopa/ai';
import type { BriscolaOpponentName } from '../games/briscola/StartScreen';
import { isAppleTouchDevice, isPhone } from '../platform/device';
import { HAS_TABLE_3D } from '../platform/native';
import { storage } from '../platform/storage';

export type DeckType = 'napoletane' | 'siciliane' | 'sarde' | 'piacentine' | 'bergamasche' | 'romagnole';
export type TableStyle = 'green' | 'tablecloth';
export type AnimationSpeed = 'instant' | 'fast' | 'normal' | 'slow';
/** '2d' = the classic table; '3d' = the opponent across a real table (src/table3d/). */
export type TableView = '2d' | '3d';
/** Rendering effort of the 3D table; 'auto' follows the device. */
export type View3dQuality = 'auto' | 'low' | 'medium' | 'high';

/** The cloth on the 3D table; 'place' = the one that belongs to the place. */
export type TableCloth = 'place' | 'green' | 'wine' | 'night' | 'redCheck' | 'blueCheck' | 'lemon';

/** What is heard of the 3D table's opponents: their lines spoken, a murmur without words, or nothing. */
export type OpponentVoice = 'speech' | 'murmur' | 'off';

export const TABLE_VIEWS: readonly TableView[] = HAS_TABLE_3D ? ['2d', '3d'] : ['2d'];
export const TABLE_CLOTHS: readonly TableCloth[] = ['place', 'green', 'wine', 'night', 'redCheck', 'blueCheck', 'lemon'];
/** Not 'high' on a phone: about 400 MB for the graphics alone, for a difference hardly seen at that size. */
export const VIEW_3D_QUALITIES: readonly View3dQuality[] = isPhone() ? ['auto', 'low', 'medium'] : ['auto', 'low', 'medium', 'high'];
export const OPPONENT_VOICES: readonly OpponentVoice[] = ['speech', 'murmur', 'off'];

/** Multiplier applied to all timer-driven animation durations.
 *  'instant' collapses everything to a tiny delay; 'normal' is baseline. */
export const SPEED_MULTIPLIER: Record<AnimationSpeed, number> = {
  instant: 0.02,
  fast: 0.5,
  normal: 1,
  slow: 1.6,
};

export interface GameSettings {
  /** Default target score for new Scopa games (minimum 1) */
  defaultTargetScore: number;
  /** Default "Best Of" for new Briscola matches */
  defaultBestOf: number;
  /** Animation speed: 'instant' | 'fast' | 'normal' | 'slow' */
  animationSpeed: AnimationSpeed;
  /** Whether to show card values in corners */
  showCardValues: boolean;
  /** CPU AI type (Scopa) */
  cpuAI: ExtendedAIType;
  /** The opponent in Briscola, a language model too (the name is from when it could only be a CPU bot) */
  briscolaCpuBot: BriscolaOpponentName;
  /** The two players of Briscola's watch mode (Scopa's have a storage key of their own) */
  briscolaWatch1: BriscolaOpponentName;
  briscolaWatch2: BriscolaOpponentName;
  /** Briscola's language models: one chat for the round, or everything in each request (in Scopa this is part of the opponent's name). Not for the Free AI, whose proxy only chats. */
  briscolaConversationMode: 'multiturn' | 'singleturn';
  /** Card deck style */
  deck: DeckType;
  /** Table background style */
  tableStyle: TableStyle;
  /** Which way to look at the table (both games) */
  tableView: TableView;
  /** Rendering quality of the 3D table */
  view3dQuality: View3dQuality;
  /** The cloth on the 3D table (tableStyle belongs to the classic one) */
  tableCloth: TableCloth;
  /** The voices of the 3D table's opponents (soundEnabled off silences them too) */
  opponentVoice: OpponentVoice;
  /** Music in the background of the 3D table (soundEnabled off silences it too) */
  tableMusic: boolean;
  /** Their speech bubbles also while the voice is heard; without a voice there always is one */
  speechBubbles: boolean;
  /** Gemini model to use (when cpuAI is 'gemini' or 'gemini-singleturn') */
  geminiModel: string;
  /** OpenAI model to use (when cpuAI is 'openai' or 'openai-singleturn') */
  openaiModel: string;
  /** Claude model to use (when cpuAI is 'claude' or 'claude-singleturn') */
  claudeModel: string;
  /** OpenRouter model id, e.g. "openai/gpt-5-mini" (when cpuAI is 'openrouter' or 'openrouter-singleturn') */
  openrouterModel: string;
  /** Enable extended thinking for LLM AI (Claude, Gemini) */
  useThinking: boolean;
  /** 3-state thinking knob; useThinking stays the derived on/off. */
  thinkingLevel: 'off' | 'medium' | 'high';
  /** Auto-advance rounds in spectator mode (show summary for 2 seconds then continue) */
  autoAdvanceSpectator: boolean;
  /** Enable sound effects */
  soundEnabled: boolean;
  /** Cards, scopas and a match won are felt in the hand (the packaged apps, on phones that can: src/platform/vibration.ts) */
  vibration: boolean;
  /** User-provided Gemini API key (BYOK) */
  geminiApiKey: string;
  /** User-provided OpenAI API key (BYOK) */
  openaiApiKey: string;
  /** User-provided Claude API key (BYOK) */
  claudeApiKey: string;
  /** User-provided OpenRouter API key (BYOK; one key for many vendors' models) */
  openrouterApiKey: string;
  /** Whether the Gemini API key has been validated as working */
  geminiKeyValid: boolean;
  /** Whether the OpenAI API key has been validated as working */
  openaiKeyValid: boolean;
  /** Whether the Claude API key has been validated as working */
  claudeKeyValid: boolean;
  /** Whether the OpenRouter API key has been validated as working */
  openrouterKeyValid: boolean;
  /** Whether to show pile stats (coins count, sette bello, scopas) */
  showPileStats: boolean;
  /** Accessibility: multiplier applied to the root font size so all
   *  rem-based UI text scales up/down. Slider stops: 1.0 Small /
   *  1.2 Normal (default) / 1.4 Large / 1.6 XLarge. Cards (vw/vh based)
   *  are intentionally unaffected. */
  fontScale: number;
  /** Scopa & Briscola analysis: show live win-odds (Expert/Esperto
   *  self-play estimate). Off by default; single-player Play mode only
   *  (never multiplayer / spectator). */
  showWinOdds: boolean;
  /** Scopa & Briscola analysis: also show per-card odds (Scopa: the
   *  best move's % under each card + every option in the capture
   *  chooser). Only meaningful when showWinOdds is on. */
  showWinOddsPerCard: boolean;
  /** Scopa & Briscola analysis: number of determinizations the
   *  win-odds engine simulates. Higher = tighter confidence interval
   *  but slower to settle. Default 300. */
  winOddsSamples: number;
  /** Scopa-only: use the deeper (1-ply alpha-beta) playout policy
   *  mid-round (~3-5× slower per ply, materially stronger). The
   *  perfect-information endgame is always exact regardless. */
  winOddsDeep: boolean;
  /** The shape these settings were saved with; loadSettings brings older
   *  ones up to date once (migrateStoredSettings). */
  settingsVersion: number;
}

const STORAGE_KEY = 'scopa-settings';

/** Bumped when stored settings need a one-off migration on load:
 *  1 (implicit) up to 2026-09-19, 2 moves the former default models. */
const SETTINGS_VERSION = 2;

export const DEFAULT_SETTINGS: GameSettings = {
  defaultTargetScore: 11,
  defaultBestOf: 1,
  animationSpeed: 'normal',
  showCardValues: true,
  cpuAI: 'heuristic',
  briscolaCpuBot: 'heuristic',
  briscolaWatch1: 'heuristic',
  briscolaWatch2: 'expert',
  briscolaConversationMode: 'multiturn',
  deck: 'napoletane',
  tableStyle: 'green',
  // The 3D test version (.env.3d) opens in 3D
  tableView: import.meta.env.VITE_TABLE_VIEW === '3d' ? '3d' : '2d',
  view3dQuality: 'auto',
  tableCloth: 'place',
  opponentVoice: 'speech',
  tableMusic: true,
  // An iPhone or iPad on silent plays no voice, and no page can tell
  speechBubbles: isAppleTouchDevice(),
  // Defaults: the newest Flash, Sonnet 5, and for OpenAI and OpenRouter
  // GPT-6.2 Sol (since 2026-12-31: the strongest model measured, level with
  // Esperto in Scopa, about 25 cents a game with the player's key;
  // docs/decision-models.md). Players who saved settings keep their model.
  geminiModel: 'gemini-3.8-flash',
  openaiModel: 'gpt-6.2-sol',
  claudeModel: 'claude-sonnet-5',
  openrouterModel: 'openai/gpt-6.2-sol',
  useThinking: true,
  // Balanced by default (2026-09): deep thinking doubled the wait per move
  // and the cost without changing the moves in the benchmark positions.
  thinkingLevel: 'medium',
  autoAdvanceSpectator: true,
  soundEnabled: true,
  vibration: true,
  geminiApiKey: '',
  openaiApiKey: '',
  claudeApiKey: '',
  openrouterApiKey: '',
  geminiKeyValid: false,
  openaiKeyValid: false,
  claudeKeyValid: false,
  openrouterKeyValid: false,
  showPileStats: true,
  fontScale: 1.2,
  showWinOdds: false,
  showWinOddsPerCard: true,
  winOddsSamples: 300,
  winOddsDeep: false,
  settingsVersion: SETTINGS_VERSION,
};

/** Everybody who can play Briscola. A Record, so that the compiler asks for a new one here too. */
const BRISCOLA_OPPONENTS: Record<BriscolaOpponentName, true> = {
  random: true, heuristic: true, expert: true, 'gemini-free': true, gemini: true, openai: true, claude: true, openrouter: true, apple: true,
};

/** Former default models, mapped to the current default of the same
 *  provider: an install still on one of them was never a deliberate
 *  choice for most players, so it follows the default; any other saved
 *  model is left alone. Applied once (settings version 2), so one of
 *  these picked deliberately afterwards stays. */
const FORMER_DEFAULT_MODELS: Record<'geminiModel' | 'openaiModel' | 'openrouterModel', Record<string, string>> = {
  geminiModel: { 'gemini-3.5-flash': DEFAULT_SETTINGS.geminiModel },
  // Pinned to the default of that time, GPT-5.6 Luna: the default became
  // Sol on 2026-12-31 at about ten times the price, which a saved setting
  // follows only by the player's choice
  openaiModel: { 'gpt-5-mini': 'gpt-5.6-luna' },
  openrouterModel: { 'openai/gpt-5-mini': 'openai/gpt-5.6-luna' },
};

/** Stored settings (any age) brought up to the current shape. Exported for tests. */
export function migrateStoredSettings(parsed: Record<string, unknown>): GameSettings {
  const merged: GameSettings = { ...DEFAULT_SETTINGS, ...(parsed as Partial<GameSettings>) };
  const savedVersion = typeof parsed.settingsVersion === 'number' ? parsed.settingsVersion : 1;
  // Migrate pre-knob installs: the boolean was the only control.
  if (!('thinkingLevel' in parsed)) {
    merged.thinkingLevel = merged.useThinking ? 'high' : 'off';
  }
  if (savedVersion < 2) {
    for (const key of Object.keys(FORMER_DEFAULT_MODELS) as Array<keyof typeof FORMER_DEFAULT_MODELS>) {
      const saved = parsed[key];
      if (typeof saved === 'string' && FORMER_DEFAULT_MODELS[key][saved]) merged[key] = FORMER_DEFAULT_MODELS[key][saved];
    }
  }
  // A value this version does not know (written by a later one, or damaged) or this device does not offer
  // must not leave the game without a table to draw, or without an opponent.
  if (!TABLE_VIEWS.includes(merged.tableView)) merged.tableView = DEFAULT_SETTINGS.tableView;
  if (!VIEW_3D_QUALITIES.includes(merged.view3dQuality)) merged.view3dQuality = DEFAULT_SETTINGS.view3dQuality;
  if (!TABLE_CLOTHS.includes(merged.tableCloth)) merged.tableCloth = DEFAULT_SETTINGS.tableCloth;
  if (!OPPONENT_VOICES.includes(merged.opponentVoice)) merged.opponentVoice = DEFAULT_SETTINGS.opponentVoice;
  for (const seat of ['briscolaCpuBot', 'briscolaWatch1', 'briscolaWatch2'] as const) {
    if (!Object.keys(BRISCOLA_OPPONENTS).includes(merged[seat])) merged[seat] = DEFAULT_SETTINGS[seat];
  }
  if (merged.briscolaConversationMode !== 'singleturn') merged.briscolaConversationMode = 'multiturn';
  if (typeof merged.tableMusic !== 'boolean') merged.tableMusic = DEFAULT_SETTINGS.tableMusic;
  if (typeof merged.vibration !== 'boolean') merged.vibration = DEFAULT_SETTINGS.vibration;
  if (typeof merged.speechBubbles !== 'boolean') merged.speechBubbles = DEFAULT_SETTINGS.speechBubbles;
  merged.settingsVersion = SETTINGS_VERSION;
  return merged;
}

/** The view asked for by `?table=3d` / `?table=2d`, or null. Exported for tests. */
export function tableViewFromSearch(search: string): TableView | null {
  const asked = new URLSearchParams(search).get('table')?.toLowerCase();
  return TABLE_VIEWS.find((view) => view === asked) ?? null;
}

function loadSettings(): GameSettings {
  try {
    const stored = storage.get(STORAGE_KEY);
    if (stored) {
      return migrateStoredSettings(JSON.parse(stored) as Record<string, unknown>);
    }
  } catch (e) {
    console.warn('Failed to load settings from localStorage:', e);
  }
  return DEFAULT_SETTINGS;
}

/**
 * Get Gemini API key: user-provided (localStorage) > env var
 */
export function getGeminiApiKey(): string | null {
  const settings = loadSettings();
  if (settings.geminiApiKey) {
    return settings.geminiApiKey;
  }
  return import.meta.env.VITE_GEMINI_API_KEY || null;
}

/**
 * Check if Gemini API key is valid (user key must be validated, env key assumed valid)
 */
export function isGeminiKeyValid(settings: GameSettings = loadSettings()): boolean {
  // User-provided key requires validation
  if (settings.geminiApiKey) {
    return settings.geminiKeyValid;
  }
  // Env var key is assumed valid if present
  return !!import.meta.env.VITE_GEMINI_API_KEY;
}

/**
 * Get OpenAI API key: user-provided (localStorage) > env var
 */
export function getOpenAIApiKey(): string | null {
  const settings = loadSettings();
  if (settings.openaiApiKey) {
    return settings.openaiApiKey;
  }
  return import.meta.env.VITE_OPENAI_API_KEY || null;
}

/**
 * Check if OpenAI API key is valid (user key must be validated, env key assumed valid)
 */
export function isOpenAIKeyValid(settings: GameSettings = loadSettings()): boolean {
  // User-provided key requires validation
  if (settings.openaiApiKey) {
    return settings.openaiKeyValid;
  }
  // Env var key is assumed valid if present
  return !!import.meta.env.VITE_OPENAI_API_KEY;
}

/**
 * Get Claude API key: user-provided (localStorage) > env var
 */
export function getClaudeApiKey(): string | null {
  const settings = loadSettings();
  if (settings.claudeApiKey) {
    return settings.claudeApiKey;
  }
  return import.meta.env.VITE_CLAUDE_API_KEY || null;
}

/**
 * Check if Claude API key is valid (user key must be validated, env key assumed valid)
 */
export function isClaudeKeyValid(settings: GameSettings = loadSettings()): boolean {
  // User-provided key requires validation
  if (settings.claudeApiKey) {
    return settings.claudeKeyValid;
  }
  // Env var key is assumed valid if present
  return !!import.meta.env.VITE_CLAUDE_API_KEY;
}

/**
 * Get OpenRouter API key: user-provided (localStorage) > env var
 */
export function getOpenRouterApiKey(): string | null {
  const settings = loadSettings();
  if (settings.openrouterApiKey) {
    return settings.openrouterApiKey;
  }
  return import.meta.env.VITE_OPENROUTER_API_KEY || null;
}

/**
 * Check if OpenRouter API key is valid (user key must be validated, env key assumed valid)
 */
export function isOpenRouterKeyValid(settings: GameSettings = loadSettings()): boolean {
  // User-provided key requires validation
  if (settings.openrouterApiKey) {
    return settings.openrouterKeyValid;
  }
  // Env var key is assumed valid if present
  return !!import.meta.env.VITE_OPENROUTER_API_KEY;
}

/**
 * What is saved. The 3D test version shares its storage with the live site,
 * and opens in 3D by itself: that must not become the player's choice there.
 * Exported for tests.
 */
export function settingsToStore(settings: GameSettings, defaultView: TableView = DEFAULT_SETTINGS.tableView): Partial<GameSettings> {
  if (defaultView === '2d' || settings.tableView !== defaultView) return settings;
  const chosen: Partial<GameSettings> = { ...settings };
  delete chosen.tableView;
  return chosen;
}

function saveSettings(settings: GameSettings): void {
  try {
    storage.set(STORAGE_KEY, JSON.stringify(settingsToStore(settings)));
  } catch (e) {
    console.warn('Failed to save settings to localStorage:', e);
  }
}

// Read when the page loads: the shell cleans the address bar before a lazily
// loaded game gets to look at it. Used once, by the first game that mounts.
let askedTableView = typeof window === 'undefined' ? null : tableViewFromSearch(window.location.search);

export function useSettings() {
  const [settings, setSettings] = useState<GameSettings>(() => {
    const loaded = loadSettings();
    return askedTableView ? { ...loaded, tableView: askedTableView } : loaded;
  });

  // A `?table=` link chooses the view once: the choice is saved like any
  // other, and the parameter goes, so a later choice survives a reload.
  useEffect(() => {
    askedTableView = null;
    if (tableViewFromSearch(window.location.search) === null) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('table');
    window.history.replaceState(window.history.state, '', url);
  }, []);

  // Save to localStorage whenever settings change
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Apply the accessibility font scale to the document root so all
  // rem-based text resizes. (index.html sets it pre-paint from the same
  // stored value to avoid a flash; this keeps it live on change.)
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--font-scale',
      String(settings.fontScale ?? 1)
    );
  }, [settings.fontScale]);

  const updateSetting = useCallback(<K extends keyof GameSettings>(
    key: K,
    value: GameSettings[K]
  ) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return {
    settings,
    updateSetting,
    resetSettings,
  };
}
