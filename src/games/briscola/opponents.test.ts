// A saved opponent plays only where it can. And it goes by the settings on the
// screen: those in the storage are one drawing behind.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { migrateStoredSettings } from '../../hooks/useSettings';

const read = vi.fn(() => null);
beforeEach(() => {
  vi.resetModules();
  read.mockClear();
  vi.stubGlobal('localStorage', { getItem: read, setItem: () => {}, removeItem: () => {} });
  for (const key of ['VITE_GEMINI_API_KEY', 'VITE_OPENAI_API_KEY', 'VITE_CLAUDE_API_KEY', 'VITE_OPENROUTER_API_KEY', 'VITE_PROXY_URL']) vi.stubEnv(key, '');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const seated = async (saved: Parameters<typeof import('./opponents').whoCanPlay>[0], settings: Record<string, unknown> = {}) => {
  const { availableOpponents, whoCanPlay } = await import('./opponents');
  return whoCanPlay(saved, availableOpponents(migrateStoredSettings(settings)));
};

it('always has the CPU opponents', async () => {
  for (const name of ['random', 'heuristic', 'expert'] as const) expect(await seated(name)).toBe(name);
});

it('seats Furbo for a language model without a valid key, and the model once there is one', async () => {
  for (const name of ['gemini', 'openai', 'claude', 'openrouter'] as const) {
    expect(await seated(name)).toBe('heuristic');
    expect(await seated(name, { [`${name}ApiKey`]: 'k', [`${name}KeyValid`]: false })).toBe('heuristic');
    expect(await seated(name, { [`${name}ApiKey`]: 'k', [`${name}KeyValid`]: true })).toBe(name);
  }
  // Nothing of this from the storage
  expect(read).not.toHaveBeenCalled();
});

it('takes the key of the build where the player has none, and not in place of a wrong one', async () => {
  vi.stubEnv('VITE_CLAUDE_API_KEY', 'k');
  expect(await seated('claude')).toBe('claude');
  expect(await seated('claude', { claudeApiKey: 'wrong', claudeKeyValid: false })).toBe('heuristic');
});

it('seats Furbo where there is no free AI and no model on the device', async () => {
  expect([await seated('gemini-free'), await seated('apple')]).toEqual(['heuristic', 'heuristic']);
  vi.resetModules();
  vi.stubEnv('VITE_PROXY_URL', 'https://proxy.example');
  expect(await seated('gemini-free')).toBe('gemini-free');
});
