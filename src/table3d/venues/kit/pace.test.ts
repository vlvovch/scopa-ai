import type { WebGLRenderer } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { Pace } from './pace';

afterEach(() => vi.restoreAllMocks());

it('gives way when its time is used up, and ends the work when nobody is going to see it', async () => {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  let lost = false;
  const pace = new Pace({ getContext: () => ({ isContextLost: () => lost }) } as unknown as WebGLRenderer);
  let built = 0;
  void (async () => {
    for (;;) {
      await pace.turn();
      built++;
      now += 20;
    }
  })();
  await vi.waitFor(() => expect(built).toBeGreaterThan(3));
  // The engine is disposed of, and its context with it
  lost = true;
  await new Promise((resolve) => setTimeout(resolve, 20));
  const end = built;
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(built).toBe(end);
});
