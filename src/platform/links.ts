// Invitation links and incoming URLs.
//
// On the website an invite is simply `${location.origin}/join/CODE` — the
// page's own origin, whichever alias domain the host is on. Inside the
// packaged app the origin would be capacitor://localhost, which nobody can
// open, so links are built on each game's public HTTPS domain instead;
// those are the domains the app claims as Universal Links (docs/ios.md).
//
// Incoming URLs (cold launch or while running) come in three shapes:
//   https://playscopa.net/join/BRISCOLA-AB12      universal link
//   https://playscopa.net/?join=BRISCOLA-AB12     query form
//   playscopa://join/BRISCOLA-AB12               custom scheme (simulator /
//                                                pre-verification fallback)
// The menu one gets by holding the app's icon speaks the same language:
//   playscopa://scopa, playscopa://briscola, playscopa://friend
import { DEFAULT_GAME, gameFromRoomCode, isGameId, parseJoinCode, type GameId } from '../games/gameSelection';
import { IS_NATIVE_BUILD } from './native';
import { invitePath } from './sitePath';

/** Public HTTPS origin of each game — where its invitation links point. */
export const PUBLIC_ORIGINS: Record<GameId, string> = {
  scopa: 'https://playscopa.net',
  briscola: 'https://playbriscola.com',
};

/** Custom URL scheme registered by the apps (Info.plist CFBundleURLSchemes, AndroidManifest.xml). */
export const APP_URL_SCHEME = 'playscopa';

/**
 * The static rules page of each game, per interface language (public/, see
 * docs/architecture.md, Rules pages). Site paths: the files ship to both
 * sites and name playscopa.net as their address.
 */
export const RULES_PAGES: Record<GameId, Record<'en' | 'it', string>> = {
  scopa: { en: '/scopa-rules.html', it: '/regole-scopa.html' },
  briscola: { en: '/briscola-rules.html', it: '/regole-briscola.html' },
};

/** The website behind this build (VITE_SITE_URL, else the build-time game's
 *  domain): where the privacy policy and the "main site" links point. */
export const MAIN_SITE_URL: string = import.meta.env.VITE_SITE_URL || PUBLIC_ORIGINS[DEFAULT_GAME];

/** The iPhone and iPad app's page on the App Store (the id is its Apple ID). */
export const APP_STORE_ID = '6812582287';
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/**
 * Whether this copy of the site advertises the iPhone and iPad app: not
 * inside the app itself, and not on Android, where the badge leads nowhere
 * useful (that includes the Play Store app, which is this site in a Trusted
 * Web Activity).
 */
export function showsAppStoreBadge(
  native: boolean = IS_NATIVE_BUILD,
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): boolean {
  return !native && !/android/i.test(userAgent);
}

/** The Android app (this site in a Trusted Web Activity) on Google Play. */
export const GOOGLE_PLAY_ID = 'net.vovchenko.scopaai';
export const GOOGLE_PLAY_URL = `https://play.google.com/store/apps/details?id=${GOOGLE_PLAY_ID}`;

/**
 * Whether this copy of the site advertises the Android app: not inside the
 * iPhone and iPad app, not to iPhone and iPad visitors (the App Store badge
 * is theirs), and not when the page already runs as an installed app, which
 * is what the Play Store app and a home-screen PWA look like (display-mode
 * standalone).
 */
export function showsGooglePlayBadge(
  native: boolean = IS_NATIVE_BUILD,
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  standalone: boolean = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(display-mode: standalone)').matches
    : false
): boolean {
  return !native && !standalone && !/iphone|ipad|ipod/i.test(userAgent);
}

export function inviteUrl(roomCode: string, options: { native?: boolean; origin?: string } = {}): string {
  const native = options.native ?? IS_NATIVE_BUILD;
  if (!native) {
    const origin = options.origin ?? window.location.origin;
    return `${origin}${invitePath(roomCode)}`;
  }
  const game = gameFromRoomCode(roomCode) ?? DEFAULT_GAME;
  return `${PUBLIC_ORIGINS[game]}/join/${roomCode}`;
}

export interface IncomingLink {
  /** Room code from a /join/CODE or ?join=CODE URL, uppercased. */
  joinCode: string | null;
  /** Game named by a /scopa or /briscola path (or ?game=), if any. */
  game: GameId | null;
  /** "Play with a friend" in the menu of the app's icon. */
  friend?: true;
}

/** What the menu of the app's icon offers (Info.plist UIApplicationShortcutItems, android/app/src/main/iconMenu). */
export type IconChoice = GameId | 'friend';

const CUSTOM_SCHEME = new RegExp(`^${APP_URL_SCHEME}:/*(localhost(?=[/?#]|$)/*)?`, 'i');

/** Parse a URL the app was opened with. Never throws. */
export function parseIncomingLink(url: string | null | undefined): IncomingLink {
  const none: IncomingLink = { joinCode: null, game: null };
  if (!url) return none;
  let parsed: URL;
  try {
    // playscopa://join/CODE, with any number of slashes or a localhost in
    // front: read as a path of an ordinary address. What a browser makes of a
    // scheme it does not know differs (Android web views before Chrome 130
    // find no host in it), so it is not asked.
    parsed = new URL(url.replace(CUSTOM_SCHEME, 'https://localhost/'));
  } catch {
    return none;
  }
  const pathname = parsed.pathname;
  if (parsed.hostname === 'localhost' && /^\/friend\/?$/i.test(pathname)) return { ...none, friend: true };
  const joinCode = parseJoinCode(pathname, parsed.search);
  const pathMatch = pathname.match(/^\/(scopa|briscola)\/?$/i);
  const queryGame = parsed.searchParams.get('game')?.toLowerCase();
  const game = pathMatch
    ? (pathMatch[1].toLowerCase() as GameId)
    : isGameId(queryGame)
      ? queryGame
      : null;
  return { joinCode, game };
}

/**
 * The in-app path that makes the existing router and lobbies pick an
 * incoming link up: /join/CODE for invitations, /<game> for a game link.
 * /friend is no address of the game, only a name for that link (openedLinks.ts).
 */
export function pathForIncomingLink(link: IncomingLink): string | null {
  if (link.joinCode) return `/join/${link.joinCode}`;
  if (link.game) return `/${link.game}`;
  if (link.friend) return '/friend';
  return null;
}
