// Links to the rules pages of a game (RULES_PAGES, docs/architecture.md, Rules
// pages): the start screen's footer has them for the game on screen, the
// first-visit game chooser for both games. The in-app rules dialog stays the
// quick reference; the pages have the worked examples.
//
// Each game gets two links, its page in the interface language and then its
// twin in the other language, labelled in that language. Search engines
// see only what the app shows them, and that is always one language (English
// on the home page, Italian on /it/): before the second link, the Italian
// pages were linked from nowhere on the site but their English twins and the
// sitemap, and Google had not indexed them.
//
// Website only: inside the packaged app the page would replace the game with no
// way back, and the itch.io builds run from a subpath where it does not exist.
// Not in a test version either: the page's play buttons lead to the live one.

import { useLanguage } from '../../i18n/LanguageContext';
import { en } from '../../i18n/en';
import { it } from '../../i18n/it';
import { GAME_NAMES, type GameId } from '../../games/gameSelection';
import { RULES_PAGES } from '../../platform/links';
import { IS_NATIVE_BUILD } from '../../platform/native';
import { SITE_FOLDER } from '../../platform/sitePath';

const LABELS = { en: en.start.rulesPageLink, it: it.start.rulesPageLink };

/** Whether this copy of the site links to the rules pages at all. */
export function showsRulesPages(): boolean {
  return !IS_NATIVE_BUILD && !SITE_FOLDER && import.meta.env.VITE_ITCH_MODE !== 'true';
}

/** The two links of one game, separated by " | " (nothing around them). */
export function RulesPageLinks({ game }: { game: GameId }) {
  const { language } = useLanguage();
  if (!showsRulesPages()) return null;
  const twin = language === 'it' ? 'en' : 'it';
  return (
    <>
      <a href={RULES_PAGES[game][language]}>{LABELS[language](GAME_NAMES[game])}</a>
      {' | '}
      <a href={RULES_PAGES[game][twin]} lang={twin} hrefLang={twin}>{LABELS[twin](GAME_NAMES[game])}</a>
    </>
  );
}

/** The start screen's footer entry: " | " and the two links, or nothing. */
export function RulesPageLink({ game }: { game: GameId }) {
  if (!showsRulesPages()) return null;
  return (
    <>
      {' | '}
      <RulesPageLinks game={game} />
    </>
  );
}
