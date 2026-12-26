// The thread on the felt: a running vine along the border and the four suits
// in the corners, drawn stitch by stitch on a canvas, then turned into a map
// of light and shade and a normal map by the GPU.

import { CanvasTexture, LinearFilter, type Texture, type WebGLRenderer } from 'three';
import { shaderTexture, texturesDrawn } from './kit/shaderTexture';
import { between, seeded, type Random } from './kit/random';
import type { Pace } from './kit/pace';

const SIZE = 1024;

/** Where things are in the texture, in uv (v up). */
export interface AtlasRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const rect = (x: number, y: number, w: number, h: number): AtlasRect => ({
  u0: x / SIZE,
  v0: 1 - (y + h) / SIZE,
  u1: (x + w) / SIZE,
  v1: 1 - y / SIZE,
});

const VINE = { w: 1024, h: 224 };
const MOTIF = 400;
const motifAt = [
  [0, 224],
  [512, 224],
  [0, 624],
  [512, 624],
] as const;

export const EMBROIDERY = {
  /** One repeat of the border: `aspect` times as long as it is wide. */
  vine: { rect: rect(0, 0, VINE.w, VINE.h), aspect: VINE.w / VINE.h },
  coins: rect(motifAt[0][0], motifAt[0][1], MOTIF, MOTIF),
  cups: rect(motifAt[1][0], motifAt[1][1], MOTIF, MOTIF),
  swords: rect(motifAt[2][0], motifAt[2][1], MOTIF, MOTIF),
  clubs: rect(motifAt[3][0], motifAt[3][1], MOTIF, MOTIF),
} as const;

type Point = readonly [number, number];

/** Draws satin stitch: threads laid side by side across a path. */
class Needle {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly random: Random,
  ) {}

  /** `width` in pixels at t = 0..1 along the path; `lean` tilts the threads. */
  satin(path: Point[], width: (t: number) => number, lean = 0.45): void {
    const { ctx, random } = this;
    const lengths = [0];
    for (let i = 1; i < path.length; i++) {
      lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    }
    const total = lengths[lengths.length - 1];
    if (total === 0) return;
    const step = 2.6;
    let segment = 1;
    ctx.lineCap = 'round';
    for (let d = 0; d <= total; d += step) {
      while (segment < path.length - 1 && lengths[segment] < d) segment++;
      const [ax, ay] = path[segment - 1];
      const [bx, by] = path[segment];
      const t = (d - lengths[segment - 1]) / (lengths[segment] - lengths[segment - 1] || 1);
      const angle = Math.atan2(by - ay, bx - ax) + Math.PI / 2 + lean;
      const half = (width(d / total) / 2) * between(random, 0.94, 1.06);
      if (half < 0.7) continue;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      const dx = Math.cos(angle) * half;
      const dy = Math.sin(angle) * half;
      const shade = between(random, 0.72, 1);
      // Threads are high in the middle and dive into the cloth at both ends.
      for (const [reach, light, thick] of [[1, 0.42, 3.4], [0.8, 0.72, 2.7], [0.45, 1, 1.9]] as const) {
        const g = Math.round(255 * light * shade);
        ctx.strokeStyle = `rgb(${g},${g},${g})`;
        ctx.lineWidth = thick;
        ctx.beginPath();
        ctx.moveTo(x - dx * reach, y - dy * reach);
        ctx.lineTo(x + dx * reach, y + dy * reach);
        ctx.stroke();
      }
    }
  }

  /** Stem stitch: a line of short, overlapping stitches. */
  line(path: Point[], width = 6): void {
    this.satin(path, () => width, 1.05);
  }

  leaf(x: number, y: number, angle: number, length: number, width: number): void {
    const bend = 0.35;
    const path = curve(0, 1, 14, (t) => {
      const a = angle + bend * (t - 0.5);
      return [x + Math.cos(a) * length * t, y + Math.sin(a) * length * t];
    });
    this.satin(path, (t) => width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.8), 0.75);
  }

  disc(x: number, y: number, radius: number): void {
    this.satin([[x - radius, y], [x + radius, y]], (t) => 2 * radius * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), 0);
  }

  ring(x: number, y: number, radius: number, width: number): void {
    this.satin(curve(0, Math.PI * 2, 60, (a) => [x + Math.cos(a) * radius, y + Math.sin(a) * radius]), () => width, 0.5);
  }
}

function curve(from: number, to: number, steps: number, at: (t: number) => Point): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => at(from + ((to - from) * i) / steps));
}

function drawVine(needle: Needle): void {
  const { w, h } = VINE;
  const mid = h / 2;
  const waves = 2;
  const vineY = (x: number) => mid + Math.sin((x / w) * Math.PI * 2 * waves) * 34;
  for (const y of [12, h - 12]) needle.line([[-10, y], [w + 10, y]], 12);
  needle.satin(curve(-20, w + 20, 160, (x) => [x, vineY(x)]), () => 13, 0.7);
  const half = w / (waves * 2);
  for (let i = -1; i <= waves * 2; i++) {
    // every hollow of the vine holds a tendril, two leaves and a berry
    const x = half * (i + 0.5);
    const up = i % 2 === 0 ? 1 : -1;
    const y = vineY(x);
    needle.satin(
      curve(0, 1, 40, (t) => {
        const a = up * (-0.3 - t * 4.4);
        const r = 46 * (1 - t * 0.72);
        return [x + 6 + Math.cos(a) * r, y - up * 58 + Math.sin(a) * r];
      }),
      (t) => 12 - t * 3,
    );
    needle.disc(x + 6, y - up * 58, 11);
    needle.leaf(x - half * 0.36, vineY(x - half * 0.36), up > 0 ? -1.15 : 1.15, 70, 38);
    needle.leaf(x + half * 0.42, vineY(x + half * 0.42), up > 0 ? -2.1 : 2.1, 60, 34);
  }
}

function drawCoin(needle: Needle): void {
  const c = MOTIF / 2;
  needle.ring(c, c, 158, 26);
  needle.ring(c, c, 122, 9);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    needle.leaf(c + Math.cos(a) * 34, c + Math.sin(a) * 34, a, 76, 38);
    needle.disc(c + Math.cos(a + Math.PI / 8) * 96, c + Math.sin(a + Math.PI / 8) * 96, 7);
  }
  needle.disc(c, c, 24);
}

function drawCup(needle: Needle): void {
  const c = MOTIF / 2;
  // bowl, filled from rim to stem
  needle.satin([[c, 78], [c, 226]], (t) => 236 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.6))), 0);
  needle.satin([[c - 128, 70], [c + 128, 70]], () => 20, 0.4);
  needle.satin([[c, 226], [c, 318]], (t) => 26 + 30 * Math.exp(-(((t - 0.42) / 0.16) ** 2)) + 26 * t ** 4, 0);
  needle.satin([[c - 78, 334], [c + 78, 334]], (t) => 14 + 24 * Math.sin(Math.PI * t), 0.3);
  for (const side of [-1, 1]) {
    needle.satin(
      curve(0, 1, 30, (t) => {
        const a = -1.35 + t * 2.7;
        return [c + side * (108 + Math.cos(a) * 46), 132 + Math.sin(a) * 50];
      }),
      () => 13,
    );
  }
}

function drawSword(needle: Needle): void {
  // point at the upper right, hilt at the lower left
  const at = (d: number, off = 0): Point => [96 + d * 0.707 + off * 0.707, 304 - d * 0.707 + off * 0.707];
  needle.satin([at(40), at(318)], (t) => 34 * Math.min(1, (1 - t) * 5.5), 0);
  needle.satin(curve(-1, 1, 30, (t) => at(36 - 20 * t * t, t * 82)), (t) => 13 + 13 * Math.abs(2 * t - 1), 0.4);
  needle.satin([at(28), at(-52)], () => 20, 0.5);
  const pommel = at(-62);
  needle.disc(pommel[0], pommel[1], 22);
}

function drawClub(needle: Needle): void {
  const at = (d: number, off = 0): Point => [84 + d * 0.707 + off * 0.707, 316 - d * 0.707 + off * 0.707];
  const thick = (d: number) => 20 + d * 0.17;
  // stubs of cut branches first, so that the trunk covers their roots
  for (const [d, side] of [[66, 1], [138, -1], [210, 1]] as const) {
    const root = thick(d) * 0.3;
    needle.satin([at(d, side * root), at(d + 20, side * (thick(d) * 0.5 + 17))], (t) => 24 - t * 5, 0);
  }
  // a knotted cudgel: lengths of wood that swell towards the head, a dark gap at every knot
  const knots = [0, 74, 146, 218, 318];
  for (let i = 1; i < knots.length; i++) {
    const from = knots[i - 1] + 3;
    const to = knots[i] - 3;
    const head = i === knots.length - 1;
    needle.satin(
      [at(from), at(to)],
      (t) => {
        const swell = 1 + 0.16 * Math.abs(2 * t - 1) ** 3;
        return thick(from + (to - from) * t) * (head ? Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2)) * 1.08 : swell);
      },
      0.12,
    );
  }
}

export interface EmbroideryTextures {
  /** r = how brightly the thread shines, alpha = where there is any; its colour is the dye. */
  shade: Texture;
  normal: Texture;
}

export async function createEmbroidery(renderer: WebGLRenderer, pace: Pace): Promise<EmbroideryTextures> {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const needle = new Needle(ctx, seeded(7));
  const place = (x: number, y: number, w: number, h: number, draw: (n: Needle) => void) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x, y);
    draw(needle);
    ctx.restore();
  };
  place(0, 0, VINE.w, VINE.h, drawVine);
  await pace.turn();
  for (const [i, draw] of [drawCoin, drawCup, drawSword, drawClub].entries()) {
    place(motifAt[i][0], motifAt[i][1], MOTIF, MOTIF, draw);
    await pace.turn();
  }
  const drawing = new CanvasTexture(canvas);
  drawing.premultiplyAlpha = true;
  drawing.minFilter = LinearFilter;
  drawing.generateMipmaps = false;
  const uniforms = { drawing: { value: drawing } };
  const shade = shaderTexture(renderer, {
    width: SIZE,
    height: SIZE,
    kind: 'data',
    repeat: false,
    uniforms,
    glsl: /* glsl */ `
      uniform sampler2D drawing;
      vec4 texel(vec2 uv) {
        vec4 d = texture(drawing, uv);
        float shade = d.a > 0.01 ? d.r / d.a : 0.6;
        return vec4(vec3(smoothstep(0.25, 1.0, shade)), d.a);
      }`,
  });
  const normal = shaderTexture(renderer, {
    width: SIZE,
    height: SIZE,
    repeat: false,
    kind: 'normal',
    strength: 1.6,
    uniforms,
    glsl: 'uniform sampler2D drawing; float height(vec2 uv) { return texture(drawing, uv).r; }',
  });
  void texturesDrawn(renderer).then(() => drawing.dispose());
  return { shade, normal };
}
