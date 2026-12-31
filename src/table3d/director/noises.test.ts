import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PersonaId } from '../contract';
import { LINES, type Language, type LineCue } from './lines';
import { NOISES, NOTED_ACTS, type NotedCue, type SoundCue } from './noises';
import { Outbursts } from './Outbursts';

const LANGUAGES: Language[] = ['en', 'it'];

describe.each(Object.entries(NOISES))('the sounds of %s', (id, noises) => {
  it.each(LANGUAGES)('are not mistaken for one another, nor for a line: the recording goes by the text (%s)', (language) => {
    const texts = noises.map(({ text }) => text[language]);
    expect(new Set(texts).size).toBe(texts.length);
    const said = Object.values(LINES[id as PersonaId]![language]).flat();
    expect(texts.filter((text) => said.includes(text))).toEqual([]);
  });

  it('fit a small bubble', () => {
    for (const { text } of noises) for (const language of LANGUAGES) expect(text[language].length).toBeLessThanOrEqual(16);
  });

  it('leave the great moments their words, and never hurry the player', () => {
    const inWords: SoundCue[] = ['greet', 'scopa', 'oppScopa', 'robbedDespair', 'winRound', 'loseRound', 'tieRound', 'winMatch', 'loseMatch', 'impatient', 'stillWaiting', 'yourTurn', 'nervous'];
    expect(noises.flatMap(({ for: cues }) => cues).filter((cue) => inWords.includes(cue))).toEqual([]);
  });

  it('answer a poke, good luck and bad luck', () => {
    for (const cue of ['poked', 'capture', 'bigCapture', 'oppBigCapture', 'robbed', 'relieved', 'thinking'] as const) {
      expect(noises.some(({ for: cues }) => cues.includes(cue)), cue).toBe(true);
    }
  });

  it.each(Object.keys(NOTED_ACTS) as NotedCue[])('have two for a card nobody overlooks, so that one is always at hand (%s)', (cue) => {
    expect(noises.filter(({ for: cues }) => cues.includes(cue)).length).toBeGreaterThan(1);
  });

  it('neither laugh at bad news nor groan at good news', () => {
    const groans = ['argh', 'hiss', 'sigh', 'aww', 'graah', 'hmpf', 'uhoh', 'eek', 'ahem', 'ow'];
    for (const { id: noise, for: cues, laugh } of noises) {
      if (laugh) expect(cues.filter((cue) => ['belloGivenUp', 'oppTrump', 'belloDealt', 'trumpTurned', 'trumpSpent'].includes(cue)), noise).toEqual([]);
      if (groans.includes(noise)) expect(cues.filter((cue) => ['belloOffered', 'ownTrump', 'belloDealt', 'trumpTurned', 'trumpSpent'].includes(cue)), noise).toEqual([]);
    }
  });

  it('sound different when a great trump of the player’s is a surprise and when it hurts', () => {
    expect(noises.filter(({ for: cues }) => cues.includes('trumpSpent') && cues.includes('oppTrump'))).toEqual([]);
  });

  it('answer a second poke too, also when there is nothing to laugh about', () => {
    expect(noises.filter(({ for: cues, laugh }) => cues.includes('poked') && !laugh).length).toBeGreaterThan(1);
  });
});

describe('Outbursts', () => {
  let outbursts: Outbursts;
  beforeEach(() => {
    outbursts = new Outbursts();
    outbursts.cast('furbo');
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('come out of silence only, but answer a poke in the middle of a talk', () => {
    expect(outbursts.choose('bigCapture', 100, 10)).toBeNull();
    expect(outbursts.choose('poked', 100, 0)).not.toBeNull();
  });

  it('are more than ten seconds apart, whatever they answer', () => {
    const answers = Array.from({ length: 40 }, (_, i) => outbursts.choose('poked', i * 1.5, 0));
    const at = answers.flatMap((noise, i) => (noise ? [i * 1.5] : []));
    expect(at.length).toBeGreaterThan(3);
    at.slice(1).forEach((time, i) => expect(time - at[i]).toBeGreaterThan(10));
  });

  it('are not the same twice running, nor within two minutes', () => {
    const cues: LineCue[] = ['oppBigCapture', 'capture', 'robbed'];
    const heard = Array.from({ length: 60 }, (_, i) => outbursts.choose(cues[i % 3], i * 15, 15)?.id ?? null);
    const made = heard.filter((id) => id !== null);
    expect(made.length).toBeGreaterThan(15);
    made.forEach((id, i) => expect(id).not.toBe(made[i - 1]));
    heard.forEach((id, i) => { if (id) expect(heard.slice(Math.max(0, i - 7), i)).not.toContain(id); });
  });

  it('need no silence for a card nobody overlooks, but are not the same twice running there either', () => {
    const heard = Array.from({ length: 8 }, (_, i) => outbursts.choose('oppTrump', i * 12, 0)?.id);
    expect(new Set(heard)).toEqual(new Set(['hmpf', 'argh']));
    heard.slice(1).forEach((id, i) => expect(id).not.toBe(heard[i]));
    // What happens at every turn does need it, after these as after any other
    expect(outbursts.choose('capture', 100, 4)).toBeNull();
  });

  it('are no giggle when somebody is poked who is losing', () => {
    outbursts.cast('gemini');
    const poked = (glum: boolean) => Array.from({ length: 20 }, (_, i) => outbursts.choose('poked', i * 20, 0, glum)).filter(Boolean);
    expect(poked(false).some((noise) => noise!.laugh)).toBe(true);
    outbursts.cast('gemini');
    expect(poked(true).length).toBeGreaterThan(0);
    expect(poked(true).some((noise) => noise!.laugh)).toBe(false);
  });

  it('are nobody’s who has no voice', () => {
    outbursts.cast('maschera');
    expect(outbursts.choose('bigCapture', 1000, 1000)).toBeNull();
  });
});
