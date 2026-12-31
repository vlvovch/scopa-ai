/**
 * The page of the other game on the main site.
 *
 * The server answers every path that is not a file with the same
 * index.html, so https://playscopa.net/briscola told search engines and
 * link previews "Scopa AI", with the root as its canonical address, while
 * the app showed Briscola. playscopa.net is meant to become the home of
 * both games (playbriscola.com is to redirect there one day), so its build
 * writes a second copy of the app page, <outDir>/briscola/index.html, that
 * differs only in what the head says about the game: title, description,
 * share card, tab icons, theme colour and canonical address. What belongs to
 * installing the site stays the site's (manifest, apple-touch-icon,
 * apple-mobile-web-app-title): a home-screen icon added from /briscola opens
 * the manifest's start page, so it must not be labelled Briscola. The server sends
 * it for /briscola (`try_files {path} {path}/index.html /index.html`, see
 * docs/deployment.md); without that rule the path keeps getting index.html,
 * as before.
 *
 * The same build writes the Italian pages: <outDir>/it/index.html
 * (https://playscopa.net/it/), the Scopa page with an Italian title and
 * description, `<html lang="it">` and its own canonical address, and
 * <outDir>/it/briscola/index.html (https://playscopa.net/it/briscola), the
 * same for Briscola; the app opens in Italian there
 * (src/i18n/LanguageContext.tsx). Each page and its translation name each
 * other (hreflang, below): the home page and /it/, /briscola and
 * /it/briscola. The same `try_files` rule serves them.
 *
 * Used by vite.config.ts (otherGamePage, italianHomePage) and unit-tested.
 */
export interface GameHead {
  /** The game's name, e.g. "Briscola AI" (og:site_name, image alt text). */
  name: string;
  /** The page title search engines show, e.g. "Briscola Online: … | Briscola AI" (<title>, og:title, twitter:title). */
  title: string;
  description: string;
  themeColor: string;
  /** Canonical address of the page, e.g. https://playscopa.net/briscola. */
  url: string;
  /** Site path of the folder with the game's pwa-192.png and pwa-512.png, e.g. /variants/briscola. */
  icons: string;
  /** Site path of the game's SVG icon, e.g. /variants/briscola/briscola-icon.svg. */
  svgIcon: string;
  /** The page's language, when it is not the one of index.html, e.g. "it" (<html lang>). */
  lang?: string;
}

/** Site path of the Italian home page on the main site; its canonical form, with the slash. */
export const ITALIAN_HOME = '/it/';
/** Site path of the Italian Briscola page on the main site; like /briscola, without a slash. */
export const ITALIAN_BRISCOLA = '/it/briscola';

/** The addresses of a page in English and in Italian; the English one is also the page for other languages. */
export interface Translations {
  en: string;
  it: string;
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Every place where the head of index.html names the game: what precedes the value, and the value to put there. */
function replacements(head: GameHead): Array<[before: string, value: string]> {
  const image = `${new URL(head.url).origin}${head.icons}/pwa-512.png`;
  return [
    ['<title>', head.title],
    ['<meta name="description" content="', head.description],
    ['<meta name="theme-color" content="', head.themeColor],
    ['<link rel="canonical" href="', head.url],
    ['<meta property="og:site_name" content="', head.name],
    ['<meta property="og:title" content="', head.title],
    ['<meta property="og:description" content="', head.description],
    ['<meta property="og:url" content="', head.url],
    ['<meta property="og:image" content="', image],
    ['<meta property="og:image:alt" content="', head.name],
    ['<meta name="twitter:title" content="', head.title],
    ['<meta name="twitter:description" content="', head.description],
    ['<meta name="twitter:image" content="', image],
    ['<link rel="icon" type="image/png" sizes="512x512" href="', `${head.icons}/pwa-512.png`],
    ['<link rel="icon" type="image/png" sizes="192x192" href="', `${head.icons}/pwa-192.png`],
    ['<link rel="icon" type="image/svg+xml" href="', head.svgIcon],
    ...(head.lang ? [['<html lang="', head.lang] as [string, string]] : []),
  ];
}

/**
 * The built index.html with its head rewritten for another game. Throws when
 * a tag it expects is missing or appears twice, so a change to index.html
 * cannot ship a page that names one game in its title and the other in its
 * share card.
 */
export function withGameHead(html: string, head: GameHead): string {
  let out = html;
  for (const [before, value] of replacements(head)) {
    const start = out.indexOf(before);
    if (start < 0 || out.indexOf(before, start + 1) >= 0) {
      throw new Error(`withGameHead: expected exactly one ${before.trim()} in index.html`);
    }
    const from = start + before.length;
    // The value runs to the end of the attribute, or of the element for <title>.
    const to = out.indexOf(before === '<title>' ? '<' : '"', from);
    if (to < 0) throw new Error(`withGameHead: unterminated ${before.trim()} in index.html`);
    out = out.slice(0, from) + escapeHtml(value) + out.slice(to);
  }
  return out;
}

const CANONICAL = '<link rel="canonical" href="';
const ALTERNATE = /\n[ \t]*<link rel="alternate" hreflang="[^"]+" href="[^"]+" \/>/g;

/**
 * The page with the links that name its English and Italian versions as
 * translations of each other (hreflang), right after its canonical link.
 * Both versions carry the same three, so each names the other.
 */
export function withLanguageAlternates(html: string, pages: Translations): string {
  const start = html.indexOf(CANONICAL);
  if (start < 0 || html.indexOf(CANONICAL, start + 1) >= 0) {
    throw new Error('withLanguageAlternates: expected exactly one <link rel="canonical"> in index.html');
  }
  if (html.match(ALTERNATE)) throw new Error('withLanguageAlternates: index.html already has hreflang links');
  const lineStart = html.lastIndexOf('\n', start) + 1;
  const indent = html.slice(lineStart, start);
  const lineEnd = html.indexOf('\n', start);
  if (lineEnd < 0) throw new Error('withLanguageAlternates: index.html ends on its canonical link');
  const links = [
    ['en', pages.en],
    ['it', pages.it],
    ['x-default', pages.en],
  ].map(([lang, href]) => `\n${indent}<link rel="alternate" hreflang="${lang}" href="${escapeHtml(href)}" />`);
  return html.slice(0, lineEnd) + links.join('') + html.slice(lineEnd);
}

/** The page without those links: for a page built from another one, before it gets its own. */
export function withoutLanguageAlternates(html: string): string {
  return html.replace(ALTERNATE, '');
}
