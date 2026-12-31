import { describe, it, expect } from 'vitest';
import { estimateWinOdds, formatWinOdds, type WinOddsView } from './winOdds';
import { createDeck } from '../deck';
import type { AIContext } from './types';
import type { Card, CardValue, Suit } from '../types';

const card = (suit: Suit, value: CardValue): Card => ({
  suit,
  value,
  id: `${suit}-${value}`,
});

const ALL = createDeck();
const byId = (id: string) => ALL.find((c) => c.id === id)!;

describe('estimateWinOdds', () => {
  it('reports a near-certain win when the round is already decided', () => {
    // Player 1 has banked the 4 aces + 4 threes (84 pts). Deck empty, one
    // 0-point card left in each hand → the final trick cannot drop P1 to
    // ≤60, so every determinization is a win.
    const p1Hand = [card('cups', 4)]; // 0 pts
    const p1CapIds = new Set([
      'coins-1', 'cups-1', 'swords-1', 'clubs-1', // aces  (4×11)
      'coins-3', 'cups-3', 'swords-3', 'clubs-3', // threes (4×10)
    ]);
    const oppHandId = 'swords-4'; // hidden; the only unseen card
    const excluded = new Set<string>([...p1CapIds, 'cups-4', oppHandId]);
    const p1Captured = ALL.filter((c) => p1CapIds.has(c.id));
    const oppCaptured = ALL.filter((c) => !excluded.has(c.id)); // 30 cards

    const ctx: AIContext = {
      hand: p1Hand,
      player: 'human',
      trump: card('coins', 7), // 0-pt card, sits in oppCaptured → "seen"
      trumpSuit: 'coins',
      leadCard: null,
      deckCount: 0,
      myCaptured: p1Captured,
      oppCaptured,
    };

    const odds = estimateWinOdds(ctx, { samples: 40, seed: 1 });
    expect(odds.winPct).toBe(100);
    expect(odds.tiePct).toBe(0);
    expect(odds.lossPct).toBe(0);
    expect(odds.samples).toBe(40);
  });

  it('is deterministic for a fixed seed + view', () => {
    const ctx: AIContext = {
      hand: [card('cups', 1), card('swords', 7), card('clubs', 9)],
      player: 'human',
      trump: card('coins', 2),
      trumpSuit: 'coins',
      leadCard: null,
      deckCount: 28,
      myCaptured: [],
      oppCaptured: [],
    };
    const a = estimateWinOdds(ctx, { samples: 24, seed: 42, maxPlies: 2 });
    const b = estimateWinOdds(ctx, { samples: 24, seed: 42, maxPlies: 2 });
    expect(b).toEqual(a);

    // A different seed is still a valid distribution (may differ).
    const c = estimateWinOdds(ctx, { samples: 24, seed: 7, maxPlies: 2 });
    expect(c.winPct + c.tiePct + c.lossPct).toBeCloseTo(100, 6);
    expect(c.samples).toBe(24);
  });

  it('per-card always present; overall equals the best card; deterministic', () => {
    const ctx: AIContext = {
      hand: [byId('coins-1'), byId('cups-8'), byId('swords-5')],
      player: 'human',
      trump: card('coins', 7),
      trumpSuit: 'coins',
      leadCard: null,
      deckCount: 30,
      myCaptured: [],
      oppCaptured: [],
    };
    const odds = estimateWinOdds(ctx, { samples: 16, seed: 5, maxPlies: 2 });

    // One per-card entry per hand card, each a valid distribution.
    expect(odds.perCard).toBeDefined();
    expect(Object.keys(odds.perCard!).sort()).toEqual(
      ['coins-1', 'cups-8', 'swords-5'].sort()
    );
    for (const o of Object.values(odds.perCard!)) {
      expect(o.winPct + o.tiePct + o.lossPct).toBeCloseTo(100, 6);
      expect(o.samples).toBe(16);
    }

    // The headline IS the best card's outcome (max win%).
    const bestWin = Math.max(
      ...Object.values(odds.perCard!).map((o) => o.winPct)
    );
    expect(odds.winPct).toBe(bestWin);
    const bestCard = Object.values(odds.perCard!).find(
      (o) => o.winPct === bestWin
    )!;
    expect(odds.tiePct).toBe(bestCard.tiePct);
    expect(odds.lossPct).toBe(bestCard.lossPct);

    // Deterministic under a fixed seed.
    const again = estimateWinOdds(ctx, { samples: 16, seed: 5, maxPlies: 2 });
    expect(again).toEqual(odds);
  });

  describe('while the opponent is to play', () => {
    /** Two cards each and no deck, so what the opponent holds is known. */
    const endgame = (leadCard: Card | null, hand: Card[], myPoints: string[]): WinOddsView => {
      const mine = ALL.filter((c) => myPoints.includes(c.id));
      const theirs = new Set(['swords-1', 'swords-4']);
      const known = new Set([...hand, ...mine, ...(leadCard ? [leadCard] : [])].map((c) => c.id));
      return {
        hand,
        player: 'human',
        trump: byId('coins-2'),
        trumpSuit: 'coins',
        leadCard,
        deckCount: 0,
        myCaptured: mine,
        oppCaptured: ALL.filter((c) => !known.has(c.id) && !theirs.has(c.id)),
        opponentToMove: true,
      };
    };
    // 55 points: 6 more win the round
    const FIFTY_FIVE = ['cups-1', 'clubs-1', 'coins-1', 'cups-3', 'clubs-3', 'swords-8'];

    it('gives the odds of the position, with none for the cards', () => {
      // The opponent has to lead the ace of swords or lose it to a trump later
      const odds = estimateWinOdds(endgame(null, [byId('coins-4'), byId('coins-5')], FIFTY_FIVE), { samples: 8, seed: 3 });
      expect(odds).toMatchObject({ winPct: 100, tiePct: 0, lossPct: 0, samples: 8 });
      expect(odds.perCard).toBeUndefined();
    });

    it('knows that the opponent has one card more once ours is on the table', () => {
      // Two trumps, one of them led: both tricks are ours, and the ace with them
      const odds = estimateWinOdds(endgame(byId('coins-4'), [byId('coins-5')], FIFTY_FIVE), { samples: 8, seed: 3 });
      expect(odds).toMatchObject({ winPct: 100, samples: 8 });
      // Led in the suit they hold, it falls to their four, and their ace takes the rest
      const lost = estimateWinOdds(endgame(byId('swords-2'), [byId('cups-5')], FIFTY_FIVE), { samples: 8, seed: 3 });
      expect(lost.winPct).toBe(0);
    });

    it('agrees with the odds of the card just played', () => {
      const hand = [byId('coins-3'), byId('cups-8'), byId('swords-5')];
      const before: WinOddsView = {
        hand, player: 'human', trump: byId('coins-7'), trumpSuit: 'coins', leadCard: null, deckCount: 34, myCaptured: [], oppCaptured: [],
      };
      const chosen = estimateWinOdds(before, { samples: 200, seed: 5, maxPlies: 2 }).perCard!['cups-8'];
      const after = estimateWinOdds(
        { ...before, hand: [hand[0], hand[2]], leadCard: hand[1], opponentToMove: true },
        { samples: 200, seed: 6, maxPlies: 2 }
      );
      expect(Math.abs(after.winPct - chosen.winPct)).toBeLessThan(3 * Math.max(after.ciHalfWidth, chosen.ciHalfWidth) / 1.96 * Math.SQRT2);
    });
  });

  it('shows the tie that can still be saved, not the loss that need not be', () => {
    const tally = (wins: number, ties: number, losses: number) => ({ wins, ties, losses, played: wins + ties + losses });
    const odds = formatWinOdds({ played: 4, perCard: { a: tally(0, 0, 4), b: tally(0, 4, 0), c: tally(0, 1, 3) } });
    expect(odds).toMatchObject({ winPct: 0, tiePct: 100, lossPct: 0 });
    // A chance to win counts for more than a safe tie
    expect(formatWinOdds({ played: 4, perCard: { a: tally(0, 4, 0), b: tally(1, 0, 3) } }).winPct).toBe(25);
  });

  it('returns a valid distribution for a fresh mid-deal position', () => {
    const ctx: AIContext = {
      hand: [byId('coins-1'), byId('cups-8'), byId('swords-5')],
      player: 'human',
      trump: card('coins', 7),
      trumpSuit: 'coins',
      leadCard: null,
      deckCount: 30,
      myCaptured: [],
      oppCaptured: [],
    };
    const odds = estimateWinOdds(ctx, { samples: 20, seed: 3, maxPlies: 2 });
    expect(odds.winPct).toBeGreaterThanOrEqual(0);
    expect(odds.lossPct).toBeGreaterThanOrEqual(0);
    expect(odds.tiePct).toBeGreaterThanOrEqual(0);
    expect(odds.winPct + odds.tiePct + odds.lossPct).toBeCloseTo(100, 6);
    expect(odds.samples).toBe(20);
    expect(odds.ciHalfWidth).toBeGreaterThanOrEqual(0);
  });

  it('handles the degenerate empty-hand position', () => {
    const winCtx: AIContext = {
      hand: [],
      player: 'human',
      trump: card('coins', 7),
      trumpSuit: 'coins',
      leadCard: null,
      deckCount: 0,
      myCaptured: [card('coins', 1), card('cups', 1), card('swords', 1),
        card('clubs', 1), card('coins', 3), card('cups', 3), card('swords', 3)],
      oppCaptured: [],
    }; // 7×(11/10) ≈ 74 pts → > 60
    const odds = estimateWinOdds(winCtx);
    expect(odds.winPct).toBe(100);
    expect(odds.samples).toBe(0);
  });
});
