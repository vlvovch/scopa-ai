// What the first Android app (this site in a Trusted Web Activity) left in the
// browser, put into this app's own storage. public/move-to-app.html packs it,
// PreviousAppPlugin.java receives it, src/platform/previousAppStart.ts calls this
// before the first render. See docs/android.md.
//
// The player may have used the new app for a while before (updated on a plane,
// say), so nothing of theirs is overwritten: games are added to the games, and
// everything else only fills in what is still missing or at its default.
import { DEFAULT_SETTINGS, migrateStoredSettings, type GameSettings } from '../hooks/useSettings';
import { getSystemLanguage } from '../i18n/systemLanguage';
import { SETTINGS_KEY, type KeyValueStorage } from './storage';

const SCOPA_STATS = 'scopa-game-stats';
const BRISCOLA_STATS = 'briscola-game-stats';
const SAVED_MATCH = 'scopa-game-state';
const BRISCOLA_MATCH = 'briscola-game-state';
const LANGUAGE = 'scopa-language';
const WATCHED = ['scopa-spectator-ais', 'scopa-spectator-models'] as const;

/**
 * The keys taken over; the page has the same list. Not among them: the online
 * sessions (the seat belongs to one device at a time) and what this device
 * found out about itself (review prompt, 3D aptitude).
 */
export const MOVED_KEYS = [
  SETTINGS_KEY,
  SCOPA_STATS,
  BRISCOLA_STATS,
  SAVED_MATCH,
  BRISCOLA_MATCH,
  LANGUAGE,
  'selected-game',
  'mp-nickname',
  ...WATCHED,
  'ai-data-consent',
  'other-game-announced',
] as const;

export interface Moved {
  /** Games and matches that were not here yet. */
  scopa: number;
  briscola: number;
  settings: boolean;
  apiKeys: number;
  /** The saved matches: 'kept' where only a match already here stood in the way. */
  match: 'moved' | 'kept' | 'none';
  /** Oldest games the page had to leave out (more than one hand-over carries). */
  left: number;
}

type Json = Record<string, unknown>;

function parseObject(json: string | null | undefined): Json | null {
  if (!json) return null;
  try {
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Json) : null;
  } catch {
    return null;
  }
}

const listOf = (from: Json | null, field: string): Json[] => {
  const list = from?.[field];
  return Array.isArray(list) ? list.filter((entry): entry is Json => !!entry && typeof entry === 'object') : [];
};

/**
 * Both lists as one, oldest first. A record is known by its id, or by the
 * millisecond it ended: Briscola's first records have no id, and get a new one
 * whenever they are loaded.
 */
function mergeRecords(here: Json[], coming: Json[]): { all: Json[]; added: number } {
  const known = new Set<unknown>(here.flatMap((r) => [r.id, r.timestamp]).filter((mark) => mark !== undefined));
  const added = coming.filter((r) => !known.has(r.id) && !known.has(r.timestamp));
  const all = [...added, ...here].sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
  return { all, added: added.length };
}

const PROVIDERS = ['gemini', 'openai', 'claude', 'openrouter'] as const;

function mergeSettings(here: Json | null, coming: Json): { settings: GameSettings; apiKeys: number } {
  const mine = here ? migrateStoredSettings(here) : { ...DEFAULT_SETTINGS };
  const theirs = migrateStoredSettings(coming);
  const settings: Json = { ...mine };
  for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof GameSettings>) {
    if (mine[key] === DEFAULT_SETTINGS[key]) settings[key] = theirs[key];
  }
  // A key and whether it was found valid belong together
  let apiKeys = 0;
  for (const provider of PROVIDERS) {
    const from = mine[`${provider}ApiKey`] ? mine : theirs;
    settings[`${provider}ApiKey`] = from[`${provider}ApiKey`];
    settings[`${provider}KeyValid`] = from[`${provider}KeyValid`];
    if (from === theirs && theirs[`${provider}ApiKey`]) apiKeys += 1;
  }
  return { settings: settings as unknown as GameSettings, apiKeys };
}

/** Same test as loading it (src/games/scopa/hooks/useGame.ts), for a match still going on. */
function isMatchInProgress(state: Json | null): boolean {
  return !!state && typeof state.status === 'string' && !!state.round && !!state.players && !['idle', 'gameEnd'].includes(state.status);
}
/** Briscola's is there only while it goes on; loading it looks closer (src/games/briscola/savedMatch.ts). */
const MATCHES: ReadonlyArray<[key: string, inProgress: (saved: Json | null) => boolean]> = [
  [SAVED_MATCH, isMatchInProgress],
  [BRISCOLA_MATCH, (saved) => !!saved?.game],
];

/** Puts the page's data in place. Throws, with nothing changed, when it is not what the page sends. */
export function applyMovedData(json: string, storage: KeyValueStorage): Moved {
  const packet = parseObject(json);
  const data = packet?.data;
  if (packet?.v !== 1 || !data || typeof data !== 'object') throw new Error('not a hand-over this app knows');
  const coming = (key: string): string | undefined => {
    const value = (data as Json)[key];
    return typeof value === 'string' ? value : undefined;
  };
  const moved: Moved = { scopa: 0, briscola: 0, settings: false, apiKeys: 0, match: 'none', left: Number(packet.left) || 0 };

  for (const [key, field, counter] of [[SCOPA_STATS, 'games', 'scopa'], [BRISCOLA_STATS, 'matches', 'briscola']] as const) {
    const theirs = listOf(parseObject(coming(key)), field);
    if (!theirs.length) continue;
    const mine = parseObject(storage.get(key));
    const { all, added } = mergeRecords(listOf(mine, field), theirs);
    if (added) storage.set(key, JSON.stringify({ ...mine, [field]: all, lastUpdated: Date.now() }));
    moved[counter] = added;
  }

  const theirSettings = parseObject(coming(SETTINGS_KEY));
  if (theirSettings) {
    const { settings, apiKeys } = mergeSettings(parseObject(storage.get(SETTINGS_KEY)), theirSettings);
    storage.set(SETTINGS_KEY, JSON.stringify(settings));
    moved.settings = true;
    moved.apiKeys = apiKeys;
  }

  for (const [key, inProgress] of MATCHES) {
    const match = coming(key);
    if (!match || !inProgress(parseObject(match))) continue;
    if (!inProgress(parseObject(storage.get(key)))) {
      storage.set(key, match);
      moved.match = 'moved';
    } else if (moved.match === 'none') {
      moved.match = 'kept';
    }
  }

  const done: readonly string[] = [SCOPA_STATS, BRISCOLA_STATS, SETTINGS_KEY, SAVED_MATCH, BRISCOLA_MATCH];
  // The first start already saved these by itself, so being there does not make them the player's choice
  const unchosen = (key: string): boolean =>
    storage.get(key) === null || (WATCHED as readonly string[]).includes(key) || (key === LANGUAGE && storage.get(key) === getSystemLanguage());
  for (const key of MOVED_KEYS) {
    const value = done.includes(key) ? undefined : coming(key);
    if (value !== undefined && unchosen(key)) storage.set(key, value);
  }
  return moved;
}
