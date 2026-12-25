import { describe, expect, it } from 'vitest';
import { bubbleHang, bubblePlace, LEAST_ROOM, type BubbleSide } from './bubblePlace';

const [WIDTH, HEIGHT, RADIUS] = [390, 844, 55];
const at = (x: number, side: 'left' | 'right' | null) => bubblePlace({ x, y: 120 }, RADIUS, WIDTH, HEIGHT, side);

describe('bubblePlace', () => {
  it('begins on the right of an upright head, and on the left of one that leans to its pile', () => {
    expect(at(195, null).side).toBe('right');
    // Sways a little
    expect(at(235, null).side).toBe('right');
    expect(at(330, null).side).toBe('left');
    expect(bubblePlace({ x: 640, y: 100 }, 90, 1280, 720, null).side).toBe('right');
  });

  it('stays readable inside the window wherever the head goes', () => {
    for (const side of ['left', 'right', null] as const) {
      for (let x = -20; x <= WIDTH + 20; x += 10) {
        const place = at(x, side);
        expect(place.room).toBeGreaterThanOrEqual(LEAST_ROOM);
        expect(place.side === 'left' ? place.x - place.room : place.x + place.room).toBe(place.side === 'left' ? 0 : WIDTH);
      }
    }
  });

  it('keeps its side while the head sways, and changes it once when the head comes too close', () => {
    for (const x of [175, 195, 215]) for (const side of ['left', 'right'] as const) expect(at(x, side).side).toBe(side);
    let side: BubbleSide = 'right';
    let changes = 0;
    for (const x of [195, 230, 260, 290, 320, 300, 260, 230, 195]) {
      const next: BubbleSide = at(x, side).side;
      if (next !== side) changes += 1;
      side = next;
    }
    expect([side, changes]).toEqual(['left', 1]);
  });
});

describe('bubbleHang', () => {
  const plate = { left: 8, right: 134, bottom: 115 };
  const buttons = { left: 262, right: 352, bottom: 50 };
  const corners = [plate, buttons];

  it('hangs beside the mouth, with the tail at its lower corner', () => {
    expect(bubbleHang(140, { left: 230, right: 350, height: 52 }, corners)).toEqual({ top: 102, tail: 33, tailUp: false });
  });

  it('makes way for the score and the buttons, and points up to the mouth', () => {
    const below = bubbleHang(108, { left: 8, right: 130, height: 52 }, corners);
    expect(below.top).toBeGreaterThan(plate.bottom);
    expect(below).toMatchObject({ tail: 1, tailUp: true });
    const tall = bubbleHang(108, { left: 230, right: 350, height: 110 }, corners);
    expect(tall.top).toBeGreaterThan(buttons.bottom);
    // Beside them there is nothing to avoid
    expect(bubbleHang(108, { left: 140, right: 255, height: 110 }, corners).top).toBe(12);
  });

  it('keeps the tail on the bubble', () => {
    for (let mouth = -40; mouth < 300; mouth += 7) {
      for (const height of [33, 52, 110]) {
        const { tail, top } = bubbleHang(mouth, { left: 8, right: 130, height }, corners);
        expect(top).toBeGreaterThan(0);
        expect(tail).toBeGreaterThanOrEqual(1);
        expect(tail).toBeLessThanOrEqual(height - 19);
      }
    }
  });
});
