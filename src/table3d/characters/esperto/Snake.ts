// Esperto's rig: a snake that has risen from its coil behind the table.
//
// No arms, so this is not a Humanoid, but it is played on in the same way:
// clips and moods write a Pose of numbered channels, springs smooth them,
// and one frame then works from the head down:
//   head (gaze, nods) -> neck and body, each part following the one above it
//   a little later -> face, hat, glasses, tongue -> the tail, which is the
//   hand (Tail.ts).
// The cards stand in a holder on the table; the tail's end picks them out
// along the path the shared CardPlay lays out (rig/CardPlay.ts).

import { Euler, Group, Matrix4, Object3D, Quaternion, Vector3, type BufferGeometry, type MeshPhysicalMaterial, type MeshStandardMaterial, type Mesh, type SkinnedMesh } from 'three';
import type { Act, Mood } from '../../contract';
import { CARD_H } from '../../space';
import { QUALITY } from '../../stage/quality';
import type { Character, CharacterOptions, CollectPlan, Lips, PlayCardPlan } from '../Character';
import { Eyes, type EyeLook } from '../face/Eyes';
import { Gaze, type Glance } from '../face/Gaze';
import { CardPlay } from '../rig/CardPlay';
import { ClipPlayer, Pose } from '../rig/ClipPlayer';
import { FigureMesh } from '../rig/FigureMesh';
import { CHANNEL_COUNT, channelIndex, CHANNELS, type Channel, type HandPose } from '../rig/pose';
import { Repertoire } from '../rig/Repertoire';
import { RigSkeleton, type RigBone } from '../rig/skeleton';
import { SpringBank, SpringVector } from '../rig/spring';
import { Talk } from '../rig/Talk';
import { surfaceMaterial } from '../sculpt/materials';
import { noise3 } from '../sculpt/noise';
import { sculpt } from '../sculpt/sculptor';
import { prepareSurfaceTextures } from '../sculpt/textures';
import type { Vec3 } from '../sculpt/sdf';
import { headParts, headScaleStrength } from './head';
import { ACTS } from './feelings';
import { MOODS, PONDER, RESTING, TAIL, TRICKS } from './moves';
import { BODY_AT, BONES, COIL_BONES, coilPoint, EYE, GLASSES, HAT, HEAD, HEAD_SIZE, JOINT, TIE_AT } from './plan';
import { skinMaterial } from './scales';
import { SnakeSpine } from './SnakeSpine';
import { ARC_POINTS, roomOf, Tail } from './Tail';
import { TailSweep } from './TailSweep';
import { ease, headScales, snakeTubes } from './tubes';
import { lenses, STAND, wearParts } from './wear';

const EYES: EyeLook = {
  radius: EYE.radius, iris: 0.74, pupil: 0.62, slit: 0.3, white: 0xf0e2b4, inner: 0xffcf45, outer: 0xd07c12, ring: 0x331a06,
};

const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
/** The tail comes from his right; its tip is all he has of a hand. */
const SHOULDER = -1.6;
const TIP = { pinch: new Vector3(), push: new Vector3() };
/** Height of the lid's edge on the eyeball: shut, and wide open (radians above the middle). */
const LID_SHUT = -0.42;
const LID_OPEN = 1.12;
const LOW_LID_DOWN = -1.05;

/** The body's curve at rest, from under the head down: hood, belly, and where it leaves the coil. */
const CURVE: readonly Vec3[] = [[0.26, 1.88, -0.42], [-0.42, 1.02, -0.5], [0.08, 0.05, -0.98]];
/** The rest hangs straight down, out of sight. */
const BELOW: Vec3 = [0.05, -1.4, -0.98];
const FAR_BELOW: Vec3 = [0, -7, -0.98];
/** Share of the head's movement (sideways, up, forward) that reaches each of these. */
const FOLLOW: readonly Vec3[] = [[0.75, 0.72, 0.62], [0.15, 0.42, 0.25], [0.1, 0.2, 0.05]];

const headTurn = new Quaternion();
const q1 = new Quaternion();
const q2 = new Quaternion();
const v1 = new Vector3();
const v2 = new Vector3();
const v3 = new Vector3();
const euler = new Euler(0, 0, 0, 'YXZ');

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The smaller one, without a corner where they meet (`k` wide). */
const softMin = (a: number, b: number, k: number) => Math.min(a, b) - Math.max(0, k - Math.abs(a - b)) ** 2 / (4 * k);

/** The glasses' lower edge stays so high above the table: anywhere, over the cards in the stand, while the tail plays or takes, and while it draws a card up before his face. */
const ABOVE = { table: 0.08, cards: 2.5, tail: 2.2, drawing: 3 } as const;
/** For a card that comes up he draws back his head by so much. */
const DRAWS_BACK = 0.55;
/** Degrees: no higher does he hold his chin only for the glasses' sake. */
const CHIN_UP = -4;
/** So quickly he makes room, and so slowly he comes back: his head never drops when what was in its way is gone at once. */
const MAKES_ROOM = 2.8, COMES_BACK = 1;
/** The rims are so thick, and a little more. */
const WIRE = 0.03;

/** Places of the tail's end, from the tip on, around the thing it holds. */
type Grip = readonly Vec3[];
/** Over the brim of the hat, in the head's frame. */
const ON_BRIM: Grip = [[0.17, 0.07, -0.05], [0, 0.12, 0], [-0.13, -0.02, 0], [-0.32, -0.22, 0.05], [-0.55, -0.5, 0.12]];
/** Against the bridge of the glasses. */
const ON_BRIDGE: Grip = [[0.0, 0.14, 0.13], [-0.12, 0.02, 0.25], [-0.31, -0.08, 0.31], [-0.55, -0.2, 0.32], [-0.88, -0.38, 0.25]];
/** In the card's frame: hooked over its upper edge from behind, and lying flat on its face. */
const ON_CARD: Grip = [[0, 0.8, 0.055], [0, 0.99, 0.09], [-0.03, 1.07, -0.1], [-0.16, 0.92, -0.25], [-0.44, 0.76, -0.36]];
const FLAT_ON_CARD: Grip = [[0, 0.55, 0.045], [0, 0.75, 0.075], [0, 0.97, 0.115], [0, 1.22, 0.2], [0, 1.55, 0.38]];
/** The upper edge of a larger card is so much further from its centre. */
const beyond = (scale: number) => (scale - 1) * (CARD_H / 2);

export class Snake implements Character {
  readonly id = 'esperto';
  readonly object = new Group();
  /** The holder stands still, so the fan does too. */
  readonly fanAnchor = new Object3D();
  readonly pinchAnchor = new Object3D();
  readonly headAnchor = new Object3D();

  private readonly springs = new SpringBank(CHANNEL_COUNT);
  private readonly pose = new Pose();
  private readonly base = new Float64Array(CHANNEL_COUNT);
  private readonly swung = new Float64Array(CHANNEL_COUNT);
  private readonly swingEase = new Float64Array(CHANNEL_COUNT);
  private readonly reaction = new ClipPlayer();
  private readonly repertoire = new Repertoire(ACTS);
  private readonly pondering = new ClipPlayer();
  private readonly gaze = new Gaze({ curiosity: 0.55, blinkEvery: 8, headShare: 0.7 }, 71, new Vector3(...EYE.at));
  private readonly eyes: Eyes;
  private readonly body: SnakeSpine;
  private readonly tail: Tail;
  private readonly play = new CardPlay();
  private readonly sweep = new TailSweep(this.object.position);
  private readonly glass: Mesh<BufferGeometry, MeshPhysicalMaterial>;
  private readonly head: RigBone;
  private readonly tie: RigBone;
  private readonly rings: RigBone[];
  private readonly sides: { m: 1 | -1; eye: 0 | 1; lid: Channel; brow: Channel; upper: RigBone; lower: RigBone; ridge: RigBone }[];
  private readonly coil: { bone: RigBone; rest: Vector3 }[];
  private readonly morphs: { mesh: SkinnedMesh; index: number; channel: number }[] = [];

  private clock = 0;
  private speed: number;
  private count = 0;
  /** Count before the last card left, for a play that is announced just after. */
  private countBefore = 0;
  private countChangedAt = -1;
  private readonly talk = new Talk();
  private haste = 1;
  private readonly headCentre = new Vector3(...HEAD);
  /** The head's shift from its place, and the parts of the body that come after it. */
  private readonly lead = new Vector3();
  private readonly trail = [new SpringVector(), new SpringVector(), new SpringVector()];
  private readonly tieLag = new SpringVector();
  /** How far he draws his head back (0..1), how much less he bends it (degrees), how much higher he sits. */
  private readonly room = new SpringBank(3);
  private readonly fan: { position: Vector3; rotation: Quaternion };
  private readonly shake = new Vector3();
  private wave = 0;
  private drum = 0;
  private tapPhase = 0;
  /** How firmly the tail holds the hat or the glasses, and which. */
  private grip = 0;
  private gripped: HandPose | null = null;
  /** Lids: his blinks are rare and slow. */
  private blinkAt = Infinity;
  private blink = 0;
  private nextTaste = 5;
  private tasting = 0;

  constructor(
    private readonly skeleton: RigSkeleton, private readonly meshes: SkinnedMesh[],
    private readonly materials: MeshStandardMaterial[], options: CharacterOptions,
  ) {
    this.speed = options.speed ?? 1;
    this.object.add(skeleton.root, ...meshes, this.fanAnchor, this.pinchAnchor);
    for (const mesh of meshes) {
      (mesh.geometry.morphAttributes.position ?? []).forEach((attribute, index) => {
        this.morphs.push({ mesh, index, channel: channelIndex[attribute.name as Channel] });
      });
    }
    this.head = skeleton.get('head');
    this.tie = skeleton.get('tie');
    this.head.bone.scale.setScalar(HEAD_SIZE);
    this.eyes = new Eyes(EYES, this.head.bone, v1.set(...EYE.at).sub(v2.set(...JOINT)));
    this.head.bone.add(this.headAnchor);
    this.headAnchor.position.set(0.2, 1.95 - JOINT[1], -JOINT[2]);
    this.glass = lenses();
    skeleton.get('glasses').bone.add(this.glass);
    this.body = new SnakeSpine(skeleton, 'body', BODY_AT, 7, new Vector3(0, 0, 1));
    this.tail = new Tail(skeleton);
    this.rings = BODY_AT.map((_, i) => skeleton.get(`body${i}`));
    this.sides = (['L', 'R'] as const).map((side, eye) => ({
      m: eye === 0 ? 1 : -1, eye: eye === 0 ? 0 : 1, lid: `lid${side}`, brow: `brow${side}`,
      upper: skeleton.get(`lidUp${side}`), lower: skeleton.get(`lidLow${side}`), ridge: skeleton.get(`brow${side}`),
    }));
    this.coil = Array.from({ length: COIL_BONES }, (_, i) => ({
      bone: skeleton.get(`coil${i}`), rest: new Vector3(...coilPoint(i / (COIL_BONES - 1))),
    }));
    this.trail.forEach((spring, i) => {
      spring.frequency = 1.5 - 0.2 * i;
      spring.damping = 0.72;
    });
    this.tieLag.frequency = 3;
    this.tieLag.damping = 0.3;
    this.room.damping.fill(1);

    this.fanAnchor.position.set(...STAND.at);
    this.fanAnchor.quaternion.setFromEuler(euler.set(STAND.lean, STAND.turn, 0));
    this.fan = { position: this.fanAnchor.position, rotation: this.fanAnchor.quaternion };

    this.tuneSprings();
    this.setMood('neutral');
    this.layPose(0);
    this.springs.settle();
    this.update(1 / 60);
  }

  // -- what the table asks for ------------------------------------------------

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  setHandCount(count: number): void {
    if (count === this.count) return;
    this.countBefore = this.count;
    this.countChangedAt = this.clock;
    this.count = count;
  }

  setMood(mood: Mood, strength = 1): void {
    const values = MOODS[mood], calm = MOODS.neutral;
    CHANNELS.forEach((c, i) => {
      const usual = calm[c] ?? (c === 'pupil' ? 1 : 0);
      const wanted = values[c] ?? (c === 'pupil' ? 1 : 0);
      this.base[i] = usual + (wanted - usual) * strength + (RESTING[c] ?? 0);
    });
  }

  setThinking(on: boolean): void {
    if (on && !this.pondering.active) this.pondering.play(PONDER, true);
    else if (!on) this.pondering.stop();
  }

  lookAt(target: Vector3 | null): void {
    this.gaze.lookAt(target && this.toSeat(target, v1));
  }

  react(act: Act, take?: number): void {
    const clip = this.repertoire.choose(act, take);
    if (clip) this.reaction.play(clip);
    this.blinkAt = Infinity;
  }

  playCard(plan: PlayCardPlan): void {
    const justLeft = this.clock - this.countChangedAt < 0.05 && this.countBefore > this.count;
    const count = Math.max(1, plan.slot + 1, justLeft ? this.countBefore : this.count);
    this.sweep.cancel();
    this.tail.changeHands();
    this.play.start(plan, this.toSeat(plan.target, v1), v2.set(-0.85, 1.95, 2.0), count, SHOULDER);
    // He tastes the moment, once the card is out and the tail no longer under his chin
    if (plan.manner === 'show') this.nextTaste = plan.sec * 0.33 * this.speed;
  }

  collect(plan: CollectPlan): void {
    if (this.play.active) this.play.cancel();
    this.sweep.begin(plan);
    this.tail.stacks = (plan.stacks ?? []).map((stack) => roomOf(stack, this.object.position));
  }

  speak(sec: number, lips?: Lips, laughing?: boolean): void {
    this.talk.begin(sec, lips, laughing);
  }

  private toSeat(world: Vector3, out: Vector3): Vector3 {
    this.object.updateWorldMatrix(true, false);
    return this.object.worldToLocal(out.copy(world));
  }

  // -- a frame ----------------------------------------------------------------

  private value(channel: Channel): number {
    return this.springs.value[channelIndex[channel]] + this.swung[channelIndex[channel]];
  }

  update(realDt: number): void {
    const dt = realDt * this.speed;
    this.clock += dt;
    this.talk.update(realDt);
    this.layPose(dt);
    this.springs.step(dt, this.haste);
    this.swing(dt);
    this.gaze.update(dt, this.haste, this.count > 0 ? v3.copy(this.fan.position).setY(1.3) : null, this.glance(), this.headCentre);
    this.moveHead(dt);
    this.moveBody(dt);
    this.gaze.aim(dt, this.haste, this.head.rotation, this.headCentre);
    this.moveFace(dt);
    // Playing runs on real seconds: the game's own timers wait for it
    this.play.update(realDt, this.fan, TIP);
    this.sweep.update(realDt);
    this.moveTail(dt);
    if (this.play.active) {
      this.pinchAnchor.position.copy(this.play.card);
      this.pinchAnchor.quaternion.copy(this.play.cardRotation);
      this.pinchAnchor.scale.setScalar(this.play.cardScale);
    }
    this.object.updateMatrixWorld(true);
  }

  /** Stacks the layers into one pose and hands it to the springs. */
  private layPose(dt: number): void {
    const { pose, play, sweep } = this;
    pose.reset(this.base);
    this.pondering.apply(dt, pose, 1);
    this.reaction.apply(dt, pose, 1);
    const c = pose.channels;
    const reaching = sweep.active ? 0.8 : play.active ? play.state.reaching : 0;
    if (reaching > 0) {
      const goal = sweep.active ? sweep.at : play.state.wrist;
      // Not yet while the card is held up: he would run his glasses into it
      const low = sweep.active ? 1 : 1 - ease(0.9, 2, goal.y);
      c[channelIndex.lean] = reaching * low * (4 + 1.6 * goal.z);
      c[channelIndex.sway] = reaching * clamp(goal.x * 3, -7, 7);
      c[channelIndex.nod] += reaching * 5;
    }
    this.taste(dt, c);
    const { fade } = this.talk;
    if (fade > 0) {
      const t = this.clock;
      // Hardly opens his mouth, and lets the head do the talking
      if (this.talk.voiced) this.talk.lead(pose, 0.27, 0);
      else {
        const syllable = Math.max(0, Math.sin(t * 15 + 2.2 * Math.sin(t * 3.7))) * (0.6 + 0.4 * noise3(t * 2.3, 4, 0, 3));
        c[channelIndex.jaw] = Math.max(c[channelIndex.jaw], syllable * 0.36 * fade);
      }
      c[channelIndex.nod] += noise3(t * 1.5, 1, 0, 3) * 7 * fade;
      c[channelIndex.tilt] += noise3(t * 0.8, 2, 0, 3) * 8 * fade;
      c[channelIndex.browL] += noise3(t * 1.3, 5, 0, 3) * 0.4 * fade;
      c[channelIndex.browR] += noise3(t * 1.3, 5.3, 0, 3) * 0.4 * fade;
    }
    this.springs.target.set(c);
    this.haste += (pose.haste - this.haste) * (dt > 0 ? 1 - Math.exp(-20 * dt) : 1);
  }

  /** Now and then the tongue comes out for a moment. */
  private taste(dt: number, c: Float64Array): void {
    this.nextTaste -= dt;
    if (this.nextTaste <= 0) {
      this.nextTaste = 6.5 + 5 * (0.5 + 0.5 * noise3(this.clock, 3, 0, 12));
      if (!this.talk.active) this.tasting = 0.6;
    }
    this.tasting -= dt;
    if (this.tasting > 0) c[channelIndex[TRICKS.tongue]] = 1;
  }

  /** Slow swaying rides on top of the springs, which would hold it back. */
  private swing(dt: number): void {
    const { pose, swingEase, swung } = this;
    const k = 1 - Math.exp(-6 * dt);
    for (let i = 0; i < CHANNEL_COUNT; i++) {
      swingEase[i] += (pose.swingAmount[i] - swingEase[i]) * k;
      swung[i] = Math.abs(swingEase[i]) > 1e-4 ? swingEase[i] * Math.sin(this.clock * pose.swingRate[i] * 2 * Math.PI) : 0;
    }
    this.talk.shake(swung);
  }

  private glance(): Glance | null {
    if (this.play.active && this.play.state.looking) return this.play.state.looking;
    if (this.sweep.active) return 'table';
    return this.pose.look;
  }

  private moveHead(dt: number): void {
    const { gaze, clock: t, lead } = this;
    const lean = this.value('lean'), sway = this.value('sway'), rise = this.value('rise');
    // He is never quite still: the head draws a slow, flat figure in the air
    lead.set(
      sway * 0.062 + 0.075 * Math.sin(t * 0.62) + 0.05 * noise3(t * 0.3, 1, 0, 2),
      rise - Math.abs(sway) * 0.008 - Math.max(0, lean) * 0.018 + 0.03 * Math.sin(t * 1.24 + 0.7),
      lean * 0.062 + this.value('headOut') + 0.05 * noise3(t * 0.24, 5, 0, 2),
    );
    const nod = gaze.headPitch / DEG + this.value('nod') + lean * 0.35 + noise3(t * 0.31, 11, 0, 2) * 1.4;
    const turn = gaze.headYaw / DEG + this.value('turn') + this.value('twist') + noise3(t * 0.27, 13, 0, 2) * 1.8;
    const tilt = this.value('tilt') + sway * 0.4 + noise3(t * 0.21, 17, 0, 2) * 2.4;
    const bent = this.overThings(nod, turn, tilt, dt);
    headTurn.setFromEuler(euler.set(bent * DEG, turn * DEG, -tilt * DEG));
    this.headCentre.set(...HEAD).add(lead);
    v1.set(...JOINT).multiplyScalar(HEAD_SIZE).applyQuaternion(headTurn).add(this.headCentre);
    this.head.aim(headTurn, v2.copy(v1).sub(this.head.restPosition));
  }

  /**
   * The glasses hang far out before his head: he bends it (degrees, as `nod`)
   * only until they are clear of what lies or moves below them, and looks down
   * on the rest with his eyes. If that is not enough, he sits up. What is in
   * the way comes and goes from one picture to the next (his last card, the
   * tail); his head goes there by a spring.
   */
  private overThings(nod: number, turn: number, tilt: number, dt: number): number {
    const { play, sweep, tail, lead, room } = this;
    // How far a card and the tail behind it are up before his face
    const card = !play.active || play.state.gone ? 0 : play.drawing ? 1 : ease(0.7, 1.3, play.card.y);
    // The tail is at work, or not yet home from it
    const works = play.active || sweep.active || tail.passes;
    const ahead = (GLASSES.at[2] + this.slip() * GLASSES.slip[2]) * HEAD_SIZE;
    const overCards = this.count > 0 ? ease(-0.2, 0.4, lead.x + ahead * Math.sin(turn * DEG)) : 0;
    const wants = this.above(Math.max(works ? ABOVE.tail : ABOVE.table, ABOVE.drawing * card, ABOVE.cards * overCards), nod, tilt);
    [card, nod - wants.bent, wants.up].forEach((goal, i) => {
      room.target[i] = goal;
      room.frequency[i] = goal > room.value[i] ? MAKES_ROOM : COMES_BACK;
    });
    if (dt === 0) room.settle();
    else room.step(dt);
    lead.z -= DRAWS_BACK * room.value[0];
    lead.y += room.value[2];
    // When he looks up, less is left to hold back than the spring still does: that must not throw his chin up
    const back = -softMin(-softMin(nod, CHIN_UP, 8), room.value[1] - nod, 4);
    // The table is always there: no spring is late for it
    const { bent, up } = this.above(ABOVE.table, back, tilt);
    lead.y += up;
    return bent;
  }

  /** How far he may bend his head, and how much higher he has to sit, for the glasses' lower edge to stay above `floor`. */
  private above(floor: number, nod: number, tilt: number): { bent: number; up: number } {
    const { at, slip: down, ring, apart } = GLASSES;
    const slip = this.slip();
    const ahead = (at[2] + slip * down[2]) * HEAD_SIZE, below = (ring + WIRE - at[1] - slip * down[1]) * HEAD_SIZE;
    const far = Math.hypot(ahead, below), angle = Math.atan2(below, ahead) / DEG;
    const height = HEAD[1] + this.lead.y - (apart + ring) * HEAD_SIZE * Math.abs(Math.sin(tilt * DEG)) - floor;
    const most = Math.asin(clamp(height / far, -1, 1)) / DEG - angle;
    const bent = softMin(nod, Math.max(CHIN_UP, most), 8);
    return { bent, up: Math.max(0, far * Math.sin((bent + angle) * DEG) - height) };
  }

  private slip(): number {
    return clamp(this.value(TRICKS.slip), -0.05, 1.25);
  }

  private moveBody(dt: number): void {
    const { lead, trail, body: { nodes }, clock: t } = this;
    const joint = this.head.position;
    // The neck leaves the head downwards, and a little with its tilt
    v1.set(0, -1, -0.12).applyQuaternion(headTurn).add(v2.set(0, -1.1, 0)).normalize();
    nodes[0].copy(joint);
    nodes[1].copy(joint).addScaledVector(v1, 0.62);

    let ahead = lead;
    for (const spring of trail) {
      if (dt === 0) spring.settle(ahead);
      else spring.step(ahead, dt, Math.max(1, this.haste * 0.85));
      ahead = spring.value;
    }
    // Low down the curves crowd together, stretched tall they straighten
    const hood = clamp(this.value(TRICKS.hood), -0.1, 1.4);
    const bow = clamp(1 - 0.5 * lead.y - 0.4 * hood, 0.3, 1.7);
    for (let i = 0; i < CURVE.length; i++) {
      const rest = CURVE[i], by = trail[i].value, share = FOLLOW[i];
      nodes[i + 2].set(
        rest[0] * (i < 2 ? bow : 1) + by.x * share[0] + 0.03 * Math.sin(t * 0.62 - 0.9 * (i + 1)),
        rest[1] + by.y * share[1],
        rest[2] + by.z * share[2],
      );
    }
    nodes[5].set(...BELOW).y += trail[2].value.y * 0.3;
    nodes[6].set(...FAR_BELOW);
    v1.set(0, 0, 1).applyQuaternion(headTurn);
    v1.y = 0;
    this.body.lay(v1.normalize(), 3);

    // The neck spreads like a hood; a breath runs down the body
    for (let i = 0; i < BODY_AT.length; i++) {
      const d = BODY_AT[i];
      const wide = ease(0.45, 1.15, d) * (1 - ease(1.45, 2.6, d));
      const breath = 0.014 * Math.sin(t * 1.35 - d * 0.8);
      this.rings[i].bone.scale.set(1 + 0.85 * hood * wide + breath, 1, 1 - 0.2 * hood * wide + breath);
    }

    this.body.frameAt(TIE_AT, v1, q1);
    this.tieLag.step(v1, dt, 1);
    // Its loops nod a little when the neck moves quickly
    v2.subVectors(this.tieLag.value, v1).clampLength(0, 0.2);
    q1.multiply(q2.setFromAxisAngle(X, v2.y * 1.6)).multiply(q2.setFromAxisAngle(Z, v2.x * 1.4));
    this.tie.aim(q1, v1.sub(this.tie.restPosition));

    // The coil feeds the body: it turns as he rises, and sinks out of the way when he hides
    const slide = trail[2].value.y * 0.34 + trail[1].value.x * 0.12;
    const drop = 1.35 * ease(0.5, 2.2, -trail[1].value.y);
    q1.setFromAxisAngle(Y, slide);
    for (let i = 0; i < COIL_BONES; i++) {
      const { bone, rest } = this.coil[i];
      v1.copy(rest);
      v1.z += 0.98;
      v1.applyQuaternion(q1);
      v1.z -= 0.98;
      v1.y += 0.014 * Math.sin(t * 1.35 - 2.4 - i * 0.5) - drop;
      bone.aim(q1, v1.sub(rest));
    }
  }

  private moveFace(dt: number): void {
    const { gaze, eyes, skeleton } = this;
    for (const { mesh, index, channel } of this.morphs) {
      mesh.morphTargetInfluences![index] = clamp(this.springs.value[channel] + this.swung[channel], -0.3, 1.35);
    }
    skeleton.get('jaw').bend(q1.setFromAxisAngle(X, (clamp(this.value('jaw'), -0.02, 1.2) * 27 - 3.5) * DEG));

    // The shared blink is a mammal's: stretch it,
    // and leave it out while his eyes are wide or he is busy with a card
    if (this.value('lidL') > 0.85 || this.play.active || this.sweep.active) this.blinkAt = Infinity;
    else if (gaze.blink > 0 && this.blinkAt > 0.9) this.blinkAt = 0;
    this.blinkAt += dt;
    this.blink = ease(0, 0.2, this.blinkAt) * (1 - ease(0.3, 0.75, this.blinkAt));

    const lidTilt = this.value('lidTilt') * 15 * DEG;
    const low = clamp(this.value('lidLow') + this.blink * 0.4, 0, 1);
    for (const { m, eye, lid, brow, upper, lower, ridge } of this.sides) {
      const open = clamp(this.value(lid), 0, 1.15) * (1 - this.blink);
      // Looking down lowers the lid with the eye
      const edge = LID_SHUT + (LID_OPEN - LID_SHUT) * open + gaze.pitch * 0.32 * Math.min(1, open * 2);
      q2.setFromAxisAngle(Z, m * lidTilt);
      upper.bend(q1.setFromAxisAngle(X, -edge).premultiply(q2));
      const lowEdge = LOW_LID_DOWN + (LID_SHUT - LOW_LID_DOWN) * low + Math.min(0, gaze.pitch) * 0.3;
      lower.bend(q1.setFromAxisAngle(X, -Math.min(lowEdge, edge)).premultiply(q2));
      eyes.setLid(eye, Math.sin(clamp(edge, -1.4, 1.4)));
      const raise = this.value(brow);
      ridge.bend(
        q1.setFromAxisAngle(Z, m * this.value('browTilt') * 25 * DEG), v1.set(0, raise * (raise < 0 ? 0.09 : 0.13), -0.05 * Math.max(0, raise)),
      );
    }
    eyes.turn(gaze.left, gaze.right);
    eyes.setPupil(clamp(this.value('pupil'), 0.4, 1.5));

    const slip = this.slip();
    skeleton.get('glasses').bend(q1.setFromAxisAngle(X, 7 * slip * DEG), v1.set(...GLASSES.slip).multiplyScalar(slip));
    // The hat goes up and back about its rear edge; raised brows push it up from below
    const hat = Math.max(-0.02, this.value(TRICKS.hat));
    const left = Math.max(0, this.value('browL')), right = Math.max(0, this.value('browR'));
    skeleton.get('hat').bend(
      q1.setFromAxisAngle(X, (-16 * hat - 3.5 * (left + right)) * DEG).premultiply(q2.setFromAxisAngle(Z, (9 * hat + 3 * (left - right)) * DEG)),
      v1.set(-0.22 * hat, 0.62 * hat + 0.02 * (left + right), 0.1 * hat),
    );

    const out = clamp(this.value(TRICKS.tongue), 0, 1.1);
    const flicker = out * Math.sin(this.clock * 31);
    // It lies halfway between palate and jaw
    skeleton.get('tongue0').bend(q1.setFromAxisAngle(X, clamp(this.value('jaw'), 0, 1.2) * 13 * DEG), v1.set(0, 0, mix(-0.75, 0.6, out)));
    skeleton.get('tongue1').bend(q1.setFromAxisAngle(X, (12 + 14 * flicker) * out * DEG));
    skeleton.get('tongue2').bend(q1.setFromAxisAngle(X, (6 - 34 * flicker) * out * DEG));
  }

  private moveTail(dt: number): void {
    const { pose, play, sweep, tail, clock: t } = this;
    const quick = 1 - Math.exp(-9 * dt);
    const beat = pose.shake ? Math.sin(t * pose.shake.hz * 2 * Math.PI) : 0;
    v1.set(0, 0, 0);
    if (pose.shake) v1.set(-pose.shake.by[0], pose.shake.by[1], pose.shake.by[2]).multiplyScalar(beat);
    this.shake.lerp(v1, quick);
    const waving = pose.wave ? Math.sin(t * pose.wave.hz * 2 * Math.PI) * pose.wave.degrees * DEG : 0;
    this.wave += (waving - this.wave) * quick;

    let goal: HandPose = pose.free ?? TAIL.rest;
    if (play.active || sweep.active) goal = TAIL.rest;
    tail.chase(goal, headTurn, this.headCentre, dt, this.haste);

    // The hat and the glasses are taken hold of where they are at that moment
    const wants = goal === TAIL.hat || goal === TAIL.glasses ? goal : null;
    if (wants && wants !== this.gripped) {
      this.gripped = wants;
      this.grip = 0;
    }
    this.grip = wants ? Math.min(1, this.grip + dt * 3.2 * this.haste) : 0;
    const { weight } = play.state;
    // With a card by itself it goes where the card goes
    tail.mind(sweep.active ? 1 - sweep.single : 0, dt);
    tail.passFan(sweep.active, play.active, dt);
    if (sweep.active) {
      sweep.loop(tail.pinned);
      if (sweep.single > 0) this.holdUp(sweep);
      tail.pin(sweep.weight, dt, sweep);
    } else if (play.active && play.state.gone) {
      // Off the card, or carried on by the throw: the tip farther than what is behind it
      for (let i = 0; i < ARC_POINTS; i++) tail.pinned[i].addScaledVector(play.state.drift, dt * (1 - 0.15 * i));
      tail.pin(weight, dt, play);
    } else if (play.active && weight > 0) {
      this.holdCard();
      tail.pin(weight, dt, play);
    } else if (wants) {
      if (wants === TAIL.hat) this.hold(this.skeleton.get('hat'), HAT.brim, ON_BRIM);
      else this.hold(this.skeleton.get('glasses'), GLASSES.at, ON_BRIDGE);
      tail.pin(ease(0.1, 1, this.grip), dt, wants);
    } else {
      tail.pin(0, dt);
    }

    // Slow, separate taps
    this.drum += ((play.active || sweep.active ? 0 : pose.drum) - this.drum) * quick;
    this.tapPhase += dt * 1.15;
    const beatNow = this.tapPhase % 1;
    const tap = this.drum * ease(0, 0.38, beatNow) * (1 - ease(0.42, 0.56, beatNow));
    tail.solve(dt, this.haste, this.shake, tap + 0.02 * Math.sin(t * 1.1), this.wave + 0.05 * Math.sin(t * 0.7));
  }

  /** Puts the tail's end around a spot on something that hangs on the head. */
  private hold(bone: RigBone, spot: Vec3, around: Grip): void {
    const { pinned } = this.tail;
    for (let i = 0; i < ARC_POINTS; i++) {
      const g = around[i];
      v1.set(HEAD[0] + spot[0] + g[0], HEAD[1] + spot[1] + g[1], HEAD[2] + spot[2] + g[2]);
      // The head is drawn larger than its bones know
      bone.carry(v1, pinned[i]).sub(this.head.position).multiplyScalar(HEAD_SIZE).add(this.head.position);
    }
  }

  /** The end hooks over the card's upper edge, and opens as the card is laid down. */
  private holdCard(): void {
    const { play, tail: { pinned } } = this;
    // There is no room for it under a card that lies: then the tip rests on the face
    const lies = ease(0.55, 0.95, v2.set(0, 0, 1).applyQuaternion(play.cardRotation).y) * (1 - ease(0.1, 0.75, play.card.y));
    const hooked = play.state.weight * (1 - Math.max(play.state.press, lies));
    // It comes from his right, whichever way the card is turned
    const way = v2.set(1, 0, 0).applyQuaternion(play.cardRotation).x;
    const further = beyond(play.cardScale);
    for (let i = 0; i < ARC_POINTS; i++) {
      const a = FLAT_ON_CARD[i], b = ON_CARD[i];
      pinned[i].set(mix(a[0], b[0] * way, hooked), mix(a[1], b[1], hooked) + further, mix(a[2], b[2], hooked))
        .applyQuaternion(play.cardRotation).add(play.card);
    }
  }

  /** From around the packet to the upper end of the card on it: over the edge, or flat on its face. */
  private holdUp({ card: { position, quaternion, scale }, touch, single, hooked }: TailSweep): void {
    const { pinned } = this.tail;
    const way = v2.set(1, 0, 0).applyQuaternion(quaternion).x;
    for (let i = 0; i < ARC_POINTS; i++) {
      const a = FLAT_ON_CARD[i], b = ON_CARD[i];
      v1.set(b[0] * way * hooked, mix(touch + a[1] - FLAT_ON_CARD[0][1], b[1] + beyond(scale), hooked), mix(a[2], b[2], hooked));
      pinned[i].lerp(v1.applyQuaternion(quaternion).add(position).sub(this.object.position), single);
    }
  }

  dispose(): void {
    this.eyes.dispose();
    this.glass.geometry.dispose();
    this.glass.material.dispose();
    this.meshes.forEach((mesh) => mesh.dispose());
    this.materials.forEach((material) => material.dispose());
    this.skeleton.dispose();
    this.object.removeFromParent();
  }

  private tuneSprings(): void {
    const set = (names: Channel[], frequency: number, damping: number) => names.forEach((c) => {
      this.springs.frequency[channelIndex[c]] = frequency;
      this.springs.damping[channelIndex[c]] = damping;
    });
    set([...CHANNELS], 2.6, 0.9);
    set(['lean', 'sway', 'twist', 'rise'], 1.15, 0.78);
    set(['nod', 'turn', 'tilt', 'headOut'], 1.45, 0.75);
    set(['jaw'], 5, 0.85);
    set(['lidL', 'lidR', 'lidLow', 'lidTilt'], 3.4, 0.95);
    set(['browL', 'browR', 'browTilt'], 3, 0.75);
    set([TRICKS.hood], 1.7, 0.6);
    set([TRICKS.slip], 2.4, 0.6);
    set([TRICKS.hat], 1.9, 0.7);
    set([TRICKS.tongue], 4.5, 0.8);
  }
}

/** With fewer triangles (`trim` in stage/quality.ts) his body is as round as its pixels show. */
const COARSE_TUBES = 0.62;

/** Sculpts the parts (off the main thread) and puts the snake together. */
export async function createSnake(options: CharacterOptions): Promise<Snake> {
  const skeleton = new RigSkeleton(BONES);
  const [sculpture] = await Promise.all([
    sculpt([...headParts(), ...wearParts()], { skeleton, detail: QUALITY[options.quality].detail, trim: QUALITY[options.quality].trim }),
    options.quality === 'low' ? null : prepareSurfaceTextures(),
  ]);
  const scaly = skinMaterial(options.quality), plain = surfaceMaterial(options.quality);
  headScales(sculpture.face, HEAD, headScaleStrength);
  const meshes = [
    { name: 'body', geometry: snakeTubes(skeleton, QUALITY[options.quality].trim ? COARSE_TUBES : 1), material: scaly },
    { name: 'face', geometry: sculpture.face, material: scaly },
    { name: 'wear', geometry: sculpture.wear, material: plain },
  ].map(({ name, geometry, material }) => {
    const mesh = new FigureMesh(geometry, material);
    mesh.name = `esperto-${name}`;
    // With a matrix given, three.js keeps the skeleton's own rest pose
    mesh.bind(skeleton.skeleton, new Matrix4());
    mesh.frustumCulled = false;
    mesh.shade();
    return mesh;
  });
  return new Snake(skeleton, meshes, [scaly, plain], options);
}
