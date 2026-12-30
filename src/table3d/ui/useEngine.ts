import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { TableActions, TableSnapshot } from '../contract';
import { acquireTableEngine, releaseEngine, type EngineOptions, type TableEngine } from '../TableEngine';
import { useLatest } from './useLatest';
import type { Table3DControl } from './useTable3D';

interface EngineFeed {
  options: EngineOptions;
  actions: TableActions;
  snapshot: TableSnapshot;
}

/** Shows the page's engine in `container` and keeps it fed. Null until the engine exists. */
export function useEngine(
  container: RefObject<HTMLElement>,
  feed: EngineFeed,
  { setReady, fail }: Table3DControl,
  onProgress: (fraction: number) => void,
): TableEngine | null {
  const [engine, setEngine] = useState<TableEngine | null>(null);
  const latest = useLatest(feed);

  // The scene the view waits for; null when the view is gone or the engine failed
  const awaited = useRef<Promise<void> | null>(null);
  const configure = useCallback((target: TableEngine, options: EngineOptions) => {
    const scene = target.configure(options);
    if (scene === awaited.current) return;
    // Also for another opponent at a table that was up already: the game waits again.
    // It does not at all for a scene that was made on the start screen
    awaited.current = scene;
    setReady(target.isUp);
    scene.then(
      () => {
        if (scene === awaited.current) setReady(true);
      },
      () => {
        // The engine has reported what went wrong
        if (scene !== awaited.current) return;
        awaited.current = null;
        releaseEngine(target);
        // Opponents and places are downloaded one by one, when they are needed.
        // Only a reload helps, also online: the browser remembers what failed
        fail('notLoaded');
      },
    );
  }, [setReady, fail]);

  // Before anything is painted: at a table that is ready no loading picture shall flash up
  useLayoutEffect(() => {
    let current: TableEngine;
    try {
      current = acquireTableEngine(latest.current.options);
    } catch (error) {
      // The browser refused the graphics context after all
      console.error('3D table:', error);
      fail('unavailable');
      return;
    }
    const lost = () => {
      // A released engine gives its context back, which looks the same
      if (!awaited.current) return;
      awaited.current = null;
      releaseEngine(current);
      fail('stopped');
    };
    current.canvas.addEventListener('webglcontextlost', lost);
    configure(current, latest.current.options);
    const detach = current.attach(container.current!);
    const forgetProgress = current.onProgress(onProgress);
    setEngine(current);
    return () => {
      awaited.current = null;
      current.canvas.removeEventListener('webglcontextlost', lost);
      forgetProgress();
      detach();
      setEngine(null);
      setReady(false);
    };
  }, [container, latest, configure, setReady, fail, onProgress]);

  const { options, actions, snapshot } = feed;
  const { opponent, deck, tableCloth, speed, quality, soundEnabled, voice, music, language, calm } = options;
  useEffect(() => {
    if (engine) configure(engine, { opponent, deck, tableCloth, speed, quality, soundEnabled, voice, music, language, calm });
  }, [engine, configure, opponent, deck, tableCloth, speed, quality, soundEnabled, voice, music, language, calm]);

  useLayoutEffect(() => {
    engine?.setActions(actions);
  }, [engine, actions]);

  // The games correct their state in layout effects (new hands are there one
  // render before the dealing starts). Those renders all happen before the
  // microtask, so the engine never sees the step in between.
  const queued = useRef(false);
  useLayoutEffect(() => {
    if (!engine || queued.current) return;
    queued.current = true;
    queueMicrotask(() => {
      queued.current = false;
      engine.update(latest.current.snapshot);
    });
  }, [engine, snapshot, latest]);

  return engine;
}
