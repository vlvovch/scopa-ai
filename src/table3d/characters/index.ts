// Who can sit across the table. Each opponent is loaded on demand from its
// own module, which exports `create`; one line here adds it.

import type { PersonaId } from '../contract';
import type { Character, CharacterFactory, CharacterOptions } from './Character';

const CHARACTERS: Record<PersonaId, () => Promise<{ create: CharacterFactory }>> = {
  scimmietta: () => import('./scimmietta/scimmietta'),
  furbo: () => import('./furbo/furbo'),
  esperto: () => import('./esperto/esperto'),
  claude: () => import('./claude/claude'),
  gemini: () => import('./gemini/gemini'),
  gpt: () => import('./gpt/gpt'),
  openrouter: () => import('./openrouter/openrouter'),
  apple: () => import('./apple/apple'),
  maschera: () => import('./maschera/maschera'),
};

export async function createCharacter(id: PersonaId, options: CharacterOptions): Promise<Character> {
  const { create } = await CHARACTERS[id]();
  return create(options);
}
