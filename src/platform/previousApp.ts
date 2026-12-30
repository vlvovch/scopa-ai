// The offer to bring over what the first Android app left in the browser: what
// of it is on screen. Filled in at start-up by previousAppStart.ts, drawn by
// src/components/UI/PreviousAppImport.tsx. Without a trace of Capacitor, for
// the components are imported statically; only the Android app shows any of it.
import type { Moved } from './movedData';

export type PreviousAppState = {
  /** There was a first app here and its data has not been brought over yet. */
  available: boolean;
  dialog: null | 'offer' | 'failed' | 'moved';
  moved: Moved | null;
};

let state: PreviousAppState = { available: false, dialog: null, moved: null };
const listeners = new Set<() => void>();

export const previousApp = {
  get: (): PreviousAppState => state,
  set(change: Partial<PreviousAppState>): void {
    state = { ...state, ...change };
    listeners.forEach((tell) => tell());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
