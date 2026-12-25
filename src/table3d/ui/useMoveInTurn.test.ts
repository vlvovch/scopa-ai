import { describe, expect, it } from 'vitest';
import { moveInTurn } from './useMoveInTurn';

describe('moveInTurn', () => {
  it('keeps the move that is being shown until it is done', () => {
    expect(moveInTurn('first', 'second', true)).toBe('first');
    expect(moveInTurn('first', 'second', false)).toBe('second');
  });

  it('never holds on to a move that is gone, nor back a first one', () => {
    expect(moveInTurn('first', null, true)).toBeNull();
    expect(moveInTurn(null, 'first', true)).toBe('first');
  });
});
