// What a figure may cost: a phone's chip has to draw every triangle of it in
// every picture, and those of its shadow. Whoever adds to an opponent and
// fails here has made all matches against him slower on such a phone: a coarser
// `cell`, or fewer parts, or a reason to raise the number.

import { describe, expect, it, vi } from 'vitest';
import type { PersonaId, QualityLevel } from '../contract';
import type { SculptOptions, SculptPart } from './sculpt/sculptor';

const asked = vi.hoisted(() => [] as unknown[][]);
vi.mock('./sculpt/sculptor', async (original) => ({
  ...(await original<typeof import('./sculpt/sculptor')>()),
  // What is put together of it afterwards needs a page
  sculpt: (...order: unknown[]) => {
    asked.push(order);
    return new Promise(() => {});
  },
}));

import { createCharacter } from './index';
import { runJob } from './sculpt/job';
import { runAtOnce } from './sculpt/slices';
import { toJob } from './sculpt/sculptor';

async function order(id: PersonaId, quality: QualityLevel): Promise<[SculptPart[], SculptOptions]> {
  asked.length = 0;
  void createCharacter(id, { quality });
  await vi.waitFor(() => expect(asked).toHaveLength(1), 20_000);
  return asked[0] as [SculptPart[], SculptOptions];
}

async function triangles(id: PersonaId, quality: QualityLevel) {
  const [parts, options] = await order(id, quality);
  const sum = { seen: 0, shadow: 0 };
  for (const part of parts) {
    const { indices, shadow } = runAtOnce(runJob(toJob(part, parts, options)));
    sum.seen += indices.length / 3;
    sum.shadow += (shadow?.indices ?? indices).length / 3;
  }
  return sum;
}

/** Triangles in the picture, and in the shadow map. At high quality one and the same form does both. */
type Budget = readonly [seen: number, shadow: number];
const LOW: Record<PersonaId, Budget> = {
  scimmietta: [58_000, 20_000], furbo: [43_000, 15_000], esperto: [20_000, 6200], claude: [46_000, 13_500], gemini: [46_000, 13_000],
  gpt: [47_000, 14_500], openrouter: [46_000, 14_500], apple: [80_000, 12_000], maschera: [63_000, 29_000],
};
/** The one with the most, two of the ceramic players, the one whose skin is drawn once for every layer of fur, and those with the least and the most in the shadow. */
const MEDIUM: Partial<Record<PersonaId, Budget>> = {
  apple: [96_000, 13_500], openrouter: [56_000, 14_500], claude: [56_000, 13_500], furbo: [55_000, 15_000], esperto: [25_000, 6200], maschera: [78_000, 29_500],
};

describe.each([['low', LOW], ['medium', MEDIUM]] as const)('a figure at %s quality', (quality, budgets) => {
  it.each(Object.entries(budgets))('%s has no more than %j triangles', async (id, [seen, shadow]) => {
    const sum = await triangles(id as PersonaId, quality);
    expect(sum.seen).toBeLessThan(seen);
    expect(sum.shadow).toBeLessThan(shadow);
  }, 60_000);
});

it.each(['claude', 'gemini', 'gpt', 'openrouter', 'apple'] as const)('the seams on the hands of %s stay straight at medium', async (id) => {
  const [parts, options] = await order(id, 'medium');
  const errors = Object.fromEntries(parts.map((part) => [part.name, toJob(part, parts, options).trim!.error]));
  expect(errors.handPlates).toBeLessThan(0.65 * errors.palms);
}, 60_000);

describe('a figure at high quality', () => {
  it.each(['apple', 'maschera'] as const)('%s has no more than 230 000 triangles', async (id) => {
    expect((await triangles(id, 'high')).seen).toBeLessThan(230_000);
  }, 60_000);
});
