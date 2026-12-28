// The way of a card from the fan to the table, for each manner of playing: a
// few knots in time and a smooth curve through them. The card's path is laid
// out exactly, for it has to leave the fan and to land to the frame; whoever
// holds it (rig/CardPlay.ts) follows. Pure numbers, in seat space.

import { CARD_H, CARD_T, CARD_W } from '../../space';
import { seeded } from '../../venues/kit/random';
import type { PlayManner } from '../Character';

/**
 * What moves along the path. The card's attitude is Ry(turn) Rx(-pitch) Rz(roll):
 * `turn` is where its face looks (0 = the player), `pitch` how far it leans
 * back (a quarter turn = lying face up). `tilt` is the angle of the hand against
 * the card, `side` its turn about the card's normal. `lean` and `nod` are degrees
 * the body adds.
 */
export const TRACKS = ['x', 'y', 'z', 'turn', 'pitch', 'roll', 'tilt', 'side', 'lean', 'nod'] as const;
export type Track = (typeof TRACKS)[number];
export type Spot = Record<Track, number>;

export interface Knot {
  /** Seconds from the start. */
  at: number;
  spot: Spot;
  /** Share of the passing speed on arrival and on leaving: 0 = at rest, 1 = flowing through. */
  arrive: number;
  leave: number;
  /** Not turning here, though it flows through. */
  level?: boolean;
}

/** Moments of the gesture, seconds from the start. */
export interface PlayTimes {
  /** The fingers have closed on the card. */
  grip: number;
  /** The card is clear of the fan. */
  out: number;
  /** It touches the table for the first time. */
  laid: number;
  /** The fingertips change over from the edge to the face of the card; never, if they do not. */
  press: number;
  pressed: number;
  /** The hand lets go. */
  release: number;
  /** The card lies where it belongs. */
  rest: number;
}

/** What a card that slides past others in the fan has to keep, or it would go through them. */
const ATTITUDE: ReadonlySet<Track> = new Set(['turn', 'pitch', 'roll']);

const FLAT = Math.PI / 2;
/** With its upper edge so far above the table a card is put down: there are fingers under it. */
const PROPPED = 0.1;
const NEVER = Infinity;

/** Each gesture as it is written down here: its length, and its moments. */
interface Written extends PlayTimes {
  sec: number;
}

const TIMES: Record<PlayManner, Written> = {
  lay: { sec: 1.2, grip: 0.27, out: 0.46, laid: 1.15, press: 1.17, pressed: 1.33, release: 1.55, rest: 1.52 },
  slide: { sec: 1.35, grip: 0.3, out: 0.52, laid: 0.88, press: 0.88, pressed: 1.01, release: 1.42, rest: 1.35 },
  // Plucked out
  toss: { sec: 1.2, grip: 0.19, out: 0.33, laid: 1.02, press: NEVER, pressed: NEVER, release: 0.76, rest: 1.14 },
  snap: { sec: 1.2, grip: 0.18, out: 0.34, laid: 1.02, press: NEVER, pressed: NEVER, release: 1.3, rest: 1.02 },
  // Drawn out slowly, and not in one go
  show: { sec: 1.5, grip: 0.34, out: 0.62, laid: 1.45, press: 1.47, pressed: 1.63, release: 1.85, rest: 1.82 },
};

/**
 * The same for a card that takes others: first the player sees which card it is, then which ones it takes
 * (CardTable.claims), and only then it comes down on them. And it does not linger there: they are waiting to be gathered.
 */
const TAKING: Record<PlayManner, Written> = {
  lay: { sec: 1.45, grip: 0.22, out: 0.36, laid: 1.43, press: NEVER, pressed: NEVER, release: 1.45, rest: 1.45 },
  slide: { sec: 1.6, grip: 0.23, out: 0.38, laid: 0.9, press: 0.9, pressed: 1.03, release: 1.6, rest: 1.58 },
  toss: { sec: 1.45, grip: 0.19, out: 0.33, laid: 1.39, press: NEVER, pressed: NEVER, release: 1.2, rest: 1.45 },
  snap: { sec: 1.45, grip: 0.18, out: 0.33, laid: 1.33, press: NEVER, pressed: NEVER, release: 1.45, rest: 1.33 },
  show: { sec: 1.6, grip: 0.27, out: 0.46, laid: 1.57, press: NEVER, pressed: NEVER, release: 1.6, rest: 1.6 },
};

const written = (manner: PlayManner, taking: boolean): Written => (taking ? TAKING : TIMES)[manner];

/** When things happen in a gesture that has `sec` seconds to bring the card down. The start is quicker or slower each time, by the `seed`. */
export function playTimes(manner: PlayManner, sec: number, taking: boolean, seed: number): PlayTimes {
  const { sec: length, ...moments } = written(manner, taking);
  const scale = sec / length;
  const out = {} as PlayTimes;
  for (const key of Object.keys(moments) as (keyof PlayTimes)[]) out[key] = moments[key] * scale;
  // What comes late out of the fan is not seen as long before it comes down
  const pace = 1 + (taking ? 0.1 : 0.17) * (2 * seeded(Math.floor(seed * 4294967296) ^ 0x7d1)() - 1);
  out.grip *= pace;
  out.out *= pace;
  return out;
}

export interface PathPlan {
  manner: PlayManner;
  seed: number;
  sec: number;
  taking: boolean;
  /** Where the card lies in the end: its centre, and its turn. */
  target: { x: number; y: number; z: number; yaw: number };
  /** x of the shoulder of the arm that plays. */
  shoulder: number;
  /** The cards stand in a rack and come out of it upwards; a hand gives them away sideways as well. */
  racked: boolean;
  /** Where a card is held up to be seen. */
  showAt: { x: number; y: number; z: number };
  /** Where a card that is pushed into place is put down first. */
  from: { x: number; z: number };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** How high the centre of a card must be for its lowest corner to stay above the cloth. */
export const clearance = (pitch: number, roll: number, scale = 1): number =>
  ((Math.abs(Math.cos(pitch) * Math.cos(roll)) * CARD_H + Math.abs(Math.cos(pitch) * Math.sin(roll)) * CARD_W) / 2 + CARD_T / 2) * scale + 0.003;

type Place = Pick<Spot, 'x' | 'y' | 'z' | 'turn' | 'pitch' | 'roll'>;

/** The spot `right` and `up` of a card's centre in its own plane, as seen by whoever looks at its face. */
function within({ x, y, z, turn, pitch, roll }: Place, right: number, up: number): { x: number; y: number; z: number } {
  const across = right * Math.cos(roll) - up * Math.sin(roll), along = right * Math.sin(roll) + up * Math.cos(roll);
  const back = -along * Math.sin(pitch);
  return { x: x + across * Math.cos(turn) + back * Math.sin(turn), y: y + along * Math.cos(pitch), z: z + back * Math.cos(turn) - across * Math.sin(turn) };
}

/** So deep the hand reaches over the edge of a card it holds: up to the root of the thumb. */
const DEEP = 0.24;

/** Where on a card the hand holds it that comes over its edge with this `side`: near the middle of the upper edge, the corner, or high up on the long edge. */
export function gripPoint<P extends { x: number; y: number }>(side: number, scale: number, out: P): P {
  const x = -Math.sin(side), y = Math.cos(side);
  // Seen from a point above the middle of the card
  const above = 0.5;
  const deep = DEEP / scale * Math.max(Math.abs(x), Math.abs(y));
  const far = Math.min((CARD_W / 2 - deep) / Math.max(1e-6, Math.abs(x)), (y > 0 ? CARD_H / 2 - deep - above : CARD_H) / Math.max(1e-6, Math.abs(y)));
  out.x = x * far * scale;
  out.y = (above + y * far) * scale;
  return out;
}

/** The forearm comes from about here: beside the shoulder, low, in front of the chest. */
const ELBOW = { out: 0.1, y: 0.9, z: 0.6 } as const;

/** What a wrist can do. */
const SIDE = { least: -1.9, most: 0.75 } as const;

/** `side` with which the hand on a card's upper edge carries on the line of the forearm. */
export function reachSide(card: Place, shoulder: number): number {
  const { x, y, z } = card;
  const edge = within(card, 0, 0.84), right = within(card, 1, 0), up = within(card, 0, 1);
  const dx = edge.x - shoulder + ELBOW.out, dy = edge.y - ELBOW.y, dz = edge.z - ELBOW.z;
  const along = dx * (right.x - x) + dy * (right.y - y) + dz * (right.z - z);
  const down = dx * (up.x - x) + dy * (up.y - y) + dz * (up.z - z);
  const side = Math.atan2(along, -down);
  // Past the back of the hand it is the near end of what a wrist can do
  return clamp(side > SIDE.most + Math.PI / 2 ? side - 2 * Math.PI : side, SIDE.least, SIDE.most);
}

/** How far a card is drawn out of the fan before it goes anywhere else, in its own plane, so that it slides past its neighbours. */
interface Pull {
  right: number;
  up: number;
  roll: number;
  /** Up out of a rack. */
  rack: number;
}
/** Towards the hand that plays: straight up, the arm would come before the face. */
const PULLS: Record<PlayManner, Pull> = {
  lay: { right: 1, up: 0.08, roll: -0.1, rack: 0.732 },
  slide: { right: 1.1, up: -0.05, roll: -0.05, rack: 0.66 },
  toss: { right: 1.25, up: 0.1, roll: -0.3, rack: 0.78 },
  snap: { right: 1.05, up: 0.2, roll: -0.1, rack: 0.8 },
  show: { right: 1, up: 0.1, roll: -0.05, rack: 0.78 },
};

/** `fan`: the card in the fan, as its first knot; it is kept and may be moved until the card is gripped. */
export function playPath(plan: PathPlan, fan: Spot): Knot[] {
  const { manner, sec, taking, target: e, shoulder, showAt, from, racked } = plan;
  const scale = sec / written(manner, taking).sec;
  const times = playTimes(manner, sec, taking, plan.seed);
  const random = seeded(Math.floor(plan.seed * 4294967296) ^ 0x51ab);
  /** Something between -1 and 1. */
  const about = () => random() * 2 - 1;
  const knots: Knot[] = [];
  const knot = (at: number, spot: Spot, arrive = 1, leave = arrive) => knots.push({ at, spot, arrive, leave });
  /** Out from between the others. */
  const clear = (lean: number) => knots.push({ at: times.out, spot: drawn(1, lean), arrive: 1, leave: 1, level: !racked });
  /** A moment as written above. */
  const beat = (at: number) => at * scale;
  const natural = (spot: Spot): Spot => ({ ...spot, side: reachSide(spot, shoulder) });
  const propped = (spot: Spot): Spot => (racked ? spot : { ...spot, pitch: FLAT - PROPPED });

  // The hand comes from its shoulder, whichever way the card lies
  const side = clamp(0.75 * Math.atan2(e.x - shoulder, e.z), -0.6, 0.75) - e.yaw + 0.08 * about();
  const down: Spot = { x: e.x, y: e.y, z: e.z, turn: e.yaw, pitch: FLAT, roll: 0, tilt: 0.92 + 0.08 * about(), side, lean: 0, nod: -6 };
  /** 0..1: the arm has to go right across the body, round in front of the hand with the fan and below the face. */
  const round = clamp((e.x - 0.4) / 1.6, 0, 1);
  const lift = 0.34 * about();
  const bow = 0.3 * about();
  /** Out of the fan, all the way (1) or in part. */
  const pull = PULLS[manner], more = 1 + 0.12 * about();
  const drawn = (part: number, lean: number): Spot => {
    const roll = fan.roll + part * (racked ? 0 : pull.roll);
    // Level, however slanting the card stands in the fan
    const plane = { ...fan, roll: 0 };
    const out = racked ? within(plane, 0.12 * part, pull.rack * more * part) : within(plane, pull.right * more * part, pull.up * more * part);
    return { ...fan, ...out, roll, lean };
  };
  /** Partly turned over: 0 = as in the fan, 1 = as on the table. */
  const turned = (share: number) => mix(fan.turn, e.yaw, share);

  knot(times.grip, fan, 0, 0.5);
  if (taking) {
    // Turned towards the player's eyes, which look down on the table
    const facing = { turn: 0.1 * about(), pitch: 0.55 + 0.05 * about() };
    /** Away from the fan, and held by its corner from beside it: from above, the arm would come before the face. */
    const aside = -0.85, beside = 1.12;
    /** Not yet over the cards that lie there. */
    const before = Math.min(e.z - 0.95, mix(fan.z, e.z, 0.6));
    switch (manner) {
      case 'lay': {
        clear(0);
        const seen: Spot = {
          ...down, ...facing, x: clamp(mix(fan.x, e.x, 0.6), -1.3, aside) + 0.5 * bow, y: 1.2 + 0.4 * lift, z: Math.min(2.5, before), roll: 0.1 * about(), tilt: 0.5, side: beside,
        };
        knot(beat(0.58), seen, 0.5);
        // On its way already, but still in full view
        knot(beat(1.18), {
          ...seen, x: mix(seen.x, e.x, 0.36), y: mix(seen.y, e.y, 0.1), z: Math.min(2.7, before), turn: 0.5 * (seen.turn + e.yaw), pitch: 0.72, roll: 0.5 * seen.roll, side: mix(beside, side, 0.3),
        }, 0.8);
        break;
      }
      case 'slide': {
        clear(0);
        const near: Spot = { ...down, x: from.x, y: 0.032, z: from.z, turn: e.yaw + 0.16 * about(), side: side * 0.5 };
        knot(beat(0.58), {
          ...near, ...facing, x: Math.min(mix(fan.x, near.x, 0.7), aside), y: 1 + 0.3 * lift, z: near.z - 0.1, pitch: 0.7, roll: 0.08 * about(), tilt: 0.35, side: mix(beside, near.side, 0.3),
        });
        knot(times.laid, propped(near), 0.1, 0);
        knot(times.pressed, near, 0);
        knot(mix(times.pressed, times.rest, 0.62), {
          ...near, x: mix(near.x, e.x, 0.55), z: mix(near.z, e.z, 0.55), turn: mix(near.turn, e.yaw, 0.8), side: mix(near.side, side, 0.6), lean: 4,
        });
        knot(times.rest, { ...down, lean: 7 }, 0);
        break;
      }
      case 'toss': {
        clear(-1);
        const spin = 0.85 + 0.35 * about();
        // Wound up beside the chest, with its face to the front
        const held = natural({
          ...down, ...facing, x: (racked ? -0.4 : -1) + bow, y: 1.6 + 0.5 * lift, z: racked ? 1.95 : 2.35, roll: 0.12, tilt: 0.6, lean: -2, nod: -3,
        });
        knot(beat(0.55), held, 0.4);
        knot(beat(1.01), { ...held, x: held.x - 0.12, y: held.y + 0.12, z: held.z - 0.15, pitch: held.pitch + 0.15, lean: -6 }, 0.2);
        const away: Spot = {
          ...down, x: mix(shoulder * 0.55, e.x, 0.42), y: 0.62 + 0.12 * about(), z: mix(2.1, e.z, 0.42), turn: e.yaw + spin, pitch: 1.42, tilt: 1.15, side: side - spin * 0.6, lean: 4,
        };
        knot(times.release, away, 1.15);
        knot(beat(1.33), { ...down, x: mix(away.x, e.x, 0.74), y: e.y + 0.11, z: mix(away.z, e.z, 0.74), turn: e.yaw + spin * 0.25, pitch: 1.53 });
        knot(times.rest, down, 0);
        break;
      }
      case 'snap': {
        clear(-2);
        // Up beside the head: this one! And down with a blow
        const high: Spot = {
          ...down, ...facing, x: shoulder - 0.35 + 0.05 * e.x + 0.5 * round + bow * 0.4, y: 2.15 + 0.4 * lift - 0.45 * round, z: 1.5 + 0.62 * round, turn: 0.15, pitch: 0.4,
          roll: -0.2, tilt: 0.6, side: 1.15, lean: -4, nod: -5,
        };
        knot(beat(0.55), { ...high, x: Math.min(high.x + 0.1, -1), y: high.y - 0.25, z: high.z + 0.8 }, 0.6);
        knot(beat(1.05), { ...high, y: high.y + 0.1, z: high.z - 0.15, pitch: 0.3, roll: -0.25, lean: -8 }, 0.1);
        // No braking: the table stops it
        knot(times.laid, { ...down, tilt: 0.7, lean: 6, nod: 1 }, 1.7, 0);
        break;
      }
      case 'show': {
        // Half out it stops for a moment: this one?
        knot(mix(times.grip, times.out, 0.42), drawn(0.5, 0), 0.15);
        clear(0);
        // Held by its corner from beside it, so that nothing hides the face behind
        const seen: Spot = {
          ...down, ...facing, x: showAt.x + 0.2 * about(), y: showAt.y + 0.12 * about(), z: showAt.z, turn: 0.16 + 0.1 * about(), roll: -0.07 + 0.09 * about(), tilt: 0.6, side: 1.15, nod: -3,
        };
        knot(beat(0.63), { ...seen, x: Math.min(seen.x, -1), y: seen.y - 0.2, z: seen.z + 0.35 }, 0.5);
        knot(beat(0.85), seen, 0.3);
        knot(beat(1.16), { ...seen, y: seen.y + 0.06, z: seen.z + 0.12, roll: seen.roll + 0.05, pitch: 0.5 }, 0.3);
        knot(beat(1.38), {
          ...down, x: mix(seen.x, e.x, 0.6) + bow * 0.4, y: mix(seen.y, e.y, 0.45) + 0.12, z: Math.min(mix(seen.z, e.z, 0.6), before + 0.3), turn: 0.05, pitch: 1.05, side: mix(seen.side, side, 0.6),
        });
        break;
      }
    }
    if (manner === 'lay' || manner === 'show') {
      knot(times.laid, propped(down), 0.12, 0);
      knot(times.rest, down, 0);
    }
    return knots;
  }
  switch (manner) {
    case 'lay': {
      clear(0);
      knot(beat(0.74), natural({
        ...down, x: mix(fan.x, e.x, 0.52 - 0.3 * round) + bow, y: 1.2 - 0.3 * round + 0.5 * lift, z: mix(fan.z, e.z, 0.46 + 0.2 * round) + 0.1,
        turn: turned(0.6 + 0.06 * about()), pitch: 0.92 + 0.1 * about(), roll: 0.1 * about(), tilt: 0.45,
      }));
      knot(beat(0.97), {
        ...down, x: mix(fan.x, e.x, 0.93), y: e.y + 0.42 + 0.1 * lift, z: e.z - 0.3, turn: turned(0.94), pitch: 1.24, tilt: 0.85, side: side * 0.85,
      });
      // Not quite in its place at first: the fingertips see to that
      const askew = { ...down, x: e.x + 0.055 * about(), z: e.z - (0.05 + 0.04 * random()), turn: e.yaw + 0.045 * about() };
      knot(times.laid, propped(askew), 0.12, 0);
      knot(times.pressed, askew, 0);
      knot(times.rest, down, 0);
      break;
    }
    case 'slide': {
      clear(0);
      const near: Spot = { ...down, x: from.x, y: 0.032, z: from.z, turn: e.yaw + 0.16 * about(), side: side * 0.5 };
      knot(beat(0.72), natural({
        ...near, x: mix(fan.x, near.x, 0.62), y: 0.72 + lift * 0.3, z: near.z + 0.25, turn: turned(0.66), pitch: 0.95, roll: 0.08 * about(), tilt: 0.35,
      }));
      knot(times.laid, propped(near), 0.1, 0);
      knot(times.pressed, near, 0);
      knot(mix(times.pressed, times.rest, 0.5), {
        ...near, x: mix(near.x, e.x, 0.66), z: mix(near.z, e.z, 0.66), turn: mix(near.turn, e.yaw, 0.8), side: mix(near.side, side, 0.6), lean: 4,
      });
      knot(times.rest, { ...down, lean: 7 }, 0);
      break;
    }
    case 'toss': {
      clear(-1);
      const spin = 0.85 + 0.35 * about();
      // Wound up beside the chest, then away
      knot(beat(0.54), natural({
        ...down, x: (racked ? -0.4 : -1) + bow, y: 1.7 + lift * 0.5, z: racked ? 1.95 : 2.35, turn: turned(0.5), pitch: 0.85, roll: 0.12, tilt: 0.6, lean: -4, nod: -3,
      }), 0.6);
      const away: Spot = {
        ...down, x: mix(shoulder * 0.55, e.x, 0.42), y: 0.62 + 0.12 * about(), z: mix(2.1, e.z, 0.42), turn: e.yaw + spin, pitch: 1.42, tilt: 1.15, side: side - spin * 0.6, lean: 4,
      };
      knot(times.release, away, 1.15);
      knot(beat(0.93), { ...down, x: mix(away.x, e.x, 0.74), y: e.y + 0.11, z: mix(away.z, e.z, 0.74), turn: e.yaw + spin * 0.25, pitch: 1.53 });
      knot(times.rest, down, 0);
      break;
    }
    case 'snap': {
      clear(-2);
      // Out to the side and back over the shoulder in one swing, only its back to be seen; the blow turns it over
      const high: Spot = {
        ...down, x: shoulder - 0.35 + 0.05 * e.x + 0.5 * round + bow * 0.4, y: 2.15 + lift * 0.4 - 0.45 * round, z: 1.35 + 0.65 * round, turn: turned(0.1), pitch: -0.25, roll: -0.25, tilt: 0.6, side: -1.6,
        lean: -8, nod: -7,
      };
      knot(beat(0.54), { ...high, x: mix(fan.x, high.x, 0.66), y: 1.95 + lift * 0.3, z: 1.75, turn: turned(0.05), pitch: 0, lean: -3, nod: -4 });
      knot(beat(0.74), high, 0.1);
      // No braking: the table stops it
      knot(times.laid, { ...down, tilt: 0.7, lean: 6, nod: 1 }, 1.7, 0);
      break;
    }
    case 'show': {
      // Half out it stops for a moment: this one?
      knot(mix(times.grip, times.out, 0.42), drawn(0.5, 0), 0.15);
      clear(0);
      // Held by its corner from beside it, so that nothing hides the face behind
      const seen: Spot = {
        ...down, x: showAt.x + 0.2 * about(), y: showAt.y + 0.12 * about(), z: showAt.z, turn: 0.16 + 0.1 * about(), pitch: 0.55, roll: -0.07 + 0.09 * about(),
        tilt: 0.6, side: 1.15, nod: -3,
      };
      knot(beat(0.8), { ...seen, x: seen.x + 0.3, y: seen.y - 0.25, z: seen.z + 0.25, turn: turned(0.6), side: 0 });
      knot(beat(0.96), seen, 0.2);
      knot(beat(1.12), { ...seen, y: seen.y + 0.05, z: seen.z - 0.06, roll: seen.roll + 0.05, pitch: 0.5 }, 0.3);
      knot(beat(1.29), {
        ...down, x: mix(seen.x, e.x, 0.6) + bow * 0.4, y: mix(seen.y, e.y, 0.5) + 0.12, z: mix(seen.z, e.z, 0.6), turn: 0.05, pitch: 1.1, side: mix(seen.side, side, 0.6),
      });
      const askew = { ...down, x: e.x + 0.05 * about(), z: e.z - 0.07, turn: e.yaw + 0.04 * about() };
      knot(times.laid, propped(askew), 0.12, 0);
      knot(times.pressed, askew, 0);
      knot(times.rest, down, 0);
      break;
    }
  }
  return knots;
}

/** The spot on the curve at this moment. */
export function along(knots: readonly Knot[], time: number, out: Spot): Spot {
  const last = knots.length - 1;
  let i = 0;
  while (i < last - 1 && time >= knots[i + 1].at) i += 1;
  const a = knots[i], b = knots[i + 1];
  const span = b.at - a.at;
  const u = clamp((time - a.at) / span, 0, 1);
  const u2 = u * u, u3 = u2 * u;
  for (const track of TRACKS) {
    const va = a.spot[track], vb = b.spot[track];
    // Speeds at the two ends: of the chord between their neighbours
    const before = i > 0 ? (vb - knots[i - 1].spot[track]) / (b.at - knots[i - 1].at) : (vb - va) / span;
    const after = i + 1 < last ? (knots[i + 2].spot[track] - va) / (knots[i + 2].at - a.at) : (vb - va) / span;
    const turns = ATTITUDE.has(track);
    out[track] = (2 * u3 - 3 * u2 + 1) * va + (turns && a.level ? 0 : (u3 - 2 * u2 + u) * span * before * a.leave)
      + (3 * u2 - 2 * u3) * vb + (turns && b.level ? 0 : (u3 - u2) * span * after * b.arrive);
  }
  return out;
}
