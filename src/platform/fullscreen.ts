// The whole screen for the game, on the website: FullscreenButton.tsx.
import { IS_NATIVE_BUILD } from './native';

/** Safari had its own names for these up to 16.3 (iPad, Mac). */
type Doc = Pick<Document, 'fullscreenEnabled' | 'fullscreenElement' | 'exitFullscreen' | 'addEventListener' | 'removeEventListener'> & {
  documentElement: Pick<Element, 'requestFullscreen'> & { webkitRequestFullscreen?: () => void };
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
};

const CHANGES = ['fullscreenchange', 'webkitfullscreenchange'] as const;
const page = (): Doc | undefined => (typeof document === 'undefined' ? undefined : document);
const installed = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && window.matchMedia('(display-mode: standalone)').matches;

/**
 * Whether the page can have the whole screen and does not have it anyway. Not
 * in the iOS and Android apps, not when the site runs as an installed app, and
 * not where the browser refuses (iPhone, a frame on somebody else's page).
 */
export function offersFullscreen(doc = page(), native = IS_NATIVE_BUILD, standalone = installed()): boolean {
  return !native && !standalone && !!(doc?.fullscreenEnabled ?? doc?.webkitFullscreenEnabled);
}

export function isFullscreen(doc = page()): boolean {
  return !!(doc?.fullscreenElement ?? doc?.webkitFullscreenElement);
}

/** The browser may refuse without a reason; then all stays as it is. */
export async function toggleFullscreen(doc = page()): Promise<void> {
  if (!doc) return;
  const root = doc.documentElement;
  try {
    if (isFullscreen(doc)) await (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.());
    else await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen?.());
  } catch { /* refused */ }
}

/** Also left with Esc or a gesture, which only the browser sees. */
export function onFullscreenChange(listener: () => void, doc = page()): () => void {
  for (const name of CHANGES) doc?.addEventListener(name, listener);
  return () => { for (const name of CHANGES) doc?.removeEventListener(name, listener); };
}
