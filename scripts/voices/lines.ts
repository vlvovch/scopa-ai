/**
 * Prints everything the opponents at the 3D table can say, as JSON, for
 * whoever renders the voices: [{ persona, language, cue, text }]. A text one
 * opponent says on several occasions is listed once, with the first of them.
 * With --noises the sounds without words instead: [{ persona, id, text: { en, it } }].
 *
 *   npx tsx scripts/voices/lines.ts > lines.json
 *   npx tsx scripts/voices/lines.ts --noises > noises.json
 */
import { LINES, type LineBook } from '../../src/table3d/director/lines';
import { NOISES } from '../../src/table3d/director/noises';

const lines = Object.entries(LINES).flatMap(([persona, books]) =>
  Object.entries(books).flatMap(([language, book]: [string, LineBook]) => {
    const seen = new Set<string>();
    return Object.entries(book).flatMap(([cue, texts]) =>
      texts.filter((text) => !seen.has(text) && seen.add(text)).map((text) => ({ persona, language, cue, text })),
    );
  }),
);

const noises = Object.entries(NOISES).flatMap(([persona, all]) => all.map(({ id, text }) => ({ persona, id, text })));

console.log(JSON.stringify(process.argv.includes('--noises') ? noises : lines, null, 2));
