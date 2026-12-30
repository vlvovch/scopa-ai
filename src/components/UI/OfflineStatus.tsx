// "Available offline" in the website's start-screen footers. The offline
// copy is the service worker's cache (public/sw.js), filled in the
// background after the first online visit; until now nothing showed whether
// it had arrived, so an airplane-mode launch was the first anyone learned
// that it hadn't (Chrome's own "You're offline" page). The worker answers
// an 'offline-status' message with whether every app and media file is
// cached. In the installed app the check covers every card deck too, and
// asking starts their download (about 3.5 MB, once): the installed app is
// what people take on a plane, while a browser tab keeps only the default
// deck so a one-time visitor doesn't pay for the rest. Shows nothing where
// there is no worker: the iOS app (assets are in the bundle), the dev
// server and localhost previews, the itch.io build, a test version in a
// folder of the site (the worker that answers there is the live version's), or
// a worker from before this message existed.

import { useEffect, useState } from 'react';
import { useT } from '../../i18n/LanguageContext';
import { IS_NATIVE_BUILD } from '../../platform/native';
import { SITE_FOLDER } from '../../platform/sitePath';

type OfflineState = 'ready' | 'saving' | null;

const RECHECK_MS = 3000;
/** The page registers the worker on window load; stop looking after this many tries. */
const MAX_REGISTRATION_TRIES = 10;

/** The Play Store app (a Trusted Web Activity opens the site with an
 *  android-app:// referrer) or the site installed to a home screen or
 *  desktop. */
function isInstalledApp(): boolean {
  if (document.referrer.startsWith('android-app://')) return true;
  if ((navigator as Navigator & { standalone?: boolean }).standalone) return true; // iOS home screen
  try {
    return window.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

function askWorker(worker: ServiceWorker, allDecks: boolean): Promise<{ ready: boolean } | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), RECHECK_MS);
    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      resolve(e.data);
    };
    worker.postMessage({ type: 'offline-status', allDecks }, [channel.port2]);
  });
}

export function OfflineStatus() {
  const t = useT();
  const [state, setState] = useState<OfflineState>(null);

  useEffect(() => {
    if (IS_NATIVE_BUILD || SITE_FOLDER || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let registrationTries = 0;
    const allDecks = isInstalledApp();
    const recheck = () => {
      timer = setTimeout(() => void check(), RECHECK_MS);
    };
    const check = async () => {
      const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
      if (cancelled) return;
      if (!reg) {
        if (++registrationTries < MAX_REGISTRATION_TRIES) recheck();
        return;
      }
      if (!reg.active) {
        setState('saving');
        recheck();
        return;
      }
      const status = await askWorker(reg.active, allDecks);
      if (cancelled || !status) return;
      setState(status.ready ? 'ready' : 'saving');
      if (!status.ready) recheck();
    };
    void check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  if (!state) return null;
  return (
    <span style={{ opacity: 0.55, fontSize: '0.75em', whiteSpace: 'nowrap' }}>
      {' '}· {state === 'ready' ? t.start.offlineReady : t.start.offlineSaving}
    </span>
  );
}
