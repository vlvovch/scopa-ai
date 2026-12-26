// When the 3D table is made ahead of the match: once the choice has rested,
// never in a tab nobody looks at, and again only for a reason.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameSettings, TableView } from '../../hooks/useSettings';
import { dismissTable3D, prepareTable3D } from './load';
import { atRest, usePreparedTable } from './usePreparedTable';

// The hook without React: its effects run at once, as after the first render, and it has a single ref
let ref: { current: unknown } | null;
/** What the effects of the last render left to be done before the next one. */
let cleanUp: Array<() => void> = [];
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useEffect: (effect: () => void | (() => void)) => void cleanUp.push(effect() ?? (() => {})),
  useRef: (first: unknown) => (ref ??= { current: first }),
}));
vi.mock('./engineOptions', () => ({ useEngineOptions: (opponent: string) => ({ opponent }) }));
vi.mock('./load', () => ({ prepareTable3D: vi.fn(), dismissTable3D: vi.fn() }));

let changed: (() => void) | null;
const page = {
  hidden: false,
  addEventListener: (_: string, fn: () => void) => void (changed = fn),
  removeEventListener: () => void (changed = null),
};
const show = (visible: boolean) => {
  page.hidden = !visible;
  changed?.();
};

beforeEach(() => {
  vi.useFakeTimers();
  ref = null;
  cleanUp = [];
  changed = null;
  page.hidden = false;
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', globalThis);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** The start screen, or a match (no guest), a while after it has come up. */
const screen = (guest: Parameters<typeof usePreparedTable>[0], tableView: TableView, ms = 10_000) => {
  cleanUp.splice(0).forEach((clean) => clean());
  // eslint-disable-next-line react-hooks/rules-of-hooks -- without React: its effects are stand-ins here
  usePreparedTable(guest, { tableView } as GameSettings);
  vi.advanceTimersByTime(ms);
};

it('has the table made for whoever would sit there', () => {
  screen('expert', '3d');
  expect(prepareTable3D).toHaveBeenCalledExactlyOnceWith({ opponent: 'esperto' }, expect.any(AbortSignal));
  screen('multiplayer', '3d');
  expect(prepareTable3D).toHaveBeenLastCalledWith({ opponent: 'maschera' }, expect.any(AbortSignal));
  expect(dismissTable3D).not.toHaveBeenCalled();
});

it('makes nothing in 2D, and lets go of what was made before the choice', () => {
  screen('expert', '2d');
  expect(prepareTable3D).not.toHaveBeenCalled();
  expect(dismissTable3D).toHaveBeenCalledExactlyOnceWith(false);
});

it('leaves a match to its view, until the classic table is chosen there', () => {
  screen(null, '3d');
  expect(dismissTable3D).not.toHaveBeenCalled();
  // Perhaps because the 3D one was not ready yet
  screen(null, '2d');
  expect(dismissTable3D).toHaveBeenCalledExactlyOnceWith(true);
  expect(prepareTable3D).not.toHaveBeenCalled();
});

it('begins at once for what the start screen comes up with, and lets a new choice rest', () => {
  screen('heuristic', '3d', 1);
  expect(prepareTable3D).toHaveBeenLastCalledWith({ opponent: 'furbo' }, expect.any(AbortSignal));
  screen('expert', '3d', 400);
  screen('random', '3d', 400);
  expect(prepareTable3D).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(200);
  expect(prepareTable3D).toHaveBeenCalledTimes(2);
  expect(prepareTable3D).toHaveBeenLastCalledWith({ opponent: 'scimmietta' }, expect.any(AbortSignal));
  // Back from a match: chosen before as well
  screen(null, '3d');
  screen('random', '3d', 1);
  expect(prepareTable3D).toHaveBeenCalledTimes(3);
});

it('begins only for the choice that has rested', () => {
  const begun: string[] = [];
  let end = () => {};
  for (const who of ['furbo', 'esperto', 'scimmietta']) {
    end();
    end = atRest(() => void begun.push(who));
    vi.advanceTimersByTime(400);
  }
  expect(begun).toEqual([]);
  vi.advanceTimersByTime(200);
  expect(begun).toEqual(['scimmietta']);
  // Not in a loop
  vi.advanceTimersByTime(3_600_000);
  expect(begun).toEqual(['scimmietta']);
});

it('waits for a quiet moment, where the browser can tell', () => {
  let quiet: (() => void) | null = null;
  vi.stubGlobal('requestIdleCallback', (fn: () => void) => {
    quiet = fn;
    return 7;
  });
  const cancel = vi.fn();
  vi.stubGlobal('cancelIdleCallback', cancel);
  const begin = vi.fn();
  const end = atRest(begin);
  vi.advanceTimersByTime(1000);
  expect(begin).not.toHaveBeenCalled();
  quiet!();
  expect(begin).toHaveBeenCalledOnce();
  end();
  atRest(begin)();
  expect(cancel).toHaveBeenCalledExactlyOnceWith(7);
});

it('leaves a hidden tab alone, and begins when the visitor comes back', () => {
  page.hidden = true;
  const begin = vi.fn();
  atRest(begin);
  vi.advanceTimersByTime(10_000);
  expect(begin).not.toHaveBeenCalled();
  show(true);
  vi.advanceTimersByTime(300);
  show(false);
  vi.advanceTimersByTime(10_000);
  expect(begin).not.toHaveBeenCalled();
  show(true);
  vi.advanceTimersByTime(600);
  expect(begin).toHaveBeenCalledOnce();
  // It may have been let go meanwhile
  show(false);
  show(true);
  vi.advanceTimersByTime(600);
  expect(begin).toHaveBeenCalledTimes(2);
});

it('ends with the start screen, also what has begun', () => {
  const signals: AbortSignal[] = [];
  const begin = (over: AbortSignal) => void signals.push(over);
  const end = atRest(begin);
  vi.advanceTimersByTime(600);
  expect(signals[0].aborted).toBe(false);
  end();
  expect(signals[0].aborted).toBe(true);
  expect(changed).toBeNull();
  atRest(begin)();
  vi.advanceTimersByTime(10_000);
  expect(signals).toHaveLength(1);
});
