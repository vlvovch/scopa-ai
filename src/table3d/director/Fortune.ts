// Moods with a memory: how the last moves went for the opponent. One bad
// move is forgotten in a few turns; a streak of them weighs more and more.

import type { Mood, Seat, TableEvent, TableSnapshot } from '../contract';
import type { Beat } from './plot';
import type { Temper } from './personas';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** What a move is worth to whoever makes it; the other side loses as much. */
function worth(event: TableEvent | Beat): { seat: Seat; by: number } | null {
  switch (event.type) {
    case 'capture': return { seat: event.seat, by: 0.05 + 0.12 * Math.min(2, event.value) };
    case 'setteBello': return { seat: event.seat, by: 0.2 };
    case 'scopa': return { seat: event.seat, by: 0.4 };
    case 'trickWon': return { seat: event.seat, by: 0.03 + 0.012 * event.points };
    case 'robbed': return { seat: event.seat, by: -0.14 };
    case 'byAHair': return { seat: event.seat, by: -0.08 };
    default: return null;
  }
}

export class Fortune {
  /** -1: nothing works .. 1: everything does. */
  value = 0;
  /** Good (+) or bad (-) moves in a row. */
  private streak = 0;

  /** `memory` 0..1: what is left of a feeling after a turn. */
  read(events: readonly (TableEvent | Beat)[], memory: number): void {
    for (const event of events) {
      if (event.type === 'turn') this.value *= memory;
      const change = worth(event);
      if (!change) continue;
      const by = change.seat === 'cpu' ? change.by : -change.by;
      this.streak = Math.sign(this.streak) === Math.sign(by) ? this.streak + Math.sign(by) : Math.sign(by);
      this.value = clamp(this.value + by * (1 + 0.3 * Math.min(3, Math.abs(this.streak) - 1)), -1, 1);
    }
  }

  /** A new round: most of it is forgiven. */
  ease(): void {
    this.value *= 0.4;
    this.streak = 0;
  }

  clear(): void {
    this.value = this.streak = 0;
  }
}

/** -1..1: how far the opponent is ahead, in the match and in this round. */
export function leadOf(snapshot: TableSnapshot): number {
  const { scores, targetScore, piles, game } = snapshot;
  const match = (scores.cpu - scores.human) / Math.max(1, targetScore);
  const scale = game === 'briscola' ? 18 : 16;
  const round = (piles.cpu.cards.length - piles.human.cards.length) / scale
    + (piles.cpu.scopaCards.length - piles.human.scopaCards.length) * 0.25;
  return clamp(match + round * 0.6, -1, 1);
}

export interface Feelings {
  mood: Mood;
  /** 0..1: how much of it shows. */
  strength: number;
}

/** The lasting expression that goes with it, growing with the feeling. */
export function moodOf(lead: number, fortune: number, sensitivity: number, temper: Temper): Feelings {
  const x = (lead * 0.6 + fortune * 0.75) * (0.45 + 0.65 * sensitivity);
  const size = Math.abs(x);
  if (size < 0.1) return { mood: 'neutral', strength: 1 };
  if (size < 0.34) return { mood: x > 0 ? 'happy' : 'worried', strength: 0.4 + 0.6 * ((size - 0.1) / 0.24) };
  return { mood: x > 0 ? temper.winning : temper.losing, strength: clamp(0.6 + (size - 0.34) * 1.3, 0, 1) };
}
