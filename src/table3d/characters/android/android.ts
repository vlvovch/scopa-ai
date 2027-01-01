// The androids: card players built by a very good engineer, one for each
// family of language models. createAndroid() puts a body, a head and the
// works of a figure on the shared rig (rig/Humanoid.ts).
//
// To make another one (see apple/ or ceramic/):
//
// 1. Proportions: a plan made from ANDROID_PLAN (plan.ts). `shoulder` sets
//    the width, `elbow` with it the length of the arm, `armRadius` their
//    thickness, `skull` and `head` together the length of the neck. All
//    shells follow these numbers.
// 2. Body: an AndroidLook (bodyLook.ts). Surfaces of shells, mechanism, trim,
//    pads and cables; `trunk` for the rib cage, the waist, the arch over the
//    belly and the outlines of the chest plates; `core` for place, size and
//    shape of the lens (squareness 1.4 a diamond, 2 round, 5 a bar).
//    `shape(piece, shape)` changes one shell or replaces it; what arrives has
//    its surface already, so recolour with .paint(), not .skin(). `paint`
//    does the same after mirroring, where left and right may differ.
//    A border between two colours follows the triangles of the mesh and looks
//    torn, unless a seam runs along it: use inlay(shape, mask, surface) from
//    light.ts instead of .paint() (`inlay` of the look does so for the upper
//    arms, the hands for their palms), or cut the panel out as its own part.
//    The shoulders are balls in bearings (shoulder.ts): a shell or a panel on
//    the end of the chest needs followShoulders(), and `bearing` other rings.
//    Pale flanks look odd beside the pale ball when it bends far over the
//    table: `trunk.flank` (flank.ts) puts a dark panel there. A pelvis of its
//    own gives its size in `pelvis`, to stop at the table's edge (pelvis.ts).
// 3. Seams and light: SeamLook and InnerLightLook (light.ts). More seams with
//    seam(shape, mask): the line runs along the border of the mask. Shells
//    need cells of at most 0.05 (hands 0.024) for it, and lines 0.25 apart.
//    `glow` up to 0.5 lights only the seam, above that the whole surface.
//    A pale shell is held back in the shader (HOLD_BACK) so that lamps and
//    sunset do not burn it out: judge the colour in the game, not on paper.
// 4. Head: androidHead() in AndroidHead.ts gives `head`, `jaw`, `face` and the
//    eyes for the plan; its head explains how to make another face. The neck
//    ends below the skull at plan.skull.
// 5. Heart: how the light in the chest lives, HeartLook in works.ts. It beats
//    by itself and follows the pose channel `wag`.
// 6. Temper and manner: `temper` with bounce near 0.1 (exact stops), `resting`
//    for the face that is always there. Then only what is this figure's own:
//    `clips`, `moods` and `temper.thinking` (loops for this body: spread or
//    copy ANDROID_THINKING, never a name from rig/thinking.ts). Whatever is
//    left out comes from clips.ts, whose head explains the manner, `wag` and
//    `prop`. Hands come from GESTURES in poses.ts; add the new clips to
//    clips.test.ts. `resting` is added to every mood: one without a smile has
//    to take it away again. A smile above 0.7 needs an open mouth.
// 7. works(): only for something no other android has. Called once the figure
//    stands, update() every frame after the heart. Nothing there may allocate
//    per frame, and dispose() frees what it made.
//
// Look at it at /lab3d.html?lab=character&player&venue=terrazza&persona=...
// (cam=game first; then turn, mood, reaction with at, thinking, quality=low)
// and with real cards at /lab3d.html?lab=cards&scene=cpu&who=...
//
// Every shell belongs to one bone (sharpness RIGID); only the waist bends.
// The body has about 50 000 vertices at full detail, in one mesh, besides
// the cables (rewritten each frame, neck.ts) and the lens (works.ts); with
// the head a figure should stay near 95 000.

import type { Character, CharacterOptions } from '../Character';
import type { BodyPlan } from '../rig/body';
import { createHumanoid, type Humanoid, type HumanoidSpec, type Temperament } from '../rig/Humanoid';
import type { Clip } from '../rig/pose';
import type { SculptPart } from '../sculpt/sculptor';
import { coreSeat, pelvisForm, trunkParts } from './body';
import type { AndroidLook } from './bodyLook';
import { ANDROID_CLIPS, ANDROID_MOODS, ANDROID_THINKING } from './clips';
import { handParts } from './hands';
import { InnerLight, type InnerLightLook, type SeamLook } from './light';
import { armParts } from './limbs';
import { neckBones, neckParts, NeckWorks } from './neck';
import { pelvisBone, pelvisStop } from './pelvis';
import { GESTURES } from './poses';
import { addBearings } from './shoulder';
import { CoreLens, Heartbeat, type HeartLook } from './works';

/** A finished android, as its own hooks see it. */
export interface Android {
  figure: Humanoid;
  /** Whatever glows in the sculpture; set by the heartbeat before works() are updated. */
  light: InnerLight;
  core: CoreLens | null;
}

/** Something that moves or shines by itself. */
export interface Works {
  /** Every frame, after the figure is posed. Seconds of the figure's own clock. */
  update(dt: number, time: number): void;
  dispose(): void;
}

export interface AndroidSpec
  extends Pick<HumanoidSpec,
    'id' | 'resting' | 'restingHands' | 'eyes' | 'jaw' | 'brows' | 'lidFollow' | 'extraBones' | 'dangles' | 'clips' | 'moods'> {
  plan: BodyPlan;
  /**
   * `thinking` is written for this body: a loop from ANDROID_THINKING (the default is its `muse`) or loops of its own.
   * Those the rig knows by name put the hand where other figures have their chin.
   */
  temper: Omit<Temperament, 'thinking'> & { thinking?: Clip | readonly Clip[] };
  /** The body: surfaces and proportions (bodyLook.ts). */
  look: AndroidLook;
  /** Light inside, and the seams of the shells (light.ts). */
  light: InnerLightLook;
  seams: SeamLook;
  /** Everything of the head: mesh 'head', origin plan.head, bone 'head' and those of the face. */
  head(plan: BodyPlan): SculptPart[];
  /** Eyes, lids, mouth, brows: what the rig does not move by itself. */
  face?(android: Android): Works;
  /** How the light in the chest lives (works.ts). */
  heart: HeartLook;
  /** Whatever only this figure has. */
  works?(android: Android): Works;
}

export function createAndroid(spec: AndroidSpec, options: CharacterOptions): Promise<Character> {
  const { look } = spec;
  let neck: NeckWorks | null = null;
  let heartbeat: Heartbeat | null = null;
  let holdPelvis: (() => void) | null = null;
  let running: Works[] = [];
  return createHumanoid({
    id: spec.id,
    plan: spec.plan,
    temper: { thinking: ANDROID_THINKING.muse, ...spec.temper },
    resting: spec.resting,
    restingHands: { empty: GESTURES.folded, ...spec.restingHands },
    eyes: spec.eyes,
    jaw: spec.jaw,
    brows: spec.brows,
    lidFollow: spec.lidFollow,
    dangles: spec.dangles,
    clips: { ...ANDROID_CLIPS, ...spec.clips },
    moods: { ...ANDROID_MOODS, ...spec.moods },
    extraBones: [pelvisBone(spec.plan), ...neckBones(spec.plan, look), ...(spec.extraBones ?? [])],
    parts: (plan) => {
      const [chest, ...rest] = [...trunkParts(plan, look), ...armParts(plan, look)];
      const coarser = rest.map((part) => ({ ...part, cell: part.cell * (look.grain ?? 1) }));
      return [...spec.head(plan), ...neckParts(plan, look), chest, ...coarser, ...handParts(plan, look)];
    },
    build: (figure) => {
      addBearings(figure, look);
      holdPelvis = pelvisStop(figure.skeleton, pelvisForm(spec.plan, look));
      neck = new NeckWorks(figure, look);
      const seat = coreSeat(spec.plan, look);
      const heart = { at: seat.at, color: look.core.color ?? spec.light.color };
      const android: Android = {
        figure,
        light: new InnerLight(spec.id, figure.material, spec.light, spec.seams, heart, look.trunk?.flank),
        core: look.core.inlaid ? null : new CoreLens(figure, seat, spec.light.color),
      };
      heartbeat = new Heartbeat(figure, android.light, android.core, spec.heart);
      running = [spec.face?.(android), spec.works?.(android)].filter((works) => works !== undefined);
      return () => {
        running.forEach((works) => works.dispose());
        android.core?.dispose();
        neck?.dispose();
      };
    },
    frame: (_, dt, time) => {
      holdPelvis?.();
      neck?.update();
      heartbeat?.update(dt, time);
      for (const works of running) works.update(dt, time);
    },
  }, options);
}
