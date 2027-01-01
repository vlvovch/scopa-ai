// Returning players are told of the 3D table once, and nobody else is.
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en';
import { it as italian } from '../../i18n/it';

type Page = { online?: boolean; saveData?: boolean; webgl?: boolean; visit?: Map<string, string> };

/** What the browser keeps, and a page that is loaded with it: whether somebody returns is found out then. */
async function load(kept: Record<string, string>, { online = true, saveData = false, webgl = true, visit = new Map() }: Page = {}) {
  const store = new Map(Object.entries(kept));
  const contexts = vi.fn(() => (webgl ? { getExtension: () => null } : null));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
  // The same visit has the same one, over all its page loads
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => visit.get(key) ?? null,
    setItem: (key: string, value: string) => void visit.set(key, value),
  });
  vi.stubGlobal('navigator', { onLine: online, connection: { saveData } });
  vi.stubGlobal('document', { createElement: () => ({ getContext: contexts }), getElementById: () => null });
  vi.resetModules();
  const { shouldAnnounceTable3D, markTable3DKnown } = await import('./announced');
  const { Table3DAnnouncement } = await import('./Table3DAnnouncement');
  const shown = (tableView: '2d' | '3d' = '2d') =>
    renderToStaticMarkup(<Table3DAnnouncement tableView={tableView} onTry={() => {}} />);
  return { store, visit, contexts, shouldAnnounceTable3D, markTable3DKnown, shown };
}

/** Played Scopa before, and has been told of Briscola. */
const PLAYER = { 'scopa-game-stats': '{"games":[{}]}', 'other-game-announced': '1' };
/** What the start screen alone leaves behind: nothing of it says that a match was played. */
const LOOKED_AROUND = {
  'selected-game': 'scopa',
  'scopa-settings': '{}',
  'scopa-game-stats': '{"games":[],"lastUpdated":1}',
  'scopa-spectator-ais': '{}',
  'scopa-spectator-models': '{}',
  'briscola-game-stats': '{"matches":[],"lastUpdated":1}',
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('who is told of the 3D table', () => {
  it.each([
    ['a Scopa player', PLAYER],
    ['a Briscola player', { 'briscola-game-stats': '{"matches":[{}]}', 'selected-game': 'briscola' }],
    ['someone who has played only online', { 'mp-nickname': 'Anna', 'selected-game': 'scopa' }],
  ])('%s who comes back', async (_who, kept) => {
    expect((await load(kept)).shouldAnnounceTable3D()).toBe(true);
  });

  it('nobody on a first visit, also not after the first match of it', async () => {
    const page = await load({});
    expect(page.shouldAnnounceTable3D()).toBe(false);
    page.store.set('scopa-game-stats', PLAYER['scopa-game-stats']);
    page.store.set('selected-game', 'scopa');
    expect(page.shouldAnnounceTable3D()).toBe(false);
    const kept = Object.fromEntries(page.store);
    // Nor when the page is loaded again in that visit, but the next time
    expect((await load(kept, { visit: page.visit })).shouldAnnounceTable3D()).toBe(false);
    expect((await load(kept)).shouldAnnounceTable3D()).toBe(true);
  });

  it('nobody who has only looked around', async () => {
    expect((await load(LOOKED_AROUND)).shouldAnnounceTable3D()).toBe(false);
  });

  it('nobody who is about to be taken back to an online match', async () => {
    expect((await load({ ...PLAYER, 'scopa-mp-session': '{"roomCode":"SCOPA-ABCD"}' })).shouldAnnounceTable3D()).toBe(false);
  });

  it('a tab that was left open counts as another visit the next day', async () => {
    const page = await load({});
    vi.useFakeTimers({ now: Date.now() + 24 * 60 * 60 * 1000 });
    expect((await load(PLAYER, { visit: page.visit })).shouldAnnounceTable3D()).toBe(true);
  });

  it('nobody who has had it on, or was told of it', async () => {
    const page = await load(PLAYER);
    page.markTable3DKnown();
    expect(page.shouldAnnounceTable3D()).toBe(false);
    expect((await load(Object.fromEntries(page.store))).shouldAnnounceTable3D()).toBe(false);
    // A phone that had it before this was written down
    expect((await load({ ...PLAYER, 'table3d-aptitude-2': '{}' })).shouldAnnounceTable3D()).toBe(false);
  });

  it('not in the visit in which the other game is announced', async () => {
    const page = await load({ 'scopa-game-stats': PLAYER['scopa-game-stats'] });
    expect(page.shouldAnnounceTable3D()).toBe(false);
    page.store.set('other-game-announced', '1');
    expect(page.shouldAnnounceTable3D()).toBe(false);
    const kept = Object.fromEntries(page.store);
    // A new version of the site loads the page again, seconds later
    expect((await load(kept, { visit: page.visit })).shouldAnnounceTable3D()).toBe(false);
    expect((await load(kept)).shouldAnnounceTable3D()).toBe(true);
  });

  it('nobody for whom it would not come: offline, saving data, without WebGL 2', async () => {
    expect((await load(PLAYER, { online: false })).shouldAnnounceTable3D()).toBe(false);
    expect((await load(PLAYER, { saveData: true })).shouldAnnounceTable3D()).toBe(false);
    expect((await load(PLAYER, { webgl: false })).shouldAnnounceTable3D()).toBe(false);
  });

  it('asks for a drawing context only when everything else says yes', async () => {
    for (const page of [await load({}), await load({ ...PLAYER, 'table3d-known': '1' }), await load(PLAYER, { online: false })]) {
      page.shouldAnnounceTable3D();
      expect(page.contexts).not.toHaveBeenCalled();
    }
    const told = await load(PLAYER);
    told.shouldAnnounceTable3D();
    expect(told.contexts).toHaveBeenCalled();
  });

  it('players of the apps also without a network: there it comes all the same', async () => {
    vi.stubEnv('VITE_NATIVE', 'true');
    expect((await load(PLAYER, { online: false, saveData: true })).shouldAnnounceTable3D()).toBe(true);
    expect((await load(PLAYER, { online: false, webgl: false })).shouldAnnounceTable3D()).toBe(false);
  });

  it('nobody in a build without the table', async () => {
    vi.stubEnv('VITE_TABLE_3D', 'false');
    expect((await load(PLAYER)).shouldAnnounceTable3D()).toBe(false);
  });

  it('nobody where the browser keeps nothing: they would be told every time', async () => {
    const page = await load(PLAYER);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(page.shouldAnnounceTable3D()).toBe(false);
    expect(() => page.markTable3DKnown()).not.toThrow();
  });
});

describe('the notice', () => {
  it('writes the answer down however it is closed, and only "Try 3D" changes the table', () => {
    const src = readFileSync(join(__dirname, 'Table3DAnnouncement.tsx'), 'utf8');
    expect(src).toMatch(/const close = \(\) => \{\s+markTable3DKnown\(\);\s+setOpen\(false\);/);
    expect(src).toMatch(/e\.key !== 'Escape'\) return;\s+markTable3DKnown\(\);\s+setOpen\(false\);/);
    expect(src.match(/onClick=\{close\}/g)).toHaveLength(2);
    expect(src.match(/onTry\(\)/g)).toHaveLength(1);
  });

  it('shows the table, says what it is and has two answers', async () => {
    const html = (await load(PLAYER)).shown();
    expect(html).toContain('role="dialog"');
    expect(html).toMatch(/<img[^>]*table3d-announcement[^>]*alt=""/);
    for (const text of [en.table3d.announceTitle, en.table3d.announceBody, en.table3d.announceTry, en.common.announceLater]) expect(html).toContain(text);
  });

  it('stays away with the 3D table on', async () => {
    expect((await load(PLAYER)).shown('3d')).toBe('');
  });

  it('exists in Italian', () => {
    expect(italian.table3d.announceTitle).toBe('Novità: il tavolo 3D');
    expect(italian.table3d.announceBody).not.toBe(en.table3d.announceBody);
  });

  it('is on the start screens of both games, and whoever chooses 3D in any way counts as told', () => {
    const src = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8');
    for (const screen of ['components/UI/StartScreen.tsx', 'games/briscola/StartScreen.tsx']) {
      expect(src(screen)).toContain("<Table3DAnnouncement tableView={tableView} onTry={() => chooseTable('3d')} />");
    }
    expect(src('table3d/ui/useTable3D.ts')).toMatch(/if \(view === '3d'\) markTable3DKnown\(\);/);
  });
});
