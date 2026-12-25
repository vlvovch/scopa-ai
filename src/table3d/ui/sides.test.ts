// The 3D table has two sides: what the games import, and the lazy chunk
// behind load.ts. A module of src/table3d that the lazy side shares with only
// one of the games becomes a chunk of its own in the other game's build, and
// that build fails (vite.config.ts, injectSwPrecache). Types may be shared.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

const SRC = resolve(__dirname, '../..');

const found = (path: string) =>
  ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => path + end).find((p) => existsSync(p) && statSync(p).isFile());

const imports = new Map<string, { path: string; lazy: boolean }[]>();

/** What a source file imports from src/ at run time: the compiler has dropped the types. */
function importsOf(file: string) {
  const known = imports.get(file);
  if (known) return known;
  const list: { path: string; lazy: boolean }[] = [];
  imports.set(file, list);
  if (!/\.tsx?$/.test(file)) return list;
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
  });
  for (const { fileName, pos } of ts.preProcessFile(outputText).importedFiles) {
    const path = fileName.startsWith('.') && found(resolve(dirname(file), fileName));
    if (path) list.push({ path, lazy: /import\(\s*$/.test(outputText.slice(0, pos)) });
  }
  return list;
}

function reach(entry: string, alsoLazy: boolean): Set<string> {
  const seen = new Set([resolve(SRC, entry)]);
  for (const file of seen) {
    for (const { path, lazy } of importsOf(file)) if (alsoLazy || !lazy) seen.add(path);
  }
  return seen;
}

it('shares no code between the lazy 3D view and only one of the games', () => {
  const scopa = reach('games/scopa/ScopaApp.tsx', false);
  const briscola = reach('games/briscola/BriscolaApp.tsx', false);
  const view = reach('table3d/ui/TableView.tsx', true);
  // The walk itself: it stops at the lazy import in load.ts, and goes on behind it
  expect(scopa).not.toContain(resolve(SRC, 'table3d/ui/TableView.tsx'));
  expect(view).toContain(resolve(SRC, 'table3d/characters/furbo/furbo.ts'));

  const shared = [...view].filter((file) => scopa.has(file) !== briscola.has(file)).map((file) => relative(SRC, file));
  expect(shared.filter((file) => file.startsWith('table3d/'))).toEqual([]);
}, 60_000);
