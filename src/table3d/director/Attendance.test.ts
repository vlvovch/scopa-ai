import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Attendance } from './Attendance';

describe('Attendance', () => {
  let page: EventTarget & { hidden: boolean; elementFromPoint: (x: number, y: number) => unknown };
  /** What lies on top in the middle of the window. */
  let above: unknown;
  let clock = 0;
  const table = { name: 'table' };
  const dialog = { name: 'dialog' };
  const root = { contains: (element: unknown) => element === table };
  let view: HTMLElement | null;
  let player: Attendance;

  beforeEach(() => {
    above = table;
    clock = 5000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    page = Object.assign(new EventTarget(), {
      hidden: false,
      elementFromPoint: (x: number, y: number) => (x === 60 && y === 40 ? above : null),
    });
    vi.stubGlobal('document', page);
    view = { parentElement: root, getBoundingClientRect: () => ({ left: 10, top: 0, width: 100, height: 80 }) } as unknown as HTMLElement;
    player = new Attendance(() => view);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['pointerdown', 'keydown', 'visibilitychange'])('tells a %s once', (type) => {
    expect(player.hasStirred()).toBe(false);
    page.dispatchEvent(new Event(type));
    expect(player.hasStirred()).toBe(true);
    expect(player.hasStirred()).toBe(false);
  });

  it('knows a mouse that moves from one that rests, which is not a deed', () => {
    expect(player.isMoving).toBe(false);
    page.dispatchEvent(new Event('pointermove'));
    expect(player.isMoving).toBe(true);
    expect(player.hasStirred()).toBe(false);
    clock += 900;
    expect(player.isMoving).toBe(false);
  });

  it('sees when a dialog lies over the table, and when nobody looks', () => {
    expect(player.seesTable()).toBe(true);
    above = dialog;
    expect(player.seesTable()).toBe(false);
    above = table;
    page.hidden = true;
    expect(player.seesTable()).toBe(false);
    page.hidden = false;
    view = null;
    expect(player.seesTable()).toBe(false);
  });

  it('lets go of the page', () => {
    player.dispose();
    for (const type of ['pointerdown', 'keydown', 'visibilitychange', 'pointermove']) page.dispatchEvent(new Event(type));
    expect(player.hasStirred()).toBe(false);
    expect(player.isMoving).toBe(false);
  });
});
