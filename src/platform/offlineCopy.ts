/**
 * Whether this device can start the website without a network. The offline
 * copy is the service worker's cache (public/sw.js), filled in the background
 * after the first online visit. The worker answers an 'offline-status' message
 * with whether every app and media file is there, and fetches what is missing.
 *
 * In the installed app the question covers every card deck too, which starts
 * their download (about 3.5 MB, once): the installed app is what people take
 * on a plane, while a browser tab keeps only the default deck, so that a
 * one-time visitor doesn't pay for the rest. The 3D table is not part of the
 * answer: without a network it is there as far as it has been loaded since
 * the last release, and where it is not the match goes on in 2D.
 *
 * Asking goes on for the whole session, not only while the start screen is
 * shown: someone who starts a match right after installing gets the decks too.
 */
import { useSyncExternalStore } from 'react';
import { GOOGLE_PLAY_ID } from './links';
import { IS_NATIVE_BUILD } from './native';
import { SITE_FOLDER } from './sitePath';

export type OfflineCopy = 'ready' | 'saving' | null;

interface Answer {
  ready: boolean;
  missing: number;
}

const RECHECK_MS = 3000;
/** The longest pause while nothing more arrives. */
const LONGEST_RECHECK_MS = 60_000;
/** The page registers the worker on window load; stop looking this many tries after it. */
const MAX_REGISTRATION_TRIES = 10;
/** A busy phone may answer late; a worker from before this message never does. */
const MAX_SILENCES = 5;

/**
 * The Play Store app (a Trusted Web Activity opens the site with the app as
 * its referrer; any other android-app:// referrer is a link tapped in some
 * app) or the site installed to a home screen or desktop.
 */
export function isInstalledApp(
  referrer: string = document.referrer,
  iosHomeScreen: boolean = (navigator as Navigator & { standalone?: boolean }).standalone === true,
  standalone: boolean = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches,
): boolean {
  return iosHomeScreen || standalone || referrer.startsWith(`android-app://${GOOGLE_PLAY_ID}/`);
}

function ask(worker: ServiceWorker, allDecks: boolean): Promise<Answer | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const done = (answer: Answer | null) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(answer);
    };
    const timer = setTimeout(() => done(null), RECHECK_MS);
    channel.port1.onmessage = (event) => done(event.data as Answer);
    worker.postMessage({ type: 'offline-status', allDecks }, [channel.port2]);
  });
}

/** Asks until the copy is complete, and tells `report` whenever the answer changes. */
export async function watchOfflineCopy(report: (state: OfflineCopy) => void, allDecks: boolean): Promise<void> {
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  let registrationTries = 0;
  let silences = 0;
  let missing = Infinity;
  let wait = RECHECK_MS;
  for (;;) {
    if (!navigator.onLine) {
      // Nothing is being saved now
      report(null);
      await new Promise((resolve) => window.addEventListener('online', resolve, { once: true }));
      wait = RECHECK_MS;
    }
    const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
    if (!registration?.active) {
      // Not registered yet, or a first installation that failed
      if (registration) report('saving');
      else if (document.readyState === 'complete' && ++registrationTries >= MAX_REGISTRATION_TRIES) return report(null);
      await pause(RECHECK_MS);
      continue;
    }
    const answer = await ask(registration.active, allDecks);
    if (answer?.ready) return report('ready');
    if (!answer) {
      if (++silences >= MAX_SILENCES) {
        report(null);
        // The next one will know: it is being installed, or comes with an update
        await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
        silences = 0;
      }
    } else {
      silences = 0;
      report('saving');
      wait = answer.missing < missing ? RECHECK_MS : Math.min(wait * 2, LONGEST_RECHECK_MS);
      missing = answer.missing;
    }
    await pause(wait);
  }
}

let state: OfflineCopy = null;
let watching = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Not in the iOS app (its files are in the bundle), nor in a test version in
  // a folder of the site (the worker that answers there is the live version's)
  if (!watching && !IS_NATIVE_BUILD && !SITE_FOLDER && 'serviceWorker' in navigator) {
    watching = true;
    void watchOfflineCopy((next) => {
      state = next;
      listeners.forEach((tell) => tell());
    }, isInstalledApp());
  }
  return () => void listeners.delete(listener);
}

/** Null where there is no offline copy, or nothing to say about it. */
export const useOfflineCopy = (): OfflineCopy => useSyncExternalStore(subscribe, () => state, () => null);
