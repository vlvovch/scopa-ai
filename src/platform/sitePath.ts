// Paths on the website, for a build that does not live at its root.
//
// The website builds and the packaged app live at '/', where everything here
// changes nothing. The 3D test version lives in a folder of the live site
// (VITE_SITE_FOLDER=/3d, see .env.3d and docs/deployment.md). There the server
// knows only the pages the build wrote: any deeper path, /3d/join/CODE too,
// would open the version at the root. So an invitation is named in the query
// there: /3d/?join=CODE.

/** Vite's base as a prefix for site paths: '' for '/' and for the itch.io uploads ('./'), '/3d' for '/3d/'. */
export function folderOf(base: string): string {
  return base.startsWith('/') ? base.replace(/\/+$/, '') : '';
}

export const SITE_FOLDER = folderOf(import.meta.env.BASE_URL ?? '/');

/** `/briscola` as the address bar needs it. */
export function sitePath(path: string, folder: string = SITE_FOLDER): string {
  return folder + path;
}

/** The address bar's path as the router knows it: without the folder. */
export function routePath(pathname: string, folder: string = SITE_FOLDER): string {
  if (!folder || (pathname !== folder && !pathname.startsWith(`${folder}/`))) return pathname;
  return pathname.slice(folder.length) || '/';
}

/** Path (and query) that opens the lobby of a room. */
export function invitePath(roomCode: string, folder: string = SITE_FOLDER): string {
  return folder ? `${folder}/?join=${roomCode}` : `/join/${roomCode}`;
}

/** Whether the address bar names this room already. */
export function isInvitePath(
  roomCode: string,
  { pathname, search }: Pick<Location, 'pathname' | 'search'> = window.location,
  folder: string = SITE_FOLDER,
): boolean {
  return folder
    ? new URLSearchParams(search).get('join') === roomCode
    : pathname === invitePath(roomCode, folder);
}
