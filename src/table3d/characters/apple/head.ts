// The head of the small one: a soft young face that runs on over a smooth
// skull without an edge. The only line on it is a shallow groove with light in
// it, which winds once round the crown like the lip of a sea shell. It lies
// too far back to be a hairline: a slim arc when it looks at the player, and
// a whole spiral when it bows over its cards.

import { CatmullRomCurve3, Vector3 } from 'three';
import { androidHead, type AndroidFace, type HeadLook } from '../android/AndroidHead';
import { EYE, headForm, plateRegion, SOCKET, type FaceShape } from '../android/faceForm';
import { LINE_REACH } from '../android/headLines';
import type { BodyPlan } from '../rig/body';
import type { Humanoid } from '../rig/Humanoid';
import { SurfaceProbe } from '../sculpt/place';
import { blend, cylinder, halfSpace, type Shape, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { DARK, PEARL, SILVER } from './body';
import { PLAN } from './plan';
import { SLEEVE } from './sleeves';

const FACE: FaceShape = {
  width: 1.04, jaw: 1.06, chin: 0.95, chinOut: -0.012, cheekbones: 0.1, cheeks: 2, browRidge: 0.3,
  nose: { out: 0.46, width: 0.88, tip: 0.045, bridge: 0.95 },
  lips: { width: 0.76, upper: 0.92, lower: 1, corners: 0.012 },
  eyes: { width: 1.07, height: 1.22, tilt: -1, lids: 0.004 },
};

const SKIN = { ...PEARL, color: 0xded2dc, roughness: 0.32, scatter: 0.55 };

/** Open below: the mechanism behind the jaw and at the nape. */
const NAPE = halfSpace([0, 1, 0.1], [0, -0.2, 0]);

/** Points of a line: turn about the head (0 = the forehead, 90 = its left ear), height (degrees), its light, its relief. */
type Sweep = readonly (readonly [number, number, number, number])[];
/**
 * The groove: from above the right ear over the forehead, once round the crown and in to its middle. In front it stays
 * high: lower down it would be the edge of a cap.
 */
const SWEEP: Sweep = [
  [-98, 8, 0, 0], [-90, 26, 0.7, 0.7], [-74, 48, 1, 1], [-34, 68, 1, 1], [30, 72, 1, 0.8], [84, 64, 1, 0.45], [132, 57, 1, 0.3], [182, 57, 1, 0.3],
  [232, 64, 1, 0.2], [285, 74, 0.9, 0.1], [345, 80, 0.5, 0], [400, 83, 0, 0],
];
const way = ([turn, height]: readonly number[]): Vec3 => {
  const a = (turn * Math.PI) / 180, e = (height * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
};
const probe = new SurfaceProbe(headForm(FACE));
const onSkull = (v: Vec3): Vec3 => probe.hit([v[0] * 3, v[1] * 3, v[2] * 3], [-v[0], -v[1], -v[2]]).at;

/** The line on the skull; `aside` moves it off to the forehead's side (+) or to the back (-), in units. */
function line(sweep: Sweep, aside: number): [number, number, number, number, number][] {
  return sweep.map((point, i) => {
    const at = onSkull(way(point)), next = onSkull(way(sweep[Math.min(sweep.length - 1, i + 1)])), last = onSkull(way(sweep[Math.max(0, i - 1)]));
    const along = new Vector3(...next).sub(new Vector3(...last));
    const off = new Vector3(...at).cross(along).normalize().multiplyScalar(aside);
    return [at[0] + off.x, at[1] + off.y, at[2] + off.z, point[2], point[3]];
  });
}
const GROOVE = line(SWEEP, 0);

/** In front of the flat round pieces where a person has ears (AndroidHead.ts, EAR). */
const atEar = (shape: Shape): Shape => shape.rotate(0, 0, -90).rotate(0, 9, 0).at(0.735, -0.1, -0.12).mirrored();

/** Skull and face are one shell: the plate goes all round. */
const SKULL = headForm(FACE).grow(0.012).cut(0.02, NAPE);
const PLATE = blend(0.3, plateRegion().keep(0.1, halfSpace([0, 1, 0], [0, 0.1, 0])), SKULL);

const LOOK: HeadLook = {
  face: FACE,
  shell: {
    seam: { color: 0x9a90b4, width: 0.003, metal: 0.4 },
    // The colours come from pearl.ts
    light: { color: 0x000000, width: 0.015 },
    brow: { color: 0x74688c, metal: 0.2, glow: 0 },
    lash: 0x342a48,
    lips: { color: 0xc4869c, amount: 0.62 },
  },
  skin: SKIN,
  blush: { color: 0xe8a2b8, amount: 0.3 },
  skull: PEARL,
  mechanism: DARK,
  trim: SILVER,
  ears: SLEEVE,
  brow: { line: [[0.17, 0.372, 0.009], [0.215, 0.384, 0.0145], [0.29, 0.394, 0.0165], [0.38, 0.391, 0.014], [0.47, 0.368, 0.009], [0.53, 0.34, 0.002]] },
  eyes: { white: 0xf0ecf4, iris: { inner: 0x5c5ca6, outer: 0x241d4a }, rim: 0x0c0818, size: 0.55, pupil: 0.46, power: 0.35 },
  plate: PLATE,
  // Part of the face here
  crown: () => [],
  crownLights: [{ border: atEar(cylinder(0.128, 0.3, 0)), within: atEar(cylinder(0.24, 0.2)) }],
};

const smooth = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

/** The largest distance the lines of the head are drawn with, as stored (android/headLines.ts). */
const FAR = 32767;

const THREAD = new CatmullRomCurve3(GROOVE.map(([x, y, z]) => new Vector3(x, y, z))).getPoints(72);
const from = new Vector3();
const step = new Vector3();
/** Signed distance to the line of light in the groove, and its strength there: written to out. */
function toThread(at: Vector3, out: [number, number]): void {
  let nearest = Infinity;
  for (let i = 1; i < THREAD.length; i++) {
    step.subVectors(THREAD[i], THREAD[i - 1]);
    from.subVectors(at, THREAD[i - 1]);
    // Across the skull only: the bottom of the groove lies below the thread
    from.addScaledVector(at, -from.dot(at) / at.lengthSq());
    const t = Math.min(1, Math.max(0, from.dot(step) / step.lengthSq()));
    const d = from.addScaledVector(step, -t).length();
    if (d >= nearest) continue;
    nearest = d;
    const share = ((i - 1 + t) / (THREAD.length - 1)) * (GROOVE.length - 1), k = Math.min(GROOVE.length - 2, Math.floor(share));
    out[0] = d * Math.sign(from.cross(step).dot(at));
    out[1] = GROOVE[k][3] + (GROOVE[k + 1][3] - GROOVE[k][3]) * (share - k);
  }
}

/**
 * Where light comes through, into the vertices of the finished head: nowhere a border, only more and more of it from the
 * middle of the face to the back.
 */
function lightUp({ meshes }: Humanoid): void {
  const [cx, cy, cz] = PLAN.head;
  const spot = new Vector3();
  const found: [number, number] = [0, 0];
  for (const name of ['face', 'head']) {
    const { geometry } = meshes[name];
    const position = geometry.getAttribute('position').array, surface = geometry.getAttribute('surfaceB').array;
    const lines = geometry.getAttribute('lineA').array, rings = geometry.getAttribute('lineB').array;
    for (let i = 0; i < position.length / 3; i++) {
      const x = position[i * 3] - cx, y = position[i * 3 + 1] - cy, z = position[i * 3 + 2] - cz;
      if (surface[i * 4 + 1] > 60) continue;
      // None of the kit's lines: no seam from the temple to the jaw, no rings. In their place the one in the groove
      rings[i * 4 + 3] = FAR;
      if (name === 'face') {
        lines[i * 4 + 1] = 0;
        toThread(spot.set(x, y, z), found);
        lines[i * 4 + 2] = Math.round(FAR * Math.min(1, Math.max(-1, found[0] / LINE_REACH)));
        // Far from the line its sides are not defined
        lines[i * 4 + 3] = Math.abs(found[0]) < LINE_REACH ? Math.round(FAR * smooth(found[1] * 1.5)) : 0;
      }
      const lid = name === 'head' && Math.hypot(Math.abs(x) - EYE.at[0], y - EYE.at[1], z - EYE.at[2]) < SOCKET;
      // More and more from the middle of the face outwards: forehead and cheeks have their share, or the colour would stop
      // at a hairline
      surface[i * 4 + 3] = Math.round(255 * (lid ? 0 : 0.6 * smooth((Math.hypot(x, y + 0.2, z - 0.75) - 0.3) / 0.9)));
    }
  }
}

/** Of the mechanism only what lies behind the jaw and at the nape is ever seen: the skull is closed. */
const BELOW = halfSpace([0, 1, 0], [0, 0.02, 0]);

/**
 * Face and skull in one piece, with the groove. A small nose needs less of a fold below it and around its wings: it would
 * be a dark line whenever the head bows.
 */
const oneFace = (face: Shape): Shape => face.swell(
  { path: line(SWEEP, 0.13).map(([x, y, z, , k]) => [x, y, z, 0.24, k] as const), push: 0.01 },
  { path: line(SWEEP, -0.13).map(([x, y, z, , k]) => [x, y, z, 0.24, k] as const), push: -0.03 },
  { path: GROOVE.map(([x, y, z, light, k]) => [x, y, z, 0.09, Math.max(k, 0.2 * light)] as const), push: -0.05 },
  { path: [[-0.17, -0.36, 0, 0.12, 0.3], [0, -0.355, 0, 0.13, 1], [0.17, -0.36, 0, 0.12, 0.3]], push: 0.03, flat: true },
  { at: [0.125, -0.23, 0], reach: [0.1, 0.12, Infinity], push: -0.012, mirrored: true },
);

const remade = (part: SculptPart): SculptPart => {
  // A little coarser than the kit's: here the skull is part of it
  if (part.name === 'faceplate') return { ...part, shape: oneFace(part.shape), cell: part.cell * 1.07 };
  return part.name === 'mechanism' ? { ...part, shape: part.shape.keep(0.02, BELOW) } : part;
};

const KIT = androidHead(LOOK);
export const HEAD = {
  ...KIT,
  parts: (plan: BodyPlan): SculptPart[] => KIT.parts(plan).map(remade),
  face(figure: Humanoid): AndroidFace {
    const face = KIT.face(figure);
    lightUp(figure);
    return face;
  },
};
