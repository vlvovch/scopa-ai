// Where every card belongs, for any window shape. Pure numbers, no three.js:
// the camera of stage/framing.ts decides what is visible, everything else
// follows from that. Two arrangements: "wide" has the deck and the piles
// beside the table cards, "tall" (phones held upright) puts them in the
// corners of the table. All cards on the table look as if they came from one
// pack: on the screen they are about equally large, wherever they lie.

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

/** One row of cards on the table. */
export interface SlotRow {
  /** Its middle; 0 if left out. */
  x?: number;
  z: number;
  /** From card to card. */
  pitch: number;
  scale: number;
}

/** Rows and columns for the cards on the table. */
export interface SlotGrid {
  rows: number;
  cols: number;
  /** From the far side of the table to the near one. */
  lines: readonly SlotRow[];
  /** Its cards had to become much smaller than the stacks: as soon as there are few enough again, the table leaves it. */
  small?: boolean;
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

/** The z at which the table top crosses the given window height (0 top, 1 bottom). */
function groundZ(view: View, screenY: number): number {
  const v = (0.5 - screenY) * 2 * view.tan;
  const dy = view.forward[1] + view.up[1] * v;
  const dz = view.forward[2] + view.up[2] * v;
  return view.eye[2] - (view.eye[1] / dy) * dz;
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
/** One row has room to spare: as long as there are only a few cards, they are larger. */
const FEW = { cols: 5, scale: 1.15 } as const;
/** Deck and piles look as wide as a card of this scale in the middle of the table: between the few and the many. */
const STACK_WIDE = 1.04;
/** The stacks on the left stay inside this; the venues put a candle and a bowl beyond it. */
const LEFT_X = 4.92;
/** Nothing lies further back: the opponent's hands rest there. */
const BACK_Z = -2.95;
/**
 * With several rows the opponent's free hand lies on the far one. The card
 * under it begins far enough to the left (x) for its corner to be seen beside
 * the fingers; one that begins further right than `to` is clear of them.
 */
const UNDER_HAND = { from: -1.56, to: -0.8 } as const;

/** Moves the columns a little closer together and to the left, no further than `most`, if the opponent's hand would hide the corner of a card. */
function besideHand(lines: SlotRow[], cols: number, most: number): SlotRow[] {
  const { pitch, scale } = lines[0];
  const width = CARD_W * scale;
  const start = -((cols - 1) * pitch + width) / 2;
  const under = Array.from({ length: cols }, (_, col) => col).find((col) => start + col * pitch > UNDER_HAND.from && start + col * pitch < UNDER_HAND.to);
  if (!under) return lines;
  const first = Math.max(-most, Math.min(start, UNDER_HAND.from - under * pitch));
  const closer = clamp((UNDER_HAND.from - first) / under, width * TIGHT, pitch);
  // The columns of all rows look as if they stood in line
  return lines.map((line) => {
    const by = line.scale / scale;
    return { ...line, pitch: closer * by, x: (first + ((cols - 1) * closer + width) / 2) * by };
  });
}

function wideGrids(view: View, halfX: number, back: number, front: number): SlotGrid[] {
  const depth = front - back;
  const centerZ = (front + back) / 2;
  const grid = (rows: number, cols: number, largest = 1): SlotGrid => {
    const rowSpace = (depth + 0.09) / rows - 0.09;
    const lines = Array.from({ length: rows }, (_, row) => ({ z: centerZ + (row - (rows - 1) / 2) * (rowSpace + 0.09), pitch: 0, scale: 0 }));
    // Cards further away are larger, so that those of all rows look the same size; that moves the rows a little, and so once more
    for (let round = 0; round < 2; round++) {
      const larger = lines.map(({ z }) => halfWidthAt(view, z) / halfWidthAt(view, centerZ));
      const half = halfX / larger[0];
      const widest = PITCH * largest;
      const pitchX = Math.min(widest, cols > 1 ? (2 * half - CARD_W * largest) / (cols - 1) : widest);
      // With narrower cards the outer ones may move further out
      const scale = Math.min(largest, rowSpace / CARD_H, pitchX / (CARD_W * TIGHT));
      const pitch = cols > 1 ? Math.min(widest, (2 * half - CARD_W * scale) / (cols - 1)) : widest;
      const gap = Math.min(0.16, rowSpace + 0.09 - CARD_H * scale);
      const heights = larger.map((by) => CARD_H * scale * by);
      let edge = centerZ - (heights.reduce((sum, height) => sum + height, 0) + gap * (rows - 1)) / 2;
      lines.forEach((line, row) => {
        Object.assign(line, { z: edge + heights[row] / 2, pitch: pitch * larger[row], scale: scale * larger[row] });
        edge += heights[row] + gap;
      });
    }
    return { rows, cols, lines: rows > 1 ? besideHand(lines, cols, halfX + MARGIN / 2) : lines };
  };
  const cols = clamp(Math.floor((2 * halfX - CARD_W) / (PITCH - 0.06)) + 1, 3, 6);
  const grids = [grid(1, cols), grid(2, cols)];
  const few = grid(1, Math.min(cols, FEW.cols), FEW.scale);
  const [row] = few.lines;
  const larger = row.scale - grids[0].lines[0].scale;
  // It grows towards the player: the number on the opponent's pile is right behind it
  if (larger > 0.05) grids.unshift({ ...few, lines: [{ ...row, z: row.z + (larger * CARD_H) / 2 }] });
  if (grid(3, cols).lines[0].scale > 0.92) grids.push(grid(3, cols));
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
  const stackAt = (z: number, most: number, seen: number) => {
    const scale = (STACK_WIDE * halfWidthAt(view, z)) / halfWidthAt(view, middle);
    const x = Math.min(most, halfWidthAt(view, z + seen) - (CARD_W * scale) / 2 - MARGIN);
    return { x, z, scale, inner: x - (CARD_W * scale) / 2 };
  };
  const cpu = stackAt(-2.4, 5.05, 1);
  const right = stackAt(0.25, 5.25, 1.05);
  const left = stackAt(-0.6, Math.min(right.x, LEFT_X), 1);
  const human = stackAt(Math.min(2.72, groundZ(view, 0.985) - (CARD_H * 0.88) / 2), LEFT_X, 1);
  // The number on a pile keeps away from the scopas in it: on a phone it is much wider than a card
  const label = (z: number) => (game === 'scopa' ? { x: 0, z } : undefined);
  // In nearly square windows the front row comes down to the player's own pile
  const beside = [left, right, cpu, ...(front > human.z - (CARD_H * human.scale) / 2 ? [human] : [])];
  return {
    view,
    wide: true,
    grids: wideGrids(view, Math.min(...beside.map(({ inner }) => inner)) - MARGIN, BACK_Z, front),
    deck: { human: { ...right, yaw: -0.03 }, cpu: { ...left, x: -left.x, yaw: 0.03 } },
    pile: {
      human: { ...human, x: -human.x, yaw: 0.07, scopa: { x: 0.72, z: -0.48 }, next: { x: 0, z: 0.2 }, label: label(0.6) },
      // Seen from low down, a later (higher) card would hide the earlier ones, so it goes behind them
      cpu: { ...cpu, yaw: -0.05, scopa: { x: 0.62, z: 0.45 }, next: { x: 0, z: -0.18 }, label: label(-0.6) },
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
/** Width of a stack by that of the cards beside it. */
const STACK = 0.935;
/** The window cuts off no more than this of a stack's width, and only if the cards beside it would else be too small. */
const MOST_CUT = 0.22;
/** Of the size that would fill the table: with some cloth showing all round, the cards lie there more naturally. */
const AT_EASE = 0.82;
/** Share of the window's width that a card takes up at most: three, and a stack on either side, have to fit into it. */
const WIDEST = 0.2;
/** Briscola: a trick beside the deck and its trump. */
const WIDEST_TRICK = 0.217;
/** Between the rows; between a row and a stack beside it; and before one at the near edge, whose upper end looks further back the higher it is. */
const ROW_GAP = 0.09;
const STACK_GAP = 0.075;
const STACK_RISES = 0.25;
/** The end of a stack that lies beside a row of cards is turned away from it, outwards. */
const TURNED_OUT = 0.03;
/**
 * The card of a scopa lies across the pile, its head end out in the open, for
 * cards of scale 1. The opponent's sticks out towards the player: beside its
 * pile there is the far row. The player's sticks out to the right, below the
 * near row, past the label (which reaches out of a pile that the window cuts),
 * but not as far as "Your turn".
 */
const CPU_SCOPA = { x: 0.4, z: { whole: 1.25, cut: 1.45 } } as const;
const HUMAN_SCOPA_X = { whole: 0.55, cut: 1.05 } as const;
/** Spacing of the columns, in card widths: at most; and at least, with up to three, four or more side by side. */
const LOOSE = 1.1;
const AIRY = [1.06, 1.06, 1.06, 1.06, 1.045] as const;
/** Briscola: the two cards of a trick, before AT_EASE. */
const TRICK = 1.74;
/** Rows and columns: 2 x 2 for the cards dealt at the start, then ever more; many cards lie in whichever of two ways leaves them larger. */
const TALL_GRIDS: readonly (readonly Size[])[] = [[[1, 3]], [[2, 2]], [[2, 3]], [[2, 4]], [[3, 4], [2, 5]], [[3, 5], [2, 7]]];

/** So many of them hold up to eight cards: that is where the size counts. */
const FEW_CARDS = 4;
/** Cards of less than this share of the size there is room for otherwise look small beside the stacks. */
const SMALL = 0.85;

type Size = readonly [rows: number, cols: number];
type Place = keyof typeof STACKS_END;
const isFar = (place: Place) => place === 'farLeft' || place === 'farRight';

/** A tall grid; all of its cards look equally wide: `share` of the window's width. */
interface TallGrid extends SlotGrid {
  share: number;
}

const widthAt = (view: View, share: number, z: number) => 2 * halfWidthAt(view, z) * share;

/** The scale at which a card looks `share` wide whose upper (`side` 1) or lower edge (-1) lies at this z. */
function scaleFor(view: View, share: number, edge: number, side: 1 | -1): number {
  const scale = widthAt(view, share, edge) / CARD_W;
  const slope = (widthAt(view, share, 1) - widthAt(view, share, 0)) / CARD_W;
  return scale / (1 - (side * slope * CARD_H) / 2);
}

/** How far out a stack may reach with all of it in view: its near corners too, and those of the top card of a whole deck. */
const inView = (view: View, z: number, scale: number) => halfWidthAt(view, z + (CARD_H * scale) / 2, stackY(40, scale)) - MARGIN;

/** A place on the table that a stack takes up; whatever comes between `back` and `front` has to end before `inner`, right and left. */
interface Taken extends StackSpot {
  back: number;
  front: number;
  inner: number;
}

/** A stack in a corner of the table: `out` 0 = all of it in view .. 1 = as far out as it may lie. */
function inCorner(view: View, share: number, out: number, place: Place, nearEdge = NEAR_EDGE): Taken {
  const far = isFar(place);
  const left = place === 'farLeft' || place === 'nearLeft';
  const side = far ? 1 : -1;
  const edge = far ? FAR_EDGE : nearEdge;
  const scale = scaleFor(view, share, edge, side);
  const z = edge + (side * CARD_H * scale) / 2;
  const width = CARD_W * scale;
  const x = Math.min(STACKS_END[place], mix(inView(view, z, scale), halfWidthAt(view, z) + MOST_CUT * width, out)) - width / 2;
  return {
    x: left ? -x : x, z, yaw: left === far ? -TURNED_OUT : TURNED_OUT, scale,
    back: z - (CARD_H * scale) / 2 - STACK_RISES,
    front: z + (CARD_H * scale) / 2 + STACK_GAP,
    inner: x - width / 2 - STACK_GAP,
  };
}

/** Rows of cards that all look `share` wide, between `back` and `front`; null if there is not enough room. */
function tallRows(view: View, share: number, [rows, cols]: Size, back: number, front: number, taken: readonly Taken[]): SlotRow[] | null {
  const from = (start: number, gap: number) => {
    const lines: { z: number; scale: number }[] = [];
    let edge = start;
    for (let row = 0; row < rows; row++) {
      const scale = scaleFor(view, share, edge, -1);
      lines.unshift({ z: edge - (CARD_H * scale) / 2, scale });
      edge -= CARD_H * scale + gap;
    }
    return { lines, spare: edge + gap - back };
  };
  const { spare } = from(front, ROW_GAP);
  if (spare < 0) return null;
  // What they leave free goes behind, before and between them
  const apart = Math.min(0.16, spare / (rows + 1));
  const { lines } = from(front - (spare - apart * (rows - 1)) / 2, ROW_GAP + apart);
  let spacing = LOOSE;
  for (const { z, scale } of lines) {
    const [upper, lower] = [z - (CARD_H * scale) / 2, z + (CARD_H * scale) / 2];
    const ends = taken.filter((stack) => lower > stack.back && upper < stack.front).map(({ inner }) => inner);
    spacing = Math.min(spacing, ((2 * Math.min(0.97 * halfWidthAt(view, lower), ...ends)) / (CARD_W * scale) - 1) / (cols - 1));
  }
  return spacing < AIRY[Math.min(cols, AIRY.length) - 1] ? null : lines.map(({ z, scale }) => ({ z, scale, pitch: CARD_W * scale * spacing }));
}

/** The largest cards there is room for, beside the stacks or between those at the far and at the near edge. */
function tallGrid(view: View, wanted: number, size: Size, taken: readonly Taken[], front: number): TallGrid {
  const farEnd = Math.max(...taken.map((stack) => (stack.z < 0 ? stack.front : -Infinity)));
  const nearEnd = Math.min(front, ...taken.map((stack) => (stack.z < 0 ? Infinity : stack.back)));
  const [rows, cols] = size;
  // A single row lies in the middle: the opponent's arm just reaches it
  const places = rows === 1 ? [[TALL_BACK, front]] : [[TALL_BACK, nearEnd], [TALL_BACK, front], [farEnd, nearEnd]];
  const laid = (share: number): TallGrid | null => {
    for (const [back, end] of places) {
      const lines = tallRows(view, share, size, back, end, taken);
      if (lines) return { rows, cols, lines, share };
    }
    return null;
  };
  let best = laid(wanted);
  if (best) return best;
  let [fits, tooLarge] = [0, wanted];
  while (!best || tooLarge - fits > wanted / 500) {
    const share = (fits + tooLarge) / 2;
    const grid = laid(share);
    if (grid) [best, fits] = [grid, share];
    else tooLarge = share;
  }
  return best;
}

function tallGrids(view: View, wanted: number, stacks: Record<Place, Taken>, cpuScopa: Offset, front: number): TallGrid[] {
  const { z, scale } = stacks.farRight;
  const scopas = { ...stacks.farRight, front: z + (cpuScopa.z + CARD_W / 2) * scale + STACK_GAP };
  const grids: TallGrid[] = [];
  let least = 1;
  for (const sizes of TALL_GRIDS) {
    // After a scopa the table does not fill up again so far that it takes the last one
    const taken = sizes === TALL_GRIDS[TALL_GRIDS.length - 1] ? Object.values(stacks) : [...Object.values(stacks), scopas];
    // No row disappears when the table grows
    const ways = sizes.filter(([rows]) => rows >= least).map((size) => tallGrid(view, wanted, size, taken, front));
    const best = ways.reduce((a, b) => (b.share > a.share ? b : a));
    least = best.rows;
    grids.push({ ...best, small: best.share < SMALL * wanted });
  }
  return grids;
}

function tallLayout(view: View, game: TableSnapshot['game']): TableLayout {
  const front = groundZ(view, TALL_FRONT);
  const middle = (TALL_BACK + front) / 2;
  const briscola = game === 'briscola';
  const hand = handIn(view, TALL_HAND_TOP, handHeight(view.aspect, 0.222), 6);
  // A little smaller than those in the hand, and than what would fill the table
  const inHand = (CARD_W * hand.scale) / (2 * hand.depth * view.tan * view.aspect);
  const filling = briscola ? (CARD_W * TRICK) / widthAt(view, 1, middle) : tallGrid(view, 1, [2, 3], [], front).share;
  const wanted = Math.min(AT_EASE * Math.min(inHand, filling), briscola ? WIDEST_TRICK : WIDEST);
  const nearEdge = briscola ? Math.min(NEAR_EDGE, groundZ(view, TALL_HAND_SIDES)) : NEAR_EDGE;
  const around = (far: number, near: number) => {
    const stack = (place: Place) => inCorner(view, STACK * wanted, isFar(place) ? far : near, place, nearEdge);
    const stacks = { farLeft: stack('farLeft'), farRight: stack('farRight'), nearLeft: stack('nearLeft'), nearRight: stack('nearRight') };
    const cpuScopa = { x: CPU_SCOPA.x, z: mix(CPU_SCOPA.z.whole, CPU_SCOPA.z.cut, far) };
    return { stacks, cpuScopa, grids: tallGrids(view, wanted, stacks, cpuScopa, front) };
  };
  // The window cuts them off only as far as that helps the cards between them; in Briscola there are none
  const best = around(1, 1).grids.slice(0, FEW_CARDS);
  const needed = (layout: (out: number) => { grids: TallGrid[] }) => {
    let steps = 0;
    while (!briscola && steps < 10 && layout(steps / 10).grids.some(({ share }, i) => i < FEW_CARDS && share < 0.998 * best[i].share)) steps += 1;
    return steps / 10;
  };
  const far = needed((out) => around(out, 1));
  const near = needed((out) => around(far, out));
  const { stacks, cpuScopa, grids } = around(far, near);
  const own = stacks.nearLeft;
  const scale = widthAt(view, wanted, middle) / CARD_W;
  // Briscola leaves the middle free, so the deck and its trump come closer there, between the piles; it is high, and the far one is behind it
  const deckZ = (stacks.farRight.front + stacks.nearLeft.back) / 2 + STACK_RISES;
  const sideX = Math.min(DECK_X, inView(view, deckZ, scale) - (CARD_W * scale) / 2);
  // Where the trump ends that reaches in from the deck; the trick keeps out of its way
  const trumpEnds = sideX - (TRUMP_OUT + CARD_H / 2) * scale;
  const trickHalf = (TRICK_STEP + CARD_W / 2 + 0.05) * scale;
  return {
    view,
    wide: false,
    grids,
    deck: briscola
      ? { human: { x: sideX, z: deckZ, yaw: -0.02, scale }, cpu: { x: -sideX, z: deckZ, yaw: 0.02, scale } }
      : { human: stacks.nearRight, cpu: stacks.farLeft },
    pile: {
      human: { ...own, scopa: { x: mix(HUMAN_SCOPA_X.whole, HUMAN_SCOPA_X.cut, near), z: (front + 0.05 - own.z) / own.scale + CARD_W / 2 }, next: { x: -0.1, z: 0 } },
      // Its scopas and the far row are close by, so the label keeps to the far end
      cpu: { ...stacks.farRight, scopa: cpuScopa, next: { x: 0, z: -0.17 }, label: briscola ? undefined : { x: 0, z: -0.7 } },
    },
    trick: { z: middle, scale, aside: Math.max(0, trickHalf - trumpEnds) },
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
  const { x = 0, z, pitch, scale } = grid.lines[slot.row];
  return {
    x: x + (slot.col - (grid.cols - 1) / 2) * pitch + a * 0.022,
    y: stackY(0, scale),
    z: z + b * 0.018,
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

/** A card that takes others comes to rest partly on the first of them. */
export function takingPose(target: LyingPose, seat: Seat, id: string): LyingPose {
  const [a, , c] = jitterOf(id);
  const { scale } = target;
  const off = 0.42 * scale;
  let z = target.z + (seat === 'human' ? off : -off);
  // Where the arm ends sooner, the card lies further up on the other one; but not on a card behind it, then it is thrown
  const reached = Math.min(z, ARM_ENDS + (CARD_H / 2) * scale);
  if (seat === 'cpu' && target.z - reached < (CARD_H / 2) * scale) z = reached;
  return {
    ...target,
    x: target.x + (0.2 + a * 0.05) * scale,
    y: target.y + CARD_T * 1.6 * scale,
    z,
    yaw: -0.07 + c * 0.04,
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

/** The card of a scopa: face up across the pile, sticking out like a tally. */
export function scopaPose(layout: TableLayout, seat: Seat, index: number, nth: number, id: string): LyingPose {
  const { x, z, scopa, next, scale } = layout.pile[seat];
  const [a, , c] = jitterOf(id);
  return {
    x: x + (scopa.x + (nth % 4) * next.x + a * 0.05) * scale,
    y: stackY(index, scale),
    z: z + (scopa.z + (nth % 4) * next.z) * scale,
    // The opponent holds it by its upper end and comes from the left
    yaw: (seat === 'cpu' ? 1 : -1) * (Math.PI / 2) + c * 0.05,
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

  /** The window changed its shape: the same cards, in the same order. */
  setGrids(grids: SlotGrid[]): void {
    if (grids === this.grids) return;
    const ids = [...this.places.entries()]
      .sort(([, a], [, b]) => a.row - b.row || a.col - b.col)
      .map(([id]) => id);
    this.grids = grids;
    this.places.clear();
    this.level = 0;
    this.assign(ids);
  }

  /** `ids`: every card on the table now, or about to be. `near`: whose side of the table the new ones should lie on. */
  assign(ids: readonly string[], near: Seat = 'human'): void {
    const present = new Set(ids);
    for (const id of [...this.places.keys()]) if (!present.has(id)) this.places.delete(id);
    if (this.places.size === 0) this.level = 0;
    const added = ids.filter((id) => !this.places.has(id));
    if (added.length === 0) return;
    while (this.level < this.grids.length - 1 && !this.holds(this.grid, ids.length)) this.level += 1;
    const free = this.freeSlots(near).slice(0, added.length);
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
  private freeSlots(near: Seat): Slot[] {
    const { rows, cols } = this.grid;
    const taken = new Set([...this.places.values()].map((s) => s.row * 100 + s.col));
    const middle = (cols - 1) / 2;
    const slots: Slot[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) if (!taken.has(row * 100 + col)) slots.push({ row, col });
    }
    const away = (row: number) => (near === 'human' ? rows - 1 - row : row);
    const cost = (s: Slot) => Math.abs(s.col - middle) + away(s.row) * 0.3 + (s.col > middle ? 0 : 0.01);
    return slots.sort((a, b) => cost(a) - cost(b));
  }
}
