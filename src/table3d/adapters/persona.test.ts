import { expect, it } from 'vitest';
import type { ExtendedAIType } from '../../games/scopa/ai';
import { companyFor } from './persona';

it('tells a bot, which decides at once, from a language model and from a person', () => {
  const company = (opponent: ExtendedAIType | null, watching = false) => companyFor(opponent, watching);
  expect((['random', 'heuristic', 'expert'] as const).map((bot) => company(bot))).toEqual(['bot', 'bot', 'bot']);
  for (const model of ['gemini-free', 'openai', 'claude-singleturn', 'openrouter', 'apple'] as const) expect(company(model)).toBe('model');
  // Briscola says null for a person online
  expect([company(null), company('multiplayer')]).toEqual(['person', 'person']);
  // Two that are watched have the same text, whoever they are
  expect([company('expert', true), company('openai', true)]).toEqual(['watched', 'watched']);
});
