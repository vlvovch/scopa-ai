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
// getLaunchUrl counts only for a link that nobody has answered: the question
// was still open, or iOS had just stopped the page and the event went nowhere.
import { invitePath } from './sitePath';
import { parseIncomingLink, pathForIncomingLink, type IncomingLink } from './links';
import { storage } from './storage';

/** Window event with an invitation for the React tree (src/App.tsx), which cancels it to say that it has it. */
export const APP_INVITE_EVENT = 'app-invite';

export interface AppInviteDetail {
  joinCode: string;
}

/** The part of @capacitor/app used here. */
export interface LinkShell {
  addListener(event: 'appUrlOpen', listener: (opened: { url: string }) => void): Promise<unknown>;
  getLaunchUrl(): Promise<{ url: string } | undefined>;
}

// In session storage, which outlives a reload of the page and is empty when the
// app itself starts anew: exactly as long as the shell remembers its link.
const DONE_KEY = 'links-done';

function linksDone(): string[] {
  try {
    const done: unknown = JSON.parse(window.sessionStorage.getItem(DONE_KEY) ?? '[]');
    return Array.isArray(done) ? done : [];
  } catch {
    return [];
  }
}

function noteLink(path: string, done: boolean): void {
  try {
    const others = linksDone().filter((other) => other !== path);
    window.sessionStorage.setItem(DONE_KEY, JSON.stringify(done ? [...others, path] : others));
  } catch {
    // Then the link may be asked about once more, nothing worse
  }
}

/** The player has answered this link, or the address names it from now on. */
export function markLinkDone(path: string): void {
  noteLink(path, true);
}

/** Whether the game on its way back goes to its seat in the room that the address names. */
function returnsToSeat(): boolean {
  return ['scopa-mp-session', 'briscola-mp-session'].some((key) => {
    try {
      const room = JSON.parse(storage.get(key) ?? 'null')?.roomCode;
      return !!room && window.location.pathname === invitePath(room);
    } catch {
      return false;
    }
  });
}

let waiting: string | null = null;

/** To the React tree, as soon as it listens; the link opened last counts. */
function handOver(joinCode: string): void {
  noteLink(invitePath(joinCode), false); // Tapped again: a new question
  waiting = joinCode;
  deliver();
}
function deliver(): void {
  if (!waiting) return;
  const event = new CustomEvent<AppInviteDetail>(APP_INVITE_EVENT, { detail: { joinCode: waiting }, cancelable: true });
  if (window.dispatchEvent(event)) setTimeout(deliver, 100);
  else waiting = null;
}

/**
 * Before the first render: puts the link the app was opened with into the
 * address, where the router and the lobbies read it as they would on the
 * website, and hands over those that come later. The seat in the room that the
 * address names is never given up here: there the game asks first.
 */
export async function takeOpenedLinks(shell: LinkShell): Promise<void> {
  let opened: IncomingLink | null = null;
  let started = false;
  shell.addListener('appUrlOpen', ({ url }) => {
    const link = parseIncomingLink(url);
    const path = pathForIncomingLink(link);
    if (!started) opened = link;
    else if (link.joinCode) handOver(link.joinCode);
    else if (path) markLinkDone(path); // Names only a game: nothing to do while one is on screen
  }).catch(() => {});

  // The shell answers in order: once it has answered this, a link that was
  // waiting for the listener is here too.
  const named = parseIncomingLink((await shell.getLaunchUrl().catch(() => undefined))?.url);
  started = true;

  const link = opened ?? named;
  const path = pathForIncomingLink(link);
  if (!path || (!opened && linksDone().includes(path))) return;
  if (path !== window.location.pathname && returnsToSeat()) {
    if (link.joinCode) handOver(link.joinCode);
    else markLinkDone(path);
    return;
  }
  markLinkDone(path);
  window.history.replaceState({}, '', path);
}
