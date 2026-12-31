/// <reference types="vitest" />
import { defineConfig, configDefaults } from 'vitest/config'
import { loadEnv, type HtmlTagDescriptor, type IndexHtmlTransformContext } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync, mkdirSync } from 'node:fs'
import { execSync, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { stripWebOnlyBlocks } from './scripts/build/webOnlyHtml'
import { testVersionHtml } from './scripts/build/testVersionHtml'
import { table3dFiles } from './scripts/build/table3dFiles'
import { withPortraitsAhead } from './scripts/build/portraitsAhead'
import { ITALIAN_BRISCOLA, ITALIAN_HOME, withGameHead, withLanguageAlternates, withoutLanguageAlternates } from './scripts/build/gamePageHead'
import { precachedAssets } from './scripts/build/precache'
import { isKeptByWorker } from './scripts/build/staticCache'
import { voicesToOpus } from './scripts/build/nativeVoices'

/**
 * Vite plugin: after the build is written to disk, copy every file in
 * `public/variants/{VITE_GAME}/` over the top of the build output. This
 * lets us swap variant-specific assets (manifest.json, pwa-192.png,
 * pwa-512.png, the SVG favicon) without keeping separate public folders.
 */
function copyVariantAssets(game: string | undefined) {
  let outDir = 'dist'
  return {
    name: 'briscola-scopa:copy-variant-assets',
    configResolved(config: { build: { outDir: string } }) {
      outDir = config.build.outDir
    },
    closeBundle() {
      if (!game) return
      const variantDir = path.resolve('public/variants', game)
      if (!existsSync(variantDir)) return
      for (const file of readdirSync(variantDir)) {
        const from = path.join(variantDir, file)
        if (!statSync(from).isFile()) continue
        copyFileSync(from, path.join(outDir, file))
      }
    },
  }
}

/**
 * Vite plugin (native builds only): the packaged app's web view cannot
 * always decode MP3 through Web Audio (the iPad build running on a Mac has
 * no MP3 decoder in its content process: "unable to find converter"), so
 * the sound effects are converted from public/sounds/*.mp3 with macOS's
 * afconvert after the bundle is written, to the format named by
 * VITE_NATIVE_SOUND_FORMAT: 'wav' (22 kHz 16-bit PCM, about 0.7 MB, the
 * only format that runtime decodes: AAC fails there exactly like MP3) or
 * 'm4a' (AAC, about the size of the MP3s, for devices only). The
 * website keeps the MP3s; src/hooks/useSound.ts asks for the same
 * extension when built for the app. The MP3s are dropped from the bundle.
 */
const NATIVE_SOUND_FORMATS = {
  m4a: { args: ['-f', 'm4af', '-d', 'aac', '-b', '64000'], label: 'AAC' },
  wav: { args: ['-f', 'WAVE', '-d', 'LEI16@22050'], label: 'WAV' },
} as const

function nativeSounds(native: boolean, format: string | undefined) {
  let outDir = 'dist'
  return {
    name: 'briscola-scopa:native-sounds',
    configResolved(config: { build: { outDir: string } }) {
      outDir = config.build.outDir
    },
    closeBundle() {
      // Android's web view decodes the MP3s as they are
      if (!native || format === 'mp3') return
      const ext = (format ?? 'wav') as keyof typeof NATIVE_SOUND_FORMATS
      const spec = NATIVE_SOUND_FORMATS[ext]
      if (!spec) throw new Error(`native sounds: VITE_NATIVE_SOUND_FORMAT must be m4a, wav or mp3, got "${format}"`)
      const srcDir = path.resolve('public/sounds')
      const dstDir = path.join(outDir, 'sounds')
      mkdirSync(dstDir, { recursive: true })
      const mp3s = readdirSync(srcDir).filter((f) => f.endsWith('.mp3'))
      for (const file of mp3s) {
        const out = path.join(dstDir, file.replace(/\.mp3$/, `.${ext}`))
        try {
          execFileSync('afconvert', [...spec.args, path.join(srcDir, file), out], { stdio: 'pipe' })
        } catch (err) {
          throw new Error(`native sounds: afconvert failed for ${file} (macOS only): ${err instanceof Error ? err.message : String(err)}`)
        }
        const shippedMp3 = path.join(dstDir, file)
        if (existsSync(shippedMp3)) unlinkSync(shippedMp3)
      }
      console.log(`native sounds: ${mp3s.length} effects converted to ${spec.label}`)
    },
  }
}

/**
 * Vite plugin (native builds with the 3D table only): the opponents' voices in
 * Opus where VITE_NATIVE_VOICE_FORMAT says so (scripts/build/nativeVoices.ts).
 * The app carries all of them; a visitor of the website loads one, as MP3.
 */
function nativeVoices(native: boolean, format: string | undefined) {
  let outDir = 'dist'
  return {
    name: 'briscola-scopa:native-voices',
    configResolved(config: { build: { outDir: string } }) {
      outDir = config.build.outDir
    },
    async closeBundle() {
      if (!native || !format || format === 'mp3') return
      if (format !== 'opus') throw new Error(`native voices: VITE_NATIVE_VOICE_FORMAT must be opus or mp3, got "${format}"`)
      const { packs, before, after } = await voicesToOpus(path.join(outDir, 'assets'))
      if (!packs) throw new Error('native voices: no voice packs in this build with the 3D table')
      console.log(`native voices: ${packs} packs in Opus, ${(before / 1e6).toFixed(1)} MB became ${(after / 1e6).toFixed(1)} MB`)
    },
  }
}

/**
 * Vite plugin (native builds only): drop the parts of index.html that belong
 * to the website — service-worker registration and its update/reload flow,
 * the analytics loaders, the PWA install counter. They are fenced with
 * `<!-- @web-only:start -->` … `<!-- @web-only:end -->` in index.html. The
 * packaged app bundles everything locally and updates through the store,
 * so a service worker would only add a second, stale copy of the assets.
 */
function stripWebOnlyHtml(native: boolean) {
  return {
    name: 'briscola-scopa:strip-web-only-html',
    transformIndexHtml(html: string) {
      return native ? stripWebOnlyBlocks(html) : html
    },
  }
}

/** Every file under `dir`, as paths relative to it ("napoletane/suits/coins.svg"), sorted. */
function listFilesRecursive(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? listFilesRecursive(path.join(dir, entry.name), `${prefix}${entry.name}/`)
        : [`${prefix}${entry.name}`]
    )
    .sort()
}

/**
 * Vite plugin (a test version in a folder of the live site only, see
 * .env.3d): keep its page away from the live site's service worker, app
 * identity and search entries (scripts/build/testVersionHtml.ts), and drop
 * the files that mean something only at a site's root. The server answers a
 * path it finds no page for with the live version, so /scopa gets its own.
 */
function testVersion(folder: string | undefined) {
  let outDir = 'dist'
  return {
    name: 'briscola-scopa:test-version',
    configResolved(config: { build: { outDir: string } }) {
      outDir = config.build.outDir
    },
    transformIndexHtml(html: string) {
      return folder ? testVersionHtml(html) : html
    },
    closeBundle() {
      if (!folder) return
      for (const file of ['manifest.json', 'robots.txt', 'sitemap.xml', '_redirects', '.well-known']) {
        rmSync(path.join(outDir, file), { recursive: true, force: true })
      }
      mkdirSync(path.join(outDir, 'scopa'), { recursive: true })
      copyFileSync(path.join(outDir, 'index.html'), path.join(outDir, 'scopa', 'index.html'))
    },
  }
}

/**
 * Vite plugin: after the build is written, replace the __TOKENS__ in
 * `<outDir>/sw.js` with the game name, icon, a build id, the actual
 * content-hashed /assets/* file list, and every card file of every deck.
 * The service worker must precache those bundles for offline launches to
 * boot (public/sw.js documents the failure mode), and only the finished
 * build knows their hashed names; the deck list lets the installed app
 * save every deck for offline play without a hand-kept list.
 * Throws if a token is missing so an unpatched sw.js can never ship.
 */
function injectSwPrecache(game: string | undefined, iconPath: string | undefined, staticVer: string | undefined, noWorker = false) {
  let outDir = 'dist'
  return {
    name: 'briscola-scopa:inject-sw-precache',
    configResolved(config: { build: { outDir: string } }) {
      outDir = config.build.outDir
    },
    closeBundle() {
      if (noWorker) {
        // The packaged app and a test version register no service worker (see
        // stripWebOnlyHtml and testVersion); don't ship one at all so it can
        // never be picked up by accident.
        const swPath = path.join(outDir, 'sw.js')
        if (existsSync(swPath)) unlinkSync(swPath)
        return
      }
      if (!game) throw new Error('injectSwPrecache: VITE_GAME is not set')
      if (!iconPath) throw new Error('injectSwPrecache: VITE_ICON_PATH is not set')
      if (!staticVer) throw new Error('injectSwPrecache: VITE_STATIC_CACHE_VER is not set')
      const swPath = path.join(outDir, 'sw.js')
      let sw = readFileSync(swPath, 'utf8')
      const assets = readdirSync(path.join(outDir, 'assets')).sort()
      // Without what only the 3D table needs
      const precached = precachedAssets(assets)
      for (const file of precached) {
        // An app that needed one of them to start would not start offline
        if (file.endsWith('.js') && /(from|import)\s*"\.\/table3d-/.test(readFileSync(path.join(outDir, 'assets', file), 'utf8'))) {
          throw new Error(`injectSwPrecache: ${file} imports a chunk of the 3D table statically`)
        }
      }
      const appAssets = ['/', '/index.html', ...precached.map((f) => `/assets/${f}`)]
      const deckAssets = listFilesRecursive(path.join(outDir, 'cards')).filter(isKeptByWorker).map((f) => `/cards/${f}`)
      const indexHtml = readFileSync(path.join(outDir, 'index.html'))
      const buildId = createHash('md5')
        .update(indexHtml)
        .update(assets.join(','))
        .digest('hex')
        .slice(0, 8)
      const replacements: Array<[string, string]> = [
        ['[__APP_ASSETS__]', JSON.stringify(appAssets)],
        ['[__DECK_ASSETS__]', JSON.stringify(deckAssets)],
        ['__BUILD_ID__', buildId],
        ['__ICON_PATH__', iconPath],
        ['__STATIC_VER__', staticVer],
        ['__GAME__', game],
      ]
      for (const [token, value] of replacements) {
        if (!sw.includes(token)) {
          throw new Error(`injectSwPrecache: token ${token} not found in ${swPath}`)
        }
        sw = sw.split(token).join(value)
      }
      writeFileSync(swPath, sw)
    },
  }
}

/**
 * Vite plugin (the Scopa web build only): write the Briscola page,
 * <outDir>/briscola/index.html, the app page with Briscola's title,
 * description, share card and canonical address. playscopa.net is meant to
 * be the home of both games, so only its build has one; the Briscola site,
 * the itch.io uploads and the packaged app do not. With `italian` (the build
 * at the site's root, as for italianHomePage) also its Italian twin,
 * <outDir>/it/briscola/index.html, and the hreflang links by which the two
 * name each other. See scripts/build/gamePageHead.ts.
 */
function otherGamePage(game: string | undefined, siteUrl: string | undefined, skip: boolean, italian: boolean, folder = '') {
  const other = 'briscola'
  let outDir = 'dist'
  return {
    name: 'briscola-scopa:other-game-page',
    configResolved(config: { build: { outDir: string } }) {
      outDir = config.build.outDir
    },
    closeBundle() {
      if (skip || game !== 'scopa') return
      if (!siteUrl) throw new Error('otherGamePage: VITE_SITE_URL is not set')
      const env = loadEnv(other, process.cwd(), 'VITE_')
      const { VITE_APP_NAME: name, VITE_PAGE_TITLE: title, VITE_APP_DESCRIPTION: description, VITE_THEME_COLOR: themeColor, VITE_ICON_PATH: iconPath } = env
      if (!name || !title || !description || !themeColor || !iconPath) {
        throw new Error(`otherGamePage: .env.${other} must set VITE_APP_NAME, VITE_PAGE_TITLE, VITE_APP_DESCRIPTION, VITE_THEME_COLOR and VITE_ICON_PATH`)
      }
      if (italian && (!env.VITE_PAGE_TITLE_IT || !env.VITE_APP_DESCRIPTION_IT)) {
        throw new Error(`otherGamePage: .env.${other} must set VITE_PAGE_TITLE_IT and VITE_APP_DESCRIPTION_IT`)
      }
      // The other game's icons are served from public/variants/<game> on this site.
      const icons = `/variants/${other}`
      for (const file of ['pwa-192.png', 'pwa-512.png', path.basename(iconPath)]) {
        if (!existsSync(path.join(outDir, icons, file))) throw new Error(`otherGamePage: ${icons}/${file} is not in the build`)
      }
      // The home page's hreflang links (italianHomePage) name it and /it/, not these pages.
      const index = withoutLanguageAlternates(readFileSync(path.join(outDir, 'index.html'), 'utf8'))
      const translations = { en: `${siteUrl}/${other}`, it: `${siteUrl}${ITALIAN_BRISCOLA}` }
      const head = { name, title, description, themeColor, url: translations.en, icons: folder + icons, svgIcon: `${folder}${icons}/${path.basename(iconPath)}` }
      const write = (dir: string, page: string) => {
        mkdirSync(path.join(outDir, dir), { recursive: true })
        writeFileSync(path.join(outDir, dir, 'index.html'), page)
      }
      if (!italian) {
        write(other, withGameHead(index, head))
        return
      }
      const italianHead = { ...head, title: env.VITE_PAGE_TITLE_IT, description: env.VITE_APP_DESCRIPTION_IT, url: translations.it, lang: 'it' }
      write(other, withLanguageAlternates(withGameHead(index, head), translations))
      write(ITALIAN_BRISCOLA, withLanguageAlternates(withGameHead(index, italianHead), translations))
    },
  }
}

/**
 * Vite plugin: the Italian home page of the main site, <outDir>/it/index.html
 * (https://playscopa.net/it/), and the hreflang links by which it and the
 * home page name each other. Only the Scopa web build at the site's root
 * has it: not the Briscola site, the app, itch.io or a test version in a
 * folder. The Italian Briscola page is otherGamePage's. See
 * scripts/build/gamePageHead.ts.
 */
function italianHomePage(game: string | undefined, siteUrl: string | undefined, skip: boolean) {
  const active = !skip && game === 'scopa'
  let outDir = 'dist'
  return {
    name: 'briscola-scopa:italian-home-page',
    configResolved(config: { build: { outDir: string } }) {
      outDir = config.build.outDir
    },
    // Before index.html is written, so the service worker's build id (injectSwPrecache) covers them.
    transformIndexHtml: {
      order: 'post' as const,
      handler(html: string, ctx: IndexHtmlTransformContext) {
        // Only the app page: the dev server runs this for every page, lab3d.html too.
        if (!active || path.relative(process.cwd(), ctx.filename) !== 'index.html') return html
        if (!siteUrl) throw new Error('italianHomePage: VITE_SITE_URL is not set')
        return withLanguageAlternates(html, { en: `${siteUrl}/`, it: `${siteUrl}${ITALIAN_HOME}` })
      },
    },
    closeBundle() {
      if (!active) return
      const env = loadEnv('scopa', process.cwd(), 'VITE_')
      const { VITE_APP_NAME: name, VITE_PAGE_TITLE_IT: title, VITE_APP_DESCRIPTION_IT: description, VITE_THEME_COLOR: themeColor, VITE_ICON_PATH: iconPath } = env
      if (!name || !title || !description || !themeColor || !iconPath) {
        throw new Error('italianHomePage: .env.scopa must set VITE_APP_NAME, VITE_PAGE_TITLE_IT, VITE_APP_DESCRIPTION_IT, VITE_THEME_COLOR and VITE_ICON_PATH')
      }
      const page = withGameHead(readFileSync(path.join(outDir, 'index.html'), 'utf8'), {
        name,
        title,
        description,
        themeColor,
        url: `${siteUrl}${ITALIAN_HOME}`,
        icons: '',
        svgIcon: iconPath,
        lang: 'it',
      })
      mkdirSync(path.join(outDir, ITALIAN_HOME), { recursive: true })
      writeFileSync(path.join(outDir, ITALIAN_HOME, 'index.html'), page)
    },
  }
}

/**
 * Vite plugin: write into the page which files each part of the 3D table
 * consists of (scripts/build/table3dFiles.ts), for src/table3d/ui/load.ts.
 * The packaged app has its files at hand and needs no list, a build without the
 * 3D table has none.
 */
function listTable3dFiles(wanted: boolean) {
  return {
    name: 'briscola-scopa:list-table3d-files',
    transformIndexHtml: {
      order: 'post' as const,
      handler(_html: string, { bundle }: IndexHtmlTransformContext): HtmlTagDescriptor[] {
        if (!wanted || !bundle) return []
        const children = JSON.stringify(table3dFiles(bundle))
        return [{ tag: 'script', attrs: { type: 'application/json', id: 'table3d-files' }, children, injectTo: 'body' }]
      },
    },
  }
}

/**
 * Vite plugin: a page that is going to open with the 3D table asks for the CPU
 * opponents' portraits itself, before the app is there
 * (scripts/build/portraitsAhead.ts). The packaged app has them at hand.
 */
function askForPortraits(native: boolean, opensWith: string | undefined) {
  let base = '/'
  return {
    name: 'briscola-scopa:ask-for-portraits',
    configResolved(config: { base: string }) {
      base = config.base
    },
    transformIndexHtml: {
      order: 'post' as const,
      handler(html: string, { bundle }: IndexHtmlTransformContext) {
        return native || !bundle ? html : withPortraitsAhead(html, Object.keys(bundle), base, opensWith)
      },
    },
  }
}

/** A build without the 3D table (VITE_TABLE_3D=false): what load.ts would load never enters the module graph, nor do the voices and the music, nor the picture of the notice about it (Table3DAnnouncement.tsx). */
function withoutTable3d(off: boolean) {
  const stub = '\0no-table3d'
  const noPicture = '\0no-table3d-picture'
  let left = false
  return {
    name: 'briscola-scopa:without-table3d',
    enforce: 'pre' as const,
    resolveId(id: string, importer?: string) {
      if (off && id === './TableView' && importer?.endsWith('/src/table3d/ui/load.ts')) return stub
      return off && id.endsWith('/table3d-announcement.webp') ? noPicture : null
    },
    load(id: string) {
      if (id === noPicture) return "export default ''"
      if (id !== stub) return null
      left = true
      return 'export const TableView = null, prepareTable = async () => {}, dismissTable = () => {}'
    },
    generateBundle() {
      if (off && !left) throw new Error('withoutTable3d: load.ts no longer imports ./TableView, so the 3D table would be in this build')
    },
  }
}

/**
 * Names of the lazy chunks and workers. Those only the 3D table needs get a
 * prefix, by which injectSwPrecache knows them. The hash is also what tells
 * whether a stored sculpture is still good (src/table3d/characters/sculpt/keep.ts).
 */
function scriptName({ moduleIds }: { moduleIds: string[] }) {
  const only3d = moduleIds.every((id) => /\/src\/table3d\/|\/src\/platform\/computedCache|\/node_modules\/three\//.test(id))
  return `assets/${only3d ? 'table3d-' : ''}[name]-[hash].js`
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // `vite build --mode ios` → the Capacitor-packaged app (see .env.ios).
  const native = env.VITE_NATIVE === 'true'
  // `vite build --mode 3d` → the 3D test version in a folder of the live site (see .env.3d).
  const folder = env.VITE_SITE_FOLDER
  // The Italian pages (/it/, /it/briscola) belong to the website at the site's root only.
  const italianPages = !native && env.VITE_ITCH_MODE !== 'true' && !folder
  // Version shown in the start-screen footer so a device's running build
  // is verifiable at a glance: v1.<commit count> (date) — monotonic and
  // maintenance-free. The tooltip carries build time UTC + git commit.
  let gitVersion = 'dev'
  let commitCount = '0'
  try {
    gitVersion = execSync('git rev-parse --short HEAD').toString().trim()
    commitCount = execSync('git rev-list --count HEAD').toString().trim()
  } catch { /* not a git checkout */ }
  const buildDate = new Date().toISOString().slice(0, 10)
  const buildTime = new Date().toISOString().slice(11, 16)
  return {
  define: {
    __APP_VERSION__: JSON.stringify(`1.${commitCount} (${buildDate})`),
    __APP_BUILD_INFO__: JSON.stringify(`built ${buildDate} ${buildTime} UTC · ${gitVersion}`),
  },
  plugins: [react(), withoutTable3d(env.VITE_TABLE_3D === 'false'), stripWebOnlyHtml(native), listTable3dFiles(!native && env.VITE_TABLE_3D !== 'false'), askForPortraits(native, env.VITE_TABLE_VIEW), copyVariantAssets(env.VITE_GAME), nativeSounds(native, env.VITE_NATIVE_SOUND_FORMAT), nativeVoices(native && env.VITE_TABLE_3D !== 'false', env.VITE_NATIVE_VOICE_FORMAT), injectSwPrecache(env.VITE_GAME, env.VITE_ICON_PATH, env.VITE_STATIC_CACHE_VER, native || !!folder), otherGamePage(env.VITE_GAME, env.VITE_SITE_URL, native || env.VITE_ITCH_MODE === 'true', italianPages, folder), italianHomePage(env.VITE_GAME, env.VITE_SITE_URL, !italianPages), testVersion(folder)],
  base: folder ? `${folder}/` : '/',  // Use absolute paths for SPA routing with /join/CODE paths
  resolve: {
    alias: {
      // Runtime game switch code-splitting seam (see src/App.tsx): the game
      // this build is for is imported STATICALLY through this alias, so it
      // stays in the main chunk exactly as before; the other game is only
      // ever imported dynamically (src/games/gameLoaders.ts) and becomes
      // its own lazily fetched chunk. A plain static import of both apps
      // would keep a module-graph edge to the unused one and Rollup would
      // then hoist that game's dependencies into the main chunk.
      '@default-game': path.resolve(
        env.VITE_GAME === 'briscola'
          ? 'src/games/briscola/BriscolaApp.tsx'
          : 'src/games/scopa/ScopaApp.tsx'
      ),
    },
  },
  server: {
    hmr: {
      // Use default WebSocket connection settings
      protocol: 'ws',
      host: 'localhost',
    },
  },
  worker: {
    rollupOptions: {
      output: { entryFileNames: scriptName },
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'terser',
    chunkSizeWarningLimit: 1000, // LLM SDKs make main chunk ~765KB (188KB gzipped)
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('framer-motion')) return 'framer-motion';
            if (id.includes('@google/genai')) return 'ai-google';
            if (id.includes('openai')) return 'ai-openai';
            if (id.includes('@anthropic-ai')) return 'ai-anthropic';
            if (id.includes('/three/')) return 'three';
          }
        },
        chunkFileNames: scriptName,
      }
    }
  },
  test: {
    // Keep Vitest's default excludes and add .claude/** so test runs
    // don't double-discover specs inside .claude/worktrees/... .
    exclude: [...configDefaults.exclude, '**/.claude/**'],
  },
  }
})
