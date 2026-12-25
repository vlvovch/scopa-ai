// The seam to the 3D chunk. The games may import this file; what it loads
// (three.js, the engine, the overlay) stays out of their bundles.

export type TableViewComponent = typeof import('./TableView')['TableView'];

let loading: Promise<TableViewComponent> | null = null;

/**
 * The 3D view as a component. A page asks for it once: a failure stays until
 * the page is reloaded, and the player is told so (t.table3d.notLoaded).
 * Another try could not be trusted: a browser may remember a script that
 * failed (App.tsx, retryLoad), and Vite asks for a style sheet only once, so
 * the view could come up without its own.
 */
export function loadTableView(): Promise<TableViewComponent> {
  loading ??= import('./TableView').then((module) => module.TableView);
  return loading;
}

/**
 * Fetch the 3D chunk ahead of its use; a failure shows up when it is needed.
 * Not while offline: that would use up the only attempt this page has.
 */
export function preloadTable3D(): void {
  if (!navigator.onLine) return;
  loadTableView().catch(() => undefined);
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
