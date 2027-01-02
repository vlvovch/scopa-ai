// Briscola scoring

import type { Card, GameState, PlayerId, RoundScore } from './types';
import { POINT_VALUES } from './constants';

/**
 * Compute the round score from a player's captured pile.
 * outcome ('win'/'loss'/'tie') is determined by comparing against the opponent's
 * captured pile; pass it in.
 */
export function calculateRoundScore(
  captured: Card[],
  opponentCaptured: Card[]
): RoundScore {
  const points = sumPoints(captured);
  const opponentPoints = sumPoints(opponentCaptured);

  let outcome: 'win' | 'loss' | 'tie';
  if (points > opponentPoints) outcome = 'win';
  else if (points < opponentPoints) outcome = 'loss';
  else outcome = 'tie';

  return {
    points,
    outcome,
    counts: {
      aces: captured.filter(c => c.value === 1).length,
      threes: captured.filter(c => c.value === 3).length,
      kings: captured.filter(c => c.value === 10).length,
      knights: captured.filter(c => c.value === 9).length,
      knaves: captured.filter(c => c.value === 8).length,
    },
  };
}

/** Sum of POINT_VALUES across the given cards. */
export function sumPoints(cards: Card[]): number {
  let total = 0;
  for (const card of cards) {
    total += POINT_VALUES[card.value];
  }
  return total;
}

/** How a finished round came out, and whether the match is decided with it. `game.scores` counts it already. */
export function roundResult({ players, scores, targetScore }: GameState): {
  finalPoints: { human: number; cpu: number };
  roundWinner: PlayerId | 'tie';
  matchOver: boolean;
} {
  const human = sumPoints(players.human.captured);
  const cpu = sumPoints(players.cpu.captured);
  return {
    finalPoints: { human, cpu },
    roundWinner: human > cpu ? 'human' : cpu > human ? 'cpu' : 'tie',
    matchOver: scores.human >= targetScore || scores.cpu >= targetScore,
  };
}

/** The finished round, counted: one more round won by its winner, and its points in the history. */
export function finishRound(finished: GameState): { game: GameState } & ReturnType<typeof roundResult> {
  const { finalPoints, roundWinner } = roundResult(finished);
  const scores = { ...finished.scores };
  if (roundWinner !== 'tie') scores[roundWinner] += 1;
  const game: GameState = {
    ...finished,
    scores,
    roundHistory: [...finished.roundHistory, { playerPoints: finalPoints.human, cpuPoints: finalPoints.cpu }],
  };
  return { game, ...roundResult(game) };
}
