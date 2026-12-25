// Felt in a walnut frame, with a vine and the four suits embroidered on it.

import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector2,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { TABLE } from '../space';
import { ClothMaterial, disposeAll, type DressMaker } from './cloth';
import { EMBROIDERY, createEmbroidery, type AtlasRect, type EmbroideryTextures } from './embroidery';
import { arc, contourFill, loft, roundedContour, type ContourPoint, type ProfileCurve } from './kit/loft';
import type { Pace } from './kit/pace';
import { FELT_TILE, WOOD_TILE, clothShape, feltTextures, woodTextures } from './tableTextures';

/** Width of the wooden border around the felt. */
const BORDER = 0.44;
/** Distance of the embroidered vine's middle from the table's edge, and its width. */
const VINE_INSET = 0.98;
const VINE_WIDTH = 0.52;
const MOTIF_SIZE = 1.15;

/** Cross-section of the frame, from under the felt outwards and down. */
function framePoints(): ProfileCurve[] {
  return [
    // groove along the felt, flat top, then the big rounded nose
    [[-BORDER - 0.1, -0.02], [-BORDER + 0.01, -0.02], ...arc(-BORDER + 0.045, -0.035, 0.035, 170, 90, 4)],
    [[-BORDER + 0.045, 0], [-0.2, 0], ...arc(-0.13, -0.13, 0.13, 90, -28, 10)],
    // quirk, cove and a small bead under it
    [[-0.015, -0.191], [-0.055, -0.197]],
    [[-0.055, -0.197], ...arc(-0.055, -0.297, 0.1, 90, 180, 6).map(([r, y]) => [r, y] as const)],
    arc(-0.165, -0.345, 0.05, 80, -90, 7),
    [[-0.165, -0.395], [-0.9, -0.42]],
    // apron
    [[-0.62, -0.42], [-0.62, -1.7]],
  ];
}

/** Linear colours: each dye from the depth of the wool or thread up to its lit side. */
export interface FeltColors {
  wool: [deep: Color, lit: Color];
  sheen: Color;
  /** Strength of the wool's relief: the darker the dye, the more it shows. */
  relief: number;
  glowFloor?: Color;
  thread: [deep: Color, lit: Color];
}

export const GREEN_FELT: FeltColors = {
  wool: [new Color(0.0105, 0.052, 0.031), new Color(0.03, 0.118, 0.068)],
  sheen: new Color(0.05, 0.13, 0.08),
  relief: 0.85,
  thread: [new Color(0.17, 0.08, 0.016), new Color(0.92, 0.62, 0.22)],
};

export const WINE_FELT: FeltColors = {
  wool: [new Color(0.042, 0.0035, 0.0082), new Color(0.142, 0.012, 0.0255)],
  sheen: new Color(0.15, 0.03, 0.045),
  relief: 0.65,
  thread: GREEN_FELT.thread,
};

export const NIGHT_FELT: FeltColors = {
  wool: [new Color(0.0055, 0.0125, 0.04), new Color(0.0165, 0.036, 0.1)],
  sheen: new Color(0.045, 0.07, 0.14),
  relief: 0.5,
  // A warm light would turn midnight blue grey
  glowFloor: new Color(0.02, 0.035, 0.1),
  thread: [new Color(0.15, 0.1, 0.045), new Color(0.92, 0.76, 0.46)],
};

/** What all felts have in common: everything but the dyes. */
interface Parts {
  felt: { map: Texture; normalMap: Texture };
  shape: Texture;
  wood: { map: Texture; normalMap: Texture };
  thread: EmbroideryTextures;
  feltShape: BufferGeometry;
  frameShape: BufferGeometry;
  threadShape: BufferGeometry;
  /** Dresses made of them: the last one to go takes them along. */
  users: number;
}

/** From one felt to the next the parts stay; they belong to the renderer that drew them. */
const inUse = new WeakMap<WebGLRenderer, Parts>();

async function makeParts(renderer: WebGLRenderer, pace: Pace): Promise<Parts> {
  const contour = roundedContour({ ...TABLE }, 14, 1.2);
  const felt = feltTextures(renderer);
  await pace.turn();
  const shape = clothShape(renderer, false);
  await pace.turn();
  // Measured along the profile: the groove sits at its start, the crest of the nose after the flat.
  const wood = woodTextures(renderer, { groove: 0.13, crest: 0.51 });
  await pace.turn();
  const thread = await createEmbroidery(renderer, pace);
  await pace.turn();
  const frameShape = loft(contour, framePoints());
  scaleUv(frameShape, 1 / WOOD_TILE.length, 1 / WOOD_TILE.width);
  return {
    felt, shape, wood, thread, frameShape,
    feltShape: contourFill(contour, BORDER - 0.005, 0, 1 / FELT_TILE),
    threadShape: embroideryGeometry(),
    users: 0,
  };
}

function leaveParts(renderer: WebGLRenderer, parts: Parts): void {
  if (--parts.users > 0) return;
  inUse.delete(renderer);
  const { felt, shape, wood, thread, feltShape, frameShape, threadShape } = parts;
  disposeAll(
    felt.map, felt.normalMap, shape, wood.map, wood.normalMap, thread.shade, thread.normal,
    feltShape, frameShape, threadShape,
  );
}

/** The material's map says how light the wool or thread is, 0..1; this gives it its colour. */
function dye(material: MeshStandardMaterial, [deep, lit]: [Color, Color]): void {
  const weave = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    weave.call(material, shader, renderer);
    Object.assign(shader.uniforms, { dyeDeep: { value: deep }, dyeLit: { value: lit } });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 dyeDeep, dyeLit;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix( dyeDeep, dyeLit, diffuseColor.r );');
  };
  material.customProgramCacheKey = () => `dyed ${weave.toString()}`;
}

export const feltDress =
  (colors: FeltColors): DressMaker =>
  async ({ renderer, quality }, glow, pace) => {
    const parts = inUse.get(renderer) ?? (await makeParts(renderer, pace));
    inUse.set(renderer, parts);
    parts.users++;
    const { felt, shape, wood, thread } = parts;
    const cloth = new ClothMaterial(
      { ...felt, shape, normalScale: colors.relief, roughness: 0.95, sheen: colors.sheen, glowFloor: colors.glowFloor },
      quality,
      glow,
    );
    dye(cloth, colors.wool);
    const frame = new MeshStandardMaterial({ ...wood, normalScale: new Vector2(0.5, 0.5), roughness: 0.36 });
    const embroidery = new MeshStandardMaterial({
      map: thread.shade,
      normalMap: thread.normal,
      normalScale: new Vector2(0.9, 0.9),
      roughness: 0.42,
      metalness: 0.35,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    dye(embroidery, colors.thread);

    const object = new Group();
    const embroideryMesh = new Mesh(parts.threadShape, embroidery);
    embroideryMesh.position.y = 0.002;
    for (const mesh of [new Mesh(parts.feltShape, cloth), new Mesh(parts.frameShape, frame), embroideryMesh]) {
      mesh.receiveShadow = true;
      object.add(mesh);
    }
    return {
      object,
      dispose: () => {
        disposeAll(cloth, frame, embroidery);
        leaveParts(renderer, parts);
      },
    };
  };

/** The vine around the border in whole repeats, and a suit in every corner. */
function embroideryGeometry(): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const contour = roundedContour(
    { halfW: TABLE.halfW - VINE_INSET, halfD: TABLE.halfD - VINE_INSET, corner: TABLE.corner - VINE_INSET + 0.35, centerZ: TABLE.centerZ },
    10,
    0.6,
  );
  const total = contour[contour.length - 1].s;
  const { rect, aspect } = EMBROIDERY.vine;
  const repeats = Math.round(total / (VINE_WIDTH * aspect));
  const repeat = total / repeats;
  const steps = 12;
  // Every repeat is a strip of its own: the texture is an atlas and cannot wrap.
  for (let i = 0; i < repeats; i++) {
    for (let j = 0; j <= steps; j++) {
      const p = pointAt(contour, (i + j / steps) * repeat);
      const u = rect.u0 + (rect.u1 - rect.u0) * (j / steps);
      const base = position.length / 3;
      for (const [side, v] of [[-0.5, rect.v1], [0.5, rect.v0]] as const) {
        position.push(p.x + p.nx * side * VINE_WIDTH, 0, p.z + p.nz * side * VINE_WIDTH);
        uv.push(u, v);
      }
      if (j > 0) index.push(base - 2, base - 1, base, base, base - 1, base + 1);
    }
  }
  const corner = { x: TABLE.halfW - VINE_INSET - 1.12, z: TABLE.halfD - VINE_INSET - 1.08 };
  const motifs: [AtlasRect, number, number][] = [
    [EMBROIDERY.coins, -1, -1],
    [EMBROIDERY.cups, 1, -1],
    [EMBROIDERY.swords, -1, 1],
    [EMBROIDERY.clubs, 1, 1],
  ];
  for (const [at, sx, sz] of motifs) {
    const base = position.length / 3;
    for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
      position.push(sx * corner.x + dx * MOTIF_SIZE, 0, TABLE.centerZ + sz * corner.z + dz * MOTIF_SIZE);
      uv.push(dx < 0 ? at.u0 : at.u1, dz < 0 ? at.v1 : at.v0);
    }
    index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('normal', new Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(index);
  return geometry;
}

function pointAt(contour: ContourPoint[], s: number): ContourPoint {
  let i = 1;
  while (i < contour.length - 1 && contour[i].s < s) i++;
  const a = contour[i - 1];
  const b = contour[i];
  const t = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s)));
  const mix = (p: number, q: number) => p + (q - p) * t;
  const nx = mix(a.nx, b.nx);
  const nz = mix(a.nz, b.nz);
  const length = Math.hypot(nx, nz);
  return { x: mix(a.x, b.x), z: mix(a.z, b.z), nx: nx / length, nz: nz / length, s, turn: mix(a.turn, b.turn) };
}

function scaleUv(geometry: BufferGeometry, u: number, v: number): void {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}
