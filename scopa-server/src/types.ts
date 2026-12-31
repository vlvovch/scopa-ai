// Message Protocol Types for Scopa Multiplayer

import type { WebSocket } from 'ws';
import type { Card, RoundScore } from './game/types.js';

// ============================================================================
// Player & Room Types
// ============================================================================

/** Player identifier for multiplayer (not 'human'/'cpu') */
export type MultiplayerPlayerId = 'player1' | 'player2';

/** Error codes sent to clients */
export type ErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'INVALID_SESSION'
  | 'NOT_YOUR_TURN'
  | 'INVALID_MOVE'
  | 'GAME_NOT_STARTED'
  | 'GAME_ALREADY_STARTED'
  | 'OPPONENT_NOT_CONNECTED';

/** Player session stored on server */
export interface PlayerSession {
  id: MultiplayerPlayerId;
  sessionToken: string;
  nickname: string;
  ws: WebSocket | null;
  lastSeen: number;
}

/** Room state stored on server */
export interface RoomState {
  code: string;
  createdAt: number;
  lastActivity: number;
  player1: PlayerSession | null;
  player2: PlayerSession | null;
  gameState: MultiplayerGameState | null;
  turnTimerEnabled: boolean;
  /** Host option: when true, players may open the captured-pile review
   *  modal. Scopa captures are face-up so captured piles are public info
   *  and the data is always sent; this only gates the UI affordance
   *  ("play from memory" if false). */
  pileViewEnabled: boolean;
  /** Host option: when true, the mid-game captured-pile stats badge
   *  (cards / points / scopa categories) is shown during play. When
   *  false stats are hidden until the round-end / game-end summary. */
  pileStatsEnabled: boolean;
  turnTimerSeconds: number;
  currentTurnStartedAt: number | null;
  newGameRequests: Set<MultiplayerPlayerId>;
  nextRoundRequests: Set<MultiplayerPlayerId>;
  restartRequests: Set<MultiplayerPlayerId>;
}

// ============================================================================
// Game State (Multiplayer variant)
// ============================================================================

/** Player state in multiplayer */
export interface MultiplayerPlayerState {
  hand: Card[];
  captured: Card[];
  scopaCount: number;
  scopaCaptures: Card[][];
}

/** Round state in multiplayer */
export interface MultiplayerRoundState {
  deck: Card[];
  table: Card[];
  currentPlayer: MultiplayerPlayerId;
  dealer: MultiplayerPlayerId;
  lastCapture: MultiplayerPlayerId | null;
}

/** Game status for multiplayer */
export type MultiplayerGameStatus = 'waiting' | 'playing' | 'roundEnd' | 'gameEnd';

/** Complete game state for multiplayer */
export interface MultiplayerGameState {
  status: MultiplayerGameStatus;
  round: MultiplayerRoundState;
  players: Record<MultiplayerPlayerId, MultiplayerPlayerState>;
  scores: Record<MultiplayerPlayerId, number>;
  roundNumber: number;
  targetScore: number;
  lastRoundScores?: Record<MultiplayerPlayerId, RoundScore>;
  winner?: MultiplayerPlayerId | 'tie';
}

/** Move in multiplayer context */
export interface MultiplayerMove {
  player: MultiplayerPlayerId;
  cardPlayed: Card;
  capturedCards: Card[];
  isScopa: boolean;
}

// ============================================================================
// Client → Server Messages
// ============================================================================

export type ClientMessage =
  | {
      type: 'CREATE_ROOM';
      payload: {
        nickname: string;
        targetScore: number;
        turnTimerEnabled: boolean;
        pileViewEnabled: boolean;
        pileStatsEnabled: boolean;
      };
    }
  | {
      type: 'JOIN_ROOM';
      payload: {
        roomCode: string;
        nickname: string;
      };
    }
  | {
      type: 'RECONNECT';
      payload: {
        sessionToken: string;
        roomCode: string;
      };
    }
  | {
      type: 'PLAY_MOVE';
      payload: {
        move: MultiplayerMove;
      };
    }
  | { type: 'START_NEW_GAME' }
  | { type: 'RESTART_GAME' }
  /** Refuses the other player's restart (RESTART_GAME would be consent) */
  | { type: 'DECLINE_RESTART' }
  | { type: 'CONTINUE_ROUND' }
  | { type: 'FORCE_MOVE' }
  | {
      type: 'UPDATE_NICKNAME';
      payload: {
        nickname: string;
      };
    }
  | { type: 'LEAVE_ROOM' }
  | { type: 'PING' };

// ============================================================================
// Server → Client Messages
// ============================================================================

/** Game state sent to a specific player (hides opponent's hand) */
export interface PlayerVisibleGameState {
  status: MultiplayerGameStatus;
  round: {
    deckCount: number; // Only count, not actual cards
    table: Card[];
    currentPlayer: MultiplayerPlayerId;
    dealer: MultiplayerPlayerId;
    lastCapture: MultiplayerPlayerId | null;
  };
  self: {
    hand: Card[];
    capturedCount: number;
    scopaCount: number;
    coinsCount: number; // Number of coins (denari) captured
    hasSetteBello: boolean; // Whether player has the 7 of coins
    /** Full captured pile. Scopa captures are face-up so this is public
     *  info for both players — sent for the pile-review modal. */
    captured: Card[];
  };
  opponent: {
    handCount: number; // Only count, not actual cards
    capturedCount: number;
    scopaCount: number;
    coinsCount: number; // Number of coins (denari) captured
    hasSetteBello: boolean; // Whether opponent has the 7 of coins
    captured: Card[];
  };
  scores: Record<MultiplayerPlayerId, number>;
  roundNumber: number;
  targetScore: number;
  /** Host option mirrored to clients (gates the pile-review UI). */
  pileViewEnabled: boolean;
  /** Host option mirrored to clients (gates the mid-game stats badge). */
  pileStatsEnabled: boolean;
}

export type ServerMessage =
  | {
      type: 'ROOM_CREATED';
      payload: {
        roomCode: string;
        sessionToken: string;
        playerId: MultiplayerPlayerId;
      };
    }
  | {
      type: 'ROOM_JOINED';
      payload: {
        roomCode: string;
        sessionToken: string;
        playerId: MultiplayerPlayerId;
        opponentNickname: string;
        targetScore: number;
        turnTimerEnabled: boolean;
        pileViewEnabled: boolean;
        pileStatsEnabled: boolean;
      };
    }
  | {
      type: 'OPPONENT_JOINED';
      payload: {
        opponentNickname: string;
      };
    }
  | {
      type: 'GAME_START';
      payload: {
        state: PlayerVisibleGameState;
        playerId: MultiplayerPlayerId;
      };
    }
  | {
      type: 'GAME_STATE';
      payload: {
        state: PlayerVisibleGameState;
      };
    }
  | {
      type: 'MOVE_PLAYED';
      payload: {
        move: MultiplayerMove;
        state: PlayerVisibleGameState;
      };
    }
  | {
      type: 'ROUND_END';
      payload: {
        scores: Record<MultiplayerPlayerId, RoundScore>;
        cumulativeScores: Record<MultiplayerPlayerId, number>;
        capturedCards: Record<MultiplayerPlayerId, Card[]>;
        /** Cards captured during each scopa (for highlighting in round summary) */
        scopaCaptures: Record<MultiplayerPlayerId, Card[][]>;
        lastCapture: MultiplayerPlayerId;
        /** Cards remaining on table that go to lastCapture player (for animation) */
        remainingTableCards: Card[];
      };
    }
  | {
      type: 'GAME_END';
      payload: {
        winner: MultiplayerPlayerId | 'tie';
        finalScores: Record<MultiplayerPlayerId, number>;
        roundScores: Record<MultiplayerPlayerId, RoundScore>;
        capturedCards: Record<MultiplayerPlayerId, Card[]>;
      };
    }
  | { type: 'OPPONENT_DISCONNECTED' }
  | { type: 'OPPONENT_RECONNECTED' }
  | {
      type: 'RECONNECT_SUCCESS';
      payload: {
        playerId: MultiplayerPlayerId;
        opponentNickname: string | null;
        opponentConnected: boolean;
        targetScore: number;
        turnTimerEnabled: boolean;
        pileViewEnabled: boolean;
        pileStatsEnabled: boolean;
        state: PlayerVisibleGameState | null;
        /** Who waits for an answer to a restart, and for the next round. Older servers leave both out. */
        restartRequestedBy?: MultiplayerPlayerId | null;
        nextRoundRequestedBy?: MultiplayerPlayerId[];
        /** The turn that is being timed, and the seconds it still has (0: run out). Null without one; older servers leave it out. */
        turnTimer?: { player: MultiplayerPlayerId; secondsLeft: number } | null;
      };
    }
  | {
      type: 'TIMER_START';
      payload: {
        seconds: number;
        player: MultiplayerPlayerId;
      };
    }
  | {
      type: 'TIMER_EXPIRED';
      payload: {
        player: MultiplayerPlayerId;
      };
    }
  | {
      type: 'NEW_GAME_REQUESTED';
      payload: {
        by: MultiplayerPlayerId;
      };
    }
  | {
      type: 'NEW_GAME_STARTED';
      payload: {
        state: PlayerVisibleGameState;
      };
    }
  | {
      type: 'RESTART_REQUESTED';
      payload: {
        by: MultiplayerPlayerId;
      };
    }
  | {
      type: 'RESTART_CANCELLED';
    }
  | {
      type: 'NEXT_ROUND_REQUESTED';
      payload: {
        by: MultiplayerPlayerId;
      };
    }
  | {
      type: 'NEXT_ROUND_STARTED';
      payload: {
        state: PlayerVisibleGameState;
      };
    }
  | {
      type: 'NICKNAME_UPDATED';
      payload: {
        playerId: MultiplayerPlayerId;
        nickname: string;
      };
    }
  | {
      type: 'ERROR';
      payload: {
        code: ErrorCode;
        message: string;
      };
    }
  | { type: 'PONG' };

// ============================================================================
// Helper type for WebSocket with player info
// ============================================================================

export interface AuthenticatedWebSocket extends WebSocket {
  playerId?: MultiplayerPlayerId;
  roomCode?: string;
  sessionToken?: string;
}
