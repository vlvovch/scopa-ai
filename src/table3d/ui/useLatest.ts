import { useLayoutEffect, useRef, type MutableRefObject } from 'react';

/** A ref that always holds the value of the last render, for timers and listeners that outlive one. */
export function useLatest<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
