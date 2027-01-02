// Briscola AI — single-player against heuristicAI.
//
// Uses the same GameLayout shell as Scopa (top row: scoreboard left,
// CPU pile right · center: cpu hand / table / human hand · bottom row:
// human pile left, controls right). The only Briscola-specific UI
// differences are:
//
//   - The "table cards" slot shows the current trick (0–2 cards) in the
//     center and the deck stack on one side, with the trump card
//     rotated 90° beneath the deck (half hidden behind the stack, half
//     visible below) — the classic Briscola table setup.
//   - The captured piles reuse Scopa's CSS module verbatim so they look
//     identical, but their stat row is replaced with a card-count +
//     point-total pill (Briscola has no denari / scopa / sette bello).
//
// Animation flow:
//   - CPU plays via CpuCardAnimation: reveal (600ms flip in place) →
//     moving (500ms slide to play area)
//   - Human plays: card flies from hand via shared layoutId
//   - Trick resolves: both cards exit toward the winner's corner pile
//     after a 1200ms hold (matches Scopa's CAPTURE_DURATION_MS)

import { useReducer, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '../../components/Card/Card';
import { CardBack, CardImage } from '../../components/Card/CardImage';
import { PlayerHand } from '../../components/Table/PlayerHand';
import { CpuCardAnimation } from '../../components/UI/CpuCardAnimation';
import { DealingAnimation, DEALING_HANDS_DURATION } from '../../components/UI/DealingAnimation';
import { BriscolaTable3D } from '../../table3d/ui/BriscolaTable3D';
import { Table3DNotice } from '../../table3d/ui/Table3DNotice';
import { useLatest } from '../../table3d/ui/useLatest';
import { usePreparedTable } from '../../table3d/ui/usePreparedTable';
import { useTable3D, type Table3DControl } from '../../table3d/ui/useTable3D';
import dealStyles from '../../components/UI/DealingAnimation.module.css';
import { GameLayout } from '../../components/Layout/GameLayout';
import { ScoreBoard } from '../../components/UI/ScoreBoard';
import { DeckProvider } from '../../contexts/DeckContext';
import { useT } from '../../i18n/LanguageContext';
import { DEFAULT_GAME, GAME_NAMES, gameFromRoomCode, gameHomePath, type GameId } from '../gameSelection';
import { replacesSeat, storedRoom } from '../../multiplayer/storedSeat';
import type { GameAppProps } from '../gameLoaders';
import pileStyles from '../../components/Table/CapturedPile.module.css';
import { StarIcon } from '../../components/Table/PileIcons';
import modalStyles from '../../components/UI/CapturedCardsModal.module.css';
import { applyMove, isValidMove, trickWinner } from './rules';
import { finishRound, sumPoints } from './scoring';
import { clearSavedMatch, loadSavedMatch, restingGame, saveMatch, type SavedMatch } from './savedMatch';
import { createDeck, shuffleDeck, dealInitialHands } from './deck';
import { POINT_VALUES, CARDS_PER_HAND } from './constants';
import {
  StartScreen,
  type CpuBotName,
  type BriscolaOpponentName,
  type BriscolaGameMode,
} from './StartScreen';
import { SettingsModal } from '../../components/UI/SettingsModal';
import { useOpenRouterLogin } from '../../hooks/useOpenRouterLogin';
import {
  StatsModal,
  type StatsModalOpponent,
  type StatsModalGame,
} from '../../components/UI/StatsModal';
import { RulesModal } from '../../components/UI/RulesModal';
import { ConfirmDialog } from '../../components/UI/ConfirmDialog';
import { ReasoningModal, type LastMoveData } from '../../components/UI/ReasoningModal';
import { ThinkingBubble } from '../../components/UI/ThinkingBubble';
import { useSettings, SPEED_MULTIPLIER, type GameSettings, type TableView } from '../../hooks/useSettings';
import { useBriscolaStats } from './hooks/useStats';
import { trackGameStarted, trackGameCompleted } from '../../analytics/events';
import { setAiThinkingLevel } from '../../ai/effort';
import { GameControls } from '../../components/UI/GameControls';
import { MultiplayerLobby } from '../../components/UI/MultiplayerLobby';
import { OpponentDisconnected } from '../../components/UI/OpponentDisconnected';
import { RestartOverlay } from '../../components/UI/RestartOverlay';
import { TurnTimer } from '../../components/UI/TurnTimer';
import { WaitingForOpponent } from '../../components/UI/WaitingForOpponent';
import { useBriscolaMultiplayer } from '../../hooks/useBriscolaMultiplayer';
import type {
  MultiplayerPlayerId,
  PlayerVisibleGameState,
} from './multiplayer/types';
import { heuristicAI } from './ai/heuristic';
import { randomAI } from './ai/random';
import { expertAI } from './ai/expert';
import {
  getGeminiFreeBriscolaAI,
  startGeminiFreeRound,
  endGeminiFreeRound,
  newGeminiFreeGame,
  getGeminiFreeTokenStats,
  getGeminiFreeTokenDelta,
  RateLimitError,
} from './ai/gemini-free';
import {
  getGeminiBriscolaAI,
  clearGeminiCache,
  startGeminiRound,
  endGeminiRound,
  getGeminiBriscolaTokenStats,
  getGeminiBriscolaTokenDelta,
  DEFAULT_GEMINI_MODEL,
} from './ai/gemini';
import {
  getOpenAIBriscolaAI,
  clearOpenAICache,
  startOpenAIRound,
  endOpenAIRound,
  getOpenAIBriscolaTokenStats,
  getOpenAIBriscolaTokenDelta,
  DEFAULT_OPENAI_MODEL,
} from './ai/openai';
import {
  getOpenRouterBriscolaAI,
  startOpenRouterMatch,
  startOpenRouterRound,
  endOpenRouterRound,
  cancelOpenRouterRequests,
  getOpenRouterBriscolaTokenStats,
  getOpenRouterBriscolaTokenDelta,
  DEFAULT_OPENROUTER_MODEL,
} from './ai/openrouter';
import {
  getClaudeBriscolaAI,
  clearClaudeCache,
  startClaudeRound,
  endClaudeRound,
  getClaudeBriscolaTokenStats,
  getClaudeBriscolaTokenDelta,
  DEFAULT_CLAUDE_MODEL,
} from './ai/claude';
import { TokenStatsDisplay } from '../../components/UI/TokenStatsDisplay';
import type { GeminiTokenStats, GeminiTokenDelta } from '../../ai/tokenStats';
// Type-only (erased at build time, no chunk edge): the shared AIPlayerLabel /
// stats UI is typed with Scopa's opponent union, so Briscola names are cast
// to it for display. Never import runtime values from the other game's ai/.
import type { ExtendedAIType } from '../scopa/ai';
import {
  getAIDisplayNameText,
  AIPlayerLabel,
} from '../../components/UI/AIPlayerLabel';
import { isAsyncAI, type AnyAIPlayer, type LLMAIContext } from './ai/types';
import { availableOpponents, whoCanPlay } from './opponents';
import { getAppleBriscolaAI, startAppleBriscolaRound, endAppleBriscolaRound, cancelOnDeviceRequests } from './ai/apple';
import { useKeepAwake } from '../../hooks/useKeepAwake';
import { useVibration } from '../../hooks/useVibration';
import { feel } from '../../platform/vibration';
import { useUpdateReload } from '../../hooks/useUpdateReload';
import type { AIPlayer } from './ai/types';
import { useRoundOdds } from './hooks/useRoundOdds';
import { byOdds } from './ai/winOdds';
import { WinOddsPanel } from '../../components/Analysis/WinOddsPanel';
import { useSound } from '../../hooks/useSound';
import { useBackButton } from '../../platform/backButton';
import type { Card as BriscolaCard, GameState, GameStatus, Move, PlayerId } from './types';
import { invitePath, isInvitePath } from '../../platform/sitePath';
import { storage } from '../../platform/storage';
import { noteGameFinished } from '../../platform/review';
import { FREE_AI_MODEL } from '../../ai/freeAI';

// ---------------------------------------------------------------------------
// Timing — matches Scopa's CpuCardAnimation phases
// ---------------------------------------------------------------------------

const CPU_REVEAL_MS = 600;
const CPU_MOVE_MS = 500;
const CPU_DECISION_DELAY_MS = 600;
const TRICK_VISIBLE_MS = 900;     // was 1200 — tightened pause before capture
const CAPTURE_DURATION_MS = 550;  // was 900 — quicker fly to pile
const DRAW_DURATION_MS = 400;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface AnimatingTrick {
  leadCard: BriscolaCard;
  leader: PlayerId;
  followCard: BriscolaCard;
  follower: PlayerId;
  winner: PlayerId;
  resolved: GameState;
}

type AppState =
  | { status: 'idle' }
  | { status: 'dealing'; game: GameState }
  | { status: 'playing'; game: GameState }
  | {
      status: 'cpuAnimating';
      game: GameState;
      cpuMove: Move;
      phase: 'reveal' | 'moving';
    }
  | { status: 'animatingTrick'; game: GameState; trick: AnimatingTrick }
  | {
      // Trick resolved, capture cards have flown to winner's pile; now
      // both players (or just winner if deck only had 1) draw a card.
      // preDrawGame is rendered (hands and deck still at pre-draw size);
      // when the timer fires we transition to postDrawGame.
      status: 'drawing';
      preDrawGame: GameState;
      postDrawGame: GameState;
      drawTargets: PlayerId[];
    }
  | {
      // A round has finished. game.scores has been updated to reflect the
      // round result. matchOver is true if either side has reached the
      // wins-needed threshold for the match.
      status: 'roundEnd';
      game: GameState;
      finalPoints: { human: number; cpu: number };
      roundWinner: PlayerId | 'tie';
      matchOver: boolean;
    };

/** A game on the table: what BriscolaBoard and the 3D view (src/table3d/adapters/briscola.ts) draw. */
export type BriscolaTableState = Exclude<AppState, { status: 'idle' }>;

type Action =
  | { type: 'START'; bestOf: number }
  | { type: 'RESET' }
  | { type: 'BRING_BACK'; saved: SavedMatch }
  | { type: 'DEAL_COMPLETE' }
  | { type: 'HUMAN_PLAY'; move: Move }
  | { type: 'CPU_START'; move: Move }
  | { type: 'CPU_PHASE_MOVING' }
  | { type: 'CPU_APPLY' }
  | { type: 'RESOLVE_TRICK' }
  | { type: 'DRAW_COMPLETE' }
  | { type: 'NEXT_ROUND' };

function newRound(
  bestOf: number,
  prevScores: Record<PlayerId, number> = { human: 0, cpu: 0 },
  roundNumber: number = 1,
  dealer: PlayerId = 'cpu',
  prevHistory: GameState['roundHistory'] = []
): GameState {
  const deck = shuffleDeck(createDeck());
  const init = dealInitialHands(deck, dealer);
  // Non-dealer leads the first trick in Briscola
  const leader: PlayerId = dealer === 'human' ? 'cpu' : 'human';
  return {
    status: 'playing',
    round: {
      deck: init.deck,
      trump: init.trump,
      trumpSuit: init.trump.suit,
      trick: { leadCard: null, leader },
      currentPlayer: leader,
      dealer,
    },
    players: {
      human: { hand: init.hands.human, captured: [] },
      cpu: { hand: init.hands.cpu, captured: [] },
    },
    scores: prevScores,
    roundNumber,
    // targetScore = number of round wins needed to take the match
    targetScore: winsNeeded(bestOf),
    roundHistory: prevHistory,
  };
}

/** The round is over: who won it, and whether the match is decided. */
const buildRoundEnd = (finishedGame: GameState): Extract<AppState, { status: 'roundEnd' }> => ({
  status: 'roundEnd',
  ...finishRound(finishedGame),
});

function applyOrDeferTrick(
  game: GameState,
  move: Move
):
  | { kind: 'direct'; next: GameState }
  | { kind: 'trick'; visualGame: GameState; pending: AnimatingTrick } {
  if (game.round.trick.leadCard === null) {
    return { kind: 'direct', next: applyMove(game, move) };
  }
  const leadCard = game.round.trick.leadCard;
  const leader = game.round.trick.leader;
  const follower = move.player;
  const winner = trickWinner(leadCard, leader, move.cardPlayed, follower, game.round.trumpSuit);
  const visualGame: GameState = {
    ...game,
    players: {
      ...game.players,
      [follower]: {
        ...game.players[follower],
        hand: game.players[follower].hand.filter(c => c.id !== move.cardPlayed.id),
      },
    } as GameState['players'],
  };
  const resolved = applyMove(game, move);
  return {
    kind: 'trick',
    visualGame,
    pending: { leadCard, leader, followCard: move.cardPlayed, follower, winner, resolved },
  };
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'START': {
      // Randomize who deals the first hand of a new match — equivalent to
      // a coin flip / drawing for deal in tabletop play. The non-dealer
      // leads, so this also randomizes who plays first.
      const firstDealer: PlayerId = Math.random() < 0.5 ? 'human' : 'cpu';
      return {
        status: 'dealing',
        game: newRound(action.bestOf, undefined, 1, firstDealer),
      };
    }

    case 'RESET':
      return { status: 'idle' };

    case 'BRING_BACK':
      return state.status === 'idle' ? action.saved.state : state;

    case 'NEXT_ROUND': {
      if (state.status !== 'roundEnd' || state.matchOver) return state;
      const prev = state.game;
      // Alternate dealer each round
      const nextDealer: PlayerId = prev.round.dealer === 'human' ? 'cpu' : 'human';
      // bestOf now equals targetScore (both are "wins needed").
      const bestOf = prev.targetScore;
      return {
        status: 'dealing',
        game: newRound(bestOf, prev.scores, prev.roundNumber + 1, nextDealer, prev.roundHistory),
      };
    }

    case 'DEAL_COMPLETE':
      if (state.status !== 'dealing') return state;
      return { status: 'playing', game: state.game };

    case 'HUMAN_PLAY': {
      // Never a card that is not in the hand: played twice, a card would leave
      // this hand one card longer than the other, and the round could not end.
      if (state.status !== 'playing' || !isValidMove(state.game, action.move)) return state;
      const r = applyOrDeferTrick(state.game, action.move);
      return r.kind === 'direct'
        ? { status: 'playing', game: r.next }
        : { status: 'animatingTrick', game: r.visualGame, trick: r.pending };
    }

    case 'CPU_START': {
      if (state.status !== 'playing') return state;
      return { status: 'cpuAnimating', game: state.game, cpuMove: action.move, phase: 'reveal' };
    }

    case 'CPU_PHASE_MOVING':
      return state.status === 'cpuAnimating' ? { ...state, phase: 'moving' } : state;

    case 'CPU_APPLY': {
      if (state.status !== 'cpuAnimating') return state;
      const r = applyOrDeferTrick(state.game, state.cpuMove);
      return r.kind === 'direct'
        ? { status: 'playing', game: r.next }
        : { status: 'animatingTrick', game: r.visualGame, trick: r.pending };
    }

    case 'RESOLVE_TRICK': {
      if (state.status !== 'animatingTrick') return state;
      const { resolved, winner } = state.trick;
      const visualGame = state.game;
      const otherP: PlayerId = winner === 'human' ? 'cpu' : 'human';

      // Figure out who actually drew a card. Compare visualGame's hand
      // sizes (pre-draw) to resolved's hand sizes (post-draw).
      const drawTargets: PlayerId[] = [];
      if (resolved.players[winner].hand.length > visualGame.players[winner].hand.length) {
        drawTargets.push(winner);
      }
      if (resolved.players[otherP].hand.length > visualGame.players[otherP].hand.length) {
        drawTargets.push(otherP);
      }

      // If nobody drew (deck was already empty), skip the drawing
      // animation entirely — go straight to the next state.
      if (drawTargets.length === 0) {
        if (resolved.status === 'roundEnd') {
          return buildRoundEnd(resolved);
        }
        return { status: 'playing', game: resolved };
      }

      // Construct the pre-draw view: post-capture (so captured piles
      // and trick-clear are visible) but hands and deck at pre-draw
      // sizes (so the draw animation has somewhere to fly TO).
      const preDrawGame: GameState = {
        ...resolved,
        round: { ...resolved.round, deck: visualGame.round.deck },
        players: {
          human: { ...resolved.players.human, hand: visualGame.players.human.hand },
          cpu: { ...resolved.players.cpu, hand: visualGame.players.cpu.hand },
        },
      };
      return { status: 'drawing', preDrawGame, postDrawGame: resolved, drawTargets };
    }

    case 'DRAW_COMPLETE': {
      if (state.status !== 'drawing') return state;
      const post = state.postDrawGame;
      if (post.status === 'roundEnd') {
        return buildRoundEnd(post);
      }
      return { status: 'playing', game: post };
    }
  }
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

const CPU_BOTS: Record<CpuBotName, AIPlayer> = {
  random: randomAI,
  heuristic: heuristicAI,
  expert: expertAI,
};
// localStorage key the multiplayer hook persists its session under.
// Must match SESSION_STORAGE_KEY in useBriscolaMultiplayer.ts. Used to
// decide, on first render after a page refresh, whether we should come
// back up in multiplayer mode (the hook auto-reconnects, but the
// isMultiplayerMode flag itself doesn't survive a reload).
const MP_SESSION_KEY = 'briscola-mp-session';
// Where the URL goes when Briscola leaves a multiplayer room: "/" on the
// Briscola site, "/briscola" when Briscola is the switched-to game on the
// Scopa site.
const HOME_PATH = gameHomePath('briscola');

function hasStoredMpSession(): boolean {
  try {
    return storage.get(MP_SESSION_KEY) !== null;
  } catch {
    return false;
  }
}

/** The room in which this player's seat is kept, if any. */
const storedMpRoom = () => storedRoom('briscola');

// Parse a join code from the URL on initial load: either `/join/CODE`
// or `?join=CODE`. Mirrors Scopa's getInitialJoinCode so a shared link
// (e.g. http://host/join/BRISCOLA-XXXX) drops the visitor straight into
// the join lobby with the code prefilled. Side effect: if there's a
// stored session for a DIFFERENT room, clear it so we join the linked
// room rather than auto-reconnecting to the old one.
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
    try {
      const stored = storage.get(MP_SESSION_KEY);
      if (stored) {
        const session = JSON.parse(stored);
        if (session.roomCode !== joinCode) {
          storage.remove(MP_SESSION_KEY);
        }
        // Same room → keep the session so auto-reconnect works.
      }
    } catch {
      try { storage.remove(MP_SESSION_KEY); } catch { /* ignore */ }
    }
    return joinCode;
  }

  return undefined;
}

/** Cloud LLMs: token usage, cost and a model id exist. */
function hasTokenAccounting(name: BriscolaOpponentName): boolean {
  return name === 'gemini' || name === 'gemini-free' || name === 'openai' || name === 'claude' || name === 'openrouter';
}

/** Any opponent with reasoning to show: the cloud LLMs and the on-device model. */
function isAIOpponent(name: BriscolaOpponentName): boolean {
  return hasTokenAccounting(name) || name === 'apple';
}

const BOT_LABELS: Record<BriscolaOpponentName, string> = {
  random: 'Scimmietta',
  heuristic: 'Furbo',
  expert: 'Esperto',
  'gemini-free': 'GPT Free',
  gemini: 'Gemini',
  openai: 'GPT',
  claude: 'Claude',
  openrouter: 'OpenRouter',
  apple: 'Apple Intelligence',
};

// The "best of" value now directly represents wins needed to take the
// match — i.e. it's a "first to N" number. This avoids the pre-rename
// confusion where best-of-2 and best-of-3 both meant "first to 2 wins."
function winsNeeded(bestOf: number): number {
  return bestOf;
}

/** The last card each side played, for the AI opponents' prompts. */
function lastMovesOf(moves: Move[]): { human: Move | null; cpu: Move | null } {
  const last = (player: PlayerId) => moves.filter((m) => m.player === player).pop() ?? null;
  return { human: last('human'), cpu: last('cpu') };
}

/** Without the lead of a trick still to be answered. */
const completeTricks = (moves: Move[]): Move[] => moves.slice(0, moves.length - (moves.length % 2));

// ---------------------------------------------------------------------------
// Multiplayer bridge: shape a server-sent PlayerVisibleGameState into the
// local AppState that BriscolaBoard expects. Locally the user is always the
// 'human' seat and the opponent is 'cpu', regardless of which MP slot
// (player1/player2) the user actually occupies.
//
// Limitations (Phase 3b):
//   - The opponent's hand is synthesized as N face-down placeholders so the
//     CPU hand row renders the right number of cards. The placeholder cards
//     share suit/value but get unique ids per index for React keys.
//   - Captured piles only show counts during the round (server doesn't send
//     pile contents per move). The bridged state stuffs N placeholders into
//     each captured array so the pile-stack renders the right "thickness";
//     the in-game points pill falls back to `mp.{self,opponent}.points`.
//   - The fake deck synthesizes N face-down placeholders with the trump as
//     the last element, mirroring deck.ts's invariant.
// ---------------------------------------------------------------------------

const MP_PLACEHOLDER_OPP_PREFIX = 'mp-opp-';
const MP_PLACEHOLDER_DECK_PREFIX = 'mp-deck-';
const MP_PLACEHOLDER_CAP_PREFIX = 'mp-cap-';

function mpPlaceholderCard(prefix: string, i: number): BriscolaCard {
  // Rendered face-down only (CardBack in PlayerHand / pile stack); React
  // keys come from the unique id. value: 2 is a "scartina" worth 0 points
  // (POINT_VALUES[2] === 0) so any accidental sumPoints() over a synthetic
  // captured pile is 0 rather than a bogus total — the real running points
  // are passed explicitly via BriscolaBoard's `pilePoints` override.
  return { id: `${prefix}${i}`, suit: 'coins', value: 2 };
}

function mpToBriscolaAppState(
  mp: PlayerVisibleGameState,
  myId: MultiplayerPlayerId
): Extract<AppState, { status: 'playing' | 'roundEnd' }> {
  const oppId: MultiplayerPlayerId = myId === 'player1' ? 'player2' : 'player1';
  const toLocal = (p: MultiplayerPlayerId): PlayerId =>
    p === myId ? 'human' : 'cpu';

  // Synthesize the deck: deckCount cards with the trump as the last element.
  // If deckCount === 0 the trump has already been drawn into a hand, which
  // matches the local invariant (deck length 0 = trump in hand).
  const deck: BriscolaCard[] = [];
  if (mp.round) {
    const total = Math.max(0, mp.round.deckCount);
    // The trump occupies the last slot (index total - 1) when total > 0.
    // Top-of-deck placeholders fill 0..(total - 2).
    if (total > 0) {
      for (let i = 0; i < total - 1; i++) {
        deck.push(mpPlaceholderCard(MP_PLACEHOLDER_DECK_PREFIX, i));
      }
      deck.push(mp.round.trump);
    }
  }

  // Synthesize opponent hand and captured piles — face-down placeholders,
  // unique ids per index so React keys stay stable across re-renders.
  const oppHand: BriscolaCard[] = Array.from(
    { length: mp.opponent.handCount },
    (_, i) => mpPlaceholderCard(MP_PLACEHOLDER_OPP_PREFIX, i)
  );
  // Captured piles are public info in Briscola — the server sends the real
  // cards. Fall back to count-sized placeholders only if (defensively) the
  // arrays are missing, so the pile thickness still renders.
  const myCaptured: BriscolaCard[] =
    mp.self.captured.length > 0 || mp.self.capturedCount === 0
      ? mp.self.captured
      : Array.from({ length: mp.self.capturedCount }, (_, i) =>
          mpPlaceholderCard(`${MP_PLACEHOLDER_CAP_PREFIX}h-`, i)
        );
  const oppCaptured: BriscolaCard[] =
    mp.opponent.captured.length > 0 || mp.opponent.capturedCount === 0
      ? mp.opponent.captured
      : Array.from({ length: mp.opponent.capturedCount }, (_, i) =>
          mpPlaceholderCard(`${MP_PLACEHOLDER_CAP_PREFIX}c-`, i)
        );

  // mp.round is null only when the room is still waiting for the second
  // player. The caller (render branch) gates on mp.round before calling
  // this, but be defensive — fall back to a dummy trump card.
  const trump: BriscolaCard = mp.round?.trump ?? {
    id: 'mp-trump-stub',
    suit: 'coins',
    value: 1,
  };
  const trumpSuit = mp.round?.trumpSuit ?? trump.suit;
  const trickLeadCard = mp.round?.trick.leadCard ?? null;
  const trickLeader: PlayerId = mp.round
    ? toLocal(mp.round.trick.leader)
    : 'human';
  const currentPlayer: PlayerId = mp.round ? toLocal(mp.round.currentPlayer) : 'human';
  const dealer: PlayerId = mp.round ? toLocal(mp.round.dealer) : 'cpu';

  // Map MP status to local GameStatus. 'gameEnd' is treated like 'roundEnd'
  // for the BriscolaBoard wrapper — the actual game-end UI is rendered as a
  // separate overlay outside the board.
  const localStatus: GameStatus =
    mp.status === 'playing' ? 'playing' :
    mp.status === 'roundEnd' ? 'roundEnd' :
    mp.status === 'gameEnd' ? 'roundEnd' :
    'playing';

  const game: GameState = {
    status: localStatus,
    round: {
      deck,
      trump,
      trumpSuit,
      trick: { leadCard: trickLeadCard, leader: trickLeader },
      currentPlayer,
      dealer,
    },
    players: {
      human: { hand: mp.self.hand, captured: myCaptured },
      cpu: { hand: oppHand, captured: oppCaptured },
    },
    scores: { human: mp.scores[myId], cpu: mp.scores[oppId] },
    roundNumber: mp.roundNumber,
    targetScore: mp.targetScore,
    roundHistory: [], // filled in by the caller from multiplayerRoundHistory
  };

  // While the round is in progress, wrap as 'playing'. At round end the
  // caller will replace this with a 'roundEnd' wrapper that fills in
  // finalPoints / roundWinner / matchOver from roundEndData.
  if (localStatus === 'roundEnd') {
    // Placeholder — caller patches finalPoints and roundWinner from
    // multiplayer.roundEndData. matchOver is true if mp.status === 'gameEnd'.
    const roundWinner: PlayerId | 'tie' =
      mp.self.points > mp.opponent.points ? 'human' :
      mp.opponent.points > mp.self.points ? 'cpu' :
      'tie';
    return {
      status: 'roundEnd',
      game,
      finalPoints: { human: mp.self.points, cpu: mp.opponent.points },
      roundWinner,
      matchOver: mp.status === 'gameEnd',
    };
  }
  return { status: 'playing', game };
}

function BriscolaApp({ onSwitchGame, pendingInvite, onInviteHandled, iconChoice, onIconChoiceHandled }: GameAppProps) {
  const t = useT();
  // Multiplayer: separate flag (not part of gameMode) since the lobby
  // replaces the StartScreen UI flow entirely. Seed it from a stored
  // session so a page refresh mid-game comes back up in multiplayer
  // mode: the hook auto-reconnects (restoring roomCode then gameState),
  // but without this seed isMultiplayerMode would reset to false on
  // reload and we'd render the StartScreen over a live, reconnecting
  // session. If the reconnect ultimately fails the hook surfaces an
  // error in the lobby (which this flag still routes to).
  const [isMultiplayerMode, setIsMultiplayerMode] = useState(hasStoredMpSession);
  // Join code parsed from a shared /join/CODE (or ?join=CODE) URL. When
  // set, the MP render branches activate even without a stored session
  // (a fresh visitor following a friend's link), and the lobby opens in
  // join mode with the code prefilled.
  const [initialJoinCode, setInitialJoinCode] = useState(getInitialJoinCode);
  // Master gate for the multiplayer UI: an explicit mode toggle, a
  // restored session, or an inbound join link.
  const inMultiplayer = isMultiplayerMode || initialJoinCode !== undefined;
  // A match against the computer kept from before (savedMatch.ts). Behind an
  // online game it waits until that is left.
  const [saved] = useState(() => (inMultiplayer ? null : loadSavedMatch()));
  const [state, dispatch] = useReducer(reducer, saved?.state ?? ({ status: 'idle' } as AppState));
  const { settings, updateSetting, resetSettings } = useSettings();
  const { play } = useSound({ enabled: settings.soundEnabled });

  // Apply the table-style class to <body> exactly the way Scopa does
  // (the body.table-tablecloth CSS lives in src/index.css). 'green' is
  // the default — no class needed.
  useEffect(() => {
    const body = document.body;
    body.classList.remove('table-green', 'table-tablecloth');
    if (settings.tableStyle !== 'green') {
      body.classList.add(`table-${settings.tableStyle}`);
    }
  }, [settings.tableStyle]);
  // The start screen's choices, saved with the settings: who plays, CPU bots and
  // LLMs alike, whoever is saved and can play now, and how the LLMs do it. Their
  // models and the thinking level are the same settings as Scopa's: chosen in one
  // game, they hold in the other.
  const available = availableOpponents(settings);
  const chosen = {
    opponent: whoCanPlay(settings.briscolaCpuBot, available),
    player1: whoCanPlay(settings.briscolaWatch1, available),
    player2: whoCanPlay(settings.briscolaWatch2, available),
    geminiModel: settings.geminiModel || DEFAULT_GEMINI_MODEL,
    openaiModel: settings.openaiModel || DEFAULT_OPENAI_MODEL,
    claudeModel: settings.claudeModel || DEFAULT_CLAUDE_MODEL,
    openrouterModel: settings.openrouterModel || DEFAULT_OPENROUTER_MODEL,
    thinkingLevel: settings.thinkingLevel,
    conversationMode: settings.briscolaConversationMode,
  };
  // A match keeps to what it began with, also when the settings are reset or a
  // key is removed meanwhile: its record names the opponent and the model, and a
  // bot's memory of the round hangs on the model, thinking and chat mode.
  const [began, setBegan] = useState<typeof chosen | null>(saved && { ...chosen, ...saved.lineUp });
  const lineUp = state.status !== 'idle' && began ? began : chosen;
  const { opponent: opponentName, geminiModel, openaiModel, claudeModel, openrouterModel, thinkingLevel, conversationMode } = lineUp;
  // Watch mode: both seats accept any opponent (CPU or LLM), same as Scopa.
  // Burning LLM quota there is the user's call.
  const { player1, player2 } = lineUp;
  const watchOpponents = useMemo(() => ({ player1, player2 }), [player1, player2]);
  const [bestOf, setBestOf] = useState<number>(saved?.bestOf ?? settings.defaultBestOf);
  const [gameMode, setGameMode] = useState<BriscolaGameMode>('play');
  // Watch mode has no touch input for minutes: keep the screen from locking
  // while the bots play (released at game end, reset or unmount).
  useKeepAwake(gameMode === 'watch' && state.status !== 'idle' && !(state.status === 'roundEnd' && state.matchOver));

  const multiplayer = useBriscolaMultiplayer();

  // Which player's captured pile is currently open as a modal (null = closed).
  // The summary of a round covers it, so it closes with the round
  const [openPile, setOpenPile] = useState<PlayerId | null>(null);
  const roundIsOver = inMultiplayer ? !!(multiplayer.roundEndData || multiplayer.gameEndData) : state.status === 'roundEnd';
  useEffect(() => {
    if (roundIsOver) setOpenPile(null);
  }, [roundIsOver]);

  // Fully leave multiplayer: drop the room, clear both entry signals
  // (explicit toggle + inbound join link), and scrub the /join/CODE URL
  // so we don't immediately re-enter MP from it.
  const exitMultiplayer = useCallback(() => {
    cancelOnDeviceRequests();
    cancelOpenRouterRequests();
    multiplayer.leaveRoom();
    setIsMultiplayerMode(false);
    setInitialJoinCode(undefined);
    setOpenPile(null);
    if (
      window.location.pathname.startsWith('/join/') ||
      window.location.search.includes('join=')
    ) {
      window.history.replaceState({}, '', HOME_PATH);
    }
    // multiplayer.leaveRoom is stable; setters are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Left for the start screen, or for the match against the computer that waits behind the online game. */
  const backFromMultiplayer = () => {
    exitMultiplayer();
    const waiting = state.status === 'idle' ? loadSavedMatch() : null;
    if (!waiting) return;
    setBegan({ ...chosen, ...waiting.lineUp });
    setBestOf(waiting.bestOf);
    setGameMode('play');
    lastMovesRef.current = lastMovesOf(waiting.moves);
    prevTrickMovesRef.current = lastMovesOf(completeTricks(waiting.moves));
    roundMovesRef.current = waiting.moves;
    chatLostRef.current = waiting.moves.length > 0;
    dispatch({ type: 'BRING_BACK', saved: waiting });
  };

  // Keep the URL in sync with the room so the link is shareable and a
  // refresh stays on /join/CODE. Mirrors Scopa.
  // While an invitation is still open in the lobby (initialJoinCode set,
  // not yet joined) the URL keeps naming it, so a refresh reopens this
  // game's lobby instead of a remembered other-game preference;
  // exitMultiplayer scrubs it when the user explicitly leaves.
  useEffect(() => {
    if (multiplayer.roomCode) {
      if (!isInvitePath(multiplayer.roomCode)) {
        window.history.replaceState({}, '', invitePath(multiplayer.roomCode));
      }
    } else if (
      initialJoinCode === undefined &&
      (window.location.pathname.startsWith('/join/') ||
        window.location.search.includes('join='))
    ) {
      window.history.replaceState({}, '', HOME_PATH);
    }
  }, [multiplayer.roomCode, initialJoinCode]);

  // Trick-resolution overlay for multiplayer. When a follow move completes
  // a trick, we hold the BEFORE state visible (so the lead card is still
  // on the table) and inject the just-played follow card into the trick
  // area for a beat before the captured cards sweep to the winner's pile.
  // Without this, server's MOVE_PLAYED arrives and immediately replaces
  // the board with the post-trick state — no animation moment at all.
  const [mpTrickAnim, setMpTrickAnim] = useState<{
    followCard: BriscolaCard;
    follower: PlayerId;
    winner: PlayerId;
    /** The 3D table is still being laid: the follow card has not been shown yet. */
    held?: boolean;
  } | null>(null);

  // 3D table: a lead of the other player on its way to the table. As against
  // the CPU, the card is taken out of the hand and brought down first; until
  // it lies there the board shows the game `before` it.
  const [mpLead, setMpLead] = useState<{
    move: NonNullable<typeof multiplayer.lastMove>;
    before: PlayerVisibleGameState;
    /** 'wait': the trick before it is still being cleared away. */
    phase: 'wait' | 'reveal' | 'moving';
  } | null>(null);
  const mpTrickOverAt = useRef(-Infinity);

  // Transient "dealing" phase for multiplayer. The server sends a fully
  // dealt round (GAME_START / NEXT_ROUND_STARTED); without this the
  // hands would just pop in with no fan animation or 'deal' sound (the
  // bridge maps straight to 'playing'). Edge-triggered once per fresh
  // round; cleared after the deal animation duration.
  const [mpDealing, setMpDealing] = useState(false);
  const mpWasFreshRef = useRef(false);

  // ── Win-odds analysis (single-player Play only; off by default) ──────
  // Play OR watch mode (never multiplayer), always from the bottom seat
  // ('human' / watch player 1), and on screen for the whole round.
  // Not at instant speed between two bots that need no time to think: no
  // position lasts long enough to compute anything, or to read it (as in Scopa).
  const blitz =
    gameMode === 'watch' && settings.animationSpeed === 'instant' &&
    [watchOpponents.player1, watchOpponents.player2].every((name) => !isAIOpponent(name));
  const oddsActive = settings.showWinOdds && !inMultiplayer && !blitz;
  const roundOdds = useRoundOdds({
    enabled: oddsActive,
    game: state.status === 'idle' ? null : state.status === 'drawing' ? state.preDrawGame : state.game,
    dealt: state.status !== 'idle' && state.status !== 'dealing',
    settled: state.status === 'playing' || state.status === 'cpuAnimating',
    totalSamples: settings.winOddsSamples,
  });

  // Per-card win% rendered under each hand card (best one accented).
  // Built from the worker's streamed per-card odds; undefined unless the
  // per-card sub-toggle is on and results have arrived.
  const winOddsHandAnnotations = useMemo<
    Record<string, React.ReactNode> | undefined
  >(() => {
    const pc = roundOdds.perCard;
    if (!settings.showWinOddsPerCard || !pc) return undefined;
    const [best] = Object.values(pc).sort(byOdds);
    const out: Record<string, React.ReactNode> = {};
    for (const [id, o] of Object.entries(pc)) {
      const isBest = byOdds(best, o) === 0;
      out[id] = (
        <span
          style={{
            color: isBest ? 'var(--color-accent)' : 'var(--color-text-primary)',
            fontWeight: isBest ? 700 : 500,
            // Dimmed next to the best card's number, except on the
            // tablecloth, where the numbers sit on a dark pill (index.css)
            opacity: isBest ? 1 : 'var(--card-note-dim, 0.75)',
          }}
        >
          {Math.round(o.winPct)}%
        </span>
      );
    }
    return out;
  }, [roundOdds.perCard, settings.showWinOddsPerCard]);

  // Per-game accumulated round history for the multiplayer match. Server only
  // sends per-round scores at ROUND_END, so we maintain our own list here and
  // feed it into the bridged AppState.roundHistory for the RoundEndOverlay.
  const [multiplayerRoundHistory, setMultiplayerRoundHistory] = useState<
    Array<{ playerPoints: number; cpuPoints: number }>
  >([]);
  // Dedup ref: a roundEndData payload may render multiple times before being
  // cleared; we only want to append once per (roundNumber, points-pair).
  const recordedRoundEndRef = useRef<string | null>(null);

  // Bot wiring and instance caches key on the boolean; level refines depth.
  const useThinking = thinkingLevel !== 'off';
  useEffect(() => {
    setAiThinkingLevel(thinkingLevel);
  }, [thinkingLevel]);
  // Apply a pending service-worker update at the next safe moment: the
  // page keeps running old code until a reload, so reload on the start
  // screen only (never mid-game, never inside the multiplayer flow).
  useUpdateReload(state.status === 'idle' && !isMultiplayerMode);


  // Last move each player made (used as `lastSelfMove` / `lastOpponentMove`
  // when building the LLM prompt). Reset at the start of every round.
  // Two parallel maps:
  //   - `lastMovesRef` is the running per-trick log: updated the moment a
  //     move is dispatched. Used internally for whatever might need "what
  //     was just played" (currently nothing, but the slot stays useful).
  //   - `prevTrickMovesRef` is what the LLM prompt sees as
  //     `lastSelfMove` / `lastOpponentMove`. Updated only when a trick
  //     RESOLVES, so a follower's prompt won't say "opponent's last move
  //     = X" right after saying "opponent led X" — those moves come from
  //     the PRIOR trick.
  const lastMovesRef = useRef(lastMovesOf(saved?.moves ?? []));
  const prevTrickMovesRef = useRef(lastMovesOf(completeTricks(saved?.moves ?? [])));
  // Full chronological list of moves played this round — fed to LLM bots
  // in single-turn mode (where the model has no chat memory).
  const roundMovesRef = useRef<Move[]>(saved?.moves ?? []);
  // A match was brought back in the middle of a round: the opponent's chat about
  // it is gone, so it is told once what was played.
  const chatLostRef = useRef(!!saved?.moves.length);

  // Per-seat "last move + reasoning" snapshot, used by the shared Scopa
  // ReasoningModal. Only LLM bots populate `reasoning`; CPU bots leave it
  // empty and the ThinkingBubble trigger stays hidden.
  const [lastMoveData, setLastMoveData] = useState<{
    human: LastMoveData | null;
    cpu: LastMoveData | null;
  }>({ human: null, cpu: null });
  const [reasoningModal, setReasoningModal] = useState<{
    isOpen: boolean;
    player: PlayerId | null;
  }>({ isOpen: false, player: null });

  // Token stats per seat, refreshed after each LLM call.
  const [tokenStatsBySeat, setTokenStatsBySeat] = useState<{
    human: { stats: GeminiTokenStats | null; delta: GeminiTokenDelta | null };
    cpu: { stats: GeminiTokenStats | null; delta: GeminiTokenDelta | null };
  }>({
    human: { stats: null, delta: null },
    cpu: { stats: null, delta: null },
  });

  // LLM error per seat — when set, the TokenStatsDisplay shows it as an
  // error badge. Cleared on next successful call or by the user.
  const [apiErrorBySeat, setApiErrorBySeat] = useState<{
    human: string | null;
    cpu: string | null;
  }>({ human: null, cpu: null });

  // Seat identifier used to key per-watch-mode bot instances. In play mode
  // the bot always sits in the 'cpu' seat. In watch mode both seats need
  // distinct instances so same-model self-play doesn't intermix histories.
  const seatFor = useCallback(
    (player: PlayerId): 'cpu' | 'p1' | 'p2' =>
      gameMode === 'watch' ? (player === 'human' ? 'p1' : 'p2') : 'cpu',
    [gameMode]
  );

  // Map an opponent name to the actual AI player instance. Falls back to
  // the heuristic CPU if an LLM isn't reachable (proxy unset, no key, etc.)
  // so the game can't deadlock on a config glitch.
  const resolveBot = useCallback(
    (name: BriscolaOpponentName, seat: 'cpu' | 'p1' | 'p2'): AnyAIPlayer => {
      if (name === 'gemini-free') {
        return getGeminiFreeBriscolaAI(seat) ?? CPU_BOTS.heuristic;
      }
      if (name === 'gemini') {
        return (
          getGeminiBriscolaAI(geminiModel, useThinking, conversationMode, seat) ??
          CPU_BOTS.heuristic
        );
      }
      if (name === 'openai') {
        return (
          getOpenAIBriscolaAI(openaiModel, conversationMode, seat) ??
          CPU_BOTS.heuristic
        );
      }
      if (name === 'openrouter') {
        return (
          getOpenRouterBriscolaAI(openrouterModel, conversationMode, seat) ??
          CPU_BOTS.heuristic
        );
      }
      if (name === 'claude') {
        return (
          getClaudeBriscolaAI(claudeModel, useThinking, conversationMode, seat) ??
          CPU_BOTS.heuristic
        );
      }
      if (name === 'apple') {
        return getAppleBriscolaAI(seat) ?? CPU_BOTS.heuristic;
      }
      return CPU_BOTS[name];
    },
    [geminiModel, openaiModel, openrouterModel, claudeModel, useThinking, conversationMode]
  );

  // Look up the current token stats for an opponent name (seat-aware so
  // watch-mode same-model self-play gets distinct per-seat counters).
  const statsFor = useCallback(
    (
      name: BriscolaOpponentName,
      seat: 'cpu' | 'p1' | 'p2'
    ): { stats: GeminiTokenStats | null; delta: GeminiTokenDelta | null } => {
      if (name === 'gemini-free') {
        return {
          stats: getGeminiFreeTokenStats(seat),
          delta: getGeminiFreeTokenDelta(seat),
        };
      }
      if (name === 'gemini') {
        return {
          stats: getGeminiBriscolaTokenStats(geminiModel, useThinking, conversationMode, seat),
          delta: getGeminiBriscolaTokenDelta(geminiModel, useThinking, conversationMode, seat),
        };
      }
      if (name === 'openai') {
        return {
          stats: getOpenAIBriscolaTokenStats(openaiModel, conversationMode, seat),
          delta: getOpenAIBriscolaTokenDelta(openaiModel, conversationMode, seat),
        };
      }
      if (name === 'openrouter') {
        return {
          stats: getOpenRouterBriscolaTokenStats(openrouterModel, conversationMode, seat),
          delta: getOpenRouterBriscolaTokenDelta(openrouterModel, conversationMode, seat),
        };
      }
      if (name === 'claude') {
        return {
          stats: getClaudeBriscolaTokenStats(claudeModel, useThinking, conversationMode, seat),
          delta: getClaudeBriscolaTokenDelta(claudeModel, useThinking, conversationMode, seat),
        };
      }
      return { stats: null, delta: null };
    },
    [geminiModel, openaiModel, openrouterModel, claudeModel, useThinking, conversationMode]
  );

  // Resolve which bot drives a given player. Returns AnyAIPlayer because
  // Play mode may bind 'cpu' to an async LLM; the move-selection effect
  // awaits the result either way.
  const botFor = useCallback(
    (player: PlayerId): AnyAIPlayer => {
      const seat = seatFor(player);
      if (gameMode === 'watch') {
        return resolveBot(
          player === 'human' ? watchOpponents.player1 : watchOpponents.player2,
          seat
        );
      }
      if (player === 'cpu') return resolveBot(opponentName, seat);
      // 'human' seat in Play mode is the user — should never be queried.
      return CPU_BOTS.heuristic;
    },
    [gameMode, watchOpponents, opponentName, resolveBot, seatFor]
  );

  // Animation speed scales every timer-driven duration by a multiplier.
  // 'instant' collapses to near-zero; 'normal' is the unscaled baseline.
  // Wrapped in useCallback so it's stable across renders — otherwise the
  // bot-decision effect would cancel + restart on every parent state
  // change, potentially discarding an in-flight LLM request mid-call.
  const speed = SPEED_MULTIPLIER[settings.animationSpeed];
  const dur = useCallback(
    (base: number) => Math.max(20, Math.round(base * speed)),
    [speed]
  );
  // The other view of the table. While it is on, turnMs() replaces the timings
  // of the 2D animations; it is null in 2D, where they stay as they are.
  // Online 3D runs at normal speed, whatever the setting, as Scopa does.
  const table3dSpeed = multiplayer.gameState ? 'normal' : settings.animationSpeed;
  const matchIsOn = state.status !== 'idle' || multiplayer.gameState !== null;
  const table3d = useTable3D(
    settings.tableView,
    table3dSpeed,
    matchIsOn,
    useCallback((view) => updateSetting('tableView', view), [updateSetting]),
  );
  /** For the analytics events: a ref, so that switching tables sends nothing. */
  const viewShown = useLatest<TableView>(table3d.active ? '3d' : '2d');
  const cardFelt = useVibration(settings.vibration && (gameMode !== 'watch' || multiplayer.gameState !== null), table3d.active);
  // Until then the 3D table is made for whoever would sit there
  const [startMode, setStartMode] = useState<BriscolaGameMode>('play');
  const nextOpponent = () => {
    if (inMultiplayer || startMode === 'multiplayer') return 'multiplayer';
    return startMode === 'watch' ? watchOpponents.player2 : opponentName;
  };
  usePreparedTable(matchIsOn ? null : nextOpponent(), settings);
  const { turnMs, whenLaid } = table3d;
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // "Sign in with OpenRouter": on the callback page load the new key is
  // stored like a pasted one and Settings opens to show it.
  const openrouterLogin = useOpenRouterLogin({
    onKey: (key, valid) => {
      updateSetting('openrouterApiKey', key);
      updateSetting('openrouterKeyValid', valid);
    },
    onConnected: () => setIsSettingsOpen(true),
  });
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  // Runtime game switch awaiting the leave-game confirmation (target game).
  const [confirmSwitchGame, setConfirmSwitchGame] = useState<GameId | null>(null);
  // Invitation (room code) awaiting the leave-game confirmation.
  const [confirmInvite, setConfirmInvite] = useState<string | null>(null);

  // "New Game" sends us back to the StartScreen (idle) so the player can
  // re-pick opponent / best-of before the next match. Only confirm when a
  // match is actually in progress; from idle or after a finished match we
  // can drop back to the lobby without prompting.
  const handleRestartRequest = useCallback(() => {
    const inProgress =
      state.status !== 'idle' &&
      !(state.status === 'roundEnd' && state.matchOver);
    if (inProgress) setConfirmNewGame(true);
    else {
      cancelOnDeviceRequests();
      cancelOpenRouterRequests();
      dispatch({ type: 'RESET' });
    }
  }, [state]);

  const confirmRestart = useCallback(() => {
    setConfirmNewGame(false);
    // A move the on-device model is still working on belongs to the game
    // being abandoned: stop the generation, not just ignore its reply.
    cancelOnDeviceRequests();
    cancelOpenRouterRequests();
    dispatch({ type: 'RESET' });
  }, []);

  // Unmounting (the runtime game switch swaps this component out): nothing
  // will consume a pending on-device reply, so stop it here as well.
  useEffect(() => () => { cancelOnDeviceRequests(); cancelOpenRouterRequests(); }, []);

  /** The saved match is the one on screen: another tab's is left alone. */
  const savedHere = useRef(saved !== null);
  const forgetMatch = useCallback(() => {
    if (savedHere.current) clearSavedMatch();
    savedHere.current = false;
  }, []);

  // ---- Runtime game switch (Briscola ⇄ Scopa) ----------------------------
  // Same leaving semantics as "New Game": a match in progress is abandoned
  // only after the existing confirmation; cancelling keeps it. App.tsx swaps
  // the mounted game once this component has cleaned up after itself.
  const performSwitchGame = useCallback((target: GameId) => {
    setConfirmSwitchGame(null);
    cancelOnDeviceRequests();
    cancelOpenRouterRequests();
    if (!onSwitchGame) return;
    // Leaves the room (server notified, socket closed, stored session and
    // /join URL cleared) so nothing reconnects to it from the other game.
    if (inMultiplayer) exitMultiplayer();
    dispatch({ type: 'RESET' });
    forgetMatch(); // Here: no effect sees the idle state of a component that goes
    onSwitchGame(target);
  }, [onSwitchGame, inMultiplayer, exitMultiplayer, forgetMatch]);

  const soloInProgress =
    state.status !== 'idle' && !(state.status === 'roundEnd' && state.matchOver);
  const requestSwitchGame = useCallback((target: GameId) => {
    if (target === 'briscola') return;
    const multiplayerInProgress = inMultiplayer && !!multiplayer.roomCode;
    if (soloInProgress || multiplayerInProgress) setConfirmSwitchGame(target);
    else performSwitchGame(target);
  }, [soloInProgress, inMultiplayer, multiplayer.roomCode, performSwitchGame]);

  // Passed to the start screen and every Settings modal; undefined hides the
  // switcher entirely (itch builds).
  const switchGameProp = onSwitchGame ? requestSwitchGame : undefined;

  // ---- Invitations arriving while this game is on screen (native deep
  // links). Same leaving semantics as the game switch; an invitation for
  // Scopa hands over with the code so Scopa mounts into its join lobby.
  const applyInvite = useCallback((code: string) => {
    setConfirmInvite(null);
    onInviteHandled?.();
    const target = gameFromRoomCode(code) ?? DEFAULT_GAME;
    // (Not where a seat in that very room is kept)
    if (inMultiplayer && storedMpRoom() !== code) exitMultiplayer();
    cancelOnDeviceRequests();
    cancelOpenRouterRequests();
    if (state.status !== 'idle') dispatch({ type: 'RESET' });
    forgetMatch();
    if (target !== 'briscola') {
      onSwitchGame?.(target, { joinCode: code });
      return;
    }
    try {
      const stored = storage.get(MP_SESSION_KEY);
      if (stored && JSON.parse(stored).roomCode !== code) storage.remove(MP_SESSION_KEY);
    } catch {
      try { storage.remove(MP_SESSION_KEY); } catch { /* ignore */ }
    }
    window.history.replaceState({}, '', invitePath(code));
    setInitialJoinCode(code);
    setIsMultiplayerMode(true);
  }, [onInviteHandled, onSwitchGame, inMultiplayer, exitMultiplayer, forgetMatch, state.status]);

  /**
   * Whether this invitation takes the player out of another room: the one on
   * screen (or on the way back to it), or one in which a seat is kept while the
   * invitation's game is not the one on screen.
   */
  const leavesOtherRoom = (code: string) =>
    (inMultiplayer && (multiplayer.roomCode !== null || storedMpRoom() !== null) && storedMpRoom() !== code) || replacesSeat(code);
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

  const leavingRoom = confirmInvite !== null && leavesOtherRoom(confirmInvite);
  const inviteDialog = (
    <ConfirmDialog
      isOpen={confirmInvite !== null}
      title={t.game.inviteJoinTitle}
      // (Both: a match against the computer, and a seat kept in the other game.
      // Neither: the server has said meanwhile that the room is gone)
      message={[
        leavingRoom && t.game.switchGameMessageMultiplayer,
        (soloInProgress || (!leavingRoom && state.status !== 'idle')) && t.game.inviteJoinMessage(GAME_NAMES.briscola),
      ].filter(Boolean).join(' ')}
      confirmLabel={t.game.inviteJoinConfirm}
      onConfirm={() => {
        if (confirmInvite) applyInvite(confirmInvite);
      }}
      onCancel={() => {
        setConfirmInvite(null);
        onInviteHandled?.();
      }}
    />
  );

  const switchGameDialog = (
    <ConfirmDialog
      isOpen={confirmSwitchGame !== null}
      title={t.game.switchGameTitle(GAME_NAMES[confirmSwitchGame ?? 'scopa'])}
      message={
        inMultiplayer && multiplayer.roomCode
          ? t.game.switchGameMessageMultiplayer
          : t.game.switchGameMessage(GAME_NAMES.briscola)
      }
      confirmLabel={t.game.switchGameConfirm}
      onConfirm={() => {
        if (confirmSwitchGame) performSwitchGame(confirmSwitchGame);
      }}
      onCancel={() => setConfirmSwitchGame(null)}
    />
  );

  // The menu of the app's icon (packaged apps): the other game, or a friend
  const [confirmFriend, setConfirmFriend] = useState(false);
  const playWithFriend = () => {
    setConfirmFriend(false);
    confirmRestart();
    setIsMultiplayerMode(true);
  };
  useEffect(() => {
    if (!iconChoice) return;
    onIconChoiceHandled?.();
    if (iconChoice !== 'friend') requestSwitchGame(iconChoice);
    else if (inMultiplayer) return; // There already
    else if (soloInProgress) setConfirmFriend(true);
    else playWithFriend();
    // Once for each choice, not on every state change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iconChoice]);

  /** Every question that comes before something in progress is given up, for any screen. */
  const leaveDialogs = (
    <>
      {switchGameDialog}
      {inviteDialog}
      <ConfirmDialog
        isOpen={confirmFriend}
        title={t.game.friendTitle}
        message={t.game.inviteJoinMessage(GAME_NAMES.briscola)}
        confirmLabel={t.multiplayer.leaveGame}
        onConfirm={playWithFriend}
        onCancel={() => setConfirmFriend(false)}
      />
    </>
  );
  const stats = useBriscolaStats();

  // Resolve the chosen model id for an opponent name (undefined for non-LLMs).
  const modelFor = useCallback(
    (name: BriscolaOpponentName): string | undefined => {
      if (name === 'gemini') return geminiModel;
      if (name === 'openai') return openaiModel;
      if (name === 'claude') return claudeModel;
      if (name === 'openrouter') return openrouterModel;
      if (name === 'gemini-free') return FREE_AI_MODEL;
      return undefined;
    },
    [geminiModel, openaiModel, openrouterModel, claudeModel]
  );

  // Build the StatsModal opponent list from the stats store: always shows
  // the three CPU bots, plus every distinct (type, model) LLM opponent the
  // player has actually played. Keyed by `${type}::${model ?? ''}` so a
  // click round-trips through getStatsModalGames cleanly.
  const statsModalOpponents: StatsModalOpponent[] = useMemo(() => {
    return stats.getAllDisplayOpponents().map(({ type, model }) => {
      const s = stats.getBotSummary(type, model);
      return {
        key: `${type}::${model ?? ''}`,
        label: (
          <AIPlayerLabel
            aiType={type as ExtendedAIType}
            model={model}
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
  }, [stats]);

  const getStatsModalGames = useCallback(
    (key: string): StatsModalGame[] => {
      const [type, modelPart] = key.split('::');
      const model = modelPart || undefined;
      const rounds = stats.getRoundsAgainst(type as BriscolaOpponentName, model);
      return rounds.map((r) => ({
        id: r.id,
        timestamp: r.timestamp,
        playerScore: r.playerPoints,
        opponentScore: r.cpuPoints,
        outcome: r.outcome,
      }));
    },
    [stats]
  );

  // Record the match into stats exactly once, when matchOver first becomes true.
  // Triggered by the state.status === 'roundEnd' transition.
  //
  // SCOPE: single-player only, by design. This effect keys off the local
  // reducer `state`; the multiplayer branch bypasses the reducer entirely
  // (renders from a server-bridged state) and deliberately never calls
  // stats.recordMatch — multiplayer matches are intentionally NOT tracked.
  // The stats model is keyed by bot opponent type (BriscolaOpponentName);
  // a remote human is a transient nickname that doesn't fit those buckets,
  // and folding them in would skew the per-bot win rates. Watch mode
  // (CPU vs CPU) is excluded for the same "not the user's real games"
  // reason. If MP tracking is ever wanted, add a dedicated 'online'
  // bucket rather than reusing this path.
  const matchRecordedRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.status !== 'roundEnd' || !state.matchOver) return;
    if (gameMode === 'watch') return;
    // De-duplicate per match: build a stable id from the round-end snapshot.
    const matchId = `${state.game.roundNumber}-${state.game.scores.human}-${state.game.scores.cpu}-${state.game.targetScore}`;
    if (matchRecordedRef.current === matchId) return;
    matchRecordedRef.current = matchId;
    stats.recordMatch(
      opponentName,
      modelFor(opponentName),
      state.game.scores.human,
      state.game.scores.cpu,
      bestOf,
      state.game.roundHistory
    );
    trackGameCompleted({ game: 'briscola', mode: 'solo', opponent: opponentName === 'apple' || modelFor(opponentName) ? 'ai' : 'cpu', view: viewShown.current });
    const won = state.game.scores.human > state.game.scores.cpu;
    noteGameFinished(won);
    if (won) feel('win');
  }, [state, opponentName, bestOf, stats, gameMode, modelFor, viewShown]);

  // Clear the dedup id whenever a new match starts.
  useEffect(() => {
    if (state.status === 'idle' || state.status === 'dealing') {
      matchRecordedRef.current = null;
    }
  }, [state.status]);

  // Multiplayer is deliberately absent from the local stats store (see
  // above), but it does count for the anonymous player analytics — same
  // seams as Scopa: a start when gameState appears with no gameEndData
  // (covers the initial GAME_START and rematch NEW_GAME_STARTED), and one
  // completion per gameEndData.
  const multiplayerStartTracked = useRef(false);
  useEffect(() => {
    if (multiplayer.gameState && !multiplayer.gameEndData) {
      if (!multiplayerStartTracked.current) {
        multiplayerStartTracked.current = true;
        trackGameStarted({ game: 'briscola', mode: 'multiplayer', opponent: 'human', view: viewShown.current });
      }
    } else {
      multiplayerStartTracked.current = false;
    }
  }, [multiplayer.gameState, multiplayer.gameEndData, viewShown]);

  const multiplayerCompletedTracked = useRef(false);
  useEffect(() => {
    if (multiplayer.gameEndData && !multiplayer.gameEndData.seenBefore && !multiplayerCompletedTracked.current) {
      multiplayerCompletedTracked.current = true;
      trackGameCompleted({ game: 'briscola', mode: 'multiplayer', opponent: 'human', view: viewShown.current });
      const won = multiplayer.gameEndData.winner === multiplayer.playerId;
      noteGameFinished(won);
      if (won) feel('win');
    }
    if (!multiplayer.gameEndData) {
      multiplayerCompletedTracked.current = false;
    }
  }, [multiplayer.gameEndData, multiplayer.playerId, viewShown]);

  // Reset the per-round last-move pointers + reset the LLM conversation
  // history at the start of every round (dealing → playing transition).
  // prevRoundRef is keyed so that a brand-new match (back to idle then
  // re-dealing round 1) re-triggers the hook even if roundNumber matches.
  const prevRoundRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.status === 'idle') {
      prevRoundRef.current = null;
      return;
    }
    if (state.status !== 'dealing') return;
    const roundNumber = state.game.roundNumber;
    const key = `${roundNumber}-${state.game.round.dealer}-${state.game.targetScore}`;
    if (prevRoundRef.current === key) return;
    prevRoundRef.current = key;
    // Direct-provider bots own their game totals. Start with fresh instances
    // so a previous match (including any late reply) cannot add to this one.
    if (roundNumber === 1) {
      clearGeminiCache();
      clearOpenAICache();
      clearClaudeCache();
    }
    lastMovesRef.current = { human: null, cpu: null };
    prevTrickMovesRef.current = { human: null, cpu: null };
    roundMovesRef.current = [];
    chatLostRef.current = false;
    setLastMoveData({ human: null, cpu: null });
    setTokenStatsBySeat({
      human: { stats: null, delta: null },
      cpu: { stats: null, delta: null },
    });
    setApiErrorBySeat({ human: null, cpu: null });
    // Build the (opponent, seat) pairs whose LLM lifecycle we need to
    // nudge. Play mode = the single opponent in the cpu seat; Watch mode
    // = both seats (p1 / p2) with potentially different opponents.
    const activeOpponents: Array<{ op: BriscolaOpponentName; seat: 'cpu' | 'p1' | 'p2' }> =
      gameMode === 'watch'
        ? [
            { op: watchOpponents.player1, seat: 'p1' },
            { op: watchOpponents.player2, seat: 'p2' },
          ]
        : [{ op: opponentName, seat: 'cpu' }];
    for (const { op, seat } of activeOpponents) {
      if (op === 'gemini-free') {
        if (roundNumber === 1) newGeminiFreeGame(seat);
        startGeminiFreeRound(seat);
      } else if (op === 'gemini') startGeminiRound(geminiModel, useThinking, conversationMode, seat);
      else if (op === 'openai') startOpenAIRound(openaiModel, conversationMode, seat);
      else if (op === 'claude') startClaudeRound(claudeModel, useThinking, conversationMode, seat);
      else if (op === 'openrouter') {
        // Game totals belong to one match: a new match starts them from zero
        if (roundNumber === 1) startOpenRouterMatch(openrouterModel, conversationMode, seat);
        startOpenRouterRound(openrouterModel, conversationMode, seat);
      }
      else if (op === 'apple') startAppleBriscolaRound(seat);
    }
  }, [state, opponentName, gameMode, watchOpponents, geminiModel, openaiModel, openrouterModel, claudeModel, useThinking, conversationMode]);

  // Close out the LLM round when we hit roundEnd. (No-op for sync bots.)
  useEffect(() => {
    if (state.status !== 'roundEnd') return;
    const activeOpponents: Array<{ op: BriscolaOpponentName; seat: 'cpu' | 'p1' | 'p2' }> =
      gameMode === 'watch'
        ? [
            { op: watchOpponents.player1, seat: 'p1' },
            { op: watchOpponents.player2, seat: 'p2' },
          ]
        : [{ op: opponentName, seat: 'cpu' }];
    for (const { op, seat } of activeOpponents) {
      if (op === 'gemini-free') endGeminiFreeRound(seat);
      else if (op === 'gemini') endGeminiRound(geminiModel, useThinking, conversationMode, seat);
      else if (op === 'openai') endOpenAIRound(openaiModel, conversationMode, seat);
      else if (op === 'claude') endClaudeRound(claudeModel, useThinking, conversationMode, seat);
      else if (op === 'openrouter') endOpenRouterRound(openrouterModel, conversationMode, seat);
      else if (op === 'apple') endAppleBriscolaRound(seat);
    }
  }, [state.status, opponentName, gameMode, watchOpponents, geminiModel, openaiModel, openrouterModel, claudeModel, useThinking, conversationMode]);

  // Keep the match on the device (savedMatch.ts). Below the two effects above:
  // the result is recorded before the match is removed, and the moves of the
  // last round are gone when the next one is saved.
  useEffect(() => {
    const game = gameMode === 'play' ? restingGame(state) : null;
    if (game && began) {
      savedHere.current = true;
      saveMatch(game, { lineUp: began, bestOf, moves: roundMovesRef.current });
    } else {
      forgetMatch();
    }
  }, [state, gameMode, began, bestOf, forgetMatch]);

  // CPU decision → CPU_START. Fires whenever the current player is bot-
  // controlled: always 'cpu' in Play mode, both 'human' and 'cpu' in Watch.
  useEffect(() => {
    if (state.status !== 'playing') return;
    const current = state.game.round.currentPlayer;
    const isBot = gameMode === 'watch' || current === 'cpu';
    if (!isBot) return;
    if (state.game.players[current].hand.length === 0) return;

    const g = state.game;
    const opp: PlayerId = current === 'human' ? 'cpu' : 'human';
    const bot = botFor(current);
    // Build the legal-moves list — in Briscola every hand card is a legal
    // move (no follow-suit), so this is just hand.map → Move.
    const validMoves: Move[] = g.players[current].hand.map((c) => ({
      player: current,
      cardPlayed: c,
    }));
    const llmCtx: LLMAIContext = {
      hand: g.players[current].hand,
      player: current,
      trump: g.round.trump,
      trumpSuit: g.round.trumpSuit,
      leadCard: g.round.trick.leadCard,
      deckCount: g.round.deck.length,
      myCaptured: g.players[current].captured,
      oppCaptured: g.players[opp].captured,
      scores: { self: g.scores[current], opponent: g.scores[opp] },
      targetScore: g.targetScore,
      roundNumber: g.roundNumber,
      opponentHandCount: g.players[opp].hand.length,
      lastSelfMove: prevTrickMovesRef.current[current],
      lastOpponentMove: prevTrickMovesRef.current[opp],
      validMoves,
      roundMoveHistory: [...roundMovesRef.current],
      chatLost: chatLostRef.current,
    };

    let cancelled = false;
    const moveTimer = setTimeout(async () => {
      if (cancelled) return;
      try {
        const move = isAsyncAI(bot)
          ? await bot.selectMove(llmCtx)
          : bot.selectMove(llmCtx);
        if (cancelled) return;
        // Validate the move is actually legal — async LLMs can return stale
        // ids if the state mutated mid-request (cancellation race).
        const stillLegal = g.players[current].hand.some(
          (c) => c.id === move.cardPlayed.id
        );
        if (!stillLegal) return;
        chatLostRef.current = false;
        lastMovesRef.current[current] = move;
        roundMovesRef.current.push(move);
        // Snapshot this seat's move for the ReasoningModal. Briscola has no
        // captures-from-table notion, so tableCards / capturedCards stay
        // empty — the modal will just render the played card + reasoning.
        const seatOpponent =
          gameMode === 'watch'
            ? current === 'human'
              ? watchOpponents.player1
              : watchOpponents.player2
            : opponentName;
        const reasoning = (bot as { lastReasoning?: string }).lastReasoning ?? '';
        const fallback = (bot as { lastMoveWasFallback?: boolean }).lastMoveWasFallback === true;
        const servedModel = (bot as { lastServedModel?: string }).lastServedModel;
        const opp: PlayerId = current === 'human' ? 'cpu' : 'human';
        // For Briscola, the "table" at the moment of the play is just the
        // opponent's lead card (if the bot was following) or empty (if the
        // bot was leading). If the bot's follow won the trick, mark the
        // lead as captured so the modal highlights it as taken.
        const leadAtPlay = g.round.trick.leadCard;
        const tableCards = leadAtPlay ? [leadAtPlay] : [];
        const capturedCards =
          leadAtPlay &&
          trickWinner(
            leadAtPlay,
            g.round.trick.leader,
            move.cardPlayed,
            current,
            g.round.trumpSuit
          ) === current
            ? [leadAtPlay]
            : [];
        setLastMoveData((prev) => ({
          ...prev,
          [current]: {
            cardPlayed: move.cardPlayed,
            tableCards,
            capturedCards,
            reasoning,
            fallback,
            servedModel,
            player: current,
            aiName: bot.name || (seatOpponent ? BOT_LABELS[seatOpponent] : undefined),
            opponentHandCount: g.players[opp].hand.length,
            otherHandCards: g.players[current].hand.filter(
              (c) => c.id !== move.cardPlayed.id
            ),
          } satisfies LastMoveData,
        }));
        if (seatOpponent) {
          const snapshot = statsFor(seatOpponent, seatFor(current));
          setTokenStatsBySeat((prev) => ({ ...prev, [current]: snapshot }));
        }
        setApiErrorBySeat((prev) =>
          prev[current] === null ? prev : { ...prev, [current]: null }
        );
        dispatch({ type: 'CPU_START', move });
      } catch (e) {
        if (cancelled) return;
        const msg =
          e instanceof RateLimitError
            ? (e.scope === 'global' ? t.briscola.sharedRateLimit : t.briscola.rateLimit(e.gamesUsed, e.gamesLimit))
            : e instanceof Error
              ? e.message
              : String(e);
        if (e instanceof RateLimitError) {
           
          console.warn('[briscola] LLM rate-limit hit, falling back to heuristic.');
        } else {
          console.error('[briscola] LLM move failed:', e);
        }
        setApiErrorBySeat((prev) => ({ ...prev, [current]: msg }));
        // Don't lock up the game — fall back to a sync bot for this move.
        const fallback = CPU_BOTS.heuristic.selectMove(llmCtx);
        lastMovesRef.current[current] = fallback;
        roundMovesRef.current.push(fallback);
        dispatch({ type: 'CPU_START', move: fallback });
      }
    }, dur(CPU_DECISION_DELAY_MS));
    return () => {
      cancelled = true;
      clearTimeout(moveTimer);
    };
    // statsFor and the watch/opponent-name references inside the async
    // closure are belt-and-suspenders here — botFor already depends on
    // them, so when any of them change botFor becomes a new reference
    // and this effect re-runs (cancellation fires on cleanup). Listing
    // them explicitly keeps things robust if botFor's identity ever
    // gets memoized differently in the future.
  }, [state, botFor, gameMode, dur, watchOpponents, opponentName, statsFor, seatFor]);

  // cpuAnimating: reveal → moving → apply. The 'play' sound fires when
  // the card actually LANDS in the play area (end of the moving phase),
  // not when it starts flying — otherwise it feels disconnected from
  // the visual since the move takes ~500ms. This and the steps after it wait
  // while the 3D table is being laid; the bot may go on thinking meanwhile.
  useEffect(() => {
    if (state.status !== 'cpuAnimating' || table3d.waiting) return;
    if (state.phase === 'reveal') {
      const t = setTimeout(() => dispatch({ type: 'CPU_PHASE_MOVING' }), turnMs('reveal') ?? dur(CPU_REVEAL_MS));
      return () => clearTimeout(t);
    }
    if (state.phase === 'moving') {
      const t = setTimeout(() => {
        play('play');
        dispatch({ type: 'CPU_APPLY' });
      }, turnMs('move') ?? dur(CPU_MOVE_MS));
      return () => clearTimeout(t);
    }
  }, [state, play, dur, turnMs, table3d.waiting]);

  // animatingTrick: hold then resolve (capture sound on resolution).
  // Also snapshot the just-completed trick's plays into prevTrickMovesRef
  // so the next prompt's "Your last move / Opponent's last move" reflects
  // the PRIOR trick, not the one currently being led.
  useEffect(() => {
    if (state.status !== 'animatingTrick' || table3d.waiting) return;
    const t = setTimeout(() => {
      play('capture');
      prevTrickMovesRef.current = { ...lastMovesRef.current };
      dispatch({ type: 'RESOLVE_TRICK' });
    }, turnMs('trickVisible') ?? dur(TRICK_VISIBLE_MS));
    return () => clearTimeout(t);
  }, [state, play, dur, turnMs, table3d.waiting]);

  // dealing: play a single 'deal' card-fan sound (matches Scopa, which
  // uses one play('deal') per dealing phase), then transition to playing.
  useEffect(() => {
    if (state.status !== 'dealing' || table3d.waiting) return;
    play('deal');
    // Slight buffer beyond the animation duration so cards fully settle
    const t = setTimeout(
      () => dispatch({ type: 'DEAL_COMPLETE' }),
      turnMs('dealHands') ?? dur(DEALING_HANDS_DURATION + 100)
    );
    return () => clearTimeout(t);
  }, [state, play, dur, turnMs, table3d.waiting]);

  // drawing: hold for the duration of the draw animation, then advance.
  // Deliberately no draw-sound here — the per-trick click train was too
  // busy on top of the capture sound that fires at the same time.
  useEffect(() => {
    if (state.status !== 'drawing' || table3d.waiting) return;
    const t = setTimeout(() => dispatch({ type: 'DRAW_COMPLETE' }), turnMs('draw') ?? dur(DRAW_DURATION_MS + 50));
    return () => clearTimeout(t);
  }, [state, dur, turnMs, table3d.waiting]);

  // ---------------------------------------------------------------------------
  // Multiplayer bridging effects
  // ---------------------------------------------------------------------------

  // When the server reports a move, fire a sound and apply the pending
  // state. For trick-completing moves we render an `animatingTrick`
  // bridged state for TRICK_VISIBLE_MS so both cards are visible together
  // before the capture sweeps them into the winner's pile. Lead plays
  // commit immediately — the played card just appears in the trick area.
  // The winner's next lead may come in meanwhile: it waits in the hook and
  // becomes lastMove once this one's state has been applied. The 3D table also
  // shows how the other player's lead gets to the table (mpLead).
  const { lastMove: onlineMove, applyPendingState } = multiplayer;
  useEffect(() => {
    if (!onlineMove || !multiplayer.playerId) return;
    const beforeState = multiplayer.gameState;
    const round = beforeState?.round;
    const wasFollow = round?.trick.leadCard != null;
    if (table3d.active && beforeState && !wasFollow && onlineMove.byPlayer !== multiplayer.playerId) {
      setMpLead({ move: onlineMove, before: beforeState, phase: 'wait' });
      return () => setMpLead(null); // Also when the server sent the whole game anew meanwhile
    }
    if (!wasFollow || !beforeState || !round) {
      // Lead play: the card just appears in the trick area. Play the
      // light "card down" sound immediately and commit.
      play('play');
      if (onlineMove.byPlayer === multiplayer.playerId) cardFelt();
      applyPendingState();
      return;
    }
    // Identify who follows + who wins. Map multiplayer ids to local
    // human/cpu first so trickWinner (typed for PlayerId) is happy.
    const myId = multiplayer.playerId;
    const leader: PlayerId = round.trick.leader === myId ? 'human' : 'cpu';
    const follower: PlayerId =
      onlineMove.move.player === myId ? 'human' : 'cpu';
    const followCard = onlineMove.move.cardPlayed;
    const leadCard = round.trick.leadCard!;
    const winner = trickWinner(
      leadCard,
      leader,
      followCard,
      follower,
      round.trumpSuit
    );
    // The follow card lands in the trick area now (light sound); the
    // capture sound fires when the trick actually resolves after the
    // hold — matches single-player timing.
    let t: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    /** Now, or once the 3D table has been laid: nothing is played in the dark. */
    const whenSeen = (next: () => void) => {
      const laid = whenLaid();
      if (!laid) next();
      else void laid.then(() => {
        if (!gone) next();
      });
    };
    if (table3d.waiting) setMpTrickAnim({ followCard, follower, winner, held: true });
    whenSeen(() => {
      play('play');
      if (follower === 'human') cardFelt();
      setMpTrickAnim({ followCard, follower, winner });
      t = setTimeout(() => whenSeen(() => {
        play('capture');
        setMpTrickAnim(null);
        mpTrickOverAt.current = performance.now();
        applyPendingState();
      }), turnMs('trickVisible') ?? dur(TRICK_VISIBLE_MS));
    });
    return () => {
      gone = true;
      clearTimeout(t);
      setMpTrickAnim(null); // Also when the server sent the whole game anew meanwhile
    };
    // Intentionally only depends on lastMove identity — applyPendingState,
    // play, dur are stable; gameState/playerId are read once at trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineMove]);

  // The other player's lead at the 3D table, step by step; then the turn changes
  useEffect(() => {
    if (!mpLead) return;
    const land = () => {
      play('play');
      setMpLead(null);
      applyPendingState();
    };
    if (!table3d.active) {
      // Back at the 2D table, where the card just appears
      land();
      return;
    }
    if (mpDealing || table3d.waiting) return;
    const { phase } = mpLead;
    const ms = phase === 'wait'
      ? mpTrickOverAt.current + (turnMs('draw') ?? 0) - performance.now()
      : turnMs(phase === 'reveal' ? 'reveal' : 'move') ?? 0;
    const t = setTimeout(() => {
      if (phase === 'moving') land();
      else setMpLead({ ...mpLead, phase: phase === 'wait' ? 'reveal' : 'moving' });
    }, Math.max(0, ms));
    return () => clearTimeout(t);
  }, [mpLead, mpDealing, play, applyPendingState, turnMs, table3d.active, table3d.waiting]);

  // Append finished rounds to the multiplayer history. Dedup on a key built
  // from the round number + final point split so re-renders of the same
  // roundEndData payload don't append twice.
  useEffect(() => {
    if (!multiplayer.roundEndData || !multiplayer.gameState || !multiplayer.playerId) {
      return;
    }
    const myId = multiplayer.playerId;
    const oppId: MultiplayerPlayerId = myId === 'player1' ? 'player2' : 'player1';
    const myScore = multiplayer.roundEndData.scores[myId];
    const oppScore = multiplayer.roundEndData.scores[oppId];
    const key = `${multiplayer.gameState.roundNumber}-${myScore.points}-${oppScore.points}`;
    if (recordedRoundEndRef.current === key) return;
    recordedRoundEndRef.current = key;
    setMultiplayerRoundHistory((prev) => [
      ...prev,
      { playerPoints: myScore.points, cpuPoints: oppScore.points },
    ]);
  }, [multiplayer.roundEndData, multiplayer.gameState, multiplayer.playerId]);

  // Reset accumulated multiplayer round history whenever a brand-new game
  // starts (i.e. we transition from no gameState to having one with round 1).
  useEffect(() => {
    if (multiplayer.gameState?.roundNumber === 1 &&
        multiplayer.gameState.round?.trick.leadCard === null &&
        multiplayer.gameState.self.capturedCount === 0 &&
        multiplayer.gameState.opponent.capturedCount === 0) {
      setMultiplayerRoundHistory([]);
      recordedRoundEndRef.current = null;
    }
  }, [multiplayer.gameState]);

  // Multiplayer deal animation + sound. The server delivers a fully dealt
  // round, so we synthesize the dealing phase locally: edge-detect the
  // transition INTO a freshly-dealt round (full hands, no trick, no
  // captures) and run a 'dealing' bridged state for the animation's
  // duration, mirroring single-player's idle→dealing→playing flow.
  useEffect(() => {
    const gs = multiplayer.gameState;
    // Left while the 3D table was still being laid: nothing is dealt any more
    if (!gs) setMpDealing(false);
    const isFresh =
      !!gs &&
      !!gs.round &&
      gs.round.trick.leadCard === null &&
      gs.self.hand.length === CARDS_PER_HAND &&
      gs.self.capturedCount === 0 &&
      gs.opponent.capturedCount === 0;

    if (isFresh && !mpWasFreshRef.current) {
      mpWasFreshRef.current = true;
      setMpDealing(true);
    }
    if (!isFresh) {
      // Left the fresh state (first move played, or round/game ended) —
      // re-arm so the next round's deal triggers again.
      mpWasFreshRef.current = false;
    }
  }, [multiplayer.gameState]);
  // On its own: a quick first lead changes gameState, but must not stop the deal
  // halfway, which would leave this player without cards for the whole round.
  useEffect(() => {
    if (!mpDealing || table3d.waiting) return;
    play('deal');
    const t = setTimeout(
      () => setMpDealing(false),
      turnMs('dealHands') ?? dur(DEALING_HANDS_DURATION + 100)
    );
    return () => clearTimeout(t);
  }, [mpDealing, play, dur, turnMs, table3d.waiting]);

  // The state as it is, not as it was when a card on the screen got its click
  // handler: two quick clicks on a stalled page both come with the same one.
  const stateNow = useLatest(state);
  const onPlayerCardClick = useCallback(
    (card: BriscolaCard) => {
      // Watch mode: the 'human' seat is bot-controlled — ignore clicks so
      // we don't double-play.
      if (gameMode === 'watch') return;
      const now = stateNow.current;
      const move: Move = { player: 'human', cardPlayed: card };
      if (now.status !== 'playing' || !isValidMove(now.game, move)) return;
      lastMovesRef.current.human = move;
      roundMovesRef.current.push(move);
      play('play');
      cardFelt();
      dispatch({ type: 'HUMAN_PLAY', move });
    },
    [play, cardFelt, gameMode, stateNow]
  );

  // Build a display label that includes the model when available — so every
  // UI surface (scoreboard, pile, modal title) agrees on "Claude Opus 4.7"
  // instead of some saying just "Claude" and others "Sonnet 4.5". Delegates
  // to Scopa's getAIDisplayNameText so both games format identically.
  const labelWithModel = useCallback(
    (name: BriscolaOpponentName): string =>
      getAIDisplayNameText(name as ExtendedAIType, modelFor(name), false),
    [modelFor]
  );

  // Multiplayer in-game render: take over before the single-player branches
  // once the server has sent a game state. Reuses BriscolaBoard but driven
  // by a bridged AppState built from the server payload.
  if (
    inMultiplayer &&
    multiplayer.gameState &&
    multiplayer.gameState.round &&
    multiplayer.playerId
  ) {
    const mp = mpLead?.before ?? multiplayer.gameState;
    const myId = multiplayer.playerId;
    const oppId: MultiplayerPlayerId = myId === 'player1' ? 'player2' : 'player1';
    const isMyTurn = mp.round!.currentPlayer === myId;

    // Build the bridged AppState. Patch in our locally-tracked round history
    // and (if this is a roundEnd state) the actual finalPoints from the
    // server's roundEndData rather than the stale self/opponent.points.
    const bridged = mpToBriscolaAppState(mp, myId);
    const patchedGame: GameState = {
      ...bridged.game,
      // After a reload only the later rounds are known: no summary rather than a wrong one
      roundHistory: multiplayerRoundHistory.length === mp.roundNumber ? multiplayerRoundHistory : [],
    };
    let bridgedState: Exclude<AppState, { status: 'idle' }>;
    if (bridged.status === 'roundEnd') {
      // Override with server-reported scores when available (more accurate
      // than the in-state .points field at the boundary).
      const finalHuman =
        multiplayer.roundEndData?.scores[myId].points ?? bridged.finalPoints.human;
      const finalCpu =
        multiplayer.roundEndData?.scores[oppId].points ?? bridged.finalPoints.cpu;
      const winner: PlayerId | 'tie' =
        finalHuman > finalCpu ? 'human' : finalCpu > finalHuman ? 'cpu' : 'tie';
      const cumHuman =
        multiplayer.roundEndData?.cumulativeScores[myId] ?? mp.scores[myId];
      const cumCpu =
        multiplayer.roundEndData?.cumulativeScores[oppId] ?? mp.scores[oppId];
      bridgedState = {
        status: 'roundEnd',
        game: {
          ...patchedGame,
          scores: { human: cumHuman, cpu: cumCpu },
          status: 'roundEnd',
        },
        finalPoints: { human: finalHuman, cpu: finalCpu },
        roundWinner: winner,
        matchOver: !!multiplayer.gameEndData,
      };
    } else if (mpTrickAnim && !mpTrickAnim.held && patchedGame.round.trick.leadCard) {
      // Render the just-completed trick: two cards visible in the trick
      // area with a winner highlight. After TRICK_VISIBLE_MS the
      // lastMove effect clears mpTrickAnim and calls applyPendingState,
      // which fast-forwards to the next playing state.
      bridgedState = {
        status: 'animatingTrick',
        game: patchedGame,
        trick: {
          leadCard: patchedGame.round.trick.leadCard,
          leader: patchedGame.round.trick.leader,
          followCard: mpTrickAnim.followCard,
          follower: mpTrickAnim.follower,
          winner: mpTrickAnim.winner,
          // `resolved` is only consumed by the reducer's RESOLVE_TRICK
          // case (which we never dispatch in multiplayer) — use the
          // current game as a placeholder.
          resolved: patchedGame,
        },
      };
    } else if (mpDealing) {
      // Fresh round just arrived from the server — show the deal fan
      // animation (DealingAnimation triggers on status === 'dealing').
      // The deal-effect's timeout clears mpDealing, falling through to
      // 'playing'.
      bridgedState = { status: 'dealing', game: patchedGame };
    } else if (table3d.active && mpLead && mpLead.phase !== 'wait') {
      bridgedState = {
        status: 'cpuAnimating',
        game: patchedGame,
        cpuMove: { player: 'cpu', cardPlayed: mpLead.move.move.cardPlayed },
        phase: mpLead.phase,
      };
    } else {
      bridgedState = { status: 'playing', game: patchedGame };
    }

    const opponentLabel = multiplayer.opponentNickname || t.common.opponent;
    const youLabel = multiplayer.nickname || t.common.you;

    const handleLeaveMultiplayer = backFromMultiplayer;

    const handleMultiplayerCardClick = (card: BriscolaCard) => {
      if (!isMyTurn) return;
      // Make sure the card is actually in our hand (defensive — UI might fire
      // a click on a placeholder card if state shapes ever diverge).
      if (!mp.self.hand.some((c) => c.id === card.id)) return;
      // NOTE: no optimistic click sound. All multiplayer audio is driven
      // by the MOVE_PLAYED echo in the lastMove effect, so both players
      // hear it from the same server event and stay in sync. Playing a
      // sound here would (a) double up for the mover (click + echo) and
      // (b) fire a full round-trip earlier than the opponent hears it.
      multiplayer.playMove({ player: myId, cardPlayed: card });
    };

    const handleMultiplayerNextRound = () => {
      multiplayer.continueToNextRound();
    };

    // onRestart fires from two places that don't overlap in time:
    //  - GameControls' "New Game" button mid-game → leave the room
    //  - RoundEndOverlay's "Play Again" at match-over → request rematch
    // Differentiate on whether the server has sent gameEndData.
    const handleMultiplayerRestart = () => {
      if (multiplayer.gameEndData) {
        multiplayer.requestNewGame();
      } else {
        handleLeaveMultiplayer();
      }
    };

    const mpNextRound = {
      iRequested: multiplayer.nextRoundRequests.has(myId),
      opponentRequested: multiplayer.nextRoundRequests.has(oppId),
      opponentLabel,
      onLeave: handleLeaveMultiplayer,
    };
    const mpRematch = {
      iRequested: multiplayer.newGameRequestedBy === myId,
      opponentRequested:
        multiplayer.newGameRequestedBy !== null &&
        multiplayer.newGameRequestedBy !== myId,
      opponentLabel,
    };

    // Turn timer (only shown when the room enabled timed turns)
    const turnTimer = multiplayer.turnTimerEnabled && multiplayer.turnTimerSeconds !== null && (
      <TurnTimer
        secondsRemaining={multiplayer.turnTimerSeconds}
        isMyTurn={isMyTurn}
        canForceMove={multiplayer.canForceMove}
        onForceMove={multiplayer.forceMove}
      />
    );

    return (
      <DeckProvider deck={settings.deck}>
        <Table3DNotice table3d={table3d} />
        <BriscolaBoard
          table3d={table3d}
          settings={{ ...settings, animationSpeed: table3dSpeed }}
          turnTimer={turnTimer}
          state={bridgedState}
          cpuBotLabel={opponentLabel}
          // null = remote human opponent; BriscolaBoard then renders the
          // plain cpuBotLabel (opponent's nickname) instead of an AI brand icon.
          opponentName={null}
          humanLabel={youLabel}
          humanBotName={null}
          isWatchMode={false}
          autoAdvanceSpectator={false}
          showPileStats={settings.showPileStats && multiplayer.pileStatsEnabled}
          onCardClick={handleMultiplayerCardClick}
          onOpenReasoning={() => {
            /* no LLM reasoning in multiplayer */
          }}
          lastMoveData={{ human: null, cpu: null }}
          tokenStatsBySeat={{
            human: { stats: null, delta: null },
            cpu: { stats: null, delta: null },
          }}
          apiErrorBySeat={{ human: null, cpu: null }}
          onDismissApiError={() => {
            /* no LLM errors in multiplayer */
          }}
          cpuIsLLM={false}
          cpuHasTokens={false}
          humanIsLLM={false}
          humanHasTokens={false}
          onNextRound={handleMultiplayerNextRound}
          onRestart={handleMultiplayerRestart}
          onOpenPile={setOpenPile}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenStats={() => setIsStatsOpen(true)}
          onOpenRules={() => setIsRulesOpen(true)}
          // Authoritative running points from the server.
          pilePoints={{ human: mp.self.points, cpu: mp.opponent.points }}
          // Host option: pile-review modal on/off.
          pilesClickable={multiplayer.pileViewEnabled}
          // Two-sided "ready" handshakes, shown inside the round-end /
          // match-over overlay (the old fixed banner sat behind it at
          // z-index 100 vs the overlay's 1000, so it was never visible
          // exactly when it mattered).
          mpNextRound={mpNextRound}
          mpRematch={mpRematch}
          mpControls={{
            onRequestRestart: multiplayer.requestRestart,
            onQuitGame: handleLeaveMultiplayer,
          }}
        />
        {/* Opponent-disconnected overlay (server reports OPPONENT_DISCONNECTED).
            Nobody has to come back for the result of the match, only for another one */}
        {!multiplayer.isOpponentConnected && (!multiplayer.gameEndData || mpRematch.iRequested) && (
          <OpponentDisconnected
            opponentNickname={multiplayer.opponentNickname}
            onLeaveRoom={handleLeaveMultiplayer}
          />
        )}
        {/* Mid-game restart proposal handshake (two-sided). */}
        {multiplayer.restartRequestedBy && (
          <RestartOverlay
            requestedBy={
              multiplayer.restartRequestedBy === multiplayer.playerId
                ? 'self'
                : 'opponent'
            }
            opponentNickname={multiplayer.opponentNickname || t.common.opponent}
            onRequestRestart={multiplayer.requestRestart}
            onCancel={multiplayer.requestRestart}
            onDecline={multiplayer.declineRestart}
          />
        )}
        {!table3d.active && turnTimer}
        {/* The next-round / rematch "ready" handshakes are rendered
            INSIDE RoundEndOverlay (see mpNextRound / mpRematch). A
            separate fixed banner used to live here but the round-end
            overlay (z-index 1000) covered it (z-index 100), so it was
            invisible exactly when those messages mattered. */}
        {openPile && (
          <BriscolaCapturedModal
            // Server now sends the live captured piles (public info in
            // Briscola). Fall back to round/game-end payloads if needed.
            cards={
              openPile === 'human'
                ? (mp.self.captured.length > 0
                    ? mp.self.captured
                    : multiplayer.roundEndData?.capturedCards[myId] ??
                      multiplayer.gameEndData?.capturedCards[myId] ??
                      [])
                : (mp.opponent.captured.length > 0
                    ? mp.opponent.captured
                    : multiplayer.roundEndData?.capturedCards[oppId] ??
                      multiplayer.gameEndData?.capturedCards[oppId] ??
                      [])
            }
            playerName={openPile === 'human' ? youLabel : opponentLabel}
            onClose={() => setOpenPile(null)}
          />
        )}
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onUpdateSetting={updateSetting}
          onResetSettings={resetSettings}
          game="briscola"
          onSwitchGame={switchGameProp}
          shows3D={table3d.active}
          openrouterLogin={openrouterLogin}
        />
        {leaveDialogs}
        <StatsModal
          isOpen={isStatsOpen}
          onClose={() => setIsStatsOpen(false)}
          opponents={statsModalOpponents}
          getGames={getStatsModalGames}
          onClearStats={stats.clearStats}
        />
        <RulesModal
          isOpen={isRulesOpen}
          onClose={() => setIsRulesOpen(false)}
          game="briscola"
        />
      </DeckProvider>
    );
  }

  // Reconnecting after a page refresh / transient socket drop. Gate on
  // the hook's isReconnecting (true from RECONNECT sent until
  // RECONNECT_SUCCESS / terminal failure) — connectionStatus flips to
  // 'connected' the instant the WS handshake completes, well before the
  // room is restored, so it can't drive this screen. Without this we'd
  // show the WaitingForOpponent room ("share this code — nobody joined").
  // On terminal failure the hook clears the session + roomCode, so this
  // falls through to the lobby with a persistent error message.
  if (
    inMultiplayer &&
    !multiplayer.gameState &&
    multiplayer.isReconnecting
  ) {
    return (
      <>
        <div style={overlay}>
          <div style={overlayCard}>
            <h2 style={{ marginTop: 0 }}>{t.game.reconnecting}</h2>
            <p style={{ opacity: 0.75, margin: '0.5rem 0 1.25rem' }}>
              {t.game.restoringGame(multiplayer.roomCode)}
            </p>
            <button style={primaryButton} onClick={backFromMultiplayer}>
              {t.multiplayer.leaveGame}
            </button>
          </div>
        </div>
        {leaveDialogs}
      </>
    );
  }

  // Multiplayer waiting room: shown after the user created a room but
  // before the second player has joined (room exists, no gameState yet).
  // Without this branch the lobby form keeps showing — the user clicks
  // Create Game repeatedly thinking nothing happened.
  if (inMultiplayer && multiplayer.roomCode && !multiplayer.gameState) {
    return (
      <>
        <WaitingForOpponent
          roomCode={multiplayer.roomCode}
          nickname={multiplayer.nickname}
          targetScore={multiplayer.targetScore}
          turnTimerEnabled={multiplayer.turnTimerEnabled}
          onUpdateNickname={multiplayer.updateNickname}
          onLeaveRoom={backFromMultiplayer}
        />
        {leaveDialogs}
      </>
    );
  }

  // Multiplayer lobby: shown when the user is in MP mode but not yet in
  // a room (no gameState from server, no roomCode either). Once a room is
  // created (CREATE_ROOM acknowledged) the waiting-room branch above
  // takes over; once gameState arrives, the in-game render takes over.
  if (inMultiplayer && !multiplayer.gameState) {
    return (
      <>
        <MultiplayerLobby
          key={initialJoinCode ?? 'lobby'}
          connectionStatus={multiplayer.connectionStatus}
          connectionError={multiplayer.connectionError}
          initialJoinCode={initialJoinCode}
          config={{
            gameName: 'Briscola',
            gameCodePrefix: 'BRISCOLA',
            presetScores: [1, 3, 5],
            defaultScore: 1,
            scoreLabel: t.briscola.bestOfLabel,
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
          onBack={backFromMultiplayer}
        />
        {leaveDialogs}
      </>
    );
  }

  if (state.status === 'idle') {
    return (
      <>
        <StartScreen
          available={available}
          opponentName={opponentName}
          onSetOpponentName={(name) => updateSetting('briscolaCpuBot', name)}
          geminiModel={geminiModel}
          onSetGeminiModel={(m) => updateSetting('geminiModel', m)}
          openaiModel={openaiModel}
          onSetOpenAIModel={(m) => updateSetting('openaiModel', m)}
          claudeModel={claudeModel}
          onSetClaudeModel={(m) => updateSetting('claudeModel', m)}
          openrouterModel={openrouterModel}
          onSetOpenRouterModel={(m) => updateSetting('openrouterModel', m)}
          thinkingLevel={thinkingLevel}
          onCycleThinking={() => {
            const next = thinkingLevel === 'off' ? 'medium' : thinkingLevel === 'medium' ? 'high' : 'off';
            updateSetting('thinkingLevel', next);
            // Scopa's bots go by the boolean
            updateSetting('useThinking', next !== 'off');
          }}
          onOpenSettings={() => setIsSettingsOpen(true)}
          conversationMode={conversationMode}
          onToggleConversationMode={(mode) => updateSetting('briscolaConversationMode', mode)}
          watchOpponents={watchOpponents}
          onSetWatchOpponent={(p, name) => updateSetting(p === 'player1' ? 'briscolaWatch1' : 'briscolaWatch2', name)}
          // Pull the default directly from settings so changes in the
          // Settings modal flow through to the start screen live.
          defaultBestOf={settings.defaultBestOf}
          onStartGame={(n, mode) => {
            setBestOf(n);
            setGameMode(mode);
            setBegan(chosen);
            // Anonymous player analytics: one event per match the visitor
            // actually plays. Watch mode is spectating — excluded.
            if (mode === 'play') {
              trackGameStarted({ game: 'briscola', mode: 'solo', opponent: opponentName === 'apple' || modelFor(opponentName) ? 'ai' : 'cpu', view: viewShown.current });
            }
            dispatch({ type: 'START', bestOf: n });
          }}
          onStartMultiplayer={() => {
            // Switch to multiplayer mode. The hook auto-connects only when
            // createRoom/joinRoom is called from the lobby.
            setIsMultiplayerMode(true);
          }}
          onShowMode={setStartMode}
          onSwitchGame={switchGameProp}
          tableView={settings.tableView}
          onChangeTableView={table3d.choose}
          onOpenRules={() => setIsRulesOpen(true)}
        />
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onUpdateSetting={updateSetting}
          onResetSettings={resetSettings}
          game="briscola"
          onSwitchGame={switchGameProp}
          shows3D={table3d.active}
          openrouterLogin={openrouterLogin}
        />
        {leaveDialogs}
        <StatsModal
          isOpen={isStatsOpen}
          onClose={() => setIsStatsOpen(false)}
          opponents={statsModalOpponents}
          getGames={getStatsModalGames}
          onClearStats={stats.clearStats}
        />
        <RulesModal isOpen={isRulesOpen} onClose={() => setIsRulesOpen(false)} game="briscola" />
        <ConfirmDialog
          isOpen={confirmNewGame}
          title={t.game.newGameTitle}
          message={t.game.newGameMessage}
          confirmLabel={t.game.newGameConfirm}
          onConfirm={confirmRestart}
          onCancel={() => setConfirmNewGame(false)}
        />
      </>
    );
  }

  return (
    <DeckProvider deck={settings.deck}>
      <Table3DNotice table3d={table3d} />
      <BriscolaBoard
        table3d={table3d}
        settings={settings}
        state={state}
        cpuBotLabel={
          gameMode === 'watch'
            ? labelWithModel(watchOpponents.player2)
            : labelWithModel(opponentName)
        }
        opponentName={gameMode === 'watch' ? watchOpponents.player2 : opponentName}
        cpuModel={modelFor(gameMode === 'watch' ? watchOpponents.player2 : opponentName)}
        humanLabel={
          gameMode === 'watch' ? labelWithModel(watchOpponents.player1) : t.common.you
        }
        humanBotName={gameMode === 'watch' ? watchOpponents.player1 : null}
        humanModel={
          gameMode === 'watch' ? modelFor(watchOpponents.player1) : undefined
        }
        isWatchMode={gameMode === 'watch'}
        autoAdvanceSpectator={settings.autoAdvanceSpectator}
        showPileStats={settings.showPileStats}
        onCardClick={onPlayerCardClick}
        handAnnotations={winOddsHandAnnotations}
        belowHand={oddsActive && (
          <WinOddsPanel
            odds={roundOdds.shown}
            computing={roundOdds.computing}
            caption={t.winOddsPanel.expertCaption('Esperto')}
          />
        )}
        onOpenReasoning={(p) => setReasoningModal({ isOpen: true, player: p })}
        lastMoveData={lastMoveData}
        tokenStatsBySeat={tokenStatsBySeat}
        apiErrorBySeat={apiErrorBySeat}
        onDismissApiError={(p) =>
          setApiErrorBySeat((prev) => ({ ...prev, [p]: null }))
        }
        cpuIsLLM={isAIOpponent(gameMode === 'watch' ? watchOpponents.player2 : opponentName)}
        cpuHasTokens={hasTokenAccounting(gameMode === 'watch' ? watchOpponents.player2 : opponentName)}
        humanIsLLM={gameMode === 'watch' && isAIOpponent(watchOpponents.player1)}
        humanHasTokens={gameMode === 'watch' && hasTokenAccounting(watchOpponents.player1)}
        onNextRound={() => dispatch({ type: 'NEXT_ROUND' })}
        onRestart={handleRestartRequest}
        onOpenPile={setOpenPile}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenStats={() => setIsStatsOpen(true)}
        onOpenRules={() => setIsRulesOpen(true)}
      />
      {openPile && (
        <BriscolaCapturedModal
          cards={
            state.status === 'drawing'
              ? state.preDrawGame.players[openPile].captured
              : state.game.players[openPile].captured
          }
          playerName={
            openPile === 'human'
              ? gameMode === 'watch'
                ? BOT_LABELS[watchOpponents.player1]
                : t.common.you
              : gameMode === 'watch'
                ? BOT_LABELS[watchOpponents.player2]
                : BOT_LABELS[opponentName]
          }
          onClose={() => setOpenPile(null)}
        />
      )}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSetting={updateSetting}
        onResetSettings={resetSettings}
        game="briscola"
        onSwitchGame={switchGameProp}
        shows3D={table3d.active}
        openrouterLogin={openrouterLogin}
      />
        {leaveDialogs}
      <StatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        opponents={statsModalOpponents}
        getGames={getStatsModalGames}
        onClearStats={stats.clearStats}
      />
      <RulesModal isOpen={isRulesOpen} onClose={() => setIsRulesOpen(false)} game="briscola" />
      <ConfirmDialog
        isOpen={confirmNewGame}
        title={t.game.newGameTitle}
        message={t.game.newGameMessage}
        confirmLabel={t.game.newGameConfirm}
        onConfirm={confirmRestart}
        onCancel={() => setConfirmNewGame(false)}
      />
      <ReasoningModal
        isOpen={reasoningModal.isOpen}
        lastMove={
          reasoningModal.player ? lastMoveData[reasoningModal.player] : null
        }
        position={
          reasoningModal.player === 'cpu'
            ? 'top'
            : reasoningModal.player === 'human'
              ? 'bottom'
              : 'center'
        }
        onClose={() => setReasoningModal({ isOpen: false, player: null })}
      />
    </DeckProvider>
  );
}

export default BriscolaApp;

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

function BriscolaBoard({
  table3d,
  settings,
  turnTimer,
  state,
  cpuBotLabel,
  opponentName,
  cpuModel,
  humanLabel,
  humanBotName,
  humanModel,
  isWatchMode,
  autoAdvanceSpectator,
  showPileStats,
  onCardClick,
  onOpenReasoning,
  lastMoveData,
  tokenStatsBySeat,
  apiErrorBySeat,
  onDismissApiError,
  cpuIsLLM,
  humanIsLLM,
  cpuHasTokens,
  humanHasTokens,
  onNextRound,
  onRestart,
  onOpenPile,
  onOpenSettings,
  onOpenStats,
  onOpenRules,
  pilePoints,
  pilesClickable = true,
  mpNextRound,
  mpRematch,
  mpControls,
  handAnnotations,
  belowHand,
}: {
  /** Which view of the table is on, and its timings. */
  table3d: Table3DControl;
  settings: GameSettings;
  /** Multiplayer: the turn timer, where the 3D view shows it. */
  turnTimer?: React.ReactNode;
  state: BriscolaTableState;
  /** Plain-text fallback (used by ReasoningModal title etc.). */
  cpuBotLabel: string;
  /** Multiplayer: authoritative running point totals per seat. The bridged
   *  captured piles are face-down placeholders (the server only sends
   *  counts mid-round), so the pile badge can't sum cards — when set, these
   *  values are shown instead. Omitted in single-player (piles sum normally). */
  pilePoints?: { human: number; cpu: number };
  /** null = the cpu seat is a remote human player (multiplayer) and the
   *  AIPlayerLabel/brand-icon path must be skipped — use cpuBotLabel instead. */
  opponentName: BriscolaOpponentName | null;
  /** Provider model id for the CPU seat (undefined for non-LLM opponents). */
  cpuModel?: string;
  /** Plain-text fallback for the user-side label. */
  humanLabel: string;
  /** When in watch mode, the opponent name driving the bottom seat (else null). */
  humanBotName: BriscolaOpponentName | null;
  humanModel?: string;
  isWatchMode: boolean;
  autoAdvanceSpectator: boolean;
  showPileStats: boolean;
  onCardClick: (card: BriscolaCard) => void;
  /** Open the reasoning modal for a given seat (called from ThinkingBubble). */
  onOpenReasoning: (player: PlayerId) => void;
  /** Last-move snapshot per seat — populated only for LLM moves. */
  lastMoveData: { human: LastMoveData | null; cpu: LastMoveData | null };
  /** Latest token stats per seat (null for sync CPU bots). */
  tokenStatsBySeat: {
    human: { stats: GeminiTokenStats | null; delta: GeminiTokenDelta | null };
    cpu: { stats: GeminiTokenStats | null; delta: GeminiTokenDelta | null };
  };
  /** API error per seat (null if no error). */
  apiErrorBySeat: { human: string | null; cpu: string | null };
  onDismissApiError: (player: PlayerId) => void;
  /** Whether the seat is an AI opponent with reasoning to show (cloud LLMs
   *  and the on-device model): controls the thinking bubble. */
  cpuIsLLM: boolean;
  humanIsLLM: boolean;
  /** Whether the seat's provider counts tokens and cost (cloud LLMs only):
   *  controls the token badge. */
  cpuHasTokens: boolean;
  humanHasTokens: boolean;
  onNextRound: () => void;
  onRestart: () => void;
  onOpenPile: (player: PlayerId) => void;
  onOpenSettings: () => void;
  onOpenStats: () => void;
  onOpenRules: () => void;
  /** When false, captured piles aren't clickable (multiplayer host
   *  disabled pile review). Defaults true — single-player is unaffected. */
  pilesClickable?: boolean;
  /** Multiplayer next-round handshake state, forwarded to RoundEndOverlay
   *  so the "ready / waiting" status shows inside the overlay (a separate
   *  banner would render behind it). Omitted in single-player / watch. */
  mpNextRound?: {
    iRequested: boolean;
    opponentRequested: boolean;
    opponentLabel: string;
    /** Leaves the match: the opponent may never ask for the next round. */
    onLeave: () => void;
  };
  /** Forwarded to RoundEndOverlay's match-over rematch handshake. */
  mpRematch?: {
    iRequested: boolean;
    opponentRequested: boolean;
    opponentLabel: string;
  };
  /** Multiplayer only: switches GameControls into MP mode (Restart
   *  proposes a two-sided restart to the opponent; Quit leaves the
   *  room). Omitted in single-player/watch (uses onRestart as New Game). */
  mpControls?: {
    onRequestRestart: () => void;
    onQuitGame: () => void;
  };
  /** Per-card win-odds captions rendered under each human hand card
   *  (single-player win-odds analysis). Omitted otherwise. */
  handAnnotations?: Record<string, React.ReactNode>;
  /** The win-odds panel, for the layout's slot under the human hand. */
  belowHand?: React.ReactNode;
}) {
  const t = useT();
  // While drawing, render the pre-draw view (hands/deck haven't grown yet).
  // For every other state, state.game is the right view.
  const g: GameState = state.status === 'drawing' ? state.preDrawGame : state.game;
  const isHumanTurn = state.status === 'playing' && g.round.currentPlayer === 'human';
  const animTrick = state.status === 'animatingTrick' ? state.trick : null;
  const cpuAnim = state.status === 'cpuAnimating' ? state : null;
  const isDealing = state.status === 'dealing';

  // JSX label for a seat — AIPlayerLabel for bots so brand-icon SVGs show
  // up, plain text for the local user. Used where the parent accepts a
  // ReactNode (pile labels, turn banner). String contexts (modal titles
  // etc.) still use cpuBotLabel / humanLabel.
  const seatLabelNode = (seat: PlayerId, compact = false): React.ReactNode => {
    const aiType = (seat === 'human' ? humanBotName : opponentName) as
      | ExtendedAIType
      | null;
    const model = seat === 'human' ? humanModel : cpuModel;
    if (seat === 'human' && !humanBotName) return humanLabel;
    if (!aiType) return seat === 'human' ? humanLabel : cpuBotLabel;
    return <AIPlayerLabel aiType={aiType} model={model} showModeIndicator={false} compact={compact} />;
  };
  const drawTargets = state.status === 'drawing' ? state.drawTargets : null;

  // Drag-to-play (mirrors Scopa's pattern). The card is draggable; if released
  // with the cursor inside the trickArea's bounding rect, we treat it as a
  // play (same code path as click). Otherwise framer-motion's
  // dragSnapToOrigin returns it to the hand — nothing happens.
  //
  // We track the cursor with our own pointermove listener while a drag is in
  // progress so the drop-zone highlight (isDragOver) reflects actual cursor
  // position, and the hit-test on release uses a definitive viewport coord.
  //
  // wasDraggingRef gates the click handler so any synthetic onClick that
  // framer-motion may fire AFTER a drag is dropped on the floor — otherwise
  // every drag would also fire the click-to-play path regardless of where
  // the card was released.
  const tableRef = useRef<HTMLDivElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const lastPointerPos = useRef({ x: 0, y: 0 });
  const wasDraggingRef = useRef(false);

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      lastPointerPos.current = { x: e.clientX, y: e.clientY };
      const target = tableRef.current;
      if (!target) {
        setIsDragOver(false);
        return;
      }
      const rect = target.getBoundingClientRect();
      const over =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      setIsDragOver(over);
    };
    // Capture pointerup before framer-motion sees it so lastPointerPos
    // has a definitive release coord by the time dragEnd runs.
    const onUp = (e: PointerEvent) => {
      lastPointerPos.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, true);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp, true);
    };
  }, [isDragging]);

  const handleCardClick = useCallback(
    (card: BriscolaCard) => {
      // Suppress the click that follows a drag — drag releases are handled
      // exclusively through handleCardDragEnd's hit-test.
      if (wasDraggingRef.current) return;
      onCardClick(card);
    },
    [onCardClick]
  );

  const handleCardDragStart = useCallback(() => {
    wasDraggingRef.current = true;
    setIsDragging(true);
  }, []);

  const handleCardDragEnd = useCallback(
    (card: BriscolaCard) => {
      setIsDragging(false);
      setIsDragOver(false);
      let dropped = false;
      if (isHumanTurn) {
        const target = tableRef.current;
        if (target) {
          const rect = target.getBoundingClientRect();
          const { x, y } = lastPointerPos.current;
          dropped =
            x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
        }
      }
      if (dropped) onCardClick(card);
      // Clear wasDraggingRef after any tail-end synthetic click has had a
      // chance to fire (queued microtask runs before the next paint).
      Promise.resolve().then(() => {
        wasDraggingRef.current = false;
      });
    },
    [isHumanTurn, onCardClick]
  );

  // During the deal animation, hands are visually empty — the flying cards
  // in the DealingAnimation overlay represent them landing in the hands.
  // After deal completes, the real hand cards appear (PlayerHand's
  // AnimatePresence handles the entry).
  // While a bot's play is animating, filter the played card out of *that
  // player's* visible hand — in watch mode the animation may be coming from
  // the bottom (human) seat, not always 'cpu'.
  const animPlayer = cpuAnim?.cpuMove.player;
  const cpuHand = isDealing
    ? []
    : cpuAnim && animPlayer === 'cpu'
      ? g.players.cpu.hand.filter((c) => c.id !== cpuAnim.cpuMove.cardPlayed.id)
      : g.players.cpu.hand;
  const humanHand = isDealing
    ? []
    : cpuAnim && animPlayer === 'human'
      ? g.players.human.hand.filter((c) => c.id !== cpuAnim.cpuMove.cardPlayed.id)
      : g.players.human.hand;

  const leadCard = g.round.trick.leadCard;
  const followCard = animTrick ? animTrick.followCard : null;
  const winner = animTrick ? animTrick.winner : null;

  // At the 3D table the opponent gets a moment to react before the summary
  const isRoundEnd = state.status === 'roundEnd';
  const { turnMs } = table3d;
  const [reactionOver, setReactionOver] = useState(false);
  useEffect(() => {
    if (!isRoundEnd) {
      setReactionOver(false);
      return;
    }
    const timer = setTimeout(() => setReactionOver(true), turnMs('roundEnd') ?? 0);
    return () => clearTimeout(timer);
  }, [isRoundEnd, turnMs]);
  const showSummary = isRoundEnd && (!table3d.active || reactionOver);

  // Token badge and thought bubble of a language model, for either view of
  // the table. `opens`: which way the badge's popup goes.
  const modelBadge = (seat: PlayerId, opens: 'top' | 'bottom') => {
    const isCpu = seat === 'cpu';
    if (!(isCpu ? cpuIsLLM : isWatchMode && humanIsLLM)) return null;
    const countsTokens = isCpu ? cpuHasTokens : humanHasTokens;
    return (
      <div style={{ position: 'relative' }}>
        {countsTokens && (
          <TokenStatsDisplay
            stats={tokenStatsBySeat[seat].stats}
            delta={tokenStatsBySeat[seat].delta}
            show
            mode="game"
            position={opens}
            error={apiErrorBySeat[seat]}
            onDismissError={() => onDismissApiError(seat)}
          />
        )}
        <ThinkingBubble
          show
          hasReasoning={!!lastMoveData[seat]?.reasoning}
          fallback={lastMoveData[seat]?.fallback}
          align={countsTokens ? 'center' : isCpu ? 'end' : 'start'}
          onClick={() => onOpenReasoning(seat)}
        />
      </div>
    );
  };

  // Whose turn it is, in words
  const currentSeat: PlayerId | null =
    state.status === 'playing'
      ? state.game.round.currentPlayer
      : state.status === 'cpuAnimating'
        ? state.game.round.currentPlayer
        : state.status === 'animatingTrick' && winner
          ? winner
          : null;
  const seatIsUser = currentSeat === 'human' && !humanBotName;
  const seatAndText = (seat: PlayerId, text: string) => {
    // (turnLabelStyle gives padding, colors etc.) The inner flex row is
    // what gets the AIPlayerLabel and trailing text onto a shared baseline
    // (otherwise inline-flex + inline text drift vertically apart).
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35em' }}>
        {seatLabelNode(seat)}
        <span>{text}</span>
      </span>
    );
  };
  const turnText = (
    <>
      {state.status === 'playing' &&
        (isHumanTurn && seatIsUser
          ? <span>{t.game.yourTurn}</span>
          : seatAndText(currentSeat ?? 'cpu', t.briscola.thinkingSuffix))}
      {state.status === 'cpuAnimating' && seatAndText(currentSeat ?? 'cpu', t.briscola.playsSuffix)}
      {state.status === 'animatingTrick' && winner && seatAndText(winner, t.briscola.takesIt(seatIsUser && humanLabel === t.common.you))}
      {state.status === 'roundEnd' && <span>{t.briscola.roundOver}</span>}
    </>
  );

  return (
    <>
      {table3d.active && (
        <BriscolaTable3D
          table3d={table3d}
          settings={settings}
          state={state}
          covered={showSummary}
          watching={isWatchMode}
          opponent={opponentName}
          labels={{ human: seatLabelNode('human', true), cpu: seatLabelNode('cpu', true) }}
          names={{ human: humanLabel, cpu: cpuBotLabel }}
          points={showPileStats ? pilePoints ?? 'count' : null}
          pilesOpen={pilesClickable}
          badges={{ human: modelBadge('human', 'bottom'), cpu: modelBadge('cpu', 'bottom') }}
          timer={turnTimer}
          odds={belowHand}
          cardNotes={handAnnotations}
          onPlayCard={onCardClick}
          onOpenPile={onOpenPile}
          menu={{
            onNewGame: mpControls?.onRequestRestart ?? onRestart,
            onQuitGame: mpControls?.onQuitGame,
            onOpenRules,
            onOpenStats,
            onOpenSettings,
          }}
        />
      )}
      {!table3d.active && <GameLayout
        scoreBoard={
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
            <ScoreBoard
              humanScore={g.scores.human}
              cpuScore={g.scores.cpu}
              roundNumber={g.roundNumber}
              targetScore={g.targetScore}
              currentPlayer={g.round.currentPlayer}
              cpuName={cpuBotLabel}
              player2AIType={opponentName ?? undefined}
              player2Model={cpuModel}
              humanName={humanLabel}
              player1AIType={humanBotName ?? undefined}
              player1Model={humanModel}
            />
            <GameControls
              onNewGame={onRestart}
              onOpenSettings={onOpenSettings}
              onOpenStats={onOpenStats}
              onOpenRules={onOpenRules}
              isMultiplayer={!!mpControls}
              onRequestRestart={mpControls?.onRequestRestart}
              onQuitGame={mpControls?.onQuitGame}
              onChangeView={table3d.choose}
            />
          </div>
        }
        cpuPile={
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: cpuHasTokens ? 12 : 0 }}>
            <BriscolaPile
              captured={g.players.cpu.captured}
              label={seatLabelNode('cpu')}
              onClick={pilesClickable ? () => onOpenPile('cpu') : undefined}
              showStats={showPileStats}
              pointsOverride={pilePoints?.cpu}
            />
            {modelBadge('cpu', 'bottom')}
          </div>
        }
        cpuHand={<PlayerHand cards={cpuHand} isHuman={false} />}
        tableCards={
          <BriscolaTable
            deckCount={g.round.deck.length}
            trump={g.round.trump}
            leadCard={leadCard}
            followCard={followCard}
            winner={winner}
            leadIsWinner={animTrick !== null && animTrick.winner === animTrick.leader}
            followIsWinner={animTrick !== null && animTrick.winner === animTrick.follower}
            tableRef={tableRef}
            isDragOver={isDragOver}
          />
        }
        humanHand={
          <PlayerHand
            cards={humanHand}
            isHuman={true}
            onCardClick={handleCardClick}
            onCardDragStart={handleCardDragStart}
            onCardDragEnd={handleCardDragEnd}
            disabled={!isHumanTurn}
            cardAnnotations={handAnnotations}
          />
        }
        belowHand={belowHand}
        humanPile={
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: humanHasTokens ? 12 : 0 }}>
            <BriscolaPile
              captured={g.players.human.captured}
              label={seatLabelNode('human')}
              onClick={pilesClickable ? () => onOpenPile('human') : undefined}
              showStats={showPileStats}
              pointsOverride={pilePoints?.human}
            />
            {modelBadge('human', 'top')}
          </div>
        }
        controls={<div style={turnLabelStyle}>{turnText}</div>}
      />}

      {/* Bot reveal/move overlay (same component Scopa uses). In watch
          mode the 'human' seat is also bot-controlled, so we anchor the
          animation to whichever side actually played — not always 'cpu'. */}
      {!table3d.active && <CpuCardAnimation
        card={cpuAnim?.cpuMove.cardPlayed ?? null}
        phase={cpuAnim?.phase ?? null}
        capturedCardIds={[]}
        player={cpuAnim?.cpuMove.player}
      />}

      {/* Deal animation: 3 cards to each player, alternating, from the
          deck (on the right) to the players' hands. Only shown while
          state.status === 'dealing'. */}
      {!table3d.active && <DealingAnimation
        isDealing={isDealing}
        startPlayer={g.round.currentPlayer}
        deckPosition="right"
        dealMode="hands"
      />}

      {/* Draw animation: one card per player who drew after the trick,
          flying from the deck to their hand. Briscola-specific (smaller
          and faster than Scopa's full deal). */}
      {!table3d.active && drawTargets && <DrawAnimation targets={drawTargets} />}

      {state.status === 'roundEnd' && showSummary && (
        <RoundEndOverlay
          humanPts={state.finalPoints.human}
          cpuPts={state.finalPoints.cpu}
          humanCaptured={state.game.players.human.captured}
          cpuCaptured={state.game.players.cpu.captured}
          roundWinner={state.roundWinner}
          matchOver={state.matchOver}
          matchScore={state.game.scores}
          matchTarget={state.game.targetScore}
          roundHistory={state.game.roundHistory}
          cpuLabel={cpuBotLabel}
          humanLabel={humanLabel}
          cpuLabelNode={seatLabelNode('cpu')}
          humanLabelNode={seatLabelNode('human')}
          autoAdvance={isWatchMode && autoAdvanceSpectator}
          onNextRound={onNextRound}
          onRestart={onRestart}
          mpNextRound={mpNextRound}
          mpRematch={mpRematch}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Briscola table center: trick area + deck (with trump rotated beneath)
// ---------------------------------------------------------------------------

function BriscolaTable({
  deckCount,
  trump,
  leadCard,
  followCard,
  winner,
  leadIsWinner,
  followIsWinner,
  tableRef,
  isDragOver,
}: {
  deckCount: number;
  trump: BriscolaCard;
  leadCard: BriscolaCard | null;
  followCard: BriscolaCard | null;
  winner: PlayerId | null;
  leadIsWinner: boolean;
  followIsWinner: boolean;
  tableRef: React.RefObject<HTMLDivElement>;
  isDragOver: boolean;
}) {
  // Highlight the drop zone while the user is dragging
  const trickAreaStyle = isDragOver
    ? {
        ...trickArea,
        background: 'rgba(212, 175, 55, 0.15)',
        border: '2px dashed rgba(212, 175, 55, 0.7)',
      }
    : trickArea;
  return (
    <div style={tableGrid}>
      {/* Left spacer keeps the play area visually centered */}
      <div />
      <div ref={tableRef} style={trickAreaStyle}>
        <AnimatePresence>
          {leadCard && (
            <TrickCard
              key={leadCard.id}
              card={leadCard}
              exitToward={winner}
              isWinner={leadIsWinner}
            />
          )}
          {followCard && (
            <TrickCard
              key={followCard.id}
              card={followCard}
              exitToward={winner}
              isWinner={followIsWinner}
            />
          )}
        </AnimatePresence>
      </div>
      {/* Deck sits in the right column, anchored to the left of that column
          so it's adjacent to the centered play area */}
      <div style={deckSlot}>
        <BriscolaDeck deckCount={deckCount} trump={trump} />
      </div>
    </div>
  );
}

// Short post-trick draw animation: one card-back per drawing player flies
// from the deck position (right side of viewport) to that player's hand
// position (top for cpu, bottom for human). Mirrors the visual language
// of DealingAnimation but with smaller offsets — game-start dealing
// (±280px) overshoots noticeably when used mid-game.
function DrawAnimation({ targets }: { targets: PlayerId[] }) {
  if (targets.length === 0) return null;
  const startX = 200;
  const endY = 200;
  return (
    <AnimatePresence>
      <div className={dealStyles.overlay}>
        {targets.map((target, i) => (
          <motion.div
            key={`draw-${target}-${i}`}
            className={dealStyles.flyingCard}
            initial={{
              x: startX,
              y: 0,
              scale: 0.85,
              opacity: 1,
              rotate: 5,
            }}
            animate={{
              x: 0,
              y: target === 'human' ? endY : -endY,
              scale: 1,
              opacity: [1, 1, 1, 0],   // crossfade out near the end
              rotate: 0,
            }}
            transition={{
              duration: DRAW_DURATION_MS / 1000,
              delay: i * 0.06,           // tiny stagger if both draw
              ease: [0.25, 0.1, 0.25, 1],
              opacity: {
                times: [0, 0.4, 0.6, 1],
                duration: DRAW_DURATION_MS / 1000,
              },
            }}
          >
            <CardBack />
          </motion.div>
        ))}
      </div>
    </AnimatePresence>
  );
}

function TrickCard({
  card,
  exitToward,
  isWinner = false,
}: {
  card: BriscolaCard;
  exitToward: PlayerId | null;
  isWinner?: boolean;
}) {
  // Fly toward the winning corner pile.
  // CPU pile: top-right.   Human pile: bottom-left.
  const exitY = exitToward === 'human' ? 300 : exitToward === 'cpu' ? -300 : 0;
  const exitX = exitToward === 'human' ? -260 : exitToward === 'cpu' ? 260 : 0;

  return (
    <motion.div
      layoutId={`hand-${card.id}`}
      animate={
        isWinner
          ? {
              scale: 1.08,
              filter: 'drop-shadow(0 0 14px rgba(255, 215, 0, 0.95))',
            }
          : {
              scale: 1,
              filter: 'drop-shadow(0 0 0 rgba(255, 215, 0, 0))',
            }
      }
      exit={{
        x: exitX,
        y: exitY,
        opacity: 0,
        scale: 0.7,
        rotate: exitToward === 'cpu' ? 30 : exitToward === 'human' ? -30 : 0,
        filter: 'drop-shadow(0 0 0 rgba(255, 215, 0, 0))',
        transition: { duration: CAPTURE_DURATION_MS / 1000, ease: [0.25, 0.1, 0.25, 1] },
      }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
    >
      {/* Trick cards aren't interactive — disabled drops cursor:pointer
          + hover glow + tap animation. */}
      <Card card={card} disabled />
    </motion.div>
  );
}

// Deck stack with the trump card rotated 90° sticking out to its right.
// The trump's left end is tucked under the deck stack's right edge by
// ~15% of its rotated width, so most of the trump is clearly visible
// extending to the right and the deck stack appears to be sitting on top
// of one corner of the trump.
function BriscolaDeck({ deckCount, trump }: { deckCount: number; trump: BriscolaCard }) {
  const t = useT();
  if (deckCount === 0) {
    // Deck exhausted — the trump card itself has been drawn. Keep it
    // visible (dimmed) in the same slot so the player still has a visual
    // reminder of the trump suit through the end of the round.
    return (
      <div style={deckContainer}>
        <div style={deckTrumpArrangement}>
          <div style={{ ...trumpStickOut, opacity: 0.45 }} title={t.briscola.trumpDeckEmpty}>
            <Card card={trump} />
          </div>
        </div>
      </div>
    );
  }

  const stackLayers = Math.min(5, Math.max(1, Math.ceil((deckCount - 1) / 8)));
  const showStack = deckCount > 1;

  return (
    <div style={deckContainer}>
      <div style={deckTrumpArrangement}>
        {/* Trump card rotated -90°, sticking out to the LEFT of the deck.
            Rendered first (below in z-order) so the deck overlaps its right edge. */}
        <div style={trumpStickOut}>
          <Card card={trump} />
        </div>

        {/* Deck stack on top of the trump's right edge */}
        {showStack && (
          <div style={deckStack}>
            {Array.from({ length: stackLayers }).map((_, i) => (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  transform: `translate(${i * -1}px, ${i * -1}px)`,
                  zIndex: stackLayers - i,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                  borderRadius: '6px',
                }}
              >
                <CardBack />
              </div>
            ))}
          </div>
        )}
      </div>
      {/* Count, centered under the deck stack (deck is anchored to the
          right of the arrangement, so the count wrapper sits there too). */}
      <div style={countWrapper}>
        <span style={deckCountPill}>{deckCount}</span>
      </div>
    </div>
  );
}

// Captured pile — uses Scopa's CapturedPile CSS module verbatim so it looks
// identical, but its stats row shows a card count and a points total (Briscola
// has no denari/scopa/sette bello to display).
function BriscolaPile({
  captured,
  label,
  onClick,
  showStats,
  pointsOverride,
}: {
  captured: BriscolaCard[];
  /** Accepts JSX so callers can pass AIPlayerLabel (proper brand-icon SVG)
   *  instead of a flat string with the unicode-text fallback icon. */
  label: React.ReactNode;
  onClick?: () => void;
  showStats: boolean;
  /** Multiplayer: the captured array is face-down placeholders (server
   *  only sends counts mid-round), so the point total can't be summed
   *  from cards. When set, this authoritative value is shown instead. */
  pointsOverride?: number;
}) {
  const t = useT();
  const count = captured.length;
  const points = pointsOverride ?? sumPoints(captured);
  const stackLayers = Math.min(6, Math.max(1, Math.ceil(count / 4)));
  const clickable = !!onClick && count > 0;

  return (
    <div
      className={`${pileStyles.pile} ${clickable ? pileStyles.clickable : ''}`}
      onClick={clickable ? onClick : undefined}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') onClick!();
            }
          : undefined
      }
    >
      <span className={pileStyles.playerLabel}>{label}</span>
      <div className={pileStyles.pileStack}>
        {count === 0 ? (
          <div className={pileStyles.emptyPile}>
            <span>{t.table.empty}</span>
          </div>
        ) : (
          Array.from({ length: stackLayers }).map((_, i) => (
            <div
              key={i}
              className={pileStyles.stackedCard}
              style={{
                transform: `translate(${i * 1}px, ${i * 1}px)`,
                zIndex: stackLayers - i,
              }}
            >
              <CardBack />
            </div>
          ))
        )}
      </div>
      {showStats && (
        <div className={pileStyles.pileInfo}>
          <span className={pileStyles.cardCount}>{t.table.cardsCount(count)}</span>
          <div className={pileStyles.statsRow}>
            <div className={pileStyles.stat} title={t.briscola.pointsCaptured}>
              <StarIcon />
              <span>{points}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Modal that shows a player's captured pile in full, with the Briscola
// point-value totals. Reuses Scopa's CapturedCardsModal CSS module for
// styling so it visually matches the rest of the app.
function BriscolaCapturedModal({
  cards,
  playerName,
  onClose,
}: {
  cards: BriscolaCard[];
  playerName: string;
  onClose: () => void;
}) {
  const t = useT();
  useBackButton(true, onClose);
  const points = sumPoints(cards);
  // Tally point cards by value for a compact stats row
  const tally = {
    aces: cards.filter(c => c.value === 1).length,
    threes: cards.filter(c => c.value === 3).length,
    kings: cards.filter(c => c.value === 10).length,
    knights: cards.filter(c => c.value === 9).length,
    knaves: cards.filter(c => c.value === 8).length,
  };

  return (
    <AnimatePresence>
      <motion.div
        className={modalStyles.overlay}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className={modalStyles.modal}
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className={modalStyles.title}>{t.briscola.capturedTitle(playerName)}</h2>

          <div className={modalStyles.stats}>
            <span className={modalStyles.stat}>
              <strong>{cards.length}</strong> {t.captured.cardsWord}
            </span>
            <span className={modalStyles.stat}>
              <strong>{points}</strong> {t.briscola.ptsWord} {t.briscola.ptsLegend(POINT_VALUES[1], POINT_VALUES[3], POINT_VALUES[10], POINT_VALUES[9], POINT_VALUES[8])}
            </span>
            <span className={modalStyles.stat}>
              {t.briscola.tallyAce}:<strong>{tally.aces}</strong> {t.briscola.tallyThree}:<strong>{tally.threes}</strong> {t.briscola.tallyKing}:<strong>{tally.kings}</strong> {t.briscola.tallyKnight}:<strong>{tally.knights}</strong> {t.briscola.tallyKnave}:<strong>{tally.knaves}</strong>
            </span>
          </div>

          <div className={modalStyles.cardsContainer}>
            {cards.length === 0 ? (
              <p className={modalStyles.empty}>{t.captured.empty}</p>
            ) : (
              <div className={modalStyles.cardsGrid}>
                {cards.map((card) => (
                  <div key={card.id} className={modalStyles.cardWrapper}>
                    <CardImage card={card} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <button className={modalStyles.closeButton} onClick={onClose}>
            {t.common.close}
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Per-player captured-cards strip for the round-end summary. Point cards
 * (Ace/3/K/Knight/Knave) get a gold ring and a point-value badge; scartine
 * (0-pt cards) are muted so the eye lands on what actually moved the score.
 */
function CapturedSummaryRow({
  label,
  captured,
  points,
  totalCards,
}: {
  label: string;
  captured: BriscolaCard[];
  points: number;
  totalCards: number;
}) {
  const t = useT();
  // Show every captured card; scoring cards (Ace/3/K/Knight/Knave) get a
  // gold ring + value badge, scartine render plain. A subtle brightness
  // filter knocks the card paper down a notch so it doesn't fight the dark
  // overlay background.
  const sorted = [...captured].sort((a, b) => {
    const pv = POINT_VALUES[b.value] - POINT_VALUES[a.value];
    if (pv !== 0) return pv;
    if (a.suit !== b.suit) return a.suit.localeCompare(b.suit);
    return b.value - a.value;
  });

  return (
    <div style={{ margin: '0.5rem 0', textAlign: 'left' }}>
      {/* Stack label + stats vertically so a long label (e.g. "Gemini 3
          Flash Preview") doesn't make this column's header taller than the
          other and offset the cards strip below. */}
      <div style={{ marginBottom: '0.35rem', fontSize: '0.95rem' }}>
        <strong style={{ display: 'block' }}>{label}</strong>
        <span style={{ opacity: 0.85, whiteSpace: 'nowrap' }}>
          {points} {t.briscola.ptsWord} · {t.table.cardsCount(totalCards)}
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          gap: '6px',
          // Sized to fit exactly 3 rows of cards (3 × 76px + 2 × 6px gap + 12px
          // vertical padding ≈ 252) without triggering the scrollbar.
          maxHeight: 260,
          overflowY: 'auto',
          overflowX: 'hidden',
          // Leave room for the gold value badge that sticks out at top/right
          // (it's positioned at top: -6, right: -6 on each card).
          padding: '8px 4px 4px 4px',
          margin: '-8px -4px -4px -4px',
          scrollbarWidth: 'thin',
        }}
      >
        {sorted.length === 0 ? (
          <span style={{ opacity: 0.6, fontSize: '0.85rem' }}>
            {t.captured.none}
          </span>
        ) : (
          sorted.map((c) => {
            const v = POINT_VALUES[c.value];
            const scoring = v > 0;
            return (
              <div
                key={c.id}
                style={{
                  position: 'relative',
                  flex: '0 0 auto',
                  width: 52,
                  height: 76,
                  // Match Scopa's RoundEndScreen treatment: scartine fade
                  // back so the eye lands on the point-contributing cards.
                  opacity: scoring ? 1 : 0.3,
                  filter: scoring ? undefined : 'grayscale(50%)',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: 4,
                    // The card WebPs have transparent backgrounds — the rest
                    // of the app gets its white card paper from Card.module.css.
                    // We're using CardImage directly, so we provide it here.
                    background: '#fff',
                    overflow: 'hidden',
                    boxShadow: scoring
                      ? '0 0 0 2px var(--color-accent), 0 2px 6px rgba(0,0,0,0.4)'
                      : '0 2px 4px rgba(0,0,0,0.4)',
                  }}
                >
                  <CardImage
                    card={c}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                    }}
                  />
                </div>
                {scoring && (
                  <div
                    style={{
                      position: 'absolute',
                      top: -6,
                      right: -6,
                      background: 'var(--color-accent)',
                      color: '#000',
                      fontSize: 'calc(10px * var(--font-scale, 1))',
                      fontWeight: 700,
                      minWidth: 16,
                      height: 16,
                      padding: '0 4px',
                      borderRadius: 8,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.4)',
                    }}
                  >
                    {v}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/**
 * Match-end table: one row per round with player/cpu points, the round
 * winner highlighted, and a running "rounds won" tally on the right. Only
 * shown for matches with more than one round played (best-of-1 falls back
 * to the per-card summary, which is more informative).
 */
function RoundHistoryTable({
  roundHistory,
  cpuLabel,
  humanLabel,
}: {
  roundHistory: Array<{ playerPoints: number; cpuPoints: number }>;
  cpuLabel: string;
  humanLabel: string;
}) {
  const t = useT();
  const cellTd: React.CSSProperties = {
    padding: '6px 10px',
    fontVariantNumeric: 'tabular-nums',
  };
  const winCell: React.CSSProperties = {
    color: 'var(--color-accent)',
    fontWeight: 700,
  };

  let runningHuman = 0;
  let runningCpu = 0;

  return (
    <div style={{ margin: '1rem 0', textAlign: 'left' }}>
      <h3
        style={{
          fontSize: '0.85rem',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          color: 'var(--color-accent)',
          margin: '0 0 0.5rem',
          textAlign: 'center',
        }}
      >
        {t.gameEnd.roundHistory}
      </h3>
      <div
        style={{
          maxHeight: 320,
          overflowY: 'auto',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 6,
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.9rem',
          }}
        >
          <thead>
            <tr style={{ background: 'rgba(0,0,0,0.25)' }}>
              <th style={{ ...cellTd, textAlign: 'left' }}>{t.scoreBoard.round}</th>
              <th style={{ ...cellTd, textAlign: 'right' }}>{humanLabel}</th>
              <th style={{ ...cellTd, textAlign: 'right' }}>{cpuLabel}</th>
              <th style={{ ...cellTd, textAlign: 'right' }}>{t.briscola.roundsWon}</th>
            </tr>
          </thead>
          <tbody>
            {roundHistory.map((r, i) => {
              const humanWon = r.playerPoints > r.cpuPoints;
              const cpuWon = r.cpuPoints > r.playerPoints;
              if (humanWon) runningHuman += 1;
              else if (cpuWon) runningCpu += 1;
              return (
                <tr
                  key={i}
                  style={{
                    borderTop:
                      i === 0 ? 'none' : '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <td style={cellTd}>#{i + 1}</td>
                  <td
                    style={{
                      ...cellTd,
                      textAlign: 'right',
                      ...(humanWon ? winCell : {}),
                    }}
                  >
                    {r.playerPoints}
                  </td>
                  <td
                    style={{
                      ...cellTd,
                      textAlign: 'right',
                      ...(cpuWon ? winCell : {}),
                    }}
                  >
                    {r.cpuPoints}
                  </td>
                  <td
                    style={{
                      ...cellTd,
                      textAlign: 'right',
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {runningHuman} – {runningCpu}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RoundEndOverlay({
  humanPts,
  cpuPts,
  humanCaptured,
  cpuCaptured,
  roundWinner,
  matchOver,
  matchScore,
  matchTarget,
  roundHistory,
  cpuLabel,
  humanLabel,
  cpuLabelNode,
  humanLabelNode,
  autoAdvance,
  onNextRound,
  onRestart,
  mpNextRound,
  mpRematch,
}: {
  humanPts: number;
  cpuPts: number;
  humanCaptured: BriscolaCard[];
  cpuCaptured: BriscolaCard[];
  roundWinner: PlayerId | 'tie';
  matchOver: boolean;
  matchScore: Record<PlayerId, number>;
  matchTarget: number;
  roundHistory: Array<{ playerPoints: number; cpuPoints: number }>;
  cpuLabel: string;
  humanLabel: string;
  /** Same labels rendered as JSX (proper AIPlayerLabel for LLM opponents)
   *  so brand-icon SVGs show inline in headings / summary text. */
  cpuLabelNode: React.ReactNode;
  humanLabelNode: React.ReactNode;
  /** Auto-advance to the next round after a short delay (watch mode). */
  autoAdvance: boolean;
  onNextRound: () => void;
  onRestart: () => void;
  /** Multiplayer only: surfaces the two-sided "ready for next round"
   *  handshake inside the overlay (a fixed banner would sit behind it).
   *  Omitted in single-player / watch. */
  mpNextRound?: {
    iRequested: boolean;
    opponentRequested: boolean;
    opponentLabel: string;
    /** Leaves the match: the opponent may never ask for the next round. */
    onLeave: () => void;
  };
  /** Multiplayer only: rematch handshake at match-over, shown next to
   *  "Play Again" (same reason — a banner would sit behind the overlay). */
  mpRematch?: {
    iRequested: boolean;
    opponentRequested: boolean;
    opponentLabel: string;
  };
}) {
  const t = useT();
  // Two-step match-end flow: at match-over with >1 rounds, show the last
  // round's card summary first, then a "View Match Summary" button reveals
  // the round-by-round table. Best-of-1 collapses to a single card view.
  const [matchSummaryView, setMatchSummaryView] = useState(false);
  const hasMatchSummary = matchOver && roundHistory.length > 1;

  // Watch-mode auto-advance: between rounds, show a 3-2-1 countdown and
  // then fire onNextRound automatically. Disabled at match-over (the user
  // should see the final result and click Play Again themselves).
  const AUTO_ADVANCE_MS = 3000;
  const [countdown, setCountdown] = useState<number | null>(null);
  useEffect(() => {
    if (!autoAdvance || matchOver) {
      setCountdown(null);
      return;
    }
    setCountdown(Math.ceil(AUTO_ADVANCE_MS / 1000));
    const tick = setInterval(() => {
      setCountdown((prev) => (prev === null || prev <= 1 ? null : prev - 1));
    }, 1000);
    const advance = setTimeout(onNextRound, AUTO_ADVANCE_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(advance);
    };
  }, [autoAdvance, matchOver, onNextRound]);

  // Online there must be a way out: the other player may never ask for more
  const leave = mpNextRound && (
    <button style={leaveButton} onClick={mpNextRound.onLeave}>
      {t.multiplayer.leaveGame}
    </button>
  );

  // "You take/win" reads naturally for the local user; bot names take third-
  // person verbs ("Furbo takes the round"). Render the labels as JSX nodes
  // (with proper brand-icon SVG via AIPlayerLabel) and stitch the verbs in
  // around them.
  const youAreLocal = humanLabel === 'You' || humanLabel === t.common.you;
  const headingRow = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35em',
    flexWrap: 'wrap' as const,
    justifyContent: 'center',
  };

  const roundLine: React.ReactNode =
    roundWinner === 'human' ? (
      <span style={headingRow}>
        {humanLabelNode} <span>{t.briscola.takesRound(youAreLocal)}</span>
      </span>
    ) : roundWinner === 'cpu' ? (
      <span style={headingRow}>
        {cpuLabelNode} <span>{t.briscola.takesRound(false)}</span>
      </span>
    ) : (
      <span>{t.briscola.tiedAt60}</span>
    );

  const matchOutcome: React.ReactNode = !matchOver
    ? null
    : matchScore.human > matchScore.cpu ? (
        <span style={headingRow}>
          {humanLabelNode}{' '}
          <span>
            {t.briscola.winsMatch(youAreLocal, matchScore.human, matchScore.cpu)}
          </span>
        </span>
      ) : matchScore.cpu > matchScore.human ? (
        <span style={headingRow}>
          {cpuLabelNode}{' '}
          <span>
            {t.briscola.winsMatch(false, matchScore.cpu, matchScore.human)}
          </span>
        </span>
      ) : (
        <span>
          {t.briscola.matchDrawn(matchScore.human, matchScore.cpu)}
        </span>
      );

  // For best-of-1, the match score line is redundant with the round line
  const showMatchScore = matchTarget > 1 && !matchOver;

  return (
    <div style={overlay} data-summary="briscola">
      <div style={overlayCard}>
        <h2 style={{ marginTop: 0 }}>{matchOver ? matchOutcome : roundLine}</h2>
        {!matchSummaryView && (
          <>
            <p style={{ fontSize: '1.5rem', margin: '0.5rem 0' }}>
              <strong>{humanPts}</strong> — <strong>{cpuPts}</strong>
            </p>
            <p
              style={{
                opacity: 0.7,
                margin: '0 0 1rem 0',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35em',
                flexWrap: 'wrap',
                justifyContent: 'center',
              }}
            >
              {humanLabelNode} <span>{t.briscola.vs}</span> {cpuLabelNode} <span>{t.briscola.outOf120}</span>
            </p>
            {showMatchScore && (
              <p style={{ opacity: 0.85, margin: '0 0 1rem 0', fontSize: '0.95rem' }}>
                {t.briscola.matchLabel} <strong>{matchScore.human}</strong> — <strong>{matchScore.cpu}</strong>{' '}
                {t.briscola.firstTo(matchTarget)}
              </p>
            )}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '1rem',
                margin: '0.5rem 0',
              }}
            >
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <CapturedSummaryRow
                  label={humanLabel}
                  captured={humanCaptured}
                  points={humanPts}
                  totalCards={humanCaptured.length}
                />
              </div>
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <CapturedSummaryRow
                  label={cpuLabel}
                  captured={cpuCaptured}
                  points={cpuPts}
                  totalCards={cpuCaptured.length}
                />
              </div>
            </div>
          </>
        )}
        {matchSummaryView && (
          <RoundHistoryTable
            roundHistory={roundHistory}
            cpuLabel={cpuLabel}
            humanLabel={humanLabel}
          />
        )}
        {!matchOver && matchTarget === 1 && roundWinner === 'tie' && (
          // Edge case: best-of-1 with a tied round → no winner, replay
          <p style={{ opacity: 0.7, margin: '0 0 1.25rem 0', fontStyle: 'italic' }}>
            {t.briscola.replayRound}
          </p>
        )}
        {matchOver ? (
          // One footer with all that is below the buttons: the 3D view keeps it in
          // sight, and its background would cover a line outside
          <div data-summary-action>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              {hasMatchSummary && (
                <button
                  style={
                    matchSummaryView
                      ? { ...primaryButton, background: 'transparent', color: 'var(--color-accent)', border: '1px solid var(--color-accent)' }
                      : { ...primaryButton, background: 'transparent', color: 'var(--color-accent)', border: '1px solid var(--color-accent)' }
                  }
                  onClick={() => setMatchSummaryView((v) => !v)}
                >
                  {matchSummaryView ? t.briscola.backToRound : t.briscola.viewMatchSummary}
                </button>
              )}
              <button
                style={
                  mpRematch?.iRequested
                    ? { ...primaryButton, opacity: 0.6 }
                    : primaryButton
                }
                onClick={onRestart}
                disabled={mpRematch?.iRequested}
              >
                {mpRematch?.iRequested
                  ? t.briscola.waitingFor(mpRematch.opponentLabel)
                  : t.gameEnd.playAgain}
              </button>
            </div>
            {mpRematch?.opponentRequested && !mpRematch.iRequested && (
              <p
                style={{
                  color: 'var(--color-accent)',
                  margin: '0.75rem 0 0',
                  fontSize: '0.95rem',
                  fontWeight: 600,
                }}
              >
                {t.briscola.wantsRematchAccept(mpRematch.opponentLabel)}
              </p>
            )}
            {leave}
          </div>
        ) : mpNextRound?.iRequested ? (
          // I already clicked — wait for the opponent (button would be a
          // no-op; show a clear waiting state instead).
          <div>
            <button style={{ ...primaryButton, opacity: 0.6 }} disabled>
              {t.briscola.waitingFor(mpNextRound.opponentLabel)}
            </button>
            <p style={{ opacity: 0.7, margin: '0.75rem 0 0', fontSize: '0.9rem' }}>
              {t.briscola.readyNextRound}
            </p>
            {leave}
          </div>
        ) : (
          <div data-summary-action>
            <button style={primaryButton} onClick={onNextRound}>
              {countdown !== null ? `${t.roundEnd.nextRound} (${countdown})` : t.roundEnd.nextRound}
            </button>
            {mpNextRound?.opponentRequested && (
              <p
                style={{
                  color: 'var(--color-accent)',
                  margin: '0.75rem 0 0',
                  fontSize: '0.95rem',
                  fontWeight: 600,
                }}
              >
                {t.roundEnd.readyContinue(mpNextRound.opponentLabel)}
              </p>
            )}
            {leave}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline styles (kept minimal — most layout comes from GameLayout/CapturedPile CSS modules)
// ---------------------------------------------------------------------------

const turnLabelStyle: React.CSSProperties = {
  fontSize: 'calc(14px * var(--font-scale, 1))',
  color: 'var(--color-text-primary)',
  background: 'rgba(0,0,0,0.2)',
  padding: '0.5rem 1rem',
  borderRadius: '8px',
  fontStyle: 'italic',
};

// 3-column grid: spacer | play area (centered) | deck slot.
// The 1fr columns on either side are equal, so the auto-sized middle column
// (the play area) ends up centered in the available width. The deck sits
// inside the right column, justified to the left of that column so it
// remains visually adjacent to the play area.
const tableGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr auto 1fr',
  alignItems: 'center',
  width: '100%',
  gap: 'var(--space-4)',
};

const deckSlot: React.CSSProperties = {
  justifySelf: 'start',
  // Push the deck well clear of the play area
  marginLeft: 'calc(var(--card-width) * 0.6)',
};

// Briscola only ever has 0, 1, or 2 cards in the trick area. Custom
// flex container (instead of Scopa's tableArea CSS class which is sized
// for up to 8 cards and uses flex-wrap: wrap) — sized to fit exactly
// 2 cards side-by-side, never wraps to a second row.
//
// IMPORTANT: width is pinned to a fixed value (not min/max) so the
// container never resizes when the trick goes 0 → 1 → 2 → 0 cards.
// With box-sizing: border-box, the width includes the 24px of padding
// and 4px of border, so the content area is exactly enough for two
// card-widths + the gap between them.
const TRICK_AREA_WIDTH = 'calc(2 * var(--card-width) + var(--space-3) + 28px)';
const TRICK_AREA_HEIGHT = 'calc(var(--card-height) + 28px)';

const trickArea: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'nowrap',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'var(--space-3)',
  padding: '12px',
  width: TRICK_AREA_WIDTH,
  height: TRICK_AREA_HEIGHT,
  background: 'rgba(0, 0, 0, 0.1)',
  borderRadius: '12px',
  border: '2px dashed rgba(255, 255, 255, 0.15)',
  boxSizing: 'border-box',
  flexShrink: 0,
};

// ---- Briscola deck + trump (─| form: trump sticks out to the LEFT of deck) ----
const deckContainer: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  // The arrangement and count wrapper are aligned to the RIGHT of the column
  // so they sit directly above each other under the deck stack.
  alignItems: 'flex-end',
  gap: '6px',
};

// Outer wrapper for the trump+deck arrangement (trump on left, deck on right).
// Width: deck-width + 50% of trump's rotated width (the visible-to-left portion).
// Height: card-height (same as deck).
const deckTrumpArrangement: React.CSSProperties = {
  position: 'relative',
  width: 'calc(var(--card-width) + var(--card-height) * 0.5)',
  height: 'var(--card-height)',
};

// Deck stack: anchored to the RIGHT of the arrangement, on top.
const deckStack: React.CSSProperties = {
  position: 'absolute',
  right: 0,
  top: 0,
  width: 'var(--card-width)',
  height: 'var(--card-height)',
  zIndex: 2,
};

// Trump card rotated -90° (counterclockwise) so the original card's TOP
// edge ends up on the LEFT — meaning the top of the card faces out to the
// viewer's left as it sticks out from beneath the deck. Positioned so its
// right ~50% is hidden behind the deck and its left ~50% extends visibly.
//   - Pre-rotation wrapper is card-width × card-height
//   - After rotate(-90deg) around center, visual extends ±card-height/2
//     horizontally and ±card-width/2 vertically from the center
//   - The deck's left edge is at x = container.width − card-width = 0.5 × card-height
//   - We want trump's visual center at x = 0.5 × card-height − 0 (centered on
//     deck's left edge), so ~50% hides behind deck and ~50% extends to the left.
//   - Wrapper top-left x = trump_center_x − card-width/2 = 0.5 × card-height − card-width/2
// pointerEvents: 'none' so the trump card never registers mouse hover —
// it's a static visual reference, not an interactive card.
const trumpStickOut: React.CSSProperties = {
  position: 'absolute',
  left: 'calc(var(--card-height) * 0.5 - var(--card-width) / 2)',
  top: 0,
  width: 'var(--card-width)',
  height: 'var(--card-height)',
  transform: 'rotate(-90deg)',
  transformOrigin: 'center',
  zIndex: 1,
  pointerEvents: 'none',
};

// Wrapper around the count pill so it sits centered under the deck stack
// (the deck stack itself is positioned at the right of deckTrumpArrangement).
const countWrapper: React.CSSProperties = {
  width: 'var(--card-width)',
  display: 'flex',
  justifyContent: 'center',
};

const deckCountPill: React.CSSProperties = {
  fontSize: 'calc(14px * var(--font-scale, 1))',
  fontWeight: 600,
  color: 'var(--color-text-secondary)',
  background: 'var(--control-bg, rgba(0, 0, 0, 0.4))',
  padding: '2px 10px',
  borderRadius: '10px',
};


// ---- Modals + buttons ----
const leaveButton: React.CSSProperties = {
  display: 'block',
  margin: '1rem auto 0',
  padding: '0.5rem 1rem',
  fontSize: '0.85rem',
  background: 'transparent',
  color: 'var(--color-text-secondary)',
  border: '1px solid rgba(255, 255, 255, 0.2)',
  borderRadius: '6px',
  cursor: 'pointer',
};

const primaryButton: React.CSSProperties = {
  background: 'var(--color-accent)',
  color: '#000',
  border: 'none',
  padding: '0.75rem 2rem',
  borderRadius: '6px',
  fontSize: '1.1rem',
  fontWeight: 'bold',
  cursor: 'pointer',
};

const overlay: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.65)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

const overlayCard: React.CSSProperties = {
  background: 'linear-gradient(180deg, #1e3a2f 0%, #0d1f17 100%)',
  border: '2px solid var(--color-accent)',
  color: 'var(--color-text-primary)',
  padding: '2rem',
  borderRadius: '12px',
  textAlign: 'center',
  minWidth: '320px',
  maxWidth: 'min(640px, 92vw)',
  maxHeight: '90vh',
  overflowY: 'auto',
  boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
};
