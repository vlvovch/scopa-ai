// The links the packaged apps are opened with (iOS and Android).
//
// The shell (Capacitor's App plugin) names a link in two ways:
//   appUrlOpen    once for every time a link is opened, the one the app starts
//                 with included. While no page listens, the shell keeps it.
//   getLaunchUrl  the last link (Android: the first) for as long as the app
//                 runs, however long ago the player answered it.
// The page can be loaded again while the app runs on: iOS stops the page of an
// app in the background when memory is short, and the Android app starts over
// with the first app's data. So a link from the event is always new, and
// getLaunchUrl counts only for one the page does not know yet: iOS had just
// stopped the page, and the event went nowhere. A link whose question is still
// open is noted, and asked about again.
import { invitePath } from './sitePath';
import { isGameId, parseJoinCode, saveGamePreference } from '../games/gameSelection';
import { parseIncomingLink, pathForIncomingLink, type IconChoice, type IncomingLink } from './links';
import { storedRoom } from '../multiplayer/storedSeat';

/** Window event with an invitation for the React tree (src/App.tsx), which cancels it to say that it has it. */
export const APP_INVITE_EVENT = 'app-invite';

export interface AppInviteDetail {
  joinCode: string;
}

/** The same for what was chosen in the menu of the app's icon while the game is on screen. */
export const APP_ICON_EVENT = 'app-icon-choice';

export interface AppIconDetail {
  choice: IconChoice;
}

/** The part of @capacitor/app used here. */
export interface LinkShell {
  addListener(event: 'appUrlOpen', listener: (opened: { url: string }) => void): Promise<unknown>;
  getLaunchUrl(): Promise<{ url: string } | undefined>;
}

/**
 * What the page notes of its links. In session storage, which outlives a reload
 * of the page and is empty when the app itself starts anew: exactly as long as
 * the shell remembers its link.
 */
interface Notes {
  /** Answered, or taken into the address: getLaunchUrl may go on naming them. */
  done: string[];
  /** Handed to the game and not answered yet. */
  open: string | null;
}
const NOTES_KEY = 'opened-links';

/** Null on the first page since the app started. */
function readNotes(): Notes | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(NOTES_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function note(change: (notes: Notes) => Partial<Notes>): void {
  try {
    const notes = readNotes() ?? { done: [], open: null };
    window.sessionStorage.setItem(NOTES_KEY, JSON.stringify({ ...notes, ...change(notes) }));
  } catch {
    // Then a link may be asked about once more, nothing worse
  }
}

const without = (path: string, paths: string[]) => paths.filter((other) => other !== path);

/** The player has answered this link, or the address names it from now on. */
export function markLinkDone(path: string): void {
  note(({ done, open }) => ({ done: [...without(path, done), path], open: open === path ? null : open }));
}

/** Whether a seat is kept in another room than this one, whatever its game. */
const hasOtherSeat = (joinCode: string | null) =>
  (['scopa', 'briscola'] as const).some((game) => ![null, joinCode].includes(storedRoom(game)));

/** For the React tree, as soon as it listens. */
let waiting: { type: string; detail: AppInviteDetail | AppIconDetail } | null = null;

function deliver(): void {
  if (!waiting) return;
  const event = new CustomEvent(waiting.type, { detail: waiting.detail, cancelable: true });
  if (window.dispatchEvent(event)) setTimeout(deliver, 100);
  else waiting = null;
}

/** An invitation; the one opened last counts. */
function handOver(joinCode: string): void {
  const path = invitePath(joinCode);
  // It replaces one still open, and is a new question if it was answered before
  note(({ done, open }) => ({ done: without(path, open ? [...done, open] : done), open: path }));
  waiting = { type: APP_INVITE_EVENT, detail: { joinCode } };
  deliver();
}

/** A choice from the icon's menu. Nothing against an invitation that is still to be answered. */
function choose({ game, friend }: Pick<IncomingLink, 'game' | 'friend'>, path: string): void {
  markLinkDone(path);
  const choice = friend ? 'friend' : game;
  if (!choice || readNotes()?.open) return;
  waiting = { type: APP_ICON_EVENT, detail: { choice } };
  deliver();
}

/**
 * Before the first render: puts the link the app was opened with into the
 * address, where the router and the lobbies read it as they would on the
 * website, and hands over those that come later. Once the app runs, a seat in
 * another room is not given up here: the game asks first. (An app started by an
 * invitation goes straight to its lobby, as the website does.)
 */
export async function takeOpenedLinks(shell: LinkShell): Promise<void> {
  const before = readNotes();
  if (!before) note(() => ({}));
  let opened: string | null = null;
  let started = false;
  shell.addListener('appUrlOpen', ({ url }) => {
    const link = parseIncomingLink(url);
    const path = pathForIncomingLink(link);
    if (!started) opened = path;
    else if (link.joinCode) handOver(link.joinCode);
    else if (path) choose(link, path);
  }).catch(() => {});

  // The shell answers in order: once it has answered this, a link that was
  // waiting for the listener is here too.
  const launch = await shell.getLaunchUrl().catch(() => undefined);
  started = true;

  const named = pathForIncomingLink(parseIncomingLink(launch?.url));
  let path = opened ?? (named && !before?.done.includes(named) ? named : null);
  const open = before?.open ?? null;
  if (open && !(path && parseJoinCode(path, ''))) {
    if (path) markLinkDone(path); // From the icon's menu: nothing against an open question
    path = open;
  }
  if (!path) return;
  const joinCode = parseJoinCode(path, '');
  const link = parseIncomingLink(`https://localhost${path}`);
  // The lobby has no address of its own, and a saved match may be in the way: the game sees to it
  if (link.friend || (before && hasOtherSeat(joinCode))) {
    if (joinCode) handOver(joinCode);
    else choose(link, path);
    return;
  }
  if (open) markLinkDone(open); // This one, or one it replaces
  markLinkDone(path);
  // Chosen by the player, as with the switch on the start screen: the app opens with it from now on
  if (!joinCode && isGameId(link.game)) saveGamePreference(link.game);
  window.history.replaceState({}, '', path);
}
