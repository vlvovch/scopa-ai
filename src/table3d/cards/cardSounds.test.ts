// What the cards ask to be heard: every sound at the moment in which one sees
// what makes it, and none for what is not seen.

import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardValue, Suit, TableCard, TableSnapshot } from '../contract';
import type { PlayManner } from '../characters/Character';
import { framingFor } from '../stage/framing';
import type { Stage } from '../stage/Stage';
import type { Place, Touch } from '../sound/CardSounds';
import type { SoundName } from '../sound/kit';
import { moveMs, TURN_MS_3D } from '../timing';
import { CardTable } from './CardTable';
import type { PointerRay } from './input';
import { layoutFor, scopaPose } from './layout';
import type { Pose } from './motion';

const drawn = vi.hoisted(() => new Map<number, { at: Vector3; up: number }>());
vi.mock('./cardMeshes', () => ({
  CardMeshes: class {
    object = new Object3D();
    setDeck = () => Promise.resolve();
    write = (index: number, pose: Pose) => void drawn.set(index, { at: pose.position.clone(), up: new Vector3(0, 0, 1).applyQuaternion(pose.quaternion).y });
    flush = vi.fn();
    dispose = vi.fn();
  },
}));

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const cards = (ids: string) => ids.split(' ').filter(Boolean).map(card);

const HUMAN = cards('coins-7 cups-10 clubs-3');
const CPU = cards('swords-6 coins-4 cups-1');
const TABLE = cards('cups-3 swords-5 coins-2 clubs-9');
const NONE = { cards: [], scopaCards: [] };

const empty: TableSnapshot = {
  game: 'scopa', roundKey: 'r1', phase: 'dealing', dealStage: 'pause', dealer: 'cpu', turn: null, deckCount: 40, trump: null,
  hands: { human: [], cpu: [] }, handFaceUp: { human: true, cpu: false }, table: [], trick: null,
  piles: { human: NONE, cpu: NONE }, play: null, selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: false, thinking: null,
  scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};
const midGame: TableSnapshot = {
  ...empty, phase: 'playing', dealStage: null, turn: 'human', canAct: true, deckCount: 30, hands: { human: HUMAN, cpu: CPU }, table: TABLE,
};

const FRAME = 1 / 60;
const WIDTH = 1280, HEIGHT = 720;

interface Heard {
  name: SoundName;
  /** When it touches. */
  at: number;
  x: number;
  z: number;
  loud: number;
  silenced: boolean;
}

describe('the cards', () => {
  let table: CardTable;
  let time: number;
  let heard: Heard[];
  /** When the phone in the hand answers. */
  let felt: number[];
  /** Speed of the friction, frame by frame. */
  let rubbed: Array<{ at: number; speed: number }>;
  let manner: PlayManner;
  let ahead: number;
  /** Seconds of the square that come before the tap. */
  const BEFORE = 0.2;

  const run = (seconds: number) => {
    for (let left = seconds; left > 1e-6; left -= FRAME) table.tick(FRAME, (time += FRAME));
  };
  const names = (list: readonly Heard[] = heard) => list.map(({ name }) => name);
  const only = (...wanted: SoundName[]) => heard.filter(({ name }) => wanted.includes(name));
  const lying = () => [...drawn.values()].filter(({ up, at }) => up > 0.999 && at.y < 0.1);

  const make = (first: TableSnapshot, settled = 0.5) => {
    const { position, target, fov } = framingFor(WIDTH / HEIGHT);
    const camera = new PerspectiveCamera(fov, WIDTH / HEIGHT);
    camera.position.fromArray(position);
    camera.lookAt(...target);
    camera.updateMatrixWorld(true);
    const stage = {
      size: { width: WIDTH, height: HEIGHT, aspect: WIDTH / HEIGHT }, quality: 'low', camera,
      canvas: { style: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() },
      renderer: { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 } },
      onResize: () => () => {}, toScreen: () => null,
    };
    table = new CardTable({
      stage: stage as unknown as Stage, deck: 'napoletane', manner: () => manner, seed: () => 0.4,
      sounds: {
        get ahead() {
          return ahead;
        },
        before: (name) => (name === 'square' ? BEFORE : 0),
        play: (name, { x, z }: Place, { loud = 1, in: left = 0 }: Touch = {}) => {
          const one = { name, at: time + Math.max(0, left), x, z, loud, silenced: false };
          heard.push(one);
          return () => void (one.silenced = true);
        },
        rub: (_, speed) => void rubbed.push({ at: time, speed }),
      },
      felt: () => void felt.push(time),
    });
    table.update(first);
    run(settled);
    heard = [];
    rubbed = [];
    felt = [];
  };

  beforeEach(() => {
    drawn.clear();
    time = 0;
    heard = [];
    rubbed = [];
    manner = 'lay';
    ahead = 0;
  });

  describe('being dealt', () => {
    const dealt: TableSnapshot = { ...empty, dealStage: 'table', deckCount: 36, table: TABLE };
    const hands: TableSnapshot = { ...dealt, dealStage: 'hands', deckCount: 30, hands: { human: HUMAN, cpu: CPU } };

    it('leave the deck and land one after the other, each with a sound of its own', () => {
      make(empty);
      const begin = time;
      table.update(dealt);
      const landed: number[] = [];
      for (let left = 1.6; left > 0; left -= FRAME) {
        const before = lying().length;
        run(FRAME);
        for (let i = before; i < lying().length; i++) landed.push(time);
      }
      const flicks = only('flick'), lands = only('land');
      expect(names().sort()).toEqual([...Array(4).fill('flick'), ...Array(4).fill('land')]);
      expect(landed).toHaveLength(4);
      // Not before anything moves, and in the rhythm in which they are dealt
      expect(flicks[0].at).toBeGreaterThan(begin);
      const gaps = flicks.slice(1).map(({ at }, i) => at - flicks[i].at);
      for (const gap of gaps) expect(gap).toBeGreaterThan(0.1);
      // Within a frame of the one in which the card lies flat
      lands.forEach(({ at }, i) => expect(Math.abs(at - landed[i])).toBeLessThan(1.1 * FRAME));
      lands.forEach(({ at }, i) => expect(at - flicks[i].at).toBeCloseTo(0.5, 1));
      // From the deck, and then from where each comes to lie
      const { deck } = layoutFor(WIDTH / HEIGHT, 'scopa');
      for (const { x } of flicks) expect(x).toBeCloseTo(deck.cpu.x, 0);
      expect(new Set(lands.map(({ x, z }) => `${x.toFixed(1)} ${z.toFixed(1)}`)).size).toBe(4);
    });

    it('slip into the hands', () => {
      make(dealt, 2);
      table.update(hands);
      run(1.8);
      expect(only('flick')).toHaveLength(6);
      const joins = only('join');
      expect(joins).toHaveLength(6);
      expect(joins.filter(({ z }) => z < -2)).toHaveLength(3);
      expect(joins.filter(({ z }) => z > 2)).toHaveLength(3);
      expect(heard).toHaveLength(12);
    });

    it('ask a little earlier where the loudspeaker is late, for the same moment', () => {
      make(empty);
      ahead = 0.1;
      table.update(dealt);
      const from = time;
      run(1.6);
      const [land] = only('land');
      expect(only('land')).toHaveLength(4);
      // The way of the first card takes that long
      expect(land.at - from).toBeCloseTo(0.5, 1);
    });

    it('make no sound any more when they are called off on the way', () => {
      make(empty);
      table.update(dealt);
      run(0.35);
      const before = heard.length;
      expect(only('land')).toHaveLength(0);
      // Everything goes back to the deck, at once
      table.update({ ...empty, roundKey: 'r2' });
      run(2);
      expect(names(heard.slice(before))).not.toContain('land');
    });
  });

  it('are gathered into the deck for a new round, and the pack is squared with the last one', () => {
    const all = ['coins', 'cups', 'swords', 'clubs'].flatMap((suit) => Array.from({ length: 10 }, (_, i) => card(`${suit}-${i + 1}`)));
    make({ ...midGame, phase: 'roundEnd', deckCount: 0, hands: empty.hands, table: [], piles: { human: { cards: all.slice(0, 22), scopaCards: [] }, cpu: { cards: all.slice(22), scopaCards: [] } } });
    const from = time;
    table.update({ ...empty, roundKey: 'r2', dealer: 'human', dealStage: 'table', deckCount: 36, table: TABLE });
    run(2.4);
    const [square, ...others] = only('square');
    expect(others).toHaveLength(0);
    // From the deck, though its last card is dealt right away
    expect(square.x).toBeCloseTo(layoutFor(WIDTH / HEIGHT, 'scopa').deck.human.x, 0);
    // They are all there after half a second; the first one is dealt right after that
    expect(square.at - from).toBeCloseTo(0.5, 1);
    const dealt = only('flick').filter(({ at }) => at > from + 0.3);
    expect(dealt).toHaveLength(4);
    expect(dealt[0].at).toBeGreaterThan(square.at);
    // Forty cards, and no rattling
    expect(heard.filter(({ at }) => at < square.at).length).toBeLessThanOrEqual(3);
    expect(only('land')).toHaveLength(4);
  });

  it('take back a sound that has been asked for early when they do not get there', () => {
    make({ ...midGame, hands: { human: HUMAN.slice(1), cpu: CPU } });
    ahead = 0.15;
    table.update(midGame);
    for (let left = 1; left > 0 && only('join').length === 0; left -= FRAME) run(FRAME);
    const [join] = only('join');
    expect(join.at).toBeGreaterThan(time + 0.1);
    // The player takes the card out of the air
    table.dragStart({ kind: 'hand', id: HUMAN[0].id }, { origin: new Vector3(0, 9, 10), direction: new Vector3(0, -0.7, -0.7).normalize(), x: 0.5, y: 0.9, touch: false, time: 0 });
    expect(join.silenced).toBe(true);
  });

  describe('played by the player', () => {
    const placed: TableSnapshot = { ...midGame, canAct: false, hands: { human: HUMAN.slice(1), cpu: CPU }, table: [...TABLE, HUMAN[0]] };

    it('are heard when they lie on the table', () => {
      make(midGame);
      const before = lying().length;
      table.update(placed);
      while (lying().length <= before && time < 5) run(FRAME);
      const flat = time;
      run(1);
      expect(only('land')).toHaveLength(1);
      expect(Math.abs(only('land')[0].at - flat)).toBeLessThan(1.1 * FRAME);
      expect(names()).toEqual(['join', 'land']);
      expect(felt).toHaveLength(1);
      expect(Math.abs(felt[0] - flat)).toBeLessThan(1.1 * FRAME);
    });

    it('are heard as they come out of the hand, and land where they are let go', () => {
      make(midGame);
      const ray = (y: number): PointerRay => ({ origin: new Vector3(0, 9, 10), direction: new Vector3(0, -0.7, -0.7).normalize(), x: 0.5, y, touch: false, time: time * 1000 });
      table.dragStart({ kind: 'hand', id: HUMAN[0].id }, ray(0.9));
      expect(names()).toEqual(['join']);
      run(0.1);
      table.dragMove(ray(0.5));
      run(0.3);
      table.setActions({ onHandCardDrop: (_, over) => over && table.update(placed) });
      table.dragEnd(ray(0.5), false);
      run(1);
      expect(names()).toEqual(['join', 'land']);
    });

    it('slip back into the hand when they are not played', () => {
      make(midGame);
      const ray: PointerRay = { origin: new Vector3(0, 9, 10), direction: new Vector3(0, -0.7, -0.7).normalize(), x: 0.5, y: 0.9, touch: false, time: 0 };
      table.dragStart({ kind: 'hand', id: HUMAN[0].id }, ray);
      run(0.2);
      table.dragEnd(ray, true);
      run(1);
      expect(names()).toEqual(['join', 'join']);
      expect(felt).toEqual([]);
    });

    it.each([['at once', true], ['when the game has not taken them', false]])('are heard as they get back there, however far that is (%s)', (_, cancelled) => {
      make(midGame);
      const home = new Map([...drawn].map(([index, { at }]) => [index, at]));
      const away = () => Math.max(...[...drawn].map(([index, { at }]) => at.distanceTo(home.get(index)!)));
      const ray = (y: number): PointerRay => ({ origin: new Vector3(0, 9, 10), direction: new Vector3(0, -0.7, -0.7).normalize(), x: 0.5, y, touch: false, time: time * 1000 });
      table.dragStart({ kind: 'hand', id: HUMAN[0].id }, ray(0.9));
      table.dragMove(ray(0.6));
      run(0.5);
      expect(away()).toBeGreaterThan(3);
      heard = [];
      table.dragEnd(ray(0.6), cancelled);
      while (heard.length === 0 && time < 5) run(FRAME);
      expect(names()).toEqual(['join']);
      expect(away()).toBeLessThan(0.21);
      expect(away()).toBeGreaterThan(0.1);
      run(1);
      expect(heard).toHaveLength(1);
    });
  });

  describe('played by the opponent', () => {
    const reveal = (): TableSnapshot => ({ ...midGame, canAct: false, turn: 'cpu', play: { seat: 'cpu', card: CPU[1], captured: [], phase: 'reveal' } });
    const play = () => {
      make({ ...midGame, canAct: false, turn: 'cpu' });
      const pinch = new Object3D();
      let clock = Infinity;
      table.setOpponent({
        fanAnchor: new Object3D(), pinchAnchor: pinch, setHandCount: vi.fn(), collect: vi.fn(),
        // Down by about two thirds of the time, and then on over the cloth
        playCard: () => void (clock = 0),
      });
      const [from] = [time];
      table.update(reveal());
      for (let left = 2.2; left > 0; left -= FRAME) {
        clock += FRAME;
        pinch.position.set(-2 + 1.5 * clock, Math.max(0.02, 2 - 3 * clock), -2);
        pinch.rotation.set(-Math.PI / 2, 0, 0);
        run(FRAME);
      }
      return { from, sec: (TURN_MS_3D.reveal + moveMs()) / 1000 };
    };

    it('come out of the fan and are laid down softly', () => {
      const { from, sec } = play();
      expect(names()).toEqual(['join', 'land']);
      expect(heard[0].at).toBeGreaterThan(from + 0.1);
      expect(heard[1].at - from).toBeLessThan(sec);
      expect(heard[1].at - from).toBeGreaterThan(0.6 * sec);
      expect(heard[1].loud).toBeLessThan(0.8);
    });

    it('are pushed over the cloth and heard all the way', () => {
      manner = 'slide';
      play();
      const [, land] = heard;
      expect(names()).toEqual(['join', 'land']);
      const moving = rubbed.filter(({ speed }) => speed > 0);
      expect(moving.length).toBeGreaterThan(10);
      expect(moving[0].at).toBeGreaterThanOrEqual(land.at);
      // As fast as the hand goes
      expect(moving[5].speed).toBeCloseTo(1.5, 0);
      expect(rubbed[rubbed.length - 1].speed).toBe(0);
    });

    it('fly out of the fingers when they are thrown', () => {
      manner = 'toss';
      play();
      expect(names()).toEqual(['join', 'flick', 'land']);
    });

    it('come down with a smack', () => {
      manner = 'snap';
      play();
      expect(names()).toEqual(['join', 'smack']);
    });
  });

  describe('being taken', () => {
    const capture = (taken: TableCard[], scopa = false): TableSnapshot => ({
      ...midGame, canAct: false, hands: { human: HUMAN.slice(1), cpu: CPU }, table: TABLE.filter((one) => !taken.includes(one)),
      play: { seat: 'human', card: HUMAN[0], captured: taken, phase: 'capturing' },
      piles: { human: { cards: [HUMAN[0], ...taken], scopaCards: scopa ? [HUMAN[0]] : [] }, cpu: NONE },
    });
    const take = (taken: TableCard[], scopa = false) => {
      make(midGame);
      table.update({ ...midGame, canAct: false, play: { seat: 'human', card: HUMAN[0], captured: taken, phase: 'moving' } });
      run(TURN_MS_3D.playerMove / 1000);
      expect(names()).toEqual(['join', 'land']);
      heard = [];
      rubbed = [];
      table.update(capture(taken, scopa));
      run(3);
      expect(felt).toHaveLength(1); // The card that takes, not those it takes along
    };
    const { pile } = layoutFor(WIDTH / HEIGHT, 'scopa');

    it.each([['before the card is down', 0.05], ['before it has set off', 0]])('are felt once also where the game is ahead of a slow phone (%s)', (_, sec) => {
      make(midGame);
      const taken = TABLE.slice(0, 1);
      if (sec > 0) {
        table.update({ ...midGame, canAct: false, play: { seat: 'human', card: HUMAN[0], captured: taken, phase: 'moving' } });
        run(sec);
        expect(felt).toEqual([]);
      }
      table.update(capture(taken));
      run(3);
      expect(felt).toHaveLength(1);
    });

    it('are drawn over the cloth as fast as one sees it, and drop on the pile', () => {
      take(TABLE.slice(0, 2));
      expect(names()).toEqual(['join', 'join', 'packet']);
      const packet = heard[2];
      expect(packet.x).toBeCloseTo(pile.human.x, 0);
      const moving = rubbed.filter(({ speed }) => speed > 1);
      expect(moving.length).toBeGreaterThan(8);
      // They leave the cloth before they are on the pile
      expect(moving[moving.length - 1].at).toBeLessThan(packet.at - 0.1);
      expect(rubbed[rubbed.length - 1].speed).toBe(0);
    });

    it('drop more heavily the more they are', () => {
      take(TABLE.slice(0, 1));
      const [light] = only('packet');
      take(TABLE);
      const [heavy] = only('packet');
      expect(heavy.loud).toBeGreaterThan(1.2 * light.loud);
    });

    it('leave the card of a scopa for the end: it is slapped down beside the pile, and one hears it being pushed in', () => {
      make({ ...midGame, canAct: false, play: { seat: 'human', card: HUMAN[0], captured: TABLE, phase: 'moving' } }, TURN_MS_3D.playerMove / 1000);
      table.update(capture(TABLE, true));
      const { x, z } = scopaPose(layoutFor(WIDTH / HEIGHT, 'scopa'), 'human', 0, 0, HUMAN[0].id);
      /** How far it still is from its place, while it lies flat on the cloth. */
      const beside: Array<{ at: number; far: number }> = [];
      for (let left = 3; left > 0; left -= FRAME) {
        run(FRAME);
        const flat = [...drawn.values()].find(({ up, at }) => up > 0.9999 && at.y < 0.05);
        if (flat && only('packet').length > 0) beside.push({ at: time, far: Math.hypot(flat.at.x - x, flat.at.z - z) });
      }
      expect(only('packet')).toHaveLength(1);
      const [slap, ...others] = only('smack');
      expect(others).toHaveLength(0);
      expect(slap).toBe(heard[heard.length - 1]);
      expect(slap.at).toBeGreaterThan(only('packet')[0].at + 0.3);
      expect(beside[0].far).toBeGreaterThan(0.5);
      expect(Math.abs(slap.at - beside[0].at)).toBeLessThan(2.1 * FRAME);
      const there = beside.find(({ far }) => far < 0.01)!.at;
      const pushed = rubbed.filter(({ at, speed }) => at > slap.at && speed > 1);
      expect(pushed.length).toBeGreaterThan(8);
      expect(pushed[pushed.length - 1].at).toBeLessThan(there + 1.1 * FRAME);
      expect(rubbed[rubbed.length - 1].speed).toBe(0);
    });

    it('are not heard any more when something else happens', () => {
      make(midGame);
      table.update(capture(TABLE.slice(0, 2)));
      run(0.6);
      const { length } = heard;
      table.update({ ...empty, roundKey: 'r2' });
      run(2);
      // Whatever comes now belongs to the deck
      const { deck } = layoutFor(WIDTH / HEIGHT, 'scopa');
      for (const { name, x } of heard.slice(length)) if (name !== 'flick') expect(x).toBeCloseTo(deck.cpu.x, 0);
      expect(rubbed[rubbed.length - 1].speed).toBe(0);
    });
  });

  it('turn up the trump, push it under the deck and are drawn after a trick', () => {
    const noTrick = { lead: null, follow: null, winner: null };
    const start: TableSnapshot = { ...empty, game: 'briscola', trick: noTrick };
    make(start);
    table.update({ ...start, dealStage: 'hands', deckCount: 34, trump: card('cups-7'), hands: { human: HUMAN, cpu: CPU } });
    run(3);
    expect(only('flick')).toHaveLength(7);
    expect(only('land')).toHaveLength(1);
    expect(only('packet')).toHaveLength(1);
    expect(rubbed.some(({ speed }) => speed > 1)).toBe(true);
    // Not while the deck still hangs over it
    expect(only('packet')[0].at).toBeGreaterThan(only('land')[0].at + 0.6);
  });

  describe('with the animations off', () => {
    it.each([
      ['a deal', midGame, 'land'],
      ['a card laid down', { ...midGame, hands: { human: HUMAN.slice(1), cpu: CPU }, table: [...TABLE, HUMAN[0]] }, 'land'],
      ['a capture', { ...midGame, hands: { human: HUMAN.slice(1), cpu: CPU }, table: [], piles: { human: { cards: [HUMAN[0], ...TABLE], scopaCards: [] }, cpu: NONE } }, 'packet'],
    ] as const)('make one modest sound for %s', (what, after, name) => {
      make(what === 'a deal' ? empty : midGame);
      table.setSpeed(0.02);
      table.update(after as TableSnapshot);
      run(1);
      expect(names()).toEqual([name]);
      expect(heard[0].loud).toBeLessThan(0.8);
    });

    it('make one for the whole move of a bot', () => {
      make(midGame);
      table.setSpeed(0.02);
      const play = { seat: 'cpu', card: CPU[0], captured: TABLE.slice(0, 1) } as const;
      const during = { ...midGame, canAct: false };
      table.update({ ...during, play: { ...play, captured: [...play.captured], phase: 'reveal' } });
      run(0.01);
      table.update({ ...during, play: { ...play, captured: [...play.captured], phase: 'moving' } });
      run(0.01);
      table.update({
        ...during, hands: { human: HUMAN, cpu: CPU.slice(1) }, table: TABLE.slice(1), play: { ...play, captured: [...play.captured], phase: 'capturing' },
        piles: { human: NONE, cpu: { cards: [CPU[0], TABLE[0]], scopaCards: [] } },
      });
      run(1);
      expect(names()).toEqual(['packet']);
    });
  });

  it('are silent when nobody sees them, and at a table that comes up in mid-game', () => {
    make(midGame);
    table.update({ ...midGame, hands: { human: HUMAN.slice(1), cpu: CPU }, table: [...TABLE, HUMAN[0]] }, true);
    run(1);
    expect(heard).toHaveLength(0);
    table.update({ ...midGame, roundKey: 'r7' });
    run(1);
    expect(heard).toHaveLength(0);
  });
});
