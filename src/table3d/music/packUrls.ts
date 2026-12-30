// Where the music is. The packs get hashed names under /assets/, so music that
// was made again reaches everybody.

import type { PersonaId } from '../contract';

const URLS = import.meta.glob<string>('./packs/*.music', { query: '?url', import: 'default', eager: true });

/** null: nobody has written music for that opponent. */
export const musicUrl = (persona: PersonaId): string | null => URLS[`./packs/${persona}.music`] ?? null;
