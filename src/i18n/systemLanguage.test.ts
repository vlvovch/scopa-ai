// Which language the app starts in: the saved choice, else the page's (the
// Italian home page, /it/), else the system's choice for the app (iOS), else
// the browser's list, else English.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { detectLanguage, languageOfPage } from './LanguageContext';
import { getSystemLanguage, setSystemLanguage } from './systemLanguage';

function environment(stored: string | null, browser: string[], pathname = '/') {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (key === 'scopa-language' ? stored : null),
    setItem: () => {},
    removeItem: () => {},
  });
  vi.stubGlobal('navigator', { languages: browser, language: browser[0] });
  vi.stubGlobal('window', { location: { pathname } });
}

afterEach(() => {
  setSystemLanguage(null);
  vi.unstubAllGlobals();
});

describe('setSystemLanguage', () => {
  it('keeps English and Italian in any regional form and drops everything else', () => {
    setSystemLanguage('it');
    expect(getSystemLanguage()).toBe('it');
    setSystemLanguage('it-CH');
    expect(getSystemLanguage()).toBe('it');
    setSystemLanguage('en-GB');
    expect(getSystemLanguage()).toBe('en');
    for (const other of ['uk', 'Base', '', null, undefined, 7]) {
      setSystemLanguage(other);
      expect(getSystemLanguage()).toBeNull();
    }
  });
});

describe('detectLanguage', () => {
  it('follows the browser list when nothing else is known', () => {
    environment(null, ['de-DE', 'it-IT', 'en-US']);
    expect(detectLanguage()).toBe('it');
    environment(null, ['uk-UA']);
    expect(detectLanguage()).toBe('en');
  });

  it('prefers the system choice for the app over the first device language', () => {
    // The iOS web view reports only the first device language.
    environment(null, ['uk-UA']);
    setSystemLanguage('it');
    expect(detectLanguage()).toBe('it');
  });

  it('keeps the saved choice above everything', () => {
    environment('en', ['it-IT']);
    setSystemLanguage('it');
    expect(detectLanguage()).toBe('en');
    environment('en', ['en-US'], '/it/');
    expect(detectLanguage()).toBe('en');
  });

  it('opens the Italian pages in Italian for a browser set to English, as a search engine is', () => {
    environment(null, ['en-US'], '/it/');
    expect(detectLanguage()).toBe('it');
    environment(null, ['en-US'], '/it/briscola');
    expect(detectLanguage()).toBe('it');
    environment(null, ['en-US'], '/');
    expect(detectLanguage()).toBe('en');
    environment(null, ['en-US'], '/briscola');
    expect(detectLanguage()).toBe('en');
  });
});

describe('languageOfPage', () => {
  it('knows only the Italian pages, with or without the slash', () => {
    for (const page of ['/it/', '/it', '/it/briscola', '/it/briscola/', '/it/scopa']) {
      expect(languageOfPage(page), page).toBe('it');
    }
    for (const other of ['/', '/scopa', '/briscola', '/italia', '/it/x', '/it/briscolax', '/join/SCOPA-AB12']) {
      expect(languageOfPage(other), other).toBeNull();
    }
  });
});
