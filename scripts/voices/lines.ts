/**
 * Prints everything the opponents at the 3D table can say, as JSON, for
 * whoever renders the voices: [{ persona, language, cue, text }]. A text one
 * opponent says on several occasions is listed once, with the first of them.
 *
 *   npx tsx scripts/voices/lines.ts > lines.json
 */
import { LINES, type LineBook } from '../../src/table3d/director/lines';

const lines = Object.entries(LINES).flatMap(([persona, books]) =>
  Object.entries(books).flatMap(([language, book]: [string, LineBook]) => {
    const seen = new Set<string>();
    return Object.entries(book).flatMap(([cue, texts]) =>
      texts.filter((text) => !seen.has(text) && seen.add(text)).map((text) => ({ persona, language, cue, text })),
    );
  }),
);

console.log(JSON.stringify(lines, null, 2));
