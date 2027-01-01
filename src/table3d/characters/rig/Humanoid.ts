// A seated figure with a head, two arms and (usually) a face: everything
// between a sculpture and the Character interface.
//
// Adding an opponent
//   1. characters/<id>/<id>.ts exports `create: CharacterFactory`, normally
//      `(options) => createHumanoid(SPEC, options)`, and characters/index.ts
//      gets one line for it.
//   2. SPEC.plan: proportions (rig/body.ts, start from SEATED). SPEC.parts():
//      the sculpture (sculpt/sdf.ts, sculpt/sculptor.ts). Parts of the head
//      go into the mesh 'head' with `origin: plan.head`, the rest into
//      'body'; `bones` ties each part to the skeleton.
//   3. SPEC.temper: how it moves. SPEC.resting: its habitual face.
//   4. Optional: `clips` replace single performances (rig/clips.ts), `build`
//      adds anything that is not a sculpture (glass, whiskers, lights; see
//      addToHead), and `frame` animates it, or a bone of its own (Furbo's
//      cap follows the channel `prop`).
//
// One frame, in order: layers write a Pose (mood < thinking < reaction <
// playing cards < talking) -> springs -> spine and head -> eyes -> hands and
// arms -> things that trail. Everything is worked out in seat space.

import { Euler, Group, Matrix4, Object3D, Quaternion, Vector3, type BufferGeometry, type MeshStandardMaterial, type SkinnedMesh } from 'three';
import type { Act, Mood, PersonaId, QualityLevel } from '../../contract';
import { CHARACTER } from '../../space';
import { QUALITY, type HairLevel } from '../../stage/quality';
import type { Character, CharacterOptions, CollectPlan, Lips, PlayCardPlan } from '../Character';
import { Eyes, type EyeLook } from '../face/Eyes';
import { Gaze, type Glance } from '../face/Gaze';
import { surfaceMaterial } from '../sculpt/materials';
import { sculpt, type SculptPart, type Sculpture } from '../sculpt/sculptor';
import { noise3 } from '../sculpt/noise';
import { prepareSurfaceTextures } from '../sculpt/textures';
import type { Vec3 } from '../sculpt/sdf';
import { Arm } from './Arm';
import { behind, type Limb } from './behind';
import { armPlan, bodyBones, handRotation, type BodyPlan } from './body';
import { CardPlay, smooth, type HandPoints } from './CardPlay';
import { CardTake } from './CardTake';
import { ClipPlayer, Pose } from './ClipPlayer';
import { CLIPS, QUIET } from './clips';
import { Dangle } from './Dangle';
import { FigureMesh } from './FigureMesh';
import { fingerPose, indexTip } from './hand';
import { MOODS } from './moods';
import { CHANNEL_COUNT, channelIndex, CHANNELS, HANDS, type Channel, type ChannelValues, type Clip, type HandPose } from './pose';
import { Repertoire, type Takes } from './Repertoire';
import { RigSkeleton, type BoneDef, type RigBone } from './skeleton';
import { SpringBank } from './spring';
import { upright, type Stoop } from './stoop';
import { MOUTH_SPRING, Talk } from './Talk';
import { THINKING, type ThinkingName } from './thinking';

export interface Temperament {
  /** Size of gestures, 1 = as written. */
  energy: number;
  /** 0 = settles at once .. 1 = wobbles like jelly. */
  bounce: number;
  /** Speed of all movement, 1 = normal. */
  tempo: number;
  /** Glances per second, roughly. */
  curiosity: number;
  blinkEvery: number;
  /** 0..1: how much of a turn is done with the head rather than the eyes. */
  headShare: number;
  /** Swaying about while idle, 0..1. */
  restless: number;
  /** Depth of the breathing, default 1; 0 for figures without lungs. */
  breath?: number;
  /** One of the shared habits (rig/thinking.ts), a loop of its own, or several that take turns from move to move. */
  thinking: ThinkingName | Clip | readonly Clip[];
}

export interface DangleSpec {
  bone: string;
  /** Free end at rest, seat space. */
  tip: Vec3;
  frequency: number;
  damping: number;
  /** 0..1: how much of its trailing shows; default all. */
  amount?: number;
}

export interface TailSpec {
  /** From the root outwards. */
  bones: string[];
  /** Degrees each bone swings at full liveliness. */
  swing: number;
  /** How thick it is at the end of each bone, hair and all. */
  thick: number[];
}

export interface HumanoidSpec {
  id: PersonaId;
  plan: BodyPlan;
  parts(plan: BodyPlan): SculptPart[];
  temper: Temperament;
  /** The usual face, added to every mood. */
  resting: ChannelValues;
  /** Where the hands lie without and with cards; default: folded, and the free one on the table. */
  restingHands?: { empty?: HandPose; free?: HandPose };
  eyes?: EyeLook;
  /** Degrees the jaw must turn up from the sculpted position to close, and down to open fully. */
  jaw?: { closed: number; open: number };
  /** Degrees a brow tilts, and units it rises. */
  brows?: { tilt: number; rise: number };
  /** Share of a downward (or upward) look that the upper lids follow; default 0.45. Less keeps big eyes awake. */
  lidFollow?: number;
  extraBones?: BoneDef[];
  dangles?: DangleSpec[];
  tail?: TailSpec;
  /** Replaces shared performances (one, or several that take turns; rig/Repertoire.ts) and moods. */
  clips?: Partial<Record<Act, Takes>>;
  moods?: Partial<Record<Mood, ChannelValues>>;
  /** Adds what is not sculpted; the returned function disposes it. */
  build?(figure: Humanoid): (() => void) | void;
  /** Hair over the sculpture. It is begun while the sculpture is still being made. */
  grow?(skeleton: RigSkeleton, quality: QualityLevel): GrowingFur;
  /** After the figure is posed; figure.value(channel) reads a channel. */
  frame?(figure: Humanoid, dt: number, time: number): void;
}

/** Hair in the making. */
export interface GrowingFur {
  /** A mesh of the figure has been sculpted. */
  skin(name: string, geometry: BufferGeometry): void;
  /** Resolves when it is on the figure's meshes. */
  worn(meshes: Record<string, SkinnedMesh>): Promise<Fur>;
}

/** Hair that is drawn over the sculpture, more or less of it. */
export interface Fur {
  update(dt: number): void;
  setQuality(level: HairLevel): void;
  dispose(): void;
}

type Triple = [number, number, number];

/** How the hand with the cards offers them to the other one: moved so far (out, up, forward), the tops tipped forward by so many degrees. */
const OFFER = { at: [-0.5, -0.1, 0.1], tip: 5 } as const;
/** Further than this the arm does not get up to the fan (as a part of its length): the cards come to meet it. */
const REACH = 1.02;
/** Nor does it have to go further across than this, or it would lie before the face. */
const ACROSS = -0.2;
/** The hand with the cards makes room for the arm that reaches across, for what it carries, and for the head above them. */
const ROOM = [2, 0.9, -1];

/** How far the trunk reaches back from its middle, for the tail behind it. */
const TRUNK = 0.7;

/** The arm that takes cards goes over what lies on the table. */
const TAKING: HandPose = { ...HANDS.table, elbow: 0.35 };

/** Seconds in which it sits up again after a reach, and the hand comes home. */
const HOMEWARD = 0.5;
/** The tail goes along with so much of the body's way over the table and back, and trails behind the rest: all of it is as far as the tail is long. */
const ALONG = 0.6;

const DEG = Math.PI / 180;
const RIGHT = new Vector3(1, 0, 0);
const FORWARD = new Vector3(0, 0, 1);
/** Height of the lid's edge on the eyeball: shut, and wide open (radians above the middle). */
const LID_SHUT = -0.42;
const LID_OPEN = 1.12;
const LOW_LID_DOWN = -1.05;

const q1 = new Quaternion();
const q2 = new Quaternion();
const q3 = new Quaternion();
const v1 = new Vector3();
const v2 = new Vector3();
const euler = new Euler(0, 0, 0, 'YXZ');
const hipsNow = new Matrix4();
const hipsWay = new Matrix4();
const ONE = new Vector3(1, 1, 1);

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** The bones that come in pairs, and the channels that move them. `m`: +1 = the figure's left. */
interface SideBones {
  m: 1 | -1;
  collar: RigBone;
  lidUp: RigBone | null;
  lidLow: RigBone | null;
  brow: RigBone | null;
  shrug: Channel;
  push: Channel;
  lid: Channel;
  raise: Channel;
}

function sideBones(skeleton: RigSkeleton, side: 'L' | 'R'): SideBones {
  const some = (name: string) => (skeleton.has(name) ? skeleton.get(name) : null);
  return {
    m: side === 'L' ? 1 : -1, collar: skeleton.get(`collar${side}`),
    lidUp: some(`lidUp${side}`), lidLow: some(`lidLow${side}`), brow: some(`brow${side}`),
    shrug: `shrug${side}`, push: `push${side}`, lid: `lid${side}`, raise: `brow${side}`,
  };
}

export class Humanoid implements Character {
  readonly id: PersonaId;
  readonly object = new Group();
  readonly fanAnchor = new Object3D();
  readonly pinchAnchor = new Object3D();
  readonly headAnchor = new Object3D();
  readonly holdsFan = true;
  readonly material: MeshStandardMaterial;
  readonly meshes: Record<string, SkinnedMesh> = {};
  readonly eyes: Eyes | null;
  fur: Fur | null = null;
  /** Everything the figure does, in seconds of its own clock. */
  clock = 0;

  private readonly springs = new SpringBank(CHANNEL_COUNT);
  private readonly pose = new Pose();
  private readonly base = new Float64Array(CHANNEL_COUNT);
  private readonly swung = new Float64Array(CHANNEL_COUNT);
  private readonly swingEase = new Float64Array(CHANNEL_COUNT);
  private readonly reaction = new ClipPlayer();
  private readonly repertoire: Repertoire;
  private readonly pondering = new ClipPlayer();
  /** Where it looks, for figures that move their eyes and lids themselves. */
  readonly gaze: Gaze;
  private readonly hold: Arm;
  private readonly free: Arm;
  private readonly play: CardPlay;
  private readonly touching: HandPoints;
  private readonly take: CardTake;
  private readonly sides: SideBones[];
  private readonly spine: { hips: RigBone; spine: RigBone; chest: RigBone; neck: RigBone; head: RigBone; jaw: RigBone | null };
  private readonly dangles: { dangle: Dangle; ear: -1 | 0 | 1 }[];
  /** The tail's bones from the root outwards, those that trail with their dangle. */
  private readonly tail: { bone: RigBone; dangle: Dangle | null; thick: number }[];
  /** What the tail stays behind. */
  private readonly before: Limb[];
  /** The hips one frame ago, inverted. */
  private readonly hipsWere = new Matrix4();
  private tailPhase = 0;
  private readonly morphs: { mesh: SkinnedMesh; index: number; channel: number }[] = [];
  private readonly undo: (() => void) | void;

  private speed: number;
  private count = 0;
  /** Count before the last card left, for a play that is announced just after. */
  private countBefore = 0;
  private countChangedAt = -1;
  private pondered = 0;
  private readonly talk = new Talk();
  private haste = 1;
  private readonly headCentre = new Vector3();
  private readonly headRest: Vector3;
  private readonly jitter = { free: new Vector3(), hold: new Vector3(), wave: 0, waveHold: 0 };
  private readonly offer = new Vector3();
  private readonly fanRestPosition = new Vector3();
  private readonly fanRestRotation = new Quaternion();
  private readonly fanInHand = new Vector3();
  private readonly fanInHandRotation = new Quaternion();
  private readonly holdHand: { at: Triple; fingers: Vec3; palm: Vec3; shape: 'fan' | 'fanLoose'; touch: 'wrist' };
  /** holdHand, moved about by the pose. */
  private readonly fanTarget: { at: Triple; fingers: Triple; palm: Triple; shape: 'fan' | 'fanLoose'; touch: 'wrist' };
  private readonly fanPosition = new Vector3();
  private readonly fanRotation = new Quaternion();
  private readonly fan = { position: this.fanPosition, rotation: this.fanRotation };
  /** The hips' shift when it gets up from its chair to reach something. */
  private readonly risen = new Vector3();
  /** What the body did for the hand last, and how much of that is left: 1 as long as the hand is busy, then back to 0. */
  private readonly stooped = upright();
  private stooping = 0;
  /** 0..1: how far the hand with the cards makes room for the arm that crosses below it. */
  private crossing = 0;

  constructor(readonly spec: HumanoidSpec, readonly skeleton: RigSkeleton, sculpture: Sculpture, options: CharacterOptions) {
    this.id = spec.id;
    this.speed = options.speed ?? 1;
    this.repertoire = new Repertoire(spec.clips ?? {}, CLIPS, QUIET);
    const { plan, temper } = spec;
    this.material = surfaceMaterial(options.quality);
    this.object.add(skeleton.root);
    for (const [name, geometry] of Object.entries(sculpture)) {
      const mesh = new FigureMesh(geometry, this.material);
      mesh.name = `${spec.id}-${name}`;
      // With a matrix given, three.js keeps the skeleton's own rest pose
      mesh.bind(skeleton.skeleton, new Matrix4());
      mesh.frustumCulled = false;
      mesh.shade();
      this.meshes[name] = mesh;
      this.object.add(mesh);
      (geometry.morphAttributes.position ?? []).forEach((attribute, index) => {
        // Not a channel: the figure's frame() sets it
        if (attribute.name.startsWith('_')) return;
        if (!(attribute.name in channelIndex)) throw new Error(`morph ${attribute.name} is not a channel`);
        this.morphs.push({ mesh, index, channel: channelIndex[attribute.name as Channel] });
      });
    }

    const eyeAt = plan.eye && new Vector3(...plan.eye.at);
    this.gaze = new Gaze(temper, spec.id.length * 97 + 5, eyeAt ?? null);
    const headBone = skeleton.get('head');
    this.headRest = new Vector3(...plan.head);
    this.eyes = spec.eyes && eyeAt
      ? new Eyes(spec.eyes, headBone.bone, eyeAt.clone().add(this.headRest).sub(headBone.restPosition))
      : null;
    this.hold = new Arm(skeleton, plan, 'L');
    this.free = new Arm(skeleton, plan, 'R');
    const arm = armPlan(plan, 'R');
    const under = (pose: 'flat' | 'clasp') => {
      const { y, z } = indexTip(plan.hand, fingerPose(plan.hand, pose));
      return new Vector3(0, y - 0.08, z + plan.hand.fingers[0].radii[1]);
    };
    this.take = new CardTake(
      { pinch: this.free.pinch, flat: under('flat'), clasp: under('clasp') },
      arm.shoulder, arm.upperLength + arm.foreLength, this.object.position,
    );
    this.play = new CardPlay({ shoulder: arm.shoulder, arm: arm.upperLength + arm.foreLength });
    this.touching = { pinch: this.free.pinch, push: indexTip(plan.hand, fingerPose(plan.hand, 'push')) };
    this.sides = [sideBones(skeleton, 'L'), sideBones(skeleton, 'R')];
    this.spine = {
      hips: skeleton.get('hips'), spine: skeleton.get('spine'), chest: skeleton.get('chest'), neck: skeleton.get('neck'), head: headBone,
      jaw: spec.jaw ? skeleton.get('jaw') : null,
    };
    const trailing = new Map((spec.dangles ?? []).map((d) =>
      [d.bone, new Dangle(skeleton.get(d.bone), new Vector3(...d.tip), d.frequency, d.damping, d.amount)]));
    const tail = spec.tail?.bones ?? [];
    this.tail = tail.map((name, i) => ({ bone: skeleton.get(name), dangle: trailing.get(name) ?? null, thick: spec.tail!.thick[i] }));
    const limb = (from: string, to: string, r: number): Limb => ({ from: skeleton.get(from), to: skeleton.get(to), r });
    this.before = [limb('hips', 'neck', TRUNK), ...(['L', 'R'] as const).flatMap((side) => [
      limb(`upper${side}`, `fore${side}`, plan.armRadius), limb(`fore${side}`, `hand${side}`, plan.armRadius * 0.8),
    ])];
    this.dangles = [...trailing].filter(([name]) => !tail.includes(name))
      .map(([name, dangle]) => ({ dangle, ear: name === 'earL' ? 1 : name === 'earR' ? -1 : 0 }));

    // The fan leans back towards its owner's eyes and turns a little to the middle
    this.fanRestPosition.set(CHARACTER.fan.x, CHARACTER.fan.y, CHARACTER.fan.z);
    this.fanRestRotation.setFromEuler(euler.set(0.16, 0.2, 0));
    const fingers: Vec3 = [-0.69, 0.69, 0.23], palm: Vec3 = [-0.12, 0.16, -0.98];
    handRotation(v1.set(...fingers), v2.set(...palm), q1);
    // The cards stand on the roots of the fingers: the wrist is below their edge and before it, or the arm would go through them
    v2.set(0.18, -0.28, 0.23).applyQuaternion(this.fanRestRotation).add(this.fanRestPosition);
    this.holdHand = { at: v2.toArray(), fingers, palm, shape: 'fan', touch: 'wrist' };
    this.fanTarget = { ...this.holdHand, at: [0, 0, 0], fingers: [...fingers], palm: [...palm] };
    q2.copy(q1).invert();
    this.fanInHand.copy(this.fanRestPosition).sub(v2).applyQuaternion(q2);
    this.fanInHandRotation.copy(q2).multiply(this.fanRestRotation);
    this.hold.hand.bone.add(this.fanAnchor);
    this.fanAnchor.position.copy(this.fanInHand);
    this.fanAnchor.quaternion.copy(this.fanInHandRotation);

    this.object.add(this.pinchAnchor);
    headBone.bone.add(this.headAnchor);
    this.headAnchor.position.copy(this.headRest).sub(headBone.restPosition);
    this.headAnchor.position.y += 1.75;

    this.tuneSprings();
    this.undo = spec.build?.(this);
    this.setMood('neutral');
    this.layPose(0);
    this.springs.settle();
    this.moveSpine(0);
    this.hold.settle(this.restingHand(true), headBone, this.headCentre);
    this.free.settle(this.restingHand(false), headBone, this.headCentre);
    this.update(1 / 60);
  }

  // -- what the table asks for ------------------------------------------------

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  setQuality(level: HairLevel): void {
    this.fur?.setQuality(level);
  }

  setHandCount(count: number): void {
    if (count === this.count) return;
    this.countBefore = this.count;
    this.countChangedAt = this.clock;
    this.count = count;
  }

  setMood(mood: Mood, strength = 1): void {
    const { resting, moods } = this.spec;
    const values: ChannelValues = { ...MOODS[mood], ...moods?.[mood] };
    const calm: ChannelValues = { ...MOODS.neutral, ...moods?.neutral };
    CHANNELS.forEach((c, i) => {
      const usual = calm[c] ?? (c === 'pupil' ? 1 : 0);
      const wanted = values[c] ?? (c === 'pupil' ? 1 : 0);
      this.base[i] = usual + (wanted - usual) * strength + (resting[c] ?? 0);
    });
  }

  setThinking(on: boolean): void {
    const { thinking } = this.spec.temper;
    if (on && !this.pondering.active) {
      const loops: readonly Clip[] = typeof thinking === 'string' ? [THINKING[thinking]] : 'map' in thinking ? thinking : [thinking];
      this.pondering.play(loops[this.pondered++ % loops.length], true);
      this.talk.turn();
    }
    else if (!on) this.pondering.stop();
  }

  lookAt(target: Vector3 | null): void {
    this.gaze.lookAt(target && this.toSeat(target, v1));
  }

  react(act: Act, take?: number): void {
    const clip = this.repertoire.choose(act, take);
    if (clip) this.perform(clip);
  }

  /** Nothing asked of it at the moment: time for a habit of its own (SPEC.frame() may perform() one). */
  get idle(): boolean {
    return !(this.reaction.active || this.pondering.active || this.atCards || this.talk.active);
  }

  /** The hand that plays is on its way with cards, whatever a performance asks of it. */
  get atCards(): boolean {
    return this.play.active || this.take.active;
  }

  /** Any clip, in the place of a reaction. */
  perform(clip: Clip): void {
    this.reaction.play(clip);
    this.talk.turn();
  }

  playCard(plan: PlayCardPlan): void {
    const justLeft = this.clock - this.countChangedAt < 0.05 && this.countBefore > this.count;
    const count = Math.max(1, plan.slot + 1, justLeft ? this.countBefore : this.count);
    this.take.cancel();
    this.play.start(plan, this.toSeat(plan.target, v1), v2.set(-0.85, 1.6, 2.15), count, -this.spec.plan.shoulder[0]);
    this.offerCards();
  }

  /** How far the hand with the cards comes to meet the other one. */
  private offerCards(): void {
    const { shoulder, upperLength, foreLength } = armPlan(this.spec.plan, 'R');
    const offered = { position: v1.fromArray(OFFER.at).add(this.fanRestPosition), rotation: this.fanRestRotation };
    const wrist = this.play.grasp(offered, this.touching, v2), over = Math.max(0, wrist.x - ACROSS);
    wrist.x -= over;
    const { x, y, z } = wrist.sub(shoulder);
    const far = Math.hypot(x, z), least = Math.sqrt(Math.max(0, ((upperLength + foreLength) * REACH) ** 2 - y * y));
    const nearer = Math.max(0, 1 - least / far);
    this.offer.set(OFFER.at[0] - over - x * nearer, OFFER.at[1], OFFER.at[2] - z * nearer);
  }

  collect(plan: CollectPlan): void {
    if (this.play.active) this.play.cancel();
    this.take.begin(plan, this.free.position.value, this.free.rotation.value);
  }

  speak(sec: number, lips?: Lips, laughing?: boolean): void {
    this.talk.begin(sec, lips, laughing);
  }

  private toSeat(world: Vector3, out: Vector3): Vector3 {
    this.object.updateWorldMatrix(true, false);
    return this.object.worldToLocal(out.copy(world));
  }

  // -- a frame ----------------------------------------------------------------

  /** For SPEC.build(): adds an object modelled around the centre of the head, like the head's parts. */
  addToHead(object: Object3D): void {
    object.position.add(v1.copy(this.headRest).sub(this.spine.head.restPosition));
    this.spine.head.bone.add(object);
  }

  /** Share of mouth movement due to speech, so a silent reaction need not light a display. */
  get speechBlend(): number {
    return this.talk.fade;
  }

  /** Current value of a channel, for SPEC.frame(). */
  value(channel: Channel): number {
    return this.springs.value[channelIndex[channel]] + this.swung[channelIndex[channel]];
  }

  update(realDt: number): void {
    const dt = realDt * this.speed;
    this.clock += dt;
    this.talk.update(realDt);
    this.layPose(dt);
    this.springs.step(dt, this.haste);
    this.swing(dt);

    const cards = this.holding ? this.fanPosition : null;
    const look = this.glance();
    this.gaze.update(dt, this.haste, cards, look, this.headCentre);
    this.moveSpine(dt);
    this.moveFace();
    // Playing runs on real seconds: the game's own timers wait for it
    this.play.update(realDt, this.fan, this.touching);
    this.take.update(realDt);
    this.moveHands(dt);
    this.moveTrailing(dt);
    this.placeAnchors();
    this.spec.frame?.(this, dt, this.clock);
    this.fur?.update(dt);
  }

  /** Stacks the layers into one pose and hands it to the springs. */
  private layPose(dt: number): void {
    const { pose, spec: { temper } } = this;
    pose.reset(this.base);
    this.pondering.apply(dt * temper.tempo, pose, temper.energy);
    this.reaction.apply(dt * temper.tempo, pose, temper.energy);
    const c = pose.channels;
    const { take, play } = this;
    const reach = take.active ? take.body : play.active && !play.state.gone ? play.state.body : null;
    if (reach) Object.assign(this.stooped, reach);
    this.stooping = reach ? 1 : Math.max(0, this.stooping - dt / HOMEWARD);
    if (this.stooping > 0) this.leanOver(this.stooped, smooth(this.stooping), c);
    if (this.play.active) {
      c[channelIndex.lean] += this.play.state.lean;
      c[channelIndex.nod] += this.play.state.nod;
    }
    if (this.talk.fade > 0) this.talkOver(pose);
    this.talk.rest(pose);
    this.springs.target.set(c);
    const { across, forward } = this.stooped;
    this.risen.lerp(v1.set(across, 0, forward).multiplyScalar(smooth(this.stooping)), 1 - Math.exp(-9 * dt));
    this.haste += (pose.haste * temper.tempo - this.haste) * (dt > 0 ? 1 - Math.exp(-20 * dt) : 1);
  }

  /** The body goes where the hand has to be to play or to take cards; `share` 0..1 of the way. */
  private leanOver(body: Stoop, share: number, c: Float64Array): void {
    const towards = (channel: Channel, value: number) => {
      c[channelIndex[channel]] += (value - c[channelIndex[channel]]) * share;
    };
    towards('lean', body.lean);
    towards('twist', body.twist);
    towards('sway', body.sway);
    towards('pushR', body.push);
    c[channelIndex.rise] += body.rise * share;
    c[channelIndex.nod] += 5 * share;
    // It is slower than the hand
    this.pose.haste = Math.max(this.pose.haste, 1 + share);
  }

  /** Mouth, brows and nods while speaking. */
  private talkOver(pose: Pose): void {
    const { clock: t, talk } = this;
    const { fade } = talk;
    const c = pose.channels;
    if (talk.voiced) talk.lead(pose, 0.62, 0.7);
    else {
      // Uneven syllables rather than a steady flap
      const syllable = Math.max(0, Math.sin(t * 21 + 2.4 * Math.sin(t * 5.3))) * (0.55 + 0.45 * noise3(t * 3.1, 4, 0, 3));
      c[channelIndex.jaw] = Math.max(c[channelIndex.jaw], syllable * 0.62 * fade);
      c[channelIndex.pucker] += Math.max(0, noise3(t * 4.3, 9, 0, 3)) * 0.7 * fade;
    }
    c[channelIndex.nod] += noise3(t * 2.2, 1, 0, 3) * 6 * fade;
    c[channelIndex.tilt] += noise3(t * 1.1, 2, 0, 3) * 7 * fade;
    c[channelIndex.browL] += noise3(t * 1.7, 5, 0, 3) * 0.4 * fade;
    c[channelIndex.browR] += noise3(t * 1.7, 5.3, 0, 3) * 0.4 * fade;
  }

  /** Quick oscillations ride on top of the springs, which would swallow them. */
  private swing(dt: number): void {
    const { pose, swingEase, swung } = this;
    const k = 1 - Math.exp(-9 * dt);
    for (let i = 0; i < CHANNEL_COUNT; i++) {
      swingEase[i] += (pose.swingAmount[i] - swingEase[i]) * k;
      swung[i] = Math.abs(swingEase[i]) > 1e-4 ? swingEase[i] * Math.sin(this.clock * pose.swingRate[i] * 2 * Math.PI) : 0;
    }
    this.talk.shake(swung);
  }

  private glance(): Glance | null {
    const { looking } = this.play.state;
    if (this.play.active && looking) return looking;
    if (this.take.active) return 'table';
    return this.pose.look;
  }

  private bend(bone: RigBone, share: number, lean: number, twist: number, sway: number, shift: Vector3): void {
    bone.bend(q1.setFromEuler(euler.set(lean * share * DEG, twist * share * DEG, -sway * share * DEG)), shift);
  }

  private moveSpine(dt: number): void {
    const { spine, spec, gaze, clock: t } = this;
    const life = spec.temper.restless;
    const breath = Math.sin(t * 1.55) * (spec.temper.breath ?? 1);
    const lean = this.value('lean') + breath * 0.5 + noise3(t * 0.21, 0, 0, 2) * 2.2 * life;
    const sway = this.value('sway') + noise3(t * 0.17, 3, 0, 2) * 2.6 * life;
    const twist = this.value('twist') + gaze.headYaw * 9 + noise3(t * 0.13, 7, 0, 2) * 2.5 * life;
    const rise = this.value('rise');
    this.bend(spine.hips, 0.25, lean, twist, sway, v1.set(0, rise * 0.45, 0).add(this.risen));
    this.bend(spine.spine, 0.35, lean, twist, sway, v1.set(0, rise * 0.3, 0));
    this.bend(spine.chest, 0.4, lean, twist, sway, v1.set(0, rise * 0.25 + breath * 0.012, breath * 0.012));

    // The head keeps level while the body leans; the neck makes up the difference
    const nod = gaze.headPitch / DEG + this.value('nod') + lean * 0.22 + noise3(t * 0.33, 11, 0, 2) * 1.6 * life;
    const turn = gaze.headYaw / DEG + this.value('turn') + noise3(t * 0.29, 13, 0, 2) * 2 * life;
    const tilt = this.value('tilt') + sway * 0.35 + noise3(t * 0.23, 17, 0, 2) * 2.4 * life;
    const out = this.value('headOut');
    q3.setFromEuler(euler.set(nod * DEG, turn * DEG, -tilt * DEG));
    spine.neck.aim(q2.copy(spine.chest.rotation).slerp(q3, 0.45), v1.set(0, 0, out * 0.6));
    spine.head.aim(q3, v1.set(0, 0, out * 0.4));
    spine.head.carry(this.headRest, this.headCentre);

    for (const side of this.sides) {
      const shrug = this.value(side.shrug) + breath * 0.012, push = this.value(side.push);
      // About the inner end of the collar bone: up, and forward
      q1.setFromEuler(euler.set(0, -side.m * push * 1.1, side.m * shrug * 0.9));
      side.collar.bend(q1, v1.set(0, shrug * 0.45, push * 0.4));
    }
    gaze.aim(dt, this.haste, spine.head.rotation, this.headCentre);
  }

  private moveFace(): void {
    const { spec, gaze } = this;
    for (const { mesh, index, channel } of this.morphs) {
      mesh.morphTargetInfluences![index] = clamp(this.springs.value[channel] + this.swung[channel], -0.3, 1.35);
    }
    if (spec.jaw && this.spine.jaw) {
      const open = clamp(this.value('jaw'), -0.02, 1.2);
      this.spine.jaw.bend(q1.setFromAxisAngle(RIGHT, (open * (spec.jaw.open + spec.jaw.closed) - spec.jaw.closed) * DEG));
    }
    const lidTilt = this.value('lidTilt') * 15 * DEG;
    const low = clamp(this.value('lidLow') + gaze.blink * 0.35, 0, 1);
    for (const side of this.sides) {
      if (side.lidUp && side.lidLow) {
        const open = clamp(this.value(side.lid), 0, 1.15) * (1 - gaze.blink);
        // Looking down lowers the lid with the eye
        const edge = LID_SHUT + (LID_OPEN - LID_SHUT) * open + gaze.pitch * (spec.lidFollow ?? 0.45) * Math.min(1, open * 2);
        q2.setFromAxisAngle(FORWARD, side.m * lidTilt);
        side.lidUp.bend(q1.setFromAxisAngle(RIGHT, -edge).premultiply(q2));
        const lowEdge = LOW_LID_DOWN + (LID_SHUT - LOW_LID_DOWN) * low + Math.min(0, gaze.pitch) * 0.3;
        side.lidLow.bend(q1.setFromAxisAngle(RIGHT, -Math.min(lowEdge, edge)).premultiply(q2));
        this.eyes?.setLid(side.m > 0 ? 0 : 1, Math.sin(clamp(edge, -1.4, 1.4)));
      }
      if (side.brow && spec.brows) {
        const raise = this.value(side.raise);
        q1.setFromAxisAngle(FORWARD, side.m * this.value('browTilt') * spec.brows.tilt * DEG);
        const y = raise * spec.brows.rise * (raise < 0 ? 0.6 : 1);
        side.brow.bend(q1, v1.set(0, y, -Math.max(0, y) * 0.35));
      }
    }
    this.eyes?.turn(gaze.left, gaze.right);
    this.eyes?.setPupil(clamp(this.value('pupil'), 0.4, 1.5));
  }

  /** There are cards in its hand; the last one is until the other hand has drawn it out. */
  private get holding(): boolean {
    return this.count > 0 || this.play.drawing;
  }

  /** The place a hand goes home to. */
  private restingHand(holds: boolean): HandPose {
    const own = this.spec.restingHands;
    if (!this.holding) return own?.empty ?? HANDS.folded;
    return holds ? this.holdHand : own?.free ?? HANDS.table;
  }

  private moveHands(dt: number): void {
    const { pose, play, take, jitter, clock: t, spine: { head } } = this;
    const { holding } = this;
    const quick = 1 - Math.exp(-10 * dt);

    // Shaking and waving are added after the springs
    const beat = pose.shake ? Math.sin(t * pose.shake.hz * 2 * Math.PI) : 0;
    v1.set(0, 0, 0);
    if (pose.shake) v1.set(...pose.shake.by).multiplyScalar(beat);
    jitter.free.lerp(v2.set(-v1.x, v1.y, v1.z), quick * (pose.free ? 1 : 0.6));
    jitter.hold.lerp(pose.both && !holding ? v1 : v1.set(0, 0, 0), quick);
    const waving = pose.wave ? Math.sin(t * pose.wave.hz * 2 * Math.PI) * pose.wave.degrees * DEG : 0;
    jitter.wave += (waving - jitter.wave) * quick;
    jitter.waveHold += ((pose.both && !holding ? waving : 0) - jitter.waveHold) * quick;

    // The hand with the cards
    let holdPose = this.restingHand(true);
    // Out of the way of the arm that reaches across, until that is back on its own side and the head up again
    const back = Math.max(
      smooth((this.free.position.value.x + 0.7) / 1.4), smooth(this.stooping * 1.3 - 0.3), smooth((this.headCentre.x - 0.5) / 0.7),
    );
    this.crossing = Math.max(take.crossing, play.state.crossing, Math.min(this.crossing, back));
    if (holding) {
      const [x, y, z] = pose.fan;
      const at = this.holdHand.at;
      const energy = this.spec.temper.energy;
      this.fanTarget.at[0] = at[0] + x * energy;
      this.fanTarget.at[1] = at[1] + y * energy + Math.sin(t * 1.55 + 0.6) * 0.014;
      this.fanTarget.at[2] = at[2] + z * energy;
      for (let i = 0; i < 3; i++) this.fanTarget.at[i] += ROOM[i] * this.crossing;
      this.fanTarget.at[0] += 0.75 * Math.max(0, this.risen.x);
      // A card is held out to the hand that takes it, away from the face
      const { offer } = play.state;
      v1.fromArray(this.fanTarget.at).addScaledVector(this.offer, offer).toArray(this.fanTarget.at);
      this.fanTarget.shape = play.active && play.time < play.loose ? 'fanLoose' : 'fan';
      const turn = pose.fanTurn;
      q1.setFromEuler(euler.set((OFFER.tip * offer - turn[0]) * DEG, turn[1] * DEG, -turn[2] * DEG));
      v2.set(...this.holdHand.fingers).applyQuaternion(q1).toArray(this.fanTarget.fingers);
      v2.set(...this.holdHand.palm).applyQuaternion(q1).toArray(this.fanTarget.palm);
      holdPose = this.fanTarget;
    } else if (pose.hold) {
      holdPose = pose.hold;
    } else if (this.crossing > 0.01) {
      // An empty one lies there too
      const { at } = holdPose;
      holdPose = { ...holdPose, at: [at[0] + ROOM[0] * this.crossing, at[1] + ROOM[1] * this.crossing, at[2] + ROOM[2] * this.crossing] };
    }
    // Its last card drawn out, the empty hand sinks without haste
    this.hold.chase(holdPose, head, this.headCentre, dt, this.haste * (!holding && play.active ? 0.4 : 1));

    // The hand that plays; it goes home without haste
    const homeward = take.active || (play.active && !play.state.gone) ? 0 : this.stooping;
    let freePose = pose.free ?? this.restingHand(false);
    if (take.active) freePose = TAKING;
    else if (play.active && play.state.weight === 0) {
      freePose = this.restingHand(false);
    } else if (homeward > 0 && !this.reaction.active && freePose.frame === 'head') {
      // To the chin only when that is back in its place: before, the way there leads through the fan
      freePose = this.restingHand(false);
    }
    this.free.chase(freePose, head, this.headCentre, dt, this.haste * (1 - 0.45 * homeward));
    if (take.active) {
      this.free.pin(take.wrist, take.hand, 1, dt);
      this.free.pose(take.shape);
    } else if (play.active && play.state.weight > 0) {
      this.free.pin(play.state.wrist, play.state.hand, play.state.weight, dt);
      this.free.pose(play.state.shape);
    } else {
      this.free.unpin();
    }

    const life = play.active || take.active ? 0 : 1;
    this.free.solve(dt, this.haste, pose.drum, t * 17, jitter.free, jitter.wave * life);
    this.hold.solve(dt, this.haste, 0, 0, jitter.hold, jitter.waveHold);
  }

  private moveTrailing(dt: number): void {
    const { spec, tail, clock: t } = this;
    for (const { dangle, ear } of this.dangles) {
      q1.identity();
      if (ear !== 0) {
        const back = this.value(ear > 0 ? 'earBackL' : 'earBackR');
        // Ears twitch now and then
        const twitch = Math.max(0, noise3(t * 1.3, ear * 3, 0, 8) - 0.72) * 60 * Math.sin(t * 40);
        q1.setFromEuler(euler.set(-back * DEG, ear * back * 0.5 * DEG, -ear * (this.value('earDrop') + twitch) * DEG));
      }
      dangle.update(dt, 1, q1);
    }
    if (!spec.tail) return;
    const { hips } = this.spine;
    hipsNow.compose(hips.position, hips.rotation, ONE);
    hipsWay.multiplyMatrices(hipsNow, this.hipsWere);
    this.hipsWere.copy(hipsNow).invert();
    const along = ALONG * Math.min(1, 2 * this.stooping);
    const wag = this.value('wag');
    const amount = (0.25 + 0.75 * wag) * spec.tail.swing * DEG;
    this.tailPhase += dt * (1.1 + 3.2 * wag);
    for (let i = 0; i < tail.length; i++) {
      q1.setFromEuler(euler.set(0.3 * amount * Math.sin(this.tailPhase * 0.6 - i), 0, amount * Math.sin(this.tailPhase - i * 0.8)));
      const { bone, dangle, thick } = tail[i];
      if (!dangle) {
        bone.bend(q1);
        continue;
      }
      if (along > 0) dangle.goAlong(hipsWay, along);
      dangle.update(dt, 1, q1);
      dangle.keepBack(behind(this.before, dangle.end(v1), thick), dt);
    }
  }

  private placeAnchors(): void {
    const { hold, play } = this;
    const hand = hold.hand;
    this.fanPosition.copy(this.fanInHand).applyQuaternion(hand.rotation).add(hand.position);
    this.fanRotation.copy(hand.rotation).multiply(this.fanInHandRotation);
    if (play.active) {
      this.pinchAnchor.position.copy(play.card);
      this.pinchAnchor.quaternion.copy(play.cardRotation);
      this.pinchAnchor.scale.setScalar(play.cardScale);
    }
    this.object.updateMatrixWorld(true);
  }

  dispose(): void {
    this.undo?.();
    this.fur?.dispose();
    this.eyes?.dispose();
    Object.values(this.meshes).forEach((mesh) => mesh.dispose());
    this.material.dispose();
    this.skeleton.dispose();
    this.object.removeFromParent();
  }

  private tuneSprings(): void {
    const { bounce } = this.spec.temper;
    const set = (names: Channel[], frequency: number, damping: number) => names.forEach((c) => {
      this.springs.frequency[channelIndex[c]] = frequency;
      this.springs.damping[channelIndex[c]] = damping;
    });
    const loose = 1 - 0.55 * bounce;
    set([...CHANNELS], 3.2, 0.85);
    set(['lean', 'sway', 'twist', 'rise'], 1.35, loose);
    set(['shrugL', 'shrugR', 'pushL', 'pushR'], 2.2, loose);
    set(['nod', 'turn', 'tilt', 'headOut'], 1.7, loose);
    set(['jaw', 'pucker'], MOUTH_SPRING.frequency, MOUTH_SPRING.damping);
    set(['lidL', 'lidR', 'lidLow', 'lidTilt'], 5, 0.95);
    set(['browL', 'browR', 'browTilt'], 4, 0.7);
    set(['earBackL', 'earBackR', 'earDrop'], 3, 0.6);
    this.hold.position.damping = this.free.position.damping = 1 - 0.42 * bounce;
  }
}

/** Sculpts the parts (off the main thread) and puts the figure together. */
export async function createHumanoid(spec: HumanoidSpec, options: CharacterOptions): Promise<Humanoid> {
  const skeleton = new RigSkeleton(bodyBones(spec.plan, spec.extraBones));
  const { quality } = options, low = quality === 'low';
  const fur = spec.grow?.(skeleton, quality);
  const [sculpture] = await Promise.all([
    sculpt(spec.parts(spec.plan), { skeleton, detail: QUALITY[quality].detail, trim: QUALITY[quality].trim, finished: (name, geometry) => fur?.skin(name, geometry) }),
    low ? null : prepareSurfaceTextures(),
  ]);
  const figure = new Humanoid(spec, skeleton, sculpture, options);
  if (fur) figure.fur = await fur.worn(figure.meshes);
  return figure;
}
