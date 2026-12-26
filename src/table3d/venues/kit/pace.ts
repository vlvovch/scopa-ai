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

const SLICE_MS = 14;

/** Call `turn()` between pieces of work: it gives way once the time slice is used up. */
export class Pace {
  private since = performance.now();

  /** With the renderer it is built for, the work ends there and then when the graphics context is gone. */
  constructor(private readonly renderer?: WebGLRenderer) {}

  async turn(): Promise<void> {
    if (performance.now() - this.since < SLICE_MS) return;
    await nextTask();
    // The engine has been put away: nobody is going to see this, nor waits for it
    if (this.renderer?.getContext().isContextLost()) await new Promise(() => {});
    this.since = performance.now();
  }
}

/** Resolves when the GPU has caught up with everything drawn into `target` so far. */
export async function gpuCaughtUp(renderer: WebGLRenderer, target: WebGLRenderTarget): Promise<void> {
  await renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1, new Uint16Array(4));
}
