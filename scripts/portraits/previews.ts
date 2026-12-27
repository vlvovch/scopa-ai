import { createHash } from 'node:crypto';

/** Beside the portraits: the tiny soft ones that stand in until those have come. */
export const PREVIEWS_FILE = 'previews.ts';

export interface Preview {
  id: string;
  /** As the page shows it. */
  url: string;
  /** Names the portrait it was made from. */
  madeFrom: string;
}

/** By its content: a preview must not outlive its portrait. */
export const nameOf = (portrait: Buffer) => createHash('sha256').update(portrait).digest('hex').slice(0, 12);

export const previewOf = (id: string, soft: Buffer, portrait: Buffer): Preview =>
  ({ id, url: `data:image/webp;base64,${withoutProfile(soft).toString('base64')}`, madeFrom: nameOf(portrait) });

/** Chrome puts a colour profile into every WebP, larger than such a small picture and saying only that it is sRGB, as without one. */
function withoutProfile(webp: Buffer): Buffer {
  const kept = [Buffer.from('WEBP')];
  for (let at = 12; at < webp.length;) {
    // Four letters, a length, and as many bytes, made even
    const next = at + 8 + Math.ceil(webp.readUInt32LE(at + 4) / 2) * 2;
    const chunk = Buffer.from(webp.subarray(at, next));
    const name = chunk.toString('latin1', 0, 4);
    if (name === 'VP8X') chunk[8] &= ~0x20;
    if (name !== 'ICCP') kept.push(chunk);
    at = next;
  }
  const body = Buffer.concat(kept);
  const head = Buffer.from('RIFF....');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

/** What the portrait was is a comment: the games' scripts need not carry it. */
export const writePreviews = (previews: readonly Preview[]) => `\
// Written by scripts/portraits/make.ts together with the portraits, not by hand:
// what the start screens show of each until it has come (ui/OpponentSeat.tsx).
// After each of them, the portrait it was made from (sha256, shortened).
import type { SitterId } from '../portraits';

export const PREVIEWS: Record<SitterId, string> = {
${previews.map(({ id, url, madeFrom }) => `  ${id}: '${url}', // ${madeFrom}\n`).join('')}};
`;

export const readPreviews = (source: string): Preview[] =>
  [...source.matchAll(/^ {2}(\w+): '([^']+)', \/\/ (\w+)$/gm)].map(([, id, url, madeFrom]) => ({ id, url, madeFrom }));
