// The match against the computer in progress, kept on the device so that a
// reload, or a phone closing the app in the background, does not lose it.
// Scopa does the same in hooks/useGame.ts.
//
// Always saved is the game as it will be once the cards on the move have
// arrived: a card the bot has played stays played. A match whose result is in
// the statistics is not in progress any more, so it is removed; only between
// its last card and its result is it saved as over, and then counted once it
// is brought back. Watched and online matches are not saved.

import type { BriscolaTableState } from './BriscolaApp';
import type { BriscolaOpponentName } from './StartScreen';
import type { Card, GameState, Move, PlayerId, PlayerState } from './types';
import { createDeck } from './deck';
import { applyMove } from './rules';
import { finishRound, roundResult } from './scoring';
import { storage } from '../../platform/storage';

export const SAVED_MATCH_KEY = 'briscola-game-state';
const VERSION = 1;

/** Who plays and how: what the match began with (`began` in BriscolaApp). */
export interface SavedLineUp {
  opponent: BriscolaOpponentName;
  geminiModel: string;
  openaiModel: string;
  claudeModel: string;
  openrouterModel: string;
  thinkingLevel: 'off' | 'medium' | 'high';
  conversationMode: 'multiturn' | 'singleturn';
}

export interface SavedMatch {
  state: Extract<BriscolaTableState, { status: 'playing' | 'roundEnd' }>;
  /** What is missing or no longer known is left out. */
  lineUp: Partial<SavedLineUp> & Pick<SavedLineUp, 'opponent'>;
  bestOf: number;
  /** The cards of this round in the order they were played: what the AI opponents are told. */
  moves: Move[];
}

/** The game behind what is on screen, or null without a match in progress. */
export function restingGame(state: { status: 'idle' } | BriscolaTableState): GameState | null {
  const rest = (game: GameState) => (game.status === 'roundEnd' ? finishRound(game).game : game);
  switch (state.status) {
    case 'idle': return null;
    case 'dealing':
    case 'playing': return state.game;
    case 'cpuAnimating': return rest(applyMove(state.game, state.cpuMove));
    case 'animatingTrick': return rest(state.trick.resolved);
    case 'drawing': return state.postDrawGame;
    case 'roundEnd': return state.matchOver ? null : state.game;
  }
}

export function saveMatch(game: GameState, { lineUp, bestOf, moves }: { lineUp: SavedLineUp; bestOf: number; moves: Move[] }): void {
  try {
    storage.set(SAVED_MATCH_KEY, JSON.stringify({ v: VERSION, game, lineUp, bestOf, moves }));
  } catch (e) {
    console.warn('Failed to save the Briscola match:', e);
  }
}

export function clearSavedMatch(): void {
  try {
    storage.remove(SAVED_MATCH_KEY);
  } catch (e) {
    console.warn('Failed to remove the saved Briscola match:', e);
  }
}

// ---------------------------------------------------------------------------
// Reading it back. A game that could not go on to its end is worse than none,
// so it is taken only if it is one: forty cards, each of them once, and both
// hands as they must be.
// ---------------------------------------------------------------------------

const DECK = new Map(createDeck().map((card) => [card.id, card]));
const OPPONENTS: readonly BriscolaOpponentName[] = ['random', 'heuristic', 'expert', 'gemini-free', 'gemini', 'openai', 'claude', 'openrouter', 'apple'];

class NotAMatch extends Error {}
type Json = Record<string, unknown>;

function need(condition: unknown, what: string): asserts condition {
  if (!condition) throw new NotAMatch(what);
}
function object(value: unknown, what: string): Json {
  need(value && typeof value === 'object', what);
  return value as Json;
}
function list<T>(value: unknown, read: (entry: unknown) => T, what: string): T[] {
  need(Array.isArray(value), what);
  return value.map(read);
}
const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
function count(value: unknown, what: string): number {
  need(isCount(value), what);
  return value;
}
function player(value: unknown): PlayerId {
  need(value === 'human' || value === 'cpu', 'player');
  return value;
}
function card(value: unknown): Card {
  const known = DECK.get(object(value, 'card').id as string);
  need(known, 'card');
  return known;
}

function readGame(value: unknown): GameState {
  const raw = object(value, 'game');
  need(raw.status === 'playing' || raw.status === 'roundEnd', 'status');
  const round = object(raw.round, 'round');
  const trick = object(round.trick, 'trick');
  const seats = object(raw.players, 'players');
  const seat = (id: PlayerId): PlayerState => {
    const { hand, captured } = object(seats[id], id);
    return { hand: list(hand, card, 'hand'), captured: list(captured, card, 'captured') };
  };
  const scores = object(raw.scores, 'scores');
  const trump = card(round.trump);
  const game: GameState = {
    status: raw.status,
    round: {
      deck: list(round.deck, card, 'deck'),
      trump,
      trumpSuit: trump.suit,
      trick: { leadCard: trick.leadCard === null ? null : card(trick.leadCard), leader: player(trick.leader) },
      currentPlayer: player(round.currentPlayer),
      dealer: player(round.dealer),
    },
    players: { human: seat('human'), cpu: seat('cpu') },
    scores: { human: count(scores.human, 'scores'), cpu: count(scores.cpu, 'scores') },
    roundNumber: count(raw.roundNumber, 'round number'),
    targetScore: count(raw.targetScore, 'target'),
    roundHistory: list(raw.roundHistory, (entry) => {
      const { playerPoints, cpuPoints } = object(entry, 'history');
      return { playerPoints: count(playerPoints, 'history'), cpuPoints: count(cpuPoints, 'history') };
    }, 'history'),
  };

  const { deck, trick: { leadCard, leader }, currentPlayer } = game.round;
  const { human, cpu } = game.players;
  const all = [...deck, ...human.hand, ...human.captured, ...cpu.hand, ...cpu.captured, ...(leadCard ? [leadCard] : [])];
  need(all.length === DECK.size && new Set(all).size === DECK.size, 'forty cards');
  need(deck.length % 2 === 0 && (!deck.length || deck[deck.length - 1] === trump), 'draw pile');
  // Who has led holds one card less, and it is the other one's turn
  const inHand = (id: PlayerId) => game.players[id].hand.length + (leadCard && leader === id ? 1 : 0);
  need(inHand('human') === inHand('cpu') && inHand('human') <= 3 && (!deck.length || inHand('human') === 3), 'hands');
  need(leadCard ? currentPlayer !== leader : currentPlayer === leader, 'turn');
  const over = raw.status === 'roundEnd';
  need(over === (inHand('human') === 0), 'end of the round');
  const finished = game.roundNumber - (over ? 0 : 1);
  need(game.targetScore > 0 && finished >= 0 && game.roundHistory.length === finished, 'rounds');
  need(over || Math.max(game.scores.human, game.scores.cpu) < game.targetScore, 'score');
  return game;
}

function readLineUp(value: unknown): SavedMatch['lineUp'] {
  const raw = object(value, 'line-up');
  const opponent = OPPONENTS.find((name) => name === raw.opponent);
  need(opponent, 'opponent');
  const lineUp: SavedMatch['lineUp'] = { opponent };
  for (const model of ['geminiModel', 'openaiModel', 'claudeModel', 'openrouterModel'] as const) {
    const id = raw[model];
    if (typeof id === 'string' && id) lineUp[model] = id;
  }
  const { thinkingLevel, conversationMode } = raw;
  if (thinkingLevel === 'off' || thinkingLevel === 'medium' || thinkingLevel === 'high') lineUp.thinkingLevel = thinkingLevel;
  if (conversationMode === 'multiturn' || conversationMode === 'singleturn') lineUp.conversationMode = conversationMode;
  return lineUp;
}

/** The moves of the round, or none if they are not the ones that led to this game. */
function readMoves(value: unknown, { players, round }: GameState): Move[] {
  const played = [...players.human.captured, ...players.cpu.captured, ...(round.trick.leadCard ? [round.trick.leadCard] : [])];
  try {
    const moves = list(value, (entry) => {
      const move = object(entry, 'move');
      return { player: player(move.player), cardPlayed: card(move.cardPlayed) };
    }, 'moves');
    const cards = new Set(moves.map((move) => move.cardPlayed));
    return moves.length === played.length && played.every((c) => cards.has(c)) ? moves : [];
  } catch {
    return [];
  }
}

export function loadSavedMatch(): SavedMatch | null {
  try {
    const json = storage.get(SAVED_MATCH_KEY);
    if (!json) return null;
    const raw = object(JSON.parse(json), 'match');
    need(raw.v === VERSION, 'version');
    const game = readGame(raw.game);
    return {
      state: game.status === 'roundEnd' ? { status: 'roundEnd', game, ...roundResult(game) } : { status: 'playing', game },
      lineUp: readLineUp(raw.lineUp),
      bestOf: isCount(raw.bestOf) && raw.bestOf > 0 ? raw.bestOf : game.targetScore,
      moves: readMoves(raw.moves, game),
    };
  } catch (e) {
    console.warn('The saved Briscola match cannot be used:', e);
    return null;
  }
}
