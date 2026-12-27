// The square as a stage set: painted houses around a carousel and a fountain,
// a church, the town tower with its clock, a cafe under a striped awning, all
// under the last pink light of a feast day. Metres; the viewer's eye is at
// (0, 1.55, 0) and looks along -z.
//
// Only a low strip of all this shows behind the table, so things are placed by
// where they appear in the picture: `u` is x / distance (the window's edge is
// near 0.57, a phone's near 0.21), `v` is height above the eye / distance (the
// top edge is near 0.16).

import {
  BufferAttribute,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  HemisphereLight,
  IcosahedronGeometry,
  MathUtils,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
  type ColorRepresentation,
  type Material,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type WebGLRenderer,
} from 'three';
import { SetBuilder, disposeGeometries } from './kit/SetBuilder';
import { SetMaterials } from './kit/setMaterials';
import { lathe, releaseSetPieces, ringShape, unitBall, unitBox, unitTube, wallWithOpenings } from './kit/setPieces';
import { shaderTexture } from './kit/shaderTexture';
import { between, pick, seeded, type Random } from './kit/random';
import type { SetLamp, StageSet } from './kit/set';
import type { Pace } from './kit/pace';
import { cordAt } from './kit/festoon';
import { HAZE, hazeIn, PIAZZA_CAROUSEL, PIAZZA_EYE, PIAZZA_STRINGS } from './piazzaStrings';

type Layer = 'far' | 'near';
type Builder = SetBuilder<Layer>;
type Vec3 = [number, number, number];

interface Kit {
  build: Builder;
  random: Random;
  plaster: MeshStandardMaterial;
  matte: MeshStandardMaterial;
  gloss: MeshStandardMaterial;
  metal: MeshStandardMaterial;
  /** Lit panes and doorways. */
  warm: MeshBasicMaterial;
  bulb: MeshBasicMaterial;
}

/** For leaves, blossoms and horses, which come by the hundred: 80 triangles are enough out of focus. */
const PEBBLE = new IcosahedronGeometry(1, 1);

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);

/** Builds a group of parts around its own origin, turned about the vertical. */
function placed(build: Builder, at: Vec3, yaw: number, make: () => void): void {
  build.origin.compose(new Vector3(...at), new Quaternion().setFromAxisAngle(UP, yaw), ONE);
  make();
  build.origin.identity();
}

/** Shade on the ground under a thing; out of focus a dark disc is all it takes. */
function shade({ build, matte }: Kit, layer: Layer, x: number, z: number, radius: number): void {
  build.add(layer, matte, unitTube(), { at: [x, 0.004, z], scale: [radius, 0.008, radius * 0.8], tint: 0x5c3a30 });
}

const LAMPLIGHT = 0xffc07a;
const CREAM = 0xf3e2c4;
const ROOF = 0xb8603c;
const SHUTTER_GREENS = [0x2f6b4a, 0x3b7a56, 0x2c5f52];
const FLOWERS = [0xe0364e, 0xf06a8a, 0xf6f0e6, 0xf09030];

export async function piazzaSet(renderer: WebGLRenderer, pace: Pace): Promise<StageSet> {
  const set = new Scene();
  const build: Builder = new SetBuilder<Layer>();
  const materials = new SetMaterials(renderer);
  const random = seeded(1903);
  const lamps: SetLamp[] = [];

  const kit: Kit = {
    build,
    random,
    plaster: materials.plaster(),
    matte: materials.matte(0.85),
    gloss: materials.standard({ roughness: 0.22 }),
    metal: materials.metal(0.3),
    warm: materials.glow(0xffb05c, 1.7),
    bulb: materials.glow(0xffcb8a, 12),
  };
  await pace.turn();
  const sky = shaderTexture(renderer, { width: 1024, height: 512, glsl: SKY, repeat: false });
  const stones = shaderTexture(renderer, { width: 512, height: 512, glsl: PAVING });
  stones.repeat.setScalar(12);
  const paving = materials.standard({ map: stones, roughness: 0.55 });
  await pace.turn();

  const light = (at: Vec3, intensity: number, color: ColorRepresentation = LAMPLIGHT) => {
    const point = new PointLight(color, intensity, 0, 2);
    point.position.set(...at);
    set.add(point);
  };

  // -- sky, hills, ground ----------------------------------------------------

  // evening haze: what is far away turns pale and rosy
  set.fog = new Fog(0xb48cb0, 24, 150);
  const heaven = materials.glow(0xffffff, 1, sky);
  heaven.fog = false;
  build.add('far', heaven, new PlaneGeometry(130, 65), { at: [0, PIAZZA_EYE + 12, -76] });
  for (const [x, y, w, color] of [[-13, -12.6, 1.7, 0xa87e94], [15, -13.2, 1.9, 0x9a7690], [2, -14.4, 1.6, 0xb88896]] as const) {
    build.add('far', materials.glow(color, 0.62), new SphereGeometry(16, 28, 16), { at: [x, y, -70], scale: [w, 1, 0.2] });
  }
  countryside(kit);
  build.add('far', paving, square(), {});
  // A veil before all that is far away, densest behind the opponent's head: there the feast is only a glow
  const picture = renderer.getDrawingBufferSize(new Vector2());
  const sheet = VEIL.glsl(hazeIn(picture.x / picture.y));
  const veil = materials.glow(HAZE, VEIL.strength, shaderTexture(renderer, { width: 256, height: 128, glsl: sheet, repeat: false }));
  veil.transparent = true;
  veil.depthWrite = false;
  veil.fog = false;
  build.add('far', veil, new PlaneGeometry(VEIL.width, VEIL.height), { at: [0, PIAZZA_EYE + VEIL.v * 16.4, -16.4] });

  // -- the houses around the square ------------------------------------------

  const row: HouseSpec[] = [
    { u: 0.262, z: -50, yaw: -0.12, width: 6.6, floors: 2, color: 0xf4b4ac, arches: 3 },
    { u: 0.4, z: -42, yaw: -0.5, width: 9, floors: 2.6, color: 0xf6d684 },
    { u: -0.3, z: -50, yaw: 0.1, width: 7, floors: 2.1, color: 0xf6d07a },
    { u: -0.43, z: -40, yaw: 0.45, width: 9.6, floors: 2.7, color: 0xee9c80, arches: 3 },
    { u: -0.61, z: -29, yaw: 0.7, width: 10, floors: 3, color: 0xf6ccb8, arches: 3 },
    { u: -0.86, z: -20, yaw: 0.9, width: 10, floors: 3, color: 0xf4c070 },
  ];
  // open in the middle: the sky must show behind the opponent's head
  for (const spec of row) {
    house(kit, 'far', spec);
    await pace.turn();
  }
  church(kit, -0.158 * 52, -52);
  tower(kit, 0.151 * 47, -47);
  await pace.turn();

  // -- the feast in the square -----------------------------------------------

  const merry = PIAZZA_CAROUSEL.at;
  carousel(kit);
  light([merry[0], 2.5, merry[2] + 1.2], 26);
  light([merry[0], 1.2, merry[2] + 3.6], 10);
  await pace.turn();
  fountain(kit, [0.2 * 25, 0, -25]);
  light([0.2 * 25, 3.2, -22], 12, 0xffe2b8);
  trodden(kit);
  await pace.turn();
  strollers(kit);
  await pace.turn();
  light([-0.45 * 36, 2.2, -34], 30);
  light([0.27 * 47, 2, -45], 26);
  light([-0.01 * 60, 2.4, -58], 30);

  cords(kit);

  // the garland's light on the ground and the people
  for (const side of [-1, 1]) {
    light([side * 2.6, 3.4, -17], 14, 0xffb060);
    light([side * 6, 3, -16.5], 12, 0xffb060);
  }

  // -- the cafe on the right, the balloon seller on the left -----------------

  await pace.turn();
  cafe(kit);
  await pace.turn();
  for (const [x, z] of [[4.05, -10.4], [6.1, -9.6]] as const) {
    cafeTable(kit, x, z);
    lamps.push({ at: new Vector3(x, 0.83, z), layer: 1, color: 0xffb060, size: 0.9, live: 'candle' });
  }
  light([5.6, 1.9, -10.2], 8);
  light([8.4, 1.9, -10], 7);
  await pace.turn();
  balloonSeller(kit, [-0.545 * 13, 0, -13]);
  await pace.turn();
  oleander(kit, 'near', [-0.68 * 10.5, 0, -10.5], 1.15);
  oleander(kit, 'near', [0.335 * 12.5, 0, -12.5], 0.82);
  light([-5.2, 2.6, -9], 26, 0xffd0a0);
  await pace.turn();

  // -- light: a low sun from the left, the pink sky everywhere else ----------

  set.add(new HemisphereLight(0xb0a0f0, 0xc08884, 1.15));
  const sun = new DirectionalLight(0xffac80, 1.25);
  sun.position.set(-22, 14, 8);
  sun.target.position.set(4, 0, -36);
  set.add(sun, sun.target);

  const layers = [await build.build('far', pace), await build.build('near', pace)];
  releaseSetPieces();
  await pace.turn();
  return {
    scene: set,
    eye: PIAZZA_EYE,
    layers: layers.map((group) => [group]),
    lamps,
    dispose() {
      layers.forEach(disposeGeometries);
      materials.dispose();
      stones.dispose();
    },
  };
}

/** Beyond the last houses: a farm among cypresses, small and blue with distance. */
function countryside({ build, matte, warm, random }: Kit): void {
  for (const [x, z, size] of [[-2.6, -66, 1], [4.4, -69, 0.8]] as const) {
    build.add('far', matte, unitBox(), { at: [x, 1.5 * size, z], scale: [3.4 * size, 1.7 * size, 2], tint: 0xf2d2a4 });
    build.add('far', matte, new CylinderGeometry(1, 1.35, 1, 4, 1, false, Math.PI / 4), { at: [x, 2.6 * size, z], scale: [2 * size, 0.6 * size, 1.4], tint: ROOF });
    for (const dx of [-0.8, 0.8]) build.add('far', warm, unitBox(), { at: [x + dx * size, 1.6 * size, z + 1.02], scale: [0.7 * size, 0.8 * size, 0.05] });
  }
  for (const [x, h] of [[-6.6, 4.2], [-5.4, 5.2], [0.6, 4.4], [1.6, 3.6], [6.6, 5], [7.8, 3.8]] as const) {
    build.add('far', matte, lathe([[0, 0], [0.42, 0.06], [0.5, 0.3], [0.34, 0.7], [0, 1]], 12), { at: [x, 0, -64 - 2 * random()], scale: [1.3, h, 1.3], tint: 0x4a6a58 });
  }
}

/** The ground, falling into shade towards the viewer: the picture's lower edge must not show beside the table. */
function square(): PlaneGeometry {
  const ground = new PlaneGeometry(90, 90, 1, 90);
  ground.rotateX(-Math.PI / 2).translate(0, 0, -36);
  const position = ground.getAttribute('position');
  const color = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) color.fill(0.06 + 0.94 * MathUtils.smoothstep(-position.getZ(i), 4.5, 21), i * 3, i * 3 + 3);
  ground.setAttribute('color', new BufferAttribute(color, 3));
  return ground;
}

/** Peach at the roofs, rose, then lilac, with a few long clouds that still catch the sun. */
const SKY = /* glsl */ `
  vec4 texel(vec2 uv) {
    // the plane is 65 m high, 76 m away, and its middle is 12 m above the eye
    float v = ((uv.y - 0.5) * 65.0 + 12.0) / 76.0, u = (uv.x - 0.5) * 130.0 / 76.0;
    float glow = exp(-dot(vec2(u - 0.02, v) / vec2(0.34, 0.09), vec2(u - 0.02, v) / vec2(0.34, 0.09)));
    vec3 c = mix(vec3(0.8, 0.4, 0.21), vec3(0.72, 0.33, 0.36), smoothstep(0.0, 0.07, v));
    c = mix(c, vec3(0.4, 0.27, 0.58), smoothstep(0.05, 0.16, v));
    c = mix(c, vec3(0.12, 0.12, 0.32), smoothstep(0.16, 0.4, v));
    c += vec3(0.16, 0.1, 0.03) * glow;
    vec2 p = vec2(uv.x * 9.0, v * 46.0 + 0.8 * fbm(uv * vec2(5.0, 9.0), vec2(5.0, 9.0), 2));
    float cloud = smoothstep(0.52, 0.8, fbm(p, vec2(9.0, 64.0), 5)) * smoothstep(0.02, 0.07, v) * smoothstep(0.3, 0.16, v);
    c = mix(c, vec3(0.9, 0.42, 0.32), cloud * 0.6);
    return vec4(c, 1.0);
  }`;

/** Haze in the middle of the picture, as a sheet that hangs in front of the strings; `v` as for all places here. */
const VEIL = {
  strength: 0.62,
  width: 13,
  height: 9,
  v: 0.06,
  glsl: (density: number) => /* glsl */ `
  vec4 texel(vec2 uv) {
    vec2 p = (uv - 0.5) * 2.0;
    float d = length(p);
    return vec4(1.0, 1.0, 1.0, ${density.toFixed(3)} * smoothstep(1.0, 0.15, d));
  }`,
};

/** Large worn slabs with pale bands, as squares are paved in Tuscany. */
const PAVING = /* glsl */ `
  vec4 texel(vec2 uv) {
    vec2 p = uv * vec2(6.0, 8.0);
    p.x += 0.5 * mod(floor(p.y), 2.0);
    vec2 id = vec2(mod(floor(p.x), 6.0), floor(p.y)), f = fract(p);
    float joint = smoothstep(0.0, 0.07, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    vec3 c = mix(vec3(0.52, 0.41, 0.36), vec3(0.66, 0.53, 0.46), hash12(id + 2.0));
    float band = step(0.86, uv.x) + step(0.88, uv.y);
    c = mix(c, vec3(0.86, 0.7, 0.52), min(1.0, band) * 0.7);
    return vec4(mix(vec3(0.32, 0.23, 0.2), c, joint) * (0.75 + 0.5 * fbm(uv * 8.0, vec2(8.0), 4)), 1.0);
  }`;

// ---------------------------------------------------------------------------
// Houses
// ---------------------------------------------------------------------------

interface HouseSpec {
  u: number;
  z: number;
  yaw: number;
  width: number;
  /** Storeys above the ground floor's 3.4 m, 3.1 m each; fractions make the eaves uneven. */
  floors: number;
  color: ColorRepresentation;
  /** An arcade of so many arches on the ground floor. */
  arches?: number;
}

const GROUND = 3.4;
const STOREY = 3.1;

function house(kit: Kit, layer: Layer, spec: HouseSpec): void {
  const { build, random, plaster, matte, warm } = kit;
  const { width, floors, color, arches = 0 } = spec;
  const height = GROUND + STOREY * (floors - 1);
  placed(build, [spec.u * -spec.z, 0, spec.z], spec.yaw, () => {
    const depth = 7;
    if (arches) {
      const pitch = width / arches;
      const openings = Array.from({ length: arches }, (_, i) => ({ x: (i + 0.5) * pitch - width / 2, y: 0, halfW: pitch * 0.36, spring: GROUND - 0.5 - pitch * 0.36 }));
      build.add(layer, plaster, wallWithOpenings(-width / 2, width / 2, 0, GROUND, 0.5, openings), { tint: color });
      build.add(layer, plaster, unitBox(), { at: [0, GROUND / 2, -2.6], scale: [width, GROUND, 0.2], tint: 0xb07a54 });
      for (const [i, o] of openings.entries()) {
        if (i % 2 === 0) build.add(layer, warm, unitBox(), { at: [o.x, 1.25, -2.45], scale: [1.3, 2.3, 0.06], tint: 0xffe0b0 });
      }
      build.add(layer, plaster, unitBox(), { at: [0, GROUND + (height - GROUND) / 2, -depth / 2], scale: [width, height - GROUND, depth], tint: color });
    } else {
      build.add(layer, plaster, unitBox(), { at: [0, height / 2, -depth / 2], scale: [width, height, depth], tint: color });
      const door = between(random, -0.3, 0.3) * width;
      build.add(layer, warm, unitBox(), { at: [door, 1.2, 0], scale: [1.4, 2.4, 0.08], tint: 0xffd8a0 });
      awning(kit, layer, [door, 2.5, 0], 2.6, 1.1, 6, [pick(random, [0xd8483a, 0x2f7a5a, 0xe09030]), CREAM]);
    }
    // string course and eaves
    build.add(layer, matte, unitBox(), { at: [0, GROUND + 0.05, 0.05], scale: [width + 0.1, 0.2, 0.2], tint: CREAM });
    build.add(layer, matte, unitBox(), { at: [0, height - 0.12, 0.12], scale: [width + 0.2, 0.24, 0.35], tint: CREAM });
    roof(kit, layer, width, height, depth);

    const columns = Math.max(2, Math.round(width / 2.9));
    const lit = Math.floor(random() * columns);
    for (let floor = 0; floor < Math.floor(floors - 0.4); floor++) {
      for (let i = 0; i < columns; i++) {
        const x = ((i + 0.5) / columns - 0.5) * width;
        window(kit, layer, x, GROUND + 0.75 + floor * STOREY, floor === 0 ? i === lit : random() < 0.3, pick(random, SHUTTER_GREENS));
      }
    }
  });
}

/** Terracotta tiles: a low slope towards the square, with a dark line under the eaves. */
function roof({ build, matte }: Kit, layer: Layer, width: number, height: number, depth: number): void {
  build.add(layer, matte, unitBox(), { at: [0, height + 0.5, -1.2], turn: [0.3, 0, 0], scale: [width + 0.9, 0.2, 3.8], tint: ROOF });
  build.add(layer, matte, unitBox(), { at: [0, height + 0.5, 2.4 - depth], turn: [-0.3, 0, 0], scale: [width + 0.9, 0.2, 3.8], tint: ROOF });
  for (let x = -width / 2; x < width / 2; x += 0.62) {
    build.add(layer, matte, unitTube(), { at: [x + 0.3, height + 0.62, -1.2], turn: [Math.PI / 2 + 0.3, 0, 0], scale: [0.14, 3.8, 0.1], tint: 0xd07c50 });
  }
}

/** A tall window with open shutters and a box of geraniums; the sill is at `y`. */
function window({ build, random, matte, gloss, warm }: Kit, layer: Layer, x: number, y: number, lit: boolean, green: ColorRepresentation): void {
  const w = 1.05;
  const h = 1.75;
  build.add(layer, matte, unitBox(), { at: [x, y + h / 2 + 0.03, 0.02], scale: [w + 0.3, h + 0.3, 0.1], tint: CREAM });
  if (lit) build.add(layer, warm, unitBox(), { at: [x, y + h / 2, 0.06], scale: [w, h, 0.06] });
  else build.add(layer, gloss, unitBox(), { at: [x, y + h / 2, 0.06], scale: [w, h, 0.06], tint: 0x4a4a68 });
  build.add(layer, matte, unitBox(), { at: [x, y + h / 2, 0.1], scale: [0.07, h, 0.05], tint: CREAM });
  build.add(layer, matte, unitBox(), { at: [x, y + h * 0.62, 0.1], scale: [w, 0.06, 0.05], tint: CREAM });
  for (const side of [-1, 1]) {
    build.add(layer, matte, unitBox(), { at: [x + side * (w / 2 + 0.33), y + h / 2, 0.16], turn: [0, side * -0.35, 0], scale: [0.62, h + 0.08, 0.07], tint: green });
  }
  if (random() < 0.6) {
    const bloom = pick(random, FLOWERS);
    build.add(layer, matte, unitBox(), { at: [x, y - 0.12, 0.28], scale: [w + 0.2, 0.2, 0.26], tint: 0xb5623c });
    for (let i = 0; i < 6; i++) {
      const at: Vec3 = [x + (i / 5 - 0.5) * w * 1.05, y + between(random, 0.02, 0.2), 0.32 + between(random, -0.05, 0.1)];
      build.add(layer, matte, PEBBLE, { at, scale: between(random, 0.12, 0.17), tint: i % 3 === 1 ? 0x3c7a3c : bloom });
    }
  }
}

/** Striped canvas sloping down from a wall at `at`, with a scalloped edge. */
function awning({ build, matte }: Kit, layer: Layer, at: Vec3, width: number, reach: number, stripes: number, colors: readonly ColorRepresentation[]): void {
  const stripe = width / stripes;
  const drop = reach * 0.42;
  const slope = Math.atan2(drop, reach);
  for (let i = 0; i < stripes; i++) {
    const x = at[0] + (i + 0.5) * stripe - width / 2;
    const tint = colors[i % colors.length];
    build.add(layer, matte, unitBox(), { at: [x, at[1] - drop / 2, at[2] + reach / 2], turn: [slope, 0, 0], scale: [stripe, 0.03, Math.hypot(reach, drop)], tint });
    build.add(layer, matte, new CylinderGeometry(stripe / 2, stripe / 2, 0.03, 14, 1, false, -Math.PI / 2, Math.PI), {
      at: [x, at[1] - drop - 0.1, at[2] + reach], turn: [Math.PI / 2, 0, 0], tint,
    });
    build.add(layer, matte, unitBox(), { at: [x, at[1] - drop - 0.05, at[2] + reach], scale: [stripe, 0.14, 0.03], tint });
  }
}

/** Banded marble, a rose window and a lit portal under a gable. */
function church({ build, plaster, matte, warm, gloss }: Kit, x: number, z: number): void {
  placed(build, [x, 0, z], 0.06, () => {
    const half = 4.3;
    const eaves = 6.1;
    const top = 8.6;
    const gable = new Shape();
    gable.moveTo(-half, 0);
    gable.lineTo(half, 0);
    gable.lineTo(half, eaves);
    gable.lineTo(0, top);
    gable.lineTo(-half, eaves);
    build.add('far', plaster, new ShapeGeometry(gable), { tint: 0xfff0e0 });
    build.add('far', plaster, unitBox(), { at: [0, eaves / 2, -5], scale: [half * 2 - 0.2, eaves, 9.8], tint: 0xe0b89c });
    for (let y = 0.7; y < eaves; y += 1.3) build.add('far', matte, unitBox(), { at: [0, y, 0.02], scale: [half * 2, 0.42, 0.06], tint: 0xeab0a8 });
    const slope = Math.atan2(top - eaves, half);
    for (const side of [-1, 1]) {
      build.add('far', matte, unitBox(), { at: [side * half * 0.5, (eaves + top) / 2 + 0.12, 0.1], turn: [0, 0, -side * slope], scale: [Math.hypot(half, top - eaves) + 0.5, 0.3, 0.5], tint: CREAM });
      build.add('far', matte, unitBox(), { at: [side * (half - 0.25), eaves / 2, 0.1], scale: [0.6, eaves, 0.3], tint: CREAM });
    }
    // rose window
    build.add('far', matte, ringShape(1.05, 0.2), { at: [0, 5.6, 0.12], tint: CREAM });
    build.add('far', warm, new CylinderGeometry(1, 1, 0.05, 28), { at: [0, 5.6, 0.08], turn: [Math.PI / 2, 0, 0], tint: 0xffc890 });
    for (let i = 0; i < 4; i++) build.add('far', matte, unitBox(), { at: [0, 5.6, 0.16], turn: [0, 0, (i * Math.PI) / 4], scale: [2, 0.12, 0.06], tint: 0xa86a58 });
    // portal
    build.add('far', matte, unitBox(), { at: [0, 1.7, 0.1], scale: [2.5, 3.4, 0.2], tint: CREAM });
    build.add('far', warm, unitBox(), { at: [0, 1.4, 0.2], scale: [1.5, 2.8, 0.06], tint: 0xffd8a0 });
    build.add('far', gloss, unitBall(), { at: [0, top + 0.45, 0], scale: 0.2, tint: 0xe0a848 });
  });
}

/** The town tower: a clock below, a lit belfry above, a pointed roof. */
function tower({ build, plaster, matte, warm, metal }: Kit, x: number, z: number): void {
  placed(build, [x, 0, z], -0.16, () => {
    const w = 2.9;
    const shaft = 6.2;
    build.add('far', plaster, unitBox(), { at: [0, shaft / 2, -w / 2], scale: [w, shaft, w], tint: 0xd99a6a });
    for (const side of [-1, 1]) build.add('far', matte, unitBox(), { at: [side * (w / 2 - 0.14), shaft / 2, 0.02], scale: [0.36, shaft, 0.12], tint: 0xf0d4ac });
    build.add('far', matte, unitBox(), { at: [0, shaft, -w / 2], scale: [w + 0.5, 0.3, w + 0.5], tint: CREAM });
    // the clock, lit from behind
    build.add('far', warm, new CylinderGeometry(1.02, 1.02, 0.1, 32), { at: [0, shaft - 1.5, 0.1], turn: [Math.PI / 2, 0, 0], tint: 0xffe8c0 });
    build.add('far', metal, ringShape(1.06, 0.13), { at: [0, shaft - 1.5, 0.14], tint: 0x8a5a2c });
    for (const [angle, length, thick] of [[-0.5, 0.62, 0.15], [1.05, 0.84, 0.1]] as const) {
      build.add('far', matte, unitBox(), {
        at: [Math.sin(angle) * length * 0.45, shaft - 1.5 + Math.cos(angle) * length * 0.45, 0.18], turn: [0, 0, -angle], scale: [thick, length, 0.04], tint: 0x40241c,
      });
    }
    // belfry: four piers around the light
    const base = shaft + 0.15;
    const open = 1.75;
    for (const [px, pz] of [[-1, 0], [1, 0], [-1, -1], [1, -1]] as const) {
      build.add('far', plaster, unitBox(), { at: [px * (w / 2 - 0.4), base + open / 2, pz * (w - 0.8) - 0.4], scale: [0.55, open, 0.55], tint: 0xd99a6a });
    }
    build.add('far', warm, unitBox(), { at: [0, base + open / 2, -w + 0.4], scale: [w - 1, open, 0.1], tint: 0xffc080 });
    build.add('far', metal, lathe([[0.55, 0], [0.42, 0.18], [0.32, 0.6], [0.12, 0.82], [0, 0.85]], 18), { at: [0, base + 0.55, -w / 2], tint: 0xb8803a });
    build.add('far', matte, unitBox(), { at: [0, base + open + 0.15, -w / 2], scale: [w + 0.35, 0.3, w + 0.35], tint: CREAM });
    build.add('far', matte, new ConeGeometry(w * 0.78, 1.5, 4, 1, false, Math.PI / 4), { at: [0, base + open + 1.05, -w / 2], tint: ROOF });
  });
}

// ---------------------------------------------------------------------------
// In the square
// ---------------------------------------------------------------------------

const PARTY = [0xe2483c, 0xf0b43c, 0x3f9a8a, 0x4a78c0, 0xee7f96, 0x8a5aa8];

/** A carousel with horses under a striped canopy; the lamps along its floor are live and go round. */
function carousel(kit: Kit): void {
  const { build, matte, gloss, metal, warm } = kit;
  const { radius, rim } = PIAZZA_CAROUSEL;
  placed(build, PIAZZA_CAROUSEL.at, 0, () => {
    shade(kit, 'far', 0, 0.2, radius + 0.4);
    build.add('far', gloss, unitTube(), { at: [0, 0.18, 0], scale: [radius, 0.36, radius], tint: 0xc23a34 });
    build.add('far', metal, ringShape(radius, 0.06), { at: [0, 0.36, 0], turn: [Math.PI / 2, 0, 0], tint: 0xf0b850 });
    // the drum in the middle, panels alternately lit and painted
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const panel = { at: [Math.sin(a) * 0.78, 1.7, Math.cos(a) * 0.78] as Vec3, turn: [0, a, 0] as Vec3, scale: [0.46, 2.6, 0.05] as Vec3 };
      if (i % 2 === 0) build.add('far', warm, unitBox(), { ...panel, tint: 0xffdca8 });
      else build.add('far', matte, unitBox(), { ...panel, tint: PARTY[(i >> 1) % PARTY.length] });
    }
    // canopy: wedges of canvas, a valance below, a gold finial on top
    const wedges = 16;
    for (let i = 0; i < wedges; i++) {
      const tint = i % 2 ? 0xd8362e : 0xf8e8cc;
      const a = (i / wedges) * Math.PI * 2;
      const step = (Math.PI * 2) / wedges;
      build.add('far', matte, new CylinderGeometry(0.12, radius + 0.25, 1.35, 3, 3, true, a, step), { at: [0, rim + 0.68, 0], tint });
      build.add('far', matte, new CylinderGeometry(radius + 0.25, radius + 0.25, 0.42, 3, 1, true, a, step), { at: [0, rim - 0.2, 0], tint: i % 2 ? 0xf0b850 : 0xd8362e });
    }
    build.add('far', gloss, unitBall(), { at: [0, rim + 1.45, 0], scale: 0.2, tint: 0xf0b850 });
    const coats = [0xf8efe0, 0xb86a3c, 0xf4d8b8, 0x6a4a4a, 0xf8efe0, 0xd09058, 0xf4e4d0, 0x8a4a38];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const x = Math.sin(a) * 1.85;
      const z = Math.cos(a) * 1.85;
      const y = 1.25 + 0.22 * Math.sin(i * 2.4);
      build.add('far', metal, unitTube(), { at: [x, 1.7, z], scale: [0.035, 2.7, 0.035], tint: 0xf0c060 });
      horse(build, gloss, matte, [x, y, z], a + Math.PI / 2, coats[i], PARTY[i % PARTY.length]);
    }
  });
}

/** A wooden horse at full gallop, facing +x at `yaw` 0. */
function horse(build: Builder, gloss: Material, matte: Material, at: Vec3, yaw: number, coat: ColorRepresentation, saddle: ColorRepresentation): void {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const part = (material: Material, x: number, y: number, z: number, scale: Vec3, lean: number, tint: ColorRepresentation) =>
    build.add('far', material, PEBBLE, { at: [at[0] + x * cos + z * sin, at[1] + y, at[2] - x * sin + z * cos], turn: [0, yaw, lean], scale, tint });
  part(gloss, 0, 0, 0, [0.52, 0.24, 0.2], 0.05, coat);
  part(gloss, 0.48, 0.32, 0, [0.16, 0.36, 0.13], -0.5, coat);
  part(gloss, 0.72, 0.55, 0, [0.24, 0.11, 0.1], -0.5, coat);
  part(matte, 0.38, 0.44, 0, [0.09, 0.32, 0.07], -0.5, saddle);
  part(matte, 0, 0.17, 0, [0.22, 0.12, 0.22], 0, saddle);
  part(matte, -0.6, 0.05, 0, [0.24, 0.08, 0.07], 0.7, saddle);
  for (const [x, lean] of [[0.42, 0.9], [0.3, 0.35], [-0.42, -0.7], [-0.3, -0.25]] as const) {
    part(gloss, x + Math.sin(lean) * 0.2, -0.36, x > 0.35 || x < -0.35 ? 0.1 : -0.1, [0.06, 0.28, 0.06], lean, coat);
  }
}

/** The cords of everything that hangs across the square; the lights on them are live. */
function cords({ build, matte }: Kit): void {
  const steps = 14;
  for (const string of PIAZZA_STRINGS) {
    for (let i = 0; i < steps; i++) {
      const a = cordAt(string, i / steps);
      const b = cordAt(string, (i + 1) / steps);
      const middle = a.clone().add(b).multiplyScalar(0.5);
      const along = b.clone().sub(a);
      build.origin.compose(middle, new Quaternion().setFromUnitVectors(UP, along.clone().normalize()), ONE);
      build.add('far', matte, unitTube(), { scale: [0.03, along.length(), 0.03], tint: 0x4a3440 });
    }
  }
  build.origin.identity();
}

function fountain(kit: Kit, at: Vec3): void {
  const { build, matte } = kit;
  placed(build, at, 0, () => {
    shade(kit, 'far', 0, 0.2, 2.7);
    const stone = 0xd4b49c;
    build.add('far', matte, lathe([[0, 0], [2.3, 0], [2.3, 0.16], [2.0, 0.18], [2.05, 0.68], [2.2, 0.8], [1.95, 0.82], [1.85, 0.5], [0, 0.5]], 32), { tint: stone });
    build.add('far', matte, lathe([[0.42, 0.4], [0.24, 0.7], [0.22, 1.3], [0.42, 1.5], [1.15, 1.72], [1.2, 1.82], [0.9, 1.78], [0, 1.7]], 28), { tint: stone });
    build.add('far', matte, lathe([[0.2, 1.7], [0.13, 2.0], [0.16, 2.25], [0.55, 2.42], [0.58, 2.5], [0, 2.46]], 24), { tint: stone });
    // water: the pool, the veils between the bowls, the jet
    const water = 0xb8b8d4;
    build.add('far', matte, unitTube(), { at: [0, 0.66, 0], scale: [1.95, 0.02, 1.95], tint: 0x88a0b8 });
    build.add('far', matte, lathe([[1.2, 1.8], [1.32, 1.6], [1.4, 1.2], [1.44, 0.66]], 28), { tint: water });
    build.add('far', matte, lathe([[0.58, 2.48], [0.7, 2.3], [0.76, 1.8]], 24), { tint: water });
    build.add('far', matte, lathe([[0.05, 2.45], [0.06, 3.0], [0.12, 3.1], [0.2, 3.0], [0.3, 2.5]], 16), { tint: 0xffffff });
  });
}

/** Paper confetti trodden into the square: specks of colour on the ground. */
function trodden({ build, random, matte }: Kit): void {
  for (let i = 0; i < 260; i++) {
    const z = -between(random, 9, 30);
    const at: Vec3 = [between(random, -0.5, 0.5) * -z, 0.012, z];
    build.add('far', matte, unitBox(), { at, turn: [0, between(random, 0, 3), 0], scale: [0.15, 0.004, 0.2], tint: pick(random, PARTY) });
  }
}

/** People out for a walk, in their good clothes. */
function strollers(kit: Kit): void {
  const { build, random, matte } = kit;
  const coats = [0xd8483c, 0x3a6a9a, 0xe8b04a, 0x4a8a6a, 0xf0dcc0, 0x7a4a7a, 0xe07a5a, 0x40506a];
  const walker = (u: number, z: number, height: number, coat = pick(random, coats)) => {
    const x = u * -z;
    shade(kit, 'far', x, z + 0.1, 0.42);
    const size = height / 1.7;
    const lady = random() < 0.5;
    const body = lady
      ? [[0, 0], [0.42, 0.02], [0.36, 0.3], [0.17, 0.82], [0.23, 1.1], [0.16, 1.24], [0, 1.27]] as const
      : [[0, 0], [0.22, 0.02], [0.25, 0.5], [0.27, 0.62], [0.24, 0.9], [0.3, 1.12], [0.18, 1.25], [0, 1.27]] as const;
    build.add('far', matte, lathe(body, 14), { at: [x, 0, z], scale: size, tint: coat });
    for (const side of [-1, 1]) {
      build.add('far', matte, unitTube(), { at: [x + side * 0.32 * size, 0.9 * size, z + 0.04], turn: [0, 0, side * 0.32], scale: [0.065 * size, 0.55 * size, 0.065 * size], tint: coat });
    }
    // large heads, as all the figures here have
    build.add('far', matte, unitBall(), { at: [x, 1.47 * size, z], scale: 0.24 * size, tint: 0xf0b490 });
    build.add('far', matte, unitBall(), { at: [x, 1.53 * size, z - 0.05], scale: 0.25 * size, tint: pick(random, [0x4a2c24, 0x6a3a24, 0x2e2428, 0xb07a40]) });
    if (random() < 0.6) {
      build.add('far', matte, lathe([[0.38, 0], [0.38, 0.03], [0.22, 0.05], [0.2, 0.2], [0, 0.22]], 16), { at: [x, 1.6 * size, z], scale: size, tint: pick(random, [0xf4e4c0, 0xf0b85a, 0xc84038]) });
    }
  };
  for (const [u, z] of [[-0.52, -20], [-0.13, -36], [0.1, -34], [0.118, -34.4], [0.33, -30], [0.35, -30.2], [0.29, -36], [-0.235, -27], [-0.49, -20.4]] as const) {
    walker(u, z, between(random, 1.5, 1.8));
  }
  // children running ahead of them
  walker(-0.125, -22, 1.05, 0xb8705c);
  walker(0.162, -19, 1.1, 0xd8aa59);
  // what a phone shows beside the opponent, in rather quiet colours: a couple on the left, a child with balloons on the right
  walker(-0.186, -19, 1.72, 0x38878f);
  walker(-0.158, -19.3, 1.6, 0xe39d46);
  for (const [du, y, tint] of [[0.008, 1.95, 0xf27aa0], [0.032, 2.15, 0xf6b82e], [0.016, 2.4, 0x3f9ad0]] as const) {
    build.add('far', matte, unitBall(), { at: [(0.162 + du) * 19, y, -19], scale: [0.21, 0.25, 0.21], tint });
  }
}

/** The cafe: a lit front under red and white canvas, in a rose house that frames the picture on the right. */
function cafe(kit: Kit): void {
  const { build, plaster, matte, warm, random, metal } = kit;
  placed(build, [8.0, 0, -13.2], -0.1, () => {
    const width = 7.4;
    const color = 0xd9806a;
    build.add('near', plaster, unitBox(), { at: [0, 4, -2], scale: [width, 8, 4], tint: color });
    build.add('near', matte, unitBox(), { at: [0, 3.28, 0.05], scale: [width, 0.16, 0.16], tint: CREAM });
    for (const x of [-width / 2 + 0.12, width / 2 - 0.12]) build.add('near', matte, unitBox(), { at: [x, 4, 0.04], scale: [0.34, 8, 0.1], tint: CREAM });
    // shop windows and what stands in them
    for (const x of [-2.2, 0, 2.2]) {
      build.add('near', matte, unitBox(), { at: [x, 1.25, 0.04], scale: [1.86, 2.36, 0.1], tint: 0x2f5a48 });
      build.add('near', warm, unitBox(), { at: [x, 1.4, 0.08], scale: [1.56, 1.9, 0.06], tint: 0xb88a54 });
      // bottles and jars on two shelves, dark against the light
      for (const [y, high] of [[0.95, 0.44], [1.6, 0.36]] as const) {
        build.add('near', matte, unitBox(), { at: [x, y - 0.03, 0.14], scale: [1.56, 0.07, 0.1], tint: 0x5a3a28 });
        for (let i = 0; i < 6; i++) {
          const h = high * between(random, 0.6, 1);
          build.add('near', matte, unitTube(), { at: [x - 0.62 + i * 0.25, y + h / 2, 0.16], scale: [0.08, h, 0.05], tint: pick(random, [...PARTY, 0x6a3a28]) });
        }
      }
    }
    // bougainvillea climbing up the corner
    for (let i = 0; i < 90; i++) {
      const t = i / 90;
      const spread = 0.22 + 0.45 * t;
      const at: Vec3 = [0.35 - width / 2 + between(random, -spread, spread * 0.8), 0.7 + t * 4.4 + between(random, -0.2, 0.2), 0.16 + between(random, 0, 0.18)];
      build.add('near', matte, PEBBLE, { at, scale: between(random, 0.1, 0.19), tint: random() < 0.72 ? pick(random, [0xe0408a, 0xc83078, 0xf070a8]) : 0x3f7a44 });
    }
    awning(kit, 'near', [0, 3.08, 0.06], width - 0.4, 1.7, 14, [0xd4342c, 0xf8ecd8]);
    for (const side of [-1, 1]) build.add('near', metal, unitTube(), { at: [side * (width / 2 - 0.25), 1.18, 1.72], scale: [0.035, 2.36, 0.035], tint: 0xd0a060 });
    for (const x of [-2.4, 0, 2.4]) window(kit, 'near', x, 3.95, x === 0, 0x2f6b4a);
  });
}

function cafeTable(kit: Kit, x: number, z: number): void {
  const { build, matte, gloss, metal, bulb, random } = kit;
  shade(kit, 'near', x, z, 1.05);
  const top = 0.76;
  build.add('near', matte, unitTube(), { at: [x, top - 0.015, z], scale: [0.42, 0.03, 0.42], tint: 0xf6e8d0 });
  build.add('near', matte, new CylinderGeometry(0.42, 0.5, 0.3, 24, 1, true), { at: [x, top - 0.17, z], tint: 0xe05a48 });
  build.add('near', metal, unitTube(), { at: [x, top / 2 - 0.1, z], scale: [0.03, top - 0.2, 0.03], tint: 0x4a3a38 });
  // a tealight and two orange drinks
  build.add('near', bulb, unitBall(), { at: [x, top + 0.07, z], scale: 0.035 });
  for (const side of [-1, 1]) {
    build.add('near', gloss, lathe([[0.03, 0], [0.006, 0.01], [0.006, 0.08], [0.055, 0.13], [0.06, 0.2], [0.05, 0.24]], 14), { at: [x + side * 0.2, top, z + between(random, -0.05, 0.1)], tint: 0xf07820 });
    const cx = x + side * 0.72;
    build.add('near', matte, unitTube(), { at: [cx, 0.46, z], scale: [0.2, 0.05, 0.2], tint: 0x5a9a80 });
    build.add('near', matte, unitBox(), { at: [cx + side * 0.2, 0.78, z], turn: [0, 0, side * -0.1], scale: [0.04, 0.34, 0.38], tint: 0x5a9a80 });
    for (const dz of [-0.15, 0.15]) {
      for (const dx of [-0.15, 0.15]) build.add('near', matte, unitBox(), { at: [cx + dx, 0.23, z + dz], scale: [0.03, 0.46, 0.03], tint: 0x4a7a68 });
      build.add('near', matte, unitBox(), { at: [cx + side * 0.19, 0.64, z + dz], scale: [0.03, 0.4, 0.03], tint: 0x4a7a68 });
    }
  }
}

/** A man with far too many balloons. */
function balloonSeller(kit: Kit, at: Vec3): void {
  const { build, random, matte, gloss } = kit;
  placed(build, at, 0, () => {
    shade(kit, 'near', 0.05, 0.1, 0.5);
    build.add('near', matte, lathe([[0, 0], [0.3, 0.02], [0.27, 0.6], [0.2, 0.95], [0.28, 1.25], [0.2, 1.4], [0, 1.44]], 16), { tint: 0x4a90a8 });
    build.add('near', matte, unitBall(), { at: [0, 1.62, 0], scale: 0.24, tint: 0xf0b490 });
    build.add('near', matte, lathe([[0.4, 0], [0.4, 0.03], [0.23, 0.05], [0.21, 0.2], [0, 0.22]], 18), { at: [0, 1.75, 0], tint: 0xf4e4c4 });
    // an apron, and the arm that holds the strings
    build.add('near', matte, unitBox(), { at: [0.02, 0.8, 0.2], turn: [0.1, 0, 0], scale: [0.34, 0.7, 0.1], tint: 0xf8ead0 });
    build.add('near', matte, unitTube(), { at: [0.24, 1.18, 0.1], turn: [0, 0, 0.9], scale: [0.07, 0.42, 0.07], tint: 0x4a90a8 });
    build.add('near', matte, unitBall(), { at: [0.42, 1.08, 0.1], scale: 0.08, tint: 0xe0a07c });
    const colors = [0xe8382e, 0xf6b82e, 0x2f9ad0, 0xf27aa0, 0x58b070, 0xf08030, 0x9a62c0];
    for (let i = 0; i < 17; i++) {
      // a loose bunch: a sunflower spiral on a sphere above the hand
      const y = 1 - (i / 16) * 1.5;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996;
      const size = between(random, 0.24, 0.3);
      build.add('near', gloss, unitBall(), { at: [0.5 + Math.cos(a) * r * 0.72, 2.75 + y * 0.66, Math.sin(a) * r * 0.6], scale: [size, size * 1.18, size], tint: colors[i % colors.length] });
    }
    for (let i = 0; i < 4; i++) {
      build.add('near', matte, unitTube(), { at: [0.38 + i * 0.05, 1.65, 0.1], turn: [0, 0, -0.18 + i * 0.05], scale: [0.008, 1.3, 0.008], tint: 0xf0e8d8 });
    }
  });
}

/** Pink oleander in a terracotta pot. */
function oleander(kit: Kit, layer: Layer, at: Vec3, size: number): void {
  const { build, random, matte } = kit;
  shade(kit, layer, at[0], at[2], 0.5 * size);
  build.add(layer, matte, lathe([[0, 0], [0.24, 0], [0.33, 0.42], [0.37, 0.44], [0.37, 0.52], [0.3, 0.52], [0, 0.46]], 20), { at, scale: size, tint: 0xc26a42 });
  build.add(layer, matte, unitTube(), { at: [at[0], at[1] + 0.85 * size, at[2]], scale: [0.045 * size, 0.8 * size, 0.045 * size], tint: 0x6a4a34 });
  for (let i = 0; i < 70; i++) {
    const y = 1 - (i / 69) * 1.8;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    const blossom = random() < 0.4;
    build.add(layer, matte, PEBBLE, {
      at: [at[0] + Math.cos(a) * r * 0.58 * size, at[1] + (1.7 + y * 0.6) * size, at[2] + Math.sin(a) * r * 0.55 * size],
      scale: (blossom ? between(random, 0.09, 0.13) : between(random, 0.13, 0.19)) * size,
      tint: blossom ? pick(random, [0xf58aa6, 0xf8b4c4, 0xee6a8c]) : pick(random, [0x3a6a3c, 0x4a7a44, 0x2f5a3a]),
    });
  }
}
