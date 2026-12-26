// A voice pack: everything one opponent says in one language, in one file.
//
//   'VOX1' | length N of the JSON, uint32 little endian | N bytes of JSON | the clips
//   JSON: { persona, language, made, lines: { [text]: [offset, length, seconds] } }
//
// Offsets count from the first byte after the JSON; each clip is a complete
// little MP3. No DOM here: scripts/voices/pack.ts writes the packs with node.

import type { Language } from '../director/lines';

export interface VoiceClip {
  bytes: Uint8Array;
  seconds: number;
}

export interface VoicePack {
  persona: string;
  language: Language;
  /** What made the voice; 'placeholder' for packs that only serve to try things out. */
  made: string;
  /** The clip for a text exactly as it is written in director/lines.ts. */
  clip(text: string): VoiceClip | null;
  texts: string[];
}

type Entry = readonly [offset: number, length: number, seconds: number];

const MAGIC = 'VOX1';
const HEAD = 8;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function readEntry(value: unknown, room: number): Entry {
  if (Array.isArray(value) && value.length === 3) {
    const [offset, length, seconds] = value as unknown[];
    if (
      Number.isInteger(offset) && Number.isInteger(length) && typeof seconds === 'number' && Number.isFinite(seconds) &&
      (offset as number) >= 0 && (length as number) > 0 && (offset as number) + (length as number) <= room && seconds > 0
    ) return [offset as number, length as number, seconds];
  }
  throw new Error('voice pack: damaged list of lines');
}

/** Throws on anything that is not a pack, e.g. an HTML page a server sent with status 200. */
export function readPack(data: ArrayBuffer): VoicePack {
  if (data.byteLength < HEAD || String.fromCharCode(...new Uint8Array(data, 0, 4)) !== MAGIC) throw new Error('not a voice pack');
  const start = HEAD + new DataView(data).getUint32(4, true);
  if (start > data.byteLength) throw new Error('voice pack: cut off');
  const head: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(data, HEAD, start - HEAD)));
  if (!isObject(head) || !isObject(head.lines)) throw new Error('voice pack: no list of lines');
  const { persona, language, made } = head;
  if (typeof persona !== 'string' || (language !== 'en' && language !== 'it') || typeof made !== 'string') {
    throw new Error('voice pack: nobody knows whose voice it is');
  }
  const lines = new Map(Object.entries(head.lines).map(([text, entry]) => [text, readEntry(entry, data.byteLength - start)]));
  return {
    persona, language, made,
    texts: [...lines.keys()],
    clip: (text) => {
      const entry = lines.get(text);
      return entry ? { bytes: new Uint8Array(data, start + entry[0], entry[1]), seconds: entry[2] } : null;
    },
  };
}

export function writePack(
  { persona, language, made }: { persona: string; language: Language; made: string },
  clips: ReadonlyArray<{ text: string; mp3: Uint8Array; seconds: number }>,
): Uint8Array {
  const lines = new Map<string, Entry>();
  let offset = 0;
  for (const { text, mp3, seconds } of clips) {
    if (lines.has(text)) throw new Error(`voice pack: "${text}" twice`);
    lines.set(text, [offset, mp3.length, seconds]);
    offset += mp3.length;
  }
  const head = new TextEncoder().encode(JSON.stringify({ persona, language, made, lines: Object.fromEntries(lines) }));
  const start = HEAD + head.length;
  const pack = new Uint8Array(start + offset);
  for (let i = 0; i < MAGIC.length; i++) pack[i] = MAGIC.charCodeAt(i);
  new DataView(pack.buffer).setUint32(4, head.length, true);
  pack.set(head, HEAD);
  clips.forEach(({ text, mp3 }) => pack.set(mp3, start + lines.get(text)![0]));
  return pack;
}
