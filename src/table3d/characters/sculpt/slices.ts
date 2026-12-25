// Long work on the main thread, cut into slices: a generator yields wherever
// it can be interrupted, and gets about 12 ms at a time.

const SLICE_MS = 12;

export const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

export async function runSliced<T>(steps: Generator<void, T>): Promise<T> {
  let start = performance.now();
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (performance.now() - start > SLICE_MS) {
      await nextTask();
      start = performance.now();
    }
  }
}

export function runAtOnce<T>(steps: Generator<void, T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
