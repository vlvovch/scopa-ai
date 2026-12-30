// The tones of a pack, made ready to be played.

import { Pace } from '../venues/kit/pace';
import { type MusicPack, RATE, type Tone } from './pack';

export interface ReadyTone {
  buffer: AudioBuffer;
  /** Seconds between which it goes round. */
  loop: readonly [from: number, to: number] | null;
  tau: number;
  gain: number;
}

/** How many samples on either side say what lies halfway between two. */
const REACH = 10;
/** Their shares: a short low-pass (Kaiser, 6). */
const TAPS = (() => {
  const bessel = (x: number) => {
    let sum = 1, term = 1;
    for (let k = 1; k < 20; k++) sum += term *= (x / (2 * k)) ** 2;
    return sum;
  };
  const sides = Array.from({ length: REACH }, (_, k) => {
    const x = k + 0.5;
    return (Math.sin(Math.PI * x) / (Math.PI * x)) * (bessel(6 * Math.sqrt(1 - (x / REACH) ** 2)) / bessel(6));
  });
  const sum = 0.5 + sides.reduce((a, b) => a + b);
  return { middle: 1 / sum, sides: sides.map((tap) => tap / sum) };
})();

/**
 * Twice as many samples: browsers draw straight lines between them, and that is
 * too little for a tone at half the rate. One with a loop ends where that does,
 * and a few samples later: the last step has to lead somewhere.
 */
export function doubled(x: Float32Array, loop: Tone['loop']): Float32Array {
  const [from, to] = loop ?? [0, x.length];
  const around = new Float32Array(to + 2 * REACH + 2);
  around.set(x.subarray(0, to), REACH);
  if (loop) {
    for (let i = 0; i < REACH + 2; i++) around[REACH + to + i] = x[from + (i % (to - from))];
    // One that goes round from its very beginning
    if (from === 0) around.set(x.subarray(to - REACH, to));
  }
  const out = new Float32Array(2 * to + (loop ? 3 : 0));
  for (let i = 0; i < out.length; i++) {
    const left = REACH + (i >> 1);
    if (i % 2 === 0) {
      out[i] = TAPS.middle * around[left];
      continue;
    }
    let sum = 0;
    for (let k = 0; k < REACH; k++) sum += TAPS.sides[k] * (around[left - k] + around[left + 1 + k]);
    out[i] = sum;
  }
  return out;
}

export async function readyTones(ctx: BaseAudioContext, music: MusicPack): Promise<ReadyTone[]> {
  const pace = new Pace();
  const ready: ReadyTone[] = [];
  for (const [i, { half, loop, tau, gain }] of music.tones.entries()) {
    const samples = half ? doubled(music.samples(i), loop) : music.samples(i);
    const buffer = ctx.createBuffer(1, samples.length, RATE);
    buffer.copyToChannel(samples, 0);
    const second = half ? RATE / 2 : RATE;
    ready.push({ buffer, loop: loop && [loop[0] / second, loop[1] / second], tau, gain });
    await pace.turn();
  }
  return ready;
}
