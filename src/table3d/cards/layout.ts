// Where every card belongs, for any window shape. Pure numbers, no three.js:
// the camera of stage/framing.ts decides what is visible, everything else
// follows from that. Two arrangements: "wide" has the deck and the piles
// beside the table cards, "tall" (phones held upright) puts them in the
// corners of the table. All cards on the table come from one pack: they are
// truly the same size, and what lies further away looks smaller, as it does on
// any table. No place makes up for its distance. Two exceptions: the stacks right
// beside the player's hand are a little smaller (STACK), being the nearest of all;
// and in Briscola on a phone the deck is smaller, and the trick larger (NARROW).

import type { Seat, TableSnapshot } from '../contract';
import { CARD_H, CARD_T, CARD_W, CHARACTER, OPPONENT_SEAT, TABLE } from '../space';
import { framingFor } from '../stage/framing';

/**
 * A card lying on the table: its centre, and `yaw` around the vertical axis
 * (0 = its top points away from the player, positive turns it to the left).
 */
export interface LyingPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  faceUp: boolean;
}

/**
 * A card held upright: its centre in the holder's frame (+y along the cards,
 * +z towards the player), `roll` in the plane of the card (positive leans it
 * to the left).
 */
export interface HeldPose {
  x: number;
  y: number;
  z: number;
  roll: number;
  scale: number;
}

interface Spot {
  x: number;
  z: number;
  yaw: number;
}

/** For cards of scale 1. */
interface Offset {
  x: number;
  z: number;
}

/** A stack of cards. */
interface StackSpot extends Spot {
  scale: number;
  /** Where the number of its cards is shown, from its middle. */
  label?: Offset;
}

/** A won pile: the card of the first scopa, which lies across it, from its middle, and how much further on the next one lies. */
interface PileSpot extends StackSpot {
  scopa: Offset;
  next: Offset;
}

/** Rows and columns for the cards on the table, all of them of one size. */
export interface SlotGrid {
  rows: number;
  cols: number;
  scale: number;
  /** From column to column. */
  pitch: number;
  /** The middle of the rows; 0 if left out. */
  x?: number;
  /** Where each row lies, from the far side of the table to the near one. */
  lines: readonly number[];
  /** Its cards had to become much smaller than the stacks: as soon as there are few enough again, the table leaves it. */
  small?: boolean;
  /** Where the first of the opponent's scopas lies while there is a card at the end of the far row (TableSlots.atPile). */
  scopa?: Offset;
}

export interface Slot {
  row: number;
  col: number;
}

export interface TableLayout {
  view: View;
  wide: boolean;
  /** Ever larger grids: the table moves on to the next one when it is full. */
  grids: SlotGrid[];
  /** By dealer: the deck lies on the dealer's side. */
  deck: Record<Seat, StackSpot>;
  pile: Record<Seat, PileSpot>;
  trick: { z: number; scale: number; /** How far it lies from the middle, away from the deck. */ aside: number };
  hand: {
    /** Share of the window height above it, at rest. */
    top: number;
    /** Distance from the camera. The cards are scaled down to be held this close. */
    depth: number;
    scale: number;
    /** Camera-space height of a middle card's centre. */
    y: number;
    pitch: number;
  };
}

// ---------------------------------------------------------------------------
// Camera maths
// ---------------------------------------------------------------------------

export interface View {
  aspect: number;
  /** Tangent of half the vertical field of view. */
  tan: number;
  eye: readonly [number, number, number];
  /** Unit vectors; the camera never turns sideways, so x is always 0. */
  forward: readonly [number, number, number];
  up: readonly [number, number, number];
}

export function viewFor(aspect: number): View {
  const { position, target, fov } = framingFor(aspect);
  const dy = target[1] - position[1];
  const dz = target[2] - position[2];
  const length = Math.hypot(dy, dz);
  const fy = dy / length;
  const fz = dz / length;
  return {
    aspect,
    tan: Math.tan((fov * Math.PI) / 360),
    eye: position,
    forward: [0, fy, fz],
    up: [0, -fz, fy],
  };
}

/** World position to window coordinates: 0..1 from the left and from the top. */
export function project(view: View, x: number, y: number, z: number): { x: number; y: number } {
  const ry = y - view.eye[1];
  const rz = z - view.eye[2];
  const depth = ry * view.forward[1] + rz * view.forward[2];
  const height = ry * view.up[1] + rz * view.up[2];
  return {
    x: 0.5 + (0.5 * (x - view.eye[0])) / (depth * view.tan * view.aspect),
    y: 0.5 - (0.5 * height) / (depth * view.tan),
  };
}

/** The z at which the table top, or what is so much higher, crosses the given window height (0 top, 1 bottom). */
function groundZ(view: View, screenY: number, y = 0): number {
  const v = (0.5 - screenY) * 2 * view.tan;
  const dy = view.forward[1] + view.up[1] * v;
  const dz = view.forward[2] + view.up[2] * v;
  return view.eye[2] - ((view.eye[1] - y) / dy) * dz;
}

/** Half the width visible at this z, at the height of the table top or above it. */
function halfWidthAt(view: View, z: number, y = 0): number {
  const depth = (y - view.eye[1]) * view.forward[1] + (z - view.eye[2]) * view.forward[2];
  return depth * view.tan * view.aspect;
}

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------------------
// The layout
// ---------------------------------------------------------------------------

/** Gap to the edge of the window, and between neighbouring things. */
const MARGIN = 0.13;
/** For cards of scale 1: how far the trump's middle lies from the deck's, and the cards of a trick from the middle of both. */
const TRUMP_OUT = 0.97;
const TRICK_STEP = 0.47;
/** Closest spacing of the columns, in card widths. */
const TIGHT = 1.03;
/** The stacks beside the player's hand are a little smaller than the others: they are the nearest of all, and would look larger than any other card. */
const STACK = { far: 1, near: 0.88 } as const;
/** More cards than this never lie on a Scopa table in practice; the last grid takes them. */
const MAX_SLOTS = 14;

function computeLayout(aspect: number, game: TableSnapshot['game']): TableLayout {
  const view = viewFor(aspect);
  return aspect <= TALL_UP_TO ? tallLayout(view, game) : wideLayout(view, game);
}

/** The player's hand; `height` is that of its cards, as a share of the window's. */
function handIn(view: View, top: number, height: number, depth: number): TableLayout['hand'] {
  const unit = 2 * view.tan * depth;
  const scale = (height * unit) / CARD_H;
  return { top, depth, scale, y: (0.5 - top - height / 2) * unit, pitch: CARD_W * scale * 0.9 };
}

/** As large as the window allows, cut off a little at the bottom at most. */
const handHeight = (aspect: number, most: number) => Math.min(most, (0.335 * aspect * CARD_H) / CARD_W);

// -- wide ---------------------------------------------------------------------

const WIDE_HAND_TOP = 0.763;
/** Spacing of the columns when there is room. */
const PITCH = 1.4;
/**
 * One row has room to spare, so its cards are larger than those of two; all of
 * them as large as the longest row can have them, so that none shrinks when
 * the row gets longer. Up to `cols` of them lie further apart.
 */
const ONE_ROW = { cols: 5, scale: 1.15, closest: 1.06 } as const;
/** The deck, the piles and a trick: between the few and the many. The player's own pile takes STACK.near of it. */
const STACK_WIDE = 1.04;
/** The stacks on the left stay inside this; the venues put a candle and a bowl beyond it. */
const LEFT_X = 4.92;
/** Nothing lies further back: the opponent's hands rest there. */
const BACK_Z = -2.95;
/**
 * The opponent's scopas stick out towards the middle, behind the end of a single
 * row. A later one lies a little further in, and further back, so that an edge of
 * each looks out under the next, but not so far that its foot end comes out on the
 * other side of the pile.
 */
const WIDE_SCOPA = { x: -0.52, z: -0.24 } as const;
const WIDE_NEXT = { x: 0.03, z: -0.05 } as const;
/**
 * With several rows the opponent's free hand lies on the far one. The card
 * under it begins far enough to the left (x) for its corner to be seen beside
 * the fingers; one that begins further right than `to` is clear of them.
 */
const UNDER_HAND = { from: -1.56, to: -0.8 } as const;

/** Moves the columns a little closer together and to the left, no further than `most`, if the opponent's hand would hide the corner of a card. */
function besideHand(grid: SlotGrid, most: number): SlotGrid {
  const { cols, pitch, scale } = grid;
  const width = CARD_W * scale;
  const start = -((cols - 1) * pitch + width) / 2;
  const under = Array.from({ length: cols }, (_, col) => col).find((col) => start + col * pitch > UNDER_HAND.from && start + col * pitch < UNDER_HAND.to);
  if (!under) return grid;
  const first = Math.max(-most, Math.min(start, UNDER_HAND.from - under * pitch));
  const closer = clamp((UNDER_HAND.from - first) / under, width * TIGHT, pitch);
  return { ...grid, pitch: closer, x: first + ((cols - 1) * closer + width) / 2 };
}

function wideGrids(halfX: number, back: number, front: number): SlotGrid[] {
  const depth = front - back;
  const centerZ = (front + back) / 2;
  const grid = (rows: number, cols: number, largest = 1, closest: number = TIGHT): SlotGrid => {
    const rowSpace = (depth + 0.09) / rows - 0.09;
    const widest = PITCH * largest;
    const pitchX = Math.min(widest, cols > 1 ? (2 * halfX - CARD_W * largest) / (cols - 1) : widest);
    // With narrower cards the outer ones may move further out
    const scale = Math.min(largest, rowSpace / CARD_H, pitchX / (CARD_W * closest));
    const pitch = cols > 1 ? Math.min(widest, (2 * halfX - CARD_W * scale) / (cols - 1)) : widest;
    const step = Math.min(CARD_H * scale + 0.16, rowSpace + 0.09);
    const laid = { rows, cols, scale, pitch, lines: Array.from({ length: rows }, (_, row) => centerZ + (row - (rows - 1) / 2) * step) };
    return rows > 1 ? besideHand(laid, halfX + MARGIN / 2) : laid;
  };
  const cols = clamp(Math.floor((2 * halfX - CARD_W) / (PITCH - 0.06)) + 1, 3, 6);
  const longest = grid(1, cols, ONE_ROW.scale, ONE_ROW.closest);
  // It has grown towards the player: the number on the opponent's pile is right behind it
  const lines = [centerZ + (Math.max(0, longest.scale - 1) * CARD_H) / 2];
  const grids = [{ ...longest, lines }, grid(2, cols)];
  if (cols > ONE_ROW.cols) grids.unshift({ ...grid(1, ONE_ROW.cols, longest.scale), lines });
  if (grid(3, cols).scale > 0.92) grids.push(grid(3, cols));
  while (grids[grids.length - 1].rows * grids[grids.length - 1].cols < MAX_SLOTS) {
    const last = grids[grids.length - 1];
    grids.push(grid(last.rows, last.cols + 1));
  }
  return grids;
}

function wideLayout(view: View, game: TableSnapshot['game']): TableLayout {
  const front = groundZ(view, WIDE_HAND_TOP - 0.008);
  const middle = (BACK_Z + front) / 2;
  const height = handHeight(view.aspect, 0.238) + 0.05 * clamp((view.aspect - 1.9) / 0.3, 0, 1);
  /** A stack at this z: no further out than `most`, and in view as far as `seen` in front of its middle. */
  const stackAt = (z: number, most: number, seen: number, scale: number = STACK_WIDE) => {
    const half = (CARD_W * scale) / 2;
    const x = Math.min(most, halfWidthAt(view, z + seen) - half - MARGIN);
    return { x, z, scale, inner: x - half };
  };
  const cpu = stackAt(-2.4, 5.05, 1);
  const right = stackAt(0.25, 5.25, 1.05);
  const left = stackAt(-0.6, Math.min(right.x, LEFT_X), 1);
  const own = STACK.near * STACK_WIDE;
  const human = stackAt(Math.min(2.72, groundZ(view, 0.985) - (CARD_H * own) / 2), LEFT_X, 1, own);
  // The number on a pile keeps away from the scopas in it: on a phone it is much wider than a card
  const label = (z: number, x = 0) => (game === 'scopa' ? { x, z } : undefined);
  // In nearly square windows the front row comes down to the player's own pile
  const beside = [left, right, cpu, ...(front > human.z - (CARD_H * own) / 2 ? [human] : [])];
  const grids = wideGrids(Math.min(...beside.map(({ inner }) => inner)) - MARGIN, BACK_Z, front);
  return {
    view,
    wide: true,
    grids: grids.map((grid) => ({ ...grid, scopa: { x: besideRows(grid, cpu, WIDE_SCOPA, WIDE_NEXT), z: WIDE_SCOPA.z } })),
    deck: { human: { ...right, yaw: -0.03 }, cpu: { ...left, x: -left.x, yaw: 0.03 } },
    pile: {
      human: { ...human, x: -human.x, yaw: 0.07, scopa: { x: 0.72, z: -0.36 }, next: { x: 0, z: 0.2 }, label: label(0.6) },
      cpu: { ...cpu, yaw: -0.05, scopa: WIDE_SCOPA, next: WIDE_NEXT, label: label(0.4, 0.3 + 0.7 * clamp((view.aspect - 1.9) / 0.3, 0, 1)) },
    },
    trick: { z: middle + 0.15, scale: STACK_WIDE, aside: 0 },
    hand: handIn(view, WIDE_HAND_TOP, height, 7.2),
  };
}

// -- tall ---------------------------------------------------------------------

/** Windows no wider than high have the tall arrangement (and TurnPanel.module.css its place in it). */
const TALL_UP_TO = 1;
/** The hand is a little lower and smaller: that leaves a line for "Your turn" above it. No lower than that, or its cards lose their feet. */
const TALL_HAND_TOP = 0.785;
/** Window height of the near row's lower edge, at most. */
const TALL_FRONT = 0.722;
/** The far row begins right in front of the opponent's hands. */
const TALL_BACK = -2.4;
/** Briscola: the deck's middle lies no further out. */
const DECK_X = 4.3;
/** The stacks reach to the far and the near edge of the table, but not over it. In Briscola there is room to end where the outer cards in the hand begin. */
const FAR_EDGE = TABLE.centerZ - TABLE.halfD + 0.12;
const NEAR_EDGE = TABLE.centerZ + TABLE.halfD - 0.06;
const TALL_HAND_SIDES = TALL_HAND_TOP + 0.013;
/** Their outer ends lie no further out: the corners of the table are round, and the venues put things there. */
const STACKS_END = { farLeft: 5.4, farRight: 5.8, nearLeft: 5.8, nearRight: 4.9 } as const;
/** The window cuts off no more than this of the width of a stack, up to so many cards, and only if the cards beside it would else be too small. */
const MOST_CUT = 0.25;
const CUT_CARDS = 20;
/** Of the size that would fill the table: with some cloth showing all round, the cards lie there more naturally. */
const AT_EASE = 0.85;
/** Share of the window's width that a card of the near row takes up at most: three, and a stack on either side, have to fit into it. */
const WIDEST = 0.21;
/** Briscola: a trick beside the deck and its trump. */
const WIDEST_TRICK = 0.217;
/**
 * Briscola on a phone: the deck is only drawn from and counted, the trick is
 * what one looks at. Beside a deck as large as itself, and all of it in view,
 * it would be pushed far out of the middle. So there the deck is smaller, and lies
 * further out than where the window shows all of it, by `cut` of its width (that
 * is measured at the near corners of a whole deck: halfway along its side about a
 * fifth is cut off). The trick is larger, though not to look at than the hand.
 */
const NARROW = { deck: 0.8, cut: 0.4, trick: 1.12 } as const;
/** All of that where the trick would else be pushed out of the middle so far; where it is less, less of it, and on a wide tablet nothing. */
const PUSHED = 1.39;
/** The middle of the near row lies about so far behind its lower edge at most. */
const NEAR_ROW = 1.7;
/** Between the rows; between a row and a stack beside it; and before one at the near edge, whose upper end looks further back the higher it is. */
const ROW_GAP = 0.09;
const STACK_GAP = 0.075;
const STACK_RISES = 0.35;
/** The end of a stack that lies beside a row of cards is turned away from it, outwards. */
const TURNED_OUT = 0.03;
/**
 * The card of a scopa lies across the pile, its head end out in the open, for
 * cards of scale 1. The opponent's sticks out to the left, as the player's does
 * to the right, as far as the far row lets it. A later one lies on those before
 * it and a little further back, so that an edge of each looks out under the next.
 * Where a long far row leaves too little of them out in the open, they lie in
 * front of the pile instead, held by its end. The player's sticks out to the
 * right, about as much of it as of the opponent's, and not as far as "Your turn":
 * for that the pile lies a little further out than it would have to. It lies
 * across the middle of the pile, or as close to that as the near row lets it.
 */
const CPU_SCOPA = { x: -0.4, z: 0.36 } as const;
const CPU_CROWDED = { x: -0.5, z: 1.35 } as const;
/** Where they would have to lie further in than this (0 = under the middle of the pile), they stick out too little to be made out; or where so much of their foot end is seen on the other side of it. */
const CROWDED = 0.05;
const COMES_OUT = 0.05;
const CPU_NEXT = { x: 0, z: -0.12 } as const;
/** The rows leave the place in front of the pile free, up to here from its middle and half a card further: there the scopas can come out. */
const CPU_ROOM = { whole: 1.25, cut: 1.45 } as const;
const HUMAN_SCOPA_X = 0.5;
/** A later one lies further in, no further than the pile covers its foot end, or the window cuts it off. */
const HUMAN_NEXT_X = { whole: -0.045, cut: -0.08 } as const;
/** Between the near row and the player's scopas: the more cards lie under one of those, the further up in the window it is seen. */
const HUMAN_GAP = 0.17;
const HUMAN_OUT = 0.3;
/** Spacing of the columns, in card widths: at most; and at least, with up to five side by side, or more. */
const LOOSE = 1.1;
const airy = (cols: number) => (cols <= 5 ? 1.06 : 1.045);
/** Briscola: the two cards of a trick, before AT_EASE. */
const TRICK = 1.68;
/** Rows and columns: 2 x 2 for the cards dealt at the start, then ever more; many cards lie in whichever of two ways leaves the far row larger to look at. */
const TALL_GRIDS: readonly (readonly Size[])[] = [[[1, 3]], [[2, 2]], [[2, 3]], [[2, 4]], [[3, 4], [2, 5]], [[3, 5], [2, 7]]];

/** So many of them hold up to eight cards, and up to six: that is where the size counts. More than six lie above the stacks near the player. */
const UP_TO_EIGHT = 4;
const UP_TO_SIX = 3;
/** Cards of less than this share of the size there is room for otherwise look small beside the stacks. */
const SMALL = 0.85;

type Size = readonly [rows: number, cols: number];
type Place = keyof typeof STACKS_END;
const isFar = (place: Place) => place === 'farLeft' || place === 'farRight';

/** The scale at which a card looks as wide at this z as `share` of the window. */
const scaleFor = (view: View, share: number, z: number) => (2 * halfWidthAt(view, z) * share) / CARD_W;

/** How far out a stack may reach with all of it in view: its near corners too, and those of the top card of a whole deck. */
const inView = (view: View, z: number, scale: number) => halfWidthAt(view, z + (CARD_H * scale) / 2, stackY(40, scale)) - MARGIN;

/** A place on the table that a stack takes up; whatever comes between `back` and `front` has to end before `inner`, right and left. */
interface Taken extends StackSpot {
  back: number;
  front: number;
  inner: number;
}

/** A stack in a corner of the table: `out` 0 = all of it in view .. 1 = as far out as it may lie. */
function inCorner(view: View, scale: number, out: number, place: Place, nearEdge: number): Taken {
  const far = isFar(place);
  const left = place === 'farLeft' || place === 'nearLeft';
  const z = far ? FAR_EDGE + (CARD_H * scale) / 2 : nearEdge - (CARD_H * scale) / 2;
  const width = CARD_W * scale;
  const x = Math.min(STACKS_END[place], mix(inView(view, z, scale), halfWidthAt(view, z, stackY(CUT_CARDS, scale)) + MOST_CUT * width, out)) - width / 2;
  return {
    x: left ? -x : x, z, yaw: left === far ? -TURNED_OUT : TURNED_OUT, scale,
    back: z - (CARD_H * scale) / 2 - STACK_RISES,
    front: z + (CARD_H * scale) / 2 + STACK_GAP,
    inner: x - width / 2 - STACK_GAP,
  };
}

/** Rows of cards of this scale between `back` and `front`; null if there is not enough room. */
function tallRows(view: View, scale: number, [rows, cols]: Size, back: number, front: number, taken: readonly Taken[]): SlotGrid | null {
  const [width, height] = [CARD_W * scale, CARD_H * scale];
  const spare = front - back - rows * height - (rows - 1) * ROW_GAP;
  if (spare < 0) return null;
  // What they leave free goes behind, before and between them
  const step = height + ROW_GAP + Math.min(0.16, spare / (rows + 1));
  const lines = Array.from({ length: rows }, (_, row) => (back + front) / 2 + (row - (rows - 1) / 2) * step);
  let spacing = LOOSE;
  for (const z of lines) {
    const [upper, lower] = [z - height / 2, z + height / 2];
    const ends = taken.filter((stack) => lower > stack.back && upper < stack.front).map(({ inner }) => inner);
    spacing = Math.min(spacing, ((2 * Math.min(0.97 * halfWidthAt(view, lower), ...ends)) / width - 1) / (cols - 1));
  }
  return spacing < airy(cols) ? null : { rows, cols, scale, pitch: width * spacing, lines };
}

/** The largest cards there is room for, beside the stacks or between those at the far and at the near edge. */
function tallGrid(view: View, wanted: number, size: Size, taken: readonly Taken[], front: number): SlotGrid {
  const farEnd = Math.max(...taken.map((stack) => (stack.z < 0 ? stack.front : -Infinity)));
  const nearEnd = Math.min(front, ...taken.map((stack) => (stack.z < 0 ? Infinity : stack.back)));
  // A single row lies in the middle: the opponent's arm just reaches it
  const places = size[0] === 1 ? [[TALL_BACK, front]] : [[TALL_BACK, nearEnd], [TALL_BACK, front], [farEnd, nearEnd]];
  const laid = (scale: number): SlotGrid | null => {
    for (const [back, end] of places) {
      const grid = tallRows(view, scale, size, back, end, taken);
      if (grid) return grid;
    }
    return null;
  };
  let best = laid(wanted);
  if (best) return best;
  let [fits, tooLarge] = [0, wanted];
  while (!best || tooLarge - fits > wanted / 500) {
    const scale = (fits + tooLarge) / 2;
    const grid = laid(scale);
    if (grid) [best, fits] = [grid, scale];
    else tooLarge = scale;
  }
  return best;
}

/** How far to the side the opponent's scopas lie there beside these rows: as far in as four of them have room, however crookedly they are laid down. */
function besideRows({ x: middle = 0, cols, pitch, scale, lines }: SlotGrid, pile: Omit<StackSpot, 'yaw'>, { x, z: first }: Offset, next: Offset): number {
  const room = 2 * STACK_GAP;
  const back = pile.z + (first + 3 * next.z - CARD_W / 2) * pile.scale - room;
  const front = pile.z + (first + CARD_W / 2) * pile.scale + room;
  if (!lines.some((z) => z + (CARD_H * scale) / 2 > back && z - (CARD_H * scale) / 2 < front)) return x;
  const ends = middle + ((cols - 1) * pitch + CARD_W * scale) / 2 + room;
  return Math.max(x, (ends - pile.x) / pile.scale + CARD_H / 2);
}

function tallGrids(view: View, wanted: number, stacks: Record<Place, Taken>, room: number, front: number): SlotGrid[] {
  const { z, scale } = stacks.farRight;
  const scopas = { ...stacks.farRight, front: z + (room + CARD_W / 2) * scale + STACK_GAP };
  const farRow = (grid: SlotGrid) => grid.scale / halfWidthAt(view, grid.lines[0]);
  const grids: SlotGrid[] = [];
  let least = 1;
  for (const sizes of TALL_GRIDS) {
    // After a scopa the table does not fill up again so far that it takes the last one
    const taken = sizes === TALL_GRIDS[TALL_GRIDS.length - 1] ? Object.values(stacks) : [...Object.values(stacks), scopas];
    // No row disappears when the table grows
    const ways = sizes.filter(([rows]) => rows >= least).map((size) => tallGrid(view, wanted, size, taken, front));
    const best = ways.reduce((a, b) => (farRow(b) > farRow(a) ? b : a));
    least = best.rows;
    grids.push({ ...best, small: best.scale < SMALL * wanted });
  }
  return grids;
}

function tallLayout(view: View, game: TableSnapshot['game']): TableLayout {
  const front = groundZ(view, TALL_FRONT);
  const middle = (TALL_BACK + front) / 2;
  const briscola = game === 'briscola';
  const hand = handIn(view, TALL_HAND_TOP, handHeight(view.aspect, 0.222), 6);
  // A little smaller than those in the hand, and than what would fill the table
  const at = briscola ? middle : front - NEAR_ROW;
  const inHand = scaleFor(view, (CARD_W * hand.scale) / (2 * hand.depth * view.tan * view.aspect), at);
  const filling = briscola ? TRICK : tallGrid(view, (front - TALL_BACK) / CARD_H, [2, 3], [], front).scale;
  const scale = Math.min(AT_EASE * Math.min(inHand, filling), scaleFor(view, briscola ? WIDEST_TRICK : WIDEST, at));
  const nearEdge = briscola ? Math.min(NEAR_EDGE, groundZ(view, TALL_HAND_SIDES)) : NEAR_EDGE;
  const around = (far: number, near: number) => {
    const stack = (place: Place) => (isFar(place) ? inCorner(view, STACK.far * scale, far, place, nearEdge) : inCorner(view, STACK.near * scale, near, place, nearEdge));
    const stacks = { farLeft: stack('farLeft'), farRight: stack('farRight'), nearLeft: stack('nearLeft'), nearRight: stack('nearRight') };
    return { stacks, grids: tallGrids(view, scale, stacks, mix(CPU_ROOM.whole, CPU_ROOM.cut, far), front) };
  };
  // The window cuts them off only as far as that helps the cards between them; in Briscola there are none
  const best = around(1, 1).grids;
  const needed = (count: number, least: number, layout: (out: number) => { grids: SlotGrid[] }) => {
    let steps = least * 10;
    while (steps < 10 && layout(steps / 10).grids.some((grid, i) => i < count && grid.scale < 0.998 * best[i].scale)) steps += 1;
    return steps / 10;
  };
  const far = briscola ? 0 : needed(UP_TO_EIGHT, 0, (out) => around(out, 1));
  const near = briscola ? 0 : needed(UP_TO_SIX, HUMAN_OUT, (out) => around(far, out));
  const { stacks, grids } = around(far, near);
  const { nearLeft: own, farRight } = stacks;
  const cut = (near - HUMAN_OUT) / (1 - HUMAN_OUT);
  // The last grid is for more cards than there ever are again after a scopa, and may reach further
  const nearEnds = Math.max(...grids.slice(0, -1).map(({ lines, scale }) => lines[lines.length - 1] + (CARD_H * scale) / 2));
  const ownScopaZ = Math.max(0, (nearEnds + HUMAN_GAP - own.z) / own.scale + CARD_W / 2);
  // Beyond the pile the window may hide the foot end of the opponent's
  const inWindow = (halfWidthAt(view, farRight.z + CPU_SCOPA.z * farRight.scale) - farRight.x) / farRight.scale;
  // A card at the end of the far row pushes them further into the pile, or out in front of it. It is the last place that is taken after a scopa
  const scopaBeside = (grid: SlotGrid): Offset => {
    const [across, before] = [CPU_SCOPA, CPU_CROWDED].map((at) => ({ x: besideRows(grid, farRight, at, CPU_NEXT), z: at.z }));
    const comesOut = Math.min(across.x + CARD_H / 2, inWindow) - CARD_W / 2;
    return across.x <= CROWDED && comesOut <= COMES_OUT ? across : before;
  };
  // Briscola leaves the middle free, so the deck and its trump come closer there, between the piles; it is high, and the far one is behind it
  const deckZ = Math.min((stacks.farRight.front + stacks.nearLeft.back) / 2, stacks.nearLeft.back - scale * (CARD_H / 2) - STACK_GAP) + STACK_RISES;
  /** The deck and the trick; `narrow` 0 = as if there were room for both .. 1 = as on a phone. */
  const sideBySide = (narrow: number) => {
    const [deckScale, trickScale] = [NARROW.deck, NARROW.trick].map((share) => scale * mix(1, share, narrow));
    const width = CARD_W * deckScale;
    const x = Math.min(DECK_X, inView(view, deckZ, deckScale) - width / 2 + narrow * (MARGIN + NARROW.cut * width));
    // Where the trump ends that reaches in from the deck; the trick keeps out of its way
    const trumpEnds = x - (TRUMP_OUT + CARD_H / 2) * deckScale;
    const aside = Math.max(0, (TRICK_STEP + CARD_W / 2 + 0.05) * trickScale - trumpEnds);
    return { x, deckScale, trickScale, aside };
  };
  const { x: sideX, deckScale, trickScale, aside } = sideBySide(briscola ? clamp(sideBySide(0).aside / PUSHED, 0, 1) : 0);
  return {
    view,
    wide: false,
    grids: grids.map((grid) => ({ ...grid, scopa: scopaBeside(grid) })),
    deck: briscola
      ? { human: { x: sideX, z: deckZ, yaw: -0.02, scale: deckScale }, cpu: { x: -sideX, z: deckZ, yaw: 0.02, scale: deckScale } }
      : { human: stacks.nearRight, cpu: stacks.farLeft },
    pile: {
      human: { ...own, scopa: { x: HUMAN_SCOPA_X, z: ownScopaZ }, next: { x: mix(HUMAN_NEXT_X.whole, HUMAN_NEXT_X.cut, cut), z: 0 } },
      // Its scopas and the far row are close by, so the label keeps to the far end
      cpu: { ...farRight, scopa: CPU_SCOPA, next: CPU_NEXT, label: briscola ? undefined : { x: 0, z: -0.7 } },
    },
    trick: { z: middle, scale: trickScale, aside },
    hand,
  };
}

let cached: { key: string; layout: TableLayout } | null = null;

/** `aspect` = width / height of the window. */
export function layoutFor(aspect: number, game: TableSnapshot['game']): TableLayout {
  const key = `${game}/${aspect.toFixed(4)}`;
  if (cached?.key !== key) cached = { key, layout: computeLayout(aspect, game) };
  return cached.layout;
}

/** In CSS pixels. */
export interface Size2D {
  width: number;
  height: number;
}

/** How far a label stays from the window's edge (ui/PlaceLabels.tsx), and from a card, in CSS pixels. */
export const LABEL_MARGIN = 8;
const LABEL_GAP = 2;

/**
 * How far from the middle of the player's pile its label lies once a scopa sticks
 * out there, for cards of scale 1: above that card, so as not to hide it. The near
 * row may reach down beside the pile so far that there is no room: then as far up
 * as it lets the label. `y`: the top of the pile.
 */
export function labelByScopa({ view, wide, pile: { human: pile } }: TableLayout, { cols, pitch, scale, lines, x: middle = 0 }: SlotGrid, y: number, canvas: Size2D, label: Size2D): number {
  if (wide) return pile.label?.z ?? 0;
  const at = (x: number, height: number, z: number) => {
    const spot = project(view, x, height, z);
    return { x: spot.x * canvas.width, y: spot.y * canvas.height };
  };
  const zFor = (top: number) => groundZ(view, (top + label.height / 2) / canvas.height, y);
  const above = at(pile.x, y, pile.z + (pile.scopa.z - CARD_W / 2) * pile.scale).y - LABEL_GAP - label.height;
  const end = Math.max(LABEL_MARGIN, at(pile.x, y, zFor(above)).x - label.width / 2) + label.width;
  const corner = at(middle - ((cols - 1) * pitch + CARD_W * scale) / 2, 0, lines[lines.length - 1] + (CARD_H * scale) / 2);
  const top = corner.x < end + LABEL_GAP ? Math.max(above, corner.y + LABEL_GAP) : above;
  return (zFor(top) - pile.z) / pile.scale;
}

// ---------------------------------------------------------------------------
// Poses
// ---------------------------------------------------------------------------

/** Three numbers in -1..1 that belong to a card: nobody lays cards down perfectly straight. */
export function jitterOf(id: string): [number, number, number] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    h ^= h >>> 16;
    return ((h >>> 0) / 4294967295) * 2 - 1;
  };
  return [next(), next(), next()];
}

/** Height of a card's centre when `below` cards (of its own size) lie under it. */
export const stackY = (below: number, scale = 1) => (below + 0.5) * CARD_T * scale + 0.003;

export function tablePose(grid: SlotGrid, slot: Slot, id: string): LyingPose {
  const [a, b, c] = jitterOf(id);
  const { x = 0, pitch, scale } = grid;
  return {
    x: x + (slot.col - (grid.cols - 1) / 2) * pitch + a * 0.022,
    y: stackY(0, scale),
    z: grid.lines[slot.row] + b * 0.018,
    yaw: c * 0.024,
    scale,
    faceUp: true,
  };
}

/** The opponent brings the upper edge of a card no nearer to the player than this z: there the arm ends. */
export const ARM_ENDS = 0.1;

const upperEdge = ({ z, scale }: { z: number; scale: number }) => z - (CARD_H / 2) * scale;

/** The opponent throws a card there: laid down, it would go the rest of the way without the hand. */
export const beyondReach = (pose: { z: number; scale: number }) => upperEdge(pose) > ARM_ENDS + 0.25;

/**
 * A card that takes others comes to rest partly on the first of them: a little
 * to its right (`side` 1) and nearer to whoever plays it (`end` 1), or to the
 * other side of it.
 */
export function takingPose(target: LyingPose, seat: Seat, id: string, side: 1 | -1 = 1, end: 1 | -1 = 1): LyingPose {
  const [a, , c] = jitterOf(id);
  const { scale } = target;
  const off = 0.42 * scale * end;
  let z = target.z + (seat === 'human' ? off : -off);
  // Where the arm ends sooner, the card lies further up on the other one; but not on a card behind it, then it is thrown
  const reached = Math.min(z, ARM_ENDS + (CARD_H / 2) * scale);
  if (seat === 'cpu' && target.z - reached < (CARD_H / 2) * scale) z = reached;
  return {
    ...target,
    x: target.x + (0.2 * side + a * 0.05) * scale,
    y: target.y + CARD_T * 1.6 * scale,
    z,
    yaw: -0.07 * side + c * 0.04,
  };
}

/** Briscola: the two cards of a trick, each nearer to whoever played it. */
export function trickPose(layout: TableLayout, seat: Seat, follows: boolean, dealer: Seat, id: string): LyingPose {
  const [a, b, c] = jitterOf(id);
  const side = seat === 'human' ? 1 : -1;
  const { z, scale, aside } = layout.trick;
  return {
    x: (dealer === 'human' ? -aside : aside) + (side * TRICK_STEP + a * 0.03) * scale,
    y: stackY(follows ? 1.6 : 0, scale),
    z: z + (side * 0.74 + b * 0.03) * scale,
    yaw: -side * 0.09 + c * 0.03,
    scale,
    faceUp: true,
  };
}

/** The deck, counted from the bottom card; `raised` when a trump card lies beneath it. */
export function deckPose(layout: TableLayout, dealer: Seat, index: number, raised: boolean): LyingPose {
  const { x, z, yaw, scale } = layout.deck[dealer];
  const [a, b, c] = jitterOf(`deck${index}`);
  return {
    x: x + a * 0.012,
    y: stackY(index + (raised ? 1 : 0), scale),
    z: z + b * 0.012,
    yaw: yaw + c * 0.012,
    scale,
    faceUp: false,
  };
}

/** Briscola's trump: face up, crosswise under the deck, its head end in view. */
export function trumpPose(layout: TableLayout, dealer: Seat): LyingPose {
  const { x, z, scale } = layout.deck[dealer];
  const side = x > 0 ? 1 : -1;
  return {
    x: x - side * TRUMP_OUT * scale,
    y: stackY(0, scale),
    z: z + 0.02,
    yaw: side * (Math.PI / 2) - side * 0.025,
    scale,
    faceUp: true,
  };
}

/** A won card, counted from the bottom of the pile. */
export function pilePose(layout: TableLayout, seat: Seat, index: number, id: string): LyingPose {
  const { x, z, yaw, scale } = layout.pile[seat];
  const [a, b, c] = jitterOf(id);
  return {
    x: x + a * 0.035,
    y: stackY(index, scale),
    z: z + b * 0.035,
    yaw: yaw + c * 0.045,
    scale,
    faceUp: false,
  };
}

/** The card of a scopa: face up and square across the pile, however that is turned, sticking out like a tally. `grid`: the rows of cards, if one lies at the end next to the opponent's pile. */
export function scopaPose(layout: TableLayout, seat: Seat, index: number, nth: number, id: string, grid?: SlotGrid): LyingPose {
  const { x, z, yaw, scopa: usual, next, scale } = layout.pile[seat];
  const scopa = (seat === 'cpu' && grid?.scopa) || usual;
  const [a, , c] = jitterOf(id);
  // On a tall table the player's lie closer together, and one must not hide the edge of the one before it
  const [out, along] = [scopa.x + (nth % 4) * next.x + a * (seat === 'cpu' || layout.wide ? 0.04 : 0.015), scopa.z + (nth % 4) * next.z];
  return {
    x: x + (out * Math.cos(yaw) + along * Math.sin(yaw)) * scale,
    y: stackY(index, scale),
    z: z + (along * Math.cos(yaw) - out * Math.sin(yaw)) * scale,
    // The opponent holds it by its upper end and comes from the left
    yaw: yaw + (seat === 'cpu' ? 1 : -1) * (Math.PI / 2) + c * 0.025,
    scale,
    faceUp: true,
  };
}

/** The player's hand in camera space (looking along -z). `slot` counts from the left. */
export function handPose(layout: TableLayout, slot: number, count: number, out = {} as HeldPose): HeldPose {
  const { hand } = layout;
  const k = slot - (count - 1) / 2;
  out.x = k * hand.pitch;
  out.y = hand.y - k * k * 0.055 * CARD_W * hand.scale;
  // Each card lies over its left neighbour
  out.z = -hand.depth + slot * CARD_T * 1.7 * hand.scale;
  out.roll = -k * 0.075;
  out.scale = hand.scale;
  return out;
}

/** The opponent's fan, relative to the anchor in their hand. `slot` counts from the player's left. */
export function fanPose(slot: number, count: number, out = {} as HeldPose): HeldPose {
  const k = slot - (count - 1) / 2;
  const roll = -k * 0.235;
  const pivot = -0.35;
  const reach = CARD_H / 2 - pivot;
  out.x = -Math.sin(roll) * reach;
  out.y = pivot + Math.cos(roll) * reach;
  out.z = k * CARD_T * 1.7;
  out.roll = roll;
  out.scale = 1;
  return out;
}

/** One that is drawn, and those behind it, stand off by so much from those before it: they give way to their owner's side, for on the other lie the fingers. */
export const PARTED = 0.08;
const drawnFrom = {} as HeldPose;

/**
 * A card that stays in the fan while its neighbour from `slot` of `count` is
 * drawn: `index` is its place afterwards, `closed` 0..1 how far the fan has
 * closed again, `parted` 0..1 how far it makes room.
 */
export function openedFanPose(index: number, slot: number, count: number, closed: number, parted: number, out = {} as HeldPose): HeldPose {
  const before = index < slot;
  const old = fanPose(before ? index : index + 1, count, drawnFrom);
  fanPose(index, count - 1, out);
  for (const key of ['x', 'y', 'z', 'roll'] as const) out[key] = old[key] + (out[key] - old[key]) * closed;
  if (before) out.z -= 2 * PARTED * parted;
  return out;
}

/** Where the opponent's cards float when there is nobody to hold them. */
export const LONELY_FAN = {
  x: OPPONENT_SEAT.x,
  y: OPPONENT_SEAT.y + CHARACTER.fan.y,
  z: OPPONENT_SEAT.z + CHARACTER.fan.z,
} as const;

// ---------------------------------------------------------------------------
// Table slots
// ---------------------------------------------------------------------------

/**
 * Hands out places on the table. A card keeps its place until it leaves:
 * gaps stay gaps until another card fills them. When all are full the table
 * moves on to the next larger grid (whole rows make room, nobody swaps
 * places), and back to the first one once the table has been cleared. One
 * whose cards are small it leaves sooner: relax().
 */
export class TableSlots {
  private level = 0;
  private readonly places = new Map<string, Slot>();

  constructor(private grids: SlotGrid[]) {}

  get grid(): SlotGrid {
    return this.grids[this.level];
  }

  slotOf(id: string): Slot | undefined {
    return this.places.get(id);
  }

  /** Whether a card lies at the end of the far one of several rows, next to the opponent's pile. */
  get atPile(): boolean {
    return [...this.places.values()].some((slot) => this.isAtPile(slot));
  }

  private isAtPile({ row, col }: Slot): boolean {
    return this.grid.rows > 1 && row === 0 && col === this.grid.cols - 1;
  }

  /** The window changed its shape: the same cards, in the same order. `scopas`: as in assign(). */
  setGrids(grids: SlotGrid[], scopas = false): void {
    if (grids === this.grids) return;
    const ids = [...this.places.entries()]
      .sort(([, a], [, b]) => a.row - b.row || a.col - b.col)
      .map(([id]) => id);
    this.grids = grids;
    this.places.clear();
    this.level = 0;
    this.assign(ids, 'human', scopas);
  }

  /**
   * `ids`: every card on the table now, or about to be. `near`: whose side of
   * the table the new ones should lie on. `scopas`: some stick out of the
   * opponent's pile, so the place next to it is taken last; and a single row
   * becomes the near one of two, or its third card would lie there.
   */
  assign(ids: readonly string[], near: Seat = 'human', scopas = false): void {
    const present = new Set(ids);
    for (const id of [...this.places.keys()]) if (!present.has(id)) this.places.delete(id);
    if (this.places.size === 0) this.level = 0;
    const added = ids.filter((id) => !this.places.has(id));
    if (added.length === 0) return;
    const single = this.grid.rows === 1;
    while (this.level < this.grids.length - 1 && !this.holds(this.grid, ids.length)) this.level += 1;
    if (scopas && single) for (const [id, { col }] of this.places) this.places.set(id, { row: this.grid.rows - 1, col });
    const free = this.freeSlots(near, scopas).slice(0, added.length);
    // Cards laid out together lie in the order the game lists them
    free.sort((a, b) => a.row - b.row || a.col - b.col);
    added.forEach((id, i) => {
      const slot = free[i];
      if (slot) this.places.set(id, slot);
    });
  }

  /**
   * For a quiet moment: if the cards had to become small and are few enough
   * again, they go back to the size from before. All stay in their columns, as
   * far as there is room, and close up there. A column that is too full hands
   * its nearest card on to the next one, so that none passes another. Returns
   * whether the cards have to move.
   */
  relax(): boolean {
    const { places, grids, grid: { cols: before, small } } = this;
    const level = grids.reduce((last, grid, i) => (i < this.level && !grid.small ? i : last), -1);
    if (!small || level < 0) return false;
    const { rows, cols } = grids[level];
    if (places.size > rows * cols) return false;
    const columns = Array.from({ length: cols }, (): (Slot & { id: string })[] => []);
    for (const [id, { row, col: was }] of places) {
      const col = was - Math.floor((before - cols) / 2);
      columns[Math.max(0, Math.min(cols - 1, col))].push({ id, row, col });
    }
    for (let full = 0; (full = columns.findIndex(({ length }) => length > rows)) >= 0;) {
      const room = [...columns.keys()].filter((i) => columns[i].length < rows).reduce((a, b) => (Math.abs(b - full) < Math.abs(a - full) ? b : a));
      const step = Math.sign(room - full);
      columns[full].sort((a, b) => (a.col - b.col) * step || a.row - b.row);
      columns[full + step].push(columns[full].pop()!);
    }
    columns.forEach((cards, col) => {
      let next = 0;
      cards.sort((a, b) => a.row - b.row || Math.abs(a.col - col) - Math.abs(b.col - col)).forEach(({ id, row: was }, i) => {
        const row = Math.max(next, Math.min(was, rows - cards.length + i));
        places.set(id, { row, col });
        next = row + 1;
      });
    });
    this.level = level;
    return true;
  }

  /** Is there room for so many, those that lie there staying in their row and column? */
  private holds({ rows, cols }: SlotGrid, count: number): boolean {
    return count <= rows * cols && [...this.places.values()].every(({ row, col }) => row < rows && col < cols);
  }

  /** Free places, the best ones first: near the middle, near whoever lays the card down. */
  private freeSlots(near: Seat, scopas: boolean): Slot[] {
    const { rows, cols } = this.grid;
    const taken = new Set([...this.places.values()].map((s) => s.row * 100 + s.col));
    const middle = (cols - 1) / 2;
    const slots: Slot[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) if (!taken.has(row * 100 + col)) slots.push({ row, col });
    }
    const away = (row: number) => (near === 'human' ? rows - 1 - row : row);
    const cost = (s: Slot) => Math.abs(s.col - middle) + away(s.row) * 0.3 + (s.col > middle ? 0 : 0.01) + (scopas && this.isAtPile(s) ? cols : 0);
    return slots.sort((a, b) => cost(a) - cost(b));
  }
}
