// The results of the sculpting workers as one block of bytes, and back, bit
// for bit.
//
//   uint32: 'SCU1' | bytes of JSON | the JSON, filled up to a multiple of
//   four | every array of every part, packed
//
// The JSON says how long the arrays are. A packed array is a mask, one bit for
// every 32-bit word, and then the words that are not zero. Almost all of a
// morph is zeros, and so is most of a part's weights if it hangs on one bone:
// 8 MB instead of 13 for a whole opponent. gzip would halve that once more, but
// every visit would then wait longer for the unzipping than for all the rest.

import type { SculptResult } from './job';

const MAGIC = 0x31554353;
const HEAD = 2;

interface PartHead {
  vertices: number;
  indices: number;
  skinned: boolean;
  morphs: string[];
  /** Vertices and indices of the form for the shadow. */
  shadow: [number, number] | null;
}

type Words = Uint32Array;
type Numbers = Float32Array | Uint32Array | Uint16Array | Uint8Array;

const wordsOf = (a: Numbers): Words => new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4);

/** The arrays of one part, always in this order. */
function arraysOf(r: SculptResult): Numbers[] {
  return [
    r.positions, r.normals, r.indices, r.colors, r.surfaceA, r.surfaceB,
    ...(r.skinIndex && r.skinWeight ? [r.skinIndex, r.skinWeight] : []),
    ...r.morphs.flatMap((m) => [m.positions, m.normals]),
    ...(r.shadow ? [r.shadow.positions, r.shadow.indices, r.shadow.skinIndex, r.shadow.skinWeight].filter((a) => a !== null) : []),
  ];
}

/** In steps (slices.ts): a game is on while this is done. */
export function* packResults(results: readonly SculptResult[]): Generator<void, ArrayBuffer> {
  const heads = results.map((r): PartHead => ({
    vertices: r.positions.length / 3,
    indices: r.indices.length,
    skinned: r.skinIndex !== null,
    morphs: r.morphs.map((m) => m.name),
    shadow: r.shadow && [r.shadow.positions.length / 3, r.shadow.indices.length],
  }));
  const json = new TextEncoder().encode(JSON.stringify(heads));
  const arrays = results.flatMap(arraysOf).map(wordsOf);
  const start = HEAD + Math.ceil(json.length / 4);
  const most = arrays.reduce((sum, a) => sum + a.length + Math.ceil(a.length / 32), start);
  const out = new Uint32Array(most);
  out[0] = MAGIC;
  out[1] = json.length;
  new Uint8Array(out.buffer).set(json, HEAD * 4);
  let at = start;
  for (const words of arrays) {
    const mask = at;
    at += Math.ceil(words.length / 32);
    for (let i = 0; i < words.length; i++) {
      if (words[i] === 0) continue;
      out[mask + (i >>> 5)] |= 1 << (i & 31);
      out[at++] = words[i];
    }
    yield;
  }
  return out.buffer.slice(0, at * 4);
}

/** Throws on anything that is not complete. */
export function unpackResults(data: ArrayBuffer): SculptResult[] {
  if (data.byteLength < HEAD * 4 || data.byteLength % 4) throw new Error('not a sculpture');
  const source = new Uint32Array(data);
  if (source[0] !== MAGIC) throw new Error('not a sculpture');
  const heads = JSON.parse(new TextDecoder().decode(new Uint8Array(data, HEAD * 4, source[1]))) as PartHead[];
  let at = HEAD + Math.ceil(source[1] / 4);
  const take = (length: number): ArrayBuffer => {
    const words = new Uint32Array(length);
    const masks = Math.ceil(length / 32);
    let from = at + masks;
    for (let m = 0; m < masks; m++) {
      const base = m * 32;
      for (let left = source[at + m]; left !== 0; left &= left - 1) {
        words[base + 31 - Math.clz32(left & -left)] = source[from++];
      }
    }
    at = from;
    return words.buffer;
  };
  const results = heads.map(({ vertices, indices, skinned, morphs, shadow }): SculptResult => ({
    positions: new Float32Array(take(vertices * 3)),
    normals: new Float32Array(take(vertices * 3)),
    indices: new Uint32Array(take(indices)),
    colors: new Uint16Array(take(vertices * 2)),
    surfaceA: new Uint8Array(take(vertices)),
    surfaceB: new Uint8Array(take(vertices)),
    skinIndex: skinned ? new Uint8Array(take(vertices)) : null,
    skinWeight: skinned ? new Float32Array(take(vertices * 4)) : null,
    morphs: morphs.map((name) => ({
      name, positions: new Float32Array(take(vertices * 3)), normals: new Float32Array(take(vertices * 3)),
    })),
    shadow: shadow && {
      positions: new Float32Array(take(shadow[0] * 3)),
      indices: new Uint32Array(take(shadow[1])),
      skinIndex: skinned ? new Uint8Array(take(shadow[0])) : null,
      skinWeight: skinned ? new Float32Array(take(shadow[0] * 4)) : null,
    },
  }));
  // A piece is missing or too much
  if (at !== source.length) throw new Error('not a whole sculpture');
  return results;
}
