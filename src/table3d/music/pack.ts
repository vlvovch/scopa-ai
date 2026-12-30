// The music of one opponent: the tones of its instruments, and pages of music
// that were worked out beforehand (scripts/music), in one file.
//
//   'MUS1' | length N of the JSON, uint32 little endian | N bytes of JSON | the tones | the notes
//   JSON: { persona, made, rate, echo, parts, manners, tones, pages }
//
// Offsets count from the first byte after the JSON. The tones are mono ADPCM
// (sound/adpcm.ts), those that have nothing above 7 kHz at half the rate. A
// note of a page takes 11 bytes, and a few more if something happens to it:
//
//   uint16 half ms since the note before | uint16 ms it is held | uint8 tone | uint8 manner | int16 cents |
//   uint8 loudness (-0.2 dB) | uint8 low-pass (100 Hz, 32 steps an octave) | uint8 what follows:
//     1: uint16 ms until it is stopped, uint8 ms in which it fades
//     2: uint8 count, then for each point uint16 ms, int16 cents (bent)
//     4: uint8 count, then for each point uint16 ms, int8 quarter dB (swelling)
//
// No DOM here: scripts/music/build.ts writes the packs with node.

import { clipBytes, decodeClip } from '../sound/adpcm';

/** Samples per second of the tones, once they are ready to be played. */
export const RATE = 32000;
/** What the tones of one opponent may weigh, and the whole pack. */
export const MOST_TONES = 155_000;
export const MOST_BYTES = 200_000;

export interface Tone {
  /** Samples it has in the pack, and whether that is at half the RATE. */
  length: number;
  half: boolean;
  /** Samples between which it goes round for as long as it is held; null: it just ends. */
  loop: readonly [from: number, to: number] | null;
  /** Seconds in which it dies away while it goes round (time constant); 0: it does not. */
  tau: number;
  gain: number;
}

/** An instrument at its place. */
export interface Part {
  name: string;
  gain: number;
  /** Of the echo: 1 as much as the others. */
  wet: number;
  /** Its loudness swings so often a second, and so deep (0..1). */
  motor: readonly [hz: number, depth: number] | null;
}

/** How a note is played: seconds until it is there, and in which it dies away afterwards (time constant); null: nobody damps it. */
export interface Manner {
  part: number;
  pan: number;
  attack: number;
  release: number | null;
}

export interface Note {
  /** Seconds since the page began, and how long it is held. */
  at: number;
  held: number;
  tone: number;
  manner: number;
  /** From the pitch of the tone. */
  cents: number;
  /** 0..1. */
  loud: number;
  /** Hz: what is above is taken away. */
  cutoff: number;
  /** The same string is struck again, or there would be too many: seconds after its beginning. */
  stop?: { at: number; fade: number };
  /** Seconds and cents, straight lines between them. */
  bend?: ReadonlyArray<readonly [number, number]>;
  /** Seconds and dB, straight lines between them. */
  swell?: ReadonlyArray<readonly [number, number]>;
}

/** A piece of some 10 to 40 seconds that can follow any other of another name. */
export interface Page {
  /** Pages of one name are forms of the same music. */
  name: string;
  form: number;
  /** Whether it may be the first at the table. */
  opens: boolean;
  /** How often compared with others. */
  weight: number;
  /** Seconds of silence: at least so many before it, and between so many after its last bar. */
  needs: number;
  rest: readonly [least: number, most: number];
  /** Until the end of its last bar; it may ring longer. */
  seconds: number;
  notes: readonly Note[];
}

export interface MusicPack {
  persona: string;
  /** What made it; 'placeholder' for music that only serves to try things out. */
  made: string;
  /** Of the echo that a voice gets at the opponent's place. */
  echo: number;
  parts: readonly Part[];
  manners: readonly Manner[];
  tones: readonly Tone[];
  pages: readonly Page[];
  /** One of the tones as it is in the pack. */
  samples(tone: number): Float32Array;
}

const MAGIC = 'MUS1';
const HEAD = 8;
const STOPS = 1, BENDS = 2, SWELLS = 4;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function damaged(what: string): never {
  throw new Error(`music: damaged ${what}`);
}

const list = (value: unknown, what: string): unknown[] => (Array.isArray(value) && value.length > 0 ? value : damaged(what));
/** A row of so many numbers, none below `least`. */
function numbers(value: unknown, count: number, what: string, least = 0): number[] {
  const row = list(value, what);
  return row.length === count && row.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= least) ? (row as number[]) : damaged(what);
}

type Entry = Tone & { offset: number };

function readTone(value: unknown, room: number): Entry {
  const [offset, length, half, from, to, tau, gain] = numbers(value, 7, 'list of tones');
  if (![offset, length, from, to].every(Number.isInteger) || length < 2 || offset + clipBytes(length) > room || to > length || (to > 0 && from >= to)) {
    damaged('list of tones');
  }
  return { offset, length, half: half === 1, loop: to > 0 ? [from, to] : null, tau, gain };
}

function readPart(value: unknown): Part {
  if (!isObject(value) || typeof value.name !== 'string') return damaged('list of parts');
  const [gain, wet] = numbers([value.gain, value.wet], 2, 'list of parts');
  const [hz, depth] = value.motor ? numbers(value.motor, 2, 'list of parts') : [0, 0];
  return { name: value.name, gain, wet, motor: hz > 0 ? [hz, depth] : null };
}

function readManner(value: unknown, parts: number): Manner {
  const [part, pan, attack, release] = numbers(value, 4, 'list of manners', -1);
  if (!Number.isInteger(part) || part < 0 || part >= parts || pan > 1 || attack < 0) damaged('list of manners');
  return { part, pan, attack, release: release < 0 ? null : release };
}

function readNotes(view: DataView, offset: number, count: number, tones: number, manners: number): Note[] {
  let to = offset;
  const byte = () => view.getUint8(to++);
  const word = () => view.getUint16((to += 2) - 2, true);
  const cents = () => view.getInt16((to += 2) - 2, true);
  const points = (value: () => number) => Array.from({ length: byte() }, (): [number, number] => [word() / 1000, value()]);
  let at = 0;
  return Array.from({ length: count }, () => {
    at += word() / 2000;
    const note: Note = {
      at, held: word() / 1000, tone: byte(), manner: byte(), cents: cents(), loud: 10 ** (-byte() / 100), cutoff: 100 * 2 ** (byte() / 32),
    };
    const more = byte();
    if (more & STOPS) note.stop = { at: word() / 1000, fade: byte() / 1000 };
    if (more & BENDS) note.bend = points(cents);
    if (more & SWELLS) note.swell = points(() => view.getInt8(to++) / 4);
    if (note.tone >= tones || note.manner >= manners) damaged('page');
    return note;
  });
}

function readPage(value: unknown, view: DataView, tones: number, manners: number): Page {
  if (!isObject(value) || typeof value.name !== 'string') return damaged('list of pages');
  const [form, weight, needs, seconds, offset, count] = numbers(
    [value.form, value.weight, value.needs, value.seconds, value.offset, value.count], 6, 'list of pages',
  );
  const [least, most] = numbers(value.rest, 2, 'list of pages');
  if (seconds === 0 || count === 0 || most < least) damaged('list of pages');
  return { name: value.name, form, opens: value.opens === true, weight, needs, rest: [least, most], seconds, notes: readNotes(view, offset, count, tones, manners) };
}

/** Throws on anything that is not a pack, e.g. an HTML page a server sent with status 200. */
export function readMusic(data: ArrayBuffer): MusicPack {
  if (data.byteLength < HEAD || String.fromCharCode(...new Uint8Array(data, 0, 4)) !== MAGIC) throw new Error('this is no music');
  const start = HEAD + new DataView(data).getUint32(4, true);
  if (start > data.byteLength) throw new Error('music: cut off');
  const head: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(data, HEAD, start - HEAD)));
  if (!isObject(head) || typeof head.persona !== 'string' || typeof head.made !== 'string' || typeof head.echo !== 'number' || head.rate !== RATE) {
    throw new Error('music: nobody knows whose it is');
  }
  const parts = list(head.parts, 'list of parts').map(readPart);
  const manners = list(head.manners, 'list of manners').map((manner) => readManner(manner, parts.length));
  const tones = list(head.tones, 'list of tones').map((tone) => readTone(tone, data.byteLength - start));
  const view = new DataView(data, start);
  return {
    persona: head.persona, made: head.made, echo: head.echo, parts, manners, tones,
    // Reading past the end throws as well
    pages: list(head.pages, 'list of pages').map((page) => readPage(page, view, tones.length, manners.length)),
    samples: (tone) => {
      const { offset, length } = tones[tone];
      const samples = new Float32Array(length);
      decodeClip(new Uint8Array(data, start + offset, clipBytes(length)), samples);
      return samples;
    },
  };
}

const whole = (x: number, least: number, most: number, what: string): number => {
  const rounded = Math.round(x);
  if (!(rounded >= least && rounded <= most)) throw new Error(`music: ${what} ${x} does not fit into the pack`);
  return rounded;
};

function writeNotes(notes: readonly Note[]): number[] {
  const out: number[] = [];
  const byte = (x: number, what: string) => out.push(whole(x, 0, 255, what));
  const word = (x: number, what: string) => {
    const w = whole(x, 0, 65535, what);
    out.push(w & 255, w >> 8);
  };
  const cents = (x: number) => word((whole(x, -32768, 32767, 'cents') + 65536) % 65536, 'cents');
  let before = 0;
  for (const { at, held, tone, manner, cents: off, loud, cutoff, stop, bend, swell } of notes) {
    // From the clock and not from the note before: roundings must not add up
    const now = Math.round(at * 2000);
    word(now - before, 'time between two notes');
    before = now;
    word(held * 1000, 'length');
    byte(tone, 'tone');
    byte(manner, 'manner');
    cents(off);
    byte(Math.min(255, -100 * Math.log10(loud)), 'loudness');
    byte(Math.min(255, 32 * Math.log2(cutoff / 100)), 'low-pass');
    byte((stop ? STOPS : 0) | (bend ? BENDS : 0) | (swell ? SWELLS : 0), 'extras');
    if (stop) {
      word(stop.at * 1000, 'end');
      byte(stop.fade * 1000, 'fading');
    }
    if (bend) {
      byte(bend.length, 'points');
      for (const [t, to] of bend) {
        word(t * 1000, 'time');
        cents(to);
      }
    }
    if (swell) {
      byte(swell.length, 'points');
      for (const [t, db] of swell) {
        word(t * 1000, 'time');
        byte((whole(db * 4, -128, 127, 'dB') + 256) % 256, 'dB');
      }
    }
  }
  return out;
}

export interface MusicToPack extends Omit<MusicPack, 'tones' | 'samples'> {
  /** With the ADPCM of each. */
  tones: ReadonlyArray<Tone & { code: Uint8Array }>;
}

export function writeMusic({ persona, made, echo, parts, manners, tones, pages }: MusicToPack): Uint8Array {
  const blocks: Uint8Array[] = [];
  let offset = 0;
  const put = (block: Uint8Array): number => {
    blocks.push(block);
    offset += block.length;
    return offset - block.length;
  };
  const head = new TextEncoder().encode(JSON.stringify({
    persona, made, rate: RATE, echo, parts,
    manners: manners.map(({ part, pan, attack, release }) => [part, pan, attack, release ?? -1]),
    tones: tones.map(({ code, length, half, loop, tau, gain }) => {
      if (code.length !== clipBytes(length)) throw new Error('music: a tone is not as long as it says');
      return [put(code), length, half ? 1 : 0, ...(loop ?? [0, 0]), tau, gain];
    }),
    pages: pages.map(({ notes, ...page }) => ({ ...page, offset: put(Uint8Array.from(writeNotes(notes))), count: notes.length })),
  }));
  const start = HEAD + head.length;
  const pack = new Uint8Array(start + offset);
  for (let i = 0; i < MAGIC.length; i++) pack[i] = MAGIC.charCodeAt(i);
  new DataView(pack.buffer).setUint32(4, head.length, true);
  pack.set(head, HEAD);
  let to = start;
  for (const block of blocks) {
    pack.set(block, to);
    to += block.length;
  }
  return pack;
}
