// The files of the portraits: what the script (scripts/portraits/make.ts)
// has to deliver, and what keeps those of the language models out of every visitor's download.
// And how they are asked for ahead.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ALL_TOGETHER, INLINED_BELOW, PREVIEWS_TOGETHER } from '../../../scripts/portraits/limits';
import { nameOf, PREVIEWS_FILE, readPreviews } from '../../../scripts/portraits/previews';
import { PERSONA_IDS } from '../contract';
import { CPU_SITTERS, MODEL_SITTERS, PORTRAIT_SIZE, PORTRAITS, portraitOf, type SitterId } from './portraits';
import { PREVIEWS } from './portraits/previews';

const FOLDER = join(__dirname, 'portraits');
const files = readdirSync(FOLDER).filter((name) => name !== PREVIEWS_FILE).map((name) => ({ name, bytes: readFileSync(join(FOLDER, name)) }));
/** Pixels of a WebP with transparency. */
const sizeOf = (bytes: Buffer) => [bytes.toString('latin1', 8, 16), (bytes[20] & 0x10) !== 0, bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];

it('has one of everybody who can be chosen, and no other files', () => {
  const sitters = PERSONA_IDS.filter((id) => id !== 'maschera');
  // By these names the build knows whose are for every visitor and whose are not; it refuses a picture with another one (scripts/build/precache.ts)
  expect(files.map(({ name }) => name).sort()).toEqual(sitters.map((id) => `table3d-${id}.webp`).sort());
  for (const id of sitters) expect(PORTRAITS[id as keyof typeof PORTRAITS]).toContain(`table3d-${id}`);
  // Whom the website asks for ahead: everybody but the iOS app's own
  expect([...CPU_SITTERS, ...MODEL_SITTERS, 'apple'].sort()).toEqual([...sitters].sort());
});

it('keeps them small, but not so small that the build writes them into the scripts', () => {
  for (const { bytes } of files) expect(bytes.length).toBeGreaterThan(INLINED_BELOW);
  expect(files.reduce((sum, { bytes }) => sum + bytes.length, 0)).toBeLessThan(ALL_TOGETHER);
});

it('has them all in the size that is kept free for them, with nothing behind the figure', () => {
  for (const { name, bytes } of files) expect([name, ...sizeOf(bytes)]).toEqual([name, 'WEBPVP8X', true, PORTRAIT_SIZE.width, PORTRAIT_SIZE.height]);
});

it('has a preview of every portrait, made from the one that is there now', () => {
  const previews = readPreviews(readFileSync(join(FOLDER, PREVIEWS_FILE), 'utf8'));
  // Another portrait without another preview: run npx tsx scripts/portraits/make.ts
  expect(previews.map(({ id, madeFrom }) => [`table3d-${id}.webp`, madeFrom]).sort()).toEqual(files.map(({ name, bytes }) => [name, nameOf(bytes)]).sort());
  expect(Object.fromEntries(previews.map(({ id, url }) => [id, url]))).toEqual(PREVIEWS);
});

it('keeps the previews tiny, and in the shape of the portraits', () => {
  for (const url of Object.values(PREVIEWS)) {
    const [, data] = /^data:image\/webp;base64,(.+)$/.exec(url)!;
    expect(sizeOf(Buffer.from(data, 'base64'))).toEqual(['WEBPVP8X', true, PORTRAIT_SIZE.width / 8, PORTRAIT_SIZE.height / 8]);
  }
  expect(Object.values(PREVIEWS).join('').length).toBeLessThan(PREVIEWS_TOGETHER);
});

it('knows the figure behind every kind of opponent', () => {
  expect(portraitOf('random')).toEqual({ id: 'scimmietta', src: PORTRAITS.scimmietta, soft: PREVIEWS.scimmietta });
  expect(portraitOf('gemini-free')?.src).toBe(PORTRAITS.gemini);
  expect(portraitOf('claude-singleturn')?.src).toBe(PORTRAITS.claude);
  // A person online wears a mask and is not chosen here
  expect(portraitOf('multiplayer')).toBeNull();
});

/** A browser's pictures: they come, or do not, when the test says so. */
class Picture {
  static made: Picture[] = [];
  /** What the browser has at hand. */
  static there: string[] = [];
  src = '';
  fetchPriority = 'auto';
  onload = () => {};
  onerror = () => {};
  constructor() {
    Picture.made.push(this);
  }
  get complete() {
    return Picture.there.includes(this.src);
  }
}

beforeEach(() => {
  vi.resetModules();
  Picture.made = [];
  Picture.there = [];
  vi.stubGlobal('Image', Picture);
});
afterEach(() => void vi.unstubAllGlobals());

const requests = () => Picture.made.map(({ src, fetchPriority }) => [src, fetchPriority]);

it('asks for a portrait once, and tells when all have come', async () => {
  const { askForPortraits, portraitsComing } = await import('./portraits');
  expect(portraitsComing()).toBeNull();
  askForPortraits(['furbo', 'gpt']);
  askForPortraits(['furbo']);
  askForPortraits(['furbo', 'claude'], 'low');
  expect(requests()).toEqual([[PORTRAITS.furbo, 'high'], [PORTRAITS.gpt, 'high'], [PORTRAITS.claude, 'low']]);
  const all = vi.fn();
  void portraitsComing()!.then(all);
  Picture.made[0].onload();
  Picture.made[1].onload();
  await Promise.resolve();
  expect(all).not.toHaveBeenCalled();
  Picture.made[2].onload();
  await vi.waitFor(() => expect(all).toHaveBeenCalled());
  expect(portraitsComing()).toBeNull();
});

it('waits for nothing that the page has asked for in time', async () => {
  Picture.there = [PORTRAITS.furbo];
  const { askForPortraits, portraitsComing } = await import('./portraits');
  askForPortraits(['furbo']);
  expect(portraitsComing()).toBeNull();
});

it('asks again for one that has failed, and holds nobody up with it', async () => {
  const { askForPortraits, portraitsComing } = await import('./portraits');
  const who: SitterId[] = ['esperto'];
  askForPortraits(who);
  Picture.made[0].onerror();
  expect(portraitsComing()).toBeNull();
  askForPortraits(who);
  expect(Picture.made).toHaveLength(2);
});
