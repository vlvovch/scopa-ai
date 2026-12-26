// What one sees from the terrace: the sky just after sunset, the sea under a
// rising moon, and a village climbing the steep coast on the right. A model,
// far smaller than life; see terrazzaView.ts for how things are placed.

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  MathUtils,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type ColorRepresentation,
  type Material,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type WebGLRenderer,
} from 'three';
import type { SetBuilder } from './kit/SetBuilder';
import type { SetMaterials } from './kit/setMaterials';
import { lathe, unitBall, unitBox, unitTube } from './kit/setPieces';
import { shaderTexture } from './kit/shaderTexture';
import { between, pick, type Random } from './kit/random';
import type { SetLamp } from './kit/set';
import type { Pace } from './kit/pace';
import { MOON, SEA_DEPTH, TERRAZZA_EYE, moonPath, onSea, seen, type Vec3 } from './terrazzaView';

export type Layer = 'far' | 'near';

/** What the parts of the terrace are built with. */
export interface Kit {
  build: SetBuilder<Layer>;
  random: Random;
  materials: SetMaterials;
  plaster: MeshStandardMaterial;
  matte: MeshStandardMaterial;
  /** Lights the set around it. */
  light(at: Vec3, intensity: number, color?: ColorRepresentation): void;
  /** Marks a lamp in the picture, so that a live glow is laid over it. */
  lamp(lamp: Omit<SetLamp, 'at'> & { at: Vec3 }): void;
}

const LAMPLIGHT = 0xffb45e;
const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);

const SKY_Z = -76;
/** Part of the view that the painted sky and sea cover: u and v from -SPAN / 2 to SPAN / 2. */
const SPAN = { u: 2, v: 0.8 } as const;

/** For lights and painted things: they are not hazed over again, and each may have a tint of its own. */
function lightThroughHaze(materials: SetMaterials, color: ColorRepresentation, strength: number): MeshBasicMaterial {
  const material = materials.glow(color, strength);
  material.fog = false;
  material.vertexColors = true;
  return material;
}

export async function coast(kit: Kit, renderer: WebGLRenderer, pace: Pace): Promise<void> {
  const { build, materials, random } = kit;
  const clear = (color: ColorRepresentation, strength: number) => lightThroughHaze(materials, color, strength);

  const painted = materials.glow(0xffffff, 1, shaderTexture(renderer, { width: 1536, height: 768, glsl: SKY_AND_SEA, repeat: false }));
  painted.fog = false;
  build.add('far', painted, new PlaneGeometry(SPAN.u * -SKY_Z, SPAN.v * -SKY_Z), { at: [0, TERRAZZA_EYE, SKY_Z] });
  await pace.turn();

  const moon = seen(MOON.u, MOON.v, -75);
  build.add('far', clear(0xfff0d2, 2.6), unitBall(), { at: moon, scale: 0.98 });
  kit.lamp({ at: moon, layer: 0, color: 0xd8c8c8, size: 1.75, live: 'lamp' });
  // the first stars: only live glints, as discs of the lens they would look like lamps
  const starlight = new Color(0xd8e4ff).multiplyScalar(2.6);
  for (let i = 0; i < 26; i++) {
    kit.lamp({ at: seen(between(random, -0.7, 0.7), between(random, 0.075, 0.22), -74), layer: 0, color: starlight, size: between(random, 0.15, 0.27), live: 'glint' });
  }
  const spark = clear(0xffffff, 3.2);
  for (let i = 0; i < 110; i++) {
    const { u, v } = moonPath(random);
    const at = onSea(u, v);
    const size = -at[2] * between(random, 0.003, 0.0055);
    build.add('far', spark, unitBox(), { at, scale: [size, size * 0.5, 0.01], tint: new Color(pick(random, [0xffc070, 0xffb464, 0xffd090])).multiplyScalar(Math.min(1, 0.2 - v * 9)) });
  }

  capes(kit, clear);
  await pace.turn();
  build.add('far', kit.matte, slope(random));
  const lit = clear(0xffa848, 10);
  const glare = clear(LAMPLIGHT, 12);
  village(kit, lit);
  await pace.turn();
  church(kit, lit);
  await pace.turn();
  roads(kit, glare);
  greenery(kit);
  await pace.turn();
  boats(kit, glare);
}

/** Peach at the horizon, rose, lilac, then the deep blue of the hour; below it the same colours again, broken by the swell. */
const SKY_AND_SEA = /* glsl */ `
  vec3 sky(float u, float v) {
    vec3 c = mix(vec3(0.9, 0.45, 0.24), vec3(0.62, 0.31, 0.32), smoothstep(0.0, 0.035, v));
    c = mix(c, vec3(0.16, 0.22, 0.45), smoothstep(0.02, 0.085, v));
    c = mix(c, vec3(0.03, 0.1, 0.32), smoothstep(0.06, 0.15, v));
    c = mix(c, vec3(0.014, 0.036, 0.15), smoothstep(0.14, 0.34, v));
    return c;
  }
  vec4 texel(vec2 uv) {
    float u = (uv.x - 0.5) * ${SPAN.u.toFixed(3)}, v = (uv.y - 0.5) * ${SPAN.v.toFixed(3)};
    float du = u - (${MOON.u.toFixed(4)});
    if (v > 0.0) {
      vec3 c = sky(u, v);
      // long thin clouds; the lower they are the more of the afterglow they still catch
      vec2 p = vec2(u * 3.4, v * 34.0 + 1.1 * fbm(vec2(u * 4.0, v * 9.0) + 40.0, vec2(256.0), 3));
      float cloud = smoothstep(0.5, 0.78, fbm(p + 20.0, vec2(256.0), 5)) * smoothstep(0.012, 0.04, v) * smoothstep(0.2, 0.09, v);
      c = mix(c, mix(vec3(0.95, 0.5, 0.32), vec3(0.34, 0.32, 0.54), smoothstep(0.03, 0.12, v)), cloud * 0.65);
      float r = length(vec2(du, v - ${MOON.v.toFixed(4)}));
      c += vec3(0.5, 0.38, 0.3) * (0.36 * exp(-r * 26.0) + 0.1 * exp(-r * 9.0));
      return vec4(c, 1.0);
    }
    float d = ${SEA_DEPTH.toFixed(2)} / max(-v, 0.001);
    vec2 world = vec2(u * d, d);
    // slow patches of wind on the water, and the swell; both fade out with distance
    float patches = fbm(world * vec2(0.05, 0.13) + 60.0, vec2(256.0), 4);
    float swell = fbm(world * vec2(0.35, 1.5) + 80.0, vec2(512.0), 4);
    float near = smoothstep(0.0, 0.2, -v);
    // a ruffled sea mirrors a broad band of the sky, less and less of it the steeper one looks down
    // low sky far out, higher and higher sky towards the shore
    vec3 mirrored = mix(0.55 * sky(u, 0.025) + 0.45 * sky(u, 0.09), 0.4 * sky(u, 0.09) + 0.6 * sky(u, 0.18), smoothstep(0.0, 0.1, -v));
    float mirror = mix(0.6, 0.2, pow(near, 0.6)) * (0.72 + 0.56 * patches) * (0.8 + 0.4 * swell);
    vec3 c = mix(vec3(0.008, 0.045, 0.115), mirrored, mirror);
    float width = 0.012 + 0.27 * -v;
    float path = exp(-du * du / (width * width)) * (0.35 + 1.1 * smoothstep(0.35, 0.72, swell));
    c += vec3(0.5, 0.29, 0.11) * path * mix(0.24, 0.14, near);
    return vec4(c, 1.0);
  }`;

// ---------------------------------------------------------------------------
// The shape of the coast
// ---------------------------------------------------------------------------

/** Values at given places, joined smoothly. */
function curve(points: readonly (readonly [number, number])[]): (x: number) => number {
  return (x) => {
    const last = points.length - 1;
    let i = 0;
    while (i < last - 1 && x > points[i + 1][0]) i++;
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    return MathUtils.lerp(y0, y1, MathUtils.smoothstep(x, x0, x1));
  };
}

/** Distance of the waterline, and the skyline above it (v), by their place in the picture. */
const waterline = curve([[0.08, 60], [0.3, 50], [0.6, 34], [1, 26]]);
const skyline = curve([[0.08, -0.058], [0.115, -0.012], [0.16, 0.024], [0.22, 0.045], [0.29, 0.092], [0.36, 0.108], [0.43, 0.152], [0.52, 0.17], [0.7, 0.23], [1, 0.25]]);
const SLOPE_DEPTH = 15;

/** A point of the hillside: `u` along the coast, `s` from the water (0) to the skyline (1). */
function hillside(u: number, s: number): Vec3 {
  const distance = waterline(u) + SLOPE_DEPTH * s;
  // a cliff at the foot, a gentler middle where people could build, crags above
  const rise = 0.09 * MathUtils.smoothstep(s, 0, 0.02) + 0.45 * s + 0.46 * s * s;
  return seen(u, MathUtils.lerp(-SEA_DEPTH / distance, skyline(u), rise), -distance);
}

function slope(random: Random): BufferGeometry {
  const across = 130;
  const up = 34;
  const phases = Array.from({ length: 6 }, () => between(random, 0, 6.28));
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const rock = new Color(0x7f7c92);
  const scrub = new Color(0x344f50);
  const terrace = new Color(0x6f7f4e);
  const tint = new Color();
  for (let i = 0; i <= across; i++) {
    const u = 0.08 + (0.92 * i) / across;
    for (let j = 0; j <= up; j++) {
      const s = j / up;
      const [x, y, z] = hillside(u, s);
      // gullies that run down to the sea, and limestone teeth along the top
      const gully = Math.sin(u * 47 + phases[0] + s * 1.5) + 0.6 * Math.sin(u * 101 + phases[1] - s * 3) + 0.35 * Math.sin(u * 211 + phases[2] + s * 9);
      const teeth = Math.abs(Math.sin(u * 63 + phases[3])) + 0.6 * Math.abs(Math.sin(u * 137 + phases[4]));
      position.push(x, y + (teeth - 0.9) * 0.95 * s ** 4 + 0.12 * gully * s, z - gully * 0.55 * Math.min(1, s * 5));
      const bare = MathUtils.smoothstep(Math.sin(s * 23 + gully * 1.6 + u * 30) + s * 1.6, 0.5, 1.8) + (s < 0.06 ? 0.7 : 0);
      tint.copy(scrub).lerp(terrace, s < 0.5 && Math.sin(s * 95 + phases[5]) > 0.2 ? 0.7 : 0).lerp(rock, Math.min(1, bare));
      color.push(tint.r, tint.g, tint.b);
      if (i > 0 && j > 0) {
        const p = i * (up + 1) + j;
        const left = p - up - 1;
        index.push(left - 1, p - 1, left, left, p - 1, p);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Far headlands, one behind the other, paler and paler: flat shapes in the haze. */
function capes({ build, random, lamp }: Kit, clear: (color: ColorRepresentation, strength: number) => MeshBasicMaterial): void {
  const ranges = [
    { z: -74, foot: -0.007, color: 0x7f79b4, strength: 0.62, u0: -0.95, u1: 0.36, top: curve([[-0.95, 0.075], [-0.6, 0.05], [-0.44, 0.042], [-0.33, 0.016], [-0.27, -0.007], [0.02, -0.007], [0.1, 0.024], [0.2, 0.05], [0.36, 0.06]]) },
    { z: -72, foot: -0.022, color: 0x4a5490, strength: 0.42, u0: -0.95, u1: -0.33, top: curve([[-0.95, 0.12], [-0.62, 0.075], [-0.5, 0.04], [-0.42, 0.01], [-0.36, -0.01], [-0.33, -0.022]]) },
  ];
  for (const { z, foot, color, strength, u0, u1, top } of ranges) {
    const steps = 90;
    const position: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = MathUtils.lerp(u0, u1, i / steps);
      const height = Math.max(0, top(u));
      const crest = top(u) + height * (0.16 * Math.sin(u * 71) + 0.1 * Math.sin(u * 163 + 1));
      position.push(...seen(u, foot, z), ...seen(u, Math.max(crest, foot), z));
      if (i > 0) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setIndex(index);
    build.add('far', clear(color, strength), geometry);
  }
  // the next village along the coast
  const lights = clear(LAMPLIGHT, 9);
  for (let i = 0; i < 26; i++) {
    const at = seen(between(random, -0.62, -0.38), between(random, -0.018, 0.0), -71.5);
    build.add('far', lights, unitBall(), { at, scale: between(random, 0.09, 0.13) });
    if (i % 3 === 0) lamp({ at, layer: 0, color: 0xffb060, size: 0.8, live: 'glint' });
  }
}

// ---------------------------------------------------------------------------
// The village
// ---------------------------------------------------------------------------

const WALLS = [0xe8e4e0, 0xe8e4e0, 0xf0ece8, 0xe0c0a4, 0xe0a890, 0xdcb070, 0xd48874, 0xe6d0c8];

/** Turns the parts built by `make` about the vertical and puts them at `at`. */
function placed({ build }: Kit, at: Vec3, yaw: number, make: () => void): void {
  build.origin.compose(new Vector3(...at), new Quaternion().setFromAxisAngle(UP, yaw), ONE);
  make();
  build.origin.identity();
}

/** The vault over the middle of the village: houses stand shoulder to shoulder there and thin out towards the edges. */
const crowding = (u: number, s: number): number =>
  MathUtils.clamp(1.25 - Math.abs(u - 0.29) * 2.3 - Math.max(0, s - 0.2) * 1.9, 0, 0.93);

function village(kit: Kit, lit: Material): void {
  const { build, random, plaster, matte } = kit;
  const dark = new Color(0x3c4464);
  for (let s = 0.035; s < 0.62; s += 0.052) {
    let u = 0.112 + s * 0.2 + between(random, 0, 0.02);
    while (u < 0.84) {
      const [x, y, z] = hillside(u, s);
      const w = between(random, 1.25, 2.1);
      const step = (w * 1.04) / -z;
      if (random() > crowding(u, s)) {
        u += step * 0.7;
        continue;
      }
      const h = between(random, 1.15, 2.1);
      const deep = 1.7;
      placed(kit, [x, y - 0.35, z], -Math.atan(u) + between(random, -0.05, 0.55), () => {
        const wall = pick(random, WALLS);
        build.add('far', plaster, unitBox(), { at: [0, h / 2, 0], scale: [w, h, deep], tint: wall });
        const roof = random();
        if (roof < 0.3) {
          // the vaulted roofs of this coast, plastered white
          build.add('far', matte, new CylinderGeometry(w * 0.46, w * 0.46, deep, 10, 1, false, 0, Math.PI), { at: [0, h - 0.02, 0], turn: [Math.PI / 2, Math.PI / 2, 0], scale: [0.55, 1, 1], tint: 0xf0e8e0 });
        } else if (roof < 0.62) {
          build.add('far', matte, new ConeGeometry(w * 0.8, 0.42, 4, 1, false, Math.PI / 4), { at: [0, h + 0.2, 0], scale: [1, 1, deep / w], tint: 0xb8623e });
        } else {
          build.add('far', plaster, unitBox(), { at: [0, h + 0.05, 0], scale: [w * 1.05, 0.12, deep * 1.05], tint: 0xf4ece2 });
        }
        const floors = h > 1.6 ? 2 : 1;
        for (let floor = 0; floor < floors; floor++) {
          for (const side of [-0.27, 0.27]) {
            const at: Vec3 = [side * w, 0.55 + floor * 0.78, deep / 2 + 0.02];
            if (random() < 0.5) build.add('far', lit, unitBox(), { at, scale: [0.24, 0.36, 0.03], tint: new Color().setScalar(between(random, 0.25, 1.1)) });
            else build.add('far', matte, unitBox(), { at, scale: [0.3, 0.48, 0.03], tint: dark });
          }
        }
      });
      if (random() < 0.24) kit.lamp({ at: [x, y + h * 0.4, z + 1], layer: 0, color: 0xffb060, size: between(random, 0.8, 1), live: 'glint' });
      u += step;
    }
  }
  // the glow of lanes and little squares between the houses
  for (const [u, s, strength] of [[0.225, 0.08, 7], [0.33, 0.12, 9], [0.27, 0.3, 7], [0.42, 0.2, 9], [0.56, 0.16, 7]] as const) {
    const [x, y, z] = hillside(u, s);
    kit.light([x, y + 1.7, z + 2.6], strength, 0xffa858);
  }
}

/** The church by the water, with its dome of green and yellow tiles. */
function church(kit: Kit, lit: Material): void {
  const { build, plaster, matte } = kit;
  const [x, y, z] = hillside(0.186, 0.06);
  const cream = 0xfff2dc;
  placed(kit, [x, y - 0.2, z + 1.6], 0.12, () => {
    build.add('far', plaster, unitBox(), { at: [0, 1.1, 0], scale: [3.4, 2.2, 3], tint: cream });
    build.add('far', plaster, unitTube(), { at: [0, 2.6, 0], scale: [1.5, 0.9, 1.5], tint: cream });
    const tiles = [0x2f8f72, 0xf0c23c, 0x2f8f72, 0x2a6fae, 0xf0c23c, 0x2f8f72];
    tiles.forEach((tint, i) => {
      const a = (i / tiles.length) * (Math.PI / 2);
      build.add('far', matte, new SphereGeometry(1.62, 24, 3, 0, Math.PI * 2, a, Math.PI / 2 / tiles.length), { at: [0, 3.05, 0], scale: [1, 1.12, 1], tint });
    });
    build.add('far', plaster, unitTube(), { at: [0, 5.1, 0], scale: [0.28, 0.7, 0.28], tint: cream });
    build.add('far', matte, new ConeGeometry(0.34, 0.5, 10), { at: [0, 5.65, 0], tint: 0xf0c23c });
    build.add('far', lit, unitBox(), { at: [0, 0.75, 1.52], scale: [0.5, 1.0, 0.04], tint: 0x5a5040 });
    // the bell tower stands apart, open and lit at the top
    build.add('far', plaster, unitBox(), { at: [2.9, 2.2, 0.4], scale: [1.15, 4.4, 1.15], tint: cream });
    build.add('far', lit, unitBox(), { at: [2.9, 4.0, 0.99], scale: [0.5, 0.75, 0.04], tint: 0x8a7a60 });
    build.add('far', matte, new ConeGeometry(0.85, 0.9, 4, 1, false, Math.PI / 4), { at: [2.9, 4.85, 0.4], tint: 0x2f8f72 });
  });
  kit.light([x - 2.2, y + 3.4, z + 5], 11, 0xffc48c);
}

/** Lamps along the coast road and the lane that climbs from it, and their long reflections in the water. */
function roads(kit: Kit, glare: Material): void {
  const { build, random } = kit;
  const shine = lightThroughHaze(kit.materials, 0xff9c48, 3.4);
  const lampAt = (u: number, s: number) => {
    const [x, y, z] = hillside(u, s);
    const at: Vec3 = [x, y + 0.9, z + 1.5];
    build.add('far', glare, unitBall(), { at, scale: 0.105 });
    kit.lamp({ at, layer: 0, color: 0xffb060, size: 0.95, live: 'glint' });
  };
  for (let i = 0; i < 17; i++) lampAt(0.108 + i * 0.043 + between(random, -0.004, 0.004), 0.05 + 0.03 * Math.sin(i * 0.9));
  for (let i = 0; i < 9; i++) lampAt(0.3 + 0.05 * Math.sin(i * 1.35), 0.17 + i * 0.05);
  for (let i = 0; i < 10; i++) lampAt(0.42 + i * 0.045, 0.5 + 0.02 * i);
  for (let i = 0; i < 15; i++) {
    const u = 0.105 + i * 0.036 + between(random, -0.014, 0.014);
    reflection(kit, shine, u, -SEA_DEPTH / waterline(u) - 0.003, between(random, 0.025, 0.07), between(random, 0.3, 0.75));
  }
}

/** A lamp drawn out by the swell into a long, broken streak below (u, v). */
function reflection({ build, random }: Kit, shine: Material, u: number, v: number, length: number, strength: number): void {
  const pieces = Math.ceil(length / 0.007);
  for (let k = 0; k < pieces; k++) {
    const t = (k + 0.5) / pieces;
    const at = onSea(u + between(random, -0.002, 0.002) * (1 + 2 * t), v - length * t);
    const width = between(random, 0.35, 1) * 0.007;
    build.add('far', shine, unitBox(), { at, scale: [-at[2] * width, -at[2] * 0.0035, 0.01], tint: new Color().setScalar(strength * (1 - t) * between(random, 0.5, 1)) });
  }
}

/** Cypresses, umbrella pines and lemon gardens between the houses. */
function greenery({ build, random, matte }: Kit): void {
  const greens = [0x35513c, 0x2c4636, 0x48603c, 0x56703e];
  for (let i = 0; i < 170; i++) {
    const u = between(random, 0.11, 0.85);
    const s = between(random, 0.03, 0.8);
    const [x, y, z] = hillside(u, s);
    const size = between(random, 0.4, 0.85);
    if (random() < 0.3) build.add('far', matte, new ConeGeometry(0.28, 1.9, 7), { at: [x, y + 0.8, z + 0.4], scale: size * 1.3, tint: greens[0] });
    else build.add('far', matte, unitBall(), { at: [x, y + 0.15, z + 0.4], scale: [size, size * 0.7, size], tint: pick(random, greens) });
  }
}

/** Fishing boats out with their lamps, and one under a pale lateen sail. */
function boats(kit: Kit, glare: Material): void {
  const { build, random, matte, lamp, materials } = kit;
  const shine = lightThroughHaze(materials, 0xffa858, 3.4);
  for (const [u, v, size] of [[-0.31, -0.062, 1], [-0.245, -0.105, 0.8], [-0.095, -0.07, 0.9], [-0.42, -0.088, 0.9], [0.075, -0.096, 0.8], [-0.52, -0.075, 1]] as const) {
    const [x, y, z] = onSea(u, v);
    build.add('far', matte, unitBall(), { at: [x, y + 0.12, z], scale: [1.15 * size, 0.24, 0.4], tint: pick(random, [0x2f5a86, 0xe8e0d0, 0xa8443a]) });
    build.add('far', matte, unitTube(), { at: [x + 0.2, y + 0.7, z], scale: [0.035, 1.2, 0.035], tint: 0x5a4a40 });
    const at: Vec3 = [x + 0.2, y + 1.15 * size, z + 0.1];
    build.add('far', glare, unitBall(), { at, scale: 0.1 });
    lamp({ at, layer: 0, color: 0xffb868, size: 0.9, live: 'candle' });
    reflection(kit, shine, u + 0.2 / -z, v - 0.006, 0.06, 0.9);
  }
  const [x, y, z] = onSea(-0.36, -0.052);
  build.add('far', matte, unitBall(), { at: [x, y + 0.15, z], scale: [1.9, 0.34, 0.5], tint: 0x5a3a34 });
  build.add('far', materials.glow(0xf2b8a0, 0.62), lathe([[0, 0], [1.15, 0], [0.75, 1.6], [0.3, 3.1], [0, 4.1]], 2), { at: [x + 0.25, y + 0.55, z] });
}
