// At a table that was made on the start screen the game must know before the
// first picture that nothing is to be waited for, or the loading picture
// flashes up.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Table3DControl } from './useTable3D';
import { useEngine } from './useEngine';

const world = vi.hoisted(() => ({
  isUp: true,
  /** Effects by the time they run: before the browser paints, and after. */
  before: [] as Array<() => void>,
  after: [] as Array<() => void>,
  acquire: vi.fn((): unknown => world.engine),
  engine: {
    canvas: { addEventListener: () => {}, removeEventListener: () => {} },
    configure: () => Promise.resolve(),
    attach: vi.fn(() => () => {}),
    onProgress: (fn: (fraction: number) => void) => {
      fn(0.53);
      return () => {};
    },
    get isUp(): boolean {
      return world.isUp;
    },
  },
}));

vi.mock('react', () => ({
  useState: (value: unknown) => [value, () => {}],
  useRef: (current: unknown) => ({ current }),
  useCallback: (fn: unknown) => fn,
  useLayoutEffect: (effect: () => void) => void world.before.push(effect),
  useEffect: (effect: () => void) => void world.after.push(effect),
}));
vi.mock('../TableEngine', () => ({ acquireTableEngine: world.acquire, releaseEngine: () => {} }));

const control = { setReady: vi.fn(), fail: vi.fn() };
const progress = vi.fn();
const wanted = {};

/** Everything a view does before it is painted for the first time. */
function firstPicture() {
  // eslint-disable-next-line react-hooks/rules-of-hooks -- without React: its hooks are stand-ins here
  useEngine({ current: {} as HTMLElement }, { options: wanted } as never, control as unknown as Table3DControl, progress);
  world.before.forEach((effect) => effect());
}

beforeEach(() => {
  world.before = [];
  world.after = [];
  vi.clearAllMocks();
});

it('is ready before the first picture if the table is', () => {
  world.isUp = true;
  firstPicture();
  expect(world.engine.attach).toHaveBeenCalledOnce();
  // One that was made for another tier would not do
  expect(world.acquire).toHaveBeenCalledExactlyOnceWith(wanted);
  expect(control.setReady.mock.calls).toEqual([[true]]);
});

it('waits otherwise, and knows by then how far the table is', async () => {
  world.isUp = false;
  firstPicture();
  expect(control.setReady.mock.calls).toEqual([[false]]);
  expect(progress).toHaveBeenCalledExactlyOnceWith(0.53);
  await Promise.resolve();
  expect(control.setReady).toHaveBeenLastCalledWith(true);
});
