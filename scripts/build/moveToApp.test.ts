// public/move-to-app.html hands over what the first Android app left in the
// browser. No build step touches it, and its two counterparts are in other
// languages, so this runs its script and compares the three.
import { describe, it, expect } from 'vitest';
import { createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { MOVED_KEYS, applyMovedData } from '../../src/platform/movedData';
import { SECRET_FIELDS } from '../../src/platform/storage';
import { APP_URL_SCHEME, GOOGLE_PLAY_ID, PUBLIC_ORIGINS } from '../../src/platform/links';

const read = (file: string) => readFileSync(fileURLToPath(new URL(`../../${file}`, import.meta.url)), 'utf8');
const html = read('public/move-to-app.html');
const java = read('android/app/src/main/java/net/vovchenko/scopaai/PreviousAppPlugin.java');
const script = html.match(/<script>([\s\S]*)<\/script>/)![1];

/** The page with this in its storage, asked with this fragment. */
async function open(stored: Record<string, string>, hash: string) {
  const el = () => ({ textContent: '', href: '', hidden: true, children: [] as string[], appendChild(li: object) { this.children.push(''); const own = this.children, i = own.length - 1; return Object.defineProperty(li, 'textContent', { set: (v: string) => { own[i] = v; } }); } });
  const page: Record<string, ReturnType<typeof el>> = { title: el(), text: el(), found: el(), go: el(), note: el() };
  const document = { getElementById: (id: string) => page[id], createElement: () => ({}), documentElement: { lang: '' } };
  const localStorage = { getItem: (key: string) => stored[key] ?? null };
  const parts = new Function('document', 'localStorage', 'location', 'navigator', `${script.replace(/\nshow\(\);\s*$/, '\n')}\nreturn { KEYS, API_KEYS, SEAL, APP, TEXTS, pack, ready: show() };`)(document, localStorage, { hash }, { language: 'en-US' });
  await parts.ready;
  return { page, document, ...parts };
}

/** As PreviousAppPlugin.java does. */
function unseal(sealed: string, key: Buffer): string {
  const bytes = Buffer.from(sealed, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from('scopa-move-1'));
  decipher.setAuthTag(bytes.subarray(-16));
  return gunzipSync(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()])).toString('utf8');
}

const key = randomBytes(32);
const HASH = `#k=${key.toString('base64url')}&l=it`;
const games = (n: number) => JSON.stringify({ games: Array.from({ length: n }, (_, i) => ({ id: `game-${1.7e12 + i}-${randomBytes(5).toString('hex')}`, opponentType: 'expert', playerScore: 11 + (i % 5), opponentScore: i % 11, roundsPlayed: 1 + (i % 4), targetScore: 11, timestamp: 1.7e12 + i * 61e4 })), lastUpdated: 1 });
const linkOf = (href: string) => href.match(/^intent:\/\/import\/([\w-]+)#Intent;scheme=(\w+);package=([\w.]+);end$/)!;

describe('move-to-app.html', () => {
  it('agrees with the app and its plugin', async () => {
    const page = await open({}, '');
    expect([...page.KEYS].sort()).toEqual([...MOVED_KEYS].sort());
    expect([...page.API_KEYS].sort()).toEqual([...SECRET_FIELDS].sort());
    expect(java).toContain(`SEAL = "${page.SEAL}"`);
    expect(java).toContain(`PAGE = "${PUBLIC_ORIGINS.scopa}/move-to-app.html"`);
    expect(page.APP).toBe(GOOGLE_PLAY_ID);
    expect(Object.keys(page.TEXTS.it)).toEqual(Object.keys(page.TEXTS.en));
  });

  it('may send nothing anywhere, and stays out of the search engines', () => {
    expect(html).toContain(`content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'"`);
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(read('public/sitemap.xml')).not.toContain('move-to-app');
  });

  it('sends what it found to the app, and nothing else', async () => {
    const stored = {
      'scopa-game-stats': games(3),
      'scopa-settings': '{"deck":"sarde","openaiApiKey":"sk-é✓"}',
      'scopa-game-state': '{"status":"playing","round":{},"players":{}}',
      'scopa-mp-session': '{"roomCode":"SCOPA-AB12"}',
    };
    const { page, document } = await open(stored, HASH);
    expect(document.documentElement.lang).toBe('it');
    expect(page.found.children).toEqual(['3 partite a Scopa', 'Le tue impostazioni', '1 chiave API', 'La partita in corso']);
    const [, sealed, scheme, app] = linkOf(page.go.href);
    expect([scheme, app]).toEqual([APP_URL_SCHEME, GOOGLE_PLAY_ID]);
    const sent = JSON.parse(unseal(sealed, key));
    expect(sent).toEqual({ v: 1, left: 0, data: Object.fromEntries(Object.entries(stored).filter(([k]) => k !== 'scopa-mp-session')) });
    const map = new Map<string, string>();
    expect(applyMovedData(JSON.stringify(sent), { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v), remove: () => {} }))
      .toMatchObject({ scopa: 3, settings: true, apiKeys: 1, match: 'moved' });
    expect(() => unseal(sealed, randomBytes(32))).toThrow();
  });

  it('carries thousands of games, and the newest of more than that', async () => {
    const some = await open({ 'scopa-game-stats': games(3000) }, HASH);
    const whole = JSON.parse(unseal(linkOf(some.page.go.href)[1], key));
    expect(whole.left).toBe(0);
    const cut = JSON.parse(unseal(await some.pack({ 'scopa-game-stats': games(3000) }, key.toString('base64url'), 20000), key));
    const kept = JSON.parse(cut.data['scopa-game-stats']).games;
    expect(kept.length + cut.left).toBe(3000);
    expect(kept.at(-1).timestamp).toBe(1.7e12 + 2999 * 61e4);
  });

  it('has nothing to give without a key, and says so when there is nothing', async () => {
    for (const hash of ['', '#k=short', `#k=${key.toString('base64url')}"><b>`]) {
      const { page } = await open({ 'scopa-game-stats': games(1) }, hash);
      expect(page.go.href).toBe('/scopa');
      expect(page.found.hidden).toBe(true);
    }
    const { page } = await open({}, HASH);
    expect(page.title.textContent).toBe('Niente da trasferire');
    expect(JSON.parse(unseal(linkOf(page.go.href)[1], key)).data).toEqual({});
  });
});
