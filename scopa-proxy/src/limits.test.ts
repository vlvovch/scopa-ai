// The free-AI proxy's daily quotas: the per-player allowance, the shared
// cap, games already counted, the day roll-over and the cleanup; what one
// game may cost and how big a request may be.
import { describe, it, expect } from 'vitest';
import { GameQuota, GameSpend, BodyTooLargeError, costOfUsage, expiryFor, readBody } from './limits.js';

const DAY = '2026-09-19';

describe('GameQuota', () => {
  it('admits a player up to the allowance and then refuses a new game for that player', () => {
    const q = new GameQuota(3, 60);
    expect(q.admit('a', 'g1', DAY)).toMatchObject({ ok: true, gamesUsed: 1, gamesLimit: 3, globalUsed: 1, globalLimit: 60 });
    expect(q.admit('a', 'g2', DAY).ok).toBe(true);
    expect(q.admit('a', 'g3', DAY)).toMatchObject({ ok: true, gamesUsed: 3 });
    expect(q.admit('a', 'g4', DAY)).toMatchObject({ ok: false, scope: 'user', gamesUsed: 3, gamesLimit: 3 });
    // another player is unaffected
    expect(q.admit('b', 'g5', DAY)).toMatchObject({ ok: true, gamesUsed: 1, globalUsed: 4 });
  });

  it('keeps serving a game already counted, for the player and for the day', () => {
    const q = new GameQuota(1, 1);
    expect(q.admit('a', 'g1', DAY).ok).toBe(true);
    expect(q.admit('a', 'g1', DAY)).toMatchObject({ ok: true, gamesUsed: 1, globalUsed: 1 });
  });

  it('refuses a new game for everyone once the shared cap is reached, even with player allowance left', () => {
    const q = new GameQuota(3, 2);
    expect(q.admit('a', 'g1', DAY).ok).toBe(true);
    expect(q.admit('b', 'g2', DAY).ok).toBe(true);
    const refused = q.admit('c', 'g3', DAY);
    expect(refused).toMatchObject({ ok: false, scope: 'global', gamesUsed: 0, gamesLimit: 3, globalUsed: 2, globalLimit: 2 });
    // the refused game was not counted against the player
    expect(q.admit('c', 'g3', DAY).scope).toBe('global');
    // games in progress keep going
    expect(q.admit('a', 'g1', DAY).ok).toBe(true);
  });

  it('reports the player allowance before the shared cap when both are exhausted', () => {
    const q = new GameQuota(1, 1);
    q.admit('a', 'g1', DAY);
    expect(q.admit('a', 'g2', DAY).scope).toBe('user');
  });

  it('starts a new day with empty counts', () => {
    const q = new GameQuota(1, 1);
    q.admit('a', 'g1', DAY);
    expect(q.admit('a', 'g2', DAY).ok).toBe(false);
    expect(q.admit('a', 'g2', '2026-09-20')).toMatchObject({ ok: true, gamesUsed: 1, globalUsed: 1 });
  });

  it('cleans up player entries after their day has expired', () => {
    const q = new GameQuota(3, 60);
    q.admit('a', 'g1', DAY);
    q.admit('b', 'g2', DAY);
    expect(q.activePlayers).toBe(2);
    expect(q.cleanup(expiryFor(DAY) - 1)).toBe(0);
    expect(q.cleanup(expiryFor(DAY))).toBe(2);
    expect(q.activePlayers).toBe(0);
  });

  it('expires entries an hour after the next UTC midnight', () => {
    expect(new Date(expiryFor(DAY)).toISOString()).toBe('2026-09-20T01:00:00.000Z');
  });
});

describe('costOfUsage', () => {
  it('prices the prompt as input, the answer and its thinking as output', () => {
    const sol = { input: 2, output: 10 };
    expect(costOfUsage({ promptTokenCount: 1_000_000, candidatesTokenCount: 0 }, sol)).toBeCloseTo(2, 9);
    expect(costOfUsage({ promptTokenCount: 2500, candidatesTokenCount: 60, thoughtsTokenCount: 90 }, sol)).toBeCloseTo(0.0065, 9);
    expect(costOfUsage(undefined, sol)).toBe(0);
    expect(costOfUsage({ promptTokenCount: -5, thoughtsTokenCount: Number.NaN }, sol)).toBe(0);
  });
});

describe('GameSpend', () => {
  it('lets a game run until it has cost the cap, then refuses it for the day only', () => {
    const s = new GameSpend(2, 2);
    for (let i = 0; i < 3; i++) {
      expect(s.start('g1', DAY)).toBeNull();
      s.finish('g1', DAY, 0.7);
    }
    expect(s.spent('g1', DAY)).toBeCloseTo(2.1, 9);
    expect(s.start('g1', DAY)).toBe('spent');
    // other games, and the same game the next day, are not affected
    expect(s.start('g2', DAY)).toBeNull();
    expect(s.start('g1', '2026-09-20')).toBeNull();
  });

  it('holds at most two requests of a game at once, and a failure costs nothing', () => {
    const s = new GameSpend(2, 2);
    expect(s.start('g1', DAY)).toBeNull();
    expect(s.start('g1', DAY)).toBeNull();
    expect(s.start('g1', DAY)).toBe('busy');
    s.finish('g1', DAY, 0);
    expect(s.start('g1', DAY)).toBeNull();
    expect(s.spent('g1', DAY)).toBe(0);
  });

  it('forgets past days once nothing of theirs is under way', () => {
    const s = new GameSpend(2, 2);
    s.start('g1', DAY);
    const later = expiryFor(DAY) + 1;
    expect(s.cleanup(later)).toBe(0);
    s.finish('g1', DAY, 0.1);
    expect(s.cleanup(later)).toBe(1);
  });
});

describe('readBody', () => {
  it('reads a body up to the limit and refuses a larger one', async () => {
    const { Readable } = await import('node:stream');
    await expect(readBody(Readable.from([Buffer.from('{"a":'), Buffer.from('1}')]), 100)).resolves.toBe('{"a":1}');
    await expect(readBody(Readable.from([Buffer.alloc(60), Buffer.alloc(60)]), 100)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
});
