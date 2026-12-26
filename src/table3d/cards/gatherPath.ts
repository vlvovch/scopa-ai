// The way over the table on which taken cards are gathered: from the first
// card past all the others to the pile, and how far along it one is at any
// moment. Pure numbers in the plane of the table (x, z); gather.ts puts the
// cards and the hand on it.

export interface Point {
  x: number;
  z: number;
  /** Of the card that lies there, if it is not 1. */
  scale?: number;
}

/**
 * How far beside a card one may pass and still take it along: packet and card
 * are taller than wide, so there is more room lengthwise.
 */
const CATCH = { x: 0.5, z: 0.9 };
/** The packet leaves the table about a card's width before the pile. */
const RUN_UP = 1.32;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Pulls the way tight like a string: past every card near enough, not over its centre. */
function tighten(cards: readonly Point[], end: Point): Point[] {
  const way = cards.map(({ x, z }) => ({ x, z }));
  for (let round = 0; round < 14; round++) {
    for (let i = 1; i < way.length; i++) {
      const next = way[i + 1] ?? end;
      const dx = mix(way[i - 1].x, next.x, 0.5) - cards[i].x;
      const dz = mix(way[i - 1].z, next.z, 0.5) - cards[i].z;
      const over = Math.max(1, Math.hypot(dx / CATCH.x, dz / CATCH.z) / (cards[i].scale ?? 1));
      way[i].x = cards[i].x + dx / over;
      way[i].z = cards[i].z + dz / over;
    }
  }
  return way;
}

/** Length of a way, and something for every turn: an arm likes wide curves. */
function effort(way: readonly Point[], end: Point): number {
  let sum = 0;
  let heading: number | null = null;
  for (let i = 0; i < way.length; i++) {
    const next = way[i + 1] ?? end;
    const length = apart(way[i], next);
    sum += length;
    if (length < 0.05) continue;
    const angle = Math.atan2(next.z - way[i].z, next.x - way[i].x);
    if (heading !== null) {
      const turn = Math.abs(angle - heading) % (2 * Math.PI);
      sum += 0.7 * Math.min(turn, 2 * Math.PI - turn);
    }
    heading = angle;
  }
  return sum;
}

function* permutations(list: readonly number[]): Generator<number[]> {
  if (list.length <= 1) yield [...list];
  for (const first of list) {
    for (const rest of permutations(list.filter((i) => i !== first))) yield [first, ...rest];
  }
}

/** Orders worth trying: all of them for a few cards, sweeps in every direction for many. */
function* candidates(cards: readonly Point[], rest: readonly number[]): Generator<number[]> {
  if (rest.length <= 4) {
    yield* permutations(rest);
    return;
  }
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * 2 * Math.PI;
    const along = ({ x, z }: Point) => x * Math.cos(angle) + z * Math.sin(angle);
    yield [...rest].sort((a, b) => along(cards[a]) - along(cards[b]));
  }
}

/** The order in which the cards are picked up on the way to the pile; `first` if it is settled which one leads. */
export function sweepOrder(cards: readonly Point[], pile: Point, first?: number): number[] {
  const all = cards.map((_, i) => i);
  let best = all;
  let least = Infinity;
  for (const order of candidates(cards, first === undefined ? all : all.filter((i) => i !== first))) {
    if (first !== undefined) order.unshift(first);
    const cost = effort(tighten(order.map((i) => cards[i]), pile), pile);
    if (cost < least - 1e-9) {
      least = cost;
      best = order;
    }
  }
  return best;
}

export interface WayPlan {
  /** In the order they are taken. */
  cards: readonly Point[];
  pile: Point;
  /** Which way the owner of the pile sits: -1 = far side (the opponent), 1 = near side. */
  side: 1 | -1;
  /** The owner's own edge of the way: nothing is drawn further back than this z. */
  edge: number;
  /** The hand gets no further than this x with the packet: the rest of the way it is thrown. */
  reach?: number;
}

const STEPS = 14;

/** A smooth curve past all cards to the pile, measured by its length. */
export class Way {
  /** Distances from the start at which each card is taken along. */
  readonly stops: number[];
  /** Where the packet leaves the table, and the pile. */
  readonly exit: number;
  readonly length: number;
  private readonly x: Float64Array;
  private readonly z: Float64Array;
  private readonly at: Float64Array;

  constructor({ cards, pile, side, edge, reach = Infinity }: WayPlan) {
    const past = tighten(cards, pile);
    const last = past[past.length - 1];
    const gap = apart(last, pile);
    // Close to the pile already: just enough of a start to turn the packet over
    const share = Math.min(1 - Math.min(0.3, 0.25 / gap), RUN_UP / gap);
    const back = (z: number) => (side < 0 ? Math.max(z, edge) : Math.min(z, edge));
    const exit = {
      x: Math.min(mix(pile.x, last.x, share), Math.max(reach, last.x + 0.1)), z: back(mix(pile.z, last.z, share * 0.8)),
    };
    const knots = [...past];
    const pull = apart(last, exit);
    if (pull > 1.5) {
      // Drawn in towards the owner first, then across: the arm swings about its shoulder
      knots.push({ x: mix(last.x, exit.x, 0.5), z: back(mix(last.z, exit.z, 0.62) + side * 0.1 * pull) });
    }
    knots.push(exit, pile);

    const count = (knots.length - 1) * STEPS + 1;
    this.x = new Float64Array(count);
    this.z = new Float64Array(count);
    this.at = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const k = Math.min(knots.length - 2, Math.floor(i / STEPS));
      curve(knots, k, i / STEPS - k, i, this.x, this.z);
      if (i > 0) this.at[i] = this.at[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]);
    }
    this.stops = past.map((_, i) => this.at[i * STEPS]);
    this.exit = this.at[(knots.length - 2) * STEPS];
    this.length = this.at[count - 1];
  }

  /** The point at this distance from the start. */
  point(distance: number, out: Point): Point {
    const { x, z, at } = this;
    let low = 0;
    let high = at.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (at[middle] <= distance) low = middle;
      else high = middle;
    }
    const span = at[high] - at[low];
    const u = span > 1e-9 ? Math.min(1, Math.max(0, (distance - at[low]) / span)) : 0;
    out.x = mix(x[low], x[high], u);
    out.z = mix(z[low], z[high], u);
    return out;
  }
}

/** Centripetal Catmull-Rom between knots k and k + 1: no loops, however unevenly they lie. */
function curve(knots: readonly Point[], k: number, t: number, i: number, x: Float64Array, z: Float64Array): void {
  const b = knots[k], c = knots[k + 1];
  const a = knots[k - 1] ?? { x: 2 * b.x - c.x, z: 2 * b.z - c.z };
  const d = knots[k + 2] ?? { x: 2 * c.x - b.x, z: 2 * c.z - b.z };
  const ab = Math.sqrt(apart(a, b)) + 1e-3, bc = Math.sqrt(apart(b, c)) + 1e-3, cd = Math.sqrt(apart(c, d)) + 1e-3;
  const t2 = t * t, t3 = t2 * t;
  const along = (axis: 'x' | 'z') => {
    const chord = c[axis] - b[axis];
    const m0 = chord + bc * ((b[axis] - a[axis]) / ab - (c[axis] - a[axis]) / (ab + bc));
    const m1 = chord + bc * ((d[axis] - c[axis]) / cd - (d[axis] - b[axis]) / (bc + cd));
    return (2 * t3 - 3 * t2 + 1) * b[axis] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[axis] + (t3 - t2) * m1;
  };
  x[i] = along('x');
  z[i] = along('z');
}

/** A moment, how far one has got by then, and the share of the passing speed that is kept there. */
export interface Beat {
  at: number;
  value: number;
  flow: number;
}

/** Something that only ever grows, from beat to beat, without jumps in speed. */
export class Progress {
  private readonly speeds: number[];

  constructor(private readonly beats: readonly Beat[]) {
    const slopes = beats.slice(1).map((b, i) => (b.value - beats[i].value) / Math.max(1e-6, b.at - beats[i].at));
    this.speeds = beats.map(({ flow }, i) => {
      const before = slopes[i - 1] ?? slopes[i];
      const after = slopes[i] ?? slopes[i - 1];
      // More than three times the slower side would overshoot
      return Math.min(flow * 0.5 * (before + after), 3 * Math.min(before, after));
    });
  }

  value(time: number): number {
    const { beats, speeds } = this;
    const last = beats.length - 1;
    if (time <= beats[0].at) return beats[0].value;
    if (time >= beats[last].at) return beats[last].value;
    let i = 0;
    while (time >= beats[i + 1].at) i += 1;
    const a = beats[i], b = beats[i + 1];
    const span = b.at - a.at;
    const u = (time - a.at) / span;
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a.value + (u3 - 2 * u2 + u) * span * speeds[i]
      + (3 * u2 - 2 * u3) * b.value + (u3 - u2) * span * speeds[i + 1];
  }
}
