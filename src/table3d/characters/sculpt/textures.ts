// Two small tiling textures for the surface material, computed once and
// shared by all characters: red and green hold the slope of a height map,
// blue the height, alpha a random value per thread (flecks in tweed).

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';
import { noise3, seededRandom } from './noise';
import { runAtOnce, runSliced } from './slices';

export interface SurfaceTextures {
  felt: DataTexture;
  weave: DataTexture;
}

const SIZE = 512;
const wrap = (i: number) => ((i % SIZE) + SIZE) % SIZE;

function toTexture(height: Float32Array, fleck: Float32Array | null, slope: number): DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const signed = (v: number) => 127.5 + 127.5 * Math.max(-1, Math.min(1, v * slope));
  for (let y = 0; y < SIZE; y++) {
    const row = y * SIZE, up = wrap(y + 1) * SIZE, down = wrap(y - 1) * SIZE;
    for (let x = 0; x < SIZE; x++) {
      const i = (row + x) * 4;
      data[i] = signed(height[row + wrap(x + 1)] - height[row + wrap(x - 1)]);
      data[i + 1] = signed(height[up + x] - height[down + x]);
      data[i + 2] = 255 * Math.min(1, Math.max(0, height[row + x]));
      data[i + 3] = 255 * (fleck ? fleck[row + x] : 1);
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Wool: thousands of short curled fibres lying across each other. */
function* feltTexture(): Generator<void, DataTexture> {
  const random = seededRandom(11);
  const height = new Float32Array(SIZE * SIZE).fill(0.35);
  for (let n = 0; n < 5200; n++) {
    if (n % 256 === 0) yield;
    let x = random() * SIZE, y = random() * SIZE;
    let angle = random() * Math.PI * 2;
    const curl = (random() - 0.5) * 0.12;
    const steps = 18 + random() * 34;
    const top = 0.35 + random() * 0.6;
    for (let s = 0; s < steps; s++) {
      const fade = Math.min(1, s / 6, (steps - s) / 6);
      const cx = Math.floor(x), cy = Math.floor(y);
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const at = wrap(cy + j) * SIZE + wrap(cx + i);
          const d2 = (cx + i + 0.5 - x) ** 2 + (cy + j + 0.5 - y) ** 2;
          const cover = Math.max(0, 1 - d2 / 2.2) * fade;
          height[at] += (top - height[at]) * cover * 0.8;
        }
      }
      angle += curl;
      x += Math.cos(angle);
      y += Math.sin(angle);
    }
  }
  yield;
  return toTexture(height, null, 1.6);
}

const THREADS = 32;
/** The twill changes direction every so many threads: herringbone. */
const STRIPE = 8;

/** Wool twill in herringbone, with uneven threads. */
function* weaveTexture(): Generator<void, DataTexture> {
  const height = new Float32Array(SIZE * SIZE);
  const fleck = new Float32Array(SIZE * SIZE);
  const random = seededRandom(5);
  const warpTone = Array.from({ length: THREADS }, () => random());
  const weftTone = Array.from({ length: THREADS }, () => random());
  const pitch = SIZE / THREADS;
  for (let y = 0; y < SIZE; y++) {
    if (y % 32 === 0) yield;
    const weft = Math.floor(y / pitch);
    const fy = y / pitch - weft - 0.5;
    for (let x = 0; x < SIZE; x++) {
      const warp = Math.floor(x / pitch);
      const fx = x / pitch - warp - 0.5;
      const lean = Math.floor(warp / STRIPE) % 2 === 0 ? warp : STRIPE - 1 - (warp % STRIPE);
      const step = (((weft + lean) % 4) + 4) % 4;
      const warpOnTop = step < 2;
      // Round threads that dip where they dive under the next one
      const across = warpOnTop ? fx : fy;
      const along = warpOnTop ? (step + fy + 0.5) / 2 : (((step - 2 + fy + 0.5) / 2) % 1);
      const round = Math.sqrt(Math.max(0, 1 - 3.2 * across * across));
      const arch = Math.sin(Math.PI * Math.min(1, Math.max(0, along)));
      const twist = warpOnTop ? (y * 0.55 + x) * 0.42 : (x * 0.55 + y) * 0.42;
      const hair = noise3(x * 0.35, y * 0.35, 3, 9) * 0.06;
      const i = y * SIZE + x;
      height[i] = 0.12 + 0.62 * round * (0.55 + 0.45 * arch) + 0.05 * Math.sin(twist) + hair;
      fleck[i] = warpOnTop ? 0.62 + 0.38 * warpTone[warp] : 0.4 * weftTone[weft];
    }
  }
  yield;
  return toTexture(height, fleck, 2.4);
}

function* bothTextures(): Generator<void, SurfaceTextures> {
  return { felt: yield* feltTexture(), weave: yield* weaveTexture() };
}

let shared: SurfaceTextures | null = null;
let users = 0;
let coming: Promise<void> | null = null;

/** Computes the textures in slices, so that the acquire() that follows costs nothing. */
export function prepareSurfaceTextures(): Promise<void> {
  if (shared) return Promise.resolve();
  coming ??= runSliced(bothTextures()).then((made) => {
    coming = null;
    if (!shared) shared = made;
  });
  return coming;
}

/** Every caller must release() once it no longer draws with them. */
export function acquireSurfaceTextures(): SurfaceTextures {
  shared ??= runAtOnce(bothTextures());
  users++;
  return shared;
}

export function releaseSurfaceTextures(): void {
  if (--users > 0 || !shared) return;
  shared.felt.dispose();
  shared.weave.dispose();
  shared = null;
}
