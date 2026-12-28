// The snake's body, coil and tail as one geometry: tubes with elliptical
// sections, evenly meshed along their length, that carry the coordinates of
// the scales (scales.ts) and bend smoothly between many bones.

import { BufferAttribute, BufferGeometry, Color, Matrix4, Quaternion, Uint16BufferAttribute, Vector3 } from 'three';
import { SURFACE_DEFAULT, type Surface, type Vec3 } from '../sculpt/sdf';
import type { RigSkeleton } from '../rig/skeleton';
import { BODY_AT, BODY_BIND, COIL_BONES, coilPoint, TAIL_AT, TAIL_BIND } from './plan';
import { SKIN } from './scales';

/** Half width, and depth to the front (the belly) and to the back. */
interface Section {
  side: number;
  belly: number;
  back: number;
}

interface Tube {
  rings: number;
  sides: number;
  /** From 0 to this distance along the tube. */
  length: number;
  /** Rings lie closer where this grows slower; 0..1 -> 0..1. */
  spread?: (t: number) => number;
  section(d: number, out: Section): Section;
  /** Middle of the ring, with x to its left, y along the tube against `d`, z out of the belly. */
  frame(d: number, out: Matrix4): Matrix4;
  /** Scales in a full turn. */
  scales: number;
  /** +1: the tail lies in the direction of growing `d`. */
  towardsTail: 1 | -1;
  /** Half angle of the belly plates, radians, and how strongly the scales show. */
  belly(d: number): number;
  strength(d: number): number;
  /** How far the green has faded, 0..1. */
  pale?(d: number): number;
  /** Soft shade of what is close by, 0..1. */
  open(d: number): number;
  bone: string;
  /** Where along the bones a ring hangs (bone 1 = 1.0 ...). */
  hold(d: number): number;
  bones: number;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Bone number, with fractions, for a distance; `at` grows steadily. */
function holdOn(at: readonly number[], d: number): number {
  let i = 1;
  while (i < at.length - 2 && at[i + 1] < d) i++;
  return i + (d - at[i]) / (at[i + 1] - at[i]);
}

const BODY: Tube = {
  rings: 118,
  sides: 56,
  length: BODY_AT[BODY_AT.length - 2],
  section(d, out) {
    // A slim neck, the hood below the bow tie, then the full body
    const neck = 0.43 + 0.05 * ease(0.25, 0, d);
    const hood = ease(0.62, 1.15, d) * (1 - ease(1.5, 2.6, d));
    const full = mix(neck, 0.58, ease(0.8, 2.8, d));
    out.side = full + 0.13 * hood;
    out.belly = full * 0.92 - 0.02 * hood;
    out.back = full * 0.95 - 0.05 * hood;
    return out;
  },
  frame: (d, out) => out.makeTranslation(BODY_BIND[0], BODY_BIND[1] - d, BODY_BIND[2]),
  scales: 16,
  towardsTail: 1,
  belly: (d) => 0.95 - 0.12 * ease(0.6, 1.1, d) * (1 - ease(1.5, 2.6, d)),
  strength: () => 1,
  open: (d) => mix(0.45, 1, ease(0.1, 0.6, d)) * mix(1, 0.72, ease(2.6, 3.8, d)),
  bone: 'body',
  hold: (d) => holdOn(BODY_AT, d),
  bones: BODY_AT.length,
};

/** Radius of the tail at a distance from its tip. */
export const tailRadius = (d: number): number => 0.03 + 0.13 * Math.min(1, d / 0.7) ** 0.8 + 0.24 * ease(0.2, 4, d);

const TAIL: Tube = {
  rings: 200,
  sides: 32,
  length: TAIL_AT[TAIL_AT.length - 2],
  spread: (t) => t ** 1.6,
  section(d, out) {
    out.side = out.back = tailRadius(d) * (d < 0.03 ? d / 0.03 : 1);
    out.belly = out.side * 0.92;
    return out;
  },
  frame: (d, out) => out.makeTranslation(TAIL_BIND[0], TAIL_BIND[1] - d, TAIL_BIND[2]),
  scales: 10,
  towardsTail: -1,
  belly: (d) => 0.95 * ease(0.1, 1.1, d) - 0.2,
  strength: (d) => ease(0.12, 0.7, d),
  // A light end, to be seen against felt and scales
  pale: (d) => 1 - ease(0.25, 0.95, d),
  open: () => 1,
  bone: 'tail',
  hold: (d) => holdOn(TAIL_AT, d),
  bones: TAIL_AT.length,
};

const COIL_STEPS = 200;
const coil = (() => {
  const points = Array.from({ length: COIL_STEPS + 1 }, (_, i) => new Vector3(...coilPoint(i / COIL_STEPS)));
  const at = [0];
  for (let i = 1; i <= COIL_STEPS; i++) at.push(at[i - 1] + points[i].distanceTo(points[i - 1]));
  return { points, at, length: at[COIL_STEPS] };
})();

function coilFrame(d: number, out: Matrix4): Matrix4 {
  let i = 0;
  while (i < COIL_STEPS - 1 && coil.at[i + 1] < d) i++;
  const f = (d - coil.at[i]) / (coil.at[i + 1] - coil.at[i]);
  const a = coil.points[Math.max(0, i - 1)], b = coil.points[Math.min(COIL_STEPS, i + 2)];
  const y = a.clone().sub(b).normalize();
  // Lying on its belly
  const z = new Vector3(0, -1, 0).addScaledVector(y, y.y).normalize();
  const x = new Vector3().crossVectors(y, z);
  return out.makeBasis(x, y, z).setPosition(coil.points[i].clone().lerp(coil.points[i + 1], f));
}

const COIL: Tube = {
  rings: 120,
  sides: 40,
  length: coil.length,
  section(d, out) {
    out.side = 0.58 + 0.03 * Math.sin(d * 0.9);
    out.belly = out.side * 0.86;
    out.back = out.side * 0.95;
    return out;
  },
  frame: coilFrame,
  scales: 16,
  towardsTail: 1,
  belly: () => 0.8,
  strength: () => 1,
  open: (d) => mix(0.55, 1, ease(0.4, 1.6, d)),
  bone: 'coil',
  hold: (d) => {
    let i = 0;
    while (i < COIL_STEPS && coil.at[i] < d) i++;
    return (i / COIL_STEPS) * (COIL_BONES - 1);
  },
  bones: COIL_BONES,
};

const MATTER: Surface = { ...SURFACE_DEFAULT, color: SKIN.emerald, roughness: 0.42, fuzz: 0.16, scatter: 0.22 };

/** Shares of the four bones around a place between them (a cubic B-spline: no kinks). */
function spread(t: number, out: number[]): void {
  const u = 1 - t;
  out[0] = (u * u * u) / 6;
  out[1] = (3 * t * t * t - 6 * t * t + 4) / 6;
  out[2] = (3 * u * u * u - 6 * u * u + 4) / 6;
  out[3] = (t * t * t) / 6;
}

/** `share` of the rings and of the points in a ring: the scales are drawn, not modelled, and look the same on fewer of them. */
export function snakeTubes(skeleton: RigSkeleton, share = 1): BufferGeometry {
  const tubes = [BODY, TAIL, COIL].map((tube) => ({ ...tube, rings: Math.round(tube.rings * share), sides: Math.round(tube.sides * share) }));
  const count = tubes.reduce((sum, t) => sum + (t.rings + 1) * (t.sides + 1), 0);
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  const color = new Uint16Array(count * 4), surfaceA = new Uint8Array(count * 4), surfaceB = new Uint8Array(count * 4);
  const scaleAt = new Float32Array(count * 4);
  const skinIndex = new Uint8Array(count * 4), skinWeight = new Float32Array(count * 4);
  const indices: number[] = [];

  const base = new Color(MATTER.color), back = new Color(SKIN.deep), pale = new Color(SKIN.pale), tint = new Color();
  const frame = new Matrix4(), turn = new Quaternion(), middle = new Vector3(), unit = new Vector3(), p = new Vector3();
  const here: Section = { side: 0, belly: 0, back: 0 }, next: Section = { side: 0, belly: 0, back: 0 };
  const shares = [0, 0, 0, 0];
  const at = (s: Section, x: number, z: number, out: Vector3) => out.set(s.side * x, 0, (z > 0 ? s.belly : s.back) * z);
  let v = 0;
  for (const tube of tubes) {
    const bone = skeleton.indexOf(`${tube.bone}0`);
    let along = 0, before = 0;
    for (let ring = 0; ring <= tube.rings; ring++) {
      const t = ring / tube.rings;
      const d = tube.length * (tube.spread?.(t) ?? t);
      tube.section(d, here);
      tube.section(Math.min(tube.length, d + 0.01), next);
      const swell = (next.side + next.back - here.side - here.back) / 0.02;
      // Scales keep their proportions where the body gets thinner
      along += ((d - before) * tube.scales * 0.74) / (Math.PI * (here.side + here.back + 0.02));
      before = d;
      tube.frame(d, frame).decompose(middle, turn, unit);
      const hold = clamp(tube.hold(d), 0, tube.bones - 1.001);
      const between = Math.floor(hold);
      spread(hold - between, shares);
      const plates = tube.belly(d), strength = tube.strength(d), open = tube.open(d);
      for (let side = 0; side <= tube.sides; side++, v++) {
        const around = side / tube.sides;
        const a = around * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
        const deep = z > 0 ? here.belly : here.back;
        at(here, x, z, p).applyQuaternion(turn).add(middle).toArray(position, v * 3);
        unit.set(x * deep, swell * deep, z * here.side).normalize().applyQuaternion(turn).toArray(normal, v * 3);
        tint.copy(base).lerp(back, 0.55 * ease(-0.1, -1, z)).lerp(pale, tube.pale?.(d) ?? 0);
        color.set([tint.r * 65535, tint.g * 65535, tint.b * 65535, open * 65535], v * 4);
        surfaceA.set([MATTER.roughness * 255, MATTER.fuzz * 255, 0, 0], v * 4);
        surfaceB.set([0, 0, MATTER.scatter * 255, strength * 255], v * 4);
        const fromFront = Math.min(a, Math.PI * 2 - a);
        scaleAt.set([around * tube.scales, along * tube.towardsTail, (fromFront - plates) * (here.side + deep) * 0.5, tube.scales], v * 4);
        for (let k = 0; k < 4; k++) {
          skinIndex[v * 4 + k] = bone + clamp(between - 1 + k, 0, tube.bones - 1);
          skinWeight[v * 4 + k] = shares[k];
        }
        if (ring === tube.rings || side === tube.sides) continue;
        const below = v + tube.sides + 1;
        indices.push(v, below, v + 1, v + 1, below, below + 1);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('color', new Uint16BufferAttribute(color, 4, true));
  geometry.setAttribute('surfaceA', new BufferAttribute(surfaceA, 4, true));
  geometry.setAttribute('surfaceB', new BufferAttribute(surfaceB, 4, true));
  geometry.setAttribute('scaleAt', new BufferAttribute(scaleAt, 4));
  geometry.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Where the scales run on the sculpted head: around its long axis, tips backwards. `at` is its centre. */
export function headScales(geometry: BufferGeometry, centre: Vec3, strength: (x: number, y: number, z: number) => number): void {
  const position = geometry.getAttribute('position'), color = geometry.getAttribute('color');
  const spare = geometry.getAttribute('surfaceB') as BufferAttribute;
  const scaleAt = new Float32Array(position.count * 4);
  for (let v = 0; v < position.count; v++) {
    const x = position.getX(v) - centre[0], y = position.getY(v) - centre[1], z = position.getZ(v) - centre[2];
    scaleAt[v * 4] = Math.atan2(x, y + 0.12) * 3.9;
    scaleAt[v * 4 + 1] = -z * 3.3;
    scaleAt[v * 4 + 2] = 9;
    // The inside of the mouth is red, and smooth
    const inMouth = color.getX(v) > 1.9 * color.getY(v);
    spare.setW(v, inMouth ? 0 : strength(x, y, z));
  }
  geometry.setAttribute('scaleAt', new BufferAttribute(scaleAt, 4));
}
