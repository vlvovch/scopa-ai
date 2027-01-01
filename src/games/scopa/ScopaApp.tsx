import { useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useGame, clearPersistedGame } from './hooks/useGame';
import { useSettings, type TableView } from '../../hooks/useSettings';
import { useSound } from '../../hooks/useSound';
import { useStats, gameOutcome } from '../../hooks/useStats';
import { useMultiplayer } from '../../hooks/useMultiplayer';
import { GameLayout } from '../../components/Layout/GameLayout';
import { PlayerHand } from '../../components/Table/PlayerHand';
import { TableCards } from '../../components/Table/TableCards';
import { deckSide, useTightLeftColumn } from '../../components/Table/deckSide';
import { CapturedPile } from '../../components/Table/CapturedPile';
import { ScoreBoard } from '../../components/UI/ScoreBoard';
import { StartScreen, type StartMode } from '../../components/UI/StartScreen';
import { RoundEndScreen } from '../../components/UI/RoundEndScreen';
import { GameEndScreen } from '../../components/UI/GameEndScreen';
import { ScopaCelebration } from '../../components/UI/ScopaCelebration';
import { SetteBelloCelebration } from '../../components/UI/SetteBelloCelebration';
import { SettingsModal } from '../../components/UI/SettingsModal';
import { useOpenRouterLogin } from '../../hooks/useOpenRouterLogin';
import { StatsModal, type StatsModalOpponent, type StatsModalGame } from '../../components/UI/StatsModal';
import { AIPlayerLabel, getAIDisplayNameText } from '../../components/UI/AIPlayerLabel';
import { ConfirmDialog } from '../../components/UI/ConfirmDialog';
import { RulesModal } from '../../components/UI/RulesModal';
import { GameControls } from '../../components/UI/GameControls';
import { CpuCardAnimation } from '../../components/UI/CpuCardAnimation';
import { DealingAnimation, type DealMode } from '../../components/UI/DealingAnimation';
import { CaptureChoiceModal } from '../../components/UI/CaptureChoiceModal';
import { CapturedCardsModal } from '../../components/UI/CapturedCardsModal';
import { MultiplayerLobby } from '../../components/UI/MultiplayerLobby';
import { WaitingForOpponent } from '../../components/UI/WaitingForOpponent';
import { OpponentDisconnected } from '../../components/UI/OpponentDisconnected';
import { RestartOverlay } from '../../components/UI/RestartOverlay';
import { TurnTimer } from '../../components/UI/TurnTimer';
import { DeckProvider } from '../../contexts/DeckContext';
import { trackGameStarted, trackGameCompleted } from '../../analytics/events';
import { useT } from '../../i18n/LanguageContext';
import { setAiThinkingLevel } from '../../ai/effort';
import { DEFAULT_GAME, GAME_NAMES, gameFromRoomCode, gameHomePath, type GameId } from '../gameSelection';
import { replacesSeat, storedRoom } from '../../multiplayer/storedSeat';
import type { GameAppProps } from '../gameLoaders';
import { getValidMoves } from './rules';
import { getAppleAI, isAppleAvailable, isOnDeviceAIType, cancelOnDeviceRequests, prewarmAppleAI } from './ai';
import { useKeepAwake } from '../../hooks/useKeepAwake';
import { useUpdateReload } from '../../hooks/useUpdateReload';
import { AI_PLAYERS, getGeminiAI, getGeminiSingleTurnAI, isAsyncAI, isGeminiAIType, isGeminiFreeAIType, isOpenAIAIType, isClaudeAIType, getGeminiTokenStats, getGeminiTokenDelta, resetGeminiTokenStats, startGeminiRound, endGeminiRound, getGeminiSingleTurnTokenStats, getGeminiSingleTurnTokenDelta, resetGeminiSingleTurnTokenStats, startGeminiSingleTurnRound, endGeminiSingleTurnRound, getOpenAI, getOpenAITokenStats, getOpenAITokenDelta, resetOpenAITokenStats, startOpenAIRound, endOpenAIRound, getOpenAISingleTurnAI, getOpenAISingleTurnTokenStats, getOpenAISingleTurnTokenDelta, resetOpenAISingleTurnTokenStats, startOpenAISingleTurnRound, endOpenAISingleTurnRound, getClaudeAI, getClaudeTokenStats, getClaudeTokenDelta, resetClaudeTokenStats, startClaudeRound, endClaudeRound, getClaudeSingleTurnAI, getClaudeSingleTurnTokenStats, getClaudeSingleTurnTokenDelta, resetClaudeSingleTurnTokenStats, startClaudeSingleTurnRound, endClaudeSingleTurnRound, isOpenRouterAIType, getOpenRouterAI, getOpenRouterTokenStats, getOpenRouterTokenDelta, resetOpenRouterTokenStats, startOpenRouterRound, endOpenRouterRound, cancelOpenRouterRequests, getGeminiFreeAI, getGeminiFreeTokenStats, getGeminiFreeTokenDelta, resetGeminiFreeTokenStats, startGeminiFreeRound, endGeminiFreeRound, newGeminiFreeGame, RateLimitError } from './ai';
import type { ExtendedAIType, LLMAIContext, AnyAIPlayer, GeminiTokenStats, GeminiTokenDelta, OpenAITokenStats, OpenAITokenDelta, ClaudeTokenStats, ClaudeTokenDelta } from './ai';
import { openRouterModelDisplayName } from '../../ai/openrouterProvider';
import { TokenStatsDisplay } from '../../components/UI/TokenStatsDisplay';
import { ThinkingBubble } from '../../components/UI/ThinkingBubble';
import { ReasoningModal, type LastMoveData } from '../../components/UI/ReasoningModal';
import { ScopaOnlineTable3D, ScopaTable3D } from '../../table3d/ui/ScopaTable3D';
import { DealingTimer } from '../../table3d/ui/DealingTimer';
import { Table3DNotice } from '../../table3d/ui/Table3DNotice';
import { useLatest } from '../../table3d/ui/useLatest';
import { useOnlineLastMove } from '../../table3d/ui/useOnlineLastMove';
import { usePreparedTable } from '../../table3d/ui/usePreparedTable';
import { useTable3D } from '../../table3d/ui/useTable3D';
import type { PanInfo } from 'framer-motion';
import type { Card, Move, PlayerId, GameState, RoundHistoryEntry } from './types';
import { useGameWorker, type CPUType } from './hooks/useGameWorker';
import { useWinOdds } from './hooks/useWinOdds';
import { selectExpertMoveWithState } from './ai/expert';
import { moveKey } from './ai/winOdds';
import type { ScopaWinOddsView, WinOdds } from './ai/winOdds';
import { WinOddsPanel } from '../../components/Analysis/WinOddsPanel';
import type { ReactNode } from 'react';
import { invitePath, isInvitePath } from '../../platform/sitePath';
import { storage } from '../../platform/storage';
import { noteGameFinished } from '../../platform/review';
import { FREE_AI_MODEL } from '../../ai/freeAI';

// Storage keys for persistence
const SPECTATOR_AIS_KEY = 'scopa-spectator-ais';
const SPECTATOR_MODELS_KEY = 'scopa-spectator-models';

/**
 * Load spectator AI settings from localStorage
 */
function loadSpectatorAIs(): { player1: ExtendedAIType; player2: ExtendedAIType } {
  try {
    const saved = storage.get(SPECTATOR_AIS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed.player1 === 'string' && typeof parsed.player2 === 'string') {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to load spectator AI settings:', e);
  }
  return { player1: 'heuristic', player2: 'random' };
}

/**
 * Load spectator model settings from localStorage
 */
function loadSpectatorModels(): { player1: string; player2: string } {
  try {
    const saved = storage.get(SPECTATOR_MODELS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed.player1 === 'string' && typeof parsed.player2 === 'string') {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to load spectator model settings:', e);
  }
  return { player1: 'gemini-3.8-flash', player2: 'gemini-3.8-flash' };
}

// Session storage key (must match useMultiplayer.ts)
const MP_SESSION_KEY = 'scopa-mp-session';
// Where the URL goes when Scopa leaves a multiplayer room: "/" on the Scopa
// site, "/scopa" when Scopa is the switched-to game on the Briscola site.
const HOME_PATH = gameHomePath('scopa');

/** The room in which this player's seat is kept, if any. */
const storedMpRoom = () => storedRoom('scopa');

// Check for join code from URL on initial load
// Only clear session if joining a DIFFERENT room than the stored session
// Note: URL cleanup is done via useEffect to avoid side effects in useState initializer
function getInitialJoinCode(): string | undefined {
  let joinCode: string | undefined;

  const params = new URLSearchParams(window.location.search);
  const joinFromParam = params.get('join');
  if (joinFromParam) {
    joinCode = joinFromParam.toUpperCase();
  } else {
    const pathMatch = window.location.pathname.match(/^\/join\/([A-Z0-9-]+)$/i);
    if (pathMatch) {
      joinCode = pathMatch[1].toUpperCase();
    }
  }

  if (joinCode) {
    // Check if we have a stored session for this room - if so, let auto-reconnect work
    try {
      const stored = storage.get(MP_SESSION_KEY);
      if (stored) {
        const session = JSON.parse(stored);
        // Only clear if it's a DIFFERENT room
        if (session.roomCode !== joinCode) {
          storage.remove(MP_SESSION_KEY);
        }
        // If same room, keep session for reconnect
      }
    } catch {
      // localStorage error - clear to be safe
      try { storage.remove(MP_SESSION_KEY); } catch { /* ignore */ }
    }
    return joinCode;
  }

  return undefined;
}

/**
 * Drop point in viewport/visual space (to compare against
 * getBoundingClientRect). In desktop-site mode App's transformPagePoint
 * divides pointer coords by --dmode-scale, so info.point is in the
 * zoomed-out local space; getBoundingClientRect stays in zoomed/visual
 * space, so we multiply back. No-op for normal users.
 */
function dropPoint(info: { point: { x: number; y: number } }): { x: number; y: number } {
  const html = document.documentElement;
  if (html.classList.contains('dmode')) {
    const scale =
      parseFloat(getComputedStyle(html).getPropertyValue('--dmode-scale')) || 1;
    return { x: info.point.x * scale, y: info.point.y * scale };
  }
  return { x: info.point.x, y: info.point.y };
}

function ScopaApp({ onSwitchGame, pendingInvite, onInviteHandled }: GameAppProps) {
  const { state, startGame, playCard, endRound, nextRound, showGameEnd, resetGame } = useGame();
  const { settings, updateSetting, resetSettings } = useSettings();
  // The deck sits on the dealer's side of the table, except in windows
  // whose left column has no room for it (deckSide.ts)
  const tightLeftColumn = useTightLeftColumn(settings.fontScale);
  const t = useT();

  // Publish the thinking depth to the module-level registry the LLM bots read
  // at request time. Briscola sets the same registry from its own knob, so
  // each game re-asserts its level on mount and neither leaks into the other.
  useEffect(() => {
    setAiThinkingLevel(settings.thinkingLevel);
  }, [settings.thinkingLevel]);

  // Apply table style class to body element
  useEffect(() => {
    const body = document.body;
    // Remove any existing table style classes
    body.classList.remove('table-green', 'table-tablecloth');
    // Add the current table style class
    if (settings.tableStyle !== 'green') {
      body.classList.add(`table-${settings.tableStyle}`);
    }
  }, [settings.tableStyle]);

  const { play: playSound, resume: resumeAudio } = useSound({
    enabled: settings.soundEnabled,
  });
  const {
    recordGame,
    getOpponentStats,
    getGamesAgainst,
    getAllDisplayOpponents,
    clearStats,
  } = useStats();

  // Adapt Scopa's per-opponent stats to the generic StatsModal shape.
  const statsModalOpponents: StatsModalOpponent[] = useMemo(() => {
    return getAllDisplayOpponents().map((o) => {
      const s = getOpponentStats(o.type, o.model);
      return {
        key: `${o.type}:${o.model ?? ''}`,
        label: (
          <AIPlayerLabel
            aiType={o.type}
            model={o.model}
            showModeIndicator={false}
          />
        ),
        summary: {
          gamesPlayed: s.gamesPlayed,
          wins: s.wins,
          losses: s.losses,
          ties: s.ties,
          winRate: s.winRate,
        },
      };
    });
  }, [getAllDisplayOpponents, getOpponentStats]);

  const getStatsModalGames = useCallback(
    (key: string): StatsModalGame[] => {
      const [type, model] = key.split(':');
      const games = getGamesAgainst(
        type as ExtendedAIType,
        model ? model : undefined
      );
      return games.map((g) => {
        const indicator =
          g.isMultiTurn !== undefined
            ? {
                text: `${g.isMultiTurn ? '💬' : '1️⃣'}${g.useThinking ? '🧠' : ''}`,
                title: `${g.isMultiTurn ? 'Multi-turn' : 'Single-turn'}${g.useThinking ? ' + Thinking' : ''}`,
              }
            : undefined;
        return {
          id: g.id,
          timestamp: g.timestamp,
          playerScore: g.playerScore,
          opponentScore: g.opponentScore,
          outcome: gameOutcome(g),
          modeIndicator: indicator,
        };
      });
    },
    [getGamesAgainst]
  );

  // Multiplayer state
  const multiplayer = useMultiplayer();
  const [isMultiplayerMode, setIsMultiplayerMode] = useState(false);
  const [initialJoinCode, setInitialJoinCode] = useState(getInitialJoinCode);
  // With an invitation a session still kept here is for that very room: the
  // hook returns to it by itself
  const [hadSession] = useState(() => storedMpRoom() !== null);
  const [multiplayerRoundHistory, setMultiplayerRoundHistory] = useState<RoundHistoryEntry[]>([]);

  // Keep URL in sync with multiplayer room state
  // Show /join/CODE when in a room, clear when leaving
  useEffect(() => {
    if (multiplayer.roomCode) {
      // In a room - show the join URL so it can be shared
      if (!isInvitePath(multiplayer.roomCode)) {
        window.history.replaceState({}, '', invitePath(multiplayer.roomCode));
      }
    } else if (initialJoinCode === undefined) {
      // Not in a room - clear the join URL if present. While an invitation
      // is still open in the lobby (initialJoinCode set, not yet joined)
      // the URL must keep naming it: a refresh re-resolves the game from
      // the URL, and the invite — not a remembered other-game preference —
      // is what should win. The lobby's Back handler clears the code and
      // scrubs the URL explicitly when the user leaves.
      if (window.location.pathname.startsWith('/join/') || window.location.search.includes('join=')) {
        window.history.replaceState({}, '', HOME_PATH);
      }
    }
  }, [multiplayer.roomCode, initialJoinCode]);

  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [selectedTableCards, setSelectedTableCards] = useState<Card[]>([]);
  const [scopaCelebration, setScopaCelebration] = useState<{ show: boolean; player: PlayerId; playerName?: string }>({
    show: false,
    player: 'human',
  });
  const [setteBelloCelebration, setSetteBelloCelebration] = useState<{ show: boolean; player: PlayerId; playerName?: string }>({
    show: false,
    player: 'human',
  });
  // Track if any celebration animation is active (including exit animation)
  // This prevents user input during the full celebration cycle
  const [celebrationActive, setCelebrationActive] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // "Sign in with OpenRouter": on the callback page load the new key is
  // stored like a pasted one and Settings opens to show it.
  const openrouterLogin = useOpenRouterLogin({
    onKey: (key, valid) => {
      updateSetting('openrouterApiKey', key);
      updateSetting('openrouterKeyValid', valid);
    },
    onConnected: () => setShowSettings(true),
  });
  const [showStats, setShowStats] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showCapturedCards, setShowCapturedCards] = useState(false);
  // Multiplayer captured-pile review: which seat's pile is open (host opt-in).
  const [mpOpenPile, setMpOpenPile] = useState<'self' | 'opponent' | null>(null);
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  // Runtime game switch awaiting the leave-game confirmation (target game).
  const [confirmSwitchGame, setConfirmSwitchGame] = useState<GameId | null>(null);
  // Invitation (room code) awaiting the leave-game confirmation.
  const [confirmInvite, setConfirmInvite] = useState<string | null>(null);

  // Spectator mode: track which hands are shown face-up (toggled by clicking)
  const [spectatorHandsVisible, setSpectatorHandsVisible] = useState<{ cpu: boolean; human: boolean }>({
    cpu: false,
    human: false,
  });

  // AI last move data (for reasoning modal)
  const [lastMoveData, setLastMoveData] = useState<{ cpu: LastMoveData | null; human: LastMoveData | null }>({
    cpu: null,
    human: null,
  });

  // Reasoning modal state (locked = clicked/paused, preview = hover)
  const [reasoningModal, setReasoningModal] = useState<{ isOpen: boolean; player: PlayerId | null; locked: boolean }>({
    isOpen: false,
    player: null,
    locked: false,
  });

  // Capture choice modal state (shown when multiple capture options exist)
  const [captureChoiceModal, setCaptureChoiceModal] = useState<{
    isOpen: boolean;
    playedCard: Card | null;
    captureOptions: Move[];
  }>({ isOpen: false, playedCard: null, captureOptions: [] });

  // Spectator mode state (persisted to localStorage)
  const [spectatorAIs, setSpectatorAIs] = useState<{ player1: ExtendedAIType; player2: ExtendedAIType }>(loadSpectatorAIs);
  // Separate model selection for spectator mode (each player can have different model)
  const [spectatorModels, setSpectatorModels] = useState<{ player1: string; player2: string }>(loadSpectatorModels);
  const [isSpectatorPaused, setIsSpectatorPaused] = useState(false);
  // Track pause state before settings opened (to restore on close)
  const pausedBeforeSettings = useRef(false);

  // Web Worker for background simulation (runs when tab is hidden)
  // Only used when both spectator AIs are sync (random, heuristic, expert)
  const isSyncAI = useCallback((aiType: ExtendedAIType): aiType is CPUType => {
    return aiType === 'random' || aiType === 'heuristic' || aiType === 'expert';
  }, []);

  const canUseWorker = isSyncAI(spectatorAIs.player1) && isSyncAI(spectatorAIs.player2);

  // Track if we're using worker mode for background simulation
  const [useWorkerMode, setUseWorkerMode] = useState(false);
  // Store final game state from worker (persists after worker stops)
  const [workerFinalState, setWorkerFinalState] = useState<GameState | null>(null);

  const {
    gameState: workerGameState,
    isRunning: workerIsRunning,
    isPaused: workerIsPaused,
    startSimulation,
    stopSimulation,
    pauseSimulation,
    resumeSimulation,
  } = useGameWorker({
    onGameEnd: (finalState) => {
      // Store the final state so it persists for the game end screen
      setWorkerFinalState(finalState);
    },
    onError: (message) => {
      console.error('Worker error:', message);
      setUseWorkerMode(false);
      setWorkerFinalState(null);
    },
  });

  // Use worker state when in worker mode, otherwise use local state
  // Prioritize workerFinalState (for game end screen) over workerGameState (live updates)
  const activeState: GameState = useWorkerMode
    ? (workerFinalState || workerGameState || state)
    : state;

  // The other view of the table. While it is on, turnMs() replaces the timings
  // of the 2D animations; it is null in 2D, where they stay as they are.
  // Online the speed setting does not count, as in 2D: a player whose turns
  // ran faster would answer while the other one still watches the last move.
  const table3dSpeed = multiplayer.gameState ? 'normal' : settings.animationSpeed;
  const matchIsOn = activeState.status !== 'idle' || multiplayer.gameState !== null;
  const table3d = useTable3D(
    settings.tableView,
    table3dSpeed,
    matchIsOn,
    useCallback((view) => updateSetting('tableView', view), [updateSetting]),
  );
  /**
   * Choosing or playing an online game. After a reload the hook returns to its
   * room by itself; a stored session alone does not count, because without a
   * network, or once the room is gone, the start screen is the place to be.
   */
  const inMultiplayerFlow = isMultiplayerMode || initialJoinCode !== undefined
    || multiplayer.isReconnecting || multiplayer.roomCode !== null;
  /** In a room without a game yet: on the way back to it, or waiting for the other player. */
  const inWaitingRoom = multiplayer.roomCode !== null && !multiplayer.gameState;
  /** For the analytics events: a ref, so that switching tables sends nothing. */
  const viewShown = useLatest<TableView>(table3d.active ? '3d' : '2d');
  // Until then the 3D table is made for whoever would sit there
  const [startMode, setStartMode] = useState<StartMode>('play');
  const nextOpponent = (): ExtendedAIType => {
    if (inMultiplayerFlow || startMode === 'multiplayer') return 'multiplayer';
    return startMode === 'watch' ? spectatorAIs.player2 : settings.cpuAI;
  };
  usePreparedTable(matchIsOn ? null : nextOpponent(), settings);
  const { turnMs, whenLaid } = table3d;

  // Gemini token stats (refreshed after each AI move)
  // For single player mode: use tokenStats (direct from AI instance)
  // For spectator mode: accumulate per-player stats from deltas
  const [tokenStats, setTokenStats] = useState<GeminiTokenStats | null>(null);
  const [tokenDelta, setTokenDelta] = useState<GeminiTokenDelta | null>(null);
  // Accumulated stats for spectator mode (built from deltas)
  const [player1TokenStats, setPlayer1TokenStats] = useState<GeminiTokenStats | null>(null);
  const [player2TokenStats, setPlayer2TokenStats] = useState<GeminiTokenStats | null>(null);
  const [player1TokenDelta, setPlayer1TokenDelta] = useState<GeminiTokenDelta | null>(null);
  const [player2TokenDelta, setPlayer2TokenDelta] = useState<GeminiTokenDelta | null>(null);

  // API error state for LLM players
  const [player1ApiError, setPlayer1ApiError] = useState<string | null>(null);
  const [player2ApiError, setPlayer2ApiError] = useState<string | null>(null);

  // Check if in spectator mode (use activeState for worker-aware check)
  const isSpectatorMode = activeState.gameMode === 'cpuVsCPU';
  // Watch mode has no touch input for minutes: keep the screen from locking
  // while the bots play (released at game end, reset or unmount).
  useKeepAwake(isSpectatorMode && activeState.status !== 'idle' && activeState.status !== 'gameEnd');

  // Helper to check if an AI type is a Gemini variant (use exported function)
  const isGeminiAI = isGeminiAIType;
  // Helper to check if an AI type is an OpenAI variant (use exported function)
  const isOpenAIAI = isOpenAIAIType;
  // Helper to check if an AI type is a Claude variant (use exported function)
  const isClaudeAI = isClaudeAIType;
  // Helper to check if an AI type is an OpenRouter variant (use exported function)
  const isOpenRouterAI = isOpenRouterAIType;
  // Helper to check if an AI type is any LLM (Gemini, OpenAI, or Claude)
  const isGeminiFree = isGeminiFreeAIType;
  // Cloud LLMs: token usage, cost and a model id exist. The on-device model
  // has none of that, only reasoning, so it is an LLM opponent (below) but
  // not one with token accounting.
  const hasTokenAccounting = useCallback((aiType: ExtendedAIType) => isGeminiAI(aiType) || isOpenAIAI(aiType) || isClaudeAI(aiType) || isOpenRouterAI(aiType) || isGeminiFree(aiType), []);
  const isLLMAI = useCallback((aiType: ExtendedAIType) => hasTokenAccounting(aiType) || isOnDeviceAIType(aiType), [hasTokenAccounting]);

  // Helper to get the model for a given AI type from settings
  const getModelForAI = useCallback((aiType: ExtendedAIType): string | undefined => {
    if (isOnDeviceAIType(aiType)) return undefined;
    if (isGeminiFree(aiType)) return FREE_AI_MODEL;
    if (isOpenAIAI(aiType)) return settings.openaiModel;
    if (isClaudeAI(aiType)) return settings.claudeModel;
    if (isOpenRouterAI(aiType)) return settings.openrouterModel;
    return settings.geminiModel;
  }, [settings.openaiModel, settings.claudeModel, settings.openrouterModel, settings.geminiModel]);

  // The name shown for an AI seat in the status line, the celebrations and
  // the reasoning modal: the model ("GPT-5.6 Luna"), not the provider, as
  // the scoreboard already does (and as Briscola formats it).
  const aiLabel = useCallback(
    (aiType: ExtendedAIType, model?: string): string => getAIDisplayNameText(aiType, model ?? getModelForAI(aiType), false),
    [getModelForAI]
  );

  // Helper to get delta for a specific AI type and model
  // Returns a unified delta type (Gemini, OpenAI, and Claude deltas are structurally compatible)
  const getDeltaForAIType = useCallback((aiType: ExtendedAIType, model?: string, seat: 'cpu' | 'p1' | 'p2' = 'cpu'): GeminiTokenDelta | OpenAITokenDelta | ClaudeTokenDelta | null => {
    const useThinking = settings.useThinking;
    if (aiType === 'gemini-free') {
      return getGeminiFreeTokenDelta(seat);
    } else if (aiType === 'gemini-singleturn') {
      return getGeminiSingleTurnTokenDelta(model, useThinking, seat);
    } else if (aiType === 'gemini') {
      return getGeminiTokenDelta(model, useThinking, seat);
    } else if (aiType === 'openai') {
      return getOpenAITokenDelta(model, seat);
    } else if (aiType === 'openai-singleturn') {
      return getOpenAISingleTurnTokenDelta(model, seat);
    } else if (aiType === 'openrouter') {
      return getOpenRouterTokenDelta(model, 'multiturn', seat);
    } else if (aiType === 'openrouter-singleturn') {
      return getOpenRouterTokenDelta(model, 'singleturn', seat);
    } else if (aiType === 'claude') {
      return getClaudeTokenDelta(model, useThinking, seat);
    } else if (aiType === 'claude-singleturn') {
      return getClaudeSingleTurnTokenDelta(model, useThinking, seat);
    }
    return null;
  }, [settings.useThinking]);

  // Helper to get full stats for a specific AI type and model. seat is
  // 'p1' / 'p2' in spectator mode so we read the right instance's tracker;
  // play mode defaults to 'cpu'.
  const getStatsForAIType = useCallback((aiType: ExtendedAIType, model?: string, seat: 'cpu' | 'p1' | 'p2' = 'cpu'): GeminiTokenStats | OpenAITokenStats | ClaudeTokenStats | null => {
    const useThinking = settings.useThinking;
    if (aiType === 'gemini-free') {
      return getGeminiFreeTokenStats(seat);
    } else if (aiType === 'gemini-singleturn') {
      return getGeminiSingleTurnTokenStats(model, useThinking, seat);
    } else if (aiType === 'gemini') {
      return getGeminiTokenStats(model, useThinking, seat);
    } else if (aiType === 'openai') {
      return getOpenAITokenStats(model, seat);
    } else if (aiType === 'openai-singleturn') {
      return getOpenAISingleTurnTokenStats(model, seat);
    } else if (aiType === 'openrouter') {
      return getOpenRouterTokenStats(model, 'multiturn', seat);
    } else if (aiType === 'openrouter-singleturn') {
      return getOpenRouterTokenStats(model, 'singleturn', seat);
    } else if (aiType === 'claude') {
      return getClaudeTokenStats(model, useThinking, seat);
    } else if (aiType === 'claude-singleturn') {
      return getClaudeSingleTurnTokenStats(model, useThinking, seat);
    }
    return null;
  }, [settings.useThinking]);

  // Helper to update token stats for single player mode
  const updateTokenStats = useCallback(() => {
    if (!isSpectatorMode && hasTokenAccounting(settings.cpuAI)) {
      const model = isOpenAIAI(settings.cpuAI)
        ? settings.openaiModel
        : isOpenRouterAI(settings.cpuAI)
          ? settings.openrouterModel
          : isClaudeAI(settings.cpuAI)
            ? settings.claudeModel
            : settings.geminiModel;
      const stats = getStatsForAIType(settings.cpuAI, model);
      const delta = getDeltaForAIType(settings.cpuAI, model);
      setTokenStats(stats as GeminiTokenStats);
      setTokenDelta(delta as GeminiTokenDelta);
    }
  }, [isSpectatorMode, settings.cpuAI, settings.openaiModel, settings.openrouterModel, settings.claudeModel, settings.geminiModel, getStatsForAIType, getDeltaForAIType, hasTokenAccounting, isOpenAIAI, isOpenRouterAI, isClaudeAI]);

  // Helper to accumulate delta into existing stats
  const accumulateStats = useCallback((
    prevStats: GeminiTokenStats | null,
    delta: GeminiTokenDelta | OpenAITokenDelta | ClaudeTokenDelta | null,
    model: string,
    aiType: ExtendedAIType
  ): GeminiTokenStats | null => {
    if (!delta) return prevStats;

    // Create display name from model
    let modelDisplayName: string;
    if (isOpenAIAI(aiType)) {
      const shortName = model.replace(/^gpt-/i, '').replace(/^o(\d)/, 'O$1');
      modelDisplayName = `GPT ${shortName}`;
    } else if (isOpenRouterAI(aiType)) {
      modelDisplayName = openRouterModelDisplayName(model);
    } else if (isClaudeAI(aiType)) {
      const withoutDate = model.replace(/-\d{8}$/, '');
      const shortName = withoutDate.replace('claude-', '').split('-').map(
        part => part.charAt(0).toUpperCase() + part.slice(1)
      ).join(' ').replace(/(\d) (\d)/g, '$1.$2');
      modelDisplayName = `Claude ${shortName}`;
    } else {
      const shortName = model.replace('gemini-', '').split('-').map(
        (part, i) => i === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)
      ).join(' ');
      modelDisplayName = `Gemini ${shortName}`;
    }

    // Get thought/reasoning tokens (Gemini uses thoughtTokens, OpenAI uses reasoningTokens)
    const thoughtDelta = 'thoughtTokens' in delta ? delta.thoughtTokens : ('reasoningTokens' in delta ? delta.reasoningTokens : 0);
    // Exact spend, only from providers that report it (OpenRouter)
    const costDelta = 'costUsd' in delta ? delta.costUsd : undefined;
    // The model a router actually used for this call (OpenRouter's free router)
    const servedDelta = 'servedModel' in delta ? delta.servedModel : undefined;

    if (!prevStats) {
      // Initialize new stats from first delta
      return {
        promptTokens: delta.promptTokens,
        responseTokens: delta.responseTokens,
        thoughtTokens: thoughtDelta,
        totalTokens: delta.totalTokens,
        cachedTokens: delta.cachedTokens ?? 0,
        cacheCreationTokens: delta.cacheCreationTokens ?? 0,
        costUsd: costDelta,
        servedModel: servedDelta,
        requestCount: delta.totalTokens > 0 ? 1 : 0, // Only count if actual API call
        roundPromptTokens: delta.promptTokens,
        roundResponseTokens: delta.responseTokens,
        roundThoughtTokens: thoughtDelta,
        roundTotalTokens: delta.totalTokens,
        roundRequestCount: delta.totalTokens > 0 ? 1 : 0,
        modelId: model,
        modelDisplayName,
        totalTimeMs: delta.turnTimeMs,
        lastTurnTimeMs: delta.turnTimeMs,
        minTurnTimeMs: delta.turnTimeMs > 0 ? delta.turnTimeMs : 0,
        maxTurnTimeMs: delta.turnTimeMs,
        roundTotalTimeMs: delta.turnTimeMs,
      };
    }

    // Calculate new min/max timing
    let newMinTime = prevStats.minTurnTimeMs;
    let newMaxTime = prevStats.maxTurnTimeMs;
    if (delta.turnTimeMs > 0) {
      if (newMinTime === 0 || delta.turnTimeMs < newMinTime) {
        newMinTime = delta.turnTimeMs;
      }
      if (delta.turnTimeMs > newMaxTime) {
        newMaxTime = delta.turnTimeMs;
      }
    }

    // Accumulate into existing stats
    return {
      ...prevStats,
      promptTokens: prevStats.promptTokens + delta.promptTokens,
      responseTokens: prevStats.responseTokens + delta.responseTokens,
      thoughtTokens: prevStats.thoughtTokens + thoughtDelta,
      totalTokens: prevStats.totalTokens + delta.totalTokens,
      cachedTokens: prevStats.cachedTokens + (delta.cachedTokens ?? 0),
      cacheCreationTokens: (prevStats.cacheCreationTokens ?? 0) + (delta.cacheCreationTokens ?? 0),
      costUsd: costDelta !== undefined ? (prevStats.costUsd ?? 0) + costDelta : prevStats.costUsd,
      servedModel: delta.totalTokens > 0 ? servedDelta : prevStats.servedModel,
      requestCount: prevStats.requestCount + (delta.totalTokens > 0 ? 1 : 0),
      roundPromptTokens: prevStats.roundPromptTokens + delta.promptTokens,
      roundResponseTokens: prevStats.roundResponseTokens + delta.responseTokens,
      roundThoughtTokens: prevStats.roundThoughtTokens + thoughtDelta,
      roundTotalTokens: prevStats.roundTotalTokens + delta.totalTokens,
      roundRequestCount: prevStats.roundRequestCount + (delta.totalTokens > 0 ? 1 : 0),
      totalTimeMs: prevStats.totalTimeMs + delta.turnTimeMs,
      lastTurnTimeMs: delta.turnTimeMs,
      minTurnTimeMs: newMinTime,
      maxTurnTimeMs: newMaxTime,
      roundTotalTimeMs: prevStats.roundTotalTimeMs + delta.turnTimeMs,
    };
  }, [isOpenAIAI, isClaudeAI, isOpenRouterAI]);

  // Helper to update token stats for a specific player in spectator mode
  const updatePlayerTokenStats = useCallback((player: 'player1' | 'player2') => {
    const aiType = player === 'player1' ? spectatorAIs.player1 : spectatorAIs.player2;
    const model = player === 'player1' ? spectatorModels.player1 : spectatorModels.player2;
    if (!hasTokenAccounting(aiType)) return;

    // Pass the matching seat key so we read the right per-seat instance.
    const seat = player === 'player1' ? 'p1' : 'p2';
    const delta = getDeltaForAIType(aiType, model, seat);

    if (player === 'player1') {
      setPlayer1TokenDelta(delta as GeminiTokenDelta);
      setPlayer1TokenStats(prev => accumulateStats(prev, delta, model, aiType));
    } else {
      setPlayer2TokenDelta(delta as GeminiTokenDelta);
      setPlayer2TokenStats(prev => accumulateStats(prev, delta, model, aiType));
    }
  }, [spectatorAIs, spectatorModels, getDeltaForAIType, accumulateStats, hasTokenAccounting]);

  // Animation speed multipliers based on settings
  const getAnimationDelay = useCallback((baseMs: number) => {
    if (settings.animationSpeed === 'instant') return 10; // Minimal delay for instant mode
    const multipliers = { fast: 0.5, normal: 1, slow: 2 };
    return baseMs * multipliers[settings.animationSpeed];
  }, [settings.animationSpeed]);

  // Check if animations should be skipped (instant mode)
  const isInstantMode = settings.animationSpeed === 'instant';

  // Get AI player instance for a given AI type and model. The `seat`
  // parameter ('cpu' | 'p1' | 'p2') ensures spectator-mode same-model
  // self-play gets distinct instances per seat — without it, both
  // players would share one chat session / conversation id / message
  // array / token tracker and "you" would alternate inside one
  // conversation.
  const getAIPlayer = useCallback((aiType: ExtendedAIType, model?: string, seat: 'cpu' | 'p1' | 'p2' = 'cpu'): AnyAIPlayer => {
    const useThinking = settings.useThinking;
    if (aiType === 'gemini-free') {
      const geminiFree = getGeminiFreeAI(seat);
      if (geminiFree) return geminiFree;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'gemini') {
      const geminiModel = model || settings.geminiModel;
      const gemini = getGeminiAI(geminiModel, useThinking, seat);
      if (gemini) return gemini;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'gemini-singleturn') {
      const geminiModel = model || settings.geminiModel;
      const gemini = getGeminiSingleTurnAI(geminiModel, useThinking, seat);
      if (gemini) return gemini;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'openai') {
      const openaiModel = model || settings.openaiModel;
      const openai = getOpenAI(openaiModel, seat);
      if (openai) return openai;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'openai-singleturn') {
      const openaiModel = model || settings.openaiModel;
      const openai = getOpenAISingleTurnAI(openaiModel, seat);
      if (openai) return openai;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'openrouter') {
      const openrouterModel = model || settings.openrouterModel;
      const openrouter = getOpenRouterAI(openrouterModel, 'multiturn', seat);
      if (openrouter) return openrouter;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'openrouter-singleturn') {
      const openrouterModel = model || settings.openrouterModel;
      const openrouter = getOpenRouterAI(openrouterModel, 'singleturn', seat);
      if (openrouter) return openrouter;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'claude') {
      const claudeModel = model || settings.claudeModel;
      const claude = getClaudeAI(claudeModel, useThinking, seat);
      if (claude) return claude;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'claude-singleturn') {
      const claudeModel = model || settings.claudeModel;
      const claude = getClaudeSingleTurnAI(claudeModel, useThinking, seat);
      if (claude) return claude;
      return AI_PLAYERS.heuristic;
    }
    if (aiType === 'apple') {
      return getAppleAI(seat) ?? AI_PLAYERS.heuristic;
    }
    if (aiType === 'multiplayer') {
      return AI_PLAYERS.heuristic;
    }
    return AI_PLAYERS[aiType];
  }, [settings.geminiModel, settings.openaiModel, settings.openrouterModel, settings.claudeModel, settings.useThinking]);

  // Build extended context for LLM AI
  const buildLLMContext = useCallback((
    hand: Card[],
    table: Card[],
    player: PlayerId
  ): LLMAIContext => {
    const selfPlayer = player;
    const oppPlayer = player === 'human' ? 'cpu' : 'human';

    // Compute all valid moves for this player
    const validMoves: Move[] = [];
    for (const card of hand) {
      const moves = getValidMoves(card, table, player);
      validMoves.push(...moves);
    }

    return {
      hand,
      table,
      player,
      scores: {
        self: state.scores[selfPlayer],
        opponent: state.scores[oppPlayer],
      },
      targetScore: state.targetScore,
      roundNumber: state.roundNumber,
      opponentHandCount: state.players[oppPlayer].hand.length,
      selfCapturedCount: state.players[selfPlayer].captured.length,
      opponentCapturedCount: state.players[oppPlayer].captured.length,
      deckCount: state.round.deck.length,
      lastOpponentMove: lastMoves.current[oppPlayer],
      lastSelfMove: lastMoves.current[selfPlayer],
      validMoves,
      selfCaptured: state.players[selfPlayer].captured,
      opponentCaptured: state.players[oppPlayer].captured,
      selfScopaCount: state.players[selfPlayer].scopaCount,
      opponentScopaCount: state.players[oppPlayer].scopaCount,
    };
  }, [state.scores, state.targetScore, state.roundNumber, state.players, state.round.deck.length]);

  // Track previous scopa counts to detect new scopas
  // Initialize from current state to prevent replay on page refresh
  const prevScopaCounts = useRef({ human: state.players.human.scopaCount, cpu: state.players.cpu.scopaCount });
  // Track who has sette bello (null = neither, 'human' or 'cpu' = that player has it)
  // Initialize from current state to prevent replay on page refresh
  const prevSetteBelloOwner = useRef<PlayerId | null>(
    state.players.human.captured.some(c => c.suit === 'coins' && c.value === 7) ? 'human' :
    state.players.cpu.captured.some(c => c.suit === 'coins' && c.value === 7) ? 'cpu' : null
  );
  // Track last move made by each player (for LLM context)
  const lastMoves = useRef<{ human: Move | null; cpu: Move | null }>({ human: null, cpu: null });

  // Ref for table area (for drag-and-drop detection)
  const tableRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  // A forced move online can take the card out of a drag at the 3D table, which
  // then never reports a drop: the 2D table must not come up as a drop target
  useEffect(() => {
    setIsDragging(false);
  }, [table3d.active]);

  // Card animation state (used for CPU and human in spectator mode)
  const [animatingCard, setAnimatingCard] = useState<{
    card: Card;
    phase: 'reveal' | 'moving' | 'capturing' | 'done';
    capturedCards: Card[];
    player: PlayerId;
  } | null>(null);

  // Dealing animation state
  const [isDealing, setIsDealing] = useState(false);
  const [dealMode, setDealMode] = useState<DealMode>('hands');
  // Track if this is a round-start deal (needs table phase before hands phase)
  const [isRoundStartDeal, setIsRoundStartDeal] = useState(false);
  // For the 3D table: whether the cards left over at the end of a round have
  // been swept up yet
  const [leftoversSwept, setLeftoversSwept] = useState(false);
  // Track if CPU animation is being scheduled to prevent double-firing
  const cpuAnimationScheduled = useRef(false);
  // Track if an async AI API request is in flight (prevents re-triggering on pause/unpause)
  // Monotonic game counter — bumped when the reducer returns to 'idle'
  // (quit / new game). In-flight LLM continuations capture it before the
  // await and abandon themselves if the game changed; the in-flight guard
  // stores the epoch so a stale request never blocks the next game.
  const gameEpoch = useRef(0);
  const aiRequestInFlight = useRef<number | null>(null);
  useEffect(() => {
    if (state.status === 'idle') {
      gameEpoch.current += 1;
      cancelOnDeviceRequests();
      cancelOpenRouterRequests();
    }
  }, [state.status]);
  // Unmounting (the runtime game switch swaps this component out): nothing
  // will consume a pending on-device reply, so stop it here as well.
  useEffect(() => () => { cancelOnDeviceRequests(); cancelOpenRouterRequests(); }, []);
  // Unmount (runtime game switch, load-failure fallback): the idle-state
  // bump above can never run for an unmounting instance, so invalidate
  // here — a still-pending LLM reply or an in-progress CPU animation
  // timer must not play cards, schedule follow-ups or sounds afterwards.
  useEffect(() => {
    const epochRef = gameEpoch;
    return () => {
      epochRef.current += 1;
    };
  }, []);
  // Apply a pending service-worker update at the next safe moment: the
  // page keeps running old code until a reload, so reload on the start
  // screen only (never mid-game, never inside the multiplayer flow).
  useUpdateReload(activeState.status === 'idle' && !inMultiplayerFlow);


  // Track deck count to detect deals (more reliable than hand count)
  // Deck decreases by 10 on round start (4 table + 6 hands), by 6 mid-round
  const prevDeckCount = useRef<number | null>(null);
  const prevRoundNumber = useRef(0);

  // Unified animation blocking - blocks ALL user input during any animation
  // Uses celebrationActive instead of .show to block during exit animations too
  const isAnimationBlocking = isDealing || celebrationActive || !!animatingCard || table3d.waiting;

  // Clear selection when turn changes or game state changes
  useEffect(() => {
    setSelectedCard(null);
    setSelectedTableCards([]);
  }, [state.round.currentPlayer, state.status]);

  // Control body scroll: allow on start screen, hide during game to prevent flickering.
  // Released when this game is left (the runtime switch to Briscola from a
  // game in progress): Briscola has no such rule, and on a short screen (a
  // phone held sideways) its start screen has to scroll to reach Start Game.
  useEffect(() => {
    if (state.status === 'idle' || inWaitingRoom) {
      document.body.style.overflowY = 'auto';
    } else {
      document.body.style.overflowY = 'hidden';
    }
    return () => {
      document.body.style.overflowY = '';
    };
  }, [state.status, inWaitingRoom]);

  // Persist spectator AI settings to localStorage
  useEffect(() => {
    try {
      storage.set(SPECTATOR_AIS_KEY, JSON.stringify(spectatorAIs));
    } catch (e) {
      console.warn('Failed to persist spectator AI settings:', e);
    }
  }, [spectatorAIs]);

  // Persist spectator model settings to localStorage
  useEffect(() => {
    try {
      storage.set(SPECTATOR_MODELS_KEY, JSON.stringify(spectatorModels));
    } catch (e) {
      console.warn('Failed to persist spectator model settings:', e);
    }
  }, [spectatorModels]);

  // Track previous round number to detect actual round changes (not initial mount)
  const prevRoundNumberForCelebrations = useRef(state.roundNumber);

  // Reset sette bello and last moves tracking when a new round starts
  // Skip on initial mount (when loading from localStorage) to prevent replaying celebrations
  useEffect(() => {
    if (prevRoundNumberForCelebrations.current !== state.roundNumber) {
      prevSetteBelloOwner.current = null;
      lastMoves.current = { human: null, cpu: null };
      prevRoundNumberForCelebrations.current = state.roundNumber;
    }
  }, [state.roundNumber]);

  // Detect dealing by tracking deck count changes
  // This is more robust than tracking hand count because deck only changes during deals
  // IMPORTANT: Using useLayoutEffect to run BEFORE paint, preventing flash of cards before animation
  useLayoutEffect(() => {
    if (state.status !== 'playing') {
      // Reset tracking when not playing - use -1 for round to ensure first round triggers
      prevDeckCount.current = null;
      prevRoundNumber.current = -1;
      return;
    }

    const currentDeckCount = state.round.deck.length;

    // On first render in playing state (prevDeckCount is null), trigger round start animation
    if (prevDeckCount.current === null) {
      prevDeckCount.current = currentDeckCount;
      prevRoundNumber.current = state.roundNumber;

      // If deck is 30 (fresh deal: 40 - 4 table - 6 hands), trigger round start animation
      // Phase 1: deal table cards first
      if (currentDeckCount === 30) {
        setIsDealing(true);
        setDealMode('table');
        setIsRoundStartDeal(true);
      }
      return;
    }

    // Check for new round (round number increased)
    if (state.roundNumber !== prevRoundNumber.current) {
      prevRoundNumber.current = state.roundNumber;
      prevDeckCount.current = currentDeckCount;
      if (currentDeckCount === 30 && !isDealing) {
        // Phase 1: deal table cards first
        setIsDealing(true);
        setDealMode('table');
        setIsRoundStartDeal(true);
      }
      return;
    }

    // Detect mid-round deals: deck decreased by 6 (dealt 3 cards to each player)
    const deckDecrease = prevDeckCount.current - currentDeckCount;
    if (deckDecrease === 6 && !isDealing) {
      setIsDealing(true);
      setDealMode('hands');
      setIsRoundStartDeal(false);
    }

    // Update tracking
    prevDeckCount.current = currentDeckCount;
  }, [state.round.deck.length, state.status, state.roundNumber, isDealing]);

  // A dealing step is over (either view): table, pause, then hands
  const advanceDealing = () => {
    if (dealMode === 'table' && isRoundStartDeal) {
      // Phase 1 complete: enter pause phase (table cards appear, no animation)
      playSound('deal'); // Play deal sound for table cards
      setDealMode('pause');
    } else if (dealMode === 'pause' && isRoundStartDeal) {
      // Pause complete: start dealing hands
      setDealMode('hands');
    } else {
      // Hands phase complete (or mid-round deal): finish dealing
      playSound('deal'); // Play deal sound for hand cards
      setIsDealing(false);
      setIsRoundStartDeal(false);
    }
  };

  // The round's last card is down: let it lie there for a moment before the
  // leftovers go to whoever took last (3D; the 2D table keeps them until the
  // summary)
  const roundIsOver = state.status === 'roundEnd' && !animatingCard;
  useEffect(() => {
    if (!roundIsOver || !table3d.active) {
      setLeftoversSwept(false);
      return;
    }
    const timer = setTimeout(() => setLeftoversSwept(true), turnMs('reveal') ?? 0);
    return () => clearTimeout(timer);
  }, [roundIsOver, table3d.active, turnMs]);

  // Calculate valid moves for selected card
  const validMoves = useMemo(() => {
    if (!selectedCard || state.round.currentPlayer !== 'human') {
      return [];
    }
    return getValidMoves(selectedCard, state.round.table, 'human');
  }, [selectedCard, state.round.table, state.round.currentPlayer]);

  // Check if selected card can only place (no capture possible)
  const canOnlyPlace = useMemo(() => {
    return validMoves.length === 1 && validMoves[0].capturedCards.length === 0;
  }, [validMoves]);

  // Get all valid capture target card IDs
  const validCaptureTargetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const move of validMoves) {
      for (const card of move.capturedCards) {
        ids.add(card.id);
      }
    }
    return Array.from(ids);
  }, [validMoves]);

  // Calculate the sum of selected table cards
  const selectedSum = useMemo(() => {
    return selectedTableCards.reduce((sum, card) => sum + card.value, 0);
  }, [selectedTableCards]);

  // Check if current selection forms a valid capture
  const isValidCapture = useMemo(() => {
    if (!selectedCard || selectedTableCards.length === 0) {
      return false;
    }
    // Check if this exact combination exists in valid moves
    const selectedIds = new Set(selectedTableCards.map(c => c.id));
    return validMoves.some(move => {
      if (move.capturedCards.length !== selectedTableCards.length) {
        return false;
      }
      return move.capturedCards.every(c => selectedIds.has(c.id));
    });
  }, [selectedCard, selectedTableCards, validMoves]);

  // Handle clicking a card in hand
  const handleHandCardClick = useCallback((card: Card) => {
    if (isAnimationBlocking) return; // Block input during animations
    if (selectedCard?.id === card.id) {
      // Deselect
      setSelectedCard(null);
      setSelectedTableCards([]);
    } else {
      // Select new card
      setSelectedCard(card);
      setSelectedTableCards([]);
    }
  }, [selectedCard, isAnimationBlocking]);

  // Handle double-clicking a card in hand (place card)
  const handleHandCardDoubleClick = useCallback((card: Card) => {
    if (isAnimationBlocking) return; // Block input during animations
    if (state.round.currentPlayer !== 'human') return;

    const moves = getValidMoves(card, state.round.table, 'human');
    const placeMove = moves.find(m => m.capturedCards.length === 0);

    if (placeMove) {
      playCard(placeMove);
      // Record last move for LLM context
      lastMoves.current.human = placeMove;
      setSelectedCard(null);
      setSelectedTableCards([]);
    }
  }, [state.round.currentPlayer, state.round.table, playCard, isAnimationBlocking]);

  // Handle card drag start
  const handleCardDragStart = useCallback((card: Card) => {
    if (isAnimationBlocking) return; // Block input during animations
    setIsDragging(true);
    setSelectedCard(card);
    setSelectedTableCards([]);
  }, [isAnimationBlocking]);

  // Execute a move with capture animation
  const executeMoveWithAnimation = useCallback((move: Move) => {
    if (move.capturedCards.length > 0) {
      // Start capture animation - show levitate then fly to pile
      setAnimatingCard({
        card: move.cardPlayed,
        phase: 'moving',
        capturedCards: move.capturedCards,
        player: 'human',
      });

      // Brief delay for levitate animation, then execute and show fly-to-pile
      setTimeout(() => {
        playCard(move);
        playSound('capture'); // Play capture sound
        // Play coin sound if any denari added to pile (played card or captured cards)
        if (move.cardPlayed.suit === 'coins' || move.capturedCards.some(c => c.suit === 'coins')) {
          playSound('coin');
        }
        // Record last move for LLM context
        lastMoves.current.human = move;
        setAnimatingCard(prev => prev ? { ...prev, phase: 'capturing' } : null);
        setSelectedCard(null);
        setSelectedTableCards([]);
        // Clear animation after exit animation completes
        setTimeout(() => {
          setAnimatingCard(null);
        }, turnMs('capture') ?? 900);
      }, turnMs('playerMove') ?? 400);
    } else {
      // No capture, just place
      playCard(move);
      playSound('play'); // Play card place sound
      // Record last move for LLM context
      lastMoves.current.human = move;
      setSelectedCard(null);
      setSelectedTableCards([]);
    }
  }, [playCard, playSound, turnMs]);

  // Handle a dragged card being released - play it if that was over the table
  const handleCardDrop = useCallback((card: Card, isOverTable: boolean) => {
    setIsDragging(false);

    if (isAnimationBlocking) return; // Block input during animations
    if (state.round.currentPlayer !== 'human') return;
    if (!isOverTable) return;

    const moves = getValidMoves(card, state.round.table, 'human');

    // If only one move option (place or single capture), execute it
    if (moves.length === 1) {
      executeMoveWithAnimation(moves[0]);
    } else if (moves.length > 1) {
      // Multiple options - filter to capture moves only
      const captureOptions = moves.filter(m => m.capturedCards.length > 0);

      if (captureOptions.length === 1) {
        // Only one capture option, execute it
        executeMoveWithAnimation(captureOptions[0]);
      } else if (captureOptions.length > 1) {
        // Multiple capture options - show choice modal
        setCaptureChoiceModal({
          isOpen: true,
          playedCard: card,
          captureOptions,
        });
      }
    }
  }, [state.round.currentPlayer, state.round.table, executeMoveWithAnimation, isAnimationBlocking]);

  // Whether a drag in the 2D view ended over the table area
  const endedOverTable = (info: PanInfo) => {
    if (!tableRef.current) return false;
    const rect = tableRef.current.getBoundingClientRect();
    const { x, y } = dropPoint(info);
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  };

  // Handle clicking a table card
  const handleTableCardClick = useCallback((card: Card) => {
    if (isAnimationBlocking) return; // Block input during animations
    if (!selectedCard) return;

    // Check if this card is a valid target
    if (!validCaptureTargetIds.includes(card.id)) return;

    // Toggle selection
    setSelectedTableCards(prev => {
      const isSelected = prev.some(c => c.id === card.id);
      if (isSelected) {
        return prev.filter(c => c.id !== card.id);
      } else {
        return [...prev, card];
      }
    });
  }, [selectedCard, validCaptureTargetIds, isAnimationBlocking]);

  // Execute capture with animation
  const executeCapture = useCallback(() => {
    if (!selectedCard || !isValidCapture) return;

    // Find the matching move
    const selectedIds = new Set(selectedTableCards.map(c => c.id));
    const move = validMoves.find(m => {
      if (m.capturedCards.length !== selectedTableCards.length) return false;
      return m.capturedCards.every(c => selectedIds.has(c.id));
    });

    if (move) {
      executeMoveWithAnimation(move);
    }
  }, [selectedCard, selectedTableCards, validMoves, isValidCapture, executeMoveWithAnimation]);

  // Execute place
  const executePlace = useCallback(() => {
    if (!selectedCard || !canOnlyPlace) return;

    const placeMove = validMoves[0];
    playCard(placeMove);
    playSound('play'); // Play card place sound
    // Record last move for LLM context
    lastMoves.current.human = placeMove;
    setSelectedCard(null);
  }, [selectedCard, canOnlyPlace, validMoves, playCard, playSound]);

  // Handle capture selection from modal
  const handleCaptureChoice = useCallback((move: Move) => {
    setCaptureChoiceModal({ isOpen: false, playedCard: null, captureOptions: [] });
    executeMoveWithAnimation(move);
  }, [executeMoveWithAnimation]);

  // Handle cancel capture choice modal
  const handleCancelCaptureChoice = useCallback(() => {
    setCaptureChoiceModal({ isOpen: false, playedCard: null, captureOptions: [] });
  }, []);

  // ---------------------------------------------------------------------
  // Win odds (analysis mode). Single-player Play OR watch (spectator)
  // mode. Never multiplayer, and never the instant no-animation worker
  // blitz (positions change far too fast to read and would thrash the
  // worker). Mirrors Briscola; tallied per MOVE (a Scopa card can have
  // several capture options).
  // ---------------------------------------------------------------------
  const winOddsActive =
    settings.showWinOdds && !isMultiplayerMode && !useWorkerMode;

  // Hold the worker recompute until the opponent's play animation has
  // visually landed — otherwise the new odds would flash before the
  // user sees the card move. The state changes immediately, the
  // animation runs separately; we wait for animatingCard to clear.
  const cpuMoveAnimating =
    animatingCard?.player === 'cpu' &&
    (animatingCard.phase === 'moving' || animatingCard.phase === 'capturing');

  // Skip the recompute right after the human plays: displayedWinOdds
  // is set to the cached per-move outcome (which equals the post-play
  // OVERALL by construction), so no fresh worker run is needed until
  // the OPPONENT plays or new cards are dealt. Detected from the
  // actual game event (the human's hand shrank by 1 with the played
  // card removed) rather than from a currentPlayer transition — that
  // earlier approach (92070de) also fired at round/game starts where
  // the CPU leads, which was the regression that vanished the
  // intermediate-odds glance.
  const [freezeUntilCpuPlay, setFreezeUntilCpuPlay] = useState(false);

  const winOddsView = useMemo<ScopaWinOddsView | null>(() => {
    if (!winOddsActive) return null;
    if (activeState.status !== 'playing') return null;
    // Wait for the start-of-round dealing animation to finish before
    // kicking off the worker — otherwise the panel would appear with
    // numbers while the cards are still being shuffled in.
    if (isDealing) return null;
    if (cpuMoveAnimating) return null; // wait for the played card to land
    if (freezeUntilCpuPlay) return null; // human just played: reuse cache
    // Always the bottom seat ('human' / spectator player 1). NOTE we
    // intentionally do NOT gate on currentPlayer === 'human' here:
    // when it's the opponent's turn (e.g. fresh deal where the CPU
    // leads), the engine returns an OVERALL estimate so the panel can
    // surface an intermediate "what's my outlook before they play"
    // glance. It re-computes after their card lands (cpuMoveAnimating
    // gate above pauses computation through the animation).
    if (activeState.players.human.hand.length === 0) return null;
    return { game: activeState, player: 'human' };
  }, [
    activeState,
    winOddsActive,
    cpuMoveAnimating,
    isDealing,
    freezeUntilCpuPlay,
  ]);

  const { odds: winOdds, computing: winOddsComputing } = useWinOdds({
    enabled: winOddsActive,
    view: winOddsView,
    totalSamples: settings.winOddsSamples,
    deep: settings.winOddsDeep,
  });

  // Cache the most recently computed odds: the panel is on screen for the
  // whole round and keeps the previous estimate while the opponent is
  // thinking or cards are on the move, up to the round's summary. Cleared
  // when the round changes or the feature toggles off, so the panel
  // doesn't carry numbers across deals.
  const [displayedWinOdds, setDisplayedWinOdds] = useState<WinOdds | null>(null);
  useEffect(() => {
    if (winOdds) setDisplayedWinOdds(winOdds);
  }, [winOdds]);
  useEffect(() => {
    setDisplayedWinOdds(null);
    setFreezeUntilCpuPlay(false);
  }, [state.roundNumber]);
  useEffect(() => {
    // A round that has ended keeps its last odds until the next one (or
    // until the match is over).
    if (state.status !== 'playing') setFreezeUntilCpuPlay(false);
    if (state.status !== 'playing' && state.status !== 'roundEnd') setDisplayedWinOdds(null);
  }, [state.status]);
  useEffect(() => {
    if (!winOddsActive) {
      setDisplayedWinOdds(null);
      setFreezeUntilCpuPlay(false);
    }
  }, [winOddsActive]);

  // ── Cache-reuse on human play ────────────────────────────────────
  // Detect "the human just played one card" the direct way: the human's
  // hand reference changed AND its length dropped by exactly 1 AND the
  // missing card matches lastMoves.current.human. That excludes every
  // other hand-mutation path (new deal, mid-round redeal, round start),
  // which is what tripped the previous currentPlayer-transition
  // detector at round/game boundaries. When detected, promote the
  // cached per-move odds to the headline (post-play OVERALL ==
  // perMove[playedKey] by construction) and freeze the worker. The
  // freeze is released the moment the turn comes back to 'human'
  // (CPU has played) — the cpuMoveAnimating gate still holds the
  // actual run until the played card lands.
  const prevHumanHandRef = useRef(activeState.players.human.hand);
  useEffect(() => {
    const prev = prevHumanHandRef.current;
    const curr = activeState.players.human.hand;
    prevHumanHandRef.current = curr;

    // The round's last card ends it: that card's odds are shown as well
    const roundOver = activeState.status === 'roundEnd';
    if (
      !winOddsActive ||
      isSpectatorMode ||
      (activeState.status !== 'playing' && !roundOver)
    ) {
      return;
    }
    if (curr === prev || curr.length !== prev.length - 1) return;

    const playedCardId = prev.find(
      (p) => !curr.some((c) => c.id === p.id)
    )?.id;
    const m = lastMoves.current.human;
    if (!m || !playedCardId || m.cardPlayed.id !== playedCardId) return;

    const cached = displayedWinOdds?.perMove?.[moveKey(m)];
    if (cached) {
      setDisplayedWinOdds({
        winPct: cached.winPct,
        tiePct: cached.tiePct,
        lossPct: cached.lossPct,
        samples: cached.samples,
        ciHalfWidth: cached.ciHalfWidth,
        expectedDiff: cached.expectedDiff,
        diffCi: cached.diffCi,
        // No perMove — the post-play OVERALL has no per-card breakdown
        // (and per-card / capture-modal lookups key off real card ids,
        // so they correctly show nothing).
      });
      setFreezeUntilCpuPlay(!roundOver);
    }
  }, [
    activeState.players.human.hand,
    activeState.status,
    winOddsActive,
    isSpectatorMode,
    displayedWinOdds,
  ]);

  // Release the freeze the moment the turn comes back to the human
  // (the opponent has played). winOddsView still gates on
  // cpuMoveAnimating, so the actual worker run waits for the played
  // card to land — no premature recompute.
  useEffect(() => {
    if (activeState.round.currentPlayer === 'human') {
      setFreezeUntilCpuPlay(false);
    }
  }, [activeState.round.currentPlayer]);

  // Per-move odds for the capture-choice modal — gated by both the
  // master Win-odds toggle AND the Per-card sub-toggle (per-card and
  // per-move are two facets of the same "show per-option detail"
  // preference, so they switch together). Keyed by Expert's moveKey.
  const winOddsPerMove =
    settings.showWinOdds && settings.showWinOddsPerCard && winOdds?.perMove
      ? winOdds.perMove
      : undefined;

  // Best-move expected score margin under each hand card (the strongest
  // play that card can make). The overall-best card is accented. Out of
  // flow in PlayerHand so it never reflows the hand.
  const winOddsHandAnnotations = useMemo<
    Record<string, ReactNode> | undefined
  >(() => {
    const pm = winOdds?.perMove;
    if (!settings.showWinOddsPerCard || !pm || !winOddsView) return undefined;
    // Captions render under the bottom hand (always the 'human' seat,
    // which is exactly what winOddsView analyses). In watch mode don't
    // reveal face-down hand strengths.
    if (isSpectatorMode && !spectatorHandsVisible.human) return undefined;
    const hand = winOddsView.game.players.human.hand;
    const table = winOddsView.game.round.table;
    const perCardBest: Record<string, number> = {};
    for (const card of hand) {
      let best = -Infinity;
      for (const mv of getValidMoves(card, table, 'human')) {
        const o = pm[moveKey(mv)];
        if (o && o.expectedDiff > best) best = o.expectedDiff;
      }
      if (best > -Infinity) perCardBest[card.id] = best;
    }
    const cardIds = Object.keys(perCardBest);
    if (cardIds.length === 0) return undefined;
    const overallBest = Math.max(...cardIds.map((id) => perCardBest[id]));
    const out: Record<string, ReactNode> = {};
    for (const id of cardIds) {
      const d = perCardBest[id];
      const isBest = d === overallBest;
      out[id] = (
        <span
          style={{
            color: isBest
              ? 'var(--color-accent)'
              : d >= 0
                ? 'var(--color-text-primary)'
                : '#e57373',
            fontWeight: isBest ? 700 : 500,
            // Dimmed next to the best card's number, except on the
            // tablecloth, where the numbers sit on a dark pill (index.css)
            opacity: isBest ? 1 : 'var(--card-note-dim, 0.75)',
          }}
        >
          {d >= 0 ? '+' : ''}
          {d.toFixed(1)}
        </span>
      );
    }
    return out;
  }, [
    winOdds,
    winOddsView,
    settings.showWinOddsPerCard,
    isSpectatorMode,
    spectatorHandsVisible.human,
  ]);

  // Auto-execute single card capture when table card is clicked (with brief delay for visual feedback)
  useEffect(() => {
    if (selectedTableCards.length === 1 && isValidCapture) {
      // Single card capture - auto-execute after a brief delay to show selection
      const timeoutId = setTimeout(() => {
        executeCapture();
      }, 250);
      return () => clearTimeout(timeoutId);
    }
  }, [selectedTableCards, isValidCapture, executeCapture]);

  // CPU turn execution with animation phases
  useEffect(() => {
    if (state.round.currentPlayer !== 'cpu' || state.status !== 'playing') {
      cpuAnimationScheduled.current = false;
      return;
    }

    // Pause in spectator mode, and until the 3D table is laid
    if ((isSpectatorMode && isSpectatorPaused) || table3d.waiting) {
      return;
    }

    // Wait for celebration animations to complete
    if (scopaCelebration.show || setteBelloCelebration.show) {
      return;
    }

    // Wait for dealing animation to complete
    if (isDealing) {
      return;
    }

    // Don't start new animation if one is in progress, already scheduled, or API request in flight
    if (animatingCard || cpuAnimationScheduled.current || aiRequestInFlight.current === gameEpoch.current) {
      return;
    }

    const cpuHand = state.players.cpu.hand;
    if (cpuHand.length === 0) {
      return;
    }

    // Mark as scheduled to prevent double-firing
    cpuAnimationScheduled.current = true;

    // Add delay for UX before starting animation (scaled by animation speed)
    const baseDelay = 500 + Math.random() * 500;
    const delay = getAnimationDelay(baseDelay);
    const timeoutId = setTimeout(async () => {
      const epoch = gameEpoch.current;
      // Use selected AI to select move (use spectator AI in spectator mode)
      const aiType = isSpectatorMode ? spectatorAIs.player2 : settings.cpuAI;
      const model = isSpectatorMode
        ? spectatorModels.player2
        : (isOpenAIAI(settings.cpuAI) ? settings.openaiModel : isOpenRouterAI(settings.cpuAI) ? settings.openrouterModel : (isClaudeAI(settings.cpuAI) ? settings.claudeModel : settings.geminiModel));
      // In spectator mode, the cpu seat is player2. Otherwise just 'cpu'.
      const ai = getAIPlayer(aiType, model, isSpectatorMode ? 'p2' : 'cpu');

      let moveToExecute: Move;
      let reasoning: string | null = null;
      let fallback = false;
      let servedModel: string | undefined;
      if (isAsyncAI(ai)) {
        // Mark API request in flight to prevent re-triggering on pause/unpause
        aiRequestInFlight.current = epoch;
        try {
          // Async AI (e.g., Gemini) - build extended context and await
          const context = buildLLMContext(cpuHand, state.round.table, 'cpu');
          moveToExecute = await ai.selectMove(context);
          if (gameEpoch.current !== epoch) {
            // Game was reset while waiting — drop the stale move.
            cpuAnimationScheduled.current = false;
            return;
          }
          // Capture reasoning from LLM AI (they all have lastReasoning property)
          reasoning = (ai as { lastReasoning?: string }).lastReasoning || null;
          fallback = (ai as { lastMoveWasFallback?: boolean }).lastMoveWasFallback === true;
          servedModel = (ai as { lastServedModel?: string }).lastServedModel;
          // Clear any previous error on success
          setPlayer2ApiError(null);
          // Update token stats after async AI move
          if (isSpectatorMode) {
            updatePlayerTokenStats('player2');
          } else {
            updateTokenStats();
          }
        } catch (err) {
          if (gameEpoch.current !== epoch) {
            cpuAnimationScheduled.current = false;
            return;
          }
          if (err instanceof RateLimitError) {
            // Rate limit hit — stop the game and return to start screen
            console.warn('Free AI rate limit reached:', err.message);
            setPlayer2ApiError(err.scope === 'global' ? t.start.sharedLimitReached : t.start.dailyLimitReached);
            aiRequestInFlight.current = null;
            resetGame();
            return;
          }
          // Set error state for display
          const errorMessage = err instanceof Error ? err.message : t.game.apiCallFailed;
          setPlayer2ApiError(errorMessage);
          console.error('AI API error:', err);
          // Fall back to heuristic AI for this move
          const fallbackAI = AI_PLAYERS.heuristic;
          moveToExecute = fallbackAI.selectMove({
            hand: cpuHand,
            table: state.round.table,
            player: 'cpu',
          });
          reasoning = null;
        } finally {
          if (aiRequestInFlight.current === epoch) {
            aiRequestInFlight.current = null;
          }
        }
      } else {
        // Sync AI. NOTE: expertAI.selectMove(context) is only the
        // heuristic FALLBACK (used when no GameState is available) —
        // the real Esperto (ISMCTS + perfect-info endgame solver)
        // lives in selectExpertMoveWithState(state). Route 'expert'
        // through that directly so endgame play is actually optimal.
        if (aiType === 'expert') {
          moveToExecute = selectExpertMoveWithState(state);
        } else {
          moveToExecute = ai.selectMove({
            hand: cpuHand,
            table: state.round.table,
            player: 'cpu',
          });
        }
        reasoning = null; // Non-LLM AIs don't provide reasoning
      }

      // Update last move data for reasoning modal (capture table state BEFORE move)
      if (reasoning) {
        setLastMoveData(prev => ({
          ...prev,
          cpu: {
            cardPlayed: moveToExecute.cardPlayed,
            tableCards: [...state.round.table], // Snapshot of table before move
            capturedCards: moveToExecute.capturedCards,
            reasoning,
            fallback,
            servedModel,
            player: 'cpu',
            aiName: isSpectatorMode ? aiLabel(spectatorAIs.player2, spectatorModels.player2) : aiLabel(settings.cpuAI),
            opponentHandCount: state.players.human.hand.length,
            otherHandCards: cpuHand.filter(c => c.id !== moveToExecute.cardPlayed.id),
          },
        }));
      }

      // Switched to 3D while deciding: the move waits until the table is laid,
      // and holds the turn, or the effect would ask for another one. (No await
      // in 2D, where the move follows at once.)
      const laid = whenLaid();
      if (laid) {
        aiRequestInFlight.current = epoch;
        await laid;
        if (aiRequestInFlight.current === epoch) aiRequestInFlight.current = null;
      }

      // Abandon if the game was reset while deciding.
      if (gameEpoch.current !== epoch) {
        cpuAnimationScheduled.current = false;
        return;
      }

      // Start animation: reveal phase (flip card in place)
      setAnimatingCard({
        card: moveToExecute.cardPlayed,
        phase: 'reveal',
        capturedCards: moveToExecute.capturedCards,
        player: 'cpu',
      });

      // Phase 2: moving to table (after flip completes)
      setTimeout(async () => {
        // Switched to 3D since: the rest is shown there. (No await in 2D.)
        const laid = whenLaid();
        if (laid) await laid;
        if (gameEpoch.current !== epoch) {
          setAnimatingCard(null);
          cpuAnimationScheduled.current = false;
          return;
        }
        setAnimatingCard(prev => prev ? { ...prev, phase: 'moving' } : null);

        // Phase 3: execute move and show capture (after card reaches table)
        setTimeout(async () => {
          const laid = whenLaid();
          if (laid) await laid;
          if (gameEpoch.current !== epoch) {
            setAnimatingCard(null);
            cpuAnimationScheduled.current = false;
            return;
          }
          playCard(moveToExecute);
          // Play appropriate sound
          playSound(moveToExecute.capturedCards.length > 0 ? 'capture' : 'play');
          // Play coin sound if any denari captured (including the played card)
          if (moveToExecute.capturedCards.length > 0 &&
            (moveToExecute.cardPlayed.suit === 'coins' || moveToExecute.capturedCards.some(c => c.suit === 'coins'))) {
            playSound('coin');
          }
          // Record last move for LLM context
          lastMoves.current.cpu = moveToExecute;
          if (moveToExecute.capturedCards.length > 0) {
            setAnimatingCard(prev => prev ? { ...prev, phase: 'capturing' } : null);
            // Phase 4: done (wait for cards to fly to pile)
            setTimeout(() => {
              setAnimatingCard(null);
              cpuAnimationScheduled.current = false;
            }, turnMs('capture') ?? getAnimationDelay(900));
          } else {
            setAnimatingCard(null);
            cpuAnimationScheduled.current = false;
          }
        }, turnMs('move') ?? getAnimationDelay(500));
      }, turnMs('reveal') ?? getAnimationDelay(600));  // Give more time for flip animation
    }, delay);

    return () => {
      clearTimeout(timeoutId);
      // Only reset scheduled flag if we're cleaning up before animation started and no API request in flight
      if (!animatingCard && aiRequestInFlight.current === null) {
        cpuAnimationScheduled.current = false;
      }
    };
  }, [state.round.currentPlayer, state.status, state.players.cpu.hand, state.round.table, playCard, animatingCard, settings.cpuAI, isSpectatorMode, isSpectatorPaused, spectatorAIs.player2, scopaCelebration.show, setteBelloCelebration.show, isDealing, table3d.waiting, whenLaid, turnMs, getAnimationDelay, getAIPlayer, buildLLMContext, playSound]);

  // Calculate and store round scores when entering roundEnd status
  // Handles final animations and Sette Bello detection for cards awarded at round end
  useEffect(() => {
    if (state.status !== 'roundEnd' || state.lastRoundScores) {
      return;
    }

    // Wait for any card animation to complete (skip in instant mode)
    if (animatingCard && !isInstantMode) {
      return;
    }

    // Wait for any celebration to complete (skip in instant mode)
    if ((scopaCelebration.show || setteBelloCelebration.show) && !isInstantMode) {
      return;
    }

    // Check if 7 of coins is on the table and will be awarded to lastCapture player
    const setteBelloOnTable = state.round.table.some(c => c.suit === 'coins' && c.value === 7);
    const lastCapturePlayer = state.round.lastCapture;

    // Skip celebration in instant mode, or if already showing
    if (setteBelloOnTable && lastCapturePlayer && prevSetteBelloOwner.current === null && !isInstantMode && !setteBelloCelebration.show) {
      // Sette Bello will be awarded in final hand - trigger celebration
      const playerName = lastCapturePlayer === 'human'
        ? (isSpectatorMode ? aiLabel(spectatorAIs.player1, spectatorModels.player1) : undefined)
        : (isSpectatorMode ? aiLabel(spectatorAIs.player2, spectatorModels.player2) : aiLabel(settings.cpuAI));

      // Mark as captured to prevent re-triggering
      prevSetteBelloOwner.current = lastCapturePlayer;

      setCelebrationActive(true); // Block input until exit animation completes
      setSetteBelloCelebration({ show: true, player: lastCapturePlayer, playerName });
      playSound('setteBello'); // Play sette bello celebration sound
      // Auto-hide after display duration to trigger exit animation
      setTimeout(() => setSetteBelloCelebration(prev => ({ ...prev, show: false })), 1500);
      // Fallback: ensure celebrationActive is reset even if onExitComplete doesn't fire
      setTimeout(() => setCelebrationActive(false), 2000);
      // The effect will re-run after celebration ends and then call endRound()
      return;
    }

    // In instant mode, mark sette bello owner without celebration
    if (setteBelloOnTable && lastCapturePlayer && prevSetteBelloOwner.current === null) {
      prevSetteBelloOwner.current = lastCapturePlayer;
    }

    // Delay before showing round summary (minimal in instant mode)
    const delay = turnMs('roundEnd') ?? (isInstantMode ? 10 : 1500);
    const timeoutId = setTimeout(() => {
      // Clear sessions for all LLM types (no-op if not active)
      endGeminiRound();
      endGeminiSingleTurnRound();
      endGeminiFreeRound();
      endOpenAIRound();
      endOpenAISingleTurnRound();
      endClaudeRound();
      endClaudeSingleTurnRound();
      endOpenRouterRound();
      endRound();
    }, delay);

    return () => clearTimeout(timeoutId);
  }, [state.status, state.lastRoundScores, state.round.table, state.round.lastCapture, animatingCard, scopaCelebration.show, setteBelloCelebration.show, endRound, isSpectatorMode, spectatorAIs, settings.cpuAI, isInstantMode, playSound, turnMs]);

  // Detect scopa and show celebration
  useEffect(() => {
    const currentHumanScopas = state.players.human.scopaCount;
    const currentCpuScopas = state.players.cpu.scopaCount;

    // In instant mode, skip celebrations entirely
    if (isInstantMode) {
      prevScopaCounts.current = { human: currentHumanScopas, cpu: currentCpuScopas };
      return;
    }

    if (currentHumanScopas > prevScopaCounts.current.human) {
      const playerName = isSpectatorMode ? aiLabel(spectatorAIs.player1, spectatorModels.player1) : undefined;
      setCelebrationActive(true); // Block input until exit animation completes
      setScopaCelebration({ show: true, player: 'human', playerName });
      playSound('scopa'); // Play scopa celebration sound
      // Auto-hide after display duration to trigger exit animation
      setTimeout(() => setScopaCelebration(prev => ({ ...prev, show: false })), 1500);
      // Fallback: ensure celebrationActive is reset even if onExitComplete doesn't fire
      setTimeout(() => setCelebrationActive(false), 2000);
    } else if (currentCpuScopas > prevScopaCounts.current.cpu) {
      const playerName = isSpectatorMode ? aiLabel(spectatorAIs.player2, spectatorModels.player2) : aiLabel(settings.cpuAI);
      setCelebrationActive(true); // Block input until exit animation completes
      setScopaCelebration({ show: true, player: 'cpu', playerName });
      playSound('scopa'); // Play scopa celebration sound
      setTimeout(() => setScopaCelebration(prev => ({ ...prev, show: false })), 1500);
      // Fallback: ensure celebrationActive is reset even if onExitComplete doesn't fire
      setTimeout(() => setCelebrationActive(false), 2000);
    }

    prevScopaCounts.current = { human: currentHumanScopas, cpu: currentCpuScopas };
  }, [state.players.human.scopaCount, state.players.cpu.scopaCount, isSpectatorMode, spectatorAIs, settings.cpuAI, isInstantMode, playSound]);

  // Detect sette bello capture and show celebration
  useEffect(() => {
    // Check who currently has the 7 of coins
    const humanHasSetteBello = state.players.human.captured.some(
      c => c.suit === 'coins' && c.value === 7
    );
    const cpuHasSetteBello = state.players.cpu.captured.some(
      c => c.suit === 'coins' && c.value === 7
    );

    const currentOwner: PlayerId | null = humanHasSetteBello ? 'human' : cpuHasSetteBello ? 'cpu' : null;

    // In instant mode, skip celebration but still track owner
    if (isInstantMode) {
      prevSetteBelloOwner.current = currentOwner;
      return;
    }

    // If someone just captured it (previous was null, now someone has it)
    // Also check celebration isn't already showing to prevent double-trigger
    if (prevSetteBelloOwner.current === null && currentOwner !== null && !setteBelloCelebration.show) {
      const playerName = currentOwner === 'human'
        ? (isSpectatorMode ? aiLabel(spectatorAIs.player1, spectatorModels.player1) : undefined)
        : (isSpectatorMode ? aiLabel(spectatorAIs.player2, spectatorModels.player2) : aiLabel(settings.cpuAI));

      // Mark as captured immediately to prevent re-triggering from other effect
      prevSetteBelloOwner.current = currentOwner;

      // Small delay to let capture animation start first
      setTimeout(() => {
        setCelebrationActive(true); // Block input until exit animation completes
        setSetteBelloCelebration({ show: true, player: currentOwner, playerName });
        playSound('setteBello'); // Play sette bello celebration sound
        // Auto-hide after display duration to trigger exit animation
        setTimeout(() => setSetteBelloCelebration(prev => ({ ...prev, show: false })), 1500);
        // Fallback: ensure celebrationActive is reset even if onExitComplete doesn't fire
        setTimeout(() => setCelebrationActive(false), 2000);
      }, 300);
    }

    // If we are in roundEnd status and the card is still on the table (currentOwner is null),
    // do NOT reset the ref. The roundEnd effect (above) handles the "virtual" ownership
    // for the celebration, and resetting it here causes an infinite loop.
    if (state.status === 'roundEnd' && currentOwner === null) {
      return;
    }

    prevSetteBelloOwner.current = currentOwner;
  }, [state.players.human.captured, state.players.cpu.captured, isSpectatorMode, spectatorAIs, settings.cpuAI, isInstantMode, playSound, setteBelloCelebration.show, state.status]);

  // Helper to reset all token stats and errors
  const resetAllTokenStats = useCallback(() => {
    resetGeminiTokenStats();
    resetGeminiSingleTurnTokenStats();
    resetGeminiFreeTokenStats();
    resetOpenAITokenStats();
    resetOpenAISingleTurnTokenStats();
    resetClaudeTokenStats();
    resetClaudeSingleTurnTokenStats();
    resetOpenRouterTokenStats();
    setTokenStats(null);
    setTokenDelta(null);
    setPlayer1TokenStats(null);
    setPlayer2TokenStats(null);
    setPlayer1TokenDelta(null);
    setPlayer2TokenDelta(null);
    // Reset API error states
    setPlayer1ApiError(null);
    setPlayer2ApiError(null);
  }, []);

  // Handle starting multiplayer mode
  const handleStartMultiplayer = useCallback(() => {
    setIsMultiplayerMode(true);
    // Clear URL join code after entering multiplayer mode
    if (window.location.pathname !== HOME_PATH || window.location.search) {
      window.history.replaceState({}, '', HOME_PATH);
    }
  }, []);

  // Handle leaving multiplayer mode
  const handleLeaveMultiplayer = useCallback(() => {
    multiplayer.leaveRoom();
    setIsMultiplayerMode(false);
    setInitialJoinCode(undefined);
    setMpOpenPile(null);
  }, [multiplayer]);

  // The round's summary comes in place of an open pile, which must not lie
  // over the next round
  const mpRoundIsOver = !!(multiplayer.roundEndData || multiplayer.gameEndData);
  useEffect(() => {
    if (mpRoundIsOver) setMpOpenPile(null);
  }, [mpRoundIsOver]);

  // ============================================================================
  // MULTIPLAYER COMPUTED VALUES
  // ============================================================================

  // Calculate valid moves for selected card in multiplayer
  const multiplayerValidMoves = useMemo(() => {
    if (!selectedCard || !multiplayer.gameState) {
      return [];
    }
    if (multiplayer.gameState.round.currentPlayer !== multiplayer.playerId) {
      return [];
    }
    return getValidMoves(selectedCard, multiplayer.gameState.round.table, 'human');
  }, [selectedCard, multiplayer.gameState, multiplayer.playerId]);

  // Check if selected card can only place in multiplayer (no capture possible)
  const multiplayerCanOnlyPlace = useMemo(() => {
    return multiplayerValidMoves.length === 1 && multiplayerValidMoves[0].capturedCards.length === 0;
  }, [multiplayerValidMoves]);

  // Get all valid capture target card IDs for multiplayer
  const multiplayerValidCaptureTargetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const move of multiplayerValidMoves) {
      for (const card of move.capturedCards) {
        ids.add(card.id);
      }
    }
    return Array.from(ids);
  }, [multiplayerValidMoves]);

  // Check if current selection forms a valid capture in multiplayer
  const multiplayerIsValidCapture = useMemo(() => {
    if (!selectedCard || selectedTableCards.length === 0) {
      return false;
    }
    const selectedIds = new Set(selectedTableCards.map(c => c.id));
    return multiplayerValidMoves.some(move => {
      if (move.capturedCards.length !== selectedTableCards.length) {
        return false;
      }
      return move.capturedCards.every(c => selectedIds.has(c.id));
    });
  }, [selectedCard, selectedTableCards, multiplayerValidMoves]);

  // ============================================================================
  // MULTIPLAYER CARD HANDLERS
  // ============================================================================

  // Handle card click in multiplayer mode
  const handleMultiplayerCardClick = useCallback((card: Card) => {
    if (!multiplayer.gameState || multiplayer.gameState.round.currentPlayer !== multiplayer.playerId) {
      return;
    }

    const tableCards = multiplayer.gameState.round.table;
    // Use 'human' as player since getValidMoves needs a PlayerId but we just need the move options
    const validMoves = getValidMoves(card, tableCards, 'human');

    // If this card is already selected, deselect it
    if (selectedCard?.id === card.id) {
      setSelectedCard(null);
      setSelectedTableCards([]);
      return;
    }

    // Select the card
    setSelectedCard(card);
    setSelectedTableCards([]);

    // If there's exactly one single-card capture, auto-select it
    const singleCaptures = validMoves.filter(m => m.capturedCards.length === 1);
    if (singleCaptures.length === 1) {
      setSelectedTableCards(singleCaptures[0].capturedCards);
    }
  }, [multiplayer.gameState, multiplayer.playerId, selectedCard]);

  // Handle card double-click in multiplayer mode (quick play)
  const handleMultiplayerCardDoubleClick = useCallback((card: Card) => {
    if (!multiplayer.gameState || multiplayer.gameState.round.currentPlayer !== multiplayer.playerId) {
      return;
    }

    const tableCards = multiplayer.gameState.round.table;
    const validMoves = getValidMoves(card, tableCards, 'human');

    // If no captures possible (all moves have empty capturedCards), place the card
    if (validMoves.every(m => m.capturedCards.length === 0)) {
      setMultiplayerPlayedCardId(card.id);
      multiplayer.playMove({
        player: multiplayer.playerId!,
        cardPlayed: card,
        capturedCards: [],
        isScopa: false,
      });
      setSelectedCard(null);
      setSelectedTableCards([]);
      return;
    }

    // Get capture options (moves with non-empty capturedCards)
    const captureOptions = validMoves.filter(m => m.capturedCards.length > 0);

    // If there's exactly one capture option, execute it
    if (captureOptions.length === 1) {
      const move = captureOptions[0];
      const isScopa = tableCards.length === move.capturedCards.length && multiplayer.gameState.round.deckCount > 0;
      setMultiplayerPlayedCardId(card.id);
      multiplayer.playMove({
        player: multiplayer.playerId!,
        cardPlayed: card,
        capturedCards: move.capturedCards,
        isScopa,
      });
      setSelectedCard(null);
      setSelectedTableCards([]);
      return;
    }

    // Multiple capture options - show choice modal
    if (captureOptions.length > 1) {
      setCaptureChoiceModal({
        isOpen: true,
        playedCard: card,
        captureOptions: captureOptions,
      });
    }
  }, [multiplayer]);

  // Handle a dragged card being released in multiplayer mode.
  // (The end of a round draws the board anew: a card held through it still has
  // the handler of the old board, so this one is asked for as it is now)
  const onlineRoundOver = useLatest(!!multiplayer.roundEndData);
  const handleMultiplayerCardDrop = useCallback((card: Card, isOverTable: boolean, handLocked: boolean) => {
    setIsDragging(false);

    // While the card was held, the opponent may have forced a move, perhaps with
    // this very card. A forced capture locks the hand before the turn passes.
    if (
      handLocked ||
      onlineRoundOver.current ||
      !multiplayer.gameState ||
      multiplayer.gameState.round.currentPlayer !== multiplayer.playerId ||
      !multiplayer.gameState.self.hand.some(c => c.id === card.id)
    ) {
      setSelectedCard(null);
      setSelectedTableCards([]);
      return;
    }

    // handleMultiplayerCardDoubleClick clears selection after move. Drag
    // cancelled (not dropped on table) - keep card selected, don't clear!
    if (isOverTable) handleMultiplayerCardDoubleClick(card);
  }, [multiplayer, handleMultiplayerCardDoubleClick, onlineRoundOver]);

  // Execute a place move in multiplayer
  const executeMultiplayerPlace = useCallback(() => {
    if (!selectedCard || !multiplayer.playerId) return;

    setMultiplayerPlayedCardId(selectedCard.id);
    multiplayer.playMove({
      player: multiplayer.playerId,
      cardPlayed: selectedCard,
      capturedCards: [],
      isScopa: false,
    });
    setSelectedCard(null);
    setSelectedTableCards([]);
  }, [selectedCard, multiplayer]);

  // Execute a capture move in multiplayer
  const captureInMultiplayer = useCallback((capturedCards: Card[]) => {
    if (!selectedCard || !multiplayer.playerId || !multiplayer.gameState) return;

    const tableCards = multiplayer.gameState.round.table;
    const isScopa = tableCards.length === capturedCards.length && multiplayer.gameState.round.deckCount > 0;

    setMultiplayerPlayedCardId(selectedCard.id);
    multiplayer.playMove({
      player: multiplayer.playerId,
      cardPlayed: selectedCard,
      capturedCards,
      isScopa,
    });
    setSelectedCard(null);
    setSelectedTableCards([]);
  }, [selectedCard, multiplayer]);
  const executeMultiplayerCapture = useCallback(
    () => captureInMultiplayer(selectedTableCards),
    [captureInMultiplayer, selectedTableCards],
  );

  // A click on a table card at the 3D table: a card that is a capture by
  // itself is taken, any other is added to the choice or removed from it
  const handleMultiplayerTableCardClick = useCallback((card: Card) => {
    if (!multiplayerValidCaptureTargetIds.includes(card.id)) return;
    if (multiplayerValidMoves.some(m => m.capturedCards.length === 1 && m.capturedCards[0].id === card.id)) {
      captureInMultiplayer([card]);
      return;
    }
    setSelectedTableCards(prev =>
      prev.some(c => c.id === card.id) ? prev.filter(c => c.id !== card.id) : [...prev, card]
    );
  }, [multiplayerValidCaptureTargetIds, multiplayerValidMoves, captureInMultiplayer]);

  // A selected card and an open choice of captures belong to the table as it was:
  // the opponent can force a move meanwhile, and the round or the match can end.
  // (The cards are compared, for a reconnection sends the same table once more)
  const onlineState = multiplayer.gameState;
  const onlineTable = onlineState && [
    onlineState.roundNumber,
    onlineState.round.currentPlayer,
    ...onlineState.self.hand.map(c => c.id),
    '|',
    ...onlineState.round.table.map(c => c.id),
  ].join(' ');
  useEffect(() => {
    setSelectedCard(null);
    setSelectedTableCards([]);
    setCaptureChoiceModal({ isOpen: false, playedCard: null, captureOptions: [] });
  }, [onlineTable, multiplayer.lastMove, multiplayer.roundEndData]);

  // Handle capture choice in multiplayer
  const handleMultiplayerCaptureChoice = useCallback((move: Move) => {
    if (!captureChoiceModal.playedCard || !multiplayer.playerId || !multiplayer.gameState) return;

    const tableCards = multiplayer.gameState.round.table;
    const isScopa = tableCards.length === move.capturedCards.length && multiplayer.gameState.round.deckCount > 0;

    setMultiplayerPlayedCardId(captureChoiceModal.playedCard.id);
    multiplayer.playMove({
      player: multiplayer.playerId,
      cardPlayed: captureChoiceModal.playedCard,
      capturedCards: move.capturedCards,
      isScopa,
    });

    setCaptureChoiceModal({ isOpen: false, playedCard: null, captureOptions: [] });
    setSelectedCard(null);
    setSelectedTableCards([]);
  }, [captureChoiceModal.playedCard, multiplayer]);

  // ============================================================================
  // END MULTIPLAYER CARD HANDLERS
  // ============================================================================

  // ============================================================================
  // MULTIPLAYER SOUNDS & ANIMATIONS EFFECT
  // ============================================================================

  // Track which move we've already processed to prevent re-processing. The move
  // itself, not its card: a new deal may open with the card that was played last.
  const lastProcessedMoveRef = useRef<typeof multiplayer.lastMove>(null);

  // Track card ID played optimistically (hide from hand before server confirms)
  const [multiplayerPlayedCardId, setMultiplayerPlayedCardId] = useState<string | null>(null);

  // Multiplayer card animation state
  const [multiplayerAnimatingCard, setMultiplayerAnimatingCard] = useState<{
    card: Card;
    phase: 'reveal' | 'moving' | 'capturing' | 'done';
    capturedCards: Card[];
    player: PlayerId;
  } | null>(null);

  // Multiplayer dealing animation state
  const [multiplayerIsDealing, setMultiplayerIsDealing] = useState(false);
  const [multiplayerDealMode, setMultiplayerDealMode] = useState<DealMode>('hands');
  const [multiplayerIsRoundStartDeal, setMultiplayerIsRoundStartDeal] = useState(false);
  // Track deck count and round number to detect deals (similar to single-player)
  const prevMultiplayerDeckCount = useRef<number | null>(null);
  const prevMpDealRoundNumber = useRef<number | null>(null);

  // Track table state for "last capture takes remaining cards" animation
  // Phase: 'highlight' shows cards with golden glow, 'exit' removes them to trigger fly animation
  const [multiplayerRoundEndAnimation, setMultiplayerRoundEndAnimation] = useState<{
    tableCards: Card[];
    lastCapture: PlayerId;
    phase: 'highlight' | 'exit';
  } | null>(null);
  // Delay showing round summary to allow animation to complete and add a pause
  const [multiplayerRoundSummaryDelay, setMultiplayerRoundSummaryDelay] = useState(false);

  // Resume AudioContext when multiplayer game starts (Chrome autoplay policy workaround)
  // The game may start after a period of inactivity while waiting for opponent
  useEffect(() => {
    if (multiplayer.gameState?.status === 'playing') {
      resumeAudio();
    }
  }, [multiplayer.gameState?.status, resumeAudio]);

  // Trigger multiplayer dealing animation by tracking deck count changes (like single-player)
  useLayoutEffect(() => {
    if (!multiplayer.gameState || multiplayer.gameState.status !== 'playing') {
      prevMultiplayerDeckCount.current = null;
      prevMpDealRoundNumber.current = null;
      return;
    }

    const currentDeckCount = multiplayer.gameState.round.deckCount;
    const currentRoundNumber = multiplayer.gameState.roundNumber;

    // On first render with game state (fresh game or after reconnect with deckCount 30)
    if (prevMultiplayerDeckCount.current === null) {
      prevMultiplayerDeckCount.current = currentDeckCount;
      prevMpDealRoundNumber.current = currentRoundNumber;

      // If deck is 30 (fresh deal: 40 - 4 table - 6 hands), trigger round start animation
      if (currentDeckCount === 30) {
        setMultiplayerIsDealing(true);
        setMultiplayerDealMode('table');
        setMultiplayerIsRoundStartDeal(true);
      }
      return;
    }

    // Check for game restart: roundNumber decreased (went from e.g. round 2 to round 1)
    // This happens when both players accept a restart mid-game
    const isGameRestart = currentRoundNumber < (prevMpDealRoundNumber.current ?? 0);
    if (isGameRestart && currentDeckCount === 30) {
      prevMpDealRoundNumber.current = currentRoundNumber;
      prevMultiplayerDeckCount.current = currentDeckCount;
      setMultiplayerIsDealing(true);
      setMultiplayerDealMode('table');
      setMultiplayerIsRoundStartDeal(true);
      return;
    }

    // Check for new round (round number increased)
    if (currentRoundNumber !== prevMpDealRoundNumber.current) {
      prevMpDealRoundNumber.current = currentRoundNumber;
      prevMultiplayerDeckCount.current = currentDeckCount;
      if (currentDeckCount === 30 && !multiplayerIsDealing) {
        setMultiplayerIsDealing(true);
        setMultiplayerDealMode('table');
        setMultiplayerIsRoundStartDeal(true);
      }
      return;
    }

    // Detect mid-round deals: deck decreased by 6 (dealt 3 cards to each player)
    const deckDecrease = prevMultiplayerDeckCount.current - currentDeckCount;
    if (deckDecrease === 6 && !multiplayerIsDealing) {
      setMultiplayerIsDealing(true);
      setMultiplayerDealMode('hands');
      setMultiplayerIsRoundStartDeal(false);
    }

    // Update tracking
    prevMultiplayerDeckCount.current = currentDeckCount;
  }, [multiplayer.gameState, multiplayerIsDealing]);

  // Handle sounds, animations, and sette bello celebration when multiplayer moves are played
  const isDealing3D = table3d.active && multiplayerIsDealing;
  const newestMultiplayerMove = useLatest(multiplayer.lastMove);
  useEffect(() => {
    if (!multiplayer.lastMove) return;
    // At the 3D table a quick answer waits until the hands have been dealt, and
    // whatever the other player does until the table is laid. One's own card,
    // sent just before the switch, is no news: it goes ahead of the answer.
    if (isDealing3D || (table3d.waiting && multiplayer.lastMove.byPlayer !== multiplayer.playerId)) return;

    // Skip if we've already processed this exact move
    if (lastProcessedMoveRef.current === multiplayer.lastMove) {
      return;
    }
    lastProcessedMoveRef.current = multiplayer.lastMove;

    const { move, byPlayer } = multiplayer.lastMove;
    const isMyMove = byPlayer === multiplayer.playerId;
    const player: PlayerId = isMyMove ? 'human' : 'cpu';

    // Clear optimistic card hiding - animation system takes over from here
    if (isMyMove) {
      setMultiplayerPlayedCardId(null);
    }

    // For your own place moves: instant, no animation (matches single-player)
    if (isMyMove && move.capturedCards.length === 0) {
      playSound('play');
      setMultiplayerAnimatingCard(null);
      multiplayer.applyPendingState();
      return;
    }

    // For your own capture moves: brief animation (matches single-player)
    if (isMyMove) {
      setMultiplayerAnimatingCard({
        card: move.cardPlayed,
        phase: 'moving',
        capturedCards: move.capturedCards,
        player,
      });

      // Brief delay, then apply state and start capture exit animation
      setTimeout(() => {
        playSound('capture');
        // Check for coins in captured cards OR if the played card is a coin (it goes to capture pile too)
        const hasCoins = move.capturedCards.some(c => c.suit === 'coins') || move.cardPlayed.suit === 'coins';
        if (hasCoins) {
          playSound('coin');
        }
        // Check for sette bello in captured cards OR if the played card is sette bello
        const hasSetteBello = move.capturedCards.some(c => c.suit === 'coins' && c.value === 7) ||
          (move.cardPlayed.suit === 'coins' && move.cardPlayed.value === 7);
        if (hasSetteBello) {
          playSound('setteBello');
          setSetteBelloCelebration({ show: true, player, playerName: multiplayer.nickname });
          setTimeout(() => setSetteBelloCelebration(prev => ({ ...prev, show: false })), 1500);
        }
        // Check for scopa (based on move.isScopa flag from server)
        if (move.isScopa) {
          playSound('scopa');
          setScopaCelebration({ show: true, player, playerName: multiplayer.nickname });
          setTimeout(() => setScopaCelebration(prev => ({ ...prev, show: false })), 1500);
        }
        // Set capturing phase AND apply state together - this triggers the table card exit animation
        setMultiplayerAnimatingCard(prev => prev ? { ...prev, phase: 'capturing' } : null);
        multiplayer.applyPendingState();
        // Wait for exit animation to complete, then clear
        setTimeout(() => {
          setMultiplayerAnimatingCard(null);
        }, turnMs('capture') ?? 900);
      }, turnMs('playerMove') ?? 400);
      return;
    }

    // For opponent moves: full animation with reveal (flip) first
    setMultiplayerAnimatingCard({
      card: move.cardPlayed,
      phase: 'reveal',
      capturedCards: move.capturedCards,
      player,
    });

    // Now, or, if the view was switched to 3D since, once that table has been laid
    const played = multiplayer.lastMove;
    const whenSeen = (next: () => void) => {
      const laid = whenLaid();
      if (!laid) next();
      else void laid.then(() => {
        if (newestMultiplayerMove.current === played) next();
      });
    };

    // Phase 2: moving to table (after flip completes)
    setTimeout(() => whenSeen(() => {
      setMultiplayerAnimatingCard(prev => prev ? { ...prev, phase: 'moving' } : null);

      // Phase 3: apply state and start capture/place exit animation
      setTimeout(() => whenSeen(() => {
        if (move.capturedCards.length > 0) {
          playSound('capture');
          // Check for coins in captured cards OR if the played card is a coin (it goes to capture pile too)
          const hasCoins = move.capturedCards.some(c => c.suit === 'coins') || move.cardPlayed.suit === 'coins';
          if (hasCoins) {
            playSound('coin');
          }
          // Check for sette bello in captured cards OR if the played card is sette bello
          const hasSetteBello = move.capturedCards.some(c => c.suit === 'coins' && c.value === 7) ||
            (move.cardPlayed.suit === 'coins' && move.cardPlayed.value === 7);
          if (hasSetteBello) {
            playSound('setteBello');
            const playerName = multiplayer.opponentNickname || t.common.opponent;
            setSetteBelloCelebration({ show: true, player, playerName });
            setTimeout(() => setSetteBelloCelebration(prev => ({ ...prev, show: false })), 1500);
          }
          // Check for scopa (based on move.isScopa flag from server)
          if (move.isScopa) {
            playSound('scopa');
            const playerName = multiplayer.opponentNickname || t.common.opponent;
            setScopaCelebration({ show: true, player, playerName });
            setTimeout(() => setScopaCelebration(prev => ({ ...prev, show: false })), 1500);
          }
          // Set capturing phase AND apply state together - triggers table card exit animation
          setMultiplayerAnimatingCard(prev => prev ? { ...prev, phase: 'capturing' } : null);
          multiplayer.applyPendingState();
          // Wait for exit animation to complete
          setTimeout(() => {
            setMultiplayerAnimatingCard(null);
          }, turnMs('capture') ?? 900);
        } else {
          playSound('play');
          // For place moves, apply state and clear animation simultaneously
          // (matches single-player behavior - card appears on table as animation disappears)
          setMultiplayerAnimatingCard(null);
          multiplayer.applyPendingState();
        }
      }), turnMs('move') ?? 500);
    }), turnMs('reveal') ?? 600);

    // No cleanup - timeouts will run to completion
    // The ref prevents re-processing the same move
  }, [multiplayer.lastMove, multiplayer.playerId, multiplayer.nickname, multiplayer.opponentNickname, playSound, multiplayer.applyPendingState, turnMs, isDealing3D, table3d.waiting, whenLaid, newestMultiplayerMove]);

  // Safety: clear animation state when lastMove is cleared (e.g., after applyPendingState)
  // This ensures the game doesn't get stuck if timeouts fail to clear the animation
  useEffect(() => {
    if (!multiplayer.lastMove && multiplayerAnimatingCard) {
      // Give a brief grace period for the animation to complete naturally (1 second,
      // or as long as the 3D table takes). Then force clear to prevent getting stuck
      const safetyTimeout = setTimeout(() => {
        setMultiplayerAnimatingCard(null);
      }, Math.max(1000, (turnMs('capture') ?? 0) + 500));
      return () => clearTimeout(safetyTimeout);
    }
  }, [multiplayer.lastMove, multiplayerAnimatingCard, turnMs]);

  // Safety: clear optimistic card hiding if server doesn't respond in time
  useEffect(() => {
    if (multiplayerPlayedCardId) {
      const timeout = setTimeout(() => {
        setMultiplayerPlayedCardId(null);
      }, 3000);
      return () => clearTimeout(timeout);
    }
  }, [multiplayerPlayedCardId]);

  // Note: Scopa celebrations are now triggered in the move animation effect above
  // based on the move.isScopa flag, not by comparing scopa counts

  // Sounds (and the sette bello celebration) for cards taken at the end of an online round
  const soundTakenCards = useCallback((cards: Card[], player: PlayerId) => {
    playSound('capture');
    if (cards.some(c => c.suit === 'coins')) {
      playSound('coin');
    }
    if (cards.some(c => c.suit === 'coins' && c.value === 7)) {
      playSound('setteBello');
      const playerName = player === 'human' ? multiplayer.nickname : (multiplayer.opponentNickname || t.common.opponent);
      setSetteBelloCelebration({ show: true, player, playerName });
      setTimeout(() => setSetteBelloCelebration(prev => ({ ...prev, show: false })), 1500);
    }
  }, [playSound, multiplayer.nickname, multiplayer.opponentNickname, t]);

  // The 3D table stays in view, so there the round's last card is played before the leftovers go
  const lastMove3D = useOnlineLastMove({
    active: table3d.active,
    state: multiplayer.gameState,
    playerId: multiplayer.playerId,
    roundEnd: multiplayer.roundEndData,
    busy: !!multiplayer.lastMove || !!multiplayerAnimatingCard || table3d.waiting,
    turnMs,
    onLanded: ({ player, card, capturedCards }) => {
      if (capturedCards.length > 0) soundTakenCards([card, ...capturedCards], player);
      else playSound('play');
    },
  });

  // Handle "last capture takes remaining cards" animation at round end
  // Uses remainingTableCards from server (not local tracking) to ensure both clients see the same cards
  // IMPORTANT: Must use useLayoutEffect to set delay BEFORE render, preventing round summary flash
  const roundEndAnimationTriggeredForRound = useRef<number>(0);
  useLayoutEffect(() => {
    // A restart or rematch begins with round 1 again. In 3D its end needs the
    // pause as well, or the summary covers the last move; the 2D table goes by
    // the round number alone.
    if (!multiplayer.gameState || (table3d.active && !multiplayer.roundEndData)) {
      roundEndAnimationTriggeredForRound.current = 0;
      return;
    }

    const currentRound = multiplayer.gameState.roundNumber;

    // When roundEndData appears, trigger delay and animation (once per round)
    if (
      multiplayer.roundEndData &&
      roundEndAnimationTriggeredForRound.current !== currentRound
    ) {
      // Start delay immediately to prevent showing round summary too soon
      // This runs synchronously before paint (useLayoutEffect) to avoid flash
      setMultiplayerRoundSummaryDelay(true);
      if (lastMove3D.pending) return;

      roundEndAnimationTriggeredForRound.current = currentRound;
      const remainingCards = multiplayer.roundEndData.remainingTableCards;

      // At the 3D table the opponent gets a moment to react before the summary
      const sweepMs = turnMs('reveal') ?? 0;
      const reactMs = turnMs('roundEnd');

      if (remainingCards.length > 0) {
        // There are cards to animate
        const lastCapture = multiplayer.roundEndData.lastCapture;
        const capturePlayer: PlayerId = lastCapture === multiplayer.playerId ? 'human' : 'cpu';

        soundTakenCards(remainingCards, capturePlayer);

        // Phase 1: highlight cards briefly
        setMultiplayerRoundEndAnimation({
          tableCards: remainingCards,
          lastCapture: capturePlayer,
          phase: 'highlight',
        });

        // Phase 2: after brief highlight, trigger exit animation by switching phase
        setTimeout(() => {
          setMultiplayerRoundEndAnimation(prev => prev ? { ...prev, phase: 'exit' } : null);
        }, sweepMs || 300);

        // Clear animation and delay after exit animation completes + pause
        setTimeout(() => {
          setMultiplayerRoundEndAnimation(null);
          setMultiplayerRoundSummaryDelay(false);
        }, reactMs !== null ? sweepMs + reactMs : 2000); // Increased from 1200ms to add ~800ms pause before summary
      } else {
        // No remaining cards, just pause briefly before showing round summary
        setTimeout(() => {
          setMultiplayerRoundSummaryDelay(false);
        }, reactMs !== null ? sweepMs + reactMs : 1200); // ~1 second pause before showing round summary
      }
    }
  }, [multiplayer.gameState, multiplayer.roundEndData, multiplayer.playerId, soundTakenCards, lastMove3D.pending, table3d.active, turnMs]);

  // Track multiplayer round history for game end screen
  const prevMultiplayerRoundNumber = useRef<number>(0);
  useEffect(() => {
    if (!multiplayer.roundEndData || !multiplayer.gameState || !multiplayer.playerId) return;

    const roundNumber = multiplayer.gameState.roundNumber;
    // Only add if this is a new round (prevents duplicates)
    if (roundNumber <= prevMultiplayerRoundNumber.current) return;
    prevMultiplayerRoundNumber.current = roundNumber;

    const myId = multiplayer.playerId;
    const oppId = myId === 'player1' ? 'player2' : 'player1';

    const entry: RoundHistoryEntry = {
      roundNumber,
      scores: {
        human: multiplayer.roundEndData.scores[myId],
        cpu: multiplayer.roundEndData.scores[oppId],
      },
    };

    setMultiplayerRoundHistory(prev => [...prev, entry]);
  }, [multiplayer.roundEndData, multiplayer.gameState, multiplayer.playerId]);

  // Clear multiplayer round history when leaving multiplayer or starting a new game
  // (a rematch or a restart: round 1 is under way, and not just over)
  const multiplayerMatchIsNew = !multiplayer.gameState ||
    (multiplayer.gameState.roundNumber === 1 && !multiplayer.roundEndData && !multiplayer.gameEndData);
  useEffect(() => {
    if (multiplayerMatchIsNew && multiplayerRoundHistory.length > 0) {
      setMultiplayerRoundHistory([]);
      prevMultiplayerRoundNumber.current = 0;
    }
  }, [multiplayerMatchIsNew, multiplayerRoundHistory.length]);

  // Track multiplayer game starts for analytics. Both the initial
  // GAME_START and a rematch's NEW_GAME_STARTED surface as "gameState
  // present with no gameEndData"; the ref re-arms when a game ends or the
  // room is left, so each game fires exactly once. (Known epsilon: a page
  // reload + reconnect mid-game resets the ref and re-fires.)
  const multiplayerStartTracked = useRef(false);
  useEffect(() => {
    if (multiplayer.gameState && !multiplayer.gameEndData) {
      if (!multiplayerStartTracked.current) {
        multiplayerStartTracked.current = true;
        trackGameStarted({ game: 'scopa', mode: 'multiplayer', opponent: 'human', view: viewShown.current });
      }
    } else {
      multiplayerStartTracked.current = false;
    }
  }, [multiplayer.gameState, multiplayer.gameEndData, viewShown]);

  // Record multiplayer game to stats when game ends
  const multiplayerGameRecorded = useRef(false);
  useEffect(() => {
    // Record game when gameEndData appears (game is over)
    if (multiplayer.gameEndData && !multiplayer.gameEndData.seenBefore && multiplayer.playerId && multiplayer.opponentNickname && multiplayer.targetScore && !multiplayerGameRecorded.current) {
      const myId = multiplayer.playerId;
      const oppId = myId === 'player1' ? 'player2' : 'player1';

      recordGame(
        'multiplayer',
        multiplayer.gameEndData.finalScores[myId],
        multiplayer.gameEndData.finalScores[oppId],
        multiplayer.gameState?.roundNumber ?? 1,
        multiplayer.targetScore,
        multiplayer.opponentNickname // Use opponent nickname as "model" for accumulation
      );
      multiplayerGameRecorded.current = true;
      trackGameCompleted({ game: 'scopa', mode: 'multiplayer', opponent: 'human', view: viewShown.current });

      // Play victory sound (only if we won)
      const won = multiplayer.gameEndData.finalScores[myId] > multiplayer.gameEndData.finalScores[oppId];
      if (won) {
        playSound('victory');
      }
      noteGameFinished(won);
    }

    // Reset flag when gameEndData is cleared (new game started)
    if (!multiplayer.gameEndData) {
      multiplayerGameRecorded.current = false;
    }
  }, [multiplayer.gameEndData, multiplayer.playerId, multiplayer.opponentNickname, multiplayer.targetScore, multiplayer.gameState?.roundNumber, recordGame, playSound, viewShown]);

  // Handle starting a new game (wraps startGame to reset token stats)
  const handleStartGame = useCallback((targetScore: number, gameMode: 'pvsCPU' | 'cpuVsCPU') => {
    // Enforce 11-point limit for free AI games
    const effectiveScore = isGeminiFree(settings.cpuAI) ? Math.min(targetScore, 11) : targetScore;

    // Anonymous player analytics: one event per game the visitor actually
    // plays. Watch mode (cpuVsCPU) is spectating, not playing — excluded.
    if (gameMode === 'pvsCPU') {
      trackGameStarted({ game: 'scopa', mode: 'solo', opponent: isLLMAI(settings.cpuAI) ? 'ai' : 'cpu', view: viewShown.current });
    }

    // Reset token stats for all LLM types
    resetAllTokenStats();
    cancelOnDeviceRequests();
    cancelOpenRouterRequests();
    // Load the on-device model while the cards are dealt.
    if (gameMode === 'pvsCPU' && isOnDeviceAIType(settings.cpuAI)) prewarmAppleAI('cpu');
    if (gameMode === 'cpuVsCPU' && isOnDeviceAIType(spectatorAIs.player1)) prewarmAppleAI('p1');
    if (gameMode === 'cpuVsCPU' && isOnDeviceAIType(spectatorAIs.player2)) prewarmAppleAI('p2');
    // Start fresh sessions for all LLM types (no-op if not active)
    startGeminiRound();
    startGeminiSingleTurnRound();
    startGeminiFreeRound();
    newGeminiFreeGame(); // New game = new gameId for rate limiting
    startOpenAIRound();
    startOpenAISingleTurnRound();
    startClaudeRound();
    startClaudeSingleTurnRound();
    startOpenRouterRound();
    // Clear any previous reasoning/move data
    setLastMoveData({ cpu: null, human: null });

    // Use worker mode ONLY for instant mode with sync AIs (no animations needed)
    // For other speeds, use main thread to preserve animations and UI
    if (gameMode === 'cpuVsCPU' && canUseWorker && settings.animationSpeed === 'instant') {
      // Use Web Worker for instant background simulation
      setUseWorkerMode(true);
      setWorkerFinalState(null); // Clear any previous final state
      startSimulation({
        player1AI: spectatorAIs.player1 as CPUType,
        player2AI: spectatorAIs.player2 as CPUType,
        targetScore: effectiveScore,
        delayMs: 0,
      });
    } else {
      // Use main thread for animations, LLM AIs, or player vs CPU
      setUseWorkerMode(false);
      startGame(effectiveScore, gameMode);
    }
  }, [startGame, resetAllTokenStats, canUseWorker, startSimulation, spectatorAIs, settings.animationSpeed, settings.cpuAI, isGeminiFree, isLLMAI, viewShown]);

  // Handle new game request
  const handleNewGame = useCallback(() => {
    if (activeState.status === 'playing' || workerIsRunning) {
      setConfirmNewGame(true);
    } else {
      if (useWorkerMode) {
        stopSimulation();
        setUseWorkerMode(false);
      }
      resetAllTokenStats();
      resetGame();
    }
  }, [activeState.status, workerIsRunning, useWorkerMode, stopSimulation, resetGame, resetAllTokenStats]);

  const confirmAndStartNewGame = useCallback(() => {
    setConfirmNewGame(false);
    if (useWorkerMode) {
      stopSimulation();
      setUseWorkerMode(false);
      setWorkerFinalState(null);
    }
    resetAllTokenStats();
    resetGame();
  }, [useWorkerMode, stopSimulation, resetGame, resetAllTokenStats]);

  // Seeded from the mount-time status: a session can restore directly
  // into 'gameEnd' (tab closed at the end screen, state persisted), and
  // that game was already recorded last session — re-recording it would
  // duplicate the stats entry and the GAME_COMPLETED analytics event.
  const gameRecorded = useRef(activeState.status === 'gameEnd');
  /** Puts a finished match against the computer into the statistics. */
  const recordFinishedMatch = useCallback(() => {
    const opponentModel = isOpenAIAI(settings.cpuAI)
      ? settings.openaiModel
      : isOpenRouterAI(settings.cpuAI)
      ? settings.openrouterModel
      : isClaudeAI(settings.cpuAI)
        ? settings.claudeModel
        : isGeminiAI(settings.cpuAI)
          ? settings.geminiModel
          : isGeminiFree(settings.cpuAI)
            ? FREE_AI_MODEL
            : undefined;

    // Determine AI mode for LLM opponents
    const isLLMOpponent = isLLMAI(settings.cpuAI);
    const isCloudLLM = hasTokenAccounting(settings.cpuAI);
    const isMultiTurn = isCloudLLM
      ? !settings.cpuAI.includes('singleturn')
      : undefined;
    const useThinking = isCloudLLM
      ? (isGeminiFree(settings.cpuAI) ? true : settings.useThinking)
      : undefined;

    recordGame(
      settings.cpuAI,
      activeState.scores.human,
      activeState.scores.cpu,
      activeState.roundNumber,
      activeState.targetScore,
      opponentModel,
      isMultiTurn,
      useThinking
    );
    gameRecorded.current = true;
    trackGameCompleted({ game: 'scopa', mode: 'solo', opponent: isLLMOpponent ? 'ai' : 'cpu', view: viewShown.current });
  }, [activeState.scores, activeState.roundNumber, activeState.targetScore, settings.cpuAI, settings.openaiModel, settings.openrouterModel, settings.claudeModel, settings.geminiModel, settings.useThinking, recordGame, isOpenAIAI, isOpenRouterAI, isClaudeAI, isGeminiAI, isGeminiFree, isLLMAI, hasTokenAccounting, viewShown]);

  // ============================================================================
  // RUNTIME GAME SWITCH (Scopa ⇄ Briscola)
  // ============================================================================
  // Leaving semantics are those of "New Game" / "Quit": anything in progress
  // is abandoned only after the existing confirmation, and cancelling the
  // dialog leaves the current game untouched. App.tsx swaps the mounted
  // game once this component has cleaned up after itself.

  const performSwitchGame = useCallback((target: GameId) => {
    setConfirmSwitchGame(null);
    if (!onSwitchGame) return;
    if (useWorkerMode) {
      stopSimulation();
      setUseWorkerMode(false);
      setWorkerFinalState(null);
    }
    if (inMultiplayerFlow) {
      // Tells the server, closes the socket and clears the stored session,
      // so nothing tries to reconnect to this room from the other game.
      multiplayer.leaveRoom();
      setIsMultiplayerMode(false);
      setInitialJoinCode(undefined);
    }
    resetAllTokenStats();
    // Discard ONLY a game this instance is showing (the user has just
    // confirmed that). From the start screen there is nothing to discard,
    // and a save written by another tab / a game that never mounted here
    // must survive — so never touch the persisted game unconditionally.
    // The explicit clear is needed because this component unmounts before
    // its persistence effect could observe the idle state.
    if (activeState.status !== 'idle') {
      resetGame();
      clearPersistedGame();
    }
    // Invalidate in-flight AI turns NOW (synchronously, before the parent
    // unmounts us): the reducer's idle-state effect will not run for an
    // unmounting instance, and a pending LLM reply must find the epoch
    // already advanced when it resolves.
    gameEpoch.current += 1;
    cancelOnDeviceRequests();
    cancelOpenRouterRequests();
    onSwitchGame(target);
  }, [onSwitchGame, useWorkerMode, stopSimulation, inMultiplayerFlow, multiplayer, resetAllTokenStats, resetGame, activeState.status]);

  /** A match against the computer that would be lost by leaving it. */
  const soloInProgress =
    activeState.status === 'playing' || activeState.status === 'roundEnd' || workerIsRunning;

  const requestSwitchGame = useCallback((target: GameId) => {
    if (target === 'scopa') return;
    const multiplayerInProgress = inMultiplayerFlow && !!multiplayer.roomCode;
    if (soloInProgress || multiplayerInProgress) {
      setConfirmSwitchGame(target);
    } else {
      performSwitchGame(target);
    }
  }, [soloInProgress, inMultiplayerFlow, multiplayer.roomCode, performSwitchGame]);

  // Passed to the start screen and every Settings modal; undefined hides the
  // switcher entirely (itch builds).
  const switchGameProp = onSwitchGame ? requestSwitchGame : undefined;

  // ============================================================================
  // INVITATIONS (native deep links while this game is on screen, and the
  // link the page was opened with when a saved match covers its lobby)
  // ============================================================================
  // Same leaving semantics as the game switch: a match or room in progress
  // is abandoned only after the confirmation; cancelling keeps it and
  // drops the invitation. An invitation for the other game hands over to
  // it with the code, so it mounts straight into its join lobby.
  const applyInvite = useCallback((code: string) => {
    setConfirmInvite(null);
    onInviteHandled?.();
    const target = gameFromRoomCode(code) ?? DEFAULT_GAME;
    if (useWorkerMode) {
      stopSimulation();
      setUseWorkerMode(false);
      setWorkerFinalState(null);
    }
    // (Not where a seat in that very room is kept)
    if ((inMultiplayerFlow || storedMpRoom() !== null) && storedMpRoom() !== code) {
      multiplayer.leaveRoom();
      setIsMultiplayerMode(false);
      setInitialJoinCode(undefined);
    }
    if (activeState.status !== 'idle') {
      // The last round's summary: the match is over, only its result has not
      // been looked at yet
      if (activeState.status === 'roundEnd' && activeState.isGameOver && activeState.gameMode === 'pvsCPU') recordFinishedMatch();
      resetAllTokenStats();
      resetGame();
      clearPersistedGame();
    }
    gameEpoch.current += 1;
    cancelOnDeviceRequests();
    cancelOpenRouterRequests();
    if (target !== 'scopa') {
      onSwitchGame?.(target, { joinCode: code });
      return;
    }
    // A stored session for a DIFFERENT room would auto-reconnect there
    // instead of joining the invitation (mirrors getInitialJoinCode).
    try {
      const stored = storage.get(MP_SESSION_KEY);
      if (stored && JSON.parse(stored).roomCode !== code) storage.remove(MP_SESSION_KEY);
    } catch {
      try { storage.remove(MP_SESSION_KEY); } catch { /* ignore */ }
    }
    window.history.replaceState({}, '', invitePath(code));
    setInitialJoinCode(code);
    setIsMultiplayerMode(true);
  }, [onInviteHandled, onSwitchGame, useWorkerMode, stopSimulation, inMultiplayerFlow, multiplayer, activeState.status, activeState.isGameOver, activeState.gameMode, recordFinishedMatch, resetAllTokenStats, resetGame]);

  /**
   * Whether this invitation takes the player out of another room: the one on
   * screen, or one in which a seat is kept, also while the server cannot be
   * reached or while the invitation's game is not the one on screen.
   */
  const leavesOtherRoom = (code: string) =>
    ((multiplayer.roomCode !== null || storedMpRoom() !== null) && storedMpRoom() !== code) || replacesSeat(code);
  useEffect(() => {
    if (!pendingInvite) return;
    // Already in this room, or on the way back to it: leaving would give up the
    // seat. (The same link tapped again)
    if (pendingInvite === (multiplayer.roomCode ?? initialJoinCode)) {
      setConfirmInvite(null); // The link tapped last counts
      onInviteHandled?.();
      return;
    }
    if (soloInProgress || leavesOtherRoom(pendingInvite)) setConfirmInvite(pendingInvite);
    else applyInvite(pendingInvite);
    // React only when a new invitation arrives, not on every state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInvite]);

  // The page was opened with an invitation, but the saved match has come back
  // on top of its lobby. Until the player answers, the address keeps naming the
  // room, so that a reload asks again.
  const coveredInvite =
    initialJoinCode !== undefined && activeState.status !== 'idle' && storedMpRoom() === null
      ? initialJoinCode
      : null;
  useLayoutEffect(() => {
    if (!coveredInvite) return;
    // The player had a seat in that room, but it is gone: no reason to give up the match
    if (hadSession) setInitialJoinCode(undefined);
    // Only the result of a finished match is in the way: nothing to ask
    else if (activeState.status === 'gameEnd') applyInvite(coveredInvite);
    // Not when a match that plays on behind the question comes to its end
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coveredInvite]);
  const inviteToConfirm = confirmInvite ?? (hadSession ? null : coveredInvite);
  const leavingRoom = inviteToConfirm !== null && leavesOtherRoom(inviteToConfirm);

  const inviteDialog = (
    <ConfirmDialog
      isOpen={inviteToConfirm !== null}
      title={t.game.inviteJoinTitle}
      // (A room can lie over a saved match: then both are given up. Neither is
      // left when the server says meanwhile that the room is gone)
      message={[
        leavingRoom && t.game.switchGameMessageMultiplayer,
        (soloInProgress || (!leavingRoom && activeState.status !== 'idle')) && t.game.inviteJoinMessage(GAME_NAMES.scopa),
      ].filter(Boolean).join(' ')}
      confirmLabel={t.game.inviteJoinConfirm}
      onConfirm={() => {
        if (inviteToConfirm) applyInvite(inviteToConfirm);
      }}
      onCancel={() => {
        setConfirmInvite(null);
        if (coveredInvite) setInitialJoinCode(undefined);
        onInviteHandled?.();
      }}
    />
  );

  const switchGameDialog = (
    <ConfirmDialog
      isOpen={confirmSwitchGame !== null}
      title={t.game.switchGameTitle(GAME_NAMES[confirmSwitchGame ?? 'briscola'])}
      message={
        inMultiplayerFlow && multiplayer.roomCode
          ? t.game.switchGameMessageMultiplayer
          : t.game.switchGameMessage(GAME_NAMES.scopa)
      }
      confirmLabel={t.game.switchGameConfirm}
      onConfirm={() => {
        if (confirmSwitchGame) performSwitchGame(confirmSwitchGame);
      }}
      onCancel={() => setConfirmSwitchGame(null)}
    />
  );

  // Handle play again from game end screen (also resets worker mode)
  const handlePlayAgain = useCallback(() => {
    if (useWorkerMode) {
      stopSimulation();
      setUseWorkerMode(false);
      setWorkerFinalState(null);
    }
    resetAllTokenStats();
    resetGame();
  }, [useWorkerMode, stopSimulation, resetGame, resetAllTokenStats]);

  // Handle AI selection change
  const handleSelectAI = useCallback((ai: ExtendedAIType) => {
    updateSetting('cpuAI', ai);
  }, [updateSetting]);

  // Handle spectator AI selection
  const handleSelectSpectatorAI = useCallback((player: 'player1' | 'player2', ai: ExtendedAIType) => {
    setSpectatorAIs(prev => ({ ...prev, [player]: ai }));
  }, []);

  // Get AI for current player in spectator mode
  const getAIForPlayer = useCallback((player: PlayerId): ExtendedAIType => {
    if (player === 'human') {
      return spectatorAIs.player1;
    }
    return spectatorAIs.player2;
  }, [spectatorAIs]);

  // Handle next round (wraps nextRound to start fresh chat session)
  const handleNextRound = useCallback(() => {
    cancelOnDeviceRequests();
    cancelOpenRouterRequests();
    // Start fresh sessions for all LLM types (no-op if not active)
    startGeminiRound();
    startGeminiSingleTurnRound();
    startGeminiFreeRound();
    startOpenAIRound();
    startOpenAISingleTurnRound();
    startClaudeRound();
    startClaudeSingleTurnRound();
    startOpenRouterRound();
    // Clear reasoning/move data from previous round
    setLastMoveData({ cpu: null, human: null });
    nextRound();
  }, [nextRound]);

  // Handle opening settings - pause spectator mode if active
  const handleOpenSettings = useCallback(() => {
    if (isSpectatorMode) {
      pausedBeforeSettings.current = isSpectatorPaused;
      setIsSpectatorPaused(true);
    }
    setShowSettings(true);
  }, [isSpectatorMode, isSpectatorPaused]);

  // Handle closing settings - restore previous pause state
  const handleCloseSettings = useCallback(() => {
    setShowSettings(false);
    if (isSpectatorMode) {
      setIsSpectatorPaused(pausedBeforeSettings.current);
    }
  }, [isSpectatorMode]);

  // Handle opening stats modal
  const handleOpenStats = useCallback(() => {
    setShowStats(true);
  }, []);

  // Handle opening rules modal
  const handleOpenRules = useCallback(() => {
    setShowRules(true);
  }, []);

  // Record game stats when game ends (only for player vs CPU mode).
  useEffect(() => {
    // Only record for player vs CPU games
    if (activeState.gameMode !== 'pvsCPU') {
      gameRecorded.current = false;
      return;
    }

    // Record when game reaches 'gameEnd' status (only once)
    if (activeState.status === 'gameEnd' && !gameRecorded.current) {
      recordFinishedMatch();
      noteGameFinished(activeState.scores.human > activeState.scores.cpu);

      // Play victory celebration sound
      playSound('victory');
    }

    // Reset flag when game starts fresh
    if (activeState.status === 'idle') {
      gameRecorded.current = false;
    }
  }, [activeState.status, activeState.gameMode, activeState.scores, activeState.roundNumber, activeState.targetScore, recordFinishedMatch, playSound]);

  // Human turn auto-play in spectator mode (with animation)
  // Uses same cpuAnimationScheduled ref since only one player moves at a time
  useEffect(() => {
    if (!isSpectatorMode || isSpectatorPaused || table3d.waiting) return;
    if (state.round.currentPlayer !== 'human' || state.status !== 'playing') {
      cpuAnimationScheduled.current = false;
      return;
    }

    // Wait for celebration animations to complete
    if (scopaCelebration.show || setteBelloCelebration.show) return;

    // Wait for dealing animation to complete
    if (isDealing) return;

    // Don't start new animation if one is in progress, already scheduled, or API request in flight
    if (animatingCard || cpuAnimationScheduled.current || aiRequestInFlight.current === gameEpoch.current) return;

    const humanHand = state.players.human.hand;
    if (humanHand.length === 0) return;

    // Mark as scheduled to prevent double-firing
    cpuAnimationScheduled.current = true;

    // Add delay for UX (scaled by animation speed)
    const baseDelay = 500 + Math.random() * 500;
    const delay = getAnimationDelay(baseDelay);
    const timeoutId = setTimeout(async () => {
      const epoch = gameEpoch.current;
      const ai = getAIPlayer(spectatorAIs.player1, spectatorModels.player1, 'p1');

      let moveToExecute: Move;
      let reasoning: string | null = null;
      let fallback = false;
      let servedModel: string | undefined;
      if (isAsyncAI(ai)) {
        // Mark API request in flight to prevent re-triggering on pause/unpause
        aiRequestInFlight.current = epoch;
        try {
          // Async AI (e.g., Gemini) - build extended context and await
          const context = buildLLMContext(humanHand, state.round.table, 'human');
          moveToExecute = await ai.selectMove(context);
          if (gameEpoch.current !== epoch) {
            // Game was reset while waiting — drop the stale move.
            cpuAnimationScheduled.current = false;
            return;
          }
          // Capture reasoning from LLM AI (they all have lastReasoning property)
          reasoning = (ai as { lastReasoning?: string }).lastReasoning || null;
          fallback = (ai as { lastMoveWasFallback?: boolean }).lastMoveWasFallback === true;
          servedModel = (ai as { lastServedModel?: string }).lastServedModel;
          // Clear any previous error on success
          setPlayer1ApiError(null);
          // Update token stats after async AI move (player1 in spectator mode)
          updatePlayerTokenStats('player1');
        } catch (err) {
          if (gameEpoch.current !== epoch) {
            cpuAnimationScheduled.current = false;
            return;
          }
          // Set error state for display
          const errorMessage = err instanceof Error ? err.message : t.game.apiCallFailed;
          setPlayer1ApiError(errorMessage);
          console.error('AI API error:', err);
          // Fall back to heuristic AI for this move
          const fallbackAI = AI_PLAYERS.heuristic;
          moveToExecute = fallbackAI.selectMove({
            hand: humanHand,
            table: state.round.table,
            player: 'human',
          });
          reasoning = null;
        } finally {
          if (aiRequestInFlight.current === epoch) {
            aiRequestInFlight.current = null;
          }
        }
      } else {
        // Sync AI. Route 'expert' through the real ISMCTS solver (see
        // matching note in the cpu turn effect above).
        if (spectatorAIs.player1 === 'expert') {
          moveToExecute = selectExpertMoveWithState(state);
        } else {
          moveToExecute = ai.selectMove({
            hand: humanHand,
            table: state.round.table,
            player: 'human',
          });
        }
        reasoning = null; // Non-LLM AIs don't provide reasoning
      }

      // Update last move data for reasoning modal (capture table state BEFORE move)
      if (reasoning) {
        setLastMoveData(prev => ({
          ...prev,
          human: {
            cardPlayed: moveToExecute.cardPlayed,
            tableCards: [...state.round.table], // Snapshot of table before move
            capturedCards: moveToExecute.capturedCards,
            reasoning,
            fallback,
            servedModel,
            player: 'human',
            aiName: aiLabel(spectatorAIs.player1, spectatorModels.player1),
            opponentHandCount: state.players.cpu.hand.length,
            otherHandCards: humanHand.filter(c => c.id !== moveToExecute.cardPlayed.id),
          },
        }));
      }

      // Switched to 3D while deciding: the move waits until the table is laid,
      // and holds the turn, or the effect would ask for another one. (No await
      // in 2D, where the move follows at once.)
      const laid = whenLaid();
      if (laid) {
        aiRequestInFlight.current = epoch;
        await laid;
        if (aiRequestInFlight.current === epoch) aiRequestInFlight.current = null;
      }

      // Abandon if the game was reset while deciding.
      if (gameEpoch.current !== epoch) {
        cpuAnimationScheduled.current = false;
        return;
      }

      // Start animation: reveal phase (flip card in place)
      setAnimatingCard({
        card: moveToExecute.cardPlayed,
        phase: 'reveal',
        capturedCards: moveToExecute.capturedCards,
        player: 'human',
      });

      // Phase 2: moving to table (after flip completes)
      setTimeout(async () => {
        // Switched to 3D since: the rest is shown there. (No await in 2D.)
        const laid = whenLaid();
        if (laid) await laid;
        if (gameEpoch.current !== epoch) {
          setAnimatingCard(null);
          cpuAnimationScheduled.current = false;
          return;
        }
        setAnimatingCard(prev => prev ? { ...prev, phase: 'moving' } : null);

        // Phase 3: execute move and show capture (after card reaches table)
        setTimeout(async () => {
          const laid = whenLaid();
          if (laid) await laid;
          if (gameEpoch.current !== epoch) {
            setAnimatingCard(null);
            cpuAnimationScheduled.current = false;
            return;
          }
          playCard(moveToExecute);
          // Play appropriate sound
          playSound(moveToExecute.capturedCards.length > 0 ? 'capture' : 'play');
          // Play coin sound if any denari captured (including the played card)
          if (moveToExecute.capturedCards.length > 0 &&
            (moveToExecute.cardPlayed.suit === 'coins' || moveToExecute.capturedCards.some(c => c.suit === 'coins'))) {
            playSound('coin');
          }
          // Record last move for LLM context
          lastMoves.current.human = moveToExecute;
          if (moveToExecute.capturedCards.length > 0) {
            setAnimatingCard(prev => prev ? { ...prev, phase: 'capturing' } : null);
            // Phase 4: done (wait for cards to fly to pile)
            setTimeout(() => {
              setAnimatingCard(null);
              cpuAnimationScheduled.current = false;
            }, turnMs('capture') ?? getAnimationDelay(900));
          } else {
            setAnimatingCard(null);
            cpuAnimationScheduled.current = false;
          }
        }, turnMs('move') ?? getAnimationDelay(500));
      }, turnMs('reveal') ?? getAnimationDelay(600));  // Give more time for flip animation
    }, delay);

    return () => {
      clearTimeout(timeoutId);
      // Only reset scheduled flag if we're cleaning up before animation started and no API request in flight
      if (!animatingCard && aiRequestInFlight.current === null) {
        cpuAnimationScheduled.current = false;
      }
    };
  }, [isSpectatorMode, isSpectatorPaused, state.round.currentPlayer, state.status, state.players.human.hand, state.round.table, spectatorAIs.player1, playCard, animatingCard, scopaCelebration.show, setteBelloCelebration.show, isDealing, table3d.waiting, whenLaid, turnMs, getAnimationDelay, getAIPlayer, buildLLMContext, playSound]);

  // ============================================================================
  // MULTIPLAYER GAME RENDERING (must come before idle check)
  // ============================================================================

  // Multiplayer game is active - render multiplayer UI
  // This check must come BEFORE the idle check because activeState.status
  // remains 'idle' during multiplayer (we're not using the local game state)
  if (multiplayer.gameState) {
    const mpState = multiplayer.gameState;
    const isMyTurn = mpState.round.currentPlayer === multiplayer.playerId;
    // (A forced last card ends the round without a new table: the state still shows my turn)
    const handLocked = !isMyTurn || !!multiplayerAnimatingCard || multiplayerIsDealing || !!multiplayer.roundEndData;
    const myId = multiplayer.playerId!;
    const oppId = myId === 'player1' ? 'player2' : 'player1';
    const { roundEndData, gameEndData } = multiplayer;
    const roundEndSettled = !multiplayerAnimatingCard && !multiplayerRoundEndAnimation && !multiplayerRoundSummaryDelay;
    const turnTimer = multiplayer.turnTimerEnabled && multiplayer.turnTimerSeconds !== null && (
      <TurnTimer
        secondsRemaining={multiplayer.turnTimerSeconds}
        isMyTurn={isMyTurn}
        canForceMove={multiplayer.canForceMove}
        onForceMove={multiplayer.forceMove}
      />
    );
    // A dealing step is over (either view), as in single player
    const advanceMultiplayerDealing = () => {
      if (multiplayerDealMode === 'table' && multiplayerIsRoundStartDeal) {
        // Phase 1 complete: enter pause phase (table cards appear, no animation)
        playSound('deal');
        setMultiplayerDealMode('pause');
      } else if (multiplayerDealMode === 'pause' && multiplayerIsRoundStartDeal) {
        // Pause complete: start dealing hands
        setMultiplayerDealMode('hands');
      } else {
        // Hands phase complete (or mid-round deal): finish dealing
        playSound('deal');
        setMultiplayerIsDealing(false);
        setMultiplayerIsRoundStartDeal(false);
      }
    };
    const hideScopa = () => setScopaCelebration(prev => ({ ...prev, show: false }));
    const hideSetteBello = () => setSetteBelloCelebration(prev => ({ ...prev, show: false }));
    // In 3D new hands wait in the deck until the last capture is done
    const dealHeld = multiplayerIsDealing && !multiplayerIsRoundStartDeal &&
      (!!multiplayerAnimatingCard || scopaCelebration.show || setteBelloCelebration.show);

    const roundEnd3D = lastMove3D.roundEnd;

    // The keyed element is the same one behind the board and the summaries
    const scene = table3d.active && (
      <ScopaOnlineTable3D
        key="table3d"
        table3d={table3d}
        settings={{ ...settings, animationSpeed: table3dSpeed }}
        covered={roundEndSettled && (!!roundEndData || !!gameEndData)}
        game={{
          state: lastMove3D.state ?? mpState,
          playerId: myId,
          dealing: multiplayerIsDealing ? multiplayerDealMode : null,
          dealHeld,
          moving: multiplayerAnimatingCard ?? lastMove3D.moving,
          sentCardId: multiplayerPlayedCardId,
          selection: { card: selectedCard, targetIds: isMyTurn ? multiplayerValidCaptureTargetIds : [], chosen: selectedTableCards },
          blocked: !!multiplayerAnimatingCard || multiplayerIsDealing || table3d.waiting,
          leftovers: roundEnd3D && {
            cards: roundEnd3D.remainingTableCards,
            taker: roundEnd3D.lastCapture === myId ? 'human' : 'cpu',
            stillLying: roundEnd3D.remainingTableCards.length > 0 && !roundEndSettled &&
              multiplayerRoundEndAnimation?.phase !== 'exit',
          },
          roundScores: roundEnd3D && { human: roundEnd3D.scores[myId], cpu: roundEnd3D.scores[oppId] },
          finalScores: gameEndData && { human: gameEndData.finalScores[myId], cpu: gameEndData.finalScores[oppId] },
        }}
        names={{ human: multiplayer.nickname || t.common.you, cpu: multiplayer.opponentNickname || t.common.opponent }}
        pileStats={settings.showPileStats && multiplayer.pileStatsEnabled}
        timer={turnTimer}
        onOpenPile={multiplayer.pileViewEnabled ? (seat) => setMpOpenPile(seat === 'human' ? 'self' : 'opponent') : undefined}
        move={{
          selected: selectedCard,
          canOnlyPlace: multiplayerCanOnlyPlace,
          chosen: selectedTableCards,
          isValidCapture: multiplayerIsValidCapture,
          onPlace: executeMultiplayerPlace,
          onCapture: executeMultiplayerCapture,
        }}
        handlers={{
          onCardClick: handleMultiplayerCardClick,
          onCardDoubleClick: handleMultiplayerCardDoubleClick,
          onDragStart: handleCardDragStart,
          onDrop: (card, overTable) => handleMultiplayerCardDrop(card, overTable, handLocked),
          onTableCardClick: handleMultiplayerTableCardClick,
        }}
        scopa={scopaCelebration}
        setteBello={setteBelloCelebration}
        onScopaShown={hideScopa}
        onSetteBelloShown={hideSetteBello}
        menu={{
          onNewGame: multiplayer.requestRestart,
          onQuitGame: handleLeaveMultiplayer,
          onOpenRules: handleOpenRules,
          onOpenStats: handleOpenStats,
          onOpenSettings: handleOpenSettings,
        }}
      />
    );

    // Multiplayer round end screen (delay while card animation and last-capture animation play)
    // Also wait for card animation to complete before showing round summary
    if (roundEndData && roundEndSettled) {
      // Check if this is the final round (game is over after this round)
      const isFinalRound = !!gameEndData;
      const cumulative = roundEndData.cumulativeScores;
      const tiedScore =
        !isFinalRound && multiplayer.targetScore && cumulative[myId] === cumulative[oppId] && cumulative[myId] >= multiplayer.targetScore
          ? cumulative[myId]
          : undefined;

      return (
        <DeckProvider deck={settings.deck}>
          {scene}
          <RoundEndScreen
            roundNumber={mpState.roundNumber}
            humanScore={roundEndData.scores[myId]}
            cpuScore={roundEndData.scores[oppId]}
            cumulativeHuman={roundEndData.cumulativeScores[myId]}
            cumulativeCpu={roundEndData.cumulativeScores[oppId]}
            humanCaptured={roundEndData.capturedCards[myId]}
            cpuCaptured={roundEndData.capturedCards[oppId]}
            humanScopaCaptures={roundEndData.scopaCaptures[myId]}
            cpuScopaCaptures={roundEndData.scopaCaptures[oppId]}
            onNextRound={multiplayer.continueToNextRound}
            player1Name="You"
            player2Name={multiplayer.opponentNickname || t.common.opponent}
            nextRoundRequested={multiplayer.nextRoundRequests.has(myId)}
            opponentRequestedNextRound={multiplayer.nextRoundRequests.has(oppId)}
            opponentName={multiplayer.opponentNickname || t.common.opponent}
            isGameOver={isFinalRound}
            tiedScore={tiedScore}
            onShowGameEnd={multiplayer.clearRoundEnd}
            onLeaveGame={isFinalRound ? undefined : handleLeaveMultiplayer}
          />
          {/* After the last round nobody has to come back: the result can be looked at alone */}
          {!multiplayer.isOpponentConnected && !isFinalRound && (
            <OpponentDisconnected
              opponentNickname={multiplayer.opponentNickname}
              onLeaveRoom={handleLeaveMultiplayer}
            />
          )}
          {inviteDialog}
        </DeckProvider>
      );
    }

    // Multiplayer game end screen (only show if round summary has been dismissed)
    // Wait for all animations and round summary to complete first
    if (gameEndData && !roundEndData && roundEndSettled) {
      return (
        <DeckProvider deck={settings.deck}>
          {scene}
          <GameEndScreen
            humanScore={gameEndData.finalScores[myId]}
            cpuScore={gameEndData.finalScores[oppId]}
            roundsPlayed={mpState.roundNumber}
            onPlayAgain={multiplayer.requestNewGame}
            player1Name="You"
            player2Name={multiplayer.opponentNickname || t.common.opponent}
            // After a reload only the last round is known: no breakdown rather than a wrong one
            roundHistory={multiplayerRoundHistory.length === mpState.roundNumber ? multiplayerRoundHistory : []}
            rematchRequested={multiplayer.newGameRequestedBy === myId}
            opponentRequestedRematch={multiplayer.newGameRequestedBy === oppId}
            opponentName={multiplayer.opponentNickname || t.common.opponent}
            onLeaveGame={handleLeaveMultiplayer}
          />
          {/* Whoever wants another match has to know that there is nobody to play it with */}
          {!multiplayer.isOpponentConnected && multiplayer.newGameRequestedBy === myId && (
            <OpponentDisconnected
              opponentNickname={multiplayer.opponentNickname}
              onLeaveRoom={handleLeaveMultiplayer}
            />
          )}
          {inviteDialog}
        </DeckProvider>
      );
    }

    // Multiplayer playing state - render game board
    return (
      <DeckProvider deck={settings.deck}>
        {scene}
        <Table3DNotice table3d={table3d} />
        {/* Opponent disconnected overlay */}
        {!multiplayer.isOpponentConnected && (
          <OpponentDisconnected
            opponentNickname={multiplayer.opponentNickname}
            onLeaveRoom={handleLeaveMultiplayer}
          />
        )}

        {/* Restart request overlay */}
        {multiplayer.restartRequestedBy && (
          <RestartOverlay
            requestedBy={multiplayer.restartRequestedBy === multiplayer.playerId ? 'self' : 'opponent'}
            opponentNickname={multiplayer.opponentNickname || t.common.opponent}
            onRequestRestart={multiplayer.requestRestart}
            onCancel={multiplayer.requestRestart}
            onDecline={multiplayer.declineRestart}
          />
        )}

        {!table3d.active && <GameLayout
          scoreBoard={
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
              <ScoreBoard
                humanScore={mpState.scores[multiplayer.playerId!]}
                cpuScore={mpState.scores[multiplayer.playerId === 'player1' ? 'player2' : 'player1']}
                roundNumber={mpState.roundNumber}
                targetScore={mpState.targetScore}
                currentPlayer={isMyTurn ? 'human' : 'cpu'}
                isMultiplayer
                playerNickname={multiplayer.nickname}
                opponentNickname={multiplayer.opponentNickname || t.common.opponent}
              />
              <GameControls
                onNewGame={handleLeaveMultiplayer}
                onOpenSettings={handleOpenSettings}
                onOpenStats={handleOpenStats}
                onOpenRules={handleOpenRules}
                onRequestRestart={multiplayer.requestRestart}
                onQuitGame={handleLeaveMultiplayer}
                isMultiplayer
                onChangeView={table3d.choose}
              />
            </div>
          }
          cpuHand={
            <PlayerHand
              cards={
                // Hide cards during dealing animation
                multiplayerIsDealing
                  ? []
                  : Array(
                      // Decrease hand count by 1 during opponent's reveal/moving animation (before state is applied)
                      // Once we're in 'capturing' phase, applyPendingState has been called so state is already updated
                      multiplayerAnimatingCard?.player === 'cpu' &&
                      (multiplayerAnimatingCard.phase === 'reveal' || multiplayerAnimatingCard.phase === 'moving')
                        ? Math.max(0, mpState.opponent.handCount - 1)
                        : mpState.opponent.handCount
                    ).fill(null).map((_, i) => ({
                      id: `opponent-${i}`,
                      suit: 'coins' as const,
                      value: 1 as const,
                    }))
              }
              isHuman={false}
              showFaceUp={false}
            />
          }
          cpuPile={
            <CapturedPile
              cards={mpState.opponent.captured ?? []}
              scopaCount={mpState.opponent.scopaCount}
              player="cpu"
              capturedCount={mpState.opponent.capturedCount}
              coinsCount={mpState.opponent.coinsCount}
              hasSetteBello={mpState.opponent.hasSetteBello}
              showStats={settings.showPileStats && multiplayer.pileStatsEnabled}
              // Host option: pile review only when enabled ("play from
              // memory" default keeps piles non-clickable).
              onClick={
                multiplayer.pileViewEnabled
                  ? () => setMpOpenPile('opponent')
                  : undefined
              }
            />
          }
          tableCards={
            <TableCards
              ref={tableRef}
              cards={
                // Hide cards during 'table' phase of dealing animation
                multiplayerIsDealing && multiplayerDealMode === 'table'
                  ? []
                  // Round-end animation: show cards during 'highlight', remove during 'exit' to trigger fly animation
                  : multiplayerRoundEndAnimation
                    ? (multiplayerRoundEndAnimation.phase === 'highlight' ? multiplayerRoundEndAnimation.tableCards : [])
                    : mpState.round.table
              }
              highlightedCardIds={isMyTurn && !multiplayerRoundEndAnimation ? multiplayerValidCaptureTargetIds : []}
              selectedCardIds={multiplayerRoundEndAnimation ? [] : selectedTableCards.map(c => c.id)}
              capturingCardIds={
                multiplayerRoundEndAnimation
                  ? multiplayerRoundEndAnimation.tableCards.map(c => c.id)
                  : (multiplayerAnimatingCard?.phase === 'moving' || multiplayerAnimatingCard?.phase === 'capturing') && multiplayerAnimatingCard?.capturedCards.length
                    ? multiplayerAnimatingCard.capturedCards.map(c => c.id)
                    : undefined
              }
              captureDirection={
                multiplayerRoundEndAnimation
                  ? multiplayerRoundEndAnimation.lastCapture
                  : multiplayerAnimatingCard?.capturedCards.length ? multiplayerAnimatingCard.player : undefined
              }
              onCardClick={isMyTurn && !multiplayerRoundEndAnimation ? handleMultiplayerTableCardClick : undefined}
              selectable={isMyTurn && selectedCard !== null && !multiplayerRoundEndAnimation}
              isDragOver={isDragging}
              deckCount={mpState.round.deckCount}
              deckSide={deckSide(mpState.round.dealer === multiplayer.playerId, tightLeftColumn)}
            />
          }
          humanPile={
            <CapturedPile
              cards={mpState.self.captured ?? []}
              scopaCount={mpState.self.scopaCount}
              player="human"
              capturedCount={mpState.self.capturedCount}
              coinsCount={mpState.self.coinsCount}
              hasSetteBello={mpState.self.hasSetteBello}
              showStats={settings.showPileStats && multiplayer.pileStatsEnabled}
              // Host option: pile review only when enabled ("play from
              // memory" default keeps piles non-clickable).
              onClick={
                multiplayer.pileViewEnabled
                  ? () => setMpOpenPile('self')
                  : undefined
              }
            />
          }
          humanHand={
            <PlayerHand
              cards={
                // Hide cards during dealing animation
                multiplayerIsDealing
                  ? []
                  : multiplayerAnimatingCard?.player === 'human' || multiplayerPlayedCardId
                    ? mpState.self.hand.filter(c =>
                        c.id !== (multiplayerAnimatingCard?.player === 'human' ? multiplayerAnimatingCard.card.id : null) &&
                        c.id !== multiplayerPlayedCardId
                      )
                    : mpState.self.hand
              }
              isHuman={true}
              onCardClick={handleMultiplayerCardClick}
              onCardDoubleClick={handleMultiplayerCardDoubleClick}
              onCardDragStart={handleCardDragStart}
              onCardDragEnd={(card, info) => handleMultiplayerCardDrop(card, endedOverTable(info), handLocked)}
              selectedCardId={selectedCard?.id}
              disabled={handLocked}
            />
          }
          controls={
            <div className="control-panel" style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '180px', marginLeft: '16px' }}>
              {/* Turn timer */}
              {turnTimer}

              <span style={{ fontSize: 'calc(14px * var(--font-scale, 1))', color: 'var(--color-text-primary)' }}>
                {isMyTurn ? t.game.yourTurn : t.game.turnOf(multiplayer.opponentNickname || t.common.opponent)}
              </span>

              {/* Action buttons */}
              <div style={{ minHeight: '36px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                {isMyTurn && selectedCard && multiplayerCanOnlyPlace && (
                  <button
                    onClick={executeMultiplayerPlace}
                    style={{
                      padding: '8px 16px',
                      fontSize: 'calc(14px * var(--font-scale, 1))',
                      background: 'var(--color-accent)',
                      color: '#000',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: 'pointer',
                    }}
                  >
                    {t.game.placeCard}
                  </button>
                )}

                {isMyTurn && selectedTableCards.length > 1 && (
                  <>
                    <span style={{ fontSize: 'calc(13px * var(--font-scale, 1))', color: 'var(--color-text-secondary)' }}>
                      {t.scopa.sum}: {selectedSum}/{selectedCard?.value}
                    </span>
                    {multiplayerIsValidCapture && (
                      <button
                        onClick={executeMultiplayerCapture}
                        style={{
                          padding: '8px 16px',
                          fontSize: 'calc(14px * var(--font-scale, 1))',
                          background: 'var(--color-accent)',
                          color: '#000',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                        }}
                      >
                        {t.scopa.captureButton}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          }
        />}
        <SettingsModal
          isOpen={showSettings}
          onClose={() => setShowSettings(false)}
          settings={settings}
          onUpdateSetting={updateSetting}
          onResetSettings={resetSettings}
          onSwitchGame={switchGameProp}
          shows3D={table3d.active}
          openrouterLogin={openrouterLogin}
        />
        {switchGameDialog}
        {inviteDialog}
        <RulesModal
          isOpen={showRules}
          onClose={() => setShowRules(false)}
        />
        <CaptureChoiceModal
          isOpen={captureChoiceModal.isOpen}
          playedCard={captureChoiceModal.playedCard}
          captureOptions={captureChoiceModal.captureOptions}
          onSelectCapture={handleMultiplayerCaptureChoice}
          onCancel={handleCancelCaptureChoice}
        />
        {table3d.active ? (
          <DealingTimer
            stage={multiplayerIsDealing ? multiplayerDealMode : null}
            held={table3d.waiting || dealHeld}
            turnMs={turnMs}
            onComplete={advanceMultiplayerDealing}
          />
        ) : (
          <>
            {/* Scopa celebration overlay */}
            <ScopaCelebration
              show={scopaCelebration.show}
              player={scopaCelebration.player}
              playerName={scopaCelebration.playerName}
              onComplete={hideScopa}
            />
            {/* Sette Bello celebration overlay */}
            <SetteBelloCelebration
              show={setteBelloCelebration.show}
              player={setteBelloCelebration.player}
              playerName={setteBelloCelebration.playerName}
              onComplete={hideSetteBello}
            />
            {/* Card animation overlay for multiplayer */}
            <CpuCardAnimation
              card={multiplayerAnimatingCard?.card ?? null}
              phase={multiplayerAnimatingCard?.phase ?? null}
              capturedCardIds={multiplayerAnimatingCard?.capturedCards.map(c => c.id) ?? []}
              player={multiplayerAnimatingCard?.player}
              skipFlip={multiplayerAnimatingCard?.player === 'human'}
            />
            {/* Dealing animation for multiplayer */}
            <DealingAnimation
              isDealing={multiplayerIsDealing}
              startPlayer={mpState.round.dealer === multiplayer.playerId ? 'cpu' : 'human'}
              deckPosition={deckSide(mpState.round.dealer === multiplayer.playerId, tightLeftColumn)}
              dealMode={multiplayerDealMode}
              onComplete={advanceMultiplayerDealing}
            />
          </>
        )}
        {/* Modals available in multiplayer */}
        <SettingsModal
          isOpen={showSettings}
          onClose={() => setShowSettings(false)}
          settings={settings}
          onUpdateSetting={updateSetting}
          onResetSettings={resetSettings}
          onSwitchGame={switchGameProp}
          shows3D={table3d.active}
          openrouterLogin={openrouterLogin}
        />
        {switchGameDialog}
        {inviteDialog}
        <StatsModal
          isOpen={showStats}
          onClose={() => setShowStats(false)}
          opponents={statsModalOpponents}
          getGames={getStatsModalGames}
          onClearStats={clearStats}
        />
        <RulesModal
          isOpen={showRules}
          onClose={() => setShowRules(false)}
        />
        {/* Captured-pile review (host opt-in). Captured cards are public
            info — server always sends them; the modal only opens when the
            host enabled pile review and a pile was clicked. */}
        <CapturedCardsModal
          isOpen={mpOpenPile !== null}
          onClose={() => setMpOpenPile(null)}
          cards={
            mpOpenPile === 'self'
              ? (mpState.self.captured ?? [])
              : (mpState.opponent.captured ?? [])
          }
          playerName={
            mpOpenPile === 'self'
              ? multiplayer.nickname
              : multiplayer.opponentNickname || t.common.opponent
          }
        />
      </DeckProvider>
    );
  }

  // ============================================================================
  // IDLE STATE - START SCREEN / MULTIPLAYER LOBBY
  // ============================================================================

  // If game hasn't started, show start screen or multiplayer UI.
  // (A room also comes before a saved match, which is there again afterwards)
  if (activeState.status === 'idle' || inWaitingRoom) {
    // Multiplayer mode - show lobby or waiting screen
    if (inMultiplayerFlow) {
      // Reconnecting after a refresh / transient drop. Gate on the hook's
      // isReconnecting (true from RECONNECT sent until success/terminal
      // failure) — connectionStatus flips to 'connected' the instant the
      // WS handshake completes, before the room is restored, so it can't
      // drive this. On terminal failure the hook clears the session +
      // roomCode, so this falls through to the lobby with a persistent
      // error rather than the misleading "share this code" waiting room.
      if (!multiplayer.gameState && multiplayer.isReconnecting) {
        return (
          <DeckProvider deck={settings.deck}>
            <div style={{
              minHeight: '100vh', display: 'flex', alignItems: 'center',
              justifyContent: 'center', flexDirection: 'column', gap: '1.25rem',
              color: 'var(--color-text-primary)', textAlign: 'center', padding: '1rem',
            }}>
              <h2 style={{ margin: 0 }}>{t.game.reconnecting}</h2>
              <p style={{ opacity: 0.75, margin: 0 }}>
                {t.game.restoringGame(multiplayer.roomCode)}
              </p>
              <button
                onClick={handleLeaveMultiplayer}
                style={{
                  padding: '0.6rem 1.5rem', borderRadius: '8px', border: 'none',
                  background: 'var(--color-accent)', color: 'white',
                  fontSize: '1rem', cursor: 'pointer',
                }}
              >
                {t.multiplayer.leaveGame}
              </button>
            </div>
            {inviteDialog}
          </DeckProvider>
        );
      }

      // If we have a room and are waiting for opponent (gameState not yet set)
      if (multiplayer.roomCode && !multiplayer.gameState) {
        return (
          <DeckProvider deck={settings.deck}>
            <WaitingForOpponent
              roomCode={multiplayer.roomCode}
              nickname={multiplayer.nickname}
              targetScore={multiplayer.targetScore}
              turnTimerEnabled={multiplayer.turnTimerEnabled}
              onUpdateNickname={multiplayer.updateNickname}
              onLeaveRoom={handleLeaveMultiplayer}
            />
            {inviteDialog}
          </DeckProvider>
        );
      }

      // Show multiplayer lobby (create/join)
      return (
        <DeckProvider deck={settings.deck}>
          <MultiplayerLobby
            key={initialJoinCode ?? 'lobby'}
            connectionStatus={multiplayer.connectionStatus}
            connectionError={multiplayer.connectionError}
            initialJoinCode={initialJoinCode}
            config={{
              gameName: 'Scopa',
              gameCodePrefix: 'SCOPA',
              presetScores: [11, 16, 21],
              defaultScore: 11,
              scoreLabel: t.multiplayer.targetScore,
              extraToggles: [
                {
                  key: 'pileView',
                  label: t.game.pileReviewLabel,
                  hintOn: t.game.pileReviewOn,
                  hintOff: t.game.pileReviewOff,
                  defaultValue: false,
                },
                {
                  key: 'pileStats',
                  label: t.game.pileStatsLabel,
                  hintOn: t.game.pileStatsOn,
                  hintOff: t.game.pileStatsOff,
                  defaultValue: false,
                },
              ],
            }}
            onCreateRoom={multiplayer.createRoom}
            onJoinRoom={multiplayer.joinRoom}
            onBack={() => {
              // Clean up any pending connection/room state
              multiplayer.leaveRoom();
              setIsMultiplayerMode(false);
              // Clear initial join code so we can return to main menu
              setInitialJoinCode(undefined);
              // Clear URL if we came from a join link
              if (window.location.pathname !== HOME_PATH || window.location.search) {
                window.history.replaceState({}, '', HOME_PATH);
              }
            }}
          />
          {inviteDialog}
        </DeckProvider>
      );
    }

    // Normal start screen
    return (
      <DeckProvider deck={settings.deck}>
        <StartScreen
          onStartGame={handleStartGame}
          onStartMultiplayer={handleStartMultiplayer}
          onShowMode={setStartMode}
          selectedAI={settings.cpuAI}
          onSelectAI={handleSelectAI}
          spectatorAIs={spectatorAIs}
          onSelectSpectatorAI={handleSelectSpectatorAI}
          geminiModel={settings.geminiModel}
          onSelectGeminiModel={(model) => updateSetting('geminiModel', model)}
          openaiModel={settings.openaiModel}
          onSelectOpenAIModel={(model) => updateSetting('openaiModel', model)}
          claudeModel={settings.claudeModel}
          onSelectClaudeModel={(model) => updateSetting('claudeModel', model)}
          openrouterModel={settings.openrouterModel}
          onSelectOpenRouterModel={(model) => updateSetting('openrouterModel', model)}
          spectatorModels={spectatorModels}
          onSelectSpectatorModel={(player, model) => setSpectatorModels(prev => ({ ...prev, [player]: model }))}
          defaultTargetScore={settings.defaultTargetScore}
          thinkingLevel={settings.thinkingLevel}
          onCycleThinking={() => {
            const next =
              settings.thinkingLevel === 'off' ? 'medium'
                : settings.thinkingLevel === 'medium' ? 'high' : 'off';
            updateSetting('thinkingLevel', next);
            // Keep the boolean in sync — bot wiring and instance caches key on it.
            updateSetting('useThinking', next !== 'off');
          }}
          onOpenSettings={() => setShowSettings(true)}
          onOpenRules={() => setShowRules(true)}
          onSwitchGame={switchGameProp}
          tableView={settings.tableView}
          onChangeTableView={table3d.choose}
          aiAvailability={{
            geminiFree: !!import.meta.env.VITE_PROXY_URL,
            gemini: (!!settings.geminiApiKey && settings.geminiKeyValid) || !!import.meta.env.VITE_GEMINI_API_KEY,
            openai: (!!settings.openaiApiKey && settings.openaiKeyValid) || !!import.meta.env.VITE_OPENAI_API_KEY,
            claude: (!!settings.claudeApiKey && settings.claudeKeyValid) || !!import.meta.env.VITE_CLAUDE_API_KEY,
            openrouter: (!!settings.openrouterApiKey && settings.openrouterKeyValid) || !!import.meta.env.VITE_OPENROUTER_API_KEY,
            apple: isAppleAvailable(),
          }}
        />
        <SettingsModal
          isOpen={showSettings}
          onClose={handleCloseSettings}
          settings={settings}
          onUpdateSetting={updateSetting}
          onResetSettings={resetSettings}
          onSwitchGame={switchGameProp}
          shows3D={table3d.active}
          openrouterLogin={openrouterLogin}
        />
        {switchGameDialog}
        {inviteDialog}
        <RulesModal
          isOpen={showRules}
          onClose={() => setShowRules(false)}
        />
      </DeckProvider>
    );
  }

  // ============================================================================
  // SINGLE PLAYER / SPECTATOR GAME RENDERING
  // ============================================================================

  const showsRoundSummary = activeState.status === 'roundEnd' && !!activeState.lastRoundScores;
  const isHumanTurn = activeState.round.currentPlayer === 'human';
  const isPaused = useWorkerMode ? workerIsPaused : isSpectatorPaused;
  const togglePause = () => {
    if (!useWorkerMode) {
      setIsSpectatorPaused(prev => !prev);
    } else if (workerIsPaused) {
      resumeSimulation();
    } else {
      pauseSimulation();
    }
  };
  const toggleSpectatorHand = (seat: PlayerId) => setSpectatorHandsVisible(prev => ({ ...prev, [seat]: !prev[seat] }));
  // onComplete of the celebrations: the exit animation is over, unblock input
  const endScopaCelebration = () => {
    setScopaCelebration(prev => ({ ...prev, show: false }));
    setCelebrationActive(false);
  };
  const endSetteBelloCelebration = () => {
    setSetteBelloCelebration(prev => ({ ...prev, show: false }));
    setCelebrationActive(false);
  };

  // Token badge and thought bubble of a language model, for either view of
  // the table. `opens`: which way the badge's popup goes.
  const modelBadge = (seat: PlayerId, opens: 'top' | 'bottom') => {
    const isCpu = seat === 'cpu';
    const aiType = !isCpu ? (isSpectatorMode ? spectatorAIs.player1 : null) : isSpectatorMode ? spectatorAIs.player2 : settings.cpuAI;
    if (!aiType || !isLLMAI(aiType)) return null;
    const countsTokens = hasTokenAccounting(aiType);
    const model = isCpu ? (isSpectatorMode ? spectatorModels.player2 : getModelForAI(settings.cpuAI)) : spectatorModels.player1;
    // Hovering previews the reasoning where the viewer may see the hand
    const previews = isSpectatorMode && spectatorHandsVisible[seat];
    return (
      <div style={{ position: 'relative' }}>
        {countsTokens && (
          <TokenStatsDisplay
            stats={!isCpu ? player1TokenStats : isSpectatorMode ? player2TokenStats : tokenStats}
            delta={!isCpu ? player1TokenDelta : isSpectatorMode ? player2TokenDelta : tokenDelta}
            show
            mode="game"
            position={opens}
            modelName={model}
            error={isCpu ? player2ApiError : player1ApiError}
            onDismissError={() => (isCpu ? setPlayer2ApiError : setPlayer1ApiError)(null)}
          />
        )}
        <ThinkingBubble
          show
          hasReasoning={!!lastMoveData[seat]}
          fallback={lastMoveData[seat]?.fallback}
          position={opens === 'top' ? 'bottom' : 'top'}
          align={countsTokens ? 'center' : isCpu ? 'end' : 'start'}
          onClick={() => {
            if (lastMoveData[seat]) {
              setReasoningModal({ isOpen: true, player: seat, locked: true });
              if (isSpectatorMode) {
                setIsSpectatorPaused(true);
              }
            }
          }}
          onHoverStart={previews ? () => {
            if (lastMoveData[seat] && !reasoningModal.locked) {
              setReasoningModal({ isOpen: true, player: seat, locked: false });
            }
          } : undefined}
          onHoverEnd={previews ? () => {
            if (!reasoningModal.locked) {
              setReasoningModal({ isOpen: false, player: null, locked: false });
            }
          } : undefined}
        />
      </div>
    );
  };

  const winOddsPanel = winOddsActive && (
    <WinOddsPanel
      // Last computed odds; none during a round's deal and until its
      // first estimate, when the panel says that it is simulating.
      odds={isRoundStartDeal ? null : displayedWinOdds}
      computing={winOddsComputing}
      metric="diff"
      caption={t.winOddsPanel.expertCaption('Expert')}
    />
  );

  const dealing = !useWorkerMode && isDealing ? dealMode : null;
  // In 3D new hands wait in the deck until the last capture is done
  const dealHeld = isDealing && !isRoundStartDeal && (!!animatingCard || celebrationActive);

  // The keyed element is the same one behind the board and the summaries, so
  // the 3D scene lives on from round to round
  const scene = table3d.active && (
    <ScopaTable3D
      key="table3d"
      table3d={table3d}
      settings={settings}
      covered={showsRoundSummary || activeState.status === 'gameEnd'}
      game={{
        state: activeState,
        dealing,
        dealHeld,
        moving: animatingCard,
        selection: { card: selectedCard, targetIds: validCaptureTargetIds, chosen: selectedTableCards },
        blocked: isAnimationBlocking,
        watching: isSpectatorMode ? spectatorHandsVisible : null,
        botsRunning: !(isSpectatorMode && isPaused),
        leftoversLying: state.status === 'roundEnd' && !state.lastRoundScores && !leftoversSwept,
      }}
      bots={{
        human: isSpectatorMode ? { aiType: spectatorAIs.player1, model: spectatorModels.player1 } : null,
        cpu: isSpectatorMode
          ? { aiType: spectatorAIs.player2, model: spectatorModels.player2 }
          : { aiType: settings.cpuAI, model: getModelForAI(settings.cpuAI) },
      }}
      badges={{ human: modelBadge('human', 'bottom'), cpu: modelBadge('cpu', 'bottom') }}
      odds={winOddsPanel}
      cardNotes={winOddsHandAnnotations}
      watch={isSpectatorMode ? { paused: isPaused, onTogglePause: togglePause } : null}
      onToggleHand={toggleSpectatorHand}
      onOpenPile={() => setShowCapturedCards(true)}
      move={{
        selected: selectedCard,
        canOnlyPlace,
        chosen: selectedTableCards,
        isValidCapture,
        onPlace: executePlace,
        onCapture: executeCapture,
      }}
      handlers={{
        onCardClick: handleHandCardClick,
        onCardDoubleClick: handleHandCardDoubleClick,
        onDragStart: handleCardDragStart,
        onDrop: handleCardDrop,
        onTableCardClick: handleTableCardClick,
      }}
      scopa={scopaCelebration}
      setteBello={setteBelloCelebration}
      onScopaShown={endScopaCelebration}
      onSetteBelloShown={endSetteBelloCelebration}
      menu={{
        onNewGame: handleNewGame,
        onOpenRules: handleOpenRules,
        onOpenStats: handleOpenStats,
        onOpenSettings: handleOpenSettings,
      }}
    />
  );

  // Round end screen (wait for scores to be calculated)
  if (activeState.status === 'roundEnd' && activeState.lastRoundScores) {
    return (
      <DeckProvider deck={settings.deck}>
        {scene}
        <RoundEndScreen
          roundNumber={activeState.roundNumber}
          humanScore={activeState.lastRoundScores.human}
          cpuScore={activeState.lastRoundScores.cpu}
          cumulativeHuman={activeState.scores.human}
          cumulativeCpu={activeState.scores.cpu}
          humanCaptured={activeState.players.human.captured}
          cpuCaptured={activeState.players.cpu.captured}
          humanScopaCaptures={activeState.players.human.scopaCaptures}
          cpuScopaCaptures={activeState.players.cpu.scopaCaptures}
          isGameOver={activeState.isGameOver}
          tiedScore={
            !activeState.isGameOver && activeState.scores.human === activeState.scores.cpu && activeState.scores.human >= activeState.targetScore
              ? activeState.scores.human
              : undefined
          }
          onNextRound={handleNextRound}
          onShowGameEnd={showGameEnd}
          player1AIType={isSpectatorMode ? spectatorAIs.player1 : undefined}
          player1Model={isSpectatorMode ? spectatorModels.player1 : undefined}
          player2AIType={isSpectatorMode ? spectatorAIs.player2 : settings.cpuAI}
          player2Model={isSpectatorMode ? spectatorModels.player2 : getModelForAI(settings.cpuAI)}
          player1TokenStats={isSpectatorMode && hasTokenAccounting(spectatorAIs.player1) ? player1TokenStats : null}
          player2TokenStats={
            isSpectatorMode
              ? hasTokenAccounting(spectatorAIs.player2) ? player2TokenStats : null
              : hasTokenAccounting(settings.cpuAI) ? tokenStats : null
          }
          autoAdvance={isSpectatorMode && settings.autoAdvanceSpectator}
        />
        {inviteDialog}
      </DeckProvider>
    );
  }

  // Game end screen
  if (activeState.status === 'gameEnd') {
    return (
      <DeckProvider deck={settings.deck}>
        {scene}
        <GameEndScreen
          humanScore={activeState.scores.human}
          cpuScore={activeState.scores.cpu}
          roundsPlayed={activeState.roundNumber}
          onPlayAgain={handlePlayAgain}
          player1AIType={isSpectatorMode ? spectatorAIs.player1 : undefined}
          player1Model={isSpectatorMode ? spectatorModels.player1 : undefined}
          player2AIType={isSpectatorMode ? spectatorAIs.player2 : settings.cpuAI}
          player2Model={isSpectatorMode ? spectatorModels.player2 : getModelForAI(settings.cpuAI)}
          player1TokenStats={isSpectatorMode && hasTokenAccounting(spectatorAIs.player1) ? player1TokenStats : null}
          player2TokenStats={
            isSpectatorMode
              ? hasTokenAccounting(spectatorAIs.player2) ? player2TokenStats : null
              : hasTokenAccounting(settings.cpuAI) ? tokenStats : null
          }
          roundHistory={activeState.roundHistory}
          categoryTotals={activeState.categoryTotals}
        />
        {inviteDialog}
      </DeckProvider>
    );
  }

  return (
    <DeckProvider deck={settings.deck}>
      {scene}
      <Table3DNotice table3d={table3d} />
      {table3d.active ? (
        <DealingTimer stage={dealing} held={table3d.waiting || dealHeld} turnMs={turnMs} onComplete={advanceDealing} />
      ) : (
        <>
          <ScopaCelebration
            show={scopaCelebration.show}
            player={scopaCelebration.player}
            playerName={scopaCelebration.playerName}
            onComplete={endScopaCelebration}
          />
          <SetteBelloCelebration
            show={setteBelloCelebration.show}
            player={setteBelloCelebration.player}
            playerName={setteBelloCelebration.playerName}
            onComplete={endSetteBelloCelebration}
          />
          <CpuCardAnimation
            card={animatingCard?.card ?? null}
            phase={animatingCard?.phase ?? null}
            capturedCardIds={animatingCard?.capturedCards.map(c => c.id) ?? []}
            player={animatingCard?.player}
            skipFlip={isSpectatorMode && animatingCard?.player ? spectatorHandsVisible[animatingCard.player] : false}
          />
          <DealingAnimation
            isDealing={isDealing}
            startPlayer={state.round.dealer === 'cpu' ? 'human' : 'cpu'}
            deckPosition={deckSide(state.round.dealer === 'human', tightLeftColumn)}
            dealMode={dealMode}
            instant={isInstantMode}
            onComplete={advanceDealing}
          />
        </>
      )}
      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        settings={settings}
        onUpdateSetting={updateSetting}
        onResetSettings={resetSettings}
        onSwitchGame={switchGameProp}
        shows3D={table3d.active}
        openrouterLogin={openrouterLogin}
      />
      {switchGameDialog}
        {inviteDialog}
      <StatsModal
        isOpen={showStats}
        onClose={() => setShowStats(false)}
        opponents={statsModalOpponents}
        getGames={getStatsModalGames}
        onClearStats={clearStats}
      />
      <RulesModal
        isOpen={showRules}
        onClose={() => setShowRules(false)}
      />
      <CaptureChoiceModal
        isOpen={captureChoiceModal.isOpen}
        playedCard={captureChoiceModal.playedCard}
        captureOptions={captureChoiceModal.captureOptions}
        onSelectCapture={handleCaptureChoice}
        onCancel={handleCancelCaptureChoice}
        perMoveOdds={winOddsPerMove}
      />
      <CapturedCardsModal
        isOpen={showCapturedCards}
        onClose={() => setShowCapturedCards(false)}
        cards={activeState.players.human.captured}
      />
      <ReasoningModal
        isOpen={reasoningModal.isOpen}
        lastMove={reasoningModal.player ? lastMoveData[reasoningModal.player] : null}
        locked={reasoningModal.locked}
        position={reasoningModal.player === 'cpu' ? 'top' : reasoningModal.player === 'human' ? 'bottom' : 'center'}
        onClose={() => {
          setReasoningModal({ isOpen: false, player: null, locked: false });
          if (reasoningModal.locked) {
            setIsSpectatorPaused(false); // Only unpause when closing locked modal
          }
        }}
      />
      <ConfirmDialog
        isOpen={confirmNewGame}
        title={t.game.newGameTitle}
        message={t.game.newGameMessage}
        confirmLabel={t.game.newGameConfirm}
        onConfirm={confirmAndStartNewGame}
        onCancel={() => setConfirmNewGame(false)}
      />
      {!table3d.active && <GameLayout
        scoreBoard={
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
            <ScoreBoard
              humanScore={activeState.scores.human}
              cpuScore={activeState.scores.cpu}
              roundNumber={activeState.roundNumber}
              targetScore={activeState.targetScore}
              currentPlayer={activeState.round.currentPlayer}
              isSpectatorMode={isSpectatorMode}
              player1AIType={isSpectatorMode ? spectatorAIs.player1 : undefined}
              player1Model={isSpectatorMode ? spectatorModels.player1 : undefined}
              player2AIType={isSpectatorMode ? spectatorAIs.player2 : settings.cpuAI}
              player2Model={isSpectatorMode ? spectatorModels.player2 : getModelForAI(settings.cpuAI)}
            />
            <GameControls
              onNewGame={handleNewGame}
              onOpenSettings={handleOpenSettings}
              onOpenStats={handleOpenStats}
              onOpenRules={handleOpenRules}
              onChangeView={table3d.choose}
            />
          </div>
        }
        cpuHand={
          <PlayerHand
            cards={
              // Hide cards during dealing animation (only for non-worker mode), otherwise filter out animating card
              !useWorkerMode && isDealing
                ? []
                : animatingCard?.player === 'cpu'
                  ? activeState.players.cpu.hand.filter(c => c.id !== animatingCard.card.id)
                  : activeState.players.cpu.hand
            }
            isHuman={false}
            showFaceUp={isSpectatorMode && spectatorHandsVisible.cpu}
            onHandClick={isSpectatorMode ? () => toggleSpectatorHand('cpu') : undefined}
          />
        }
        cpuPile={
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: hasTokenAccounting(isSpectatorMode ? spectatorAIs.player2 : settings.cpuAI) ? '12px' : 0 }}>
            <CapturedPile
              cards={activeState.players.cpu.captured}
              scopaCount={activeState.players.cpu.scopaCount}
              player="cpu"
              aiType={isSpectatorMode ? spectatorAIs.player2 : settings.cpuAI}
              aiModel={isSpectatorMode ? spectatorModels.player2 : getModelForAI(settings.cpuAI)}
              showStats={settings.showPileStats}
            />
            {modelBadge('cpu', 'bottom')}
          </div>
        }
        tableCards={
          <TableCards
            ref={tableRef}
            cards={!useWorkerMode && isDealing && dealMode === 'table' ? [] : activeState.round.table}
            highlightedCardIds={validCaptureTargetIds}
            selectedCardIds={selectedTableCards.map(c => c.id)}
            capturingCardIds={(animatingCard?.phase === 'moving' || animatingCard?.phase === 'capturing') && animatingCard?.capturedCards.length
              ? animatingCard.capturedCards.map(c => c.id)
              : undefined}
            captureDirection={animatingCard?.capturedCards.length ? animatingCard.player : undefined}
            onCardClick={handleTableCardClick}
            selectable={isHumanTurn && selectedCard !== null}
            isDragOver={isDragging}
            deckCount={activeState.round.deck.length}
            deckSide={deckSide(activeState.round.dealer === 'human', tightLeftColumn)}
          />
        }
        humanPile={
          <div className="bottom-seat-pile" style={{ display: 'flex', alignItems: 'flex-end', gap: hasTokenAccounting(spectatorAIs.player1) ? '12px' : 0 }}>
            {modelBadge('human', 'top')}
            <CapturedPile
              cards={activeState.players.human.captured}
              scopaCount={activeState.players.human.scopaCount}
              player="human"
              aiType={isSpectatorMode ? spectatorAIs.player1 : undefined}
              aiModel={isSpectatorMode ? spectatorModels.player1 : undefined}
              onClick={!isSpectatorMode ? () => setShowCapturedCards(true) : undefined}
              showStats={settings.showPileStats}
            />
          </div>
        }
        humanHand={
          <PlayerHand
            cards={
              // Hide cards during dealing animation (only for non-worker mode), otherwise filter out animating card
              !useWorkerMode && isDealing
                ? []
                : animatingCard?.player === 'human'
                  ? activeState.players.human.hand.filter(c => c.id !== animatingCard.card.id)
                  : activeState.players.human.hand
            }
            isHuman={!isSpectatorMode}
            onCardClick={isSpectatorMode ? undefined : handleHandCardClick}
            onCardDoubleClick={isSpectatorMode ? undefined : handleHandCardDoubleClick}
            onCardDragStart={isSpectatorMode ? undefined : handleCardDragStart}
            onCardDragEnd={isSpectatorMode ? undefined : (card, info) => handleCardDrop(card, endedOverTable(info))}
            selectedCardId={isSpectatorMode ? undefined : selectedCard?.id}
            disabled={isSpectatorMode || !isHumanTurn || isAnimationBlocking}
            showFaceUp={isSpectatorMode && spectatorHandsVisible.human}
            onHandClick={isSpectatorMode ? () => toggleSpectatorHand('human') : undefined}
            cardAnnotations={winOddsHandAnnotations}
          />
        }
        belowHand={winOddsPanel}
        controls={
          <div className="control-panel" style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '180px', marginLeft: '16px' }}>
            <span style={{ fontSize: 'calc(14px * var(--font-scale, 1))', color: 'var(--color-text-primary)' }}>
              {isSpectatorMode
                ? `${t.game.turnOf(aiLabel(getAIForPlayer(activeState.round.currentPlayer), activeState.round.currentPlayer === 'human' ? spectatorModels.player1 : spectatorModels.player2))}${isPaused ? t.game.pausedSuffix : ''}`
                : isHumanTurn ? t.game.yourTurn : t.game.thinking(aiLabel(settings.cpuAI))}
            </span>

            {/* Action buttons container */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {/* Spectator mode pause/play controls */}
              {isSpectatorMode && (
                <button
                  onClick={togglePause}
                  style={{
                    padding: '8px 16px',
                    fontSize: 'calc(14px * var(--font-scale, 1))',
                    background: isPaused ? 'var(--color-accent)' : 'rgba(255,255,255,0.1)',
                    color: isPaused ? '#000' : 'var(--color-text-primary)',
                    border: isPaused ? 'none' : '1px solid rgba(255,255,255,0.2)',
                    borderRadius: '6px',
                    cursor: 'pointer',
                  }}
                >
                  {isPaused ? `▶ ${t.game.resume}` : `⏸ ${t.game.pause}`}
                </button>
              )}

              {/* Show place button when card can only be placed (only in player mode) */}
              {!isSpectatorMode && isHumanTurn && selectedCard && canOnlyPlace && (
                <button
                  onClick={executePlace}
                  style={{
                    padding: '8px 16px',
                    fontSize: 'calc(14px * var(--font-scale, 1))',
                    background: 'var(--color-accent)',
                    color: '#000',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                  }}
                >
                  {t.game.placeCard}
                </button>
              )}

              {/* Show confirm button for multi-card capture (only in player mode) */}
              {!isSpectatorMode && isHumanTurn && selectedTableCards.length > 1 && (
                <>
                  <span style={{ fontSize: 'calc(13px * var(--font-scale, 1))', color: 'var(--color-text-secondary)' }}>
                    {t.scopa.sum}: {selectedSum}/{selectedCard?.value}
                  </span>
                  {isValidCapture && (
                    <button
                      onClick={executeCapture}
                      style={{
                        padding: '8px 16px',
                        fontSize: 'calc(14px * var(--font-scale, 1))',
                        background: 'var(--color-accent)',
                        color: '#000',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      {t.scopa.captureButton}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        }
      />}
    </DeckProvider>
  );
}

export default ScopaApp;
