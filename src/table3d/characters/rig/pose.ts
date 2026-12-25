// What a pose is made of: numbered channels for body and face, and a target
// for each hand. Layers write into one Pose per frame, the later ones over
// the earlier; springs (Humanoid.ts) do the blending, so no layer needs to
// think about where the figure comes from.

import type { Glance } from '../face/Gaze';
import type { Vec3 } from '../sculpt/sdf';
import type { FingerPoseName } from './hand';

export const CHANNELS = [
  // Body, degrees: + leans towards the table / to its own left / turns to its own left
  'lean', 'sway', 'twist',
  /** Units: sits up (+) or slumps (-). */
  'rise',
  // Shoulders, units: up, and forward
  'shrugL', 'shrugR', 'pushL', 'pushR',
  // Head on top of where it looks, degrees: + nods down / turns to its left / tilts to its left. headOut in units.
  'nod', 'turn', 'tilt', 'headOut',
  // Face, 0..1 (a little beyond is fine)
  'jaw', 'smileL', 'smileR', 'frown', 'pucker', 'sneer', 'squint', 'puff',
  /** -1 lowered .. 0 .. 1 raised. */
  'browL', 'browR',
  /** -1 worried (inner ends up) .. 1 angry (inner ends down). */
  'browTilt',
  /** Upper lids: 0 closed .. 1 wide open. */
  'lidL', 'lidR',
  /** Lower lids: 0 .. 1 raised. */
  'lidLow',
  /** Slope of the lids, like browTilt. */
  'lidTilt',
  /** Pupil size, 1 = normal. */
  'pupil',
  // Ears, degrees: + turned back and flat; `earDrop` lets them hang sideways
  'earBackL', 'earBackR', 'earDrop',
  /** Tail, or what a figure has instead: liveliness 0..1. */
  'wag',
  /** Something of its own, 0..1, moved by the figure's frame(): Furbo lifts his cap. */
  'prop',
  /** More of the same, for figures with several tricks. */
  'prop2', 'prop3', 'prop4',
] as const;

export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_COUNT = CHANNELS.length;
export const channelIndex = Object.fromEntries(CHANNELS.map((c, i) => [c, i])) as Record<Channel, number>;

export type ChannelValues = Partial<Record<Channel, number>>;

/**
 * Where a hand goes, written for either hand: the first component points
 * away from the body's middle ("out"), then up, then towards the player.
 */
export interface HandPose {
  at: Vec3;
  /** 'seat': seat space. 'head': from the centre of the head, turning with it. 'chest': seat space, carried along with the chest. */
  frame?: 'seat' | 'head' | 'chest';
  /** Which spot of the hand is brought there (tip: of the index finger); default the palm. */
  touch?: 'palm' | 'tip' | 'wrist';
  /** Directions, out/up/forward. */
  fingers: Vec3;
  palm: Vec3;
  shape: FingerPoseName;
  /** 0 = elbow low, 1 = lifted out to the side. */
  elbow?: number;
}

/** A moment of a performance. What it leaves out stays as the key before it said. */
export interface Key extends ChannelValues {
  /** Seconds from the start. */
  at: number;
  /** Speed of the springs from here on, 1 = normal. */
  haste?: number;
  /** The hand that plays cards. null = back to its resting place. */
  free?: HandPose | null;
  /** The other hand; ignored while it holds cards. */
  hold?: HandPose | null;
  /** Both at once: mirrored, or the free one alone while the other holds cards. */
  both?: HandPose | null;
  /** While there are cards: shift of the fan (out, up, forward). */
  fan?: Vec3;
  /** Degrees the fan turns with the hand that holds it: its top towards the figure, round to its left, and rolling clockwise as the player sees it (all +). */
  fanTurn?: Vec3;
  look?: Glance | null;
  /** Hands swinging about their place (out, up, forward), times per second. */
  shake?: { by: Vec3; hz: number } | null;
  /** Hands waving about the palm. */
  wave?: { degrees: number; hz: number } | null;
  /** Channels swinging: laughter, shaking the head. */
  swing?: Partial<Record<Channel, readonly [amount: number, hz: number]>> | null;
  /** Fingers drumming, 0..1. */
  drum?: number;
}

export interface Clip {
  length: number;
  keys: readonly Key[];
}

/** Hands on the table. */
export const HANDS = {
  /** In front of the chest, at ease. */
  folded: { at: [0.46, 0.2, 1.72], fingers: [-0.9, -0.05, 0.42], palm: [0, -1, 0], shape: 'relaxed' },
  /** On the table, a little apart. */
  table: { at: [1.0, 0.19, 1.85], fingers: [-0.35, -0.05, 1], palm: [0, -1, 0], shape: 'relaxed' },
  shrug: { at: [1.85, 1.35, 1.6], fingers: [0.75, 0.2, 0.65], palm: [-0.1, 1, 0.25], shape: 'flat', elbow: 0.15 },
  up: { at: [1.95, 4.5, 0.9], fingers: [0.3, 1, 0.1], palm: [-0.25, 0, 1], shape: 'open', elbow: 0.6 },
  fistUp: { at: [1.65, 3.7, 1.15], fingers: [0.05, 1, 0.05], palm: [-0.6, 0, -0.8], shape: 'fist', elbow: 0.35 },
  fistLow: { at: [1.2, 1.75, 1.5], fingers: [-0.25, 0.9, 0.5], palm: [-0.5, 0.2, -0.8], shape: 'fist' },
  wave: { at: [1.75, 3.35, 1.35], fingers: [0.2, 1, 0], palm: [0, 0, 1], shape: 'open', elbow: 0.3 },
  /** "But what do you want?" */
  purse: { at: [1.15, 2.3, 2.1], fingers: [-0.15, 1, 0.1], palm: [-0.35, 0.05, -1], shape: 'purse' },
  kiss: { at: [0.04, -0.3, 1.6], frame: 'head', touch: 'tip', fingers: [-0.42, 0.88, 0.1], palm: [-0.25, 0.05, -1], shape: 'purse', elbow: 0.2 },
  fling: { at: [1.75, 2.9, 2.1], fingers: [0.4, 0.8, 0.45], palm: [0, 0.35, 1], shape: 'open', elbow: 0.4 },
  clap: { at: [0.15, 1.75, 1.95], fingers: [0, 0.85, 0.5], palm: [-1, 0, 0], shape: 'flat', elbow: 0.4 },
  /** Holding the head in despair. */
  temples: { at: [1.12, 0.5, 0.75], frame: 'head', fingers: [-0.25, 0.95, -0.2], palm: [-1, 0, -0.25], shape: 'open', elbow: 0.7 },
  /** Over the eyes. */
  face: { at: [0.16, 0.24, 1.42], frame: 'head', fingers: [-0.75, 0.62, -0.1], palm: [0.05, -0.1, -1], shape: 'flat', elbow: 0.25 },
  chin: { at: [0.12, -0.72, 1.2], frame: 'head', touch: 'tip', fingers: [-0.35, 0.9, -0.2], palm: [-0.15, 0.2, -1], shape: 'claw' },
  /** The cheek leans on the fist. */
  cheek: { at: [0.88, -0.78, 0.92], frame: 'head', fingers: [-0.1, 0.92, -0.3], palm: [-0.8, 0.1, -0.6], shape: 'fist' },
  point: { at: [0.75, 1.9, 2.4], fingers: [-0.12, 0.12, 1], palm: [-0.7, -0.7, 0], shape: 'point' },
  /** One finger up: no, no. */
  scold: { at: [1.4, 2.75, 1.9], fingers: [0, 1, 0.12], palm: [0, 0, 1], shape: 'point' },
  offer: { at: [1.25, 1.15, 2.35], fingers: [0.25, 0.1, 1], palm: [-0.25, 1, 0], shape: 'flat' },
  /** Knocking on the table. */
  slam: { at: [1.05, 0.3, 1.95], fingers: [-0.35, 0, 1], palm: [0, -1, 0], shape: 'fist' },
  raised: { at: [1.2, 1.5, 1.9], fingers: [-0.3, 0.4, 0.9], palm: [0, -1, 0.3], shape: 'fist', elbow: 0.4 },
  ring: { at: [1.15, 2.4, 2.0], fingers: [0.05, 1, 0.1], palm: [-0.35, 0, 1], shape: 'ring' },
  heart: { at: [0.2, 1.5, 1.05], fingers: [-0.85, 0.5, 0.1], palm: [0, 0, -1], shape: 'flat' },
} as const satisfies Record<string, HandPose>;
