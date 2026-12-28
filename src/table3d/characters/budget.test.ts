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

/** Triangles in the picture, and in the shadow map. One and the same form does both above the lowest quality. */
const LOW: Record<PersonaId, readonly [number, number]> = {
  scimmietta: [58_000, 20_000], furbo: [43_000, 15_000], esperto: [20_000, 6200], claude: [90_000, 13_500], gemini: [78_000, 13_000],
  gpt: [88_000, 14_500], openrouter: [78_000, 14_500], apple: [80_000, 12_000], maschera: [63_000, 29_000],
};

describe('a figure at the lowest quality', () => {
  it.each(Object.entries(LOW))('%s has no more than %j triangles', async (id, [seen, shadow]) => {
    const sum = await triangles(id as PersonaId, 'low');
    expect(sum.seen).toBeLessThan(seen);
    expect(sum.shadow).toBeLessThan(shadow);
  }, 60_000);
});

describe('a figure at the other tiers', () => {
  // The one with the most
  it.each([['medium', 135_000], ['high', 230_000]] as const)('at %s has no more than %i triangles', async (quality, most) => {
    expect((await triangles('claude', quality)).seen).toBeLessThan(most);
  }, 60_000);
});
