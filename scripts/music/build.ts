/**
 * Makes the music of the 3D table from the scores and packs it: one command.
 *
 *   npx tsx scripts/music/build.ts [furbo esperto ...] [--scores=scripts/music/scores] [--out=src/table3d/music/packs] [--listen=<folder>]
 *
 * Needs python3 with numpy and scipy (requirements.txt). Without names it makes
 * the music of everybody who has a score. `--listen` keeps every page as a WAV
 * file, as render.py plays it.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { HOME_VENUE, type PersonaId } from '../../src/table3d/contract';
import { decodeClip } from '../../src/table3d/sound/adpcm';
import { MOST_BYTES, MOST_TONES, type MusicPack, type Tone, writeMusic } from '../../src/table3d/music/pack';
import { encodeTone } from './coder';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    scores: { type: 'string', default: path.join(HERE, 'scores') },
    out: { type: 'string', default: path.join(HERE, '../../src/table3d/music/packs') },
    listen: { type: 'string' },
    // 'placeholder': only to try things out, the test of the packs refuses it
    made: { type: 'string', default: 'composed and computed: scripts/music' },
  },
});

/** What make.py writes. */
type Worked = Pick<MusicPack, 'echo' | 'parts' | 'pages'> & { venue: string; tones: Tone[]; manners: Array<[part: number, pan: number, attack: number, release: number]> };

/** How far below a tone the noise of its coding is, dB. */
function noise(samples: Float32Array, code: Uint8Array): number {
  const out = new Float32Array(samples.length);
  decodeClip(code, out);
  let tone = 0, off = 0;
  samples.forEach((x, i) => {
    tone += x * x;
    off += (x - out[i]) ** 2;
  });
  return 10 * Math.log10(tone / off);
}

function make(persona: PersonaId): void {
  const work = mkdtempSync(path.join(tmpdir(), 'table-music-'));
  try {
    const folder = values.listen ? path.join(values.listen, persona) : work;
    console.log(`${persona}:`);
    execFileSync('python3', [path.join(HERE, 'make.py'), path.join(values.scores, `${persona}.py`), folder, ...(values.listen ? ['listen'] : [])], { stdio: 'inherit' });
    const { venue, manners, tones, ...worked } = JSON.parse(readFileSync(path.join(folder, 'index.json'), 'utf8')) as Worked;
    if (venue !== HOME_VENUE[persona]) throw new Error(`${persona} plays in the ${HOME_VENUE[persona]}, not in the ${venue}`);

    const raw = new Float32Array(new Uint8Array(readFileSync(path.join(folder, 'tones.f32'))).buffer);
    let offset = 0;
    const cleanest: number[] = [];
    const coded = tones.map((tone) => {
      const samples = raw.subarray(offset, (offset += tone.length));
      const code = encodeTone(samples);
      cleanest.push(noise(samples, code));
      return { ...tone, code };
    });
    const bytes = coded.reduce((sum, { code }) => sum + code.length, 0);
    const pack = writeMusic({
      persona, made: values.made, ...worked, tones: coded,
      manners: manners.map(([part, pan, attack, release]) => ({ part, pan, attack, release: release < 0 ? null : release })),
    });
    console.log(`  the noise of the coding is ${Math.min(...cleanest).toFixed(0)} dB or more below each tone`);
    if (bytes > MOST_TONES) throw new Error(`${bytes} bytes of tones, more than ${MOST_TONES}: not written`);
    if (pack.length > MOST_BYTES) throw new Error(`${pack.length} bytes, more than ${MOST_BYTES}: not written`);
    mkdirSync(values.out, { recursive: true });
    writeFileSync(path.join(values.out, `${persona}.music`), pack);
    console.log(`  ${persona}.music: ${pack.length} bytes, ${bytes} of them tones`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const everybody = readdirSync(values.scores).filter((file) => file.endsWith('.py') && path.basename(file, '.py') in HOME_VENUE).map((file) => path.basename(file, '.py'));
for (const persona of positionals.length ? positionals : everybody) make(persona as PersonaId);
