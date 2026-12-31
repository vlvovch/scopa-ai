// A new version of the website has been installed in the background (index.html
// dispatches 'sw-updated'): the page is loaded again to run it, but only when
// that takes nothing away from the player.

import { useEffect, useState, useSyncExternalStore } from 'react';

let holders = 0;
const listeners = new Set<() => void>();

function hold(by: 1 | -1): void {
  holders += by;
  listeners.forEach((listener) => listener());
}

/** Something on screen waits for an answer: loaded again now, it would come up a second time. */
export function useHoldUpdateReload(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    hold(1);
    return () => hold(-1);
  }, [open]);
}

/** Loads the page again after an update as soon as no match is on and nothing waits for an answer. */
export function useUpdateReload(idle: boolean): void {
  const [pending, setPending] = useState<boolean>(
    () => !!(window as unknown as { __swUpdated?: boolean }).__swUpdated
  );
  const held = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => holders > 0
  );
  useEffect(() => {
    const onUpdated = () => setPending(true);
    window.addEventListener('sw-updated', onUpdated);
    return () => window.removeEventListener('sw-updated', onUpdated);
  }, []);
  useEffect(() => {
    // Asked again here: a window of this very render reports itself just before
    if (pending && idle && !held && holders === 0) window.location.reload();
  }, [pending, idle, held]);
}
