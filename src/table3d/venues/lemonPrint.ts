// What is printed on the Amalfi cloth, all in one texture: bunches of lemons,
// sprigs to fill the gaps, and the tiles of the majolica band.

import { CanvasTexture, LinearFilter, type Texture, type WebGLRenderer } from 'three';
import type { Pace } from './kit/pace';
import { seeded } from './kit/random';
import { shaderTexture, texturesDrawn } from './kit/shaderTexture';
import { Painter, range, type Point } from './lemonPaint';

const WIDTH = 1664;
const HEIGHT = 784;
/** Pixels per world unit. */
const SCALE = 224;

/** A drawing in the texture: its size in world units and its place in uv (v up). */
export interface Printed {
  w: number;
  h: number;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

interface Drawing extends Printed {
  x: number;
  y: number;
  draw: (p: Painter) => void;
}

function drawing(x: number, y: number, w: number, h: number, draw: (p: Painter) => void): Drawing {
  const u = SCALE / WIDTH;
  const v = SCALE / HEIGHT;
  return { x, y, w, h, u0: x * u, u1: (x + w) * u, v0: 1 - (y + h) * v, v1: 1 - y * v, draw };
}

// ---------------------------------------------------------------------------
// The bunches. (0, 0) is the middle, y points to the player: fruit hangs down.
// ---------------------------------------------------------------------------

function trio(p: Painter): void {
  p.leaf(-0.42, -0.34, -2.75, 0.62, { bend: -0.4, light: 0 });
  p.leaf(0.02, -0.4, -1.95, 0.42, { light: -0.06, bend: 0.5 });
  p.leaf(0.6, -0.36, -0.3, 0.6, { bend: 0.5 });
  p.leaf(-0.5, 0.0, 2.75, 0.56, { bend: 0.5, light: -0.08 });
  p.leaf(0.7, 0.2, 0.6, 0.46, { bend: -0.5, light: -0.06 });
  p.lemon(0.62, 0.05, 0.95, 0.68, { green: 0.9, plump: 0.72 });
  p.twig([[-1.0, -0.62], [-0.55, -0.42], [0.0, -0.44], [0.46, -0.34], [0.72, -0.4]], 0.05);
  p.twig([[-0.16, -0.44], [-0.24, -0.34], [-0.26, -0.28]], 0.034);
  p.lemon(-0.42, 0.13, 1.95, 0.84, { plump: 0.7 });
  p.lemon(0.13, 0.17, 1.35, 0.84, { plump: 0.72, green: 0.2 });
  p.leaf(0.1, -0.4, 0.5, 0.56, { bend: 0.6, light: 0.12 });
  p.leaf(-0.24, -0.42, 2.35, 0.46, { bend: -0.5, light: 0.1, width: 0.42 });
  p.bud(0.12, -0.42, -0.8, 0.28);
  p.blossom(-0.12, -0.42, 0.21, 0.4);
}

function pair(p: Painter): void {
  p.leaf(0.28, -0.4, -0.75, 0.56, { bend: 0.7, light: 0 });
  p.leaf(-0.26, -0.38, -2.5, 0.6, { bend: -0.5, light: 0.02 });
  p.leaf(0.36, -0.1, 0.2, 0.58, { bend: -0.3, light: -0.04 });
  p.leaf(-0.5, 0.06, 2.6, 0.42, { bend: 0.5, light: -0.06 });
  p.twig([[0.86, -0.68], [0.45, -0.44], [0.05, -0.42], [-0.34, -0.36]], 0.046);
  p.lemon(-0.34, 0.08, 2.05, 0.8, { green: 0.5 });
  p.lemon(0.2, 0.18, 1.2, 0.86, { green: 0.15, plump: 0.72 });
  p.leaf(-0.06, -0.42, 1.95, 0.5, { bend: 0.5, light: 0.12 });
  p.leaf(0.04, -0.42, 0.25, 0.42, { bend: 0.7, light: 0.06, width: 0.44 });
  p.bud(-0.3, -0.37, -1.6, 0.28);
  p.bud(-0.32, -0.36, -2.3, 0.24);
}

function tall(p: Painter): void {
  p.leaf(-0.02, -0.62, -2.6, 0.56, { bend: -0.6 });
  p.leaf(0.1, -0.42, -0.4, 0.58, { bend: 0.6, light: 0.03 });
  p.leaf(0.12, 0.1, 0.1, 0.54, { bend: 0.7, light: -0.05 });
  p.leaf(-0.1, 0.3, 2.3, 0.5, { bend: -0.6, light: -0.05 });
  p.twig([[0.02, -0.9], [0.08, -0.56], [0.02, -0.2], [0.14, 0.12]], 0.046);
  p.twig([[0.05, -0.46], [-0.1, -0.42], [-0.18, -0.36]], 0.034);
  p.lemon(0.22, 0.42, 1.35, 0.8, { green: 0.55 });
  p.lemon(-0.24, 0.0, 1.85, 0.84, { green: 0.2, plump: 0.72 });
  p.leaf(0.03, -0.5, 1.0, 0.48, { bend: 0.5, light: 0.14, width: 0.42 });
  p.bud(0.06, -0.55, -0.9, 0.28);
  p.blossom(-0.08, -0.5, 0.19, 1.0);
}

function single(p: Painter): void {
  p.leaf(0.0, -0.28, -2.7, 0.56, { bend: -0.5, light: 0.02 });
  p.leaf(0.04, -0.34, -0.95, 0.42, { bend: 0.6, light: -0.04 });
  p.leaf(-0.16, 0.0, 2.4, 0.5, { bend: 0.5, light: -0.06 });
  p.twig([[0.34, -0.6], [0.12, -0.4], [-0.02, -0.26]], 0.044);
  p.lemon(-0.06, 0.14, 1.75, 0.84, { green: 0.35, plump: 0.72 });
  p.leaf(0.03, -0.3, 0.55, 0.6, { bend: 0.6, light: 0.1 });
}

/** A whole lemon and one cut in half. */
function cut(p: Painter): void {
  p.leaf(-0.1, -0.26, -2.8, 0.62, { bend: -0.4 });
  p.leaf(0.02, -0.26, -0.45, 0.62, { bend: 0.6, light: 0.03 });
  p.leaf(-0.02, -0.28, -1.6, 0.36, { bend: 0.5, light: -0.06 });
  p.lemon(-0.32, 0.04, 2.5, 0.82, { green: 0.3 });
  p.leaf(0.0, -0.26, 0.9, 0.5, { bend: 0.4, light: 0.1 });
  p.half(0.34, 0.2, 0.32, 0.5);
}

/** Two lemons on a long branch, for a low strip of cloth. */
function branch(p: Painter): void {
  p.leaf(-0.72, -0.06, -2.6, 0.46, { bend: -0.5, light: 0.04 });
  p.leaf(-0.62, 0.02, 2.5, 0.46, { bend: 0.4, light: -0.03 });
  p.leaf(0.12, -0.1, -0.9, 0.44, { bend: 0.6, light: 0.02 });
  p.leaf(0.76, 0.02, -0.5, 0.48, { bend: 0.6, light: 0.06 });
  p.leaf(0.7, 0.06, 0.7, 0.48, { bend: -0.4, light: -0.03 });
  p.twig([[-1.12, 0.12], [-0.72, -0.05], [-0.1, -0.14], [0.5, -0.05], [0.86, 0.02]], 0.044);
  p.lemon(-0.28, 0.12, 0.5, 0.76, { green: 0.3 });
  p.lemon(0.46, 0.14, 2.5, 0.74, { green: 0.6, plump: 0.72 });
  p.leaf(-0.14, -0.14, -2.5, 0.46, { bend: -0.5, light: 0.1 });
  p.leaf(0.02, -0.12, 0.7, 0.44, { bend: 0.5, light: 0.12 });
  p.blossom(0.0, -0.14, 0.19, 0.9);
  p.bud(-0.72, -0.05, -1.3, 0.26);
}

function sprig(p: Painter): void {
  p.leaf(-0.3, -0.02, -2.5, 0.42, { bend: -0.4, light: 0.02 });
  p.leaf(-0.36, 0.02, 2.7, 0.44, { bend: 0.5, light: 0.08 });
  p.leaf(0.12, 0.02, 1.0, 0.38, { bend: -0.6 });
  p.leaf(0.22, -0.02, -1.0, 0.38, { bend: 0.6, light: 0.1 });
  p.twig([[-0.66, 0.12], [-0.3, 0.0], [0.1, 0.02], [0.44, -0.08]], 0.036);
  p.bud(0.36, -0.05, 0.35, 0.24);
  p.bud(0.4, -0.07, -0.45, 0.26);
  p.blossom(-0.02, -0.06, 0.22, 0.2);
  p.blossom(-0.3, 0.12, 0.17, 1.1);
}

function leaves(p: Painter): void {
  p.leaf(0.0, 0.06, -2.75, 0.42, { bend: -0.5, light: 0.02 });
  p.leaf(0.02, 0.06, -0.4, 0.44, { bend: 0.5, light: 0.1 });
  p.twig([[-0.06, 0.28], [0, 0.12], [0.02, 0.0]], 0.032);
  p.bud(0.02, 0.06, -1.5, 0.27);
}

function flower(p: Painter): void {
  p.leaf(0.02, 0.02, 2.6, 0.34, { bend: 0.5, light: 0.04 });
  p.leaf(0.02, 0.0, -0.35, 0.34, { bend: 0.5, light: 0.1 });
  p.blossom(0, 0, 0.22, 0.7);
}

// ---------------------------------------------------------------------------
// Majolica
// ---------------------------------------------------------------------------

const TILE = 0.4;
const TILES = 4;
const COBALT = [26, 66, 142] as const;
const SKY = [104, 156, 200] as const;
const GLAZE = [238, 234, 220] as const;
const SUN = [240, 180, 36] as const;

/** One tile: four blue petals to the corners, a yellow heart, light blue between. */
function tile(p: Painter, x: number, y: number, size: number): void {
  const reach = size * 0.44;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    p.touch([[x + dx * reach * 0.42, y + dy * reach * 0.42], [x + dx * reach * 0.94, y + dy * reach * 0.94]], size * 0.17, SKY);
  }
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    p.touch([[x + dx * reach * 0.16, y + dy * reach * 0.16], [x + dx * reach * 0.96, y + dy * reach * 0.96]], size * 0.27, COBALT);
  }
  p.dot(x, y, size * 0.13, SUN);
  p.dot(x, y, size * 0.045, [178, 96, 20]);
}

function band(p: Painter): void {
  // a tile more at both ends, for the smaller mipmaps
  const length = (TILES + 2) * TILE;
  p.block(-length / 2, -TILE / 2, length, TILE, COBALT);
  p.block(-length / 2, -TILE * 0.41, length, TILE * 0.82, GLAZE);
  for (const i of range(-TILES / 2 - 0.5, TILES / 2 + 0.5, TILES + 1)) tile(p, i * TILE, 0, TILE);
}

function corner(p: Painter): void {
  const s = TILE;
  p.block(-s / 2, -s / 2, s, s, COBALT);
  p.block(-s * 0.41, -s * 0.41, s * 0.82, s * 0.82, GLAZE);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const dir: Point = [Math.cos(a), Math.sin(a)];
    const reach = s * (i % 2 ? 0.44 : 0.37);
    p.touch([[dir[0] * s * 0.1, dir[1] * s * 0.1], [dir[0] * reach, dir[1] * reach]], s * 0.16, i % 2 ? COBALT : SUN);
  }
  p.dot(0, 0, s * 0.1, SUN);
  p.dot(0, 0, s * 0.045, [178, 96, 20]);
}

// ---------------------------------------------------------------------------

const DRAWINGS = {
  trio: drawing(0.02, 0.02, 2.3, 1.6, trio),
  pair: drawing(2.36, 0.02, 1.9, 1.6, pair),
  tall: drawing(4.3, 0.02, 1.5, 1.95, tall),
  single: drawing(5.84, 0.02, 1.4, 1.35, single),
  cut: drawing(0.02, 1.66, 1.75, 1.3, cut),
  branch: drawing(1.81, 1.66, 2.45, 1.2, branch),
  sprig: drawing(4.3, 2.01, 1.6, 0.98, sprig),
  leaves: drawing(5.95, 1.41, 0.98, 0.7, leaves),
  flower: drawing(5.95, 2.15, 0.8, 0.66, flower),
  band: drawing(0.45, 3.04, TILES * TILE, TILE, band),
  corner: drawing(2.7, 3.04, TILE, TILE, corner),
} satisfies Record<string, Drawing>;

export type Motif = keyof typeof DRAWINGS;
export const PRINT: Record<Motif, Printed> = DRAWINGS;

export async function createLemonPrint(renderer: WebGLRenderer, pace: Pace): Promise<Texture> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const painter = new Painter(ctx, seeded(11));
  for (const { x, y, w, h, draw } of Object.values(DRAWINGS)) {
    ctx.setTransform(SCALE, 0, 0, SCALE, (x + w / 2) * SCALE, (y + h / 2) * SCALE);
    draw(painter);
    await pace.turn();
  }
  const paint = new CanvasTexture(canvas);
  paint.premultiplyAlpha = true;
  paint.minFilter = LinearFilter;
  paint.generateMipmaps = false;
  // Where nothing is painted the colour of the cloth shines through at the edges.
  const print = shaderTexture(renderer, {
    width: WIDTH,
    height: HEIGHT,
    repeat: false,
    uniforms: { paint: { value: paint } },
    glsl: /* glsl */ `
      uniform sampler2D paint;
      vec4 texel(vec2 uv) {
        vec4 d = texture(paint, uv);
        vec3 c = mix(vec3(0.16, 0.36, 0.48), d.rgb / max(d.a, 0.004), smoothstep(0.02, 0.2, d.a));
        c *= 0.93 + 0.14 * fbm(uv * vec2(240.0, 113.0), vec2(999.0), 3);
        return vec4(pow(c, vec3(2.2)), d.a);
      }`,
  });
  void texturesDrawn(renderer).then(() => paint.dispose());
  return print;
}
