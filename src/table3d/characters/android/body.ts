// The trunk of an android: light shells for chest and hips over a dark
// mechanism that shows at the waist.
// Seat space; the left side is modelled and mirrored. Sizes follow
// plan.shoulder, so narrower or wider figures need no other numbers.

import type { BodyPlan } from '../rig/body';
import { SurfaceProbe } from '../sculpt/place';
import { blend, box, ellipsoid, halfSpace, join, lathe, limb, slab, tube, type Shape, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { beyond, finish, type AndroidLook, type CoreLook } from './bodyLook';
import { CHEST_MARK } from './flank';
import { seam } from './light';
import { PELVIS, WAIST_BONES, type PelvisForm } from './pelvis';
import { cutShoulders, followShoulders, shoulderEnd } from './shoulder';

/** Shoulder of the plan these numbers were modelled with. */
const SHOULDER = 1.16;

/** A plate for the breast: from the collar in towards the lens and round it, along under the breast and up to the arm. */
const PLATE = [
  [0.44, 2.5], [0.36, 1.95], [0.27, 1.7], [0.21, 1.5], [0.235, 1.28], [0.33, 1.12], [0.5, 1.06], [0.68, 1.13], [0.84, 1.28], [1.1, 1.42], [1.6, 1.5], [1.6, 2.5],
] as const;

export const neckRadius = (look: AndroidLook): number => look.neck ?? 0.33;

/** The full form of chest and shoulders, before anything is cut from it. */
export function chestForm(plan: BodyPlan, look: AndroidLook): Shape {
  const { breadth = 1, depth = 1, fullness = 1 } = look.trunk ?? {};
  const s = plan.shoulder[0] / SHOULDER;
  const b = breadth * s;
  const y = plan.shoulder[1] - 1.6;
  const [, neckY, neckZ] = plan.neck;
  const collar = neckRadius(look) + 0.07;
  const end = shoulderEnd(plan, look);
  return blend(0.28,
    blend(0.3,
      ellipsoid(0.8 * b, 0.95, 0.54 * depth).at(0, 1.12, -0.22),
      // Breast: one broad vault, and on it the two halves
      ellipsoid(0.72 * b, 0.52, 0.42 * depth).at(0, 1.36 + y, -0.08),
      ellipsoid(0.42 * b, 0.42, 0.24).at(0.38 * b, 1.34 + y, 0.03 * depth + 0.07 * fullness).mirrored(0.12),
      // Out to the bearing of the arm
      limb([0.2, 1.6 + y, -0.22], end.at, 0.32, end.radius).mirrored(0.1),
      limb([0.6 * b, 1.3, -0.26], [0.42 * b, 0.62, -0.24], 0.3, 0.26).mirrored(),
    ),
    // Collar bones
    limb([0.2, 1.74 + y, 0.08], [0.86 * s, 1.74 + y, -0.03], 0.05, 0.05).mirrored(),
    // Up into the collar
    lathe([[0, 1.5], [0.62, 1.5], [0.56, 1.7], [collar + 0.04, neckY - 0.08], [collar, neckY + 0.06], [0, neckY + 0.06]], 0.03, 4).at(0, y, neckZ),
  );
}

export interface CoreSeat {
  look: CoreLook;
  /** Middle of the lens on the shell, and which way it looks. */
  at: Vec3;
  normal: Vec3;
}

/** Where the lens sits, on the breastbone of the finished form. */
export function coreSeat(plan: BodyPlan, look: AndroidLook): CoreSeat {
  const { at, normal } = new SurfaceProbe(chestForm(plan, look)).hit([0, look.core.y, 3], [0, 0, -1]);
  return { look: look.core, at, normal };
}

/** Outline of the lens, grown by `by`. */
export function coreOutline({ size: [w, h], squareness = 2 }: CoreLook, by = 0): [number, number][] {
  return Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const round = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / squareness);
    return [round(c) * w + c * by, round(s) * h + s * by];
  });
}

/** Lower edge of the chest shell: an arch over the belly. */
function archTool(look: AndroidLook, s: number): Shape {
  const { top = 0.86, sides = 0.5 } = look.trunk?.arch ?? {};
  const edge = [0, 0.16, 0.34, 0.52, 0.72, 1.0].map((x) => [x * s, sides + (top - sides) * Math.exp(-((x / 0.36) ** 2))] as const);
  return slab([...edge.map(([x, y]) => [-x, y] as const).reverse(), ...edge.slice(1), [1.3, sides], [1.3, -1.5], [-1.3, -1.5], [-1.3, sides]], 2, 0.03);
}

/** Lower end of the pelvis: far enough behind the edge of the table to stay there when the figure gets up in its joy. */
export const PELVIS_END = -1.1;

/** Half the width of the waist. */
const waistHalf = (plan: BodyPlan, look: AndroidLook): number => ((look.trunk?.waist ?? 0.5) * plan.shoulder[0]) / SHOULDER;

/** What the shell of the pelvis is cut from. */
export const pelvisForm = (plan: BodyPlan, look: AndroidLook): PelvisForm =>
  look.pelvis ?? { at: [0, -0.42, -0.24], radii: [1.56 * waistHalf(plan, look), 0.82, 0.48] };

/** Half width of the waist and half its depth, at heights from the ribs to the hips. */
const WAIST = [[1.15, 1.12, 0.4], [0.72, 1.0, 0.35], [0.36, 0.9, 0.31], [0, 0.94, 0.33], [-0.4, 0.98, 0.34]] as const;

/** The dark waist: bellows in front, and strands at the sides that run as muscles do. */
function waistForm(half: number): Shape {
  const strands = [38, 62, 86].map((degrees) => {
    const a = (degrees * Math.PI) / 180;
    return tube(WAIST.map(([y, rx, rz], n) => [Math.sin(a) * rx * half, y, Math.cos(a) * rz - 0.24, [0.085, 0.07, 0.06, 0.065, 0.075][n]] as const), 4);
  });
  const bellows = limb([0, 1.0, -0.17], [0, -0.4, -0.17], 0.33).ribs({ amount: 0.05, size: 0.14, along: [0, 1, 0] });
  // Wider waists grow sideways only, so that the bellows stay in front
  const aside = half * 0.74 - 0.34;
  const inner = limb([aside, 1.0, -0.26], [aside, -0.4, -0.26], 0.34).mirrored();
  // Nobody sees its back
  return join(...strands.map((s) => s.mirrored()), bellows, inner).keep(0.02, halfSpace([0, 0, -1], [0, 0, -0.4]));
}

export function trunkParts(plan: BodyPlan, look: AndroidLook): SculptPart[] {
  const s = plan.shoulder[0] / SHOULDER;
  const { at, normal, look: core } = coreSeat(plan, look);
  const [, neckY, neckZ] = plan.neck;
  const neck = neckRadius(look);
  const form = chestForm(plan, look);
  const tilt = Math.atan2(normal[1], normal[2]) * (180 / Math.PI);
  const set = (shape: Shape) => shape.rotate(-tilt, 0, 0).at(...at);
  const arch = archTool(look, s);
  const half = waistHalf(plan, look);
  const waist = waistForm(half);
  const opening = limb([0, neckY - 0.16, neckZ], [0, neckY + 0.5, neckZ], neck + 0.045);

  // Seams: down the breastbone, and round each plate. Left and right of a line the marks differ
  const plates = (look.trunk?.plates ?? [PLATE.map(([x, y]) => [x * s, y] as const)]).map((outline) => slab(outline, 2, 0.02, 4));
  const middle = seam(form.skin(look.shell), halfSpace([-1, 0, 0]));
  const seamed = plates.reduce((shape, plate) => seam(seam(shape, plate, 0), plate.flipped()), middle);
  const marked = look.trunk?.flank ? seamed.paint(box(3, 3, 3), { glow: CHEST_MARK }, 0.01) : seamed;
  const shell = cutShoulders(marked, plan, look)
    .cut(0.07, opening, beyond([0, 1, 0.42], [0, neckY, neckZ + neck]), arch);
  const chest = (core.inlaid ? shell : shell.cut(0.02, set(slab(coreOutline(core, 0.028), 0.12, 0.01))))
    // Dark in the depth of the collar
    .paint(limb([0, neckY - 0.68, neckZ], [0, neckY - 0.48, neckZ], neck + 0.1), look.joint, 0.045);

  // The rim of the mechanism under the arch, and the waist below it
  const under = join(waist, form.grow(-0.09).keep(0.03, arch.at(0, 0.1, 0)).cut(0.05, arch.at(0, -0.03, 0)));

  // One shell for the pelvis: its rim rises from the belly to the crests of the hips
  const k = half / 0.5;
  const rim = [[0, -0.2], [0.17, -0.165], [0.34, -0.04], [0.5, 0.07], [0.68, 0.11], [1.2, 0.12], [1.2, 1], [0, 1]].map(([x, y]) => [x * k, y] as const);
  const pelvis = pelvisForm(plan, look);
  const hips = seam(
    ellipsoid(...pelvis.radii).at(...pelvis.at).skin(look.shell),
    ellipsoid(0.42 * k, 0.62, 2).at(0, -0.72, 0),
  )
    .cut(0.05, slab([...rim, ...rim.slice(1, -1).map(([x, y]) => [-x, y] as const).reverse()], 2, 0.02, 4))
    // Hollow, for the waist to come out of
    .cut(0.03, ellipsoid(0.58 * k, 0.55, 0.34).at(0, -0.26, -0.24))
    .cut(0.02, halfSpace([0, 1, 0], [0, PELVIS_END, 0]));

  const parts: SculptPart[] = [
    { name: 'chest', shape: finish(look, 'chest', chest, (x) => x), cell: 0.049, bones: 'chest', boneMasks: followShoulders(plan, look) },
    { name: 'under', shape: under.skin(look.joint), cell: 0.051, ...WAIST_BONES, shadedBy: ['chest'], occlusionReach: 0.25 },
    { name: 'hips', shape: finish(look, 'hips', hips, (x) => x), cell: 0.05, bones: PELVIS },
  ];
  if (!core.inlaid) {
    const bezel = set(slab(coreOutline(core, 0.03), 0.03, 0.012).cut(0.008, slab(coreOutline(core, -0.002), 0.2, 0.002)));
    parts.push({ name: 'bezel', shape: bezel.skin(look.trim), cell: 0.0185, bones: 'chest' });
  }
  return parts;
}
