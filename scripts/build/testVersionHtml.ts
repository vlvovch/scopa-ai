import { stripWebOnlyBlocks } from './webOnlyHtml';

/**
 * The page of a test version that lives in a folder of the live site
 * (VITE_SITE_FOLDER, see .env.3d). It must leave the live site alone: no
 * service worker (one from here would delete the live version's offline
 * cache, which has the same name), nothing that installs it as an app (the
 * manifest and Safari's banner both lead to the live version), and no entry
 * in search engines. Used by vite.config.ts and unit-tested.
 */
export function testVersionHtml(html: string): string {
  let out = stripWebOnlyBlocks(html);
  for (const tag of [/<link rel="manifest"[^>]*>/, /<meta name="apple-itunes-app"[^>]*>/]) {
    if (!tag.test(out)) throw new Error(`testVersionHtml: ${tag.source} not found in index.html`);
    out = out.replace(tag, '');
  }
  if (!out.includes('</title>')) throw new Error('testVersionHtml: no title in index.html');
  return out.replace('</title>', '</title>\n  <meta name="robots" content="noindex" />');
}
