// The head of an android: a human face as a thin shell in front of a dark
// mechanism, with lids, brows and lips that move, and whatever skull its
// figure has behind it. androidHead(look) gives everything a figure's spec
// needs (android.ts); claude/head.ts is the example.
//
// To make another face:
//
// 1. face: FaceShape (faceForm.ts). {} is the average face; every number is a
//    factor or a small shift. Width, jaw, cheeks and nose make another person
//    sooner than the eyes do. Go by turn=35 and turn=90 as much as by the
//    front, and by the game camera last: there the head is 150 pixels high.
// 2. skin, skull, mechanism, trim, ears: surfaces. Roughness about 0.35 keeps
//    the highlights soft; below 0.2 every unevenness shows.
// 3. shell: the drawn lines (headShell.ts): seams, thin lights, brows, lash
//    line, lips. They are drawn by the shader and stay sharp at any size.
//    Everybody has the seam from temple to jaw with the ring on it, which
//    follows the pose channel `prop`. `seams` adds more, as borders of shapes
//    that cross the face; none from the corners of the mouth downwards, which
//    make a ventriloquist's dummy. brow.glow turns the brows into light.
// 4. brow.line: middle line and half thickness, from the nose outwards. Keep
//    0.05 of face between it and the eye, or a cross look closes the gap.
// 5. eyes (eyeBalls.ts): `white` light is kind and shows best where they look;
//    a dark one looks cooler. power above 0.6 drowns the spokes of the iris,
//    and an iris larger than 0.53 touches the corner next to the nose: a
//    squint.
// 6. plate and crown(face): what belongs to the faceplate, and the parts of
//    the skull behind it. A faceplate that ends across the forehead makes the
//    skull a bathing cap as soon as he bends over the cards; so let it run on
//    over the skull somewhere (claude/head.ts: a band, blended with
//    plateRegion()), or give the skull another outline. Start the crown from
//    headForm(face), which goes on behind the face, and cut the plate, grown
//    by 0.026, out of it for the gap; what is open shows the mechanism.
//    crownSeams and crownLights draw on both. Look at it with nod 14: that is
//    how the player sees him while he plays.
//
// Expressions are the same for all (faceMorphs.ts) and follow the channels of
// the rig. The head has about 40 000 vertices, 25 000 of them in the face.

import type { Mesh, SkinnedMesh } from 'three';
import { Float32BufferAttribute, Quaternion, Uint16BufferAttribute, Vector3 } from 'three';
import type { BodyPlan } from '../rig/body';
import type { Humanoid } from '../rig/Humanoid';
import type { RigBone } from '../rig/skeleton';
import { compile } from '../sculpt/field';
import { SurfaceProbe } from '../sculpt/place';
import { box, cylinder, ellipsoid, halfSpace, lathe, join, limb, slab, sphere, tube, type Shape, type Surface, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { Eyeballs, type EyeballLook } from './eyeBalls';
import {
  EYE, EYE_YAW, eyeOpening, faceSolid, headForm, LID_THICKNESS, lipsOutline, MOUTH_Y, mouthOpening, nostrils, plateRegion, SOCKET, type FaceShape,
} from './faceForm';
import { faceMorphs } from './faceMorphs';
import { drawLines, type Drawing, type Line, type Spot } from './headLines';
import { trimHidden } from './headTrim';
import { HeadShell, type ShellLook } from './headShell';

export interface BrowLook {
  /** From the nose outwards: x, y and half the thickness, seen from the front. */
  line: readonly (readonly [number, number, number])[];
  /** How far the inner ends rise when the head is lowered, default 0.4. Straight brows need less, or they look sorrowful. */
  bowed?: number;
}

export interface HeadLook {
  face: FaceShape;
  shell: ShellLook;
  /** The faceplate. */
  skin: Partial<Surface>;
  /** A breath of colour on the cheeks: takes the grey out of a pale face, which mostly lies in the shade. */
  blush?: { color: number; amount: number };
  /** Skull behind it, unless crown() brings its own surfaces. */
  skull: Partial<Surface>;
  mechanism: Partial<Surface>;
  trim: Partial<Surface>;
  /** The flat round pieces where a person has ears; default: like the skull. */
  ears?: Partial<Surface>;
  brow: BrowLook;
  /** What belongs to the faceplate; default: plateRegion(). It may run on over the skull. */
  plate?: Shape;
  eyes: EyeballLook;
  /** false: no ring at the temple, the line there runs through; for a figure that shows elsewhere that it is thinking. */
  ring?: boolean;
  /** Seams on the faceplate besides those everybody has. */
  seams?: readonly Line[];
  /** Thin lights on the faceplate besides the one at the temple. */
  lights?: readonly Line[];
  crown(face: FaceShape): SculptPart[];
  /** Seams and lights on the skull and on the mechanism in its gaps. */
  crownSeams?: readonly Line[];
  crownLights?: readonly Line[];
}

const HOLLOW: Partial<Surface> = { color: 0x120908, roughness: 0.75 };
/** Not black: nostrils that are read before the nose make a skull. */
const NOSTRIL: Partial<Surface> = { color: 0xa06a54, roughness: 0.8 };
const TEETH: Partial<Surface> = { color: 0xe9e2d6, roughness: 0.22, scatter: 0.3 };

/** The middle of the face: an oval whose border runs from the hairline past the ring at the temple to the jaw. */
const MASK = ellipsoid(0.85, 1.15, 0.9).at(0, 0.05, 1);
const RING = { y: 0.43, radius: 0.058 };

interface Seat {
  at: Vec3;
  normal: Vec3;
}

/** The spot on the border of the mask at a given height, on the left. */
function onMask(face: Shape, y: number): Seat {
  const probe = new SurfaceProbe(face), mask = compile(MASK.node);
  let inner = 0.2, outer = 0.8;
  let seat: Seat = { at: [0, y, 0], normal: [1, 0, 0] };
  for (let i = 0; i < 14; i++) {
    const x = (inner + outer) / 2;
    seat = probe.hit([x, y, 2], [0, 0, -1]);
    if (mask.at(...seat.at) < 0) inner = x;
    else outer = x;
  }
  return seat;
}

function faceParts(look: HeadLook): SculptPart['shape'] {
  const { slit, hollow } = mouthOpening(look.face);
  const { color, amount } = look.blush ?? { color: 0, amount: 0 };
  return faceSolid(look.face).skin(look.skin)
    .paint(ellipsoid(0.13, 0.05, 1).at(0.47, -0.2, 0.7).mirrored(), { color }, 0.17, amount)
    .cut(0.02, nostrils(look.face).skin(NOSTRIL))
    .keep(0.02, look.plate ?? plateRegion())
    .cut(0.006, sphere(SOCKET).at(...EYE.at).mirrored())
    .cut(0.03, eyeOpening(look.face))
    .cut(0.026, slit.skin(HOLLOW))
    .cut(0.02, hollow.skin(HOLLOW));
}

/** Half a ball in front of the eye; the eyeball hides that it is solid. */
const lid = (side: 1 | -1, surface: Partial<Surface>): Shape =>
  sphere(EYE.radius + LID_THICKNESS)
    .keep(0.008, halfSpace([0, -side, 0]), halfSpace([0, 0, -1], [0, 0, -0.08]))
    .skin(surface).at(...EYE.at).mirrored();

function mechanism(look: HeadLook): Shape {
  const core = headForm(look.face).grow(-0.09)
    .keep(0.05, halfSpace([0, -1, 0], [0, -0.66, 0]))
    // Under the faceplate it would only show through the eyes; above them it closes the gap to the crown
    .cut(0.03, halfSpace([0, 0, -1], [0, 0, 0.22]).keep(0, halfSpace([0, 1, 0], [0, 0.42, 0])))
    .ribs({ amount: 0.02, size: 0.085, along: [0, 1, 0] });
  const rod = join(
    limb([0.6, -0.34, -0.02], [0.5, -0.66, 0.12], 0.028).skin(look.trim),
    limb([0.61, -0.3, -0.04], [0.56, -0.48, 0.04], 0.046),
  ).mirrored();
  // Dark where one could look at it through the open mouth
  return join(core.skin(look.mechanism).paint(box(0.4, 0.3, 0.2).at(0, MOUTH_Y, 0.25), HOLLOW), rod.skin(look.mechanism));
}

/** A flat round piece where a person has ears. Its rings are drawn (skullDrawing). */
const EAR = { at: [0.735, -0.1, -0.12] as Vec3, radius: 0.18 };
const atEars = (shape: Shape): Shape => shape.rotate(0, 0, -90).rotate(0, 9, 0).at(...EAR.at).mirrored();

function earModule(look: HeadLook): Shape {
  const r = EAR.radius;
  const disc = lathe([[0, -0.06], [r, -0.06], [r, 0.015], [r * 0.86, 0.055], [r * 0.6, 0.06], [r * 0.45, 0.035], [0, 0.03]], 0.012, 4);
  return atEars(disc.skin(look.ears ?? look.skull).paint(cylinder(r * 0.52, 1), look.mechanism, 0.012));
}

const teeth = (): Shape =>
  tube([
    [-0.19, 0.026, 0.47, 0.02], [-0.18, 0.012, 0.57, 0.03], [-0.13, 0.002, 0.65, 0.036], [0, 0, 0.695, 0.038],
    [0.13, 0.002, 0.65, 0.036], [0.18, 0.012, 0.57, 0.03], [0.19, 0.026, 0.47, 0.02],
  ], 6)
    .stretch(1, 2.6, 1).at(0, MOUTH_Y + 0.07, 0.012).skin(TEETH);

export function headParts(plan: BodyPlan, look: HeadLook): SculptPart[] {
  // Seams, lights and brows are drawn on the points of both meshes (drawLines)
  const shared = { mesh: 'head', origin: plan.head, bones: 'head', drawn: true };
  return [
    {
      ...shared, name: 'faceplate', mesh: 'face', shape: faceParts(look), cell: 0.0202, occlusionReach: 0.2, morphs: faceMorphs(look.face),
      shadedBy: ['crown'],
    },
    { ...shared, name: 'lidsUp', shape: lid(1, look.skin), cell: 0.027, bones: ['lidUpL', 'lidUpR'], sharpness: 24 },
    { ...shared, name: 'lidsLow', shape: lid(-1, look.skin), cell: 0.027, bones: ['lidLowL', 'lidLowR'], sharpness: 24 },
    { ...shared, name: 'mechanism', shape: mechanism(look), cell: 0.044 },
    { ...shared, name: 'ears', shape: earModule(look), cell: 0.025 },
    { ...shared, name: 'teeth', shape: teeth(), cell: 0.02 },
    ...look.crown(look.face).map((part) => ({ ...shared, drawn: !part.mesh, ...part })),
  ];
}

// -- lines ---------------------------------------------------------------------

const NO_BROW = [1, -1] as const;

/** The brow as a function of the place on the left half of the face, seen from the front. */
function browLine({ line }: BrowLook): (x: number, y: number) => readonly [number, number] {
  const at = (x: number, c: 1 | 2): number => {
    let i = 1;
    while (i < line.length - 2 && x > line[i][0]) i++;
    // Catmull-Rom through the four points around x
    const p = [line[i - 2] ?? line[i - 1], line[i - 1], line[i], line[i + 1] ?? line[i]];
    const w = p[2][0] - p[1][0], t = (x - p[1][0]) / w;
    const m1 = ((p[2][c] - p[0][c]) / (p[2][0] - p[0][0])) * w, m2 = ((p[3][c] - p[1][c]) / (p[3][0] - p[1][0])) * w;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[1][c] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p[2][c] + (t3 - t2) * m2;
  };
  const from = line[0][0], to = line[line.length - 1][0];
  return (x, y) => {
    const beyond = Math.max(from - x, x - to, 0);
    const near = clamp(x, from, to);
    const slope = (at(near + 0.002, 1) - at(near - 0.002, 1)) / 0.004;
    return [(y - at(near, 1)) / Math.hypot(1, slope), at(near, 2) - beyond];
  };
}

/** `ring`: middle of the ring at the left temple. */
function faceDrawing(look: HeadLook, ring: Vec3): Drawing {
  const opening = compile(eyeOpening(look.face).node);
  const brow = browLine(look.brow);
  const lips = compile(slab(lipsOutline(look.face), 3, 0.001, 4).node);
  const { hollow: mouth } = mouthOpening(look.face);
  const hollow = compile(mouth.node), throat = mouth.grow(0.03);
  const ringed = look.ring ?? true;
  const ringHole = sphere(ringed ? RING.radius + 0.02 : 0.001).at(...ring).mirrored();
  return {
    seams: [
      { border: MASK, within: halfSpace([0, 0, -1], [0, 0, 0.1]).cut(0, ringHole, throat, halfSpace([0, -1, 0], [0, 0.72, 0])) },
      ...(look.seams ?? []),
    ],
    lights: [{ border: MASK, within: box(2, 0.32, 2, 0.01).at(0, 0.16, 0).cut(0, ringHole) }, ...(look.lights ?? [])],
    brow: ({ x, y, z }) => (z > 0.2 ? brow(Math.abs(x), y) : NO_BROW),
    lash: ({ x, y, z }) => {
      if (z < 0.4 || Math.abs(y - EYE.at[1]) > 0.35) return 1;
      // A dark line along the upper lid only, thinner towards the nose; the lower rim stays light, as in life
      const up = Math.min(1, Math.max(0, (y - EYE.at[1] + 0.02) / 0.07));
      const outwards = Math.min(1, Math.max(0, (Math.abs(x) - EYE.at[0]) / 0.4 + 0.7));
      return opening.at(x, y, z) - (0.036 * up * outwards - 0.012);
    },
    // The red ends inside, where the mouth gets dark
    lips: ({ x, y, z }) => (z > 0.4 && Math.abs(y - MOUTH_Y) < 0.35 ? Math.max(lips.at(x, y, 0), 0.035 - hollow.at(x, y, z)) : 1),
    // Like the distance near the circle, but without its peak in the middle, which the mesh could not follow
    ring: ({ x, y, z }) =>
      (ringed && z > 0 ? ((Math.abs(x) - ring[0]) ** 2 + (y - ring[1]) ** 2 + (z - ring[2]) ** 2) / (2 * RING.radius) - RING.radius / 2 : 1),
  };
}

function skullDrawing(look: HeadLook): Drawing {
  const [ex, ey, ez] = EYE.at;
  return {
    seams: [
      { border: atEars(cylinder(EAR.radius * 0.53, 0.3)), within: atEars(cylinder(EAR.radius * 1.2, 0.2)) },
      ...(look.crownSeams ?? []),
    ],
    lights: look.crownLights ?? [],
    brow: () => NO_BROW,
    // The edges of the lids, which lie on the middle plane of the eye at rest
    lash: ({ x, y, z }: Spot) => {
      if (Math.hypot(Math.abs(x) - ex, y - ey, z - ez) > SOCKET) return 1;
      return y > ey ? y - ey - 0.022 : ey - y - 0.01;
    },
    lips: () => 1,
    ring: () => 1,
  };
}

const mouthCorner = (face: FaceShape): number => 0.262 * (face.lips?.width ?? 1);
const smooth = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

/** What nobody sees of the solid pieces of a head: all that lies this deep, but for the eyes, the mouth and the underside. */
const inside = (face: FaceShape, depth: number): Shape =>
  headForm(face).grow(-depth).cut(0,
    sphere(SOCKET + 0.1).keep(0, halfSpace([0, 0, -1])).at(...EYE.at).mirrored(),
    box(0.4, 0.25, 0.5).at(0, MOUTH_Y, 0.4),
    halfSpace([0, 1, 0], [0, -0.6, 0]),
  );

/** Upper and lower lip part sharply between the corners of the mouth, and softly in the cheeks. */
function bindJaw(figure: Humanoid, mesh: SkinnedMesh, centre: Vec3, corner: number): void {
  const { geometry } = mesh;
  const p = geometry.getAttribute('position').array;
  const count = p.length / 3;
  const head = figure.skeleton.indexOf('head'), jaw = figure.skeleton.indexOf('jaw');
  const index = new Uint16Array(count * 4);
  const weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const x = Math.abs(p[i * 3] - centre[0]), y = p[i * 3 + 1] - centre[1], z = p[i * 3 + 2] - centre[2];
    // The line between the lips, going on from the corner of the mouth to the hinge
    const back = Math.max(0, 0.72 - z);
    const line = MOUTH_Y + 0.35 * Math.min(0.75, back) * smooth((x - corner) / 0.12);
    // In the middle the lips part all the way, at the corners not at all; away from the lips every place goes with its bone
    const apart = Math.pow(Math.max(0, 1 - (x / corner) ** 2), 0.7);
    const own = smooth(Math.abs(y - line) / (0.1 + 0.12 * smooth(x / 0.4)));
    const share = 0.5 - 0.5 * Math.sign(y - line) * (apart + (1 - apart) * own);
    index[i * 4] = head;
    index[i * 4 + 1] = jaw;
    weight[i * 4] = 1 - share;
    weight[i * 4 + 1] = share;
  }
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weight, 4));
}

// -- in motion -------------------------------------------------------------------

const DEG = Math.PI / 180;
const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);
/** Height of the upper lid's edge on the ball, radians above the middle: shut, and how far it opens. */
const SHUT = -0.33;
const OPEN = 1.1;
const LOW_DOWN = -0.62;
const LOW_UP = 0.02;
const SLOPE = 17 * DEG;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const yaw = new Quaternion();
const slope = new Quaternion();
const pitch = new Quaternion();
const turn = new Quaternion();

interface Side {
  eye: 0 | 1;
  m: 1 | -1;
  up: RigBone;
  low: RigBone;
}

export class AndroidFace {
  readonly shell: HeadShell;
  private readonly eyes: Eyeballs;
  private readonly face: Mesh;
  private readonly weights: Record<string, number>;
  private readonly sides: readonly [Side, Side];
  /** Where the eyeballs are turned. */
  private readonly glances: readonly [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  /** Radius of the iris as an angle. */
  private readonly iris: number;
  private readonly browsBowed: number;
  /** Where the running light of the ring is, in turns. */
  private turn = 0;
  /** Multiplies the light of the eyes. */
  power = 1;

  constructor(private readonly figure: Humanoid, look: HeadLook) {
    const { skeleton, meshes, spec: { plan } } = figure;
    const ring = onMask(faceSolid(look.face), RING.y);
    this.shell = new HeadShell(look.shell, plan.head, ring);
    this.face = meshes.face;
    this.iris = Math.asin(look.eyes.size);
    this.browsBowed = look.brow.bowed ?? 0.4;
    // The faceplate's inner side behind the lids, too: nobody sees more of it than a rim round the opening
    const behindLids = sphere(SOCKET + 0.012).at(...EYE.at).mirrored().cut(0, eyeOpening(look.face).grow(0.11));
    trimHidden(meshes.face.geometry, join(inside(look.face, 0.1), behindLids), plan.head);
    trimHidden(meshes.head.geometry, join(inside(look.face, 0.12), sphere(EYE.radius - 0.004).at(...EYE.at).mirrored()), plan.head);
    bindJaw(figure, meshes.face, plan.head, mouthCorner(look.face));
    drawLines(meshes.face.geometry, plan.head, faceDrawing(look, ring.at));
    drawLines(meshes.head.geometry, plan.head, skullDrawing(look));
    meshes.face.material = meshes.head.material = this.shell.material;
    const names = (meshes.face.geometry.morphAttributes.position ?? []).map((a, i) => [a.name, i]);
    this.weights = Object.fromEntries(names) as Record<string, number>;
    const bone = skeleton.get('head');
    this.eyes = new Eyeballs(look.eyes, EYE.radius, bone.bone, new Vector3(...EYE.at).add(new Vector3(...plan.head)).sub(bone.restPosition));
    this.sides = [
      { eye: 0, m: 1, up: skeleton.get('lidUpL'), low: skeleton.get('lidLowL') },
      { eye: 1, m: -1, up: skeleton.get('lidUpR'), low: skeleton.get('lidLowR') },
    ];
  }

  /**
   * Every frame, after the rig. The ring at the temple breathes, lights up with the voice and follows the light
   * channel `wag`; the channel `prop` gathers its light in an arc that runs round, the faster the more.
   */
  update(dt: number, time: number): void {
    const { figure } = this;
    const { gaze } = figure;
    const v = this.face.morphTargetInfluences!;
    const w = this.weights;
    const smileL = clamp(figure.value('smileL'), -0.3, 1.25), smileR = clamp(figure.value('smileR'), -0.3, 1.25);
    const smile = (smileL + smileR) / 2;
    const jaw = clamp(figure.value('jaw'), 0, 1.1);
    const frown = clamp(figure.value('frown'), 0, 1.2);
    const squint = clamp(figure.value('squint') + Math.max(0, smile - 0.3) * 0.5, 0, 1.2);
    v[w.smileL] = smileL - 0.35 * frown;
    v[w.smileR] = smileR - 0.35 * frown;
    v[w.frown] = frown;
    v[w.pucker] = clamp(figure.value('pucker'), 0, 1.2);
    v[w.sneer] = clamp(figure.value('sneer'), 0, 1.2);
    v[w.puff] = clamp(figure.value('puff'), 0, 1.2);
    v[w.squint] = squint;
    // Seen from above, the brows of a lowered head slant inwards and look sly: lift their inner ends as much
    const bowed = clamp(gaze.headPitch * 4, 0, 1);
    v[w.browL] = clamp(figure.value('browL') + 0.2 * bowed, -1, 1.2);
    v[w.browR] = clamp(figure.value('browR') + 0.2 * bowed, -1, 1.2);
    v[w._tilt] = clamp(figure.value('browTilt') - this.browsBowed * bowed, -1.2, 1.2);
    v[w._open] = jaw;
    const glow = Math.max(-0.8, figure.value('wag')), spin = clamp(figure.value('prop'), 0, 1.2);
    this.turn = (this.turn + dt * (0.2 + 1.3 * spin)) % 1;
    this.shell.spinRing(Math.min(1, spin), this.turn);
    this.shell.light(1 + 0.7 * glow, 1.1 + 0.15 * Math.sin(time * 1.7) + 0.9 * jaw + glow + 0.9 * spin);
    v[w._wide] = clamp((figure.value('lidL') + figure.value('lidR')) - 1.6, 0, 0.7) * 1.4;

    const lowered = clamp(figure.value('lidLow') * 0.9 + squint * 0.35, 0, 1.1);
    const joy = clamp((smile - 0.4) * 1.8, 0, 1) * clamp((lowered - 0.4) * 2, 0, 1) * (1 - gaze.blink);
    const slant = clamp(figure.value('lidTilt'), -1.3, 1.3) * SLOPE * (1 - joy);
    // Seen from the player's chair above, eyes turned down to the table would be slits: they go most of the way only
    const spared = gaze.pitch < 0 ? 0.34 * gaze.pitch : 0;
    const look = gaze.pitch - spared;
    pitch.setFromAxisAngle(AXIS_X, spared);
    this.glances[0].copy(gaze.left).multiply(pitch);
    this.glances[1].copy(gaze.right).multiply(pitch);
    for (const { eye, m, up, low } of this.sides) {
      const open = clamp(figure.value(eye === 0 ? 'lidL' : 'lidR'), 0, 1.15) * (1 - gaze.blink);
      // Awake over the cards too: the lids go along with a downward look only a little
      const follow = look * (look < 0 ? 0.14 : 0.4) * Math.min(1, open * 2);
      const lowEdge = mix(LOW_DOWN, LOW_UP + 0.1 * joy, Math.min(1, lowered + gaze.blink * 0.45)) + follow * 0.6;
      // White above the iris looks frightened, so the lid rides on its upper rim; only amazement (beyond 0.9) tears it off
      const top = look + this.iris + 1.5 * Math.max(0, open - 0.9);
      const edge = Math.max(Math.min(SHUT + OPEN * open + follow, top), lowEdge + 0.02);
      yaw.setFromAxisAngle(AXIS_Y, m * EYE_YAW * DEG);
      slope.setFromAxisAngle(AXIS_Z, m * slant);
      yaw.multiply(slope);
      up.bend(turn.copy(yaw).multiply(pitch.setFromAxisAngle(AXIS_X, -edge)));
      low.bend(turn.copy(yaw).multiply(pitch.setFromAxisAngle(AXIS_X, -Math.min(lowEdge, edge - 0.02))));
      this.eyes.pose(eye, this.glances[eye], clamp(edge, -1.4, 1.4), clamp(figure.value('pupil'), 0.4, 1.6), this.power);
    }
  }

  dispose(): void {
    this.shell.dispose();
    this.eyes.dispose();
  }
}

/** What the figure's spec needs for a head like this. */
export function androidHead(look: HeadLook) {
  return {
    plan: { eye: EYE } satisfies Partial<BodyPlan>,
    parts: (plan: BodyPlan): SculptPart[] => headParts(plan, look),
    jaw: { closed: 1.9, open: 18 },
    face: (figure: Humanoid): AndroidFace => new AndroidFace(figure, look),
  };
}
