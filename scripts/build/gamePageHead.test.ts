// https://playscopa.net/briscola is the app page with Briscola's head,
// https://playscopa.net/it/ the Italian home page and
// https://playscopa.net/it/briscola the Italian Briscola page (see
// gamePageHead.ts). The build writes them from the finished index.html, so
// this test rebuilds their heads from the real index.html and .env files.

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ITALIAN_BRISCOLA, ITALIAN_HOME, withGameHead, withLanguageAlternates, withoutLanguageAlternates, type GameHead, type Translations } from './gamePageHead';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** The VITE_ values of one build variant, as Vite reads them from its .env file. */
function envOf(game: string): Record<string, string> {
  const lines = readFileSync(path.join(ROOT, `.env.${game}`), 'utf8').split('\n');
  return Object.fromEntries(
    lines
      .map((line) => line.match(/^(VITE_[A-Z_]+)=(.*)$/))
      .filter((match): match is RegExpMatchArray => match !== null)
      .map((match) => [match[1], match[2].replace(/^"(.*)"$/, '$1')]),
  );
}

/** index.html as the Scopa build leaves it: every %VITE_X% replaced. */
function builtScopaPage(): string {
  const env = envOf('scopa');
  return readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/%(VITE_[A-Z_]+)%/g, (_, key: string) => env[key] ?? '');
}

const scopa = envOf('scopa');
const briscola = envOf('briscola');
const HOME_TRANSLATIONS: Translations = { en: `${scopa.VITE_SITE_URL}/`, it: `${scopa.VITE_SITE_URL}${ITALIAN_HOME}` };
const BRISCOLA_TRANSLATIONS: Translations = { en: `${scopa.VITE_SITE_URL}/briscola`, it: `${scopa.VITE_SITE_URL}${ITALIAN_BRISCOLA}` };
/** The hreflang links that the English and Italian pages of a game both carry. */
const alternatesOf = (pages: Translations) => [
  `<link rel="alternate" hreflang="en" href="${pages.en}" />`,
  `<link rel="alternate" hreflang="it" href="${pages.it}" />`,
  `<link rel="alternate" hreflang="x-default" href="${pages.en}" />`,
];
const headOf = (page: string) => page.slice(0, page.indexOf('</head>'));
/** The home page as the Scopa web build writes it: with the hreflang links of itself and /it/ (vite.config.ts, italianHomePage). */
const mainPage = () => withLanguageAlternates(builtScopaPage(), HOME_TRANSLATIONS);
/** A Briscola page as the Scopa web build writes it (vite.config.ts, otherGamePage). */
const briscolaPage = (head: GameHead) => withLanguageAlternates(withGameHead(withoutLanguageAlternates(mainPage()), head), BRISCOLA_TRANSLATIONS);
const BRISCOLA_PAGE: GameHead = {
  name: briscola.VITE_APP_NAME,
  title: briscola.VITE_PAGE_TITLE,
  description: briscola.VITE_APP_DESCRIPTION,
  themeColor: briscola.VITE_THEME_COLOR,
  url: `${scopa.VITE_SITE_URL}/briscola`,
  icons: '/variants/briscola',
  svgIcon: '/variants/briscola/briscola-icon.svg',
};

describe('the Briscola page of the Scopa site', () => {
  const source = mainPage();
  const page = briscolaPage(BRISCOLA_PAGE);
  const head = headOf(page);

  it('names Briscola in its title, description and share card', () => {
    expect(briscola.VITE_PAGE_TITLE).toMatch(/^Briscola Online: .{10,} \| Briscola AI$/);
    expect(head).toContain(`<title>${briscola.VITE_PAGE_TITLE}</title>`);
    expect(head).toContain(`<meta name="description" content="${briscola.VITE_APP_DESCRIPTION}" />`);
    expect(head).toContain(`<meta property="og:title" content="${briscola.VITE_PAGE_TITLE}" />`);
    expect(head).toContain('<meta property="og:site_name" content="Briscola AI" />');
    expect(head).toContain(`<meta name="twitter:description" content="${briscola.VITE_APP_DESCRIPTION}" />`);
    expect(head).toContain('<meta name="theme-color" content="#1A237E" />');
  });

  it('is its own canonical address on the main site, and names /it/briscola as its translation', () => {
    expect(head).toContain('<link rel="canonical" href="https://playscopa.net/briscola" />');
    expect(head).toContain('<meta property="og:url" content="https://playscopa.net/briscola" />');
    expect(head.match(/<link rel="alternate" hreflang=[^>]+>/g)).toEqual(alternatesOf(BRISCOLA_TRANSLATIONS));
    expect(BRISCOLA_TRANSLATIONS.it).toBe('https://playscopa.net/it/briscola');
  });

  it('shows the Briscola icons, from files this site serves', () => {
    expect(head).toContain('<meta property="og:image" content="https://playscopa.net/variants/briscola/pwa-512.png" />');
    expect(head).toContain('<link rel="icon" type="image/svg+xml" href="/variants/briscola/briscola-icon.svg" />');
    expect(head).toContain('<link rel="icon" type="image/png" sizes="192x192" href="/variants/briscola/pwa-192.png" />');
    for (const file of ['pwa-192.png', 'pwa-512.png', 'briscola-icon.svg']) {
      expect(existsSync(path.join(ROOT, 'public/variants/briscola', file)), file).toBe(true);
    }
  });

  it("leaves what belongs to installing the site as the site's", () => {
    // The manifest is the Scopa site's and starts at "/": a home-screen icon added from /briscola
    // opens that, so it keeps the site's icon and name.
    expect(head).toContain('<link rel="apple-touch-icon" sizes="192x192" href="/pwa-192.png" />');
    expect(head).toContain(`<meta name="apple-mobile-web-app-title" content="${scopa.VITE_APP_NAME}" />`);
    expect(head).toContain('<link rel="manifest" href="/manifest.json" />');
  });

  it('keeps nothing else of the Scopa page in its head, and changes nothing after it', () => {
    const rest = head
      .split('\n')
      .filter((line) => !/rel="apple-touch-icon"|name="apple-mobile-web-app-title"/.test(line))
      .join('\n');
    expect(rest).not.toContain(scopa.VITE_APP_NAME);
    expect(rest).not.toContain(scopa.VITE_PAGE_TITLE);
    expect(rest).not.toContain(scopa.VITE_APP_DESCRIPTION);
    expect(rest).not.toContain(`"${scopa.VITE_SITE_URL}/"`);
    expect(rest).not.toContain(scopa.VITE_THEME_COLOR);
    expect(rest).not.toMatch(/href="\/(pwa-\d+\.png|scopa-icon\.svg)"/);
    expect(rest).not.toContain(`"${scopa.VITE_SITE_URL}${ITALIAN_HOME}"`);
    expect(page.slice(page.indexOf('</head>'))).toBe(source.slice(source.indexOf('</head>')));
  });

  it('refuses a page whose head it does not recognise', () => {
    expect(() => withGameHead(source.replace('<link rel="canonical"', '<link rel="canonical-x"'), BRISCOLA_PAGE)).toThrow(/canonical/);
    expect(() => withGameHead(source.replace('</title>', '</title><title>again</title>'), BRISCOLA_PAGE)).toThrow(/title/);
  });

  it('escapes what it writes into the page', () => {
    const odd = withGameHead(source, { ...BRISCOLA_PAGE, description: 'Tricks & "trumps" <fast>' });
    expect(odd).toContain('<meta name="description" content="Tricks &amp; &quot;trumps&quot; &lt;fast&gt;" />');
  });
});

const ITALIAN_PAGE: GameHead = {
  name: scopa.VITE_APP_NAME,
  title: scopa.VITE_PAGE_TITLE_IT,
  description: scopa.VITE_APP_DESCRIPTION_IT,
  themeColor: scopa.VITE_THEME_COLOR,
  url: `${scopa.VITE_SITE_URL}${ITALIAN_HOME}`,
  icons: '',
  svgIcon: scopa.VITE_ICON_PATH,
  lang: 'it',
};

describe('the Italian home page of the Scopa site', () => {
  const main = mainPage();
  const page = withGameHead(main, ITALIAN_PAGE);
  const head = page.slice(0, page.indexOf('</head>'));
  const alternates = [
    '<link rel="alternate" hreflang="en" href="https://playscopa.net/" />',
    '<link rel="alternate" hreflang="it" href="https://playscopa.net/it/" />',
    '<link rel="alternate" hreflang="x-default" href="https://playscopa.net/" />',
  ];

  it('is in Italian, with a title and description of a sensible length', () => {
    expect(page).toContain('<html lang="it">');
    expect(main).toContain('<html lang="en">');
    const title = scopa.VITE_PAGE_TITLE_IT;
    expect(title).toMatch(/^Scopa online gratis: .{10,} \| Scopa AI$/);
    expect(title.length).toBeLessThanOrEqual(65);
    expect(scopa.VITE_APP_DESCRIPTION_IT.length).toBeGreaterThanOrEqual(110);
    expect(scopa.VITE_APP_DESCRIPTION_IT.length).toBeLessThanOrEqual(160);
    expect(head).toContain(`<title>${title}</title>`);
    expect(head).toContain(`<meta property="og:title" content="${title}" />`);
    expect(head).toContain(`<meta name="twitter:title" content="${title}" />`);
    expect(head).toContain(`<meta name="description" content="${scopa.VITE_APP_DESCRIPTION_IT}" />`);
    expect(head).toContain(`<meta property="og:description" content="${scopa.VITE_APP_DESCRIPTION_IT}" />`);
    expect(head).not.toContain(scopa.VITE_PAGE_TITLE);
    expect(head).not.toContain(scopa.VITE_APP_DESCRIPTION);
  });

  it('is its own canonical address, and it and the home page name each other', () => {
    expect(head).toContain('<link rel="canonical" href="https://playscopa.net/it/" />');
    expect(head).toContain('<meta property="og:url" content="https://playscopa.net/it/" />');
    expect(main).toContain('<link rel="canonical" href="https://playscopa.net/" />');
    for (const link of alternates) {
      expect(head).toContain(link);
      expect(main.slice(0, main.indexOf('</head>'))).toContain(link);
    }
  });

  it("keeps the Scopa site's icons, colour and share image", () => {
    expect(head).toContain('<meta property="og:image" content="https://playscopa.net/pwa-512.png" />');
    expect(head).toContain('<link rel="icon" type="image/svg+xml" href="/scopa-icon.svg" />');
    expect(head).toContain('<link rel="icon" type="image/png" sizes="512x512" href="/pwa-512.png" />');
    expect(head).toContain(`<meta name="theme-color" content="${scopa.VITE_THEME_COLOR}" />`);
    expect(head).toContain('<meta property="og:site_name" content="Scopa AI" />');
  });

  it('changes nothing after the head', () => {
    expect(page.slice(page.indexOf('</head>'))).toBe(main.slice(main.indexOf('</head>')));
  });

  it('adds the hreflang links once, and only to a page it recognises', () => {
    expect(() => withLanguageAlternates(main, HOME_TRANSLATIONS)).toThrow(/already/);
    expect(() => withLanguageAlternates(builtScopaPage().replace('<link rel="canonical"', '<link rel="canonical-x"'), HOME_TRANSLATIONS)).toThrow(/canonical/);
    expect(withoutLanguageAlternates(main)).toBe(builtScopaPage());
  });
});

const ITALIAN_BRISCOLA_PAGE: GameHead = {
  ...BRISCOLA_PAGE,
  title: briscola.VITE_PAGE_TITLE_IT,
  description: briscola.VITE_APP_DESCRIPTION_IT,
  url: `${scopa.VITE_SITE_URL}${ITALIAN_BRISCOLA}`,
  lang: 'it',
};

describe('the Italian Briscola page of the Scopa site', () => {
  const english = briscolaPage(BRISCOLA_PAGE);
  const page = briscolaPage(ITALIAN_BRISCOLA_PAGE);
  const head = headOf(page);

  it('is in Italian, with a title and description of a sensible length', () => {
    expect(page).toContain('<html lang="it">');
    expect(english).toContain('<html lang="en">');
    const title = briscola.VITE_PAGE_TITLE_IT;
    expect(title).toMatch(/^Briscola online gratis .{10,} \| Briscola AI$/);
    expect(title.length).toBeLessThanOrEqual(65);
    expect(briscola.VITE_APP_DESCRIPTION_IT.length).toBeGreaterThanOrEqual(110);
    expect(briscola.VITE_APP_DESCRIPTION_IT.length).toBeLessThanOrEqual(160);
    expect(head).toContain(`<title>${title}</title>`);
    expect(head).toContain(`<meta property="og:title" content="${title}" />`);
    expect(head).toContain(`<meta name="twitter:title" content="${title}" />`);
    expect(head).toContain(`<meta name="description" content="${briscola.VITE_APP_DESCRIPTION_IT}" />`);
    expect(head).toContain(`<meta property="og:description" content="${briscola.VITE_APP_DESCRIPTION_IT}" />`);
    expect(head).not.toContain(briscola.VITE_PAGE_TITLE);
    expect(head).not.toContain(briscola.VITE_APP_DESCRIPTION);
    expect(head).not.toContain(scopa.VITE_PAGE_TITLE_IT);
  });

  it('is its own canonical address, and it and /briscola name each other', () => {
    expect(head).toContain('<link rel="canonical" href="https://playscopa.net/it/briscola" />');
    expect(head).toContain('<meta property="og:url" content="https://playscopa.net/it/briscola" />');
    expect(head.match(/<link rel="alternate" hreflang=[^>]+>/g)).toEqual(alternatesOf(BRISCOLA_TRANSLATIONS));
    expect(headOf(english).match(/<link rel="alternate" hreflang=[^>]+>/g)).toEqual(alternatesOf(BRISCOLA_TRANSLATIONS));
  });

  it("has the Briscola page's icons, colour and share image", () => {
    expect(head).toContain('<meta property="og:image" content="https://playscopa.net/variants/briscola/pwa-512.png" />');
    expect(head).toContain('<link rel="icon" type="image/svg+xml" href="/variants/briscola/briscola-icon.svg" />');
    expect(head).toContain(`<meta name="theme-color" content="${briscola.VITE_THEME_COLOR}" />`);
    expect(head).toContain('<meta property="og:site_name" content="Briscola AI" />');
  });

  it('differs from the English Briscola page only in its head', () => {
    expect(page.slice(page.indexOf('</head>'))).toBe(english.slice(english.indexOf('</head>')));
  });
});
