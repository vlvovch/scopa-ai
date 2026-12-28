// Puts a venue together from its parts: a lighting recipe, a photographed
// set, props on the table and a little life in the air.

import { Color, Group, PerspectiveCamera, Scene, type ColorRepresentation, type Object3D, type WebGLRenderer } from 'three';
import type { VenueId } from '../../contract';
import { prepare } from '../../stage/programs';
import { QUALITY } from '../../stage/quality';
import { castInView } from '../casters';
import { LightingRig, type LightingRecipe } from '../lighting';
import { simplerLight } from '../simplerLight';
import type { Venue, VenueOptions } from '../Venue';
import { Backdrop } from './backdrop';
import { Dust } from './dust';
import { LightField, type GlintArea } from './lights';
import { nearFloor, type FloorLook } from './nearFloor';
import { nextTask, Pace } from './pace';
import type { StageSet } from './set';
import { texturesDrawn } from './shaderTexture';

/** Something that stands on the table. */
export interface Prop {
  readonly object: Object3D;
  /** `flash` is 0 except for a moment after a big event. */
  update?(time: number, flash: number): void;
  dispose(): void;
}

export interface VenueRecipe {
  id: VenueId;
  lighting: LightingRecipe;
  /** Builds the set; it is photographed and thrown away. */
  set(renderer: WebGLRenderer, pace: Pace): Promise<StageSet>;
  /** World z of the planes the set's layers are shown on, far to near. */
  planes: number[];
  /** See BackdropSpec.blur. */
  blur: number;
  /** How strongly the environment map lights the set. */
  setAmbience: number;
  /** How much brighter the backdrop gets with a flash (0.45); less for bright places, which would drown in bloom. */
  flashGain?: number;
  glints: GlintArea[];
  dust: { count: number; color: ColorRepresentation };
  /** The floor on the player's side. */
  floor: FloorLook;
  props(options: VenueOptions): Prop[];
}

export async function buildVenue(recipe: VenueRecipe, options: VenueOptions): Promise<Venue> {
  const { renderer, quality } = options;
  const pace = new Pace(renderer);
  const lighting = LightingRig.make(renderer, quality, recipe.lighting, options.accent);
  const staging = recipe.set(renderer, pace);
  // Waited for below; until then a failure would count as one that nobody handles
  staging.catch(() => {});
  const rig = await lighting;
  // What gives light comes first: every program is made for a certain number of lamps
  const props = recipe.props(options);
  const dust = new Dust(Math.round(recipe.dust.count * QUALITY[quality].detail), recipe.dust.color);
  const floor = nearFloor(recipe.floor);
  await nextTask();
  const object = new Group();
  object.add(rig.object, floor, dust.object, ...props.map((prop) => prop.object));
  const lit = new Scene();
  lit.add(object);
  rig.enter(lit);
  if (quality === 'low') simplerLight(lit);
  const camera = new PerspectiveCamera();
  void prepare(renderer, lit, camera, lit);
  options.lit?.(lit);
  const set = await staging;
  set.scene.environment = rig.environment;
  set.scene.environmentIntensity = recipe.setAmbience;
  const backdrop = new Backdrop({
    renderer,
    quality,
    set: set.scene,
    eye: set.eye,
    layers: set.layers.map((objects, i) => ({ objects, z: recipe.planes[i] })),
    blur: recipe.blur,
  });
  const lights = recipe.planes.map(
    (plane, layer) => new LightField({ lamps: set.lamps, glints: recipe.glints, eye: set.eye, layer, plane, blur: recipe.blur }),
  );
  object.add(backdrop.object, ...lights.map((field) => field.object));
  await Promise.all([backdrop.bake(), prepare(renderer, lit, camera, lit), texturesDrawn(renderer)]);
  set.dispose();

  return {
    id: recipe.id,
    object,
    enter(scene: Scene) {
      const leave = rig.enter(scene);
      const background = scene.background;
      scene.background = new Color(0x040302);
      return () => {
        leave();
        scene.background = background;
      };
    },
    update(dt, time) {
      rig.update(dt);
      const flash = rig.flashLevel;
      backdrop.setGain(1 + flash * (recipe.flashGain ?? 0.45));
      for (const field of lights) field.update(time, 1 + flash * 2.2);
      dust.update(time, 1 + flash * 1.5);
      for (const prop of props) prop.update?.(time, flash);
    },
    setAccent: (accent: Color) => rig.setAccent(accent),
    setQuality: (level) => rig.setQuality(level),
    frame: (view) => props.forEach((prop) => castInView(prop.object, rig.lamp, view)),
    flash: (strength) => rig.flash(strength),
    dispose() {
      rig.dispose();
      backdrop.dispose();
      lights.forEach((field) => field.dispose());
      dust.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      props.forEach((prop) => prop.dispose());
      object.removeFromParent();
    },
  };
}
