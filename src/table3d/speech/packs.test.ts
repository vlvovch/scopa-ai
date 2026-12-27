// The rendered voices belong to the lines and the sounds: what was changed,
// added or removed in director/lines.ts or noises.ts needs its voice pack made
// again.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PersonaId } from '../contract';
import { LINES, type Language } from '../director/lines';
import { spellings } from '../director/noises';
import { readPack, type VoicePack } from './pack';

const PACKS = resolve(__dirname, 'packs');
const RENDER_AGAIN = 'Render the voice again and pack it: scripts/voices/README.md says how.';
const MAX_BYTES = 900_000;
const MAX_BYTES_TOGETHER = 9_600_000;
/** Of a sound without words (s): a line that is due has to wait for its end. */
const LONGEST_SOUND = 1.5;

const VOICES = Object.entries(LINES).flatMap(([persona, books]) =>
  Object.entries(books).map(([language, book]) => ({
    persona, language, file: `${persona}.${language}.voice`,
    texts: new Set([...Object.values(book).flat(), ...spellings(persona as PersonaId, language as Language)]),
  })),
);

const bytesOf = (file: string) => new Uint8Array(readFileSync(resolve(PACKS, file)));

function open(file: string): VoicePack {
  if (!existsSync(resolve(PACKS, file))) throw new Error(`${file} is missing. ${RENDER_AGAIN}`);
  return readPack(bytesOf(file).buffer);
}

/** ID3 tag, or the sync word of a frame of MPEG layer III. */
const isMp3 = ([a, b, c]: Uint8Array) =>
  (a === 0x49 && b === 0x44 && c === 0x33) || (a === 0xff && (b & 0xe6) === 0xe2);

describe.each(VOICES)('$file', ({ persona, language, file, texts }) => {
  it('is the voice it is named after', () => {
    expect(open(file)).toMatchObject({ persona, language });
  });

  it('says every line of lines.ts, makes every sound of noises.ts, and none that is no longer there', () => {
    const spoken = new Set(open(file).texts);
    const silent = [...texts].filter((text) => !spoken.has(text));
    const stale = [...spoken].filter((text) => !texts.has(text));
    expect({ silent, stale }, `${file} does not fit director/lines.ts and noises.ts. ${RENDER_AGAIN}`).toEqual({ silent: [], stale: [] });
  });

  it('has clips of a sensible length, each an MP3 of its own', () => {
    const pack = open(file);
    const wrong = pack.texts.filter((text) => {
      const clip = pack.clip(text);
      return !clip || !(clip.seconds >= 0.2 && clip.seconds <= 6) || !isMp3(clip.bytes);
    });
    expect(wrong, `not an MP3 of 0.2 to 6 seconds. ${RENDER_AGAIN}`).toEqual([]);
  });

  it('has no sound without words that holds up a line for long', () => {
    const pack = open(file);
    const long = spellings(persona as PersonaId, language as Language).filter((text) => pack.clip(text)!.seconds > LONGEST_SOUND);
    expect(long, `longer than ${LONGEST_SOUND} s. Take a shorter one: scripts/voices/README.md.`).toEqual([]);
  });

  it('is not a placeholder', () => {
    expect(open(file).made, `${file} was only made to try things out and must not ship. ${RENDER_AGAIN}`).not.toBe('placeholder');
  });
});

describe('all voices together', () => {
  const files = readdirSync(PACKS).filter((file) => file.endsWith('.voice'));

  it('belong to opponents that have something to say', () => {
    const known = VOICES.map(({ file }) => file);
    expect(files.filter((file) => !known.includes(file)), 'Nobody in director/lines.ts has this voice: delete the file.').toEqual([]);
  });

  it('are small enough to download', () => {
    const sizes = files.map((file) => ({ file, bytes: bytesOf(file).length }));
    expect(sizes.filter(({ bytes }) => bytes > MAX_BYTES), `more than ${MAX_BYTES} bytes: pack it with a lower --bitrate`).toEqual([]);
    expect(sizes.reduce((sum, { bytes }) => sum + bytes, 0)).toBeLessThan(MAX_BYTES_TOGETHER);
  });
});
