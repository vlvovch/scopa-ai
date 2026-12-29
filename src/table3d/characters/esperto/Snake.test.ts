// How many triangles his body has: it is not sculpted, so budget.test.ts knows nothing of it.

import { BufferGeometry } from 'three';
import { expect, it, vi } from 'vitest';
import type { QualityLevel } from '../../contract';
import { snakeTubes } from './tubes';
import { createSnake } from './Snake';

vi.mock('../sculpt/sculptor', () => ({ sculpt: () => Promise.resolve({ face: new BufferGeometry(), wear: new BufferGeometry() }) }));
vi.mock('../sculpt/textures', async (original) => ({ ...(await original<object>()), prepareSurfaceTextures: () => Promise.resolve() }));
vi.mock('./tubes', async (original) => {
  const real = await original<typeof import('./tubes')>();
  return { ...real, headScales: vi.fn(), snakeTubes: vi.fn(real.snakeTubes) };
});

it('is made of fewer triangles below high quality', async () => {
  const triangles = async (quality: QualityLevel) => {
    vi.mocked(snakeTubes).mockClear();
    // Without a page the rest of him may fail
    await createSnake({ quality }).catch(() => undefined);
    return (vi.mocked(snakeTubes).mock.results[0].value as BufferGeometry).getIndex()!.count / 3;
  };
  const high = await triangles('high');
  expect(await triangles('medium')).toBeLessThan(high * 0.45);
  expect(await triangles('low')).toBeLessThan(high * 0.45);
});
