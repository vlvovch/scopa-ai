/**
 * Has the page itself ask for the portraits of the three CPU opponents, if the
 * 3D table is going to be on: a script in the head, before the app's scripts and
 * styles. The app would ask only when it has been loaded and has drawn the start
 * screen, and then everything else of the 3D table is asked for in the same
 * moment. With the classic table nothing else comes then, and the page does not
 * let its own scripts wait for pictures: the soft ones stand in until those are there. Only the finished build knows the names of the files.
 * Used by vite.config.ts and unit-tested.
 */
export function withPortraitsAhead(html: string, files: readonly string[], base: string, opensWith: string | undefined): string {
  const portraits = ['scimmietta', 'furbo', 'esperto'].map((id) => {
    const file = files.find((name) => new RegExp(`/table3d-${id}-[\\w-]+\\.webp$`).test(name));
    if (!file) throw new Error(`withPortraitsAhead: no portrait of ${id} in the build`);
    return base + file;
  });
  if (!html.includes('</title>')) throw new Error('withPortraitsAhead: no title in index.html');
  return html.replace('</title>', () => `</title>\n  <script>${script(portraits, opensWith === '3d' ? '3d' : '2d')}</script>`);
}

/**
 * Which table comes up is decided as in the app (src/hooks/useSettings.ts):
 * `?table=`, else the player's choice, else what the build opens with. Not
 * whether the stored opponent is one of the three: that is Scopa's, Briscola
 * always comes up with them, and which game it will be is not known here. The
 * pictures are held in a variable: what nobody holds may have to be fetched again.
 */
const script = (portraits: string[], opensWith: string) => `
    (function (settings) {
      try { settings = JSON.parse(localStorage.getItem('scopa-settings')) || settings; } catch (e) { }
      var asked = /[?&]table=(2d|3d)(&|$)/i.exec(location.search);
      if ((asked ? asked[1].toLowerCase() : settings.tableView || '${opensWith}') !== '3d') return;
      window.__portraits = ${JSON.stringify(portraits)}.map(function (src) {
        var picture = new Image();
        picture.fetchPriority = 'high';
        picture.src = src;
        return picture;
      });
    })({});
  `;
