// Sculptures from earlier visits: what the workers have computed is kept in
// the browser (src/platform/computedCache.ts) and taken from there next time.
//
// - The name of a sculpture is a hash of everything it is made from: the jobs
//   (shapes, cell size, bones, morphs), where the parts sit, and the code that
//   computes them. So there is nothing to raise by hand when a figure or the
//   sculptor changes; what no longer fits is simply never asked for again.
// - In development nothing is kept: the code has no hash there, and nobody
//   shall look at yesterday's figure.
// - It is written after the table is up, in a quiet moment.

import { readComputed, touchComputed, writeComputed } from '../../../platform/computedCache';
import type { SculptJob, SculptResult } from './job';
import type { Vec3 } from './sdf';
import { packResults, unpackResults } from './pack';
import { runSliced } from './slices';

/** After the table is up: the cards are being dealt, and the opponent greets. */
const QUIET_MS = 4000;
/** Then in the first idle moment, or after this long in any case. */
const IDLE_MS = 5000;

/**
 * What stands for the code: the hash in the worker's file name, which follows
 * from all that is in the file. Null, and nothing is kept, if there is none.
 */
export function codeOf(workerUrl: string): string | null {
  if (!import.meta.env.PROD) return null;
  return /-([\w-]{8})\.js$/.exec(workerUrl)?.[1] ?? null;
}

const number = new Float64Array(1);
const bits = new Uint32Array(number.buffer);

/** Two runs of MurmurHash3's body with constants of their own, 64 bits together. */
class Digest {
  private a = 0x9747b28c;
  private b = 0x3c6ef372;

  word(value: number): void {
    let k = Math.imul(value, 0xcc9e2d51);
    k = Math.imul((k << 15) | (k >>> 17), 0x1b873593);
    this.a ^= k;
    this.a = (Math.imul((this.a << 13) | (this.a >>> 19), 5) + 0xe6546b64) | 0;
    k = Math.imul(value, 0x85ebca6b);
    k = Math.imul((k << 16) | (k >>> 16), 0xc2b2ae35);
    this.b ^= k;
    this.b = (Math.imul((this.b << 17) | (this.b >>> 15), 9) + 0x561ccd1b) | 0;
  }

  /** Plain data, as it is sent to a worker. Every bit of a number counts, and Infinity is not null. */
  add(value: unknown): void {
    if (typeof value === 'number') {
      number[0] = value;
      this.word(1);
      this.word(bits[0]);
      this.word(bits[1]);
    } else if (typeof value === 'string') {
      this.word(2);
      this.word(value.length);
      for (let i = 0; i < value.length; i++) this.word(value.charCodeAt(i));
    } else if (typeof value === 'boolean') {
      this.word(value ? 3 : 4);
    } else if (value === null || value === undefined) {
      this.word(value === null ? 5 : 6);
    } else if (Array.isArray(value)) {
      this.word(7);
      this.word(value.length);
      for (const item of value) this.add(item);
    } else if (typeof value === 'object') {
      this.word(8);
      for (const [key, item] of Object.entries(value)) {
        this.add(key);
        this.add(item);
      }
      this.word(9);
    } else {
      throw new Error(`a sculpture made from a ${typeof value}`);
    }
  }

  toString(): string {
    return [this.a, this.b].map((h) => {
      let x = h;
      x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
      x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
      return ((x ^ (x >>> 16)) >>> 0).toString(16).padStart(8, '0');
    }).join('');
  }
}

export function sculptureKey(jobs: readonly SculptJob[], origins: readonly Vec3[], code: string): string {
  const digest = new Digest();
  digest.add(jobs);
  digest.add(origins);
  return `sculpture.${code}.${digest}`;
}

/** Made or used since the last time the table was up. Null: it is kept already. */
const waiting = new Map<string, SculptResult[] | null>();

/** The sculpture of this name from an earlier visit, or null. */
export async function recallSculpture(key: string): Promise<SculptResult[] | null> {
  try {
    const data = await readComputed(key);
    const results = data && unpackResults(data);
    if (results) waiting.set(key, null);
    return results;
  } catch {
    // Damaged: made again, and written over
    return null;
  }
}

/** To be kept as soon as there is time. The arrays must not change any more. */
export function rememberSculpture(key: string, results: SculptResult[]): void {
  waiting.set(key, results);
}

export function forgetWaiting(): void {
  waiting.clear();
}

/** The table is up: now there is time to write down what was made for it. */
export function keepSculptures(): void {
  if (!waiting.size) return;
  const figures = [...waiting];
  waiting.clear();
  const write = async () => {
    for (const [key, results] of figures) {
      if (results) await writeComputed(key, await runSliced(packResults(results)));
      else await touchComputed(key);
    }
  };
  setTimeout(() => {
    // Safari has no requestIdleCallback
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => void write(), { timeout: IDLE_MS });
    else void write();
  }, QUIET_MS);
}
