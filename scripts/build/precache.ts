/**
 * Which files of /assets/ the service worker fetches for everybody when it is
 * installed. The scripts of the 3D table (scriptName in vite.config.ts), its
 * stylesheet (named after TableView.tsx), its opponents' portraits (table3d-*),
 * voices and music and the sounds of its cards are not worth that: sw.js caches
 * them when they are first asked for, like any other file under /assets/. Used by
 * vite.config.ts and unit-tested.
 */
export function precachedAssets(files: readonly string[]): string[] {
  // Source maps are for a look into the build (--sourcemap), not for visitors
  const precached = files.filter((file) => !OF_THE_TABLE.test(file) && !file.endsWith('.map'));
  // A new kind of file must not get into every visitor's download unnoticed
  const unknown = precached.find((file) => !/\.(js|css)$/.test(file));
  if (unknown) throw new Error(`precachedAssets: does everybody need ${unknown}? If so, allow this kind of file here; if not, leave it out`);
  return precached;
}

const OF_THE_TABLE = /^table3d-|^TableView-.*\.css$|\.(voice|music|pack)$/;
