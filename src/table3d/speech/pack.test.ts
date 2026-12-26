import { describe, expect, it } from 'vitest';
import { readPack, writePack } from './pack';

const HEAD = { persona: 'furbo', language: 'it', made: 'a test' } as const;
const CLIPS = [
  { text: 'Il settebello! Ah, che naso!', mp3: Uint8Array.of(1, 2, 3), seconds: 1.8 },
  { text: 'Te l’ho insegnata io, eh?', mp3: Uint8Array.of(4), seconds: 1.25 },
  { text: 'constructor', mp3: Uint8Array.of(5, 6), seconds: 0.5 },
];
const file = (pack: Uint8Array) => pack.slice().buffer as ArrayBuffer;
const text = (content: string) => file(new TextEncoder().encode(content));

/** A pack with this JSON, whatever it says, and four bytes of sound. */
function forged(json: unknown): ArrayBuffer {
  const head = new TextEncoder().encode(JSON.stringify(json));
  const bytes = new Uint8Array(8 + head.length + 4);
  bytes.set(new TextEncoder().encode('VOX1'));
  new DataView(bytes.buffer).setUint32(4, head.length, true);
  bytes.set(head, 8);
  return bytes.buffer;
}

describe('voice pack', () => {
  it('gives back what was put in', () => {
    const pack = readPack(file(writePack(HEAD, CLIPS)));
    expect(pack).toMatchObject(HEAD);
    expect(pack.texts).toEqual(CLIPS.map((clip) => clip.text));
    for (const { text, mp3, seconds } of CLIPS) expect(pack.clip(text)).toEqual({ bytes: mp3, seconds });
    expect(pack.clip('Il settebello!')).toBeNull();
    expect(pack.clip('toString')).toBeNull();
  });

  it('is laid out as agreed with whoever makes the voices', () => {
    const pack = writePack(HEAD, CLIPS);
    const length = new DataView(pack.buffer).getUint32(4, true);
    expect(new TextDecoder().decode(pack.slice(0, 4))).toBe('VOX1');
    expect(JSON.parse(new TextDecoder().decode(pack.slice(8, 8 + length)))).toEqual({
      ...HEAD, lines: { [CLIPS[0].text]: [0, 3, 1.8], [CLIPS[1].text]: [3, 1, 1.25], [CLIPS[2].text]: [4, 2, 0.5] },
    });
    expect([...pack.slice(8 + length)]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('refuses what is not a pack, above all a page sent in its place', () => {
    expect(() => readPack(text('<!doctype html><html><body>The game</body></html>'))).toThrow('not a voice pack');
    expect(() => readPack(new ArrayBuffer(0))).toThrow('not a voice pack');
    expect(() => readPack(file(writePack(HEAD, CLIPS).slice(0, 40)))).toThrow('cut off');
    // The end of the last clip is missing
    expect(() => readPack(file(writePack(HEAD, CLIPS).slice(0, -1)))).toThrow('damaged');
  });

  it.each([
    ['no lines', { ...HEAD }],
    ['a language nobody speaks here', { ...HEAD, language: 'de', lines: {} }],
    ['a clip before the first byte', { ...HEAD, lines: { a: [-1, 2, 1] } }],
    ['a clip without a length', { ...HEAD, lines: { a: [0, 2, null] } }],
    ['something else entirely', [1, 2, 3]],
  ])('refuses %s', (_, json) => {
    expect(() => readPack(forged(json))).toThrow('voice pack');
  });

  it('has room for a text only once', () => {
    expect(() => writePack(HEAD, [CLIPS[0], CLIPS[0]])).toThrow('twice');
  });
});
