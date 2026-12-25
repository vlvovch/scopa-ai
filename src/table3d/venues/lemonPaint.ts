// The brush for the Amalfi cloth: lemons, leaves, blossoms and twigs,
// painted stroke by stroke like gouache on a canvas. Light falls from the
// upper left. Angles in radians, lengths in units of the canvas' own scale.

import { between, type Random } from './kit/random';

export type Point = readonly [number, number];
type Rgb = readonly [number, number, number];
/** Colours from the deepest shade (0) to the highest light (1). */
type Ramp = readonly (readonly [number, Rgb])[];

const LIGHT = { x: -0.5, y: -0.62, z: 0.6 };

const LEMON: Ramp = [
  [0, [112, 74, 16]],
  [0.22, [168, 112, 18]],
  [0.42, [216, 153, 22]],
  [0.62, [243, 190, 38]],
  [0.82, [253, 220, 84]],
  [1, [255, 243, 172]],
];
const LEAF: Ramp = [
  [0, [14, 38, 30]],
  [0.25, [28, 68, 40]],
  [0.5, [58, 106, 48]],
  [0.75, [112, 150, 62]],
  [1, [184, 202, 112]],
];
const PETAL: Ramp = [
  [0, [120, 134, 172]],
  [0.35, [176, 186, 212]],
  [0.65, [226, 228, 234]],
  [1, [255, 252, 242]],
];
const UNRIPE: Rgb = [128, 146, 40];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function tone(ramp: Ramp, at: number): Rgb {
  const t = clamp01(at);
  let i = 1;
  while (i < ramp.length - 1 && ramp[i][0] < t) i++;
  const [from, a] = ramp[i - 1];
  const [to, b] = ramp[i];
  return blend(a, b, clamp01((t - from) / (to - from)));
}

const css = ([r, g, b]: Rgb, alpha = 1) => `rgba(${r | 0},${g | 0},${b | 0},${alpha})`;

/** The function from a table: it is asked for thousands of times. */
function sampled(f: (t: number) => number): (t: number) => number {
  const table = range(0, 1, 96).map(f);
  return (t) => {
    const at = clamp01(t) * 96;
    const i = Math.min(95, Math.floor(at));
    return mix(table[i], table[i + 1], at - i);
  };
}

/** Half the width along a lemon: body, neck, and the nipple at the far end. */
const lemonWidth = sampled((t) => {
  const body = Math.pow(Math.max(0, 1 - ((t - 0.45) / 0.43) ** 2), 0.5);
  const nipple = 0.25 * Math.exp(-(((t - 0.905) / 0.06) ** 2)) * Math.sqrt(clamp01((1 - t) / 0.08));
  const neck = 0.2 * Math.exp(-(((t - 0.02) / 0.05) ** 2)) * Math.sqrt(clamp01(t / 0.02));
  return body + nipple + neck;
});
const leafWidth = sampled((t) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.74))), 0.85) * (1 - 0.3 * t * t));

export interface LemonLook {
  /** Width as a share of the length. */
  plump?: number;
  /** How much green is left at the ends, 0..1. */
  green?: number;
  bend?: number;
}

export interface LeafLook {
  width?: number;
  bend?: number;
  /** Lighter or darker than usual: leaves at the back are dark. */
  light?: number;
}

export class Painter {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly random: Random,
  ) {}

  /** One touch of the brush: swells from a point and runs out in a point. */
  stroke(path: readonly Point[], width: number, colour: string, swell = 0.5): void {
    const { ctx } = this;
    const last = path.length - 1;
    const early = Math.log(0.5) / Math.log(swell);
    const side: Point[] = [];
    ctx.beginPath();
    for (let i = 0; i <= last; i++) {
      const a = path[Math.max(0, i - 1)];
      const b = path[Math.min(last, i + 1)];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const half = (width / 2) * Math.pow(Math.sin(Math.PI * Math.pow(mix(0.03, 0.97, i / last), early)), 0.7);
      const nx = (-(b[1] - a[1]) / length) * half;
      const ny = ((b[0] - a[0]) / length) * half;
      const [x, y] = path[i];
      side.push([x - nx, y - ny]);
      this.rounded(x + nx, y + ny, i === 0);
    }
    for (let i = last; i >= 0; i--) this.rounded(side[i][0], side[i][1], false);
    ctx.lineTo(this.pen[0], this.pen[1]);
    ctx.fillStyle = colour;
    ctx.fill();
  }

  private pen: [number, number] = [0, 0];

  /** The next corner of an outline, cut off by a curve from middle to middle. */
  private rounded(x: number, y: number, first: boolean): void {
    if (first) this.ctx.moveTo(x, y);
    else this.ctx.quadraticCurveTo(this.pen[0], this.pen[1], (this.pen[0] + x) / 2, (this.pen[1] + y) / 2);
    this.pen = [x, y];
  }

  lemon(x: number, y: number, angle: number, length: number, { plump = 0.7, green = 0.35, bend = 0.04 }: LemonLook = {}): void {
    const { ctx, random } = this;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const half = (length * plump) / 2;
    /** From the fruit's own coordinates: t along it, v across (-1..1). */
    const at = (t: number, v: number): Point => {
      const along = (t - 0.5) * length;
      const across = v * half * lemonWidth(t) + bend * length * Math.sin(Math.PI * t);
      return [x + cos * along - sin * across, y + sin * along + cos * across];
    };
    const lit = (t: number, v: number) => {
      const slope = Math.max(-1.1, Math.min(1.1, ((lemonWidth(t - 0.02) - lemonWidth(t + 0.02)) / 0.04) * plump * 0.5));
      const up = Math.sqrt(Math.max(0, 1 - v * v));
      const size = Math.hypot(slope * up, 1);
      const nx = (cos * slope * up - sin * v) / size;
      const ny = (sin * slope * up + cos * v) / size;
      return nx * LIGHT.x + ny * LIGHT.y + (up / size) * LIGHT.z;
    };
    const colour = (t: number, v: number, alpha: number) => {
      const shade = 0.3 + 0.62 * lit(t, v) + between(random, -0.07, 0.07);
      const ends = Math.max(Math.exp(-((t / 0.13) ** 2)), 0.85 * Math.exp(-(((t - 1) / 0.1) ** 2)));
      const body = tone(LEMON, shade);
      return css(blend(body, blend(body, UNRIPE, 0.75), ends * green * 1.4 > 1 ? 1 : ends * green * 1.4), alpha);
    };
    const rim: Point[] = [];
    for (let i = 0; i <= 30; i++) rim.push(at(i / 30, 1));
    for (let i = 30; i >= 0; i--) rim.push(at(i / 30, -1));
    const outline = closed(rim);
    this.shadeUnder(outline, length * 0.06);

    ctx.save();
    ctx.clip(outline);
    ctx.fillStyle = css(tone(LEMON, 0.45));
    ctx.fill(outline);
    // The brush follows the fruit from end to end, broad touches first.
    for (const [count, broad, alpha] of [[46, 0.34, 0.8], [54, 0.17, 0.6]] as const) {
      for (let i = 0; i < count; i++) {
        const t = between(random, 0.02, 0.98);
        const v = Math.sin(between(random, -1.5, 1.5));
        const reach = between(random, 0.07, 0.17);
        const path = [-1, -0.33, 0.33, 1].map((d) => at(clamp01(t + d * reach), v));
        this.stroke(path, half * broad * (0.45 + 0.55 * Math.sqrt(1 - v * v)) * between(random, 0.7, 1.3), colour(t, v, alpha));
      }
    }
    // the pores of the peel
    for (let i = 0; i < 30; i++) {
      const t = between(random, 0.12, 0.86);
      const v = Math.sin(between(random, -1.3, 1.3));
      const [px, py] = at(t, v);
      const light = lit(t, v);
      ctx.fillStyle = css(tone(LEMON, 0.3 + 0.62 * light + (i % 3 === 0 ? 0.16 : -0.17)), 0.5);
      ctx.beginPath();
      ctx.arc(px, py, length * between(random, 0.006, 0.011), 0, 7);
      ctx.fill();
    }
    // Where the light strikes, and what the cloth throws back into the shade.
    const [sun, sunAt] = this.brightest(lit);
    if (sun > 0) {
      for (const [dv, reach, wide, alpha] of [[0, 0.13, 0.17, 0.75], [0.17, 0.07, 0.09, 0.6], [-0.05, 0.05, 0.13, 0.9]] as const) {
        const path = [-1, -0.3, 0.3, 1].map((d) => at(sunAt[0] + d * reach + 0.02, sunAt[1] + dv));
        this.stroke(path, half * wide, css([255, 250, 214], alpha));
      }
    }
    const dark = sunAt[1] < 0 ? 1 : -1;
    this.stroke(range(0.24, 0.76, 9).map((t) => at(t, dark * 0.9)), half * 0.09, css([206, 176, 84], 0.55));
    ctx.restore();
    this.stroke(range(0.06, 0.95, 16).map((t) => at(t, dark)), length * 0.022, css([84, 52, 14], 0.8), 0.6);
    this.stroke(range(0.5, 1, 9).map((t) => at(t, -dark)), length * 0.014, css([130, 86, 18], 0.75), 0.75);
    this.stroke(range(0.02, 0.3, 7).map((t) => at(t, -dark)), length * 0.012, css([130, 86, 18], 0.6), 0.3);
    // the green star that held the stalk
    const [sx, sy] = at(0.015, 0);
    for (const [wide, light] of [[0.06, 0.2], [0.035, 0.62]] as const) {
      for (let i = 0; i < 5; i++) {
        const a = angle + (i - 2) * 0.66;
        this.stroke([[sx, sy], [sx + Math.cos(a) * length * 0.045, sy + Math.sin(a) * length * 0.045], [sx + Math.cos(a) * length * 0.085, sy + Math.sin(a) * length * 0.085]], length * wide, css(tone(LEAF, light)), 0.35);
      }
    }
  }

  leaf(x: number, y: number, angle: number, length: number, { width = 0.4, bend = 0.3, light = 0 }: LeafLook = {}): void {
    const { ctx, random } = this;
    const wave = between(random, 0, 6);
    const rib = (t: number): { p: Point; a: number } => {
      const a = angle + bend * (t - 0.35);
      const mid = angle + bend * (t / 2 - 0.35);
      return { p: [x + Math.cos(mid) * length * t, y + Math.sin(mid) * length * t], a };
    };
    const at = (t: number, v: number): Point => {
      const { p, a } = rib(clamp01(t));
      const edge = 1 + 0.05 * Math.sin(t * 17 + wave + v * 2);
      const across = v * (length * width * 0.5) * leafWidth(t) * edge;
      return [p[0] - Math.sin(a) * across, p[1] + Math.cos(a) * across];
    };
    // The blade is folded along its rib: one half looks at the light, the other away.
    const facing = -Math.sin(angle) * LIGHT.x + Math.cos(angle) * LIGHT.y;
    const side = facing > 0 ? 1 : -1;
    const shadeAt = (t: number, v: number) => {
      const lit = v * side > 0;
      return (lit ? 0.62 : 0.33) + light + (lit ? 0.16 : 0.08) * Math.sin(Math.abs(v) * 2.6) + 0.1 * Math.sin(t * 5 + wave) - (t < 0.15 ? 0.1 : 0);
    };
    const rim = [...range(0, 1, 18).map((t) => at(t, 1)), ...range(1, 0, 18).map((t) => at(t, -1))];
    const outline = closed(rim);
    this.shadeUnder(outline, length * 0.035);
    ctx.save();
    ctx.clip(outline);
    ctx.fillStyle = css(tone(LEAF, 0.4 + light));
    ctx.fill(outline);
    for (const v of [-1, 1]) {
      for (let i = 0; i < 17; i++) {
        const t = between(random, -0.08, 0.92);
        const reach = between(random, 0.5, 1.05);
        const path = range(0, reach, 4).map((d) => at(t + d * 0.17, v * d));
        const warm = blend(tone(LEAF, shadeAt(t + 0.1, v) + between(random, -0.1, 0.1)), [150, 140, 40], between(random, 0, 0.16));
        this.stroke(path, length * between(random, 0.06, 0.12), css(warm, 0.75), 0.45);
      }
    }
    // side veins, then the rib with its own small shadow
    for (let i = 1; i <= 5; i++) {
      for (const v of [-1, 1]) {
        const t = i * 0.15 - 0.05 + (v > 0 ? 0.03 : 0);
        const path = range(0, 0.86, 5).map((d) => at(t + d * 0.15 + d * d * 0.04, v * d));
        this.stroke(path, length * 0.013, css(tone(LEAF, shadeAt(t, v) + 0.27), 0.7), 0.3);
      }
    }
    ctx.restore();
    const spine = range(0, 0.96, 10);
    this.stroke(spine.map((t) => at(t, -side * 0.07)), length * 0.022, css(tone(LEAF, 0.08 + light), 0.7), 0.35);
    this.stroke(spine.map((t) => at(t, 0)), length * 0.022, css([206, 214, 142], 0.95), 0.3);
    this.stroke(range(0.03, 1, 12).map((t) => at(t, -side)), length * 0.02, css(tone(LEAF, 0), 0.75), 0.6);
    this.stroke(range(0.15, 0.98, 12).map((t) => at(t, side)), length * 0.013, css(tone(LEAF, 0.95 + light), 0.55), 0.4);
  }

  /** An open blossom of five long petals around a tuft of yellow stamens. */
  blossom(x: number, y: number, radius: number, turn: number): void {
    const { ctx, random } = this;
    for (const i of [0, 2, 4, 1, 3]) {
      const a = turn + (i * Math.PI * 2) / 5 + between(random, -0.12, 0.12);
      const long = radius * between(random, 0.92, 1.08);
      const curl = between(random, -0.25, 0.25);
      const at = (t: number, v: number): Point => {
        const b = a + curl * t;
        const across = v * radius * 0.31 * Math.pow(Math.sin(Math.PI * Math.pow(mix(0.06, 0.985, t), 1.25)), 0.62);
        return [x + Math.cos(b) * long * t - Math.sin(b) * across, y + Math.sin(b) * long * t + Math.cos(b) * across];
      };
      const outline = closed([...range(0, 1, 12).map((t) => at(t, 1)), ...range(1, 0, 12).map((t) => at(t, -1))]);
      this.shadeUnder(outline, radius * 0.07);
      const facing = Math.cos(a) * LIGHT.x + Math.sin(a) * LIGHT.y;
      const side = -Math.sin(a) * LIGHT.x + Math.cos(a) * LIGHT.y > 0 ? 1 : -1;
      ctx.save();
      ctx.clip(outline);
      ctx.fillStyle = css(tone(PETAL, 0.78 + 0.12 * facing));
      ctx.fill(outline);
      for (let k = 0; k < 9; k++) {
        const v = between(random, -0.9, 0.9);
        const shade = 0.72 + 0.16 * facing + 0.22 * v * side + between(random, -0.1, 0.1);
        this.stroke(range(between(random, 0, 0.3), between(random, 0.7, 1), 5).map((t) => at(t, v)), radius * 0.11, css(tone(PETAL, shade), 0.7));
      }
      this.stroke(range(0.05, 0.62, 5).map((t) => at(t, 0)), radius * 0.09, css(tone(PETAL, 0.12), 0.55), 0.25);
      ctx.restore();
      this.stroke(range(0.1, 1, 10).map((t) => at(t, -side)), radius * 0.045, css([84, 98, 142], 0.75), 0.6);
      this.stroke(range(0.3, 0.98, 8).map((t) => at(t, side)), radius * 0.022, css([116, 130, 168], 0.55));
    }
    for (let i = 0; i < 15; i++) {
      const a = turn + i * 2.4;
      const r = radius * between(random, 0.16, 0.4);
      const tip: Point = [x + Math.cos(a) * r, y + Math.sin(a) * r];
      this.stroke([[x, y], [mix(x, tip[0], 0.5), mix(y, tip[1], 0.5)], tip], radius * 0.05, css([236, 214, 128], 0.9), 0.6);
      ctx.fillStyle = css(i % 3 ? [240, 174, 32] : [202, 116, 20]);
      ctx.beginPath();
      ctx.ellipse(tip[0], tip[1], radius * 0.07, radius * 0.048, a, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = css([126, 144, 52]);
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.075, 0, 7);
    ctx.fill();
  }

  /** A closed bud in its green cup, on a short stalk that begins at (x, y). */
  bud(x: number, y: number, angle: number, length: number): void {
    const dir: Point = [Math.cos(angle), Math.sin(angle)];
    const at = (d: number, off = 0): Point => [x + dir[0] * d * length - dir[1] * off * length, y + dir[1] * d * length + dir[0] * off * length];
    this.stroke([at(0), at(0.25, 0.03), at(0.5)], length * 0.11, css(tone(LEAF, 0.45)), 0.4);
    const side = -dir[1] * LIGHT.x + dir[0] * LIGHT.y > 0 ? 1 : -1;
    const body = range(0.36, 1, 6);
    this.stroke(body.map((d) => at(d)), length * 0.42, css(tone(PETAL, 0.5)), 0.55);
    this.stroke(body.map((d) => at(d, side * 0.04)), length * 0.32, css(tone(PETAL, 0.92)), 0.55);
    this.stroke(range(0.42, 0.98, 6).map((d) => at(d, -side * 0.05)), length * 0.05, css(tone(PETAL, 0.1), 0.7), 0.6);
    this.stroke([at(0.3), at(0.42, -0.02), at(0.56, 0.03)], length * 0.3, css(tone(LEAF, 0.5)), 0.4);
    this.stroke([at(0.32, side * 0.05), at(0.44, side * 0.08), at(0.55, side * 0.1)], length * 0.07, css(tone(LEAF, 0.85), 0.8), 0.4);
  }

  /** The cut face of a half lemon. */
  half(x: number, y: number, radius: number, turn: number): void {
    const { ctx, random } = this;
    const ring = (r: number, wobble = 0) =>
      closed(range(0, Math.PI * 2 * 0.96, 24).map((a) => {
        const reach = r * (1 + wobble * Math.sin(a * 3 + 1) + 0.09 * Math.exp(-(((a - 0.9) / 0.16) ** 2)));
        return [x + Math.cos(a + turn) * reach, y + Math.sin(a + turn) * reach * 0.94] as const;
      }));
    const outer = ring(radius, 0.012);
    this.shadeUnder(outer, radius * 0.12);
    ctx.fillStyle = css(tone(LEMON, 0.42));
    ctx.fill(outer);
    ctx.fillStyle = css(tone(LEMON, 0.8));
    ctx.fill(ring(radius * 0.96));
    ctx.fillStyle = css([250, 242, 206]);
    ctx.fill(ring(radius * 0.88));
    const segments = 9;
    for (let i = 0; i < segments; i++) {
      const a = turn + (i * Math.PI * 2) / segments;
      const spread = Math.PI / segments - 0.07;
      const at = (r: number, off: number): Point => [x + Math.cos(a + off) * radius * r, y + Math.sin(a + off) * radius * r * 0.94];
      const flesh = closed([at(0.11, 0), ...range(-1, 1, 6).map((k) => at(0.8 - 0.07 * k * k, k * spread)), at(0.4, spread * 0.85)]);
      const light = 0.68 + 0.14 * (Math.cos(a) * LIGHT.x + Math.sin(a) * LIGHT.y);
      ctx.save();
      ctx.clip(flesh);
      ctx.fillStyle = css(tone(LEMON, light));
      ctx.fill(flesh);
      for (let k = 0; k < 7; k++) {
        const off = between(random, -0.85, 0.85) * spread;
        const from = between(random, 0.15, 0.45);
        this.stroke([at(from, off * 0.8), at(from + 0.18, off), at(from + 0.34, off)], radius * 0.08, css(tone(LEMON, light + between(random, -0.14, 0.26)), 0.75));
      }
      ctx.restore();
    }
    this.stroke(range(-0.2, 2.6, 14).map((a) => [x + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.94] as const), radius * 0.06, css([84, 52, 14], 0.8));
  }

  /** A plain touch of colour, for painted tiles. */
  touch([from, to]: readonly [Point, Point], width: number, colour: Rgb): void {
    const path = range(0, 1, 6).map((t) => [mix(from[0], to[0], t), mix(from[1], to[1], t)] as const);
    this.stroke(path, width, css(colour), 0.5);
    this.stroke(path.slice(1, 6), width * 0.4, css(blend(colour, [255, 255, 255], 0.3), 0.6), 0.4);
  }

  dot(x: number, y: number, radius: number, colour: Rgb): void {
    const { ctx } = this;
    ctx.fillStyle = css(colour);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 7);
    ctx.fill();
  }

  block(x: number, y: number, w: number, h: number, colour: Rgb): void {
    this.ctx.fillStyle = css(colour);
    this.ctx.fillRect(x, y, w, h);
  }

  twig(path: readonly Point[], width: number): void {
    const line = smooth(path);
    // a stalk ends blunt, not in a point
    this.stroke(line, width * 1.25, css([58, 44, 26]), 0.35);
    this.stroke(line.map(([x, y]) => [x - width * 0.16, y - width * 0.2] as const), width * 0.55, css([146, 122, 70], 0.85), 0.35);
  }

  /** What lies below is darker around a new shape; the cloth itself is not. */
  private shadeUnder(outline: Path2D, reach: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.translate(reach * 0.5, reach * 0.7);
    ctx.lineJoin = 'round';
    for (const wide of [2.6, 2.1, 1.6, 1.1, 0.6]) {
      ctx.strokeStyle = 'rgba(10,18,34,0.12)';
      ctx.lineWidth = reach * wide;
      ctx.stroke(outline);
    }
    ctx.fillStyle = 'rgba(10,18,34,0.35)';
    ctx.fill(outline);
    ctx.restore();
  }

  private brightest(lit: (t: number, v: number) => number): [number, Point] {
    let best = -1;
    let where: Point = [0.4, 0];
    for (let t = 0.2; t <= 0.72; t += 0.04) {
      for (let v = -0.72; v <= 0.73; v += 0.08) {
        const light = lit(t, v);
        if (light > best) {
          best = light;
          where = [t, v];
        }
      }
    }
    return [best, where];
  }
}

export function range(from: number, to: number, steps: number): number[] {
  return Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
}

/** A soft curve through the points (Catmull-Rom). */
function smooth(points: readonly Point[], steps = 6): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const curve = (j: 0 | 1) =>
        0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3);
      out.push([curve(0), curve(1)]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/** A closed outline through the points, rounded between them. */
function closed(points: readonly Point[]): Path2D {
  const path = new Path2D();
  const n = points.length;
  const middle = (i: number): Point => [(points[i % n][0] + points[(i + 1) % n][0]) / 2, (points[i % n][1] + points[(i + 1) % n][1]) / 2];
  const start = middle(n - 1);
  path.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const to = middle(i);
    path.quadraticCurveTo(points[i][0], points[i][1], to[0], to[1]);
  }
  path.closePath();
  return path;
}
