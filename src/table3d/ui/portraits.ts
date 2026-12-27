import type { ExtendedAIType } from '../../games/scopa/ai';
import { personaFor } from '../adapters/persona';
import type { PersonaId } from '../contract';
import apple from './portraits/table3d-apple.webp';
import claude from './portraits/table3d-claude.webp';
import esperto from './portraits/table3d-esperto.webp';
import furbo from './portraits/table3d-furbo.webp';
import gemini from './portraits/table3d-gemini.webp';
import gpt from './portraits/table3d-gpt.webp';
import openrouter from './portraits/table3d-openrouter.webp';
import { PREVIEWS } from './portraits/previews';
import scimmietta from './portraits/table3d-scimmietta.webp';

/** Whoever can be chosen on the start screen. The masked guest cannot: that is a person online. */
export type SitterId = Exclude<PersonaId, 'maschera'>;

/**
 * The opponents' pictures for the start screens, made by scripts/portraits/.
 * Only their addresses are in the games' bundles. Their names begin with
 * `table3d-` so that the service worker leaves them out of what every visitor
 * loads (scripts/build/precache.ts).
 */
export const PORTRAITS: Record<SitterId, string> = { scimmietta, furbo, esperto, claude, gemini, gpt, openrouter, apple };

/** Pixels of a file: two to three for one of the page's. */
export const PORTRAIT_SIZE = { width: 304, height: 216 };

/** The figure that will sit there: its portrait, and what is seen until that has come. */
export function portraitOf(opponent: ExtendedAIType): { id: SitterId; src: string; soft: string } | null {
  const id = personaFor(opponent);
  return id === 'maschera' ? null : { id, src: PORTRAITS[id], soft: PREVIEWS[id] };
}

/** The CPU opponents, chosen by their portraits: a start screen at the 3D table comes up with these three. */
export const CPU_SITTERS: readonly SitterId[] = ['scimmietta', 'furbo', 'esperto'];
/** The language models of the website. Apple's can be chosen only in the iOS app, which has the pictures at hand. */
export const MODEL_SITTERS: readonly SitterId[] = ['claude', 'gemini', 'gpt', 'openrouter'];

/** Whatever has been asked for. It stays: a picture nobody holds may have to be fetched again. */
const asked = new Map<SitterId, HTMLImageElement>();
/** Of those, what has neither come nor failed yet. */
const onTheirWay = new Map<SitterId, Promise<void>>();

/**
 * Has the browser fetch portraits, once each. An <img> for the same file shares
 * the download, and so do the first ones, which the page has asked for before
 * this script was there (scripts/build/portraitsAhead.ts).
 */
export function askForPortraits(who: readonly SitterId[], priority: 'high' | 'low' = 'high'): void {
  for (const id of who) {
    if (asked.has(id)) continue;
    const picture = new Image();
    asked.set(id, picture);
    picture.fetchPriority = priority;
    picture.src = PORTRAITS[id];
    if (picture.complete) continue;
    onTheirWay.set(id, new Promise((resolve) => {
      const settled = (come: boolean) => {
        // Perhaps the network is back when it is needed
        if (!come) asked.delete(id);
        onTheirWay.delete(id);
        resolve();
      };
      picture.onload = () => settled(true);
      picture.onerror = () => settled(false);
    }));
  }
}

/** Resolves when nothing asked for is on its way any more; null if nothing is. */
export const portraitsComing = (): Promise<unknown> | null => (onTheirWay.size > 0 ? Promise.all(onTheirWay.values()) : null);
