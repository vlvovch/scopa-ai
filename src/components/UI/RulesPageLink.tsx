// A link from the start screen's footer to the rules page of the game on screen,
// in the interface language (RULES_PAGES, docs/architecture.md, Rules pages). The
// in-app rules dialog stays the quick reference; the page has the worked examples.
// The link is also what tells search engines that the rules pages belong to the
// site: before it, only the sitemap pointed to them.
//
// Website only: inside the packaged app the page would replace the game with no
// way back, and the itch.io builds run from a subpath where it does not exist.
// Not in a test version either: the page's play buttons lead to the live one.

import { useLanguage } from '../../i18n/LanguageContext';
import { GAME_NAMES, type GameId } from '../../games/gameSelection';
import { RULES_PAGES } from '../../platform/links';
import { IS_NATIVE_BUILD } from '../../platform/native';
import { SITE_FOLDER } from '../../platform/sitePath';

export function RulesPageLink({ game }: { game: GameId }) {
  const { language, t } = useLanguage();
  if (IS_NATIVE_BUILD || SITE_FOLDER || import.meta.env.VITE_ITCH_MODE === 'true') return null;
  return (
    <>
      {' | '}
      <a href={RULES_PAGES[game][language === 'it' ? 'it' : 'en']}>{t.start.rulesPageLink(GAME_NAMES[game])}</a>
    </>
  );
}
