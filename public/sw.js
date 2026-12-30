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

// A page is never stored in place of a file: the server answers a path it does
// not have with index.html and status 200 (a script asked for while a deploy is
// still uploading), and cache-first would hand that out until its cache is
// replaced: the next deploy, or for STATIC_CACHE the next raised version.
const isPage = (response) => (response.headers.get('content-type') || '').includes('text/html');

// 'no-cache' asks the server about every file (it answers 304 when the
// browser's own copy is current). The server sends no Cache-Control, so a
// browser may consider its copy fresh for a while and hand it over without
// asking: the page of the last deploy beside the scripts of this one, or,
// right after a version bump, the old card in the new cache, where nothing
// revalidates it again.
const fresh = (url) => new Request(url, { cache: 'no-cache' });

/** The entries of `urls` that the cache does not hold. */
async function missingFrom(cacheName, urls) {
  const held = new Set((await (await caches.open(cacheName)).keys()).map((request) => new URL(request.url).pathname));
  return urls.filter((url) => !held.has(url));
}

// Fetch every entry of `urls` this device doesn't hold yet into STATIC_CACHE,
// a few at a time. A file that fails is simply left for the next attempt, one
// that hangs is given up, and a pass in which nothing gets through any more
// (no network, no space left) ends early.
const AT_ONCE = 6;
const FILE_TIMEOUT_MS = 30000;
async function topUp(urls) {
  if (self.navigator.onLine === false) return;
  const cache = await caches.open(STATIC_CACHE);
  const queue = await missingFrom(STATIC_CACHE, urls);
  let failedInARow = 0;
  const work = async () => {
    while (queue.length && failedInARow < AT_ONCE) {
      const url = queue.shift();
      const giveUp = new AbortController();
      const timer = setTimeout(() => giveUp.abort(), FILE_TIMEOUT_MS);
      try {
        const response = await fetch(fresh(url), { signal: giveUp.signal });
        if (response.status !== 200 || isPage(response)) throw new Error(url);
        await cache.put(url, response);
        failedInARow = 0;
      } catch {
        failedInARow++;
      } finally {
        clearTimeout(timer);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
}

// One pass at a time over each set, however many events ask for it.
const passes = new Map();
function onePass(name, work) {
  if (!passes.has(name)) passes.set(name, work().finally(() => passes.delete(name)));
  return passes.get(name);
}
const topUpMedia = () => onePass('media', async () => topUp(await mediaOfThisDevice()));
const topUpDecks = () => onePass('decks', () => topUp(EXTRA_DECK_ASSETS));

// After a raised version the media of the version before stay until the new
// ones are complete: offline, an old card is better than none (the fetch
// handler looks there last). Until then this device's set is the base set and
// the files of other decks that it held before.
// Only a lower version is older: while a new worker installs, this one must not
// take the cache it is filling for a leftover.
const isMedia = (name) => name.startsWith('__GAME__-static-');
const versionOf = (name) => Number(name.slice('__GAME__-static-v'.length));
const isOlderMedia = (name) => isMedia(name) && versionOf(name) < versionOf(STATIC_CACHE);
async function mediaOfThisDevice() {
  const before = new Set();
  for (const name of (await caches.keys()).filter(isOlderMedia)) {
    for (const request of await (await caches.open(name)).keys()) before.add(new URL(request.url).pathname);
  }
  return [...STATIC_ASSETS, ...EXTRA_DECK_ASSETS.filter((url) => before.has(url))];
}
async function dropOlderMedia() {
  const older = (await caches.keys()).filter(isOlderMedia);
  if (!older.length || (await missingFrom(STATIC_CACHE, await mediaOfThisDevice())).length) return;
  await Promise.all(older.map((name) => caches.delete(name)));
}

// The app set is all-or-nothing: a half-cached app is worse than none, because
// activate would then delete the old complete cache.
async function saveApp() {
  const cache = await caches.open(APP_CACHE);
  await cache.addAll(APP_ASSETS.map(fresh));
  for (const url of APP_ASSETS) {
    if (!url.startsWith('/assets/') || !isPage(await cache.match(url, MATCH))) continue;
    await cache.delete(url);
    throw new Error(`the server has a page in place of ${url}`);
  }
}

// Install: the app set alone decides whether the install succeeds. The static
// set (cards, sounds, icons) is best-effort: it used to be all-or-nothing as
// well, so one card that failed to download on a patchy connection failed
// the whole install and the device had no offline copy at all — Chrome's
// own "You're offline" page on the next airplane-mode launch. The install
// waits for it only a moment, because a browser that is closed while the
// worker still installs forgets it. Whatever is missing then is fetched on
// later online launches (the navigation handler), when the start screen asks
// for the status (below) and on first use (the cache-first handler).
const MEDIA_WAIT_MS = 5000;
self.addEventListener('install', (event) => {
  const moment = new Promise((resolve) => setTimeout(resolve, MEDIA_WAIT_MS));
  event.waitUntil(Promise.all([saveApp(), Promise.race([topUpMedia(), moment])]));
  self.skipWaiting();
});

// The page asks whether this device can launch offline (the "Available
// offline" line on the start screens, src/components/UI/OfflineStatus.tsx).
// Ready = every app file and every precached media file is in the cache,
// plus every deck when the page says `allDecks` (the installed app).
// Missing media are downloaded in the background, and the page keeps asking
// until the answer is ready.
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'offline-status' || !event.ports[0]) return;
  const allDecks = event.data.allDecks === true;
  event.waitUntil(
    (async () => {
      const [app, media, decks] = await Promise.all([
        missingFrom(APP_CACHE, APP_ASSETS),
        missingFrom(STATIC_CACHE, STATIC_ASSETS),
        allDecks ? missingFrom(STATIC_CACHE, EXTRA_DECK_ASSETS) : [],
      ]);
      const missing = app.length + media.length + decks.length;
      event.ports[0].postMessage({ ready: missing === 0, missing });
      if (media.length) await topUpMedia();
      if (decks.length) await topUpDecks();
      await dropOlderMedia();
    })()
  );
});

// Activate: drop every cache of ours that isn't current — old app caches
// from previous builds and the pre-split names ("scopa-v18",
// "briscola-v4") both match the prefix. Runs only after install fully
// succeeded, so the new complete app cache is already in place. Older media
// go only if the new ones are complete, too.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (name) => name.startsWith('__GAME__-') && name !== APP_CACHE && !isMedia(name);
      await Promise.all((await caches.keys()).filter(old).map((name) => caches.delete(name)));
      await dropOlderMedia();
    })()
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
    event.waitUntil(network.then(() => topUpMedia().then(dropOlderMedia), () => {}));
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
    caches.open(targetCache).then((cache) => cache.match(event.request, MATCH)).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !isPage(networkResponse)) {
            const copy = networkResponse.clone();
            caches.open(targetCache).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        // Without a network: perhaps the media of the version before have it
        .catch(() => caches.match(event.request, MATCH));
    })
  );
});
