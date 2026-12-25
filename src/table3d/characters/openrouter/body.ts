// OpenRouter below the head: good parts of many others on one frame. No two
// shells next to each other have the same colour; each colour comes back
// somewhere on the other side. The left shoulder and the right forearm have
// no shell at all and show how everybody looks inside.

import { Quaternion } from 'three';
import type { AndroidLook, Piece } from '../android/bodyLook';
import { rowsOf } from '../android/bodyLook';
import { chestForm, coreSeat } from '../android/body';
import { inlay, seam, type InnerLightLook, type SeamLook } from '../android/light';
import { ANDROID_PLAN } from '../android/plan';
import { ballRadius, followShoulders } from '../android/shoulder';
import { armPlan, type BodyPlan } from '../rig/body';
import { limbRotation } from '../rig/ik';
import { facing, SurfaceProbe } from '../sculpt/place';
import { cylinder, ellipsoid, halfSpace, join, lathe, limb, slab, sphere, torus, tube, type Shape, type Surface, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { AMBER, BONE, BRASS, CORAL, GILT, GUNMETAL, PETROL, STEEL, VIOLET } from './palette';

/** Strong shoulders on a slim body. */
export const PLAN: BodyPlan = { ...ANDROID_PLAN, shoulder: [1.41, 1.66, -0.12], elbow: [1.84, 0.54, 0.28], collar: [0.34, 1.8, -0.14], armRadius: 0.25 };

/** The figure's own left and right half of the world. */
const LEFT = halfSpace([-1, 0, 0]);
const RIGHT = halfSpace([1, 0, 0]);

type Dye = Partial<Surface>;
const dyed = (shape: Shape, left: Dye, right: Dye): Shape => shape.paint(LEFT, left, 0.02).paint(RIGHT, right, 0.02);

/** Breast plate, left: x and y from the front. */
const PLATE = [
  [0.44, 2.6], [0.4, 1.98], [0.33, 1.74], [0.31, 1.52], [0.32, 1.26], [0.42, 1.08], [0.6, 1.02], [0.82, 1.1], [0.98, 1.27], [1.24, 1.42], [1.8, 1.5], [1.8, 2.6],
] as const;
const plate = slab(PLATE, 2, 0.02, 4);

const PAINT: Partial<Record<Piece, (shape: Shape) => Shape>> = {
  // Over the marks the kit has left for its seams (light.ts), with the same reach, so that the colours meet on the line
  chest: (shape) => shape.paint(plate, BRASS, 0.12).paint(plate.flipped(), PETROL, 0.12),
  cap: (shape) => shape.cut(0.001, LEFT),
  upper: (shape) => dyed(shape, VIOLET, BONE),
  fore: (shape) => shape.cut(0.001, RIGHT).paint(LEFT, STEEL),
  cuff: (shape) => dyed(shape, BONE, CORAL),
  hand: (shape) => shape.paint(LEFT, PETROL, 0.02),
  palm: (shape) => shape.paint(LEFT, PETROL, 0.02),
  finger: (shape) => shape.paint(LEFT, PETROL, 0.02),
  tip: (shape) => shape.paint(LEFT, PETROL, 0.02),
  hips: (shape) => shape.paint(sphere(9), PETROL),
};

export const BODY: AndroidLook = {
  shell: BONE,
  joint: GUNMETAL,
  trim: GILT,
  spine: { color: 0x5c5f6b, roughness: 0.32, metal: 0.85 },
  pad: { color: 0x3a3238, roughness: 0.7 },
  cables: [{ ...VIOLET, roughness: 0.4 }, GILT, { ...CORAL, roughness: 0.45 }, { color: 0x26272e, roughness: 0.5 }],
  // The brass cap is thicker than a shell
  ball: 0.325,
  neck: 0.345,
  trunk: { breadth: 0.98, plates: [PLATE], arch: { top: 0.9, sides: 0.52 }, flank: { surface: { ...GUNMETAL, roughness: 0.55 }, line: [[0.74, 1.06], [0.64, 0.5]] } },
  core: { y: 1.37, size: [0.115, 0.115], hot: 0xffe2a0, color: AMBER },
  accents: 0,
  grain: 1.15,
  shape: (piece, shape) => {
    if (piece === 'cap') return inlay(shape.grow(0.015), ellipsoid(1, 0.24, 1).at(0, 0.02, 0), BRASS);
    // A line round the cuff, like the hem of a glove
    return piece === 'cuff' ? seam(shape, halfSpace([0, 1, 0], [0, 1.04, 0])) : shape;
  },
  paint: (piece, shape) => PAINT[piece]?.(shape) ?? shape,
};

export const SEAMS: SeamLook = { color: 0x8a6a3a, metal: 0.9, roughness: 0.4 };

// -- the voices ------------------------------------------------------------------

/** One lamp for each voice around the lens: colour, clockwise from the top as the player sees them. */
export const VOICES = [0xffa63a, 0xff6a4a, 0xc07bff, 0x54c8ff, 0x4fe0b4, 0xfff0d0] as const;
const HUB = { lamps: 0.215, outer: 0.292, lamp: 0.046 };
const STATUS = { count: 5, from: [-0.98, 1.86] as const, to: [-0.5, 1.9] as const };
export const STATUS_COUNT = STATUS.count;

/** Lighter than the frame, so that the ball stands out against the dusk. */
const BALL: Dye = { color: 0x7d818e, roughness: 0.34, metal: 0.55 };

/** Where lamps are let in: drawn by the shader, for they are finer than the mesh. */
const LAMPS: Dye = { ...GUNMETAL, glow: 1 };

const float = (x: number): string => x.toFixed(3);

export const LIGHT: InnerLightLook = {
  color: AMBER,
  declare: /* glsl */ `
uniform vec3 voiceLight[ ${VOICES.length} ];
uniform float statusLight[ ${STATUS.count} ];
/** Distance to the edge of the nearest lamp (negative inside), and which one: voices from 0, lines from ${VOICES.length}. */
float lampAt( vec3 p, out int which ) {
  if ( p.y > 1.7 ) {
    vec2 from = vec2( ${float(STATUS.from[0])}, ${float(STATUS.from[1])} ), to = vec2( ${float(STATUS.to[0])}, ${float(STATUS.to[1])} );
    float at = floor( clamp( ( p.x - from.x ) / ( to.x - from.x ), 0.0, 1.0 ) * ${float(STATUS.count - 1)} + 0.5 );
    which = ${VOICES.length} + int( at );
    vec2 off = abs( p.xy - mix( from, to, at / ${float(STATUS.count - 1)} ) );
    return length( vec2( max( 0.0, off.x - 0.017 ), off.y ) ) - 0.02;
  }
  vec2 spoke = p.xy - heartAt.xy;
  float at = floor( fract( atan( spoke.x, spoke.y ) / 6.2831853 + 1.0 ) * ${float(VOICES.length)} + 0.5 );
  which = int( at ) % ${VOICES.length};
  float a = at * ${float((Math.PI * 2) / VOICES.length)};
  return length( spoke - ${float(HUB.lamps)} * vec2( sin( a ), cos( a ) ) ) - ${float(HUB.lamp)};
}`,
  surfaceGlsl: /* glsl */ `
    if ( matterB.w > 0.9 ) {
      int which;
      float d = lampAt( vRestPosition, which ), e = 0.7 * fwidth( d );
      float glass = 1.0 - smoothstep( - e, e, d );
      // A dark bed with a bright rim
      diffuseColor.rgb = mix( diffuseColor.rgb, seamColor, 1.0 - smoothstep( 0.009 - e, 0.009 + e, abs( d - 0.009 ) ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ), glass );
      matterA.x = mix( matterA.x, 0.12, glass );
      matterB.y = mix( matterB.y, 0.0, glass );
    }`,
  glsl: /* glsl */ `
    int which;
    float d = lampAt( p, which ), e = 0.7 * fwidth( d );
    float glass = 1.0 - smoothstep( - e, e, d );
    vec3 light = which < ${VOICES.length} ? voiceLight[ which % ${VOICES.length} ] : lightColor * 2.6 * statusLight[ max( 0, which - ${VOICES.length} ) ];
    // A little of it falls on the metal around
    return light * ( glass * ( 0.55 + 0.9 * smoothstep( 0.0, -0.03, d ) ) + 0.12 * exp( - max( 0.0, d ) * 40.0 ) );`,
};

// -- what lies open -----------------------------------------------------------------

/** The frame of the left upper arm or forearm at rest, as in android/limbs.ts: +y down the limb, +x along the hinge of the elbow. */
function limbFrame(plan: BodyPlan, limbName: 'upper' | 'fore'): { rows: number[]; at: Vec3; length: number } {
  const { shoulder, elbow, wrist, upperLength, foreLength } = armPlan(plan, 'L');
  const upper = elbow.clone().sub(shoulder).normalize();
  const hinge = wrist.clone().sub(shoulder).normalize().cross(upper).normalize();
  return limbName === 'upper'
    ? { rows: rowsOf(limbRotation(upper, hinge, new Quaternion())), at: shoulder.toArray(), length: upperLength }
    : { rows: rowsOf(limbRotation(wrist.clone().sub(elbow).normalize(), hinge, new Quaternion())), at: elbow.toArray(), length: foreLength };
}

/** The ball of the left shoulder, held by a ring, with the motor that lifts the arm. Smooth: anything finer would be lost at its size. */
function openShoulder(plan: BodyPlan): Shape {
  const { rows, at } = limbFrame(plan, 'upper');
  const r = plan.armRadius, ball = ballRadius(plan, BODY) * 0.94;
  const ring = torus(ball, 0.04).skin(GILT);
  const hub = lathe([[0, -0.05], [r * 0.6, -0.05], [r * 0.6, 0.03], [r * 0.46, 0.05], [r * 0.34, 0.05], [r * 0.3, 0.02], [0, 0.02]], 0.01);
  return join(
    // Just thick enough to touch the rubber of its bearing
    sphere(ball).skin(BALL),
    ring.rotate(0, 0, 26),
    hub.rotate(0, 0, -64).at(ball * 0.9, ball * 0.44, 0).skin(CORAL),
  ).place(rows, at);
}

/** Two bones, a motor and its cables: the right forearm between the elbow and the cuff. */
function openForearm(plan: BodyPlan): Shape {
  const { rows, at, length: F } = limbFrame(plan, 'fore');
  const r = plan.armRadius;
  const y0 = r * 0.5, y1 = F * 0.68;
  const cable = (x: number, z: number, radius: number, surface: Dye): Shape => tube([
    [x * 0.6, y0, z * 0.6, radius], [x * 1.15, y0 + 0.2, z * 1.15, radius], [x * 1.1, (y0 + y1) / 2 + 0.06, z, radius], [x * 0.8, y1, z * 0.8, radius],
  ]).skin(surface);
  const hoop = (y: number, size: number): Shape => torus(size, 0.021).at(0, y, 0).skin(GILT);
  return join(
    limb([r * 0.44, y0 - 0.06, -r * 0.1], [r * 0.3, y1, 0], 0.052, 0.04).skin(STEEL),
    limb([-r * 0.44, y0 - 0.06, r * 0.05], [-r * 0.3, y1, 0], 0.052, 0.04).skin(STEEL),
    // The motor
    cylinder(r * 0.4, F * 0.13, 0.03).at(0, F * 0.33, 0).skin(GUNMETAL),
    cylinder(r * 0.415, 0.03, 0.01).at(0, F * 0.26, 0).skin(CORAL),
    limb([0, F * 0.4, 0], [0, y1, 0], 0.03).skin(GILT),
    cable(r * 0.12, -r * 0.62, 0.027, VIOLET), cable(-r * 0.3, -r * 0.56, 0.021, CORAL), cable(r * 0.5, -r * 0.42, 0.018, PETROL),
    cable(0, r * 0.6, 0.027, VIOLET),
    hoop(F * 0.2, r * 0.72), hoop(F * 0.5, r * 0.66),
  ).place(rows, at).flipped();
}

/** The hub around the lens. */
function hub(plan: BodyPlan): Shape {
  const { at, normal } = coreSeat(plan, BODY);
  const plateau = lathe([[0.1, -0.08], [HUB.outer, -0.08], [HUB.outer, 0.01], [HUB.outer - 0.025, 0.034], [0.15, 0.04], [0.14, -0.08]], 0.008).skin(LAMPS);
  return join(plateau, torus(HUB.outer - 0.002, 0.016).at(0, 0.008, 0).skin(GILT)).rotate(90, 0, 0).place(facing(normal), at);
}

/** A strip of little lamps under the right collar bone. */
function statusStrip(plan: BodyPlan): Shape {
  const probe = new SurfaceProbe(chestForm(plan, BODY));
  const spots = [-0.14, 0.2, 0.5, 0.8, 1.14].map((t) =>
    probe.hit([STATUS.from[0] + (STATUS.to[0] - STATUS.from[0]) * t, STATUS.from[1] + (STATUS.to[1] - STATUS.from[1]) * t, 3], [0, 0, -1]).at);
  return tube(spots.map(([x, y, z]) => [x, y, z - 0.012, 0.046] as const), 4).skin(LAMPS);
}

/** Everything of the body that the kit does not make. */
export const openParts = (plan: BodyPlan): SculptPart[] => [
  { name: 'openShoulder', shape: openShoulder(plan), cell: 0.031, bones: 'upperL' },
  { name: 'openForearm', shape: openForearm(plan), cell: 0.0265, bones: 'foreR' },
  { name: 'hub', shape: hub(plan), cell: 0.028, bones: 'chest' },
  { name: 'status', shape: statusStrip(plan), cell: 0.022, bones: 'chest', boneMasks: followShoulders(plan, BODY) },
];
