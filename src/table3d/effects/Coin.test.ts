import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Coin, COIN } from './Coin';

/** The lowest point of a coin, whichever way it is turned. */
function bottom({ position, turn, size }: Coin): number {
  const upright = Math.abs(new Vector3(0, 1, 0).applyQuaternion(turn).y);
  return position.y - size * (COIN.radius * Math.sqrt(Math.max(0, 1 - upright ** 2)) + (COIN.thickness / 2) * upright);
}

function randomFrom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

describe('Coin', () => {
  it('ends flat on what lies below, in time, and never sinks into it', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const ground = seed % 3 === 0 ? 0.4 : 0;
      const coin = new Coin();
      coin.toss(new Vector3(0, ground, 0), randomFrom(seed * 7919));
      let lowest = Infinity;
      for (let time = 0; time < 2.15; time += 1 / 60) {
        coin.move(1 / 60, ground);
        lowest = Math.min(lowest, bottom(coin));
      }
      expect(lowest).toBeGreaterThan(ground - 1e-6);
      expect(Math.abs(new Vector3(0, 1, 0).applyQuaternion(coin.turn).y)).toBeGreaterThan(0.9999);
      expect(coin.top).toBeCloseTo(ground + COIN.thickness * coin.size, 4);
    }
  });

  it('falls on beside the table, and comes down when what it lies on is taken away', () => {
    const coin = new Coin();
    coin.toss(new Vector3(), randomFrom(5));
    for (let i = 0; i < 90; i++) coin.move(1 / 60, null);
    expect(coin.position.y).toBeLessThan(-2);

    coin.toss(new Vector3(), randomFrom(5));
    for (let i = 0; i < 120; i++) coin.move(1 / 60, 0.3);
    expect(bottom(coin)).toBeCloseTo(0.3, 4);
    for (let i = 0; i < 40; i++) coin.move(1 / 60, 0);
    expect(bottom(coin)).toBeCloseTo(0, 3);
  });
});
