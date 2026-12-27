// The files of the portraits: what the script (scripts/portraits/make.ts)
// has to deliver, and what keeps them away from players of the classic table.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ALL_TOGETHER, INLINED_BELOW } from '../../../scripts/portraits/limits';
import { PERSONA_IDS } from '../contract';
import { PORTRAIT_SIZE, PORTRAITS, portraitOf } from './portraits';

const FOLDER = join(__dirname, 'portraits');
const files = readdirSync(FOLDER).map((name) => ({ name, bytes: readFileSync(join(FOLDER, name)) }));

it('has one of everybody who can be chosen, and no other files', () => {
  const sitters = PERSONA_IDS.filter((id) => id !== 'maschera');
  // Only what is called table3d-* is kept out of every visitor's download; the build refuses a picture with another name (scripts/build/precache.ts)
  expect(files.map(({ name }) => name).sort()).toEqual(sitters.map((id) => `table3d-${id}.webp`).sort());
  for (const id of sitters) expect(PORTRAITS[id as keyof typeof PORTRAITS]).toContain(`table3d-${id}`);
});

it('keeps them small, but not so small that the build writes them into the scripts', () => {
  for (const { bytes } of files) expect(bytes.length).toBeGreaterThan(INLINED_BELOW);
  expect(files.reduce((sum, { bytes }) => sum + bytes.length, 0)).toBeLessThan(ALL_TOGETHER);
});

it('has them all in the size that is kept free for them, with nothing behind the figure', () => {
  for (const { name, bytes } of files) {
    expect(bytes.toString('latin1', 8, 16), name).toBe('WEBPVP8X');
    const alpha = (bytes[20] & 0x10) !== 0;
    expect([name, bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1, alpha]).toEqual([name, PORTRAIT_SIZE.width, PORTRAIT_SIZE.height, true]);
  }
});

it('knows the figure behind every kind of opponent', () => {
  expect(portraitOf('random')).toBe(PORTRAITS.scimmietta);
  expect(portraitOf('gemini-free')).toBe(PORTRAITS.gemini);
  expect(portraitOf('claude-singleturn')).toBe(PORTRAITS.claude);
  // A person online wears a mask and is not chosen here
  expect(portraitOf('multiplayer')).toBeNull();
});
