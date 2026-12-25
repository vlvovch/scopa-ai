// When the 3D table starts a match with a fresh deck: after a restart or a
// rematch, but not for the course of a match or for a card that comes back.
import { describe, it, expect } from 'vitest';
import { isNewMatch } from './useMatchKey';

const at = (roundNumber: number, cardsLeft: number) => ({ roundNumber, cardsLeft });

describe('isNewMatch', () => {
  it('follows a match without starting a new one', () => {
    expect(isNewMatch(at(1, 40), at(1, 40))).toBe(false);
    expect(isNewMatch(at(1, 40), at(1, 39))).toBe(false);
    expect(isNewMatch(at(1, 0), at(2, 36))).toBe(false);
    expect(isNewMatch(at(1, 0), at(2, 40))).toBe(false);
  });

  it('starts one when the rounds begin again, whatever is left to play', () => {
    expect(isNewMatch(at(2, 36), at(1, 36))).toBe(true);
    expect(isNewMatch(at(3, 12), at(1, 40))).toBe(true);
  });

  it('starts one when the first round is dealt again', () => {
    expect(isNewMatch(at(1, 34), at(1, 36))).toBe(true);
    expect(isNewMatch(at(1, 0), at(1, 40))).toBe(true);
  });

  it('takes a single card that comes back in Scopa for one the server refused', () => {
    expect(isNewMatch(at(1, 35), at(1, 36))).toBe(false);
    expect(isNewMatch(at(1, 11), at(1, 12))).toBe(false);
  });

  it('starts one in Briscola even after a single card', () => {
    expect(isNewMatch(at(1, 39), at(1, 40))).toBe(true);
  });
});
