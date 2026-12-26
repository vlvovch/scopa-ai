import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { testVersionHtml } from './testVersionHtml';

describe('testVersionHtml', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

  it('leaves out what would touch the live site, and stays out of search engines', () => {
    const out = testVersionHtml(html);
    for (const marker of ['serviceWorker', 'rel="manifest"', 'apple-itunes-app']) {
      expect(html, marker).toContain(marker);
      expect(out, marker).not.toContain(marker);
    }
    expect(out.match(/<meta name="robots" content="noindex" \/>/g)).toHaveLength(1);
    expect(out).toContain('/src/main.tsx');
  });

  it('throws when a tag it must remove is written differently', () => {
    expect(() => testVersionHtml(html.replace('rel="manifest"', 'rel=manifest'))).toThrow(/manifest/);
  });
});
