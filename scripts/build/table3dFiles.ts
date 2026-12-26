/**
 * Which files each part of the 3D table consists of: its view (TableView),
 * every opponent and every place, by the name of its script. The page carries
 * the list, so that src/table3d/ui/load.ts can fetch the files before it
 * imports them; only the finished build knows their names. What a part shares
 * with the view is left out: nothing is shown without the view. Used by
 * vite.config.ts and unit-tested.
 */
export function table3dFiles(bundle: Record<string, Output>): Record<string, string[]> {
  const collect = (fileName: string, files: Set<string>) => {
    const script = bundle[fileName];
    if (!script || files.has(fileName) || !OF_THE_TABLE.test(fileName)) return files;
    files.add(fileName);
    script.viteMetadata?.importedCss.forEach((file) => files.add(file));
    script.imports?.forEach((file) => collect(file, files));
    return files;
  };
  const parts = Object.values(bundle).filter(({ fileName, isDynamicEntry }) => isDynamicEntry && OF_THE_TABLE.test(fileName));
  const view = parts.find(({ name }) => name === VIEW);
  if (!view) throw new Error(`table3dFiles: no ${VIEW} among the scripts of the 3D table`);
  const shared = collect(view.fileName, new Set());
  return Object.fromEntries(parts.map((part) => [
    part.name, part === view ? [...shared] : [...collect(part.fileName, new Set())].filter((file) => !shared.has(file)),
  ]));
}

/** As vite.config.ts names them (scriptName). */
const OF_THE_TABLE = /\/table3d-[^/]+\.js$/;
const VIEW = 'TableView';

/** What is needed of Rollup's output; only scripts have imports. */
interface Output {
  fileName: string;
  name?: string;
  isDynamicEntry?: boolean;
  imports?: string[];
  viteMetadata?: { importedCss: Set<string> };
}
