// Android's back button (or the swipe from the edge of the screen).
//
// Whatever is open over the game registers how it is closed, and the button
// closes what was opened last. With nothing open the app goes to the
// background, as the first Android app did: the game stays as it is, so the
// button never costs anybody a game. Only the packaged Android app ever
// presses it (src/platform/bootstrap.ts); elsewhere this is a list nobody
// reads.
import { useEffect, useRef } from 'react';

const open: Array<() => void> = [];

/** Closes what was opened last; false when nothing is open. */
export function pressBack(): boolean {
  const close = open[open.length - 1];
  if (!close) return false;
  close();
  return true;
}

/** From now on the back button does this; the result takes it back. */
export function onBackButton(close: () => void): () => void {
  open.push(close);
  return () => {
    const at = open.lastIndexOf(close);
    if (at >= 0) open.splice(at, 1);
  };
}

/** The same for a component: `close` may change on every render without losing its place in the order. */
export function useBackButton(active: boolean, close: () => void): void {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => (active ? onBackButton(() => latest.current()) : undefined), [active]);
}
