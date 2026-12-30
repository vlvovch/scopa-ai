// Service Worker for the Scopa/Briscola PWAs — single source for both
// games. The __TOKENS__ below are replaced at build time by the
// injectSwPrecache plugin in vite.config.ts (game name, icon, build id,
// the content-hashed /assets/* list, which a static file cannot know, and
// the card files of every deck).
// A build that fails to replace them fails loudly in the plugin.
//
// Two caches with different lifetimes:
//   APP_CACHE  ("<game>-app-<buildId>") — index.html + every /assets/*
//     bundle, written ONLY at install as one atomic set and never
//     overwritten at runtime. This guarantees the cached HTML and the
//     hashed JS/CSS it references are always a matched pair, so an
//     offline launch always boots. (The old single-cache design runtime-
//     cached the JS, then deleted it on the next deploy's cache-name
//     bump before re-caching — one brief online open after a deploy left
//     HTML cached with no JS, and the next offline launch green-screened.)
//   STATIC_CACHE ("<game>-static-<ver>") — cards, sounds, icons,
//     manifest. Survives deploys (no more re-downloading every card each
//     release). Non-default decks are added here at runtime as they are
//     used, or all at once when the installed app asks for them
//     (EXTRA_DECK_ASSETS below). The version comes from
//     VITE_STATIC_CACHE_VER in the game's .env file — bump it only when
//     media files change in place (the
//     cache is cache-first with no revalidation, so a changed file under
//     an unchanged URL never reaches existing visitors otherwise).
const APP_CACHE = '__GAME__-app-__BUILD_ID__';
const STATIC_CACHE = '__GAME__-static-__STATIC_VER__';

const APP_ASSETS = [__APP_ASSETS__];

// Every lookup ignores Vary: each cache holds one copy per URL, and a
// server that answers with `Vary: Origin` (vite preview does; a CORS rule or
// a CDN could) would otherwise make the module-script requests, which carry
// an Origin header, miss the copies stored at install — an offline launch
// would then load the HTML and none of its JS.
const MATCH = { ignoreVary: true };

const STATIC_ASSETS = [
  '__ICON_PATH__',
  '/manifest.json',
  '/pwa-192.png',
  '/pwa-512.png',
  // Card images (Napoletane deck — the shared GameSettings default;
  // other decks are cached at runtime by the fetch handler below)
  '/cards/napoletane/back.webp',
  '/cards/napoletane/coins-1.webp',
  '/cards/napoletane/coins-2.webp',
  '/cards/napoletane/coins-3.webp',
  '/cards/napoletane/coins-4.webp',
  '/cards/napoletane/coins-5.webp',
  '/cards/napoletane/coins-6.webp',
  '/cards/napoletane/coins-7.webp',
  '/cards/napoletane/coins-8.webp',
  '/cards/napoletane/coins-9.webp',
  '/cards/napoletane/coins-10.webp',
  '/cards/napoletane/cups-1.webp',
  '/cards/napoletane/cups-2.webp',
  '/cards/napoletane/cups-3.webp',
  '/cards/napoletane/cups-4.webp',
  '/cards/napoletane/cups-5.webp',
  '/cards/napoletane/cups-6.webp',
  '/cards/napoletane/cups-7.webp',
  '/cards/napoletane/cups-8.webp',
  '/cards/napoletane/cups-9.webp',
  '/cards/napoletane/cups-10.webp',
  '/cards/napoletane/swords-1.webp',
  '/cards/napoletane/swords-2.webp',
  '/cards/napoletane/swords-3.webp',
  '/cards/napoletane/swords-4.webp',
  '/cards/napoletane/swords-5.webp',
  '/cards/napoletane/swords-6.webp',
  '/cards/napoletane/swords-7.webp',
  '/cards/napoletane/swords-8.webp',
  '/cards/napoletane/swords-9.webp',
  '/cards/napoletane/swords-10.webp',
  '/cards/napoletane/clubs-1.webp',
  '/cards/napoletane/clubs-2.webp',
  '/cards/napoletane/clubs-3.webp',
  '/cards/napoletane/clubs-4.webp',
  '/cards/napoletane/clubs-5.webp',
  '/cards/napoletane/clubs-6.webp',
  '/cards/napoletane/clubs-7.webp',
  '/cards/napoletane/clubs-8.webp',
  '/cards/napoletane/clubs-9.webp',
  '/cards/napoletane/clubs-10.webp',
  // Suit icons for score screen
  '/cards/napoletane/suits/coins.svg',
  // The App Store badge on the start screens (one per language), so an
  // installed copy that updates in the background never shows a broken
  // image when it is next opened offline
  '/badges/app-store-badge-en.svg',
  '/badges/app-store-badge-it.svg',
  // Sound effects (MP3 for Safari/iOS compatibility)
  '/sounds/broom-sweep.mp3',
  '/sounds/card-fan-1.mp3',
  '/sounds/card-fan-2.mp3',
  '/sounds/card-place-1.mp3',
  '/sounds/card-place-2.mp3',
  '/sounds/card-shove-1.mp3',
  '/sounds/card-shove-2.mp3',
  '/sounds/card-slide-1.mp3',
  '/sounds/card-slide-2.mp3',
  '/sounds/chips-stack-1.mp3',
  '/sounds/chips-stack-4.mp3',
  '/sounds/coin-dropped-81172.mp3'
];

// Every card file of the other decks (the build lists public/cards; the
// default deck is already in STATIC_ASSETS). Fetched only when the page asks
// for it, which the installed app does (Play Store app, home-screen
// install) and a browser tab does not, so a one-time visitor doesn't spend
// ~3.5 MB on decks they may never pick. The download starts after install,
// once this worker is active, so it never delays the first offline copy.
const EXTRA_DECK_ASSETS = [__DECK_ASSETS__].filter((url) => !STATIC_ASSETS.includes(url));

// Fetch every entry of `urls` this device doesn't hold yet into
// STATIC_CACHE, one by one (gentle on a weak connection); a file that fails
// is simply left for the next attempt. Resolves to the number still missing.
// 'no-cache' asks the server about every file (it answers 304 when the
// browser's own copy is current). The server sends no Cache-Control, so a
// browser may consider its copy fresh for a while and hand it over without
// asking; right after a version bump that would put the old file into the new
// cache, where nothing revalidates it again.
async function topUp(urls) {
  const cache = await caches.open(STATIC_CACHE);
  let missing = 0;
  for (const url of urls) {
    if (await cache.match(url, MATCH)) continue;
    try {
      const response = await fetch(new Request(url, { cache: 'no-cache' }));
      if (response.status !== 200 || isPage(response)) throw new Error(url);
      await cache.put(url, response);
    } catch {
      missing++;
    }
  }
  return missing;
}

const topUpStatic = () => topUp(STATIC_ASSETS);

// One deck download at a time, however many status requests arrive.
let deckDownload = null;
function downloadDecks() {
  if (!deckDownload) deckDownload = topUp(EXTRA_DECK_ASSETS).finally(() => { deckDownload = null; });
  return deckDownload;
}

// Install: the app set is atomic (all-or-nothing — a half-cached app is
// worse than none, because activate would then delete the old complete
// cache) and it alone decides whether the install succeeds. The static set
// (cards, sounds, icons) is best-effort: it used to be all-or-nothing as
// well, so one card that failed to download on a patchy connection failed
// the whole install and the device had no offline copy at all — Chrome's
// own "You're offline" page on the next airplane-mode launch. Whatever is
// missing now is fetched again on later online launches (topUpStatic from
// the navigation handler) and on first use (the cache-first handler).
self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(APP_CACHE).then((cache) => cache.addAll(APP_ASSETS)),
      topUpStatic(),
    ])
  );
  self.skipWaiting();
});

// The page asks whether this device can launch offline (the "Available
// offline" line on the start screens, src/components/UI/OfflineStatus.tsx).
// Ready = every app file and every precached media file is in the cache,
// plus every deck when the page says `allDecks` (the installed app); in
// that case any missing deck files are downloaded in the background, and
// the page keeps asking until the answer is ready.
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'offline-status' || !event.ports[0]) return;
  const allDecks = event.data.allDecks === true;
  event.waitUntil(
    (async () => {
      const [app, media] = await Promise.all([caches.open(APP_CACHE), caches.open(STATIC_CACHE)]);
      let missing = 0;
      let missingDecks = 0;
      for (const url of APP_ASSETS) if (!(await app.match(url, MATCH))) missing++;
      for (const url of STATIC_ASSETS) if (!(await media.match(url, MATCH))) missing++;
      if (allDecks) for (const url of EXTRA_DECK_ASSETS) if (!(await media.match(url, MATCH))) missingDecks++;
      event.ports[0].postMessage({ ready: missing + missingDecks === 0, missing: missing + missingDecks });
      if (missingDecks) await downloadDecks();
    })()
  );
});

// Activate: drop every cache of ours that isn't current — old app caches
// from previous builds and the pre-split names ("scopa-v18",
// "briscola-v4") both match the prefix. Runs only after install fully
// succeeded, so the new complete app cache is already in place.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((n) => n.startsWith('__GAME__-') && n !== APP_CACHE && n !== STATIC_CACHE)
          .map((n) => caches.delete(n))
      )
    )
  );
  self.clients.claim();
});

// Fetch strategy:
//   - navigations / HTML -> network-first so new deploys land on the next
//     online launch, but the response is NOT written to any cache: the
//     offline fallback always comes from APP_CACHE, whose HTML is
//     guaranteed to match its precached assets. (Runtime-caching a newer
//     HTML over the install-time one is exactly what caused offline
//     launches to reference JS that wasn't cached.)
//   - manifest.json -> network-first with STATIC_CACHE fallback.
//   - /assets/* (content-hashed, immutable) -> cache-first; misses (e.g.
//     a lazy chunk of a newer build fetched while the old SW is still in
//     control) are fetched and added to APP_CACHE.
//   - everything else same-origin (cards of non-default decks, etc.) ->
//     cache-first into STATIC_CACHE, so once used it works offline and
//     survives deploys.
// A page is never stored in place of a file: the server answers a path it does
// not have with index.html and status 200 (a script asked for while a deploy is
// still uploading), and cache-first would hand that out until its cache is
// replaced: the next deploy, or for STATIC_CACHE the next raised version.
const isPage = (response) => (response.headers.get('content-type') || '').includes('text/html');

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET') return;

  // Skip external API calls (Gemini, OpenAI, Claude) + analytics.
  if (url.hostname.includes('googleapis.com') ||
    url.hostname.includes('openai.com') ||
    url.hostname.includes('anthropic.com') ||
    url.hostname.includes('google.com')) {
    return;
  }
  if (url.pathname.includes('analytics')) return;

  // Only handle same-origin requests.
  if (url.origin !== self.location.origin) return;

  const isNavigation =
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('.html');

  if (isNavigation) {
    const network = fetch(event.request);
    event.respondWith(
      network.catch(() =>
        caches.open(APP_CACHE).then(async (cache) =>
          (await cache.match(event.request, MATCH)) || cache.match('/', MATCH)
        )
      )
    );
    // Online launch: fill in any media the install could not fetch.
    event.waitUntil(network.then(() => topUpStatic(), () => {}));
    return;
  }

  if (url.pathname === '/manifest.json') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request, MATCH))
    );
    return;
  }

  const targetCache = url.pathname.startsWith('/assets/') ? APP_CACHE : STATIC_CACHE;
  event.respondWith(
    caches.match(event.request, MATCH).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !isPage(networkResponse)) {
            const copy = networkResponse.clone();
            caches.open(targetCache).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => undefined);
    })
  );
});
