// The cards of the 3D table. Give it a snapshot whenever something changed;
// it finds the differences and moves the cards: dealing, playing, capturing,
// drawing, gathering. The snapshot is the truth: however much was skipped or
// interrupted, the cards end up where it says.

import { Euler, type Object3D, Quaternion, Vector3 } from 'three';
import type { DeckType, Seat, TableActions, TableCard, TableSnapshot } from '../contract';
import { otherSeat, SEATS } from '../contract';
import type { Character, PlayManner } from '../characters/Character';
import { playTimes } from '../characters/rig/playPath';
import type { SoundName } from '../sound/kit';
import type { Place as Spot, TableSounds, Touch } from '../sound/CardSounds';
import { CARD_H, CARD_T, CARD_W } from '../space';
import { QUALITY } from '../stage/quality';
import type { Stage } from '../stage/Stage';
import { moveMs, playsIn, TURN_MS_3D } from '../timing';
import { type CardLook, CardMeshes } from './cardMeshes';
import { faceIndex } from './cardTextures';
import { firstToTake, Gather } from './gather';
import { CardInput, DragMotion, type Hit, type InputTarget, type PointerRay } from './input';
import {
  beyondReach, deckPose, fanPose, handPose, type HeldPose, labelByScopa, layoutFor, LONELY_FAN, type LyingPose, openedFanPose, pilePose, scopaPose, type Size2D, stackY, type TableLayout,
  tablePose, TableSlots, takingPose, trickPose, trumpPose,
} from './layout';
import { approach, carry, clamp01, type Flight, MovingCard, Pose, smooth, toss } from './motion';
import { openTurn, turnOf } from './openHand';
import { dealOrder, type Held, matchCards, type Place, placementOf } from './places';
import { slideFrom } from './slideWay';

/** What the cards need from the opponent (characters/Character.ts). */
export type OpponentHands = Pick<Character, 'fanAnchor' | 'pinchAnchor' | 'holdsFan' | 'playCard' | 'collect' | 'setHandCount'>;

export interface CardTableOptions {
  stage: Stage;
  deck: DeckType;
  /** How the opponent brings the card to the table that `snapshot.play` is about; without it, just so. */
  manner?: (snapshot: TableSnapshot) => PlayManner;
  /** The seed of that gesture (the lab: the same one every time); default a random one. */
  seed?: () => number;
  /** Whoever makes the sounds; left out, the cards move in silence. */
  sounds?: TableSounds;
  /** A card of the player's own has touched the table: what the phone in the hand answers. */
  felt?: () => void;
}

export interface LabelPoints {
  /** Null while there is no deck. */
  deck: Vector3 | null;
  pileHuman: Vector3;
  pileCpu: Vector3;
}

/** The middle of its top card, and the scale of its cards. */
export interface Stack {
  top: Vector3;
  scale: number;
  /** A single card that sticks out of a pile crosswise. */
  across?: boolean;
}

/** Just above a stack of so many cards. */
const topOf = (cards: number, scale: number) => stackY(cards, scale) + 0.02;
/** Whether a card that lies straight on the table is in the way of a stack, or the other way round. */
const touches = ({ top, scale, across }: Stack, card: LyingPose) => {
  const [halfX, halfZ] = across ? [CARD_H / 2, CARD_W / 2] : [CARD_W / 2, CARD_H / 2];
  return Math.abs(top.x - card.x) < halfX * scale + (CARD_W / 2) * card.scale && Math.abs(top.z - card.z) < halfZ * scale + (CARD_H / 2) * card.scale;
};
const DECK_SIZE = 40;
/** A few more than the deck, in case a snapshot has cards nobody has accounted for. */
const CAPACITY = DECK_SIZE + 8;
/** Below this duration multiplier nothing is animated. */
const INSTANT = 0.05;
/** The opponent's hand sets out for a trick it has won this long before the trick is taken away. */
const REACHES_BEFORE = 0.55;
/** Where the opponent holds up the card of a scopa: over the table, on the way to its pile, so that the arm stays below the face. */
const HELD_UP = { x: 0.4, y: 1.32, z: -1.1 } as const;
/** How large the card of a scopa is then, at most; closer to the eye it needs no more. */
const SHOWN = 1.25;
/**
 * How far a chosen hand card comes up, in card heights: less where the cards
 * on the table begin right above the hand, in a tall window and with two rows
 * in a wide one.
 */
const LIFT = { high: 0.17, low: 0.07 } as const;
/** A card on its way into the hand can be taken when it has done this share of the way and its face is turned this far to the player (cosine). */
const IN_REACH = { arrived: 0.5, facing: 0.5 } as const;
/** How long a dropped card waits for the game to accept it (seconds). */
const DROP_PATIENCE = 0.25;
/** A card that was let go is heard when it is this close to its place in the hand (units), and after so many seconds in any case. */
const HOME = { near: 0.2, within: 0.6 } as const;

/** So many seconds after the opponent has let go of a scopa's card its head is on its way up. */
const SITS_UP = 0.12;

const seconds = (ms: number) => ms / 1000;

type Where = Place | { zone: 'deck'; index: number } | { zone: 'away' };

class Body {
  id: string | null = null;
  card: TableCard | null = null;
  where: Where = { zone: 'away' };
  readonly motion: MovingCard;
  readonly look: CardLook = { face: -1, dim: 1, glow: 0, mark: 0, shade: 0, visible: true };
  /** Where a lying card rests; kept up to date by CardTable.settle(). */
  readonly rest = new Pose();
  /** 0..1: how far a hand card is raised out of the hand, a table card off the table. */
  raise = 0;
  /** How far a hand card turns towards the pointer that is over it, radians. */
  readonly tilt = { x: 0, y: 0 };
  /** A light that comes and goes with a performance (a scopa). */
  shine = 0;
  wantedShine = 0;
  /** The other side is about to take this card, or takes with it. */
  claimed = false;

  constructor(readonly index: number, place: (body: Body, out: Pose) => void) {
    this.motion = new MovingCard((out) => place(this, out));
  }
}

const FLAT = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
const TURNED = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
const UP = new Vector3(0, 1, 0);

const euler = new Euler();
const turn = new Quaternion();
const spot = new Vector3();
const anchorAt = new Vector3();
const anchorTurn = new Quaternion();
const anchorScale = new Vector3();
const local = new Vector3();
const heldPose: HeldPose = { x: 0, y: 0, z: 0, roll: 0, scale: 1 };
const placed = new Pose();

function lying(from: LyingPose, out: Pose): Pose {
  out.position.set(from.x, from.y, from.z);
  out.quaternion.setFromAxisAngle(UP, from.yaw).multiply(FLAT);
  if (!from.faceUp) out.quaternion.multiply(TURNED);
  out.scale = from.scale;
  out.bend = 0;
  out.held = 0;
  return out;
}

/** Something between -1 and 1: no two cards are thrown quite the same way. */
const vary = () => Math.random() * 2 - 1;

/** Something that happens at a moment of a performance; `run` hears how long it is until then (0, or a little later). */
interface Cue {
  at: number;
  run: (left: number) => void;
}

/** What is due by now, or within `ahead` seconds. */
function runDue(cues: Cue[], time: number, ahead = 0): void {
  while (cues.length > 0 && time >= cues[0].at - ahead) {
    const { at, run } = cues.shift()!;
    run(at - time);
  }
}

/** How a card sounds that the opponent brings down, 0..1: laid down gently, or thrown. */
const COMES_DOWN: Record<PlayManner, number> = { lay: 0.75, slide: 0.55, toss: 0.95, snap: 1, show: 0.85 };
/** What is brought down gently is seen to lie so many seconds before the end of its way: the rest is less than a pixel. */
const SEEN_DOWN = 0.02;
/**
 * The cards the opponent is going to take light up when the player has `known` its own card for so many seconds: when that
 * is turned to their eyes at least so far (`facing`). They come up by so much while they are lit.
 */
const CLAIMED = { raise: 0.1, known: 0.28, facing: 0.45 } as const;
/** So many seconds before a card comes down on others nothing on the table is raised any more, or it would end under what it takes. */
const LIE_FLAT = 0.3;
/** With the animations off everything jumps, a bot's whole move within some hundredths of a second: one sound in this time (seconds) will do. */
const JUMPS_APART = 0.15;

const samePlace = (a: Where, b: Where): boolean => {
  if (a.zone !== b.zone) return false;
  const [x, y] = [a, b] as [Record<string, unknown>, Record<string, unknown>];
  return Object.keys(x).every((key) => x[key] === y[key]);
};

export class CardTable implements InputTarget {
  readonly object: Object3D;
  readonly ready: Promise<void>;
  /** 0..1: how much the playing surface should light up for a dragged card. */
  dropGlow = 0;

  private readonly stage: Stage;
  private readonly meshes: CardMeshes;
  private readonly manner: CardTableOptions['manner'];
  private readonly sounds: TableSounds | null;
  private readonly felt: CardTableOptions['felt'];
  /** The player's own card on its way to the table, until it is felt there. */
  private coming: Body | null = null;
  private readonly seed: () => number;
  private readonly input: CardInput;
  private readonly drag: DragMotion;
  private readonly bodies: Body[] = [];
  private readonly slots: TableSlots;
  private readonly offResize: () => void;

  private layout: TableLayout;
  private snapshot: TableSnapshot | null = null;
  private actions: TableActions = {};
  private opponent: OpponentHands | null = null;
  private speed = 1;
  /** The last change was not performed: no gesture, the cards are simply where they belong. */
  private still = false;
  private time = 0;

  private hovered: string | null = null;
  private focused: string | null = null;
  private readonly pointer: { x: number; y: number } = { x: 0.5, y: 1 };
  private dragged: Body | null = null;
  private dropped: { body: Body; patience: number } | null = null;
  /** 0 = waiting for the others, 1 = the player's turn: the hand comes up. */
  private attention = 0;
  private lift: number = LIFT.high;
  /** The deck hops while the trump card slides under it. */
  private deckHop = 0;
  private wantedDeckHop = 0;
  /** The card that is being drawn over the cloth, and where it was a frame ago. */
  private rubbing: Body | null = null;
  private readonly rubbedAt = new Vector3();
  /** A card that was let go and is on its way back into the hand: how far from it, and since when. */
  private homing: { body: Body; far: number; since: number } | null = null;
  private jumpedAt = -1;
  private readonly labels = { deck: new Vector3(), pileHuman: new Vector3(), pileCpu: new Vector3() };
  /** How large the label of the player's pile is, in CSS pixels. */
  pileLabel: Size2D = { width: 120, height: 43 };
  /** How far from the middle of the player's pile it is by now, for cards of scale 1. */
  private labelZ = 0;

  constructor(options: CardTableOptions) {
    const { stage } = options;
    this.stage = stage;
    this.manner = options.manner;
    this.sounds = options.sounds ?? null;
    this.felt = options.felt;
    this.seed = options.seed ?? Math.random;
    this.layout = layoutFor(stage.size.aspect, 'scopa');
    this.slots = new TableSlots(this.layout.grids);
    const { capabilities } = stage.renderer;
    this.meshes = new CardMeshes(
      CAPACITY,
      QUALITY[stage.quality].detail >= 1 && capabilities.maxTextureSize >= 4096,
      Math.min(stage.quality === 'low' ? 4 : 16, capabilities.getMaxAnisotropy()),
      QUALITY[stage.quality].trim !== null,
    );
    this.object = this.meshes.object;
    for (let i = 0; i < CAPACITY; i++) {
      const body = new Body(i, (b, out) => this.place(b, out));
      body.where = i < DECK_SIZE ? { zone: 'deck', index: i } : { zone: 'away' };
      body.look.visible = i < DECK_SIZE;
      this.settle(body);
      body.motion.snap();
      this.bodies.push(body);
    }
    this.drag = new DragMotion(stage.camera);
    this.input = new CardInput(stage.canvas, stage.camera, this);
    this.offResize = stage.onResize(() => this.relayout());
    this.ready = this.meshes.setDeck(options.deck);
    this.draw();
  }

  // -- settings ---------------------------------------------------------------

  setDeck(deck: DeckType): Promise<void> {
    return this.meshes.setDeck(deck);
  }

  /** Multiplies all durations: 0.02 instant, 0.5 fast, 1 normal, 1.6 slow. */
  setSpeed(multiplier: number): void {
    this.speed = multiplier;
  }

  setActions(actions: TableActions): void {
    this.actions = actions;
  }

  setOpponent(hands: OpponentHands | null): void {
    if (hands === this.opponent) return;
    this.opponent = hands;
    const held = this.inHand('cpu');
    hands?.setHandCount(held.length);
    for (const body of held) body.motion.detach();
  }

  /** Raises a hand card as the pointer would (keyboard, screen readers). */
  setHover(cardId: string | null): void {
    this.focused = cardId;
  }

  /** The canvas leaves the page: a card in the player's fingers goes back to the hand. */
  cancelPointer(): void {
    this.input.cancel();
  }

  get isDragging(): boolean {
    return this.drag.active;
  }

  /** No card is on its way, nor in the player's fingers. */
  get isStill(): boolean {
    return !this.drag.active && !this.dropped && this.bodies.every(({ motion }) => !motion.busy);
  }

  /** The card or packet that is on its way over the table now; null while all lie still. The hands' own cards do not count. */
  get action(): Vector3 | null {
    if (this.leading?.motion.busy) return this.leading.motion.pose.position;
    for (const { where, motion } of this.bodies) {
      const step = motion.steps[0];
      if (step && where.zone !== 'hand' && where.zone !== 'deck' && where.zone !== 'away') return motion.pose.position;
    }
    return null;
  }

  /** Where a card is, if it is one that everybody can see. */
  spotOf(cardId: string): Vector3 | null {
    const body = this.bodies.find(({ id, where }) => id === cardId && where.zone !== 'hand' && where.zone !== 'deck');
    return body?.motion.pose.position ?? null;
  }

  /** The deck, if there is one, the two piles, and the cards of the scopas in them. */
  getStacks(): Stack[] {
    const { layout, snapshot } = this;
    const deckCards = this.countDeck();
    const stack = ({ x, z, scale }: TableLayout['deck'][Seat], cards: number): Stack => ({ top: new Vector3(x, topOf(cards, scale), z), scale });
    return [
      ...(deckCards > 0 ? [stack(layout.deck[snapshot?.dealer ?? 'cpu'], deckCards)] : []),
      ...SEATS.map((seat) => stack(layout.pile[seat], snapshot?.piles[seat].cards.length ?? 0)),
      ...this.bodies.filter(({ where, motion }) => where.zone === 'scopa' && !motion.busy).map(({ rest: { position, scale } }): Stack => (
        { top: position.clone().setY(position.y + CARD_T * scale), scale, across: true }
      )),
    ];
  }

  /** Where the counters of the deck and the piles belong: on the top cards. */
  getLabelPoints(): LabelPoints {
    const { layout, labels, snapshot } = this;
    const deckCards = this.countDeck();
    const above = (at: Vector3, { x, z, scale, label = { x: 0, z: 0 } }: TableLayout['deck'][Seat], cards: number) => (
      at.set(x + label.x * scale, topOf(cards, scale), z + label.z * scale)
    );
    above(labels.deck, layout.deck[snapshot?.dealer ?? 'cpu'], deckCards);
    above(labels.pileHuman, layout.pile.human, snapshot?.piles.human.cards.length ?? 0);
    labels.pileHuman.z = layout.pile.human.z + this.labelZ * layout.pile.human.scale;
    above(labels.pileCpu, layout.pile.cpu, snapshot?.piles.cpu.cards.length ?? 0);
    return { deck: deckCards > 0 ? labels.deck : null, pileHuman: labels.pileHuman, pileCpu: labels.pileCpu };
  }

  /** Where the label of the player's pile belongs: in its middle, but out of the way of a scopa. */
  private labelAim(): number {
    const { layout, snapshot } = this;
    const { label, scale } = layout.pile.human;
    if (!snapshot?.piles.human.scopaCards.length) return label?.z ?? 0;
    return labelByScopa(layout, this.slots.grid, topOf(snapshot.piles.human.cards.length, scale), this.stage.size, this.pileLabel);
  }

  private countDeck(): number {
    return this.bodies.reduce((sum, { where }) => sum + (where.zone === 'deck' || where.zone === 'trump' ? 1 : 0), 0);
  }

  // -- places -----------------------------------------------------------------

  /** Computes where a lying card rests. */
  private settle(body: Body): void {
    const { where, rest } = body;
    const { layout, snapshot } = this;
    const dealer = snapshot?.dealer ?? 'cpu';
    switch (where.zone) {
      case 'deck':
        lying(deckPose(layout, dealer, where.index, !!snapshot?.trump), rest);
        break;
      case 'trump':
        lying(trumpPose(layout, dealer), rest);
        break;
      case 'pile':
        lying(pilePose(layout, where.seat, where.index, body.id!), rest);
        break;
      case 'scopa':
        lying(scopaPose(layout, where.seat, where.index, where.nth, body.id!, this.slots.atPile ? this.slots.grid : undefined), rest);
        break;
      case 'trick':
        lying(trickPose(layout, where.seat, where.follows, dealer, body.id!), rest);
        break;
      case 'table':
        lying(this.tablePose(body.id!), rest);
        break;
      case 'play':
        lying(this.landingPose(body.id!), rest);
        break;
      case 'hand':
      case 'away':
        break;
    }
  }

  private tablePose(id: string): LyingPose {
    const slot = this.slots.slotOf(id);
    if (slot) return tablePose(this.slots.grid, slot, id);
    // More cards than places: on top of the last row
    const pose = tablePose(this.slots.grid, { row: this.slots.grid.rows - 1, col: 0 }, id);
    return { ...pose, y: stackY(3, pose.scale), z: pose.z + 0.3 };
  }

  /** Where the card being played will lie. */
  private landingPose(id: string): LyingPose {
    const { snapshot, layout } = this;
    const play = snapshot?.play;
    if (!snapshot || !play) return this.tablePose(id);
    if (snapshot.trick) return trickPose(layout, play.seat, snapshot.trick.lead !== null, snapshot.dealer, id);
    if (play.captured.length > 0) {
      const places = play.captured.map((card) => this.tablePose(card.id));
      return this.takingPose(places[firstToTake(places, layout.pile[play.seat])], play.seat, id);
    }
    return this.tablePose(id);
  }

  /** Partly on the first card it takes, on a side where there is no stack of cards and no scopa sticking out of one. */
  private takingPose(target: LyingPose, seat: Seat, id: string): LyingPose {
    const stacks = this.getStacks().filter(({ top, scale, across }) => across || top.y > topOf(0, scale));
    const ways = ([[1, 1], [-1, 1], [1, -1]] as const).map(([side, end]) => takingPose(target, seat, id, side, end));
    return ways.find((pose) => !stacks.some((stack) => touches(stack, pose))) ?? ways[0];
  }

  /** Writes where a card belongs right now, moving hands and highlights included. */
  private place(body: Body, out: Pose): void {
    const { where } = body;
    if (where.zone === 'hand') {
      if (where.seat === 'human') this.placeInHand(body, where.slot, where.count, out);
      else this.placeInFan(where.slot, where.count, out);
      return;
    }
    if (where.zone === 'play' && !where.moving) {
      this.placeShown(body, where.seat, out);
      return;
    }
    out.copy(body.rest);
    if (where.zone === 'deck') out.position.y += this.deckHop;
    if (body.raise > 0.001) {
      // Leans towards the player; the larger it is, the higher, or its lower edge and the glow around it sink into the cloth
      out.position.y += body.raise * 0.5 * out.scale;
      out.quaternion.premultiply(turn.setFromEuler(euler.set(body.raise * 0.3, 0, 0)));
    }
  }

  private placeInHand(body: Body, slot: number, count: number, out: Pose): void {
    const { camera } = this.stage;
    const held = handPose(this.layout, slot, count, heldPose);
    const height = CARD_H * held.scale;
    let { x } = held;
    for (const other of this.bodies) {
      // Neighbours make a little room for a raised card
      if (other !== body && other.where.zone === 'hand' && other.where.seat === 'human') {
        x += Math.sign(slot - other.where.slot) * other.raise * 0.05 * held.scale * CARD_W;
      }
    }
    const idle = Math.sin(this.time * 0.9 + slot * 1.7);
    const y = held.y + body.raise * this.lift * height - (1 - this.attention) * 0.12 * height + idle * 0.006;
    out.position.set(x, y, held.z + body.raise * 0.12).applyMatrix4(camera.matrixWorld);
    euler.set(-0.1 + body.tilt.y, body.tilt.x, held.roll * (1 - 0.55 * body.raise) + idle * 0.004);
    out.quaternion.copy(camera.quaternion).multiply(turn.setFromEuler(euler));
    if (!this.faceUp('human')) out.quaternion.multiply(TURNED);
    out.scale = held.scale * (1 + 0.05 * body.raise);
    out.bend = 0.035;
    out.held = 1;
  }

  private placeInFan(slot: number, count: number, out: Pose): void {
    const { drawn } = this;
    const held = drawn && drawn.count === count + 1
      ? openedFanPose(slot, drawn.slot, drawn.count, drawn.closed, drawn.parted, heldPose) : fanPose(slot, count, heldPose);
    this.readFanAnchor();
    out.position.set(held.x, held.y, held.z).applyQuaternion(anchorTurn).add(anchorAt);
    out.quaternion.copy(anchorTurn).multiply(turn.setFromEuler(euler.set(0, 0, held.roll)));
    if (!this.faceUp('cpu')) out.quaternion.multiply(TURNED);
    out.scale = held.scale;
    out.bend = this.faceUp('cpu') ? 0.05 : -0.05;
    out.held = 0.25;
  }

  private readFanAnchor(): void {
    if (this.opponent) {
      const anchor = this.opponent.fanAnchor;
      anchor.updateWorldMatrix(true, false);
      anchor.matrixWorld.decompose(anchorAt, anchorTurn, anchorScale);
    } else {
      anchorAt.set(LONELY_FAN.x, LONELY_FAN.y + 0.03 * Math.sin(this.time * 1.1), LONELY_FAN.z);
      anchorTurn.setFromEuler(euler.set(-0.22, 0, 0));
    }
  }

  /** A card shown before it is played: above the player's hand, or above the empty chair's fan. */
  private placeShown(body: Body, seat: Seat, out: Pose): void {
    if (seat === 'human') {
      this.placeInHand(body, 0, 1, out);
      out.position.addScaledVector(local.set(0, 1, 0).applyQuaternion(this.stage.camera.quaternion), 0.42 * CARD_H * out.scale);
      if (!this.faceUp('human')) out.quaternion.multiply(TURNED);
      return;
    }
    this.readFanAnchor();
    out.position.set(-0.5, 1.7, 0.7).applyQuaternion(anchorTurn).add(anchorAt);
    out.quaternion.copy(anchorTurn);
    out.scale = 1;
    out.bend = 0.04;
    out.held = 0.5;
  }

  private faceUp(seat: Seat): boolean {
    return this.snapshot?.handFaceUp[seat] ?? seat === 'human';
  }

  private inHand(seat: Seat): Body[] {
    return this.bodies.filter(({ where }) => where.zone === 'hand' && where.seat === seat);
  }

  /** The window changed: everything moves to its new place, calmly. */
  private relayout(): void {
    const layout = layoutFor(this.stage.size.aspect, this.snapshot?.game ?? 'scopa');
    if (layout === this.layout) return;
    this.layout = layout;
    this.slots.setGrids(layout.grids, !!this.snapshot?.piles.cpu.scopaCards.length);
    for (const body of this.bodies) {
      this.settle(body);
      body.motion.detach();
    }
  }

  // -- snapshots --------------------------------------------------------------

  /** `unseen`: nobody watches (a hidden tab), and time stands still. */
  update(snapshot: TableSnapshot, unseen = false): void {
    const before = this.snapshot;
    if (before?.game !== snapshot.game) {
      this.layout = layoutFor(this.stage.size.aspect, snapshot.game);
      this.slots.setGrids(this.layout.grids);
    }
    const fresh = !before || before.roundKey !== snapshot.roundKey;
    // In the middle of a round (a reload, a return from the 2D view) there is
    // nothing to tell about how it came to this
    this.still = unseen || this.speed <= INSTANT || (fresh && snapshot.dealStage === null);
    this.snapshot = snapshot;

    const start = fresh ? this.gather(before !== null) : 0;
    const placement = placementOf(snapshot, {
      human: this.handCount('human', before),
      cpu: this.handCount('cpu', before),
    });
    const { play } = snapshot;
    const lands = play && play.phase !== 'capturing' && !snapshot.trick && play.captured.length === 0 ? [play.card.id] : [];
    // On a deep table the opponent would hardly reach the row in front of the player
    this.slots.assign([...placement.table, ...lands], this.layout.wide ? 'human' : play?.seat, snapshot.piles.cpu.scopaCards.length > 0);
    // Whatever was announced, it is over, or has been called off
    if (!play) this.unclaim();
    // Not while cards are being played or taken
    const relaxed = !play && this.slots.relax();

    const first = otherSeat(snapshot.dealer);
    const taken = matchCards(this.bodies.filter((b) => b.where.zone !== 'away').map(describe), placement, first);
    const moves: Move[] = [];
    const used = new Set<Body>();
    for (const [id, { card, place }] of placement.cards) {
      const body = this.bodies[taken.get(id) ?? -1] ?? this.spare(used);
      if (!body) continue;
      used.add(body);
      body.look.visible = true;
      const known = body.id === id && !body.card?.hidden === !card.hidden;
      body.id = id;
      body.card = card;
      if (known && samePlace(body.where, place)) continue;
      moves.push({ body, from: body.where, place });
      body.where = place;
    }
    this.stackDeck(this.bodies.filter((body) => !used.has(body)), placement.deckCount, snapshot.dealStage !== null);
    if (relaxed) {
      // Each hops a little higher than the last: they slide over each other, not through
      this.bodies.filter(({ where }) => where.zone === 'table').forEach(({ motion }, i) => motion.push(spot.set(0, 0.8 * (i + 1), 0)));
    }
    for (const body of this.bodies) this.settleAfter(body, moves);
    // Watch mode: a hand that is opened shows its faces, though no card moves
    for (const seat of SEATS) {
      if (before && !before.handFaceUp[seat] && snapshot.handFaceUp[seat]) this.inHand(seat).forEach((body) => this.showFace(body));
    }
    this.direct(moves, start);
    const { trick } = snapshot;
    if (trick?.winner !== 'cpu' || this.still) this.untilReach = Infinity;
    else if (before?.trick?.winner !== 'cpu') this.untilReach = seconds(TURN_MS_3D.trickVisible) - REACHES_BEFORE;
    this.opponent?.setHandCount(this.inHand('cpu').length);

    if (this.dropped) {
      const { body } = this.dropped;
      if (body.where.zone !== 'hand') this.dropped = null;
    }
    if (this.dragged && this.dragged.where.zone !== 'hand') this.endDrag();
    if (this.still) {
      this.snap();
      if (before && !unseen && !(fresh && snapshot.dealStage === null)) this.jump(moves);
    }
  }

  /** Cards a seat had before the card that is being played left it. */
  private handCount(seat: Seat, before: TableSnapshot | null): number | undefined {
    if (!before) return undefined;
    return this.bodies.filter(({ where }) => (where.zone === 'hand' || where.zone === 'play') && where.seat === seat).length;
  }

  private spare(used: ReadonlySet<Body>): Body | undefined {
    return this.bodies.find((body) => body.where.zone === 'away' && !used.has(body));
  }

  /** The cards nobody has: they form the deck, the rest is put away. */
  private stackDeck(rest: Body[], count: number, dealing: boolean): void {
    const order = (body: Body) => (body.where.zone === 'deck' ? body.where.index : body.where.zone === 'away' ? 1000 + body.index : -1);
    rest.sort((a, b) => order(a) - order(b));
    rest.forEach((body, index) => {
      body.id = null;
      body.card = null;
      const inDeck = index < count || (dealing && body.where.zone !== 'away');
      const where: Where = inDeck ? { zone: 'deck', index } : { zone: 'away' };
      if (samePlace(body.where, where)) return;
      const wasDeck = body.where.zone === 'deck' || body.where.zone === 'away';
      body.where = where;
      this.settle(body);
      body.look.visible = inDeck;
      if (wasDeck) body.motion.detach();
      else this.toDeck(body, 0);
    });
  }

  /** Refreshes resting places; cards that merely shifted slide over by themselves. */
  private settleAfter(body: Body, moves: readonly Move[]): void {
    if (body.where.zone === 'deck' || body.where.zone === 'away') return;
    const moved = moves.some((move) => move.body === body);
    if (moved) return;
    this.settle(body);
    if (!body.motion.busy) body.motion.detach();
  }

  /** Animations off: every card where it belongs. */
  private snap(): void {
    this.rub(null);
    for (const body of this.bodies) {
      this.settle(body);
      body.motion.snap();
      body.wantedShine = 0;
      body.shine = 0;
      this.showFace(body);
    }
    this.wantedDeckHop = 0;
    this.deckHop = 0;
    this.unclaim();
    for (const { look } of this.bodies) look.mark = 0;
  }

  /** The face the player may see, as long as nothing hides it. */
  private showFace(body: Body): void {
    const { card, where } = body;
    const secret = !card || card.hidden || (where.zone === 'hand' && !this.faceUp(where.seat));
    body.look.face = secret ? -1 : faceIndex(card);
  }

  // -- choreography -------------------------------------------------------------

  private fly(body: Body, flight: Omit<Flight, 'kind'>): void {
    const { speed } = this;
    body.motion.steps.push({ ...flight, kind: 'fly', sec: flight.sec * speed, wait: (flight.wait ?? 0) * speed });
  }

  // -- sounds -------------------------------------------------------------------
  // Each belongs to something one sees, and is asked for where that happens.

  /** The sound with which a flight sets off, from where the card is then. */
  private departure(body: Body, name: SoundName, loud: number): Pick<Flight, 'departs'> {
    const { sounds } = this;
    return sounds ? { departs: (left) => void sounds.play(name, body.motion.pose.position, { loud, in: left }) } : {};
  }

  /** The sound with which it touches down `at` its goal. Called off with the flight, should that end before. */
  private touchdown(name: SoundName, at: Spot, touch: Touch): Pick<Flight, 'touches' | 'sooner' | 'abort'> {
    const { sounds } = this;
    if (!sounds) return {};
    let silence: (() => void) | null = null;
    return {
      sooner: sounds.before(name),
      touches: (left) => {
        silence = sounds.play(name, at, { ...touch, in: left });
      },
      abort: () => silence?.(),
    };
  }

  /** From now on this card is drawn over the cloth; null: it lies still, or is taken up. */
  private rub(body: Body | null): void {
    if (body === this.rubbing) return;
    if (this.rubbing) this.sounds?.rub(this.rubbedAt, 0);
    this.rubbing = body;
    if (body) this.rubbedAt.copy(body.motion.pose.position);
  }

  /** The deck makes room for the trump card, and comes down on it again. */
  private updateDeckHop(rate: number, dt: number): void {
    const { deckHop, sounds } = this;
    this.deckHop = approach(deckHop, this.wantedDeckHop, rate, dt);
    if (this.wantedDeckHop > 0 || !sounds) return;
    // It eases down: where nothing is seen of the rest any more, it lies
    const lies = CARD_T * Math.exp(rate * sounds.ahead);
    if (deckHop > lies && this.deckHop <= lies) sounds.play('packet', this.layout.deck[this.snapshot!.dealer], { loud: 0.4, in: sounds.ahead });
  }

  /** The friction follows what the card really does from one frame to the next. */
  private updateRub(dt: number): void {
    const { rubbing, rubbedAt, sounds } = this;
    if (!rubbing || !sounds || dt <= 0) return;
    const { position } = rubbing.motion.pose;
    const speed = Math.hypot(position.x - rubbedAt.x, position.z - rubbedAt.z) / dt;
    rubbedAt.copy(position);
    sounds.rub(position, speed);
  }

  /** Animations off: what has jumped to its place gets one sound, however much it was. */
  private jump(moves: readonly Move[]): void {
    const { sounds } = this;
    const own = moves.find(({ from }) => from.zone === 'hand' && from.seat === 'human');
    if (own && own.place.zone !== 'hand') this.felt?.();
    const heard = (zones: readonly Where['zone'][]) => moves.find(({ from, place }) => zones.includes(place.zone) && from.zone !== place.zone);
    const won = heard(['pile', 'scopa']);
    const move = won ?? heard(['table', 'trick', 'play']) ?? heard(['hand']);
    if (!sounds || !move || Math.abs(this.time - this.jumpedAt) < JUMPS_APART) return;
    // A card that is only shown makes no sound, and must not take that of the move itself
    if (move.place.zone === 'play' && !move.place.moving) return;
    this.jumpedAt = this.time;
    const { zone } = move.place;
    sounds.play(won ? 'packet' : zone === 'hand' ? 'flick' : 'land', move.body.motion.pose.position, { loud: 0.7 });
  }

  /** All cards back to the deck. Returns the seconds until dealing can start. */
  private gather(animate: boolean): number {
    // The lowest cards first, so that nothing passes through anything
    const order = [...this.bodies].filter((body) => body.where.zone !== 'away')
      .sort((a, b) => Number(b.where.zone === 'deck') - Number(a.where.zone === 'deck') || a.motion.pose.position.y - b.motion.pose.position.y);
    const scattered = order.filter(({ where }) => where.zone !== 'deck');
    this.stoops = 0;
    this.coming = null;
    order.forEach((body, i) => {
      const loose = body.where.zone !== 'deck';
      body.id = null;
      body.card = null;
      body.where = { zone: 'deck', index: Math.min(i, DECK_SIZE - 1) };
      body.wantedShine = 0;
      this.settle(body);
      if (!animate) body.motion.snap();
      else if (loose) this.toDeck(body, (i / DECK_SIZE) * 0.14, (at) => this.gathering(body, scattered, at));
      else body.motion.detach();
    });
    return animate && scattered.length > 0 ? 0.52 : 0.1;
  }

  /** Forty cards come together: a few of them stand for all, and with the last one the pack is squared. */
  private gathering(body: Body, scattered: readonly Body[], at: Spot): Partial<Flight> {
    const { length } = scattered;
    const nth = scattered.indexOf(body);
    if (nth === length - 1) return this.touchdown('square', at, {});
    if (nth === 0) return this.departure(body, 'flick', 0.8);
    return length > 8 && nth === Math.floor(length / 3) ? this.touchdown('packet', at, { loud: 0.45 }) : {};
  }

  private toDeck(body: Body, wait: number, sounds = (at: Spot): Partial<Flight> => this.touchdown('join', at, {})): void {
    body.motion.interrupt();
    // The card may be dealt again before it gets there: then it belongs somewhere else already
    const via = new Pose().copy(body.rest);
    this.fly(body, {
      ...sounds(via.position),
      wait, sec: 0.36, via, lift: 0.5, ease: carry, flip: [0, 0.7],
      land: () => {
        if (body.where.zone === 'deck') body.look.face = -1;
      },
    });
  }

  /** Turns the differences between two snapshots into performances. */
  private direct(moves: Move[], start: number): void {
    const { snapshot } = this;
    if (!snapshot) return;
    const dealt = moves.filter(({ from, place }) => from.zone === 'deck' || from.zone === 'away' || (from.zone === 'trump' && place.zone === 'hand'));
    const others = moves.filter((move) => !dealt.includes(move));
    let wait = start;

    for (const seat of SEATS) {
      const won = others.filter(({ place }) => (place.zone === 'pile' || place.zone === 'scopa') && place.seat === seat);
      const arriving = won.filter(({ from }) => from.zone !== 'pile' && from.zone !== 'scopa');
      if (arriving.length > 0) wait = Math.max(wait, this.takeCards(seat, arriving));
      // Shifted within the pile
      for (const move of won) if (!arriving.includes(move)) this.shift(move.body);
    }

    for (const { body, from, place } of others) {
      switch (place.zone) {
        case 'pile':
        case 'scopa':
          break;
        case 'play':
          this.playCard(body, from, place);
          break;
        case 'table':
        case 'trick':
          this.layDown(body, from);
          break;
        case 'hand':
          this.settle(body);
          this.showFace(body);
          if (from.zone === 'hand') {
            // Another card was played: one that is still arriving goes on to its new place from where it is
            if (body.motion.arrived > 0) body.motion.interrupt();
          } else {
            body.motion.interrupt();
            this.fly(body, { sec: 0.4, lift: 0.4, ...this.touchdown('join', body.motion.pose.position, {}) });
          }
          break;
        case 'trump':
          this.shift(body);
          break;
      }
    }

    if (dealt.length > 0) this.deal(dealt, Math.max(wait, (this.stoops - this.time) / this.speed));
  }

  private shift(body: Body): void {
    this.settle(body);
    if (!body.motion.busy) body.motion.detach();
  }

  private deal(moves: Move[], start: number): void {
    const { snapshot } = this;
    const first = snapshot!.phase === 'dealing' ? otherSeat(snapshot!.dealer) : this.lastTaker ?? 'human';
    const order = dealOrder(moves, first);
    const count = order.length;
    const stagger = count <= 2 ? 0.24 : 0.15;
    let at = start;
    for (const { body, from, place } of order) {
      this.settle(body);
      // The clock of a card starts when it has nothing else to do
      const wait = Math.max(0, at - this.backlog(body));
      const begin = () => {
        // The trump card everybody has seen stays visible until it is turned away
        if (from.zone !== 'trump') this.showFace(body);
      };
      const wobble = body.index % 2 ? 1 : -1;
      if (place.zone === 'trump') {
        this.turnUpTrump(body, wait);
      } else if (place.zone === 'hand') {
        const own = place.seat === 'human';
        this.fly(body, {
          ...this.departure(body, 'flick', 0.85), ...this.touchdown('join', body.motion.pose.position, {}),
          wait, begin, sec: own ? 0.5 : 0.46, lift: own ? 0.35 : 0.7, sway: wobble * 0.35, tilt: 0.2, bend: 0.09, flip: own ? [0.3, 0.92] : [0.1, 0.8],
          slip: own || !this.opponent?.holdsFan ? undefined : { up: 0.9, out: this.faceUp('cpu') ? 0.12 : -0.12 },
        });
      } else {
        this.fly(body, {
          ...this.departure(body, 'flick', 0.85), ...this.touchdown('land', body.rest.position, { loud: 0.8 }),
          wait, begin, sec: 0.5, lift: 0.95, sway: wobble * 0.3, tilt: 0.22, bend: 0.09, flip: [0.12, 0.74],
        });
      }
      // Nobody deals like a clock
      at += (place.zone === 'hand' && count > 2 ? 0.145 : stagger) * (1 + 0.07 * vary());
    }
  }

  /** Seconds (at normal speed) a card is still busy for. */
  private backlog(body: Body): number {
    return body.motion.steps.reduce((sum, step) => sum + (step.kind === 'fly' ? (step.wait ?? 0) + step.sec : 0), 0) / this.speed;
  }

  /** Briscola: the card is turned up beside the deck, then pushed under it. */
  private turnUpTrump(body: Body, wait: number): void {
    const beside = new Pose().copy(body.rest);
    const { x, scale } = this.layout.deck[this.snapshot!.dealer];
    beside.position.x -= Math.sign(x) * 1.15 * scale;
    this.fly(body, {
      ...this.departure(body, 'flick', 0.9), ...this.touchdown('land', beside.position, { loud: 0.85 }),
      wait, sec: 0.5, via: beside, lift: 0.9, flip: [0.1, 0.8], bend: 0.08,
      begin: () => this.showFace(body),
    });
    const done = () => {
      this.wantedDeckHop = 0;
      if (this.rubbing === body) this.rub(null);
    };
    this.fly(body, {
      wait: 0.14, sec: 0.34, ease: carry,
      begin: () => {
        this.wantedDeckHop = 0.34;
        this.rub(body);
      },
      land: done,
      abort: done,
    });
  }

  private playCard(body: Body, from: Where, place: Extract<Place, { zone: 'play' }>): void {
    const { opponent } = this;
    this.settle(body);
    this.showFace(body);
    if (place.seat === 'cpu' && opponent && !this.still) {
      // Carried all the way; what the game calls "moving" is part of the same gesture
      if (place.moving && body.motion.busy) return;
      if (!place.moving && from.zone === 'hand') {
        this.handOver(body, from.slot, from.count, opponent);
        return;
      }
    }
    const taking = this.claim?.by === body || (!place.moving && this.snapshot!.play!.captured.length > 0);
    playsIn('lay', taking);
    const waits = moveMs() - TURN_MS_3D.move;
    if (!place.moving) {
      // Nobody's hand: the card is shown first, and then goes by itself
      this.claims(body, 0.12 * this.speed, seconds(TURN_MS_3D.reveal + waits + TURN_MS_3D.move) * this.speed);
      body.motion.interrupt();
      this.fly(body, { ...this.departure(body, 'join', 1), sec: 0.42, lift: 0.15, ease: carry, flip: [0, 0.7] });
      return;
    }
    const sec = place.seat === 'human' && from.zone === 'hand' ? TURN_MS_3D.playerMove : TURN_MS_3D.move;
    this.sendToTable(body, seconds(sec) * 0.94, place.seat === 'human', seconds(waits));
    this.comesDown(this.backlog(body) * this.speed);
  }

  /** The opponent's fingers take the card out of the fan and bring it down, each time in another way. */
  private handOver(body: Body, slot: number, count: number, opponent: OpponentHands): void {
    const { speed } = this;
    const snapshot = this.snapshot!;
    const target = this.landingPose(body.id!);
    const lying = this.bodies.filter(({ where }) => where.zone === 'table' || where.zone === 'trick').map(({ rest }) => rest.position);
    const taking = snapshot.play!.captured.length > 0;
    const scopas = this.bodies.filter(({ where }) => where.zone === 'scopa').map(({ rest }) => rest.position);
    const start = slideFrom(target, lying, target.scale, vary(), opponent.holdsFan, taking, scopas);
    let manner = this.manner?.(snapshot) ?? 'lay';
    // Not over the cards that lie there
    if (manner === 'slide' && !start) manner = 'lay';
    // Where no arm gets to it is thrown
    if (beyondReach(target)) manner = 'toss';
    // The game asks for the length of the move when it begins
    playsIn(manner, taking);
    const sec = seconds(TURN_MS_3D.reveal + moveMs()) * speed;
    const seed = this.seed();
    opponent.playCard({
      target: new Vector3(target.x, target.y, target.z), yaw: target.yaw, scale: target.scale, slot, manner, seed, sec, taking,
      from: start ? new Vector3(start.x, target.y, start.z) : undefined,
    });
    const times = playTimes(manner, sec, taking, seed);
    const pulled = 0.7 * times.grip + 0.3 * times.out;
    this.claims(body, times.out, times.laid);
    const open = this.faceUp('cpu');
    let clock = 0;
    let down = false;
    let turnedBy: number | null = null;
    const touchDown = () => {
      down = true;
      if (manner === 'snap') this.jolt(body);
      // Pushed into its place, or sliding on a little: as fast as it goes
      this.rub(body);
    };
    const { sounds } = this;
    const heard: Cue[] = !sounds ? [] : [
      { at: pulled, run: (left) => void sounds.play('join', body.motion.pose.position, { in: left }) },
      ...(manner === 'toss' ? [{ at: times.release, run: (left: number) => void sounds.play('flick', body.motion.pose.position, { in: left }) }] : []),
      { at: times.laid - (manner === 'toss' || manner === 'snap' ? 0 : SEEN_DOWN), run: (left) => void sounds.play(manner === 'snap' ? 'smack' : 'land', target, { loud: COMES_DOWN[manner], in: left }) },
    ];
    body.motion.interrupt();
    const drawn = opponent.holdsFan && count > 1 ? { slot, count, closed: 0, parted: 0 } : null;
    this.partFan(drawn);
    body.motion.steps.push({
      kind: 'carried',
      rate: 26 / Math.max(0.4, speed),
      follow: (dt, out) => {
        clock += dt;
        runDue(heard, clock, body.motion.ahead);
        if (!down && clock >= times.laid) touchDown();
        // A little longer than it moves, so that it is let go exactly where it lies
        if (clock >= times.rest + 0.04 * speed) return false;
        if (drawn) {
          drawn.parted = smooth(clock / (0.5 * times.grip)) * (1 - smooth((clock - times.out) / (0.25 * speed)));
          drawn.closed = smooth((clock - times.out) / (0.3 * speed));
        }
        this.placeInFan(slot, count, out);
        const anchor = opponent.pinchAnchor;
        anchor.updateWorldMatrix(true, false);
        anchor.matrixWorld.decompose(anchorAt, anchorTurn, anchorScale);
        out.position.copy(anchorAt);
        // It stands in the fan until the fingers have closed on it
        if (clock >= times.grip) {
          out.quaternion.copy(anchorTurn);
          out.scale = anchorScale.x;
          if (open) {
            turnedBy ??= turnOf(anchorTurn);
            const share = smooth((clock - times.grip) / (times.laid - times.grip));
            out.quaternion.multiply(turn.setFromAxisAngle(UP, openTurn(anchorTurn, turnedBy, target.yaw, share)));
          }
          out.bend = down ? 0 : 0.04;
          out.held = 0.45;
        }
        return true;
      },
      land: () => {
        if (!down) touchDown();
        this.rub(null);
        if (this.drawn === drawn) this.partFan(null);
      },
      abort: () => {
        if (this.rubbing === body) this.rub(null);
        if (this.drawn === drawn) this.partFan(null);
      },
    });
  }

  /** The cards that stay in the opponent's hand keep their places until the one that is played is out from between them. */
  private partFan(drawn: CardTable['drawn']): void {
    this.drawn = drawn;
    for (const { motion } of this.inHand('cpu')) if (!motion.busy) motion.detach();
  }

  /** A card smacked down makes those around it hop by a hair. */
  private jolt(by: Body): void {
    const { position: { x, z }, scale } = by.rest;
    for (const { where, motion, rest } of this.bodies) {
      if (motion === by.motion || motion.busy || (where.zone !== 'table' && where.zone !== 'trick')) continue;
      const across = Math.abs(rest.position.x - x), along = Math.abs(rest.position.z - z);
      const near = 1 - Math.hypot(across, along) / 4.5;
      // What it has landed on is pinned down
      if (near <= 0 || (across < CARD_W * scale && along < CARD_H * scale)) continue;
      motion.push(spot.set(0, 2.6 * near, 0));
      motion.detach();
      motion.nudge(0.5 * near, 0);
    }
  }

  private layDown(body: Body, from: Where): void {
    // Already on its way, and this is where it was going
    if (from.zone === 'play' && body.motion.busy) {
      this.settle(body);
      return;
    }
    this.settle(body);
    this.showFace(body);
    if (from.zone === 'play' && from.moving) body.motion.detach();
    else this.sendToTable(body, seconds(TURN_MS_3D.playerMove), from.zone === 'hand' && from.seat === 'human');
  }

  /** From the hand to the table, with some weight, after so many seconds. `own`: the player's. */
  private sendToTable(body: Body, sec: number, own: boolean, wait = 0): void {
    const released = this.dropped?.body === body || this.dragged === body;
    // A little higher or flatter each time, a little to one side
    const [height, side, pace] = [vary(), vary(), vary()];
    body.motion.interrupt();
    this.fly(body, {
      ...(released ? {} : this.departure(body, 'join', 1)),
      ...this.touchdown('land', body.rest.position, { loud: released ? 0.8 : 0.9 + 0.1 * height }),
      wait,
      sec: released ? 0.26 : sec * (0.95 + 0.05 * pace),
      lift: released ? 0.12 : 0.5 + 0.22 * height,
      windup: released ? 0 : 0.45 + 0.2 * pace,
      sway: released ? 0 : 0.24 * side,
      tilt: released ? 0 : 0.3 + 0.12 * height,
      bend: 0.07 + 0.02 * side,
      ease: released ? carry : toss,
      land: () => {
        body.motion.nudge(0.6 + 0.3 * height, -0.4 * side);
        if (own) this.touchedBy(body);
      },
    });
    if (own) this.coming = body;
  }

  /** The player's own card is down; felt once, however it got there. */
  private touchedBy(body: Body): void {
    if (this.coming !== body) return;
    this.coming = null;
    this.felt?.();
  }

  /** Seconds until nothing on the table may be raised any more. */
  private untilFlat = Infinity;

  /** After so many seconds a card will lie on the table, perhaps on others. */
  private comesDown(sec: number): void {
    this.untilFlat = sec - LIE_FLAT * this.speed;
  }

  /**
   * What the opponent is about to take, and with which card: the seconds until that one is out of the hand, and for which
   * the player has yet to see its face.
   */
  private claim: { by: Body; taken: readonly Body[]; out: number; unseen: number } | null = null;

  /**
   * The player sees which card is played, then which ones it takes, and only
   * then it comes down on them: it lights up as soon as its face can be seen,
   * the others when that has been for long enough to know it. `out`: when it
   * has left the hand, in which its face may be open; `lands`: when it lies on
   * the first of them.
   */
  private claims(by: Body, out: number, lands: number): void {
    this.unclaim();
    const ids = this.snapshot!.play!.captured.map(({ id }) => id);
    if (ids.length === 0 || this.still) return;
    this.claim = {
      by, taken: this.bodies.filter(({ id, where }) => where.zone === 'table' && ids.includes(id!)),
      out, unseen: CLAIMED.known * this.speed,
    };
    this.comesDown(lands);
  }

  private updateClaim(dt: number): void {
    const { claim } = this;
    this.untilFlat -= dt;
    if (!claim) return;
    claim.out -= dt;
    if (claim.unseen <= 0 || claim.out > 0 || this.facing(claim.by) < CLAIMED.facing) return;
    claim.by.claimed = true;
    claim.unseen -= dt;
    if (claim.unseen <= 0) for (const body of claim.taken) body.claimed = true;
  }

  /** How far a card is turned to the player's eyes: 1 = straight at them, 0 = only its edge is seen, less = its back. */
  private facing({ motion: { pose: { position, quaternion } } }: Body): number {
    spot.copy(this.stage.camera.position).sub(position).normalize();
    return local.set(0, 0, 1).applyQuaternion(quaternion).dot(spot);
  }

  /** Nothing is being taken any more, or it is under the hand by now. */
  private unclaim(): void {
    this.claim = null;
    this.untilFlat = Infinity;
    for (const body of this.bodies) body.claimed = false;
  }

  private lastTaker: Seat | null = null;
  /** Until then the opponent is bent over its pile with the card of a scopa, longer than the game waits: no card is dealt through its head. */
  private stoops = 0;
  /** The card on top of those that are being gathered. */
  private leading: Body | null = null;
  /** Seconds until the opponent reaches for the trick it has won; below 0 its hand is there. */
  private untilReach = Infinity;
  /** A card is being drawn from the opponent's fan: from which place of how many, and what the others do meanwhile (openedFanPose). */
  private drawn: { slot: number; count: number; closed: number; parted: number } | null = null;

  /**
   * Cards won: they are gathered under a hand, turned over and dropped on
   * the pile (gather.ts); the card of a scopa is held up, and then pushed in
   * under the others, across the pile.
   * Returns how long that keeps the table busy.
   */
  private takeCards(seat: Seat, moves: Move[]): number {
    this.lastTaker = seat;
    const { layout, speed } = this;
    const { play, trick, dealer } = this.snapshot!;
    const pile = layout.pile[seat];
    const first = moves.findIndex(({ body }) => body.id === play?.card.id);
    const caught = moves.filter((_, i) => i !== first).map(({ body }) => new Pose().copy(body.rest));
    const lay = moves.map(({ body, from }) => {
      if (from.zone !== 'hand') return new Pose().copy(body.rest);
      // The game skipped the way to the table
      if (body.id !== play?.card.id || caught.length === 0) return lying(trickPose(layout, from.seat, false, dealer, body.id!), new Pose());
      const { position: { x, y, z }, scale } = caught[firstToTake(caught.map((pose) => ({ x: pose.position.x, z: pose.position.z, scale: pose.scale })), pile)];
      return lying(this.takingPose({ x, y, z, yaw: 0, scale, faceUp: true }, seat, body.id!), new Pose());
    });
    const skipped = moves.some(({ from }) => from.zone === 'hand');
    for (const { body } of moves) {
      this.settle(body);
      body.wantedShine = 0;
      body.motion.interrupt();
      // On a slow phone the game takes the card before it is down
      this.touchedBy(body);
    }

    // A card that was thrown lies away from the hand
    const thrown = seat === 'cpu' && first >= 0 && beyondReach({ z: lay[first].position.z, scale: lay[first].scale });
    let reach = 0.05;
    if (skipped) reach = 0.4;
    else if (seat === 'cpu' && play) reach = thrown ? 0.3 : 0.13;
    else if (seat === 'cpu' && this.untilReach > 0) reach = 0.34;
    const isTrick = trick !== null;
    const marked = first >= 0 && moves[first].place.zone === 'scopa' && moves.length > 1;
    const settebello = moves.some(({ body: { card } }) => card?.id === 'coins-7' && !card.hidden);
    const gather = new Gather({
      seat, reach, cards: lay, rest: moves.map(({ body }) => body.rest),
      first: first < 0 ? undefined : first,
      held: first >= 0 && !thrown,
      others: this.bodies.filter(({ where }) => where.zone === 'table').map(({ rest }) => rest.position),
      across: this.bodies.filter((body) => body.where.zone === 'scopa' && body.where.seat === seat && !moves.some((move) => move.body === body)).map(({ rest }) => rest),
      sec: (isTrick ? 0.72 : seconds(TURN_MS_3D.capture) * 0.96) - reach,
      relish: isTrick ? 0 : clamp01(0.28 * (moves.length - 2) + (settebello ? 0.45 : 0) + 0.2 * Math.random()),
      seed: Math.random(),
      show: marked ? this.highPose(seat, lay[first]) : null,
    });
    if (seat === 'cpu' && !this.still) {
      this.opponent?.collect({ gather, pace: speed, stacks: this.getStacks() });
      if (marked) this.stoops = this.time + (gather.lets + SITS_UP) * speed;
    }
    this.untilReach = Infinity;

    const { order } = gather;
    this.leading = moves[order[0]].body;
    moves.forEach(({ body, from, place }, i) => {
      const held = marked && i === first;
      const cues: Cue[] = [];
      const heard = this.takingSounds(gather, i, body, held);
      // One after the other, as the packet takes them along
      cues.push({
        at: gather.caughtAt(i),
        run: () => {
          body.claimed = false;
        },
      });
      if (held) {
        cues.push({
          at: gather.shows,
          run: () => {
            body.wantedShine = 1;
          },
        }, {
          at: gather.down,
          run: () => {
            body.wantedShine = 0;
          },
        });
      }
      cues.push({
        at: gather.endOf(i),
        run: () => {
          if (i === order[order.length - 1]) this.jostle(seat, place);
        },
      });
      let time = 0;
      if (from.zone === 'hand') {
        this.showFace(body);
        if (from.seat === 'human') this.coming = body;
        this.fly(body, { ...this.touchdown('land', lay[i].position, { loud: 0.9 }), sec: reach, via: lay[i], lift: 0.5, tilt: 0.3, land: () => this.touchedBy(body) });
        time = reach;
      }
      body.motion.steps.push({
        kind: 'carried',
        rate: 24 / Math.max(0.35, speed),
        // The game may be ahead of the card, which is still coming down
        onto: i === first,
        follow: (dt, out) => {
          time += dt / speed;
          runDue(cues, time);
          runDue(heard, time, body.motion.ahead / speed);
          if (i === order[0]) this.rub(gather.rubs(time) ? body : null);
          // A little longer than it moves, so that it is let go exactly where it lies
          if (time >= gather.endOf(i) + 0.03) return false;
          gather.card(i, time, out);
          return true;
        },
        land: () => {
          for (const { run } of cues.splice(0)) run(0);
          if (this.rubbing === body) this.rub(null);
        },
        abort: () => {
          body.wantedShine = 0;
          body.claimed = false;
          if (this.rubbing === body) this.rub(null);
        },
      });
    });
    return isTrick ? 0.5 : gather.lands * 0.85;
  }

  /** What is heard of one of the cards that are being taken, beside the cloth under them. */
  private takingSounds(gather: Gather, card: number, body: Body, held: boolean): Cue[] {
    const { sounds, speed } = this;
    const { order } = gather;
    const heard: Cue[] = [];
    if (!sounds) return heard;
    const { position } = body.motion.pose;
    const sound = (at: number, name: SoundName, touch: Touch) => {
      heard.push({ at, run: (left) => void sounds.play(name, position, { ...touch, in: left * speed }) });
    };
    if (card !== order[0]) sound(gather.caughtAt(card), 'join', {});
    if (held) {
      sound(gather.shows, 'join', {});
      // Laid down beside the pile with a slap; then one hears it rub (Gather.rubs)
      sound(gather.down, 'smack', { loud: 0.7 });
    } else if (card === order[order.length - 1]) {
      // One card more or less is heard: louder, and deeper
      const cards = order.length - (gather.laid > gather.lands ? 1 : 0);
      sound(gather.lands - SEEN_DOWN, 'packet', { loud: clamp01(0.5 + 0.09 * cards), rate: Math.max(0.8, 1.1 - 0.035 * cards) });
    }
    return heard;
  }

  /** Where the card that made a scopa is held up: into the light, and into view. */
  private highPose(seat: Seat, from: Pose): Pose {
    const { camera } = this.stage;
    const high = new Pose();
    if (seat === 'cpu') high.position.set(HELD_UP.x, HELD_UP.y, HELD_UP.z);
    else {
      high.position.copy(from.position).lerp(camera.position, 0.3);
      high.position.x *= 0.5;
      high.position.y += 0.35;
    }
    high.quaternion.copy(camera.quaternion).multiply(turn.setFromEuler(euler.set(-0.25, 0, 0.06)));
    high.scale = Math.min(from.scale, SHOWN);
    high.held = 0.8;
    high.bend = 0.05;
    return high;
  }

  /** What lies on top of a pile gives a little under the cards dropped on it. */
  private jostle(seat: Seat, landing: Place): void {
    if (landing.zone !== 'pile') return;
    for (const { where, motion } of this.bodies) {
      if (where.zone !== 'pile' || where.seat !== seat || motion.busy || where.index < landing.index - 5) continue;
      motion.nudge(0, 0, 1.6 * vary());
    }
  }

  /** The opponent's hand goes to the trick it has won, and rests there until the game takes it away. */
  private reachForTrick(): void {
    const { snapshot, layout } = this;
    const won = this.bodies.filter(({ where }) => where.zone === 'trick');
    if (won.length === 0) return;
    const below = snapshot!.piles.cpu.cards.length;
    this.opponent?.collect({
      gather: new Gather({
        seat: 'cpu', reach: 0.42, sec: 0.7, relish: 0, seed: 0, others: [],
        cards: won.map(({ rest }) => new Pose().copy(rest)),
        rest: won.map(({ id }, i) => lying(pilePose(layout, 'cpu', below + i, id!), new Pose())),
      }),
      pace: this.speed,
      waits: true,
      stacks: this.getStacks(),
    });
  }

  // -- frames -----------------------------------------------------------------

  tick(dt: number, time: number): void {
    this.time = time;
    const { snapshot } = this;
    const quick = 1 / Math.max(0.35, this.speed);
    this.attention = approach(this.attention, snapshot?.canAct ? 1 : 0, 5 * quick, dt);
    this.lift = approach(this.lift, !this.layout.wide || this.slots.grid.rows > 1 ? LIFT.low : LIFT.high, 8, dt);
    this.updateDeckHop(16 * quick, dt);
    this.labelZ = this.still ? this.labelAim() : approach(this.labelZ, this.labelAim(), 8 * quick, dt);
    this.dropGlow = approach(this.dropGlow, this.wouldPlay ? 1 : 0, 10, dt);
    this.updateDrop(dt);
    this.updateClaim(dt);
    if (this.untilReach > 0 && (this.untilReach -= dt / this.speed) <= 0) this.reachForTrick();
    for (const body of this.bodies) {
      this.updateTilt(body, dt);
      this.updateLook(body, dt, quick);
    }
    for (const body of this.bodies) this.move(body, dt);
    this.updateRub(dt);
    this.updateHoming();
    this.draw();
  }

  private move(body: Body, dt: number): void {
    const { motion } = body;
    if (body === this.dragged || body === this.dropped?.body) return;
    motion.ahead = this.sounds?.ahead ?? 0;
    motion.rate = (body.where.zone === 'hand' && body.where.seat === 'cpu' ? 9 : 16) / Math.max(0.35, this.speed);
    motion.onto = body.where.zone === 'play' && body.where.moving;
    motion.advance(dt);
  }

  private draw(): void {
    for (const body of this.bodies) this.meshes.write(body.index, body.motion.pose, body.look);
    this.meshes.flush();
  }

  private isHovered(body: Body): boolean {
    return body.id !== null && (body.id === this.hovered || body.id === this.focused);
  }

  private updateLook(body: Body, dt: number, quick: number): void {
    const { look, where } = body;
    const { snapshot } = this;
    let raise = 0;
    let glow = 0;
    let dim = 1;
    const breath = 0.5 + 0.5 * Math.sin(this.time * 3.4);
    if (snapshot && where.zone === 'hand' && where.seat === 'human') {
      const selected = snapshot.selection.handCardId === body.id;
      const hovered = this.isHovered(body);
      raise = selected ? 1 : hovered ? (snapshot.canAct ? 0.6 : 0.35) : 0;
      glow = selected ? 0.85 + 0.1 * breath : hovered && snapshot.canAct ? 0.3 : 0;
      // In the player's fingers the glow says only one thing: let go now, and it is played
      if (body === this.dragged) glow = this.wouldPlay ? 1 : 0;
      dim = 0.84 + 0.16 * this.attention;
    } else if (snapshot && where.zone === 'table') {
      if (snapshot.selection.chosenIds.includes(body.id!)) {
        raise = 0.6;
        glow = 1;
      } else if (snapshot.selection.targetIds.includes(body.id!)) {
        raise = 0.1 + 0.05 * breath;
        glow = 0.42 + 0.4 * breath;
      }
      // Not `hovered`: that may still be the card the player has just laid down
      if (body.id === this.focused) {
        raise = Math.max(raise, 0.35);
        glow = Math.max(glow, 0.8);
      }
      if (body.claimed) raise = Math.max(raise, CLAIMED.raise);
      if (this.untilFlat <= 0) raise = 0;
    } else if (snapshot?.trick?.winner && where.zone === 'trick') {
      const wins = where.seat === snapshot.trick.winner;
      glow = wins && !body.motion.busy ? 0.75 : 0;
      raise = wins && !body.motion.busy && this.untilReach > 0 ? 0.08 : 0;
      dim = wins ? 1 : 0.86;
    }
    if (where.zone === 'hand' && !this.faceUp(where.seat) && look.face >= 0) {
      // Turned away from the player again: nothing to see any more
      if (this.facing(body) < 0) look.face = -1;
    }
    body.shine = approach(body.shine, body.wantedShine, 9 * quick, dt);
    body.raise = approach(body.raise, raise, 13 * quick, dt);
    look.glow = approach(look.glow, Math.max(glow, body.shine), 11 * quick, dt);
    look.mark = approach(look.mark, body.claimed ? 1 : 0, (body.claimed ? 11 : 7) * quick, dt);
    look.dim = approach(look.dim, dim, 6 * quick, dt);
    const stacked = (where.zone === 'deck' || where.zone === 'pile' || where.zone === 'scopa') && !body.motion.busy;
    look.shade = approach(look.shade, stacked && body.motion.pose.position.y > CARD_T * 1.5 ? 0 : 1, 10 * quick, dt);
  }

  private updateTilt(body: Body, dt: number): void {
    let x = 0;
    let y = 0;
    if (body.where.zone === 'hand' && body.id !== null && body.id === this.hovered) {
      const at = this.stage.toScreen(body.motion.pose.position);
      if (at) {
        const { width, height } = this.stage.size;
        const tall = (CARD_H * this.layout.hand.scale * height) / (2 * this.layout.view.tan * this.layout.hand.depth);
        x = Math.max(-1, Math.min(1, (this.pointer.x * width - at.x) / (tall * 0.3)));
        y = Math.max(-1, Math.min(1, (this.pointer.y * height - at.y) / (tall * 0.5)));
      }
    }
    body.tilt.x = approach(body.tilt.x, x * 0.2, 12, dt);
    body.tilt.y = approach(body.tilt.y, y * 0.14, 12, dt);
  }

  /** Let go, but not played: it goes back into the hand. */
  private sendHome(body: Body): void {
    body.motion.detach();
    this.homing = { body, far: 0, since: this.time };
  }

  private updateHoming(): void {
    const { homing, sounds } = this;
    if (!homing || !sounds) return;
    const { body, far, since } = homing;
    const { where, motion } = body;
    // It is needed elsewhere after all
    if (where.zone !== 'hand' || motion.busy) {
      this.homing = null;
      return;
    }
    this.place(body, placed);
    homing.far = motion.pose.position.distanceTo(placed.position);
    // Thrown away from the hand it only turns back first
    const arrives = homing.far <= far && homing.far < HOME.near * Math.exp(motion.rate * sounds.ahead);
    if (!arrives && this.time - since < HOME.within * this.speed) return;
    this.homing = null;
    sounds.play('join', placed.position, { loud: 0.8, in: sounds.ahead });
  }

  private updateDrop(dt: number): void {
    if (this.drag.active && this.dragged) {
      const { hand, trick } = this.layout;
      const onTable = this.snapshot?.trick ? trick.scale : this.slots.grid.scale;
      this.drag.update(dt, hand.depth, hand.scale, this.dragged.motion.pose, onTable);
    }
    if (!this.dropped) return;
    this.dropped.patience -= dt;
    if (this.dropped.patience > 0) return;
    this.sendHome(this.dropped.body);
    this.dropped = null;
  }

  /** Whether the held card is played if let go now: online the opponent can force a move meanwhile. */
  private get wouldPlay(): boolean {
    return this.drag.overTable && !!this.snapshot?.canAct;
  }

  private endDrag(): void {
    this.drag.stop();
    this.dragged = null;
    this.input.release();
  }

  // -- InputTarget --------------------------------------------------------------

  pick(ray: PointerRay): Hit | null {
    return this.pickHand(ray) ?? this.pickFan(ray) ?? this.pickLying(ray);
  }

  /** Whether the player may take this hand card: not from the deck, nor before its face can be seen. */
  private inReach(body: Body): boolean {
    const { motion } = body;
    if (!motion.busy) return true;
    return motion.arrived >= IN_REACH.arrived && this.facing(body) > IN_REACH.facing;
  }

  /** The hand is picked where it rests, so a card does not flee from the pointer. */
  private pickHand(ray: PointerRay): Hit | null {
    const { layout } = this;
    const { hand } = layout;
    // Where the ray meets the plane of the hand, as the camera sees it
    local.copy(ray.direction).transformDirection(this.stage.camera.matrixWorldInverse);
    const x = (local.x / -local.z) * hand.depth;
    const y = (local.y / -local.z) * hand.depth;
    const slack = ray.touch ? 0.12 : 0.02;
    let best: Body | null = null;
    let bestSlot = -1;
    for (const body of this.bodies) {
      const { where } = body;
      if (where.zone !== 'hand' || where.seat !== 'human' || !this.inReach(body)) continue;
      const pose = handPose(layout, where.slot, where.count, heldPose);
      const dx = x - pose.x;
      const dy = y - pose.y;
      const cos = Math.cos(-pose.roll);
      const sin = Math.sin(-pose.roll);
      const u = dx * cos - dy * sin;
      const v = dx * sin + dy * cos;
      const up = CARD_H * pose.scale * (0.5 + (this.lift + 0.03) * body.raise) + slack;
      if (Math.abs(u) > (CARD_W * pose.scale) / 2 + slack || v > up) continue;
      // The raised card stays on top until the pointer leaves it
      const slot = this.isHovered(body) ? 100 : where.slot;
      if (slot > bestSlot) {
        best = body;
        bestSlot = slot;
      }
    }
    return best ? { kind: 'hand', id: best.id! } : null;
  }

  private pickFan(ray: PointerRay): Hit | null {
    if (!this.actions.onHandClick || this.inHand('cpu').length === 0) return null;
    this.readFanAnchor();
    local.set(0, 1.15, 0).applyQuaternion(anchorTurn).add(anchorAt).sub(ray.origin);
    const along = local.dot(ray.direction);
    return local.addScaledVector(ray.direction, -along).length() < 1.3 ? { kind: 'fan' } : null;
  }

  private pickLying(ray: PointerRay): Hit | null {
    if (ray.direction.y > -0.02) return null;
    const slack = ray.touch ? 0.16 : 0.03;
    let best: Hit | null = null;
    let nearest = Infinity;
    const test = (body: Body, hit: Hit) => {
      const { position, quaternion, scale } = body.motion.pose;
      const t = (position.y - ray.origin.y) / ray.direction.y;
      spot.copy(ray.direction).multiplyScalar(t).add(ray.origin).sub(position);
      const distance = spot.length() - position.y;
      spot.applyQuaternion(turn.copy(quaternion).invert());
      if (Math.abs(spot.x) > (CARD_W / 2) * scale + slack || Math.abs(spot.y) > (CARD_H / 2) * scale + slack || distance >= nearest) return;
      nearest = distance;
      best = hit;
    };
    for (const body of this.bodies) {
      const { where } = body;
      if (where.zone === 'table') test(body, { kind: 'table', id: body.id! });
      else if (where.zone === 'pile' || where.zone === 'scopa') test(body, { kind: 'pile', seat: where.seat });
    }
    return best;
  }

  canDrag(hit: Hit): boolean {
    return hit.kind === 'hand' && !!this.snapshot?.canAct && !!this.actions.onHandCardDrop;
  }

  canTap(hit: Hit): boolean {
    const { actions, snapshot } = this;
    switch (hit.kind) {
      case 'hand': return actions.onHandClick !== undefined || (!!snapshot?.canAct && !!(actions.onHandCardClick ?? actions.onHandCardDoubleClick));
      case 'table': return actions.onTableCardClick !== undefined && !!snapshot?.canAct;
      case 'pile': return actions.onPileClick !== undefined;
      case 'fan': return actions.onHandClick !== undefined;
    }
  }

  hover(hit: Hit | null, ray: PointerRay | null): void {
    this.hovered = hit?.kind === 'hand' ? hit.id : null;
    if (ray) {
      this.pointer.x = ray.x;
      this.pointer.y = ray.y;
    }
  }

  tap(hit: Hit, double: boolean): void {
    const { actions } = this;
    switch (hit.kind) {
      case 'hand':
        if (double) actions.onHandCardDoubleClick?.(hit.id);
        else if (actions.onHandClick) actions.onHandClick('human');
        else actions.onHandCardClick?.(hit.id);
        break;
      case 'table':
        if (!double) actions.onTableCardClick?.(hit.id);
        break;
      case 'pile':
        if (!double) actions.onPileClick?.(hit.seat);
        break;
      case 'fan':
        if (!double) actions.onHandClick?.('cpu');
        break;
    }
  }

  dragStart(hit: Hit, from: PointerRay): void {
    const body = hit.kind === 'hand' ? this.bodies.find(({ id }) => id === hit.id) : undefined;
    if (!body) return;
    body.motion.interrupt();
    this.dragged = body;
    this.dropped = this.homing = null;
    this.sounds?.play('join', body.motion.pose.position, {});
    // Held as if it lay in its place already: one that is still on its way comes to the pointer
    this.place(body, placed);
    const at = this.stage.toScreen(placed.position);
    const { size } = this.stage;
    this.drag.start(body.motion.pose, from, at ? at.x / size.width : from.x, at ? at.y / size.height : from.y, size);
    this.actions.onHandCardDragStart?.(body.id!);
  }

  dragMove(ray: PointerRay): void {
    this.drag.move(ray);
  }

  dragEnd(ray: PointerRay, cancelled: boolean): void {
    const body = this.dragged;
    if (!body) return;
    this.drag.move(ray);
    const over = this.wouldPlay && !cancelled;
    body.motion.push(this.drag.velocity);
    this.drag.stop();
    this.dragged = null;
    // Over the table it waits for the game's verdict, otherwise it returns at once
    if (over) this.dropped = { body, patience: DROP_PATIENCE };
    else this.sendHome(body);
    this.actions.onHandCardDrop?.(body.id!, over);
  }

  // -- end ----------------------------------------------------------------------

  dispose(): void {
    this.offResize();
    this.input.dispose();
    this.meshes.dispose();
  }
}

interface Move {
  body: Body;
  from: Where;
  place: Place;
}

const describe = ({ index, id, card, where }: Body): Held => ({
  key: index,
  id,
  zone: where.zone === 'away' ? 'deck' : where.zone,
  seat: 'seat' in where ? where.seat : null,
  hidden: card?.hidden ?? false,
  order: 'index' in where ? where.index : 'slot' in where ? where.slot : 0,
});
