// Mouse, touch and pen on the cards: hovering, taps, double taps, and
// dragging a card from the hand to the table. This file turns pointer events
// into gestures; CardTable.ts knows where the cards are and what they mean.

import { Euler, type PerspectiveCamera, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import type { Seat } from '../contract';
import { CARD_W, TABLE } from '../space';
import { approach, clamp01, Pose } from './motion';

export type Hit =
  | { kind: 'hand'; id: string }
  | { kind: 'table'; id: string }
  | { kind: 'pile'; seat: Seat }
  | { kind: 'fan' };

export interface PointerRay {
  origin: Vector3;
  direction: Vector3;
  /** Window coordinates, 0..1 from the left and from the top. */
  x: number;
  y: number;
  /** A finger: be generous. */
  touch: boolean;
  /** Of the event, ms. */
  time: number;
}

export interface InputTarget {
  pick(ray: PointerRay): Hit | null;
  canDrag(hit: Hit): boolean;
  canTap(hit: Hit): boolean;
  hover(hit: Hit | null, ray: PointerRay | null): void;
  tap(hit: Hit, double: boolean): void;
  /** `from`: where the pointer was pressed; a quick one is far from there by now, and dragMove follows at once. */
  dragStart(hit: Hit, from: PointerRay): void;
  dragMove(ray: PointerRay): void;
  /** `cancelled`: the browser took the pointer away. */
  dragEnd(ray: PointerRay, cancelled: boolean): void;
}

const DOUBLE_TAP_MS = 340;
/** Movement (CSS pixels) that turns a press into a drag. */
const SLOP = { mouse: 5, touch: 10 };

const keyOf = (hit: Hit) => (hit.kind === 'pile' ? `pile-${hit.seat}` : hit.kind === 'fan' ? 'fan' : hit.id);

export class CardInput {
  private pointerId: number | null = null;
  private pressed: Hit | null = null;
  private dragging = false;
  /** The event that pressed it. */
  private down: PointerEvent | null = null;
  private lastTap: { key: string; time: number } | null = null;
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly ray: PointerRay = { origin: new Vector3(), direction: new Vector3(), x: 0, y: 0, touch: false, time: 0 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: PerspectiveCamera,
    private readonly target: InputTarget,
  ) {
    // Otherwise the browser takes a drag on a phone for scrolling
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('pointerleave', this.onLeave);
  }

  /** The card under the pointer is gone, or nothing may be dragged any more. */
  release(): void {
    this.pressed = null;
    this.dragging = false;
    this.canvas.style.cursor = '';
  }

  /** The pointer will not be heard of again: the browser took it, or the canvas leaves the page. */
  cancel(): void {
    this.pointerId = null;
    const { dragging } = this;
    this.release();
    if (dragging) this.target.dragEnd(this.ray, true);
    this.target.hover(null, null);
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    this.canvas.style.cursor = '';
    this.canvas.style.touchAction = '';
  }

  private aim(event: PointerEvent): PointerRay {
    const { ray } = this;
    const rect = this.canvas.getBoundingClientRect();
    ray.x = (event.clientX - rect.left) / Math.max(1, rect.width);
    ray.y = (event.clientY - rect.top) / Math.max(1, rect.height);
    ray.touch = event.pointerType !== 'mouse';
    ray.time = event.timeStamp;
    this.raycaster.setFromCamera(this.ndc.set(ray.x * 2 - 1, 1 - ray.y * 2), this.camera);
    ray.origin.copy(this.raycaster.ray.origin);
    ray.direction.copy(this.raycaster.ray.direction);
    return ray;
  }

  private showCursor(hit: Hit | null): void {
    const { target } = this;
    let cursor = '';
    if (this.dragging) cursor = 'grabbing';
    else if (hit && target.canDrag(hit)) cursor = 'grab';
    else if (hit && target.canTap(hit)) cursor = 'pointer';
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;
  }

  private readonly onDown = (event: PointerEvent): void => {
    if (this.pointerId !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const ray = this.aim(event);
    this.pressed = this.target.pick(ray);
    // Without a hit the pointer is not captured, and its release may never be seen here
    if (!this.pressed) return;
    this.pointerId = event.pointerId;
    this.down = event;
    // Synthetic events (tests) have no pointer to capture
    if (event.isTrusted) this.canvas.setPointerCapture(event.pointerId);
    this.target.hover(this.pressed, ray);
  };

  private readonly onMove = (event: PointerEvent): void => {
    if (this.pointerId !== null && event.pointerId !== this.pointerId) return;
    const ray = this.aim(event);
    if (this.dragging) {
      this.target.dragMove(ray);
      return;
    }
    if (this.pressed && this.down) {
      const moved = Math.hypot(event.clientX - this.down.clientX, event.clientY - this.down.clientY);
      if (moved > (ray.touch ? SLOP.touch : SLOP.mouse) && this.target.canDrag(this.pressed)) {
        this.dragging = true;
        this.lastTap = null;
        this.showCursor(this.pressed);
        this.target.dragStart(this.pressed, this.aim(this.down));
        this.target.dragMove(this.aim(event));
      }
      return;
    }
    if (ray.touch) return;
    const hit = this.target.pick(ray);
    this.target.hover(hit, ray);
    this.showCursor(hit);
  };

  private readonly onUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    const ray = this.aim(event);
    const { pressed, dragging } = this;
    this.release();
    if (dragging) {
      this.target.dragEnd(ray, false);
    } else if (pressed && this.target.canTap(pressed)) {
      const hit = this.target.pick(ray);
      // The finger may have slipped, but not onto something else
      if (hit && keyOf(hit) === keyOf(pressed)) this.tap(hit, event.timeStamp);
    }
    const under = ray.touch ? null : this.target.pick(ray);
    this.target.hover(under, ray);
    this.showCursor(under);
  };

  /** As in the DOM: two clicks, then the double click. */
  private tap(hit: Hit, time: number): void {
    const key = keyOf(hit);
    const again = this.lastTap?.key === key && time - this.lastTap.time < DOUBLE_TAP_MS;
    this.lastTap = again ? null : { key, time };
    this.target.tap(hit, false);
    if (again) this.target.tap(hit, true);
  }

  private readonly onCancel = (event: PointerEvent): void => {
    if (event.pointerId === this.pointerId) this.cancel();
  };

  private readonly onLeave = (): void => {
    if (this.pointerId === null) this.target.hover(null, null);
  };
}

// ---------------------------------------------------------------------------

/** Height above the table at which a dragged card floats; larger ones higher, as they do not lie quite flat. */
const FLOAT_Y = 0.85;
/** It does not go further to the side. */
const SIDE = TABLE.halfW - CARD_W / 2;
/** With the mouse: the card's centre above this window height is over the table. */
const OVER_TABLE = 0.79;
/** A finger plays the card when it has gone up by this share of the window, wherever it took it. */
const FINGER_RISE = 0.08;
/** Less than this (CSS pixels) is a slip, or a card that is put back. */
const LEAST_RISE = 40;
/** A finger that has gone up by LEAST_RISE within this time (ms) throws the card onto the table. */
const FLICK_MS = 100;

interface FingerAt {
  /** CSS pixels. */
  x: number;
  y: number;
  /** ms */
  time: number;
}

/** Is the card played if the finger lets go at `now`? `way`: from the touch-down on; `height`: of the window. */
export function fingerPlays(way: readonly FingerAt[], now: number, height: number): boolean {
  const to = way[way.length - 1];
  const rise = way[0].y - to.y;
  if (rise < LEAST_RISE) return false;
  if (rise >= FINGER_RISE * height) return true;
  // No news of a finger means that it has not moved
  let before = way[0];
  for (const at of way) if (at.time <= now - FLICK_MS) before = at;
  const up = before.y - to.y;
  return up >= LEAST_RISE && up > Math.abs(to.x - before.x);
}

const UP = new Vector3(0, 1, 0);
const wanted = new Vector3();
const over = new Vector3();
const lean = new Vector3();
const turn = new Quaternion();
const turnB = new Quaternion();
const tip = new Euler();

/**
 * The card between the player's fingers: follows the pointer with a little
 * inertia and leans into the movement. It lies flat over the table when a
 * release would play it; otherwise it is held up like the cards in the hand.
 */
export class DragMotion {
  active = false;
  /** Released now, the card would be played. */
  overTable = false;
  private readonly position = new Vector3();
  readonly velocity = new Vector3();
  private readonly tilt = new Vector3();
  private readonly origin = new Vector3();
  private readonly direction = new Vector3();
  private x = 0;
  private y = 0;
  private offsetX = 0;
  private offsetY = 0;
  private now = 0;
  /** Null for the mouse. */
  private finger: FingerAt[] | null = null;
  private size = { width: 1, height: 1 };
  /** 1 = held up, 0 = flat over the table. */
  private fromHand = 1;
  /** How the card was turned when it was taken, perhaps in mid-air, and how much of that is left (1..0). */
  private readonly taken = new Pose();
  private left = 0;

  constructor(private readonly camera: PerspectiveCamera) {}

  /** `cardX`, `cardY`: where the card's centre belongs in the window (0..1); `size`: of the window, in CSS pixels. */
  start(pose: Pose, from: PointerRay, cardX: number, cardY: number, size: { width: number; height: number }): void {
    this.active = true;
    this.position.copy(pose.position);
    this.taken.copy(pose);
    this.left = 1;
    this.velocity.set(0, 0, 0);
    this.tilt.set(0, 0, 0);
    this.fromHand = 1;
    this.offsetX = cardX - from.x;
    // A finger would hide the card, so it is held at its lower end
    this.offsetY = from.touch ? Math.min(cardY - from.y, -0.05) : cardY - from.y;
    this.finger = from.touch ? [] : null;
    this.size = size;
    this.move(from);
  }

  move(ray: PointerRay): void {
    this.x = ray.x + this.offsetX;
    this.y = ray.y + this.offsetY;
    this.now = ray.time;
    this.finger?.push({ x: ray.x * this.size.width, y: ray.y * this.size.height, time: ray.time });
    this.overTable = this.plays();
  }

  private plays(): boolean {
    if (this.finger) return fingerPlays(this.finger, this.now, this.size.height);
    return this.y < OVER_TABLE && this.isOverTable();
  }

  /** From the camera to the card's centre. */
  private aim(): void {
    const { camera, origin, direction } = this;
    origin.setFromMatrixPosition(camera.matrixWorld);
    direction.set(this.x * 2 - 1, 1 - this.y * 2, 0.5).unproject(camera).sub(origin).normalize();
  }

  private isOverTable(): boolean {
    this.aim();
    const { origin, direction } = this;
    if (direction.y >= -0.02) return false;
    const t = -origin.y / direction.y;
    const z = origin.z + direction.z * t;
    return Math.abs(origin.x + direction.x * t) < TABLE.halfW - 0.25
      && z > TABLE.centerZ - TABLE.halfD - 0.3
      && z < TABLE.centerZ + TABLE.halfD;
  }

  stop(): void {
    this.active = false;
    this.overTable = false;
  }

  /** Writes the card's pose; `depth` and `handScale` are those of the player's hand, `tableScale` that of the cards on the table. */
  update(dt: number, depth: number, handScale: number, out: Pose, tableScale = 1): void {
    const { camera, origin, direction } = this;
    // A finger that keeps still for a moment throws the card no more
    this.now += dt * 1000;
    this.overTable = this.plays();
    this.fromHand = approach(this.fromHand, this.overTable ? 0 : 1, 16, dt);
    this.aim();
    // Over the table, but not off its edges
    const farZ = (TABLE.centerZ - TABLE.halfD + 0.4 - origin.z) / direction.z;
    const floatY = FLOAT_Y * Math.max(1, tableScale);
    const down = direction.y < 0 ? (floatY - origin.y) / direction.y : Infinity;
    over.copy(direction).multiplyScalar(Math.min(down, farZ)).add(origin);
    over.y = floatY;
    over.x = Math.max(-SIDE, Math.min(SIDE, over.x));
    camera.getWorldDirection(lean);
    wanted.copy(direction).multiplyScalar(depth / Math.max(0.3, direction.dot(lean))).add(origin);
    wanted.lerp(over, 1 - this.fromHand);

    const rate = 30;
    const decay = Math.exp(-rate * dt);
    for (const c of ['x', 'y', 'z'] as const) {
      const gap = this.position[c] - wanted[c];
      const push = this.velocity[c] + rate * gap;
      this.position[c] = wanted[c] + (gap + push * dt) * decay;
      this.velocity[c] = (this.velocity[c] - rate * push * dt) * decay;
    }

    lean.crossVectors(UP, this.velocity).multiplyScalar(0.032);
    if (lean.length() > 0.55) lean.setLength(0.55);
    this.tilt.lerp(lean, 1 - Math.exp(-14 * dt));

    // In the hand it faces the player; over the table it lies almost flat
    out.quaternion.copy(camera.quaternion).multiply(turn.setFromEuler(tip.set(-0.1, 0, 0)));
    out.quaternion.slerp(turnB.setFromEuler(tip.set(-Math.PI / 2 + 0.42, 0, 0)), 1 - this.fromHand);
    const angle = this.tilt.length();
    if (angle > 1e-4) out.quaternion.premultiply(turn.setFromAxisAngle(lean.copy(this.tilt).divideScalar(angle), angle));
    out.position.copy(this.position);
    out.scale = (handScale * this.fromHand + tableScale * (1 - this.fromHand)) * 1.04;
    out.bend = 0.035 + 0.05 * clamp01(angle * 1.6);
    out.held = 0.35 + 0.65 * this.fromHand;

    const { taken } = this;
    this.left = approach(this.left, 0, 14, dt);
    out.quaternion.slerp(taken.quaternion, this.left);
    out.scale += (taken.scale - out.scale) * this.left;
    out.bend += (taken.bend - out.bend) * this.left;
    out.held += (taken.held - out.held) * this.left;
  }
}
