// Briscola's state as a TableSnapshot. Multiplayer reaches us through the
// same AppState, with placeholder cards where the server keeps something to
// itself (mpToBriscolaAppState in BriscolaApp.tsx).

import type { BriscolaTableState } from '../../games/briscola/BriscolaApp';
import type { Card, GameState, PlayerId } from '../../games/briscola/types';
import type { PlayInProgress, Seat, TableCard, TableSnapshot, TrickSnapshot } from '../contract';

export interface BriscolaTableInput {
  state: BriscolaTableState;
  /** Tells matches apart, so that a new one deals from a fresh deck. */
  matchKey: string | number;
  /** Watch mode: a bot plays the near seat as well. */
  watching: boolean;
}

const PLACEHOLDER = /^mp-/;

const shown = (cards: Card[]): TableCard[] =>
  cards.map((card) => (PLACEHOLDER.test(card.id) ? { ...card, hidden: true } : card));

const pile = (cards: Card[]) => ({ cards: shown(cards), scopaCards: [] });

function trickOf(state: BriscolaTableState, game: GameState): TrickSnapshot {
  if (state.status === 'animatingTrick') {
    const { leadCard, leader, followCard, follower, winner } = state.trick;
    return { lead: { seat: leader, card: leadCard }, follow: { seat: follower, card: followCard }, winner };
  }
  const { leadCard, leader } = game.round.trick;
  return { lead: leadCard && { seat: leader, card: leadCard }, follow: null, winner: null };
}

function handsOf(state: BriscolaTableState, game: GameState): Record<PlayerId, TableCard[]> {
  const hands = { human: shown(game.players.human.hand), cpu: shown(game.players.cpu.hand) };
  if (state.status === 'animatingTrick') {
    const { leader, follower, followCard } = state.trick;
    // Online the state is still the one before the move: the card that lies
    // on the table must not be in the hand as well. The follower's hand is
    // then one card longer than the leader's, whose card is out already.
    const rest = hands[follower].filter((card) => card.id !== followCard.id);
    hands[follower] = rest.length > hands[leader].length ? rest.slice(0, -1) : rest;
  }
  return hands;
}

export function briscolaSnapshot({ state, matchKey, watching }: BriscolaTableInput): TableSnapshot {
  // While drawing, the trick goes to its pile first; the new cards follow
  // when the game moves on.
  const game = state.status === 'drawing' ? state.preDrawGame : state.game;
  const { round, players } = game;
  const trick = trickOf(state, game);
  const play: PlayInProgress | null = state.status === 'cpuAnimating'
    ? { seat: state.cpuMove.player, card: state.cpuMove.cardPlayed, captured: [], phase: state.phase }
    : null;
  const turn: Seat | null = state.status === 'playing' || play ? round.currentPlayer : null;
  const isBot = turn === 'cpu' || watching;

  return {
    game: 'briscola',
    roundKey: `briscola-${matchKey}-${game.roundNumber}`,
    phase: state.status === 'roundEnd' ? 'roundEnd' : state.status === 'dealing' ? 'dealing' : 'playing',
    dealStage: state.status === 'dealing' ? 'hands' : null,
    dealer: round.dealer,
    turn,
    deckCount: round.deck.length,
    trump: round.deck.length > 0 ? round.trump : null,
    trumpSuit: round.trumpSuit,
    hands: handsOf(state, game),
    handFaceUp: { human: true, cpu: false },
    table: [trick.lead, trick.follow].flatMap((entry) => (entry ? [entry.card] : [])),
    trick,
    piles: { human: pile(players.human.captured), cpu: pile(players.cpu.captured) },
    play,
    selection: { handCardId: null, targetIds: [], chosenIds: [] },
    canAct: state.status === 'playing' && turn === 'human' && !watching,
    thinking: state.status === 'playing' && isBot ? turn : null,
    scores: game.scores,
    targetScore: game.targetScore,
    roundResult: state.status === 'roundEnd'
      ? {
          winner: state.roundWinner === 'tie' ? null : state.roundWinner,
          matchWinner: !state.matchOver ? null : game.scores.human > game.scores.cpu ? 'human' : 'cpu',
        }
      : null,
  };
}
