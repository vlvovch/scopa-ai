// The Amalfi cloth: sea-blue linen, printed all round with lemons between a
// majolica band and the hem.

import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { TABLE } from '../space';
import { ClothMaterial, disposeAll, hangingDress, type Dress, type Glow, type TableOptions } from './cloth';
import { roundedContour } from './kit/loft';
import type { Pace } from './kit/pace';
import { shaderTexture } from './kit/shaderTexture';
import { PRINT, createLemonPrint, type Motif, type Printed } from './lemonPrint';
import { clothShape } from './tableTextures';

/** World size of one repeat of the linen. */
const LINEN_TILE = 1.8;

/** Uneven threads, some thicker for a stretch. The alpha of `map` is the weave alone, for what is printed on it. */
function linenTextures(renderer: WebGLRenderer): { map: Texture; normalMap: Texture } {
  const weave = /* glsl */ `
    const float THREADS = 64.0;
    /** x: height of the thread on top, y: its shade. */
    vec2 weave(vec2 uv) {
      vec2 t = uv * THREADS;
      vec2 id = mod(floor(t), THREADS), f = fract(t) - 0.5;
      bool warp = mod(id.x + id.y, 2.0) > 0.5;
      float across = warp ? f.x : f.y, along = warp ? f.y : f.x;
      float line = warp ? id.x : id.y + 71.0;
      float slub = noise(vec2(line + 0.5, (warp ? uv.y : uv.x) * 9.0), vec2(999.0, 9.0));
      float thick = 0.72 + 0.24 * hash12(vec2(line, 3.0)) + 0.4 * smoothstep(0.72, 0.95, slub);
      float h = sqrt(max(0.0, 1.0 - pow(2.0 * across / thick, 2.0))) * (0.62 + 0.38 * cos(along * 3.14159));
      return vec2(h, 0.8 + 0.24 * hash12(vec2(line, 9.0)) + 0.16 * slub);
    }`;
  const map = shaderTexture(renderer, {
    width: 512,
    height: 512,
    glsl: /* glsl */ `${weave}
      vec4 texel(vec2 uv) {
        vec2 w = weave(uv);
        float shade = w.y * mix(0.58, 1.0, w.x);
        return vec4(mix(vec3(0.02, 0.095, 0.2), vec3(0.038, 0.128, 0.23), w.y) * shade, shade);
      }`,
  });
  const normalMap = shaderTexture(renderer, {
    width: 512,
    height: 512,
    kind: 'normal',
    strength: 1.2,
    glsl: `${weave}\nfloat height(vec2 uv) { return weave(uv).x; }`,
  });
  return { map, normalMap };
}

// ---------------------------------------------------------------------------
// What is printed where. All places are on the cloth spread out flat, (x, z).
// ---------------------------------------------------------------------------

/** One impression of a drawing. */
interface Stamp {
  print: Printed;
  /** x and z of its first corner (at -0.5, -0.5) and of the others round it. */
  corners: readonly Flat[];
  /** The drawing's own coordinates, -0.5..0.5 to the right and towards the player. */
  local(x: number, z: number): Flat;
}
type Flat = readonly [number, number];

const SQUARE: readonly Flat[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];

/** `stretch` makes it so much longer. */
function stamp(motif: Motif, x: number, z: number, turn = 0, size = 1, stretch = 1): Stamp {
  const print = PRINT[motif];
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const w = print.w * size * stretch;
  const h = print.h * Math.abs(size);
  return {
    print,
    corners: SQUARE.map(([a, b]) => [x + a * w * cos - b * h * sin, z + a * w * sin + b * h * cos]),
    local: (px, pz) => [((px - x) * cos + (pz - z) * sin) / w, ((pz - z) * cos - (px - x) * sin) / h],
  };
}

const EDGE = { x: TABLE.halfW, z: TABLE.halfD };
/** Width of the tiles of the majolica frame, and its middle lines. At the far side it runs right behind the last row of cards. */
const TILE = 0.27;
const FRAME = { x: EDGE.x - 1.44, far: -4.02, near: EDGE.z - 1.1 };
/** No card of a row lies on this or behind it: from here to the edge are the frame and the lemons of the far side. */
export const FAR_BORDER = TABLE.centerZ + FRAME.far + TILE / 2;

/** Strips of four tiles in a row, a little longer or shorter so that they come out even. */
function strips(from: number, to: number, width: number, at: (along: number) => readonly [x: number, z: number, turn: number]): Stamp[] {
  const size = width / PRINT.band.h;
  const count = Math.round((to - from) / (PRINT.band.w * size));
  const length = (to - from) / count;
  return Array.from({ length: count }, (_, i) => stamp('band', ...at(from + (i + 0.5) * length), size, length / (PRINT.band.w * size)));
}

function majolica(): Stamp[] {
  const { x, far, near } = FRAME;
  const cz = TABLE.centerZ;
  const endX = x - TILE / 2;
  return [
    ...[far, near].flatMap((z) => [
      ...strips(-endX, endX, TILE, (along) => [along, cz + z, 0]),
      ...[-1, 1].map((side) => stamp('corner', side * x, cz + z, 0, TILE / PRINT.corner.h)),
    ]),
    ...[-1, 1].flatMap((side) => strips(far + TILE / 2, near - TILE / 2, TILE, (along) => [side * x, cz + along, Math.PI / 2])),
  ];
}

/** motif, x, z (from the middle of the table), turn, size (negative = mirrored) */
type Place = readonly [Motif, number, number, number, number];

/** Little room behind the cards: smaller than the others, and the lemons run over the edge. */
const FAR: Place[] = [
  ['branch', -5.05, -4.5, 0.05, 0.78],
  ['flower', -3.72, -4.36, 0.2, 0.74],
  ['cut', -2.75, -4.55, -0.12, 0.75],
  ['sprig', -1.5, -4.42, 0.12, 0.7],
  ['branch', 0.1, -4.5, -0.06, -0.78],
  ['leaves', 1.6, -4.42, 0.3, 0.82],
  ['trio', 2.95, -4.55, 0.06, -0.7],
  ['sprig', 4.4, -4.42, -0.15, -0.7],
];
const NEAR: Place[] = [
  ['sprig', -4.4, 4.3, 0.15, 0.85],
  ['trio', -2.95, 4.18, -0.06, 0.85],
  ['leaves', -1.6, 4.22, -0.3, -1],
  ['branch', -0.1, 4.2, 0.06, 0.95],
  ['sprig', 1.5, 4.25, -0.12, -0.85],
  ['cut', 2.75, 4.22, 0.12, -0.92],
  ['flower', 3.72, 4.35, -0.2, -0.9],
  ['branch', 5.05, 4.22, -0.05, -0.95],
];
const SIDES: Place[] = [
  // left
  ['tall', -6.55, -2.95, 0.1, -0.95],
  ['flower', -6.3, -1.82, 0.3, 0.95],
  ['single', -6.65, -1.05, -0.1, 1],
  ['sprig', -6.52, 0.12, 1.3, 0.95],
  ['tall', -6.6, 1.3, -0.05, 1],
  ['leaves', -6.4, 2.35, -0.5, 1],
  ['cut', -6.65, 3.1, 0.1, -0.95],
  // right
  ['pair', 6.35, -3.55, 0.25, 0.9],
  ['leaves', 6.45, -2.55, 0.6, 1],
  ['tall', 6.6, -1.5, 0.05, 1],
  ['sprig', 6.55, -0.35, 1.75, -0.95],
  ['flower', 6.3, 1.72, 0, 0.95],
  ['tall', 6.6, 2.7, 0.1, -1],
];
/** On the part that hangs down in front; the camera never sees the others, nor the corners of this one. */
const FRONT: Place[] = [
  ['branch', -4.7, 5.9, 0.08, 1.05],
  ['flower', -3.35, 5.5, 0.2, 1.1],
  ['tall', -2.35, 5.85, 0.08, 0.95],
  ['sprig', -0.95, 6.0, -0.2, 1.05],
  ['pair', 0.65, 5.75, 0.02, -1.1],
  ['leaves', 1.95, 5.6, 0.25, 1.1],
  ['trio', 3.4, 5.8, -0.05, -1.05],
  ['sprig', 5.1, 5.85, 0.2, -1],
];

function bunches(): Stamp[] {
  return [...FAR, ...NEAR, ...SIDES, ...FRONT].map(([motif, x, z, turn, size]) => stamp(motif, x, TABLE.centerZ + z, turn, size));
}

const HEM = 0.44;

/** The band along the hem, as far as the camera sees it. */
function hem(): Stamp[] {
  const end = EDGE.x - TABLE.corner;
  return strips(-end, end, HEM, (along) => [along, TABLE.centerZ + EDGE.z + 2.3, 0]);
}

// ---------------------------------------------------------------------------
// Printing: on the flat of the table a stamp is one polygon, where the cloth
// hangs down in front, or bends at the back, it is cut to the triangles it
// falls on.
// ---------------------------------------------------------------------------

/** Per corner: position (3), normal (3), flat place in tiles (2), place in the drawing (2). */
type Corner = readonly number[];

/** The part of a convex polygon where `inside` is not negative. */
function cut(polygon: Corner[], inside: (corner: Corner) => number): Corner[] {
  if (polygon.every((corner) => inside(corner) >= 0)) return polygon;
  const kept: Corner[] = [];
  polygon.forEach((c, i) => {
    const before = polygon[(i || polygon.length) - 1];
    const a = inside(before);
    const b = inside(c);
    if (a >= 0 !== b >= 0) kept.push(before.map((value, k) => value + ((c[k] - value) * a) / (a - b)));
    if (b >= 0) kept.push(c);
  });
  return kept;
}

/** So far from the edge the cloth begins to bend (DRAPE_BEND in cloth.ts). */
const BEND = 0.14;

class Printer {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly uv1: number[] = [];
  private readonly index: number[] = [];
  private readonly rim = roundedContour({ ...TABLE }, 8, TABLE.halfW);
  /** The triangles of the drape on the player's side, and on the opponent's. */
  private readonly front: number[] = [];
  private readonly back: number[] = [];

  constructor(private readonly drape: BufferGeometry) {
    const { position } = drape.attributes;
    const index = drape.index!;
    for (let t = 0; t < index.count; t += 3) {
      const z = position.getZ(index.getX(t)) - TABLE.centerZ;
      if (Math.abs(z) > EDGE.z - TABLE.corner) (z > 0 ? this.front : this.back).push(index.getX(t), index.getX(t + 1), index.getX(t + 2));
    }
  }

  print({ corners, print, local }: Stamp): void {
    let sheet: Corner[] = corners.map(([x, z], i) => [x, 0, z, 0, 1, 0, x / LINEN_TILE, -z / LINEN_TILE, ...SQUARE[i]]);
    // Face up, mirrored or not.
    const [[ax, az], [bx, bz], [cx, cz]] = corners;
    if ((bx - ax) * (cz - bz) > (bz - az) * (cx - bx)) sheet.reverse();
    for (const { x, z, nx, nz } of this.rim) sheet = cut(sheet, (c) => (x - c[0]) * nx + (z - c[2]) * nz - BEND);
    this.add(sheet, print);
    const along = corners.map(([, z]) => z - TABLE.centerZ);
    if (Math.max(...along) > EDGE.z - BEND) this.hang(this.front, corners, print, local);
    if (Math.min(...along) < BEND - EDGE.z) this.hang(this.back, corners, print, local);
  }

  private hang(triangles: readonly number[], corners: readonly Flat[], print: Printed, local: Stamp['local']): void {
    const { position, normal, uv } = this.drape.attributes;
    const place = uv.array;
    const u = corners.map(([x]) => x / LINEN_TILE);
    const v = corners.map(([, z]) => -z / LINEN_TILE);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)];
    for (let t = 0; t < triangles.length; t += 3) {
      const [a, b, c] = [triangles[t] * 2, triangles[t + 1] * 2, triangles[t + 2] * 2];
      if (place[a] < u0 && place[b] < u0 && place[c] < u0) continue;
      if (place[a] > u1 && place[b] > u1 && place[c] > u1) continue;
      if (place[a + 1] < v0 && place[b + 1] < v0 && place[c + 1] < v0) continue;
      if (place[a + 1] > v1 && place[b + 1] > v1 && place[c + 1] > v1) continue;
      let piece: Corner[] = [triangles[t], triangles[t + 1], triangles[t + 2]].map((i) => [
        position.getX(i), position.getY(i), position.getZ(i),
        normal.getX(i), normal.getY(i), normal.getZ(i),
        uv.getX(i), uv.getY(i),
        ...local(uv.getX(i) * LINEN_TILE, -uv.getY(i) * LINEN_TILE),
      ]);
      for (const axis of [8, 9]) for (const side of [-1, 1]) piece = cut(piece, (corner) => 0.5 - side * corner[axis]);
      this.add(piece, print);
    }
  }

  private add(polygon: Corner[], print: Printed): void {
    const base = this.position.length / 3;
    for (const [x, y, z, nx, ny, nz, u, v, a, b] of polygon) {
      this.position.push(x, y, z);
      this.normal.push(nx, ny, nz);
      this.uv.push(u, v);
      this.uv1.push(print.u0 + (print.u1 - print.u0) * (a + 0.5), print.v1 + (print.v0 - print.v1) * (b + 0.5));
    }
    for (let k = 2; k < polygon.length; k++) this.index.push(base, base + k - 1, base + k);
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('uv1', new Float32BufferAttribute(this.uv1, 2));
    return geometry.setIndex(this.index);
  }
}

export async function lemonDress({ renderer, quality }: TableOptions, glow: Glow, pace: Pace): Promise<Dress> {
  const linen = linenTextures(renderer);
  await pace.turn();
  const shape = clothShape(renderer, true);
  await pace.turn();
  const print = await createLemonPrint(renderer, pace);
  print.channel = 1;
  await pace.turn();

  const look = { shape, normalScale: 0.6, roughness: 0.9, sheen: new Color(0.05, 0.07, 0.09) };
  const dress = hangingDress(new ClothMaterial({ ...linen, ...look }, quality, glow), LINEN_TILE, [linen.map, linen.normalMap, shape]);
  await pace.turn();
  const [, drape] = dress.object.children as Mesh<BufferGeometry>[];
  const printer = new Printer(drape.geometry);
  for (const one of [...majolica(), ...hem(), ...bunches()]) {
    printer.print(one);
    await pace.turn();
  }
  const geometry = printer.geometry();

  const ink = new ClothMaterial({ map: print, normalMap: linen.normalMap, ...look }, quality, glow);
  ink.transparent = true;
  ink.depthWrite = false;
  ink.polygonOffset = true;
  ink.polygonOffsetFactor = -1;
  // The threads show through what is printed on them.
  const lay = ink.onBeforeCompile;
  ink.onBeforeCompile = (shader, gl) => {
    lay.call(ink, shader, gl);
    shader.uniforms.linen = { value: linen.map };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D linen;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.rgb *= 0.25 + 0.7 * texture2D( linen, vNormalMapUv ).a;\n#include <alphatest_fragment>');
  };
  const printed = new Mesh(geometry, ink);
  printed.receiveShadow = true;
  // Before the glasses on the table, which are transparent too.
  printed.renderOrder = -1;
  dress.object.add(printed);
  return {
    object: dress.object,
    dispose: () => {
      dress.dispose();
      disposeAll(geometry, ink, print);
    },
  };
}
