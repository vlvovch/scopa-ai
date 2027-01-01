// The seam to the 3D chunk. The games may import this file; what it loads
// (three.js, the engine, the overlay) stays out of their bundles.

import { IS_NATIVE_BUILD } from '../../platform/native';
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
export async function loadTableView(guest: Guest): Promise<TableViewComponent> {
  needed = true;
  letGo(partsFor(guest));
  // Safari would download what is on its way a second time. Whatever fails there gets its real try now
  await Promise.allSettled(Array.from(coming.values(), ({ there }) => there));
  return (await loadChunk()).TableView;
}

/** Who sits at the table, and where: beside the view, what a match needs. */
type Guest = Pick<EngineOptions, 'opponent' | 'venue'>;
const partsFor = ({ opponent, venue }: Guest): string[] => [opponent, venue ?? HOME_VENUE[opponent]];

/** A match has begun with this one. What is still on its way for another is of no use now. */
export function dropOthers(guest: Guest): void {
  letGo(partsFor(guest));
}

/** Files that have been fetched ahead, or are on their way. */
const coming = new Map<string, { there: Promise<void>; arrived: boolean; stop: () => void }>();

function fetchFile(file: string): Promise<void> {
  const known = coming.get(file);
  if (known) return known.there;
  const over = new AbortController();
  const download = {
    arrived: false,
    stop: () => over.abort(),
    there: fetch(import.meta.env.BASE_URL + file, { signal: over.signal }).then(async (response) => {
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      await response.arrayBuffer();
      download.arrived = true;
    }),
  };
  coming.set(file, download);
  download.there.catch(() => {
    if (coming.get(file) === download) coming.delete(file);
  });
  return download.there;
}

/** The files of each part, as the build has written them into the page; null in development and in the packaged app. */
function filesOfParts(): Record<string, string[] | undefined> | null {
  const list = document.getElementById('table3d-files')?.textContent;
  return list ? JSON.parse(list) : null;
}

/**
 * Stops the downloads for an opponent or a place that is no longer the choice.
 * No match shall wait for them, nor share the line with them. The view itself
 * is always of use.
 */
function letGo(wanted: string[]): void {
  const files = coming.size ? filesOfParts() : null;
  if (!files) return;
  const keep = new Set(['TableView', ...wanted].flatMap((part) => files[part] ?? []));
  for (const [file, download] of coming) {
    if (download.arrived || keep.has(file)) continue;
    coming.delete(file);
    download.stop();
  }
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
  const files = filesOfParts();
  if (!files) return;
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
 * The apps have every file at hand, on a plane as well.
 */
export function mayLoadAhead(): boolean {
  if (IS_NATIVE_BUILD) return true;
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
    const parts = partsFor(options);
    letGo(parts);
    const others = fetchAhead(...parts);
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
  letGo([]);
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
