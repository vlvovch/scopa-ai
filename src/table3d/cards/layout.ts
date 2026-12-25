// Where every card belongs, for any window shape. Pure numbers, no three.js:
// the camera of stage/framing.ts decides what is visible, everything else
// follows from that. Two arrangements: "wide" has the deck and the piles
// beside the table cards, "tall" (phones held upright) puts them in the
// corners above and below.

import type { Seat, TableSnapshot } from '../contract';
import { CARD_H, CARD_T, CARD_W, CHARACTER, OPPONENT_SEAT } from '../space';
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

/** Rows and columns for the cards on the table. */
export interface SlotGrid {
  rows: number;
  cols: number;
  pitchX: number;
  pitchZ: number;
  centerZ: number;
  scale: number;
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
  deck: Record<Seat, Spot>;
  pile: Record<Seat, Spot & { /** Which way scopa cards stick out of it. */ scopaSide: 1 | -1 }>;
  trick: { x: number; z: number };
  hand: {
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

/** Share of the window height above the player's hand at rest. */
const HAND_TOP = 0.763;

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

/** Half the width of the table top visible at this z. */
function halfWidthAt(view: View, z: number): number {
  const depth = -view.eye[1] * view.forward[1] + (z - view.eye[2]) * view.forward[2];
  return depth * view.tan * view.aspect;
}

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

// ---------------------------------------------------------------------------
// The layout
// ---------------------------------------------------------------------------

/** Gap to the edge of the window, and between neighbouring things. */
const MARGIN = 0.13;
/** Spacing of the columns when there is room. */
const PITCH = 1.4;
/** Closest spacing, in card widths. */
const TIGHT = 1.03;
/** The stacks on the left stay inside this; the venues put a candle and a bowl beyond it. */
const LEFT_X = 4.92;
/** Nothing lies further back: the opponent's hands rest there. */
const BACK_Z = -2.95;
/** More cards than this never lie on a Scopa table in practice; the last grid takes them. */
const MAX_SLOTS = 14;

function gridsFor(halfX: number, back: number, front: number): SlotGrid[] {
  const depth = front - back;
  const centerZ = (front + back) / 2;
  const grid = (rows: number, cols: number): SlotGrid => {
    const rowSpace = (depth + 0.09) / rows - 0.09;
    const pitchX = Math.min(PITCH, cols > 1 ? (2 * halfX - CARD_W) / (cols - 1) : PITCH);
    // With narrower cards the outer ones may move further out
    const scale = Math.min(1, rowSpace / CARD_H, pitchX / (CARD_W * TIGHT));
    const spread = cols > 1 ? Math.min(PITCH, (2 * halfX - CARD_W * scale) / (cols - 1)) : PITCH;
    return { rows, cols, pitchX: spread, pitchZ: Math.min(CARD_H * scale + 0.16, rowSpace + 0.09), centerZ, scale };
  };
  const cols = clamp(Math.floor((2 * halfX - CARD_W) / (PITCH - 0.06)) + 1, 3, 6);
  const grids = [grid(1, cols), grid(2, cols)];
  if (grid(3, cols).scale > 0.92) grids.push(grid(3, cols));
  while (grids[grids.length - 1].rows * grids[grids.length - 1].cols < MAX_SLOTS) {
    const last = grids[grids.length - 1];
    grids.push(grid(last.rows, last.cols + 1));
  }
  return grids;
}

function computeLayout(aspect: number, game: TableSnapshot['game']): TableLayout {
  const view = viewFor(aspect);
  const front = groundZ(view, HAND_TOP - 0.008);
  const wide = halfWidthAt(view, 1) >= 5;

  // The player's hand: as large as the window allows, cut off a little at the bottom at most
  let handHeight = Math.min(0.238, (0.335 * aspect * CARD_H) / CARD_W);
  handHeight += 0.05 * clamp((aspect - 1.9) / 0.3, 0, 1);
  const depth = 7.2;
  const unit = 2 * view.tan * depth;
  const handScale = (handHeight * unit) / CARD_H;
  const hand: TableLayout['hand'] = {
    depth,
    scale: handScale,
    y: (0.5 - HAND_TOP - handHeight / 2) * unit,
    pitch: CARD_W * handScale * 0.9,
  };

  if (wide) {
    const deckX = Math.min(5.25, halfWidthAt(view, 1.3) - CARD_W / 2 - MARGIN);
    const cpuX = Math.min(5.05, halfWidthAt(view, -1.4) - CARD_W / 2 - MARGIN);
    const humanZ = Math.min(2.72, groundZ(view, 0.985) - CARD_H / 2);
    const humanX = Math.min(LEFT_X, halfWidthAt(view, humanZ + 1) - CARD_W / 2 - MARGIN);
    const leftX = Math.min(deckX, LEFT_X);
    // In nearly square windows the front row comes down to the player's own pile
    const beside = Math.min(leftX, cpuX, front > humanZ - CARD_H / 2 ? humanX : Infinity);
    return {
      view,
      wide,
      grids: gridsFor(beside - CARD_W / 2 - MARGIN, BACK_Z, front),
      deck: {
        human: { x: deckX, z: 0.25, yaw: -0.03 },
        cpu: { x: -leftX, z: -0.6, yaw: 0.03 },
      },
      pile: {
        human: { x: -humanX, z: humanZ, yaw: 0.07, scopaSide: 1 },
        cpu: { x: cpuX, z: -2.4, yaw: -0.05, scopaSide: 1 },
      },
      trick: { x: 0, z: (BACK_Z + front) / 2 + 0.15 },
      hand,
    };
  }

  const farZ = -2.72;
  const farX = Math.min(3.3, halfWidthAt(view, farZ + 1) - CARD_W / 2 - MARGIN);
  const nearZ = front - CARD_H / 2;
  const nearX = halfWidthAt(view, front) - CARD_W / 2 - MARGIN * 0.6;
  const rowsBack = farZ + CARD_H / 2 + 0.1;
  const rowsFront = nearZ - CARD_H / 2 - 0.1;
  const middle = (rowsBack + rowsFront) / 2;
  const sideX = halfWidthAt(view, middle + 1) - CARD_W / 2 - MARGIN * 0.6;
  return {
    view,
    wide,
    grids: gridsFor(halfWidthAt(view, rowsFront) - MARGIN, rowsBack, rowsFront),
    // Briscola leaves the middle free, so the deck and its trump come closer there
    deck: game === 'briscola'
      ? { human: { x: sideX, z: middle, yaw: -0.02 }, cpu: { x: -sideX, z: middle, yaw: 0.02 } }
      : { human: { x: nearX, z: nearZ, yaw: -0.03 }, cpu: { x: -farX, z: farZ, yaw: 0.03 } },
    pile: {
      human: { x: -nearX, z: nearZ, yaw: 0.05, scopaSide: 1 },
      cpu: { x: farX, z: farZ, yaw: -0.05, scopaSide: -1 },
    },
    trick: { x: 0, z: middle },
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

/** Height of a card's centre when `below` cards lie under it. */
export const stackY = (below: number) => (below + 0.5) * CARD_T + 0.003;

export function tablePose(grid: SlotGrid, slot: Slot, id: string): LyingPose {
  const [a, b, c] = jitterOf(id);
  return {
    x: (slot.col - (grid.cols - 1) / 2) * grid.pitchX + a * 0.022,
    y: stackY(0),
    z: grid.centerZ + (slot.row - (grid.rows - 1) / 2) * grid.pitchZ + b * 0.018,
    yaw: c * 0.024,
    scale: grid.scale,
    faceUp: true,
  };
}

/** A card that takes others comes to rest partly on the first of them. */
export function takingPose(target: LyingPose, seat: Seat, id: string): LyingPose {
  const [a, , c] = jitterOf(id);
  const side = seat === 'human' ? 1 : -1;
  return {
    ...target,
    x: target.x + 0.2 + a * 0.05,
    y: target.y + CARD_T * 1.6,
    z: target.z + side * 0.42,
    yaw: -0.07 + c * 0.04,
  };
}

/** Briscola: the two cards of a trick, each nearer to whoever played it. */
export function trickPose(layout: TableLayout, seat: Seat, follows: boolean, dealer: Seat, id: string): LyingPose {
  const [a, b, c] = jitterOf(id);
  const side = seat === 'human' ? 1 : -1;
  // In a tall window the trump reaches in from the deck's side
  const shift = layout.wide ? 0 : dealer === 'human' ? -0.42 : 0.42;
  return {
    x: layout.trick.x + shift + side * 0.47 + a * 0.03,
    y: stackY(follows ? 1.6 : 0),
    z: layout.trick.z + side * 0.74 + b * 0.03,
    yaw: -side * 0.09 + c * 0.03,
    scale: 1,
    faceUp: true,
  };
}

/** The deck, counted from the bottom card; `raised` when a trump card lies beneath it. */
export function deckPose(layout: TableLayout, dealer: Seat, index: number, raised: boolean): LyingPose {
  const spot = layout.deck[dealer];
  const [a, b, c] = jitterOf(`deck${index}`);
  return {
    x: spot.x + a * 0.012,
    y: stackY(index + (raised ? 1 : 0)),
    z: spot.z + b * 0.012,
    yaw: spot.yaw + c * 0.012,
    scale: 1,
    faceUp: false,
  };
}

/** Briscola's trump: face up, crosswise under the deck, its head end in view. */
export function trumpPose(layout: TableLayout, dealer: Seat): LyingPose {
  const spot = layout.deck[dealer];
  const side = spot.x > 0 ? 1 : -1;
  return {
    x: spot.x - side * 1.05,
    y: stackY(0),
    z: spot.z + 0.02,
    yaw: side * (Math.PI / 2) - side * 0.025,
    scale: 1,
    faceUp: true,
  };
}

/** A won card, counted from the bottom of the pile. */
export function pilePose(layout: TableLayout, seat: Seat, index: number, id: string): LyingPose {
  const spot = layout.pile[seat];
  const [a, b, c] = jitterOf(id);
  return {
    x: spot.x + a * 0.035,
    y: stackY(index),
    z: spot.z + b * 0.035,
    yaw: spot.yaw + c * 0.045,
    scale: 1,
    faceUp: false,
  };
}

/** The card of a scopa: face up across the pile, sticking out like a tally. */
export function scopaPose(layout: TableLayout, seat: Seat, index: number, nth: number, id: string): LyingPose {
  const spot = layout.pile[seat];
  const [a, , c] = jitterOf(id);
  const side = spot.scopaSide;
  return {
    x: spot.x + side * ((seat === 'human' ? 0.72 : 0.62) + a * 0.05),
    y: stackY(index),
    // Seen from low down, a later (higher) card across the table would hide the earlier ones, so it goes behind them
    z: spot.z + (seat === 'human' ? -0.38 + (nth % 4) * 0.27 : 0.45 - (nth % 4) * 0.18),
    // The opponent holds it by its upper end and comes from the left
    yaw: (seat === 'cpu' ? 1 : -side) * (Math.PI / 2) + c * 0.05,
    scale: 1,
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
 * places), and back to the first one once the table has been cleared.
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

  /** `ids`: every card on the table now, or about to be. */
  assign(ids: readonly string[]): void {
    const present = new Set(ids);
    for (const id of [...this.places.keys()]) if (!present.has(id)) this.places.delete(id);
    if (this.places.size === 0) this.level = 0;
    const added = ids.filter((id) => !this.places.has(id));
    if (added.length === 0) return;
    while (this.level < this.grids.length - 1 && ids.length > this.grid.rows * this.grid.cols) this.level += 1;
    const free = this.freeSlots().slice(0, added.length);
    // Cards laid out together lie in the order the game lists them
    free.sort((a, b) => a.row - b.row || a.col - b.col);
    added.forEach((id, i) => {
      const slot = free[i];
      if (slot) this.places.set(id, slot);
    });
  }

  /** Free places, the best ones first: near the middle, near the player. */
  private freeSlots(): Slot[] {
    const { rows, cols } = this.grid;
    const taken = new Set([...this.places.values()].map((s) => s.row * 100 + s.col));
    const middle = (cols - 1) / 2;
    const slots: Slot[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) if (!taken.has(row * 100 + col)) slots.push({ row, col });
    }
    const cost = (s: Slot) => Math.abs(s.col - middle) + (rows - 1 - s.row) * 0.3 + (s.col > middle ? 0 : 0.01);
    return slots.sort((a, b) => cost(a) - cost(b));
  }
}
