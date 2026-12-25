import type { ExtendedAIType } from '../../games/scopa/ai';
import type { PersonaId } from '../contract';

/** Who sits across the table for each kind of opponent (Briscola's names are a subset). */
export function personaFor(opponent: ExtendedAIType): PersonaId {
  switch (opponent) {
    case 'random':
      return 'scimmietta';
    case 'heuristic':
      return 'furbo';
    case 'expert':
      return 'esperto';
    case 'gemini':
    case 'gemini-singleturn':
    case 'gemini-free':
      return 'gemini';
    case 'openai':
    case 'openai-singleturn':
      return 'gpt';
    case 'claude':
    case 'claude-singleturn':
      return 'claude';
    case 'openrouter':
    case 'openrouter-singleturn':
      return 'openrouter';
    case 'apple':
      return 'apple';
    case 'multiplayer':
      return 'maschera';
  }
}
