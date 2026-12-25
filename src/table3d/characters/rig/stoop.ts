// How a seated figure gets its playing hand to places the arm alone cannot
// reach: it leans over the table, turns the shoulder towards the place and,
// for the farthest cards, gets up from its chair a little. Pure numbers, seat
// space; the arm is the figure's right one, at negative x.

export interface Stoop {
  /** Degrees, as the channels of the same names (pose.ts). */
  lean: number;
  twist: number;
  sway: number;
  /** Of the right shoulder, units. */
  push: number;
  /** The hips leave the chair: towards the table, up, and sideways. */
  forward: number;
  rise: number;
  across: number;
}

export const upright = (): Stoop => ({ lean: 0, twist: 0, sway: 0, push: 0, forward: 0, rise: 0, across: 0 });

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** `wrist`: where it should get to; `shoulder` at rest; `arm`: its length. */
export function stoop(
  wrist: { x: number; y: number; z: number }, shoulder: { x: number; y: number; z: number }, arm: number, out: Stoop,
): Stoop {
  const { x, z } = wrist;
  const far = Math.hypot(x - shoulder.x, wrist.y - shoulder.y, z - shoulder.z) / arm;
  const need = clamp((far - 0.85) / 0.65, 0, 1), up = clamp((far - 1.1) / 0.7, 0, 1);
  // Across the body the whole chest turns; out to its own side there is less to gain
  const side = Math.atan2(x + 0.2, Math.max(0.5, z)) * (180 / Math.PI);
  out.lean = 34 * need + 6 * up;
  out.twist = need * (side > 0 ? Math.min(62, side * 1.1 + 10) : 12 + side * 0.15);
  out.sway = need * clamp(x * 5, -14, 0) + up * clamp((x - 1.8) * 8, 0, 15);
  // Hardly at all: the arm would come out of its socket
  out.push = 0.03 * need;
  out.forward = 1.1 * up;
  out.rise = 0.3 * up;
  out.across = up * clamp(x * 0.42, -0.9, 1.3);
  return out;
}

const smooth = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * With the hand high up (at the fan, or showing a card) it is the shoulder
 * that comes round, not the head that goes down to it; and if the arm crosses
 * under the chin the head leans out of its way.
 */
export function keepClear({ x, y }: { x: number; y: number }, body: Stoop): Stoop {
  const up = smooth((y - 0.9) / 1.1), under = up * smooth((x + 0.2) / 0.8), down = 1 - 0.75 * up;
  body.lean = body.lean * down - 9 * under;
  body.sway = body.sway * down - 12 * under;
  body.forward *= down;
  body.rise *= down;
  body.across *= down;
  return body;
}
