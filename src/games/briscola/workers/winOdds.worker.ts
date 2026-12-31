// Web Worker: runs the Briscola win-odds simulation off the main thread.
//
// Work is done in small chunks (each a separate seed) so we can:
//   - stream a "settling" estimate to the UI after every chunk, and
//   - yield between chunks so a newer 'run' or a 'cancel' interrupts a
//     stale job instead of blocking behind a long synchronous loop.
//
// Determinism: the per-chunk seeds are derived from the job's baseSeed,
// so the same position + baseSeed reproduces the same stream.

import {
  tallyWinOdds,
  formatWinOdds,
  type WinOdds,
  type WinOddsTally,
  type WinOddsView,
  type OutcomeTally,
} from '../ai/winOdds';

export type WinOddsWorkerMessage =
  | {
      type: 'run';
      jobId: number;
      ctx: WinOddsView;
      totalSamples: number;
      chunkSize: number;
      baseSeed: number;
      maxPlies?: number;
    }
  | { type: 'cancel'; jobId: number };

export type WinOddsWorkerResponse =
  | { type: 'progress'; jobId: number; odds: WinOdds }
  | { type: 'done'; jobId: number; odds: WinOdds }
  | { type: 'error'; jobId: number; message: string };

let currentJobId: number | null = null;

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

function post(msg: WinOddsWorkerResponse) {
  (self as unknown as Worker).postMessage(msg);
}

const emptyTally = (): OutcomeTally => ({ wins: 0, ties: 0, losses: 0, played: 0 });

function add(a: OutcomeTally, p: OutcomeTally): void {
  a.wins += p.wins;
  a.ties += p.ties;
  a.losses += p.losses;
  a.played += p.played;
}

function mergeInto(acc: WinOddsTally, t: WinOddsTally): void {
  acc.played += t.played;
  if (t.overall) add((acc.overall ??= emptyTally()), t.overall);
  for (const [id, p] of Object.entries(t.perCard)) {
    add((acc.perCard[id] ??= emptyTally()), p);
  }
}

async function runJob(
  jobId: number,
  ctx: WinOddsView,
  totalSamples: number,
  chunkSize: number,
  baseSeed: number,
  maxPlies?: number
): Promise<void> {
  const acc: WinOddsTally = { played: 0, perCard: {} };
  let done = 0;
  let chunkIndex = 0;

  while (done < totalSamples) {
    // A newer run / cancel arrived while we were yielding — abandon.
    if (jobId !== currentJobId) return;

    const n = Math.min(chunkSize, totalSamples - done);
    // Distinct, deterministic seed per chunk.
    const seed = (baseSeed + chunkIndex * 0x9e3779b9) | 0;
    mergeInto(acc, tallyWinOdds(ctx, { samples: n, seed, maxPlies }));
    done += n;
    chunkIndex++;

    if (jobId !== currentJobId) return;
    const odds = formatWinOdds(acc);
    if (done >= totalSamples) {
      post({ type: 'done', jobId, odds });
      return;
    }
    post({ type: 'progress', jobId, odds });
    await tick(); // let queued messages (newer run / cancel) run
  }
}

self.onmessage = (e: MessageEvent<WinOddsWorkerMessage>) => {
  const msg = e.data;

  if (msg.type === 'cancel') {
    if (currentJobId === msg.jobId) currentJobId = null;
    return;
  }

  // 'run' — supersede any in-flight job.
  currentJobId = msg.jobId;
  void runJob(
    msg.jobId,
    msg.ctx,
    msg.totalSamples,
    msg.chunkSize,
    msg.baseSeed,
    msg.maxPlies
  ).catch((err) => {
    post({
      type: 'error',
      jobId: msg.jobId,
      message: err instanceof Error ? err.message : String(err),
    });
  });
};
