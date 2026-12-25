// Scopa's state as a TableSnapshot: single player and watch mode (also when a
// worker plays the whole match), and multiplayer, where the server hides the
// other player's cards. Pure functions; three.js never gets in here.
//
// A card on its way (`play`) still belongs to its hand, and the cards it
// takes still lie on the table, until the game has applied the move.

import { gameReducer } from '../../games/scopa/reducer';
import type { Card, GameState, PlayerId } from '../../games/scopa/types';
import type {
  MultiplayerPlayerId, PlayerVisibleGameState, RoundScore,
} from '../../games/scopa/multiplayer/types';
import type { PileSnapshot, PlayInProgress, Seat, TableCard, TableSnapshot } from '../contract';
import type { PileFacts } from '../ui/hud';

export type DealStage = 'table' | 'pause' | 'hands';

/** The card the game's turn timers are moving. */
export interface MovingCard {
  card: Card;
  phase: 'reveal' | 'moving' | 'capturing' | 'done';
  capturedCards: Card[];
  player: PlayerId;
}

interface CommonInput {
  /** Tells matches apart, so that a new one deals from a fresh deck. */
  matchKey: string | number;
  /** The dealing step in progress. */
  dealing: DealStage | null;
  /**
   * The new hands are in the game's state already, but the table is still busy
   * with the last capture: they stay in the deck until it is done.
   */
  dealHeld: boolean;
  moving: MovingCard | null;
  selection: { card: Card | null; targetIds: string[]; chosen: Card[] };
  /** Nothing may be played right now (animations, celebrations). */
  blocked: boolean;
}

export interface ScopaTableInput extends CommonInput {
  state: GameState;
  /** Watch mode: whose cards the viewer has turned face up. Null when playing. */
  watching: Record<PlayerId, boolean> | null;
  /** The bot whose turn it is really is at it (not paused, not held up). */
  botsRunning: boolean;
  /** The round's last card lies on the table; the leftovers have not been handed out yet. */
  leftoversLying: boolean;
}

export interface ScopaMultiplayerInput extends CommonInput {
  state: PlayerVisibleGameState;
  playerId: MultiplayerPlayerId;
  /** The player's own card, sent to the server but not confirmed yet. */
  sentCardId: string | null;
  /** The card that made each scopa so far, as far as this browser saw them. */
  scopaCards: Record<Seat, Card[]>;
  /** Cards left on the table at the end of the round, and who gets them. */
  leftovers: { cards: Card[]; taker: Seat; stillLying: boolean } | null;
  /** Scores of the round that just ended, by seat. */
  roundScores: Record<Seat, RoundScore> | null;
  /** The match is over: its final scores. */
  finalScores: Record<Seat, number> | null;
}

/**
 * The statistics of a pile as it lies on the table. The game's own counts get
 * the leftovers of a round later than the table does, online even earlier.
 */
export const pileFacts = ({ cards, scopaCards }: PileSnapshot): PileFacts => ({
  cards: cards.length,
  coins: cards.filter((card) => card.suit === 'coins').length,
  setteBello: cards.some((card) => card.suit === 'coins' && card.value === 7),
  scopas: scopaCards.length,
});

const NO_CARDS: TableCard[] = [];

/** The hands before the cards that are still to be dealt have arrived. */
const handsAreInDeck = (input: CommonInput) =>
  input.dealing === 'table' || input.dealing === 'pause' || (input.dealing === 'hands' && input.dealHeld);

const playOf = ({ moving }: CommonInput): PlayInProgress | null =>
  moving && moving.phase !== 'done'
    ? { seat: moving.player, card: moving.card, captured: moving.capturedCards, phase: moving.phase }
    : null;

const selectionOf = ({ selection }: CommonInput): TableSnapshot['selection'] => ({
  handCardId: selection.card?.id ?? null,
  targetIds: selection.targetIds,
  chosenIds: selection.chosen.map((card) => card.id),
});

const leader = (scores: Record<Seat, number>): Seat | null =>
  scores.human === scores.cpu ? null : scores.human > scores.cpu ? 'human' : 'cpu';

export function scopaSnapshot(input: ScopaTableInput): TableSnapshot {
  const play = playOf(input);
  // The last card is down: the leftovers go to whoever took last, and the
  // result is known, a moment before the game itself does its sums.
  const finished = input.state.status === 'roundEnd' || input.state.status === 'gameEnd';
  const over = finished && !play && !input.leftoversLying;
  const state = over && !input.state.lastRoundScores
    ? gameReducer(input.state, { type: 'END_ROUND' })
    : input.state;
  const { round, players } = state;
  const dealStage = input.dealing && !(input.dealing === 'hands' && input.dealHeld) ? input.dealing : null;
  const undealt = handsAreInDeck(input);
  const pile = (seat: Seat): PileSnapshot => ({
    cards: players[seat].captured,
    scopaCards: players[seat].scopaCaptures.map((cards) => cards[0]),
  });
  const turn = finished || input.dealing || play?.phase === 'capturing' ? null : round.currentPlayer;
  const isBot = turn === 'cpu' || (turn === 'human' && input.watching !== null);

  return {
    game: 'scopa',
    roundKey: `scopa-${input.matchKey}-${state.roundNumber}`,
    phase: over ? 'roundEnd' : dealStage ? 'dealing' : 'playing',
    dealStage,
    dealer: round.dealer,
    turn,
    deckCount: round.deck.length + (undealt ? players.human.hand.length + players.cpu.hand.length : 0),
    trump: null,
    hands: {
      human: undealt ? NO_CARDS : players.human.hand,
      cpu: undealt ? NO_CARDS : players.cpu.hand,
    },
    handFaceUp: { human: input.watching?.human ?? true, cpu: input.watching?.cpu ?? false },
    table: round.table,
    trick: null,
    piles: { human: pile('human'), cpu: pile('cpu') },
    play,
    selection: selectionOf(input),
    canAct: turn === 'human' && !input.watching && !input.blocked,
    thinking: isBot && !play && !input.blocked && input.botsRunning ? turn : null,
    scores: state.scores,
    targetScore: state.targetScore,
    roundResult: over && state.lastRoundScores
      ? {
          winner: leader({ human: state.lastRoundScores.human.total, cpu: state.lastRoundScores.cpu.total }),
          matchWinner: state.isGameOver ? leader(state.scores) : null,
        }
      : null,
  };
}

/** Stand-ins for cards only their owner may see. */
const hiddenHand = (count: number): TableCard[] =>
  Array.from({ length: count }, (_, i) => ({ id: `opponent-${i}`, suit: 'coins', value: 1, hidden: true }));

export function scopaMultiplayerSnapshot(input: ScopaMultiplayerInput): TableSnapshot {
  const { state, playerId, leftovers } = input;
  const { round, self, opponent } = state;
  const opponentId: MultiplayerPlayerId = playerId === 'player1' ? 'player2' : 'player1';
  const seatOf = (id: MultiplayerPlayerId): Seat => (id === playerId ? 'human' : 'cpu');
  const moving = playOf(input);
  // Sent and on its way, whatever the server makes of it
  const sent = !moving && input.sentCardId ? self.hand.find((card) => card.id === input.sentCardId) : undefined;
  const play: PlayInProgress | null = moving ?? (sent ? { seat: 'human', card: sent, captured: [], phase: 'moving' } : null);

  const applied = state.status !== 'playing';
  const over = !play && applied && !leftovers?.stillLying;
  // The server hands the leftovers over at once; here they lie there a little longer.
  const lying = applied && !over && leftovers ? leftovers : null;
  const dealStage = input.dealing && !(input.dealing === 'hands' && input.dealHeld) ? input.dealing : null;
  const undealt = handsAreInDeck(input);

  // The other player's card has a face as soon as it is played
  const hidden = hiddenHand(opponent.handCount);
  const inOpponentsHand = play?.seat === 'cpu' && play.phase !== 'capturing' && hidden.length > 0
    ? [...hidden.slice(0, -1), play.card]
    : hidden;

  const pile = (seat: Seat): PileSnapshot => {
    const { captured, scopaCount } = seat === 'human' ? self : opponent;
    const lyingIds = new Set(lying?.taker === seat ? lying.cards.map((card) => card.id) : []);
    const cards = (captured ?? []).filter((card) => !lyingIds.has(card.id));
    const seen = input.scopaCards[seat].filter((card) => cards.some((held) => held.id === card.id)).slice(0, scopaCount);
    // After a reconnection the cards behind earlier scopas are not known: any
    // of the pile's cards will do to show how many there were.
    const others = cards.filter((card) => !seen.includes(card)).slice(0, scopaCount - seen.length);
    return { cards, scopaCards: [...others, ...seen] };
  };
  const turn = over || applied || input.dealing || play?.phase === 'capturing' ? null : seatOf(round.currentPlayer);
  const scores = { human: state.scores[playerId], cpu: state.scores[opponentId] };

  return {
    game: 'scopa',
    roundKey: `scopa-mp-${input.matchKey}-${state.roundNumber}`,
    phase: over ? 'roundEnd' : dealStage ? 'dealing' : 'playing',
    dealStage,
    dealer: seatOf(round.dealer),
    turn,
    deckCount: round.deckCount + (undealt ? self.hand.length + opponent.handCount : 0),
    trump: null,
    hands: { human: undealt ? NO_CARDS : self.hand, cpu: undealt ? NO_CARDS : inOpponentsHand },
    handFaceUp: { human: true, cpu: false },
    table: lying ? lying.cards : round.table,
    trick: null,
    piles: { human: pile('human'), cpu: pile('cpu') },
    play,
    selection: selectionOf(input),
    canAct: turn === 'human' && !play && !input.blocked,
    thinking: turn === 'cpu' && !play ? 'cpu' : null,
    scores,
    targetScore: state.targetScore,
    roundResult: over && input.roundScores
      ? {
          winner: leader({ human: input.roundScores.human.total, cpu: input.roundScores.cpu.total }),
          matchWinner: input.finalScores ? leader(input.finalScores) : null,
        }
      : null,
  };
}
