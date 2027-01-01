// What makes one android's body different from another's, and the small
// tools its sculptors (body.ts, neck.ts, limbs.ts, hands.ts) share.

import type { Quaternion } from 'three';
import { Vector3 } from 'three';
import { halfSpace, type Shape, type Surface, type Vec3 } from '../sculpt/sdf';
import type { FlankLook } from './flank';
import type { PelvisForm } from './pelvis';

/**
 * The rigid pieces of a body. Each is sculpted in a frame of its own:
 * trunk and collar in seat space; arms with +y down the limb, +x outwards
 * along the hinge of the elbow, -z on the side the player sees when the arm
 * lies on the table; hands as in rig/hand.ts (right hand, +y along the
 * fingers, -z the back).
 */
export type Piece =
  | 'chest' | 'hips' | 'cap' | 'upper' | 'fore' | 'cuff' | 'hand' | 'palm' | 'finger' | 'tip';

export interface TrunkLook {
  /** Breadth of the rib cage and depth of the chest, 1 = slim adult. */
  breadth?: number;
  depth?: number;
  /** Fullness of the chest, 1 = softly modelled, 0 = flat. */
  fullness?: number;
  /** Half width of the dark waist. */
  waist?: number;
  /** Height of the arch of the chest shell over the belly, and of its lower ends at the sides. */
  arch?: { top: number; sides: number };
  /**
   * Outlines of the plates of the chest, seen from the front (x, y pairs, seat space), for the left
   * side. They may run out over the edge of the shell but must not touch each other.
   */
  plates?: readonly (readonly (readonly [number, number])[])[];
  /** A panel under the arm, below the plate; wants exactly one plate a side. */
  flank?: FlankLook;
}

/** A ring turned on a lathe. */
export interface Turned {
  /**
   * Radius and height above the end of the chest shell, in radii of the ball, whose middle is at height 0.75. Only the
   * visible side, from the outer edge over the top to where it touches the ball.
   */
  outline: readonly (readonly [number, number])[];
  surface: Partial<Surface>;
}

/** The lens in the chest. */
export interface CoreLook {
  /** A luminous inlay drawn on an unbroken shell in place of the separate lens. */
  inlaid?: boolean;
  /** Height on the breastbone. */
  y: number;
  /** Half width and half height. */
  size: readonly [number, number];
  /** 2 = round, 1.3 = a soft diamond, 4 = a cushion. */
  squareness?: number;
  /** Light at the bottom of the lens; default: the inner light's colour. */
  color?: number;
  /** Heart of the light. */
  hot: number;
}

export interface AndroidLook {
  /** The light plates. */
  shell: Partial<Surface>;
  /** The dark mechanism. */
  joint: Partial<Surface>;
  /** Pistons, hinge caps, thin rings. */
  trim: Partial<Surface>;
  /** The inner side of the upper arms, a panel beyond their seam; default: like the shell. */
  inlay?: Partial<Surface>;
  /** Vertebrae of the neck; default: like the joints. A little lighter they read better. */
  spine?: Partial<Surface>;
  /** Soft pads: finger tips and palm. */
  pad: Partial<Surface>;
  /** Cables of the neck, from the front to the back; the same ones left and right. */
  cables: readonly Partial<Surface>[];
  /** Size of the mesh cells of waist, hips and arms, 1 = as designed: a broad figure stays within the budget with a little more. The chest keeps its own, for its long cut edges. */
  grain?: number;
  /** Thickness of the arms, 1 = as in the plan. */
  girth?: number;
  /** Radius of the ball of the shoulder; default: made for the arms. */
  ball?: number;
  /** Rings between that ball and the chest; default: a rim like the trim, and a lip like the joints. */
  bearing?: readonly Turned[];
  /** Radius of the neck with everything on it. */
  neck?: number;
  trunk?: TrunkLook;
  /** What the pelvis is cut from; default: made for the waist. A pelvis of its own (`shape`) says here how large it is. */
  pelvis?: PelvisForm;
  core: CoreLook;
  /** How much of the inner light the seams of the forearms let through, 0..1. */
  accents?: number;
  /**
   * Last touch on a piece, or another one in its place; in the frame of the piece, before it is
   * mirrored. The piece has its surface already: recolour it with paint().
   */
  shape?(piece: Piece, shape: Shape): Shape;
  /** Colours in seat space, after mirroring: for figures whose sides differ. */
  paint?(piece: Piece, shape: Shape): Shape;
}

/** Each vertex belongs to the nearest bone alone. */
export const RIGID = 26;

export const both = (name: string): string[] => [`${name}L`, `${name}R`];

/** Everything beyond the plane through `point`, on the side `normal` points to: a straight cut. */
export const beyond = (normal: Vec3, point: Vec3): Shape => halfSpace([-normal[0], -normal[1], -normal[2]], point);

/** Matrix rows of a rotation, for Shape.place(). */
export function rowsOf(q: Quaternion): number[] {
  const x = new Vector3(1, 0, 0).applyQuaternion(q);
  const y = new Vector3(0, 1, 0).applyQuaternion(q);
  const z = new Vector3(0, 0, 1).applyQuaternion(q);
  return [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z];
}

export const mix = (a: Vec3, b: Vec3, t: number): Vec3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Hands a piece to the look for its last touch, and mirrors it. */
export function finish(look: AndroidLook, piece: Piece, shape: Shape, place: (s: Shape) => Shape): Shape {
  const own = look.shape ? look.shape(piece, shape) : shape;
  const seated = place(own);
  return look.paint ? look.paint(piece, seated) : seated;
}
