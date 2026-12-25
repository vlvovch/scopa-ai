import { describe, expect, it } from 'vitest';
import type { CardValue, Suit } from '../contract';
import { Grievance, type Grief, hurts, type Loss } from './Grievance';

const loss = (times: number, id: string, more: Partial<Loss> = {}): Loss => {
  const [suit, value] = id.split('-');
  return { times, game: 'scopa', card: { id, suit: suit as Suit, value: Number(value) as CardValue }, big: false, lead: 0, ...more };
};

describe('Grievance', () => {
  /** One round: every card in `ids` is taken as soon as it lies there. */
  const round = (grievance: Grievance, ids: string, more: Partial<Loss> = {}): Grief[] =>
    ids.split(' ').map((id, i) => {
      const act = grievance.answer(loss(i + 1, id, more));
      grievance.shown(act);
      return act;
    });

  it('collapses over the third loss only if it hurts', () => {
    expect(round(new Grievance(), 'cups-4 cups-5 cups-6')).toEqual(['robbed', 'robbedAgain', 'robbed']);
    for (const dear of ['coins-2', 'clubs-7']) expect(round(new Grievance(), `cups-4 cups-5 ${dear}`)[2]).toBe('robbedDespair');
    expect(round(new Grievance(), 'cups-4 cups-5 cups-6', { lead: -0.4 })[2]).toBe('robbedDespair');
    expect(round(new Grievance(), 'cups-4 cups-5 cups-6 coins-4')[3]).toBe('robbedDespair');
  });

  it('collapses once in a match; afterwards it is tired of it', () => {
    const grievance = new Grievance();
    expect(round(grievance, 'coins-2 coins-3 coins-4 coins-5 coins-6 coins-7')).toEqual(['robbed', 'robbedAgain', 'robbedDespair', 'resigned', 'robbedAgain', 'resigned']);
    for (let i = 0; i < 3; i++) expect(round(grievance, 'coins-2 coins-3 coins-4 coins-5')).toEqual(['robbed', 'robbedAgain', 'resigned', 'robbedAgain']);
    grievance.clear();
    expect(round(grievance, 'coins-2 coins-3 coins-4')).toContain('robbedDespair');
  });

  it('never does the same twice in a row within a round', () => {
    const grievance = new Grievance();
    for (const ids of ['cups-2 cups-3 cups-4 cups-5 cups-6 cups-8 cups-9', 'coins-2 cups-3 cups-4 coins-5 cups-6 cups-8 coins-9']) {
      const acts = round(grievance, ids);
      acts.slice(1).forEach((act, i) => expect(act).not.toBe(acts[i]));
    }
  });

  it('keeps the collapse if louder things came first', () => {
    const grievance = new Grievance();
    // Worked out, but never shown: the player made a scopa with it
    expect(grievance.answer(loss(3, 'coins-2'))).toBe('robbedDespair');
    expect(grievance.answer(loss(4, 'coins-3'))).toBe('robbedDespair');
  });

  it('is as loud as for any other big capture when much goes along', () => {
    expect(new Grievance().answer(loss(1, 'cups-4', { big: true }))).toBe('oppBigCapture');
    expect(hurts(loss(3, 'cups-4', { big: true }))).toBe(true);
    // Only aces and threes are stolen in Briscola
    expect(hurts(loss(3, 'cups-3', { game: 'briscola' }))).toBe(true);
    expect(hurts(loss(3, 'cups-3'))).toBe(false);
  });
});
