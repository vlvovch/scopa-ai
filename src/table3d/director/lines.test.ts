import { describe, expect, it } from 'vitest';
import { LINES } from './lines';

const BOOKS = Object.entries(LINES).flatMap(([persona, books]) =>
  Object.entries(books).map(([language, book]) => ({ persona, language, book })),
);

/** Those whose turns can take long: the language models. */
const MODELS = ['claude', 'gemini', 'gpt', 'openrouter', 'apple'];

describe.each(BOOKS)('what $persona says ($language)', ({ persona, book }) => {
  it('is said on one occasion only', () => {
    // A recording belongs to its text: with one text for two cues, one of them gets the mood of the other
    const texts = Object.values(book).flat();
    expect(texts.filter((text, n) => texts.indexOf(text) !== n)).toEqual([]);
  });

  it('fits the speech bubble', () => {
    expect(Object.values(book).flat().filter((text) => !text || text.length > 31)).toEqual([]);
  });

  it('is enough for a player who takes their time', () => {
    expect(book.impatient!.length).toBeGreaterThanOrEqual(3);
    expect(book.stillWaiting).toHaveLength(3);
  });

  it('is enough for long turns of its own', () => {
    expect(book.thinking!.length).toBeGreaterThanOrEqual(MODELS.includes(persona) ? 5 : 4);
  });
});
