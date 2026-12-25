// Loading in small steps: the page stays responsive while a venue is built.

import type { WebGLRenderer, WebGLRenderTarget } from 'three';

/** A macrotask. Unlike a timer it is not slowed down in a background tab. */
export const nextTask = (): Promise<void> =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });

/** Call `turn()` between pieces of work: it gives way once the time slice is used up. */
export class Pace {
  private since = performance.now();

  constructor(private readonly sliceMs = 14) {}

  async turn(): Promise<void> {
    if (performance.now() - this.since < this.sliceMs) return;
    await nextTask();
    this.since = performance.now();
  }
}

/** Resolves when the GPU has caught up with everything drawn into `target` so far. */
export async function gpuCaughtUp(renderer: WebGLRenderer, target: WebGLRenderTarget): Promise<void> {
  await renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1, new Uint16Array(4));
}
