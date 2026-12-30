// IMA ADPCM, four bits a sample: 22 kB for a second at 44.1 kHz. The card
// sounds are kept like that and not as MP3, which begins with a silence that
// every browser cuts off differently (a card would be heard late), has a seam
// in a loop, and cannot be played at all in the app's web view on a Mac.
//
//   a clip: first sample int16 little endian | step index uint8 | 0 | two samples a byte, the lower half first

export const STEPS: readonly number[] = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
  130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060,
  1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132,
  7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
];
export const FASTER: readonly number[] = [-1, -1, -1, -1, 2, 4, 6, 8];
const HEAD = 4;

const clampIndex = (index: number): number => Math.min(STEPS.length - 1, Math.max(0, index));
const clampSample = (sample: number): number => Math.min(32767, Math.max(-32768, sample));

/** What a code adds to the sample before it. */
function difference(step: number, code: number): number {
  const size = (step >> 3) + (code & 4 ? step : 0) + (code & 2 ? step >> 1 : 0) + (code & 1 ? step >> 2 : 0);
  return code & 8 ? -size : size;
}

/** Bytes that a clip of so many samples takes. */
export const clipBytes = (samples: number): number => HEAD + Math.ceil((samples - 1) / 2);

/** Writes the clip into `out` as samples between -1 and 1. */
export function decodeClip(bytes: Uint8Array, out: Float32Array): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sample = view.getInt16(0, true);
  let index = clampIndex(bytes[2]);
  out[0] = sample / 32768;
  for (let i = 1; i < out.length; i++) {
    const byte = bytes[HEAD + ((i - 1) >> 1)];
    const code = i & 1 ? byte & 15 : byte >> 4;
    sample = clampSample(sample + difference(STEPS[index], code));
    index = clampIndex(index + FASTER[code & 7]);
    out[i] = sample / 32768;
  }
}

/** For the build script (scripts/sounds) and the tests. */
export function encodeClip(samples: Float32Array): Uint8Array {
  const wanted = Int16Array.from(samples, (x) => clampSample(Math.round(x * 32768)));
  let best: { bytes: Uint8Array; error: number } | null = null;
  // The step it begins with decides how well the attack comes out: try them all
  for (let start = 0; start < STEPS.length; start += 4) {
    const coded = encodeFrom(wanted, start);
    if (!best || coded.error < best.error) best = coded;
  }
  return best!.bytes;
}

function encodeFrom(wanted: Int16Array, start: number): { bytes: Uint8Array; error: number } {
  const bytes = new Uint8Array(clipBytes(wanted.length));
  new DataView(bytes.buffer).setInt16(0, wanted[0], true);
  bytes[2] = start;
  let sample = wanted[0], index = start, error = 0;
  for (let i = 1; i < wanted.length; i++) {
    const step = STEPS[index];
    let code = 0, off = Infinity;
    for (let c = 0; c < 16; c++) {
      const miss = Math.abs(wanted[i] - clampSample(sample + difference(step, c)));
      if (miss < off) [code, off] = [c, miss];
    }
    sample = clampSample(sample + difference(step, code));
    index = clampIndex(index + FASTER[code & 7]);
    error += off * off;
    bytes[HEAD + ((i - 1) >> 1)] |= i & 1 ? code : code << 4;
  }
  return { bytes, error };
}
