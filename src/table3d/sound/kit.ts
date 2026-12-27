// The sounds of the cards at the 3D table: which there are, and the file they
// come in, src/table3d/sound/cards.pack. No DOM here: scripts/sounds writes the
// pack with node (writeKit).
//
//   'SND1' | length N of the JSON, uint32 little endian | N bytes of JSON | the clips
//   JSON: { made, rate, sounds: { [key]: [[offset, samples, at], ...] } }
//
// A key is a name ('flick') or, for what depends on it, name and surface
// ('land.cloth'); its list has the variants. Offsets count from the first byte
// after the JSON; the clips are mono ADPCM (adpcm.ts). `at` is the second in
// the clip that belongs to the contact one sees: 0 for nearly all of them, and
// for 'square' the tap on the table, if something is heard before it.

import type { ClothId } from '../contract';
import { clipBytes, decodeClip, encodeClip } from './adpcm';

/** What the cards fall on. */
export type Surface = 'cloth' | 'wood' | 'stone';

export type SoundName =
  | 'flick'    // a card leaves the deck or a hand: a short dry paper flick
  | 'land'     // a card comes to lie flat on the table (per Surface)
  | 'smack'    // a card snapped down hard on the table (per Surface)
  | 'join'     // a card slips into a fan of cards or out of it: paper on paper, very soft
  | 'rub'      // LOOPABLE friction of paper over the surface, about 1 s without a seam (per Surface); the engine shapes loudness and brightness with the speed of the card
  | 'packet'   // a small packet of cards drops on a pile: paper on paper with a little body
  | 'square'   // the whole deck is pushed together and tapped on the table
  | 'coin'     // one coin hits the table and rings briefly
  | 'broom';   // one stroke of a straw broom

/** How many variants the pack has to have at least. */
export const VARIANTS: Record<SoundName, number> = {
  flick: 4, land: 4, smack: 3, join: 3, rub: 1, packet: 3, square: 3, coin: 3, broom: 3,
};
export const SOUND_NAMES = Object.keys(VARIANTS) as SoundName[];
/** These sound different on another surface. */
export const ON_SURFACE: ReadonlySet<SoundName> = new Set<SoundName>(['land', 'smack', 'rub']);

/**
 * What each cloth is to a falling card. Every table has one, felt or woven
 * cotton, lying on wood: so far the pack needs only the sounds for 'cloth'.
 * Another surface that is not in it sounds like that.
 */
export const SURFACE: Record<ClothId, Surface> = {
  green: 'cloth', wine: 'cloth', night: 'cloth', redCheck: 'cloth', blueCheck: 'cloth', lemon: 'cloth',
};

/** Samples per second. */
export const RATE = 44100;
/** The most a pack may weigh: it is loaded with every table. */
export const MOST_BYTES = 300_000;

export interface Clip {
  samples: Float32Array;
  /** Second in it that belongs to the contact one sees. */
  at: number;
}

export interface Kit {
  /** What made the sounds; 'placeholder' for noise that only serves to try things out. */
  made: string;
  /** How many variants there are of each sound, by its key. */
  variants: ReadonlyMap<string, number>;
  /** One of them, decoded: a millisecond or less for a second of sound. */
  clip(key: string, variant: number): Clip;
}

export const keyOf = (name: SoundName, surface: Surface): string => (ON_SURFACE.has(name) ? `${name}.${surface}` : name);

type Entry = readonly [offset: number, samples: number, at: number];

const MAGIC = 'SND1';
const HEAD = 8;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function readEntry(value: unknown, room: number): Entry {
  if (Array.isArray(value) && value.length === 3) {
    const [offset, samples, at] = value as unknown[];
    if (
      Number.isInteger(offset) && Number.isInteger(samples) && typeof at === 'number' && at >= 0 &&
      (offset as number) >= 0 && (samples as number) > 0 && (offset as number) + clipBytes(samples as number) <= room
    ) return [offset as number, samples as number, at];
  }
  throw new Error('card sounds: damaged list');
}

/** Throws on anything that is not a pack, e.g. an HTML page a server sent with status 200. */
export function readKit(data: ArrayBuffer): Kit {
  if (data.byteLength < HEAD || String.fromCharCode(...new Uint8Array(data, 0, 4)) !== MAGIC) throw new Error('these are not card sounds');
  const start = HEAD + new DataView(data).getUint32(4, true);
  if (start > data.byteLength) throw new Error('card sounds: cut off');
  const head: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(data, HEAD, start - HEAD)));
  if (!isObject(head) || !isObject(head.sounds) || typeof head.made !== 'string' || head.rate !== RATE) throw new Error('card sounds: no list');
  const sounds = new Map(Object.entries(head.sounds).map(([key, list]) => {
    if (!Array.isArray(list)) throw new Error('card sounds: damaged list');
    return [key, list.map((entry) => readEntry(entry, data.byteLength - start))];
  }));
  return {
    made: head.made,
    variants: new Map([...sounds].map(([key, list]) => [key, list.length])),
    clip: (key, variant) => {
      const [offset, length, at] = sounds.get(key)![variant];
      const samples = new Float32Array(length);
      decodeClip(new Uint8Array(data, start + offset, clipBytes(length)), samples);
      return { samples, at };
    },
  };
}

/**
 * The pack with these sounds in it, the variants of each under its key
 * (keyOf). Samples between -1 and 1 at RATE. Bring every clip near full scale
 * (a peak of about 0.9): how loud each name is at the table is the engine's
 * business (LEVEL in CardSounds.ts), so only the variants of one name have to
 * be as loud as each other.
 */
export function writeKit(made: string, sounds: Readonly<Record<string, readonly Clip[]>>): Uint8Array {
  const list: Record<string, Entry[]> = {};
  const coded: Uint8Array[] = [];
  let offset = 0;
  for (const [key, clips] of Object.entries(sounds)) {
    list[key] = clips.map(({ samples, at }) => {
      const bytes = encodeClip(samples);
      coded.push(bytes);
      const entry: Entry = [offset, samples.length, at];
      offset += bytes.length;
      return entry;
    });
  }
  const head = new TextEncoder().encode(JSON.stringify({ made, rate: RATE, sounds: list }));
  const start = HEAD + head.length;
  const pack = new Uint8Array(start + offset);
  for (let i = 0; i < MAGIC.length; i++) pack[i] = MAGIC.charCodeAt(i);
  new DataView(pack.buffer).setUint32(4, head.length, true);
  pack.set(head, HEAD);
  let to = start;
  for (const bytes of coded) {
    pack.set(bytes, to);
    to += bytes.length;
  }
  return pack;
}
