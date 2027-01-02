import { expect, it, vi } from 'vitest';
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

it.each([
  ['claude', true, 'claude'], ['gpt', true, 'gpt'], ['gemini', true, 'gemini'],
  ['claude', false, 'furbo'], ['gpt', false, 'furbo'], ['gemini', false, 'furbo'],
  ['openrouter', true, 'openrouter'], ['openrouter', false, 'furbo'],
  ['maschera', true, 'maschera'], ['maschera', false, 'furbo'],
  ['unknown', true, 'furbo'], ['', true, 'furbo'],
] as const)('previews %s on Medium only in development (dev=%s)', async (id, dev, expected) => {
  vi.stubEnv('DEV', dev);
  vi.stubGlobal('window', { location: { search: '?preview=' + id } });
  vi.resetModules();
  try {
    const { personaFor, companyFor } = await import('./persona');
    expect(personaFor('heuristic')).toBe(expected);
    expect(personaFor('multiplayer')).toBe('maschera');
    expect(companyFor('heuristic', false)).toBe('bot');
    expect(personaFor('openai')).toBe('gpt');
    expect(personaFor('gemini-free')).toBe('gpt');
    expect(personaFor('gemini')).toBe('gemini');
    expect(personaFor('claude')).toBe('claude');
    expect(personaFor('openrouter')).toBe('openrouter');
    expect(personaFor('openrouter-singleturn')).toBe('openrouter');
    expect(personaFor('expert')).toBe('esperto');
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});
