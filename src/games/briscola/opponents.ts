import type { BriscolaOpponentName } from './StartScreen';
import { isAppleAvailable } from './ai/apple';
import { isGeminiFreeAvailable } from './ai/gemini-free';
import { isClaudeKeyValid, isGeminiKeyValid, isOpenAIKeyValid, isOpenRouterKeyValid, type GameSettings } from '../../hooks/useSettings';

export type AvailableOpponents = Record<BriscolaOpponentName, boolean>;

/**
 * Who can play here and now. By the settings as they are, not as they are
 * stored: they are stored only after the screen has been drawn with them, and
 * a key found valid in that moment would be missed.
 */
export const availableOpponents = (settings: GameSettings): AvailableOpponents => ({
  random: true,
  heuristic: true,
  expert: true,
  'gemini-free': isGeminiFreeAvailable(),
  gemini: isGeminiKeyValid(settings),
  openai: isOpenAIKeyValid(settings),
  claude: isClaudeKeyValid(settings),
  openrouter: isOpenRouterKeyValid(settings),
  apple: isAppleAvailable(),
});

/**
 * A saved opponent, or Furbo in its place if it cannot play now: its key has
 * been removed, say, or Apple Intelligence turned off. The saved choice is left
 * as it is, so that it counts again when the key is back.
 */
export const whoCanPlay = (saved: BriscolaOpponentName, available: AvailableOpponents): BriscolaOpponentName =>
  (available[saved] ? saved : 'heuristic');
