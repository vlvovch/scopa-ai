import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Gaze, softBlink, type EyeManner } from './Gaze';

const TEMPER = { curiosity: 1, blinkEvery: 3, headShare: 0.8 };
const HEAD = new Vector3(0, 3, 0.1);
const PLAYER = new Vector3(0, 8.6, 17);
const CARDS = new Vector3(1.5, 1.4, 1.8);
const MANNER: EyeManner = { splay: 5, darts: 1.5, stray: 3 };

/** Watches a figure for `sec` seconds; the head stays where it is. */
function watch(gaze: Gaze, sec: number, each: (gaze: Gaze) => void): void {
  for (let i = 0; i < sec * 60; i++) {
    gaze.update(1 / 60, 1, CARDS, null, HEAD);
    gaze.aim(1 / 60, 1, new Quaternion(), HEAD);
    each(gaze);
  }
}

const made = (manner: EyeManner | null) => {
  const gaze = new Gaze(TEMPER, 7, new Vector3(0.5, 0.07, 0.68));
  gaze.manner = manner;
  gaze.lookAt(PLAYER);
  return gaze;
};

const yaw = (eye: Quaternion) => {
  const forward = new Vector3(0, 0, 1).applyQuaternion(eye);
  return Math.atan2(forward.x, forward.z);
};

describe('Gaze', () => {
  it('keeps to the player for as long as it is told, without a manner of its own', () => {
    watch(made(null), 30, (gaze) => expect(gaze.target.distanceTo(PLAYER)).toBeLessThan(1e-6));
  });

  it('looks elsewhere now and then, and always comes back soon', () => {
    let away = 0, longest = 0, times = 0, since = 0;
    watch(made(MANNER), 60, (gaze) => {
      if (gaze.target.distanceTo(PLAYER) < 1e-6) {
        since = 0;
        return;
      }
      if (since === 0) times += 1;
      since += 1 / 60;
      away += 1 / 60;
      longest = Math.max(longest, since);
    });
    expect(times).toBeGreaterThan(8);
    expect(longest).toBeLessThan(0.85);
    expect(away / 60).toBeLessThan(0.25);
  });

  it('leaves such a look to the eyes: the head hardly turns', () => {
    let low = Infinity, high = -Infinity, eyes = 0;
    const gaze = made(MANNER);
    watch(gaze, 3, () => {});
    watch(gaze, 60, () => {
      low = Math.min(low, gaze.headPitch);
      high = Math.max(high, gaze.headPitch);
      eyes = Math.min(eyes, gaze.pitch);
    });
    expect(high - low).toBeLessThan(0.2);
    expect(eyes).toBeLessThan(-0.3);
  });

  it('never strays from something on the table that it is told to watch', () => {
    const gaze = made(MANNER);
    const card = new Vector3(1, 0, 4);
    gaze.lookAt(card);
    watch(gaze, 30, () => expect(gaze.target.distanceTo(card)).toBeLessThan(1e-6));
  });

  it('turns both eyes outwards by the same angle, so that they do not squint', () => {
    const plain = made(null), own = made({ ...MANNER, darts: 1, stray: 1e9 });
    let before = 0, after = 0;
    watch(plain, 6, (gaze) => (before = yaw(gaze.left) - yaw(gaze.right)));
    watch(own, 6, (gaze) => (after = yaw(gaze.left) - yaw(gaze.right)));
    expect(((after - before) * 180) / Math.PI).toBeCloseTo(2 * MANNER.splay, 1);
  });

  it('shuts the lids all the way and lets them up ever more slowly', () => {
    expect(softBlink(0)).toBe(0);
    expect(softBlink(0.08)).toBe(1);
    expect(softBlink(0.28)).toBe(0);
    const early = softBlink(0.1) - softBlink(0.14), late = softBlink(0.22) - softBlink(0.26);
    expect(early).toBeGreaterThan(2 * late);
  });

  it('opens the eyes between two blinks, and has them half shut for no longer than anybody', () => {
    let shut = 0, frames = 0;
    for (const seed of [7, 19, 42, 99]) {
      const gaze = new Gaze(TEMPER, seed, new Vector3(0.5, 0.07, 0.68));
      gaze.manner = MANNER;
      gaze.lookAt(PLAYER);
      let before = 0, falling = false;
      watch(gaze, 90, ({ blink }) => {
        // A lid that is on its way up goes all the way
        if (falling && blink > before) expect(before).toBeLessThan(0.02);
        falling = blink < before;
        before = blink;
        frames += 1;
        if (blink > 0.05) shut += 1;
      });
    }
    expect(shut / frames).toBeLessThan(0.13);
  });
});
