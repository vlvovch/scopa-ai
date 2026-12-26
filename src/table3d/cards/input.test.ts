import { PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_H } from '../space';
import { framingFor } from '../stage/framing';
import { CardInput, DragMotion, fingerPlays, type Hit, type InputTarget, type PointerRay } from './input';
import { Pose } from './motion';

const CARD: Hit = { kind: 'hand', id: 'cups-4' };

describe('CardInput', () => {
  let listeners: Record<string, (event: unknown) => void>;
  let under: Hit | null;
  let target: { [K in keyof InputTarget]: ReturnType<typeof vi.fn> };
  let input: CardInput;
  const canvas = {
    style: {} as CSSStyleDeclaration,
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      listeners[type] = fn;
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
  } as unknown as HTMLCanvasElement;
  const send = (type: string, x = 50, pointer: { pointerId?: number; pointerType?: string } = {}) =>
    listeners[type]({
      pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: 50, timeStamp: 0, isTrusted: false, ...pointer,
    });

  beforeEach(() => {
    listeners = {};
    under = null;
    target = {
      pick: vi.fn(() => under), canDrag: vi.fn(() => true), canTap: vi.fn(() => true),
      hover: vi.fn(), tap: vi.fn(), dragStart: vi.fn(), dragMove: vi.fn(), dragEnd: vi.fn(),
    };
    input = new CardInput(canvas, new PerspectiveCamera(), target);
  });

  it('takes a click on a card after a press on the cloth was released elsewhere', () => {
    send('pointerdown');
    // No pointerup: the button of the overlay got it
    under = CARD;
    send('pointerdown');
    send('pointerup');
    expect(target.tap).toHaveBeenCalledExactlyOnceWith(CARD, false);
  });

  it('returns the dragged card when the canvas leaves the page, and hears the next finger', () => {
    under = CARD;
    send('pointerdown', 50, { pointerId: 7, pointerType: 'touch' });
    send('pointermove', 80, { pointerId: 7, pointerType: 'touch' });
    expect(target.dragStart).toHaveBeenCalledOnce();
    input.cancel();
    expect(target.dragEnd).toHaveBeenCalledExactlyOnceWith(expect.anything(), true);
    expect(target.hover).toHaveBeenLastCalledWith(null, null);

    send('pointerdown', 50, { pointerId: 8, pointerType: 'touch' });
    send('pointerup', 50, { pointerId: 8, pointerType: 'touch' });
    expect(target.tap).toHaveBeenCalledOnce();
  });

  it('begins a drag where the finger touched down, however far away the first movement is', () => {
    const seen: [string, number][] = [];
    target.dragStart.mockImplementation((_, from: PointerRay) => seen.push(['start', from.x]));
    target.dragMove.mockImplementation((ray: PointerRay) => seen.push(['move', ray.x]));
    under = CARD;
    const finger = { pointerType: 'touch' };
    send('pointerdown', 50, finger);
    send('pointermove', 90, finger);
    expect(seen).toEqual([['start', 0.5], ['move', 0.9]]);
  });

  it('is not disturbed by a second finger', () => {
    under = CARD;
    const first = { pointerId: 1, pointerType: 'touch' };
    const second = { pointerId: 2, pointerType: 'touch' };
    send('pointerdown', 50, first);
    send('pointermove', 80, first);
    target.dragMove.mockClear();
    send('pointerdown', 10, second);
    send('pointermove', 30, second);
    send('pointerup', 30, second);
    send('pointercancel', 30, second);
    expect(target.dragMove).not.toHaveBeenCalled();
    expect(target.dragEnd).not.toHaveBeenCalled();
    send('pointerup', 80, first);
    expect(target.dragEnd).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ x: 0.8 }), false);
  });

  it('takes the card back when the phone turns the movement into its own gesture', () => {
    under = CARD;
    const finger = { pointerType: 'touch' };
    send('pointerdown', 50, finger);
    send('pointermove', 90, finger);
    // Such an event has no place
    send('pointercancel', 0, finger);
    expect(target.dragEnd).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ x: 0.9 }), true);
  });
});

/** A finger's way: the touch-down, then where it is after so many ms (CSS pixels to the right and up). */
const way = (...points: [ms: number, right: number, up: number][]) =>
  [{ x: 200, y: 700, time: 1000 }, ...points.map(([ms, right, up]) => ({ x: 200 + right, y: 700 - up, time: 1000 + ms }))];

describe.each([['upright phone', 844], ['small upright phone', 740], ['phone on its side', 390]])('fingerPlays, %s', (_, height) => {
  const enough = Math.max(40, 0.08 * height);
  /** Lets go `later` ms after the last movement. */
  const plays = (points: Parameters<typeof way>, later = 10) =>
    fingerPlays(way(...points), 1000 + points[points.length - 1][0] + later, height);

  it('plays a flick, in however few events it comes', () => {
    expect(plays([[16, 0, 60]])).toBe(true);
    expect(plays([[80, 0, 60]])).toBe(true);
    expect(plays([[16, 5, 30], [32, 10, 60]])).toBe(true);
    expect(plays([[16, 0, 12], [32, 0, 24], [48, 0, 36], [64, 0, 50]])).toBe(true);
  });

  it('plays a flick after a long rest on the card', () => {
    expect(plays([[1500, 0, 60]])).toBe(true);
  });

  it('plays a slow drag from its full height on', () => {
    expect(plays([[400, 0, enough / 2], [800, 0, enough + 1]], 500)).toBe(true);
    expect(plays([[400, 0, enough / 2], [800, 0, enough - 2]], 500)).toBe(false);
  });

  it('does not play a slip, not even a sudden one', () => {
    for (const [right, up] of [[13, 0], [-8, 9], [4, -13], [0, 25]]) expect(plays([[8, right, up]])).toBe(false);
  });

  it('does not play a card that is put back', () => {
    expect(plays([[200, 0, 150], [600, 10, 300], [1000, 0, 120], [1300, 0, 0]])).toBe(false);
    // Not quite where it was, and quickly
    expect(plays([[200, 0, 300], [260, 10, 160], [320, 15, 30]])).toBe(false);
  });

  it('does not play a flick down or to the side', () => {
    expect(plays([[16, 0, -90]])).toBe(false);
    expect(plays([[16, 120, 0]])).toBe(false);
    expect(plays([[16, -120, 30]])).toBe(false);
  });
});

it('tells a throw from a finger that has come to rest', () => {
  const thrown = way([30, 0, 50]);
  expect(fingerPlays(thrown, 1040, 844)).toBe(true);
  expect(fingerPlays(thrown, 1200, 844)).toBe(false);
  // More to the side than up
  expect(fingerPlays(way([30, 60, 50]), 1040, 844)).toBe(false);
});

describe.each([['upright phone', 390, 844], ['phone on its side', 844, 390], ['wide window', 1280, 720]])('DragMotion, %s', (_, width, height) => {
  /** The middle hand card's centre. */
  const CENTRE = 0.88;
  const { position, target, fov } = framingFor(width / height);
  const camera = new PerspectiveCamera(fov, width / height);
  camera.position.fromArray(position);
  camera.lookAt(...target);
  camera.updateMatrixWorld(true);

  const ray = (y: number, time: number, touch: boolean): PointerRay =>
    ({ origin: new Vector3(), direction: new Vector3(), x: 0.5, y, touch, time });
  const take = (touch: boolean, from: number) => {
    const motion = new DragMotion(camera);
    motion.start(new Pose(), ray(from, 0, touch), 0.5, CENTRE, { width, height });
    return motion;
  };
  /** Takes a card at window height `from`, goes slowly to each of the others; whether a release would play it, each time. */
  const drag = (touch: boolean, from: number, ...to: number[]) => {
    const motion = take(touch, from);
    return to.map((y, i) => {
      motion.move(ray(y, 500 * (i + 1), touch));
      motion.move(ray(y, 500 * (i + 1) + 300, touch));
      return motion.overTable;
    });
  };

  it.each([0.78, 0.84, 0.9, 0.97])('plays a card that a finger took at %f once it has gone up, not when it is back', (from) => {
    expect(drag(true, from, from - 0.02, from - 0.11, 0.3, from - 0.02, from)).toEqual([false, true, true, false, false]);
  });

  it('plays with the mouse as soon as the card is out of the hand', () => {
    expect(drag(false, 0.8, 0.79, 0.6, 0.8)).toEqual([false, true, false]);
  });

  it.each([['finger', true], ['mouse', false]])('shows with the %s what a release would do', (__, touch) => {
    const motion = take(touch, 0.85);
    const pose = new Pose();
    const facing = camera.getWorldDirection(new Vector3()).negate();
    let time = 0;
    for (const y of [0.84, 0.82, 0.7, 0.6, 0.83, 0.55, 0.85]) {
      motion.move(ray(y, time += 500, touch));
      for (let i = 0; i < 60; i++) motion.update(1 / 60, 7.2, 0.5, pose);
      const normal = new Vector3(0, 0, 1).applyQuaternion(pose.quaternion);
      expect(normal.y > 0.88).toBe(motion.overTable);
      expect(normal.dot(facing) > 0.98).toBe(!motion.overTable);
      expect(pose.position.y < 0.9).toBe(motion.overTable);
    }
  });

  it.each([1, 1.75])('keeps the card and its halo off the cloth, on a table with cards of scale %f', (scale) => {
    const motion = take(true, 0.85);
    const pose = new Pose();
    motion.move(ray(0.55, 500, true));
    for (let i = 0; i < 120; i++) motion.update(1 / 60, 7.2, 0.5, pose, scale);
    expect(motion.overTable).toBe(true);
    // GLOW_REACH in cardMeshes.ts
    const edge = new Vector3(0, -(CARD_H / 2 + 0.42) * pose.scale, 0).applyQuaternion(pose.quaternion).add(pose.position);
    expect(edge.y).toBeGreaterThan(0.1);
  });

  it('holds the card up again when a throw was not let go', () => {
    const motion = take(true, 0.85);
    const pose = new Pose();
    // Less than a slow drag needs, where that is more
    const up = 41 / height;
    motion.move(ray(0.85 - up, 30, true));
    motion.update(1 / 60, 7.2, 0.5, pose);
    expect(motion.overTable).toBe(true);
    for (let i = 0; i < 10; i++) motion.update(1 / 60, 7.2, 0.5, pose);
    expect(motion.overTable).toBe(up >= 0.08);
  });
});
