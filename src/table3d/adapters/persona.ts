import type { ExtendedAIType } from '../../games/scopa/ai';
import type { PersonaId } from '../contract';
import type { Company } from '../ui/turnText';

// In development, let the local Medium CPU wear one of the AI players'
// portraits, bodies and voices. Game logic and scorekeeping keep the CPU's ID.
function previewPersona(): PersonaId {
  if (import.meta.env?.DEV && typeof window !== 'undefined') {
    const id = new URLSearchParams(window.location.search).get('preview');
    if (id === 'gpt' || id === 'claude' || id === 'gemini' || id === 'openrouter') return id;
  }
  return 'furbo';
}

const medium = previewPersona();

/** Who sits across the table for each kind of opponent (Briscola's names are a subset). */
export function personaFor(opponent: ExtendedAIType): PersonaId {
  switch (opponent) {
    case 'random':
      return 'scimmietta';
    case 'heuristic':
      return medium;
    case 'expert':
      return 'esperto';
    case 'gemini':
    case 'gemini-singleturn':
      return 'gemini';
    case 'openai':
    case 'openai-singleturn':
    case 'gemini-free': // the Free AI, GPT-6.2 Sol since 2026-12-31 (src/ai/freeAI.ts)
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

/** Whom the viewer plays with; `opponent` null: a person online. The three animals' bots decide at once, a language model does not. */
export function companyFor(opponent: ExtendedAIType | null, watching: boolean): Company {
  if (watching) return 'watched';
  if (opponent === null || opponent === 'multiplayer') return 'person';
  return opponent === 'random' || opponent === 'heuristic' || opponent === 'expert' ? 'bot' : 'model';
}
