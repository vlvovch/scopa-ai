import { describe, it, expect } from 'vitest';
import { applyMovedData } from './movedData';
import { DEFAULT_SETTINGS } from '../hooks/useSettings';
import { setSystemLanguage } from '../i18n/systemLanguage';
import type { KeyValueStorage } from './storage';

function memory(initial: Record<string, unknown> = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  const storage: KeyValueStorage = { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v), remove: (k) => void map.delete(k) };
  return { storage, map, json: (k: string) => JSON.parse(map.get(k) ?? 'null') };
}
const packet = (data: Record<string, unknown>, extra = {}) =>
  JSON.stringify({ v: 1, left: 0, data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])), ...extra });

const game = (id: string, timestamp: number) => ({ id, timestamp, opponentType: 'expert', playerScore: 11, opponentScore: 5 });
const match = (status: string, mark = 0) => ({ status, mark, round: {}, players: {} });

describe('applyMovedData', () => {
  it('puts everything in place in a new app', () => {
    const { storage, map, json } = memory();
    const moved = applyMovedData(packet({
      'scopa-game-stats': { games: [game('a', 1), game('b', 2)], lastUpdated: 2 },
      'briscola-game-stats': { matches: [{ id: 'm', timestamp: 3 }] },
      'scopa-settings': { deck: 'piacentine', openaiApiKey: 'k1', openaiKeyValid: true, claudeApiKey: 'k2', settingsVersion: 2, thinkingLevel: 'low' },
      'scopa-game-state': match('playing'),
      'scopa-language': 'it',
      'selected-game': 'briscola',
    }), storage);
    expect(moved).toEqual({ scopa: 2, briscola: 1, settings: true, apiKeys: 2, match: 'moved', left: 0 });
    expect(json('scopa-game-stats').games).toHaveLength(2);
    expect(json('scopa-settings')).toMatchObject({ deck: 'piacentine', openaiApiKey: 'k1', openaiKeyValid: true, claudeApiKey: 'k2', thinkingLevel: 'low' });
    expect(json('scopa-game-state').status).toBe('playing');
    expect([map.get('scopa-language'), map.get('selected-game')]).toEqual(['it', 'briscola']);
  });

  it('adds to what was played here meanwhile, in the order of play, and twice changes nothing', () => {
    const { storage, json } = memory({ 'scopa-game-stats': { games: [game('new', 9)], lastUpdated: 9 } });
    const sent = packet({ 'scopa-game-stats': { games: [game('a', 1), game('b', 2)] } });
    expect(applyMovedData(sent, storage).scopa).toBe(2);
    expect(json('scopa-game-stats').games.map((g: { id: string }) => g.id)).toEqual(['a', 'b', 'new']);
    expect(applyMovedData(sent, storage).scopa).toBe(0);
    expect(json('scopa-game-stats').games).toHaveLength(3);
  });

  it('knows Briscola records without an id by the time they ended', () => {
    const { storage, json } = memory({ 'briscola-game-stats': { matches: [{ id: 'given-on-load', timestamp: 5 }] } });
    expect(applyMovedData(packet({ 'briscola-game-stats': { matches: [{ cpuBot: 'expert', timestamp: 5 }, { cpuBot: 'expert', timestamp: 6 }] } }), storage).briscola).toBe(1);
    expect(json('briscola-game-stats').matches).toHaveLength(2);
  });

  it('keeps what the player has set here, and an API key together with its check', () => {
    const { storage, map, json } = memory({
      'scopa-settings': { ...DEFAULT_SETTINGS, deck: 'sarde', openaiApiKey: 'mine', openaiKeyValid: false },
      'scopa-language': 'en',
    });
    const moved = applyMovedData(packet({
      'scopa-settings': { ...DEFAULT_SETTINGS, deck: 'piacentine', soundEnabled: false, openaiApiKey: 'old', openaiKeyValid: true, geminiApiKey: 'g', geminiKeyValid: true },
      'scopa-language': 'it',
    }), storage);
    expect(json('scopa-settings')).toMatchObject({ deck: 'sarde', soundEnabled: false, openaiApiKey: 'mine', openaiKeyValid: false, geminiApiKey: 'g', geminiKeyValid: true });
    expect(moved.apiKeys).toBe(1);
    expect(map.get('scopa-language')).toBe('en');
  });

  it('does not take what the first start saves by itself for a choice', () => {
    const sent = packet({ 'scopa-language': 'it', 'scopa-spectator-ais': 'theirs', 'selected-game': 'briscola' });
    const saved = { 'scopa-language': 'en', 'scopa-spectator-ais': 'default', 'selected-game': 'scopa' };
    setSystemLanguage('en');
    const fresh = memory(saved);
    applyMovedData(sent, fresh.storage);
    expect(Object.fromEntries(fresh.map)).toEqual({ 'scopa-language': 'it', 'scopa-spectator-ais': 'theirs', 'selected-game': 'scopa' });
    // English on an Italian phone was picked here
    setSystemLanguage('it');
    const picked = memory(saved);
    applyMovedData(sent, picked.storage);
    expect(picked.map.get('scopa-language')).toBe('en');
    setSystemLanguage(null);
  });

  it('never replaces a match going on here, but does one that is over', () => {
    const sent = packet({ 'scopa-game-state': match('playing', 1) });
    const busy = memory({ 'scopa-game-state': match('roundEnd', 2) });
    expect(applyMovedData(sent, busy.storage).match).toBe('kept');
    expect(busy.json('scopa-game-state').mark).toBe(2);
    const over = memory({ 'scopa-game-state': match('gameEnd', 2) });
    expect(applyMovedData(sent, over.storage).match).toBe('moved');
    expect(over.json('scopa-game-state').mark).toBe(1);
  });

  it('does the same with a match of Briscola, on its own', () => {
    const sent = packet({ 'scopa-game-state': match('playing', 1), 'briscola-game-state': { v: 1, game: { mark: 1 } } });
    const { storage, json } = memory({ 'briscola-game-state': { v: 1, game: { mark: 2 } } });
    expect(applyMovedData(sent, storage).match).toBe('moved');
    expect([json('scopa-game-state').mark, json('briscola-game-state').game.mark]).toEqual([1, 2]);
    expect(applyMovedData(packet({ 'briscola-game-state': { v: 1, game: {} } }), storage).match).toBe('kept');
    expect(applyMovedData(packet({ 'briscola-game-state': { v: 1, game: {} } }), memory().storage).match).toBe('moved');
  });

  it('leaves out a damaged or finished match, damaged lists and keys nobody asked for', () => {
    const { storage, map } = memory();
    const moved = applyMovedData(packet({
      'scopa-game-state': '{"status":"playing"',
      'scopa-game-stats': '[]',
      'briscola-game-stats': 'x',
      'scopa-mp-session': { roomCode: 'SCOPA-AB12' },
      'anything': 'else',
    }), storage);
    expect(moved).toEqual({ scopa: 0, briscola: 0, settings: false, apiKeys: 0, match: 'none', left: 0 });
    expect(map.size).toBe(0);
    expect(applyMovedData(packet({ 'scopa-game-state': match('gameEnd') }), storage).match).toBe('none');
  });

  it.each(['', 'null', '[]', '{}', '{"v":2,"data":{}}', '{"v":1}'])('refuses %s and changes nothing', (sent) => {
    const { storage, map } = memory();
    expect(() => applyMovedData(sent, storage)).toThrow();
    expect(map.size).toBe(0);
  });
});
