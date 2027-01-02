// Briscola AI types

import type { Card, Move, PlayerId, Suit } from '../types';

/**
 * Extended context for LLM-based (async) AI players. Adds running match
 * info + last-move pointers + the list of valid moves the model picks from
 * — every legal hand card, wrapped as a Move so the response can be a plain
 * 0-based index.
 */
export interface LLMAIContext extends AIContext {
  /** Cumulative round wins, this match. */
  scores: { self: number; opponent: number };
  /** Round wins needed to take the match (== "First To N"). */
  targetScore: number;
  /** 1-based round number within the current match. */
  roundNumber: number;
  /** Number of cards in opponent's hand right now. */
  opponentHandCount: number;
  /** Last move the opponent made (null = start of round). */
  lastOpponentMove: Move | null;
  /** Last move we made (null = haven't moved yet this round). */
  lastSelfMove: Move | null;
  /** Every legal move available this turn (== one per card in hand). */
  validMoves: Move[];
  /** All moves played so far in the current round, in chronological order.
   *  Required for single-turn LLM mode (the model has no chat memory and
   *  needs the history embedded in each request). Multi-turn bots ignore
   *  this field. */
  roundMoveHistory?: Move[];
  /** The match was brought back in the middle of this round, so a multi-turn
   *  bot's chat no longer holds it: this one prompt tells what was played. */
  chatLost?: boolean;
}

/**
 * Context provided to a Briscola AI for picking its move.
 * Contains exactly the information a player on the table would see.
 */
export interface AIContext {
  /** Cards in the AI player's hand */
  hand: Card[];
  /** AI player's identity */
  player: PlayerId;
  /** The briscola card (face-up next to the deck) */
  trump: Card;
  /** Suit of the trump card */
  trumpSuit: Suit;
  /**
   * Card led by the opponent in the current trick. null means the AI is
   * leading the trick (no card on the table yet).
   */
  leadCard: Card | null;
  /** Number of cards remaining in the draw pile (includes trump at bottom) */
  deckCount: number;
  /**
   * Cards this player has captured so far this round. Used by the expert
   * bot to determinize the unseen card pool. Optional — random/heuristic
   * ignore it.
   */
  myCaptured?: Card[];
  /** Cards the opponent has captured so far this round. */
  oppCaptured?: Card[];
}

/** Synchronous AI player (CPU bots) */
export interface AIPlayer {
  readonly name: string;
  selectMove(context: AIContext): Move;
}

/** Asynchronous AI player (LLM bots). Takes the extended LLMAIContext. */
export interface AsyncAIPlayer {
  readonly name: string;
  readonly isAsync: true;
  selectMove(context: LLMAIContext): Promise<Move>;
  startRound?(): void;
  endRound?(): void;
}

export type AnyAIPlayer = AIPlayer | AsyncAIPlayer;

export function isAsyncAI(ai: AnyAIPlayer): ai is AsyncAIPlayer {
  return 'isAsync' in ai && ai.isAsync === true;
}

export type AIPlayerFactory = () => AIPlayer;
