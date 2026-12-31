// Language Context — UI language (English / Italian) for both games.
//
// Resolution order: explicit user choice (localStorage) > the page's language
// (the Italian pages, /it/ and /it/briscola, scripts/build/gamePageHead.ts) > the system's
// choice for the app (iOS app only, src/i18n/systemLanguage.ts) > browser
// locale (any Italian variant in navigator.languages) > English. The page
// comes after a saved choice so that the toggle keeps working there; search
// engines keep nothing between visits, so they always read them in Italian.
// The language in use is saved from the first visit on. The choice is
// stored outside GameSettings on purpose: it's a device-level preference
// like Text Size's pre-paint value, and "Reset to Defaults" in Settings
// should not silently flip the app's language.

import { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { en, type Translation } from './en';
import { it } from './it';
import { storage } from '../platform/storage';
import { getSystemLanguage } from './systemLanguage';
import { setCurrentLanguage } from './currentLanguage';

export type Language = 'en' | 'it';

const STORAGE_KEY = 'scopa-language';

const DICTIONARIES: Record<Language, Translation> = { en, it };

/** The language a page of the site is written in, when it has one: /it/ and /it/<game> are Italian. */
export function languageOfPage(pathname: string): Language | null {
  return /^\/it(?:\/(?:scopa|briscola))?\/?$/i.test(pathname) ? 'it' : null;
}

export function detectLanguage(): Language {
  try {
    const stored = storage.get(STORAGE_KEY);
    if (stored === 'en' || stored === 'it') return stored;
  } catch {
    // localStorage unavailable (private mode) — fall through to locale
  }
  const page = languageOfPage(typeof window !== 'undefined' ? window.location.pathname : '/');
  if (page) return page;
  const system = getSystemLanguage();
  if (system) return system;
  const locales = navigator.languages?.length
    ? navigator.languages
    : [navigator.language];
  for (const locale of locales) {
    const lang = locale?.toLowerCase();
    if (lang?.startsWith('it')) return 'it';
    if (lang?.startsWith('en')) return 'en';
  }
  return 'en';
}

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  /** The active translation dictionary. */
  t: Translation;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
  t: en,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // The bots read the language outside React (currentLanguage.ts): known
  // from the first render on, then kept in step with every change.
  const [language, setLanguage] = useState<Language>(() => {
    const detected = detectLanguage();
    setCurrentLanguage(detected);
    return detected;
  });

  useEffect(() => {
    setCurrentLanguage(language);
    try {
      storage.set(STORAGE_KEY, language);
    } catch {
      // best effort — private mode keeps the in-session choice only
    }
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo(
    () => ({ language, setLanguage, t: DICTIONARIES[language] }),
    [language]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

/** Full context: language + setter + dictionary (for the settings switcher). */
export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

/** Just the active dictionary — the common case for rendering text. */
export function useT(): Translation {
  return useContext(LanguageContext).t;
}
