import { beforeEach, describe, expect, it, vi } from 'vitest';

const saved = vi.hoisted(() => new Map<string, string>());
vi.mock('../platform/storage', () => ({ storage: { get: (key: string) => saved.get(key) ?? null } }));
import { replacesSeat, storedRoom } from './storedSeat';

describe('the seat kept in a room', () => {
  beforeEach(() => saved.clear());

  it('is read for each game', () => {
    saved.set('briscola-mp-session', JSON.stringify({ roomCode: 'BRISCOLA-AAAA' }));
    expect(storedRoom('briscola')).toBe('BRISCOLA-AAAA');
    expect(storedRoom('scopa')).toBeNull();
    saved.set('scopa-mp-session', '{broken');
    expect(storedRoom('scopa')).toBeNull();
  });

  it('is given up only for another room of the same game', () => {
    saved.set('briscola-mp-session', JSON.stringify({ roomCode: 'BRISCOLA-AAAA' }));
    expect(replacesSeat('BRISCOLA-BBBB')).toBe(true);
    expect(replacesSeat('BRISCOLA-AAAA')).toBe(false);
    expect(replacesSeat('SCOPA-BBBB')).toBe(false);
  });
});
