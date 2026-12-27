/**
 * Makes the sounds of the cards at the 3D table and packs them: one command.
 *
 *   npx tsx scripts/sounds/build.ts [--kit=a|b] [--surfaces=cloth] [--out=src/table3d/sound/cards.pack] [--listen=<folder>]
 *
 * Needs python3 with numpy and scipy (requirements.txt), and ffmpeg for kit a.
 * `--listen` keeps the sounds as WAV files, as they come out of the pack.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { type Clip, MOST_BYTES, RATE, readKit, writeKit } from '../../src/table3d/sound/kit';

/** The kit that ships. The other one can be built any time: README.md. */
const SHIPS = 'a';

interface Index {
  made: string;
  sounds: Record<string, Array<{ file: string; at: number }>>;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  options: {
    kit: { type: 'string', default: SHIPS },
    // Every table has a cloth: nobody should load sounds that are never heard
    surfaces: { type: 'string', default: 'cloth' },
    out: { type: 'string', default: path.join(HERE, '../../src/table3d/sound/cards.pack') },
    listen: { type: 'string' },
  },
});

const python = (script: string, ...args: string[]) => execFileSync('python3', [path.join(HERE, script), ...args], { stdio: 'inherit' });

const HEAD = 44;

function readWav(file: string): Float32Array {
  const bytes = readFileSync(file);
  return Float32Array.from({ length: (bytes.length - HEAD) / 2 }, (_, i) => bytes.readInt16LE(HEAD + 2 * i) / 32768);
}

function writeWav(file: string, samples: Float32Array): void {
  const bytes = Buffer.alloc(HEAD + samples.length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((x, i) => bytes.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x * 32768))), HEAD + 2 * i));
  writeFileSync(file, bytes);
}

const work = mkdtempSync(path.join(tmpdir(), 'card-sounds-'));
try {
  python('make.py', values.kit, work, values.surfaces);
  const index = JSON.parse(readFileSync(path.join(work, 'index.json'), 'utf8')) as Index;
  const sounds: Record<string, Clip[]> = {};
  for (const [key, clips] of Object.entries(index.sounds)) sounds[key] = clips.map(({ file, at }) => ({ samples: readWav(path.join(work, file)), at }));
  const pack = writeKit(index.made, sounds);

  // What is measured, and listened to, is what comes out of the pack again
  const kit = readKit(pack.slice().buffer);
  const listen = values.listen ?? path.join(work, 'packed');
  mkdirSync(listen, { recursive: true });
  for (const [key, clips] of Object.entries(index.sounds)) clips.forEach(({ file }, i) => writeWav(path.join(listen, file), kit.clip(key, i).samples));
  writeFileSync(path.join(listen, 'index.json'), JSON.stringify(index, null, 1));
  python('measure.py', listen);
  if (pack.length > MOST_BYTES) throw new Error(`${pack.length} bytes, more than ${MOST_BYTES}: not written`);

  writeFileSync(values.out, pack);
  console.log(`${path.relative(process.cwd(), values.out)}: ${index.made}, ${pack.length} bytes`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
