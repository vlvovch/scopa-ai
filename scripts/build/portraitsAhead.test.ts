import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateStoredSettings, tableViewFromSearch, type TableView } from '../../src/hooks/useSettings';
import { CPU_SITTERS } from '../../src/table3d/ui/portraits';
import { withPortraitsAhead } from './portraitsAhead';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const files = [...CPU_SITTERS, 'gemini', 'apple'].flatMap((id) => [`assets/table3d-${id}-A_b3-9Zz.webp`, `assets/table3d-${id}-Qq.js`]);
const three = CPU_SITTERS.map((id) => `/3d/assets/table3d-${id}-A_b3-9Zz.webp`);

/** What the page of a build asks for when a visitor comes: the script runs here as it would there. */
function asked(opensWith: string | undefined, search = '', stored: string | null | Error = null): string[] {
  const page = withPortraitsAhead(html, files, '/3d/', opensWith);
  const [, script] = /<\/title>\n {2}<script>([^]*?)<\/script>/.exec(page)!;
  const pictures: Array<{ src: string; fetchPriority: string }> = [];
  class Image {
    src = '';
    fetchPriority = '';
    constructor() {
      pictures.push(this);
    }
  }
  const getItem = (key: string) => {
    if (stored instanceof Error) throw stored;
    return key === 'scopa-settings' ? stored : null;
  };
  const window: { __portraits?: unknown[] } = {};
  new Function('window', 'location', 'localStorage', 'Image', script)(window, { search }, { getItem }, Image);
  expect(window.__portraits ?? []).toEqual(pictures);
  for (const { fetchPriority } of pictures) expect(fetchPriority).toBe('high');
  return pictures.map(({ src }) => src);
}

describe('withPortraitsAhead', () => {
  it('has the page ask for the three portraits where it opens with the 3D table, before the app is asked for', () => {
    expect(asked('3d')).toEqual(three);
    const page = withPortraitsAhead(html, files, '/3d/', '3d');
    expect(page.indexOf('__portraits')).toBeLessThan(page.indexOf('type="module"'));
  });

  it('asks for nothing at the classic table', () => {
    expect(asked(undefined)).toEqual([]);
    expect(asked('3d', '', JSON.stringify({ tableView: '2d' }))).toEqual([]);
    expect(asked('3d', '?table=2d')).toEqual([]);
  });

  it('decides as the app does', () => {
    for (const search of ['', '?table=3d', '?stats=1&table=2D', '?table=3dx', '?notable=3d&x=1']) {
      for (const tableView of [undefined, '2d', '3d'] as Array<TableView | undefined>) {
        const stored = JSON.stringify({ tableView });
        // What the settings make of it in a build that opens with the classic table, as here
        const settings = migrateStoredSettings(JSON.parse(stored) as Record<string, unknown>);
        const in3d = (tableViewFromSearch(search) ?? settings.tableView) === '3d';
        expect([search, stored, asked('2d', search, stored)]).toEqual([search, stored, in3d ? three : []]);
      }
    }
  });

  it('asks for them too when a language model is stored: that is the opponent in one game, and the other may come up', () => {
    expect(asked('3d', '', JSON.stringify({ cpuAI: 'claude' }))).toEqual(three);
  });

  it('gets along without settings, with broken ones, and without storage', () => {
    for (const stored of [null, 'null', '{', new Error('blocked')]) {
      expect(asked('3d', '', stored)).toEqual(three);
      expect(asked('2d', '', stored)).toEqual([]);
    }
  });

  it('stops the build when a portrait has another name, or the page no title', () => {
    expect(() => withPortraitsAhead(html, files.slice(2), '/', '3d')).toThrow(/scimmietta/);
    expect(() => withPortraitsAhead('<head></head>', files, '/', '3d')).toThrow(/title/);
  });
});
