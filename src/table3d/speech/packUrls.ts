// Where the voice packs are. They get hashed names under /assets/, so a voice
// that was made again reaches everybody.

import type { PersonaId } from '../contract';
import type { Language } from '../director/lines';

const URLS = import.meta.glob<string>('./packs/*.voice', { query: '?url', import: 'default', eager: true });

/** null: that opponent has no voice in that language. */
export const packUrl = (persona: PersonaId, language: Language): string | null => URLS[`./packs/${persona}.${language}.voice`] ?? null;
