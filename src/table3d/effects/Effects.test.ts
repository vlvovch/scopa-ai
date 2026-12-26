// The coins of a sette bello come down among the cards: on a stack or beside
// it, but never inside, whatever the size of its cards.

import { type InstancedMesh, Matrix4, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Stack } from '../cards/CardTable';
import { CARD_H, CARD_W } from '../space';
import { COIN } from './Coin';
import { Effects } from './Effects';

// The face of a coin is painted on a canvas, which there is none of here
beforeAll(() => {
  const context = new Proxy({}, { get: () => () => {}, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
});
afterAll(() => void vi.unstubAllGlobals());

const HEIGHT = 0.5;
const PILE: Stack = { top: new Vector3(0.9, HEIGHT, -0.4), scale: 0.6 };

/** Where the coins of a few bursts beside a stack have come to rest. */
function rested(stack: Stack): Vector3[] {
  const effects = new Effects();
  effects.cards = { getStacks: () => [stack] };
  const coins = effects.object.children.find((part) => (part as InstancedMesh).count === 26) as InstancedMesh;
  const matrix = new Matrix4();
  const spots: Vector3[] = [];
  for (let burst = 0; burst < 40; burst++) {
    const angle = burst * 2.4;
    effects.coinBurst(stack.top.clone().add(new Vector3(1.3 * Math.cos(angle), 0, 1.3 * Math.sin(angle))));
    for (let time = 0; time < 2.4; time += 1 / 60) effects.tick(1 / 60);
    for (let i = 0; i < 26; i++) {
      coins.getMatrixAt(i, matrix);
      spots.push(new Vector3().setFromMatrixPosition(matrix));
    }
  }
  effects.dispose();
  return spots;
}

describe.each([['a stack', CARD_W, CARD_H, PILE], ['the card of a scopa', CARD_H, CARD_W, { ...PILE, across: true }]])('coins and %s', (_, width, height, stack) => {
  let spots: Vector3[];
  /** How far beyond its edge a coin lies, sideways and lengthwise; below 0 = over it. */
  const beyond = ({ x, z }: Vector3) => Math.max(Math.abs(x - stack.top.x) - (width * stack.scale) / 2, Math.abs(z - stack.top.z) - (height * stack.scale) / 2);

  beforeAll(() => {
    spots = rested(stack);
  });

  it('lie on it, or beside it', () => {
    const over = spots.filter((spot) => beyond(spot) < 0);
    expect(over.length).toBeGreaterThan(10);
    for (const { y } of over) expect(y).toBeGreaterThan(HEIGHT);
    for (const spot of spots) if (spot.y < HEIGHT) expect(beyond(spot)).toBeGreaterThan(0.75 * COIN.radius);
  });

  it('come close to it on every side: they keep no distance from where a larger card would end', () => {
    const { top, scale } = stack;
    const low = spots.filter(({ y }) => y < HEIGHT);
    const sides = [
      low.filter(({ z }) => Math.abs(z - top.z) < (height * scale) / 2).map(({ x }) => Math.abs(x - top.x) - (width * scale) / 2),
      low.filter(({ x }) => Math.abs(x - top.x) < (width * scale) / 2).map(({ z }) => Math.abs(z - top.z) - (height * scale) / 2),
    ];
    for (const distances of sides) expect(Math.min(...distances)).toBeLessThan(1.25 * COIN.radius);
  });
});
