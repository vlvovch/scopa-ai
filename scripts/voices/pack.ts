/**
 * Turns rendered WAV files into the voice packs the 3D table loads.
 *
 *   npx tsx scripts/voices/pack.ts <folder> [--bitrate=48k] [--out=src/table3d/speech/packs]
 *
 * <folder> has one folder for each voice, <persona>.<en|it>, with the clips and
 * an index.json: { "made": "what made them", "clips": [{ "file": "0.wav", "text": "Mia!" }] }.
 * The texts are those of src/table3d/director/lines.ts (scripts/voices/lines.ts
 * prints them) and noises.ts. What the folder does not have is taken from the
 * pack that is there, byte for byte: so the sounds can be made again without the
 * lines, and the other way round. Needs ffmpeg with libmp3lame.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import type { PersonaId } from '../../src/table3d/contract';
import { LINES, type Language } from '../../src/table3d/director/lines';
import { spellings } from '../../src/table3d/director/noises';
import { readPack, writePack } from '../../src/table3d/speech/pack';

const run = promisify(execFile);
const PACKS = fileURLToPath(new URL('../../src/table3d/speech/packs', import.meta.url));

interface Index {
  made: string;
  clips: Array<{ file: string; text: string }>;
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { bitrate: { type: 'string', default: '48k' }, out: { type: 'string', default: PACKS } },
});
if (positionals.length !== 1) {
  console.error('usage: npx tsx scripts/voices/pack.ts <folder> [--bitrate=48k] [--out=<folder>]');
  process.exit(1);
}
const [folder] = positionals;

/** The texts of a voice as lines.ts and noises.ts have them now. */
function textsOf(persona: string, language: string): Set<string> {
  const books = Object.entries(LINES).find(([id]) => id === persona)?.[1];
  if (!books || !(language in books)) throw new Error(`${persona}.${language}: nobody in lines.ts has that voice`);
  return new Set([...Object.values(books[language as Language]).flat(), ...spellings(persona as PersonaId, language as Language)]);
}

type Packed = Array<{ text: string; mp3: Uint8Array; seconds: number }>;

/** What the pack that is there has of these texts. */
function clipsAtHand(voice: string, texts: ReadonlySet<string>): Packed {
  const file = path.join(PACKS, `${voice}.voice`);
  if (!existsSync(file)) return [];
  const pack = readPack(new Uint8Array(readFileSync(file)).buffer);
  return pack.texts.filter((text) => texts.has(text)).map((text) => {
    const { bytes, seconds } = pack.clip(text)!;
    return { text, mp3: bytes, seconds };
  });
}

function readIndex(voice: string): Index {
  const index = JSON.parse(readFileSync(path.join(folder, voice, 'index.json'), 'utf8')) as Partial<Index>;
  if (typeof index.made !== 'string' || !index.made || !Array.isArray(index.clips)) {
    throw new Error(`${voice}/index.json must have "made" and "clips"`);
  }
  return { made: index.made, clips: index.clips };
}

/** Length of a WAV from its header: the MP3's would include the padding of its frames. */
function wavSeconds(file: string): number {
  const wav = readFileSync(file);
  if (wav.toString('latin1', 0, 4) !== 'RIFF' || wav.toString('latin1', 8, 12) !== 'WAVE') throw new Error(`${file} is not a WAV file`);
  let bytesPerSecond = 0;
  for (let at = 12; at + 8 <= wav.length; ) {
    const chunk = wav.toString('latin1', at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    if (chunk === 'fmt ') bytesPerSecond = wav.readUInt32LE(at + 16);
    // A program that wrote into a pipe did not know the size and left it at the maximum
    if (chunk === 'data' && bytesPerSecond) return Math.min(size, wav.length - at - 8) / bytesPerSecond;
    at += 8 + size + (size % 2);
  }
  throw new Error(`${file} has no sound in it`);
}

/** Written to a file, not a pipe: only then ffmpeg can add the frame that tells a decoder which padding to cut off. */
async function encode(wav: string, mp3: string): Promise<Uint8Array> {
  await run('ffmpeg', [
    '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-ac', '1', '-ar', '24000',
    '-c:a', 'libmp3lame', '-b:a', values.bitrate, '-id3v2_version', '0', mp3,
  ]);
  return new Uint8Array(readFileSync(mp3));
}

const voices = readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name).sort();
if (!voices.length) throw new Error(`${folder} has no folders <persona>.<en|it>`);
mkdirSync(values.out, { recursive: true });
const temp = mkdtempSync(path.join(tmpdir(), 'voices-'));
const table: Record<string, { clips: number; kept: number; seconds: number; kB: number; made: string }> = {};
try {
  for (const voice of voices) {
    const [persona, language] = voice.split('.');
    const texts = textsOf(persona, language);
    const { made, clips } = readIndex(voice);
    const waiting = [...clips.entries()];
    const packed: Packed = [];
    await Promise.all(Array.from({ length: availableParallelism() }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const [n, { file, text }] = next;
        if (!texts.has(text)) throw new Error(`${voice}: neither lines.ts nor noises.ts has "${text}"`);
        const wav = path.join(folder, voice, file);
        packed[n] = { text, mp3: await encode(wav, path.join(temp, `${n}.mp3`)), seconds: Math.round(wavSeconds(wav) * 1000) / 1000 };
      }
    }));
    const kept = clipsAtHand(voice, new Set([...texts].filter((text) => !clips.some((clip) => clip.text === text))));
    const all = [...kept, ...packed];
    const missing = [...texts].filter((text) => !all.some((clip) => clip.text === text));
    if (missing.length) console.warn(`${voice}: no clip for ${missing.map((text) => `"${text}"`).join(', ')}`);
    const pack = writePack({ persona, language: language as Language, made }, all);
    writeFileSync(path.join(values.out, `${voice}.voice`), pack);
    table[voice] = { clips: all.length, kept: kept.length, seconds: Math.round(all.reduce((sum, { seconds }) => sum + seconds, 0)), kB: Math.round(pack.length / 1000), made };
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.table(table);
console.log(`${voices.length} packs, ${Object.values(table).reduce((sum, { kB }) => sum + kB, 0)} kB, in ${values.out}`);
