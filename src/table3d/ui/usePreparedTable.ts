import { useEffect, useRef } from 'react';
import type { ExtendedAIType } from '../../games/scopa/ai';
import type { GameSettings } from '../../hooks/useSettings';
import { personaFor } from '../adapters/persona';
import { useEngineOptions } from './engineOptions';
import { dismissTable3D, prepareTable3D } from './load';

/** A choice just made has rested for so long: not every opponent the player clicks through is made. */
const REST_MS = 500;
/** After that it begins in the first idle moment (the start screen may only be coming up), or after this long. */
const IDLE_MS = 1000;

/**
 * Calls `begin` when nothing has happened for `restMs`, and once more whenever
 * the visitor comes back to this tab. The returned function ends it, also what
 * has begun and listens to the signal. Exported for tests.
 */
export function atRest(begin: (over: AbortSignal) => void, restMs = REST_MS): () => void {
  const over = new AbortController();
  let rest = 0;
  let idle = 0;
  const run = () => begin(over.signal);
  const stop = () => {
    window.clearTimeout(rest);
    if (idle) cancelIdleCallback(idle);
    idle = 0;
  };
  const wait = (ms: number) => {
    stop();
    // Perhaps the visitor never comes back to this tab
    if (document.hidden) return;
    rest = window.setTimeout(() => {
      // Safari has no requestIdleCallback
      if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(run, { timeout: IDLE_MS });
      else run();
    }, ms);
  };
  const back = () => wait(REST_MS);
  wait(restMs);
  document.addEventListener('visibilitychange', back);
  return () => {
    over.abort();
    stop();
    document.removeEventListener('visibilitychange', back);
  };
}

/**
 * Has the 3D table made while the player is still on the start screen, if it
 * is the chosen view, so that it is there when the match begins. `guest` is
 * who would sit there then; null while a match is on, which has a view that
 * sees to it itself. In 2D nothing is loaded or made.
 *
 * It is made anew only when there is a reason: another opponent, another
 * setting, the return to this tab. If nobody comes the engine is let go after
 * a while (TableEngine.ts), and that is that until the match begins.
 */
export function usePreparedTable(guest: ExtendedAIType | null, settings: GameSettings): void {
  // Somebody has to be named; nobody asks for the options without a guest
  const options = useEngineOptions(personaFor(guest ?? 'multiplayer'), settings);
  const waiting = guest !== null;
  const in3d = settings.tableView === '3d';

  // What the start screen comes up with was chosen before. That need not rest: many press Start at once
  const settled = useRef(true);
  useEffect(() => {
    if (!waiting) settled.current = true;
    else if (in3d) {
      const restMs = settled.current ? 0 : REST_MS;
      settled.current = false;
      return atRest((over) => void prepareTable3D(options, over), restMs);
    }
  }, [waiting, in3d, options]);

  // Also during a match: whoever gives up on the loading picture shall not have the table made behind the classic one
  useEffect(() => {
    if (!in3d) dismissTable3D(!waiting);
  }, [waiting, in3d]);
}
