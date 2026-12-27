/**
 * Takes the opponents' portraits for the start screen: one command, less than half a minute.
 *
 *   npx tsx scripts/portraits/make.ts [who ...] [--out=src/table3d/ui/portraits] [--port=5199]
 *
 *   npx tsx scripts/portraits/make.ts                      all eight
 *   npx tsx scripts/portraits/make.ts scimmietta furbo     only these two
 *
 * Run it again when a figure has changed. It opens the workbench page
 * src/table3d/lab/portrait.lab.ts (light, pose and frame of every picture are
 * there) in a browser without a window and writes what the page sends: the
 * portraits, and in previews.ts the tiny soft ones that stand in until those
 * have come. A test sees to it that they belong together. Needs
 * Google Chrome or Chromium; CHROME=<path> names another one. The figures are
 * drawn by the graphics chip: nothing else that is being measured should run.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createServer, type Plugin } from 'vite';
import { ALL_TOGETHER, INLINED_BELOW } from './limits';
import { previewOf, PREVIEWS_FILE, readPreviews, writePreviews } from './previews';

const WHO = ['scimmietta', 'furbo', 'esperto', 'claude', 'gemini', 'gpt', 'openrouter', 'apple'];
/** Nobody waits longer for a browser that hangs. */
const PATIENCE_MS = 150_000;
const BROWSERS = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const home = path.join(root, 'src/table3d/ui/portraits');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: home },
    port: { type: 'string', default: '5199' },
  },
});

async function main() {
  const who = positionals.length > 0 ? positionals : WHO;
  const stranger = who.find((id) => !WHO.includes(id));
  if (stranger) throw new Error(`Nobody is called ${stranger}. There are: ${WHO.join(', ')}`);
  const browser = BROWSERS.find((file) => file && existsSync(file));
  if (!browser) throw new Error('No Google Chrome found: say where it is with CHROME=<path>');

  // The page cannot do without this file, which it is about to have written
  if (!existsSync(path.join(home, PREVIEWS_FILE))) writeFileSync(path.join(home, PREVIEWS_FILE), writePreviews([]));
  const work = mkdtempSync(path.join(tmpdir(), 'portraits-'));
  /** By name; the soft one of furbo is furbo.soft, and comes before him. */
  const pictures = new Map<string, Buffer>();
  const arrivedOf = () => who.filter((id) => pictures.has(id));
  const failures: string[] = [];
  let arrived = () => {};
  const receive: Plugin = {
    name: 'portraits',
    configureServer(server) {
      server.middlewares.use('/portrait/', (request, response) => {
        const parts: Buffer[] = [];
        request.on('data', (part: Buffer) => parts.push(part));
        request.on('end', () => {
          const id = request.url!.slice(1);
          if (id === 'failed') failures.push(Buffer.concat(parts).toString());
          else pictures.set(id, Buffer.concat(parts));
          if (id === 'failed') console.log(failures.at(-1));
          else if (who.includes(id)) console.log(`${id}: ${(pictures.get(id)!.length / 1000).toFixed(1)} kB`);
          response.end();
          arrived();
        });
      });
    },
  };
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    plugins: [receive],
    // Not in node_modules, where the other dev server keeps its own
    cacheDir: path.join(work, 'vite'),
    optimizeDeps: { entries: ['lab3d.html'] },
    server: {
      host: '127.0.0.1', port: Number(values.port), hmr: false, watch: null,
      fs: { allow: [root, work, realpathSync(path.join(root, 'node_modules'))] },
    },
  });
  let chrome: ReturnType<typeof spawn> | null = null;
  try {
    await server.listen();
    const { port } = server.httpServer!.address() as { port: number };
    const page = `http://127.0.0.1:${port}/lab3d.html?lab=portrait&t=0&nopanel&save&who=${who.join(',')}`;
    await new Promise<void>((resolve, reject) => {
      const late = setTimeout(() => reject(new Error(`Only ${arrivedOf().length} of ${who.length} portraits after ${PATIENCE_MS / 1000} s`)), PATIENCE_MS);
      const end = (error?: Error) => {
        clearTimeout(late);
        if (error) reject(error);
        else resolve();
      };
      arrived = () => {
        if (failures.length > 0) end(new Error('The page has failed (above)'));
        else if (arrivedOf().length === who.length) end();
      };
      chrome = spawn(browser, [
        '--headless=new', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--window-size=1200,900',
        ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), `--user-data-dir=${path.join(work, 'chrome')}`, page,
      ], { stdio: 'ignore' });
      chrome.on('error', end);
      chrome.on('exit', () => end(new Error('The browser has ended too early')));
    });
  } finally {
    // It need not close anything properly, and sometimes would hang if it did
    (chrome as ReturnType<typeof spawn> | null)?.kill('SIGKILL');
    await server.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }

  const portraits = who.map((id) => ({ id, picture: pictures.get(id)!, soft: pictures.get(`${id}.soft`)! }));
  const small = portraits.find(({ picture }) => picture.length <= INLINED_BELOW);
  if (small) throw new Error(`${small.id} is so small that the build would put it into the scripts: not written`);
  mkdirSync(values.out, { recursive: true });
  for (const { id, picture } of portraits) writeFileSync(path.join(values.out, `table3d-${id}.webp`), picture);
  // Whoever was not taken this time keeps the one before
  const file = path.join(values.out, PREVIEWS_FILE);
  const before = existsSync(file) ? readPreviews(readFileSync(file, 'utf8')) : [];
  const taken = portraits.map(({ id, picture, soft }) => previewOf(id, soft, picture));
  const previews = WHO.flatMap((id) => [...taken, ...before].find((preview) => preview.id === id) ?? []);
  writeFileSync(file, writePreviews(previews));
  const sum = portraits.reduce((bytes, { picture }) => bytes + picture.length, 0);
  console.log(`${portraits.length} portraits, ${(sum / 1000).toFixed(1)} kB${portraits.length === WHO.length && sum > ALL_TOGETHER ? `: more than ${ALL_TOGETHER / 1000} kB, the test will say so` : ''}; ${PREVIEWS_FILE}: ${previews.reduce((bytes, { url }) => bytes + url.length, 0)} bytes`);
}

main().then(() => process.exit(0), (error: unknown) => {
  console.error(error);
  process.exit(1);
});
