// The coins of a sette bello come down among the cards: on a stack or beside
// it, but never inside, whatever the size of its cards.

import { type InstancedMesh, Matrix4, Points, Vector3 } from 'three';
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

describe('what is heard of them', () => {
  const listen = () => {
    const effects = new Effects();
    const heard: Array<{ name: string; at: number; x: number; toX?: number; loud: number }> = [];
    let time = 0;
    effects.sounds = {
      ahead: 0,
      play: (name, { x }, { loud = 1, in: left = 0, toX } = {}) => {
        heard.push({ name, at: time + left, x, toX, loud });
        return null;
      },
    };
    const run = (seconds: number) => {
      for (let left = seconds; left > 0; left -= 1 / 60) {
        time += 1 / 60;
        effects.tick(1 / 60);
      }
    };
    return { effects, heard, run };
  };

  it('is a few of the coins, when they strike, and not all of them at once', () => {
    const { effects, heard, run } = listen();
    effects.coinBurst(new Vector3());
    // They are still in the air
    run(0.4);
    expect(heard).toHaveLength(0);
    run(2.6);
    expect(heard.length).toBeGreaterThan(3);
    expect(heard.length).toBeLessThanOrEqual(6);
    expect(heard.every(({ name }) => name === 'coin')).toBe(true);
    heard.slice(1).forEach(({ at }, i) => expect(at - heard[i].at).toBeGreaterThan(0.05));
    // The next burst rings as well
    effects.coinBurst(new Vector3());
    run(3);
    expect(heard.length).toBeGreaterThan(7);
    effects.dispose();
  });

  it.each([['human', -1], ['cpu', 1]] as const)('is one stroke of the broom, from where it comes (%s)', (seat, side) => {
    const { effects, heard, run } = listen();
    effects.scopa(seat);
    run(0.1);
    expect(heard).toHaveLength(0);
    run(2);
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ name: 'broom', at: expect.closeTo(0.18, 1) });
    expect(Math.sign(heard[0].x)).toBe(side);
    effects.dispose();
  });

  it('is the same stroke and two coins at the same moments where nothing flies about', () => {
    const seen = listen(), unseen = listen();
    for (const seat of ['human', 'cpu'] as const) {
      seen.effects.scopa(seat);
      unseen.effects.hearScopa(seat);
      seen.run(2);
      unseen.run(2);
    }
    expect(unseen.heard).toHaveLength(2);
    unseen.heard.forEach(({ at, ...stroke }, i) => {
      expect(stroke).toEqual({ ...stroke, name: 'broom', x: seen.heard[i].x, toX: seen.heard[i].toX });
      expect(Math.abs(at - seen.heard[i].at)).toBeLessThan(0.02);
    });
    const coins = listen(), two = listen();
    coins.effects.coinBurst(new Vector3());
    two.effects.hearCoins(new Vector3());
    coins.run(3);
    expect(two.heard.map(({ name }) => name)).toEqual(['coin', 'coin']);
    expect(Math.abs(two.heard[0].at - coins.heard[0].at)).toBeLessThan(0.15);
    expect(two.heard[1].at).toBeLessThan(coins.heard[coins.heard.length - 1].at);
    // Nothing of it is to be seen
    unseen.effects.object.children.concat(two.effects.object.children).forEach(({ visible }) => expect(visible).toBe(false));
    for (const { effects } of [seen, unseen, coins, two]) effects.dispose();
  });
});

describe('the dust of a scopa', () => {
  /** So many grains hang over the table, at the most, while the broom sweeps with so many pictures a second. */
  const raised = (rate: number, sparse = false) => {
    const effects = new Effects();
    effects.sparse = sparse;
    const dust = effects.object.children.find((part) => part instanceof Points) as Points;
    effects.scopa('human');
    let most = 0;
    for (let time = 0; time < 6; time += 1 / rate) {
      effects.tick(1 / rate);
      const glow = [...(dust.geometry.getAttribute('glow').array as Float32Array)];
      most = Math.max(most, glow.filter((grain) => grain > 0).length);
      expect(effects.isBusy).toBe(time < 1.3 || dust.visible);
    }
    expect(effects.isBusy).toBe(false);
    effects.dispose();
    return most;
  };

  it('is as much with few pictures a second as with many, and half of it where that is too much', () => {
    const [many, few, half] = [raised(90), raised(30), raised(45, true)];
    expect(many).toBeGreaterThan(120);
    expect(Math.abs(few / many - 1)).toBeLessThan(0.1);
    expect(half / many).toBeGreaterThan(0.4);
    expect(half / many).toBeLessThan(0.6);
  });
});
