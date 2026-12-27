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

/** The figure that will sit there. */
export function portraitOf(opponent: ExtendedAIType): string | null {
  const id = personaFor(opponent);
  return id === 'maschera' ? null : PORTRAITS[id];
}
