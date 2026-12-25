// Web Worker: meshes sculpture parts off the main thread.

import { runJob, transferables, type SculptJob, type SculptResult } from './job';
import { runAtOnce } from './slices';

export type SculptRequest = { id: number; job: SculptJob };
export type SculptResponse = { id: number; result: SculptResult } | { id: number; error: string };

const post = self.postMessage.bind(self) as (message: SculptResponse, transfer?: Transferable[]) => void;

self.onmessage = (event: MessageEvent<SculptRequest>) => {
  const { id, job } = event.data;
  try {
    const result = runAtOnce(runJob(job));
    post({ id, result }, transferables(result));
  } catch (error) {
    post({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
