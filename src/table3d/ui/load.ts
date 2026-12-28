// The seam to the 3D chunk. The games may import this file; what it loads
// (three.js, the engine, the overlay) stays out of their bundles.

import { HOME_VENUE } from '../contract';
import type { EngineOptions } from '../TableEngine';
import { askForPortraits, MODEL_SITTERS, portraitsComing } from './portraits';

type Chunk = typeof import('./TableView');
export type TableViewComponent = Chunk['TableView'];

let loading: Promise<Chunk> | null = null;
let loaded: Chunk | null = null;

/** A view has asked for the chunk: from then on a failure stays. */
let needed = false;

const loadChunk = (): Promise<Chunk> => (loading ??= import('./TableView').then((chunk) => (loaded = chunk)));

/**
 * The 3D view as a component. A page asks for it once: a failure stays until
 * the page is reloaded, and the player is told so (t.table3d.notLoaded).
 * Another try could not be trusted: a browser may remember a script that
 * failed (App.tsx, retryLoad), and Vite asks for a style sheet only once, so
 * the view could come up without its own.
 */
export async function loadTableView(): Promise<TableViewComponent> {
  needed = true;
  // Safari would download what is on its way a second time. Whatever fails there gets its real try now
  await Promise.allSettled(coming.values());
  return (await loadChunk()).TableView;
}

/** Files that have been fetched ahead, or are on their way. */
const coming = new Map<string, Promise<void>>();

function fetchFile(file: string): Promise<void> {
  let there = coming.get(file);
  if (!there) {
    there = fetch(import.meta.env.BASE_URL + file).then(async (response) => {
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      await response.arrayBuffer();
    });
    coming.set(file, there);
    there.catch(() => coming.delete(file));
  }
  return there;
}

/**
 * Puts files of the 3D table into the browser's cache before they are
 * imported ahead of need. Safari asks for a script only once per page, also
 * when that fails, and nobody is going to miss it for a while: a moment
 * without a network on the start screen would cost the player the 3D table.
 * What fetch() does not get can be asked for again. The build names the files
 * of each part in the page (scripts/build/table3dFiles.ts); in development
 * and in the packaged app it does not, and they are simply imported.
 */
async function fetchAhead(...parts: string[]): Promise<void> {
  const list = document.getElementById('table3d-files')?.textContent;
  if (!list) return;
  const files = JSON.parse(list) as Record<string, string[] | undefined>;
  await Promise.all(parts.flatMap((part) => files[part] ?? []).map(fetchFile));
}

/**
 * Before anyone needs it a script may fail to arrive unnoticed (a TypeError).
 * That shall not cost the player the match in 3D: the view tries for itself,
 * and Chrome does fetch it again. Not after any other error: of a style sheet
 * that is missing Vite tells only once, and the view would come up without it.
 */
async function loadChunkAhead(): Promise<Chunk> {
  if (!loading) await fetchAhead('TableView');
  try {
    return await loadChunk();
  } catch (error) {
    if (!needed && error instanceof TypeError) loading = null;
    throw error;
  }
}

/** The view if it has been loaded already: then it is there without a moment of nothing. */
export const loadedTableView = (): TableViewComponent | null => loaded && loaded.TableView;

/**
 * Whether to fetch anything before it is needed. Not while offline: that would
 * use up the only attempt this page has. Nor if the visitor saves data.
 */
function mayLoadAhead(): boolean {
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  return navigator.onLine && !connection?.saveData;
}

/** So long the big files wait for the portraits at most; mostly those are there already. */
const PORTRAITS_FIRST_MS = 600;

/**
 * The start screen's portraits are looked at now, the table only later: a
 * megabyte that is asked for together with them would make them slow. Null if
 * none is on its way: then nobody loses a moment.
 */
function portraitsFirst(): Promise<unknown> | null {
  const coming = portraitsComing();
  return coming && Promise.race([coming, new Promise((resolve) => setTimeout(resolve, PORTRAITS_FIRST_MS))]);
}

/** Fetch the 3D chunk ahead of its use; a failure shows up when it is needed. */
export function preloadTable3D(): void {
  if (mayLoadAhead()) (portraitsFirst() ?? Promise.resolve()).then(loadChunkAhead).catch(() => undefined);
}

/**
 * Have the whole table made ahead of its use (ui/usePreparedTable.ts says
 * when). A failure is nobody's business yet: it shows up when the table is
 * needed, if it is still there then.
 */
export async function prepareTable3D(options: EngineOptions, signal: AbortSignal): Promise<void> {
  if (!mayLoadAhead() || !canShowTable3D()) return;
  const coming = portraitsFirst();
  if (coming) {
    await coming;
    if (signal.aborted) return;
  }
  try {
    const others = fetchAhead(options.opponent, options.venue ?? HOME_VENUE[options.opponent]);
    const [{ prepareTable }] = await Promise.all([loadChunkAhead(), others]);
    if (!signal.aborted) await prepareTable(options);
    // After everything else, the portraits that a language model is shown by
    if (!signal.aborted) askForPortraits(MODEL_SITTERS, 'low');
  } catch {
    // The engine has reported it
  }
}

/** The classic table has been chosen, before the match or in it: nothing of the 3D one goes on being made. */
export function dismissTable3D(inMatch: boolean): void {
  loaded?.dismissTable(inMatch);
}

let supported: boolean | null = null;

/** Whether this browser has WebGL 2. Asked once: a test context is not free. */
export function canShowTable3D(): boolean {
  if (supported === null) {
    try {
      const context = document.createElement('canvas').getContext('webgl2');
      supported = context !== null;
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      supported = false;
    }
  }
  return supported;
}

/**
 * `?stats=1`, for testers (stage/Readout.ts). Asked here, as the page loads:
 * by the time the 3D chunk is there the address may be another one, for
 * example after the choice of a game on the first visit.
 */
const stats = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('stats');
export const asksForStats = stats !== null;
/** `?stats=2`: also what each part of the picture costs (stage/Measuring.ts). */
export const asksToMeasure = stats === '2';
