// The place around the table: backdrop, lights, props, atmosphere.

import type { Camera, Color, Object3D, Scene, WebGLRenderer } from 'three';
import type { ClothId, QualityLevel, VenueId } from '../contract';

export interface VenueOptions {
  renderer: WebGLRenderer;
  quality: QualityLevel;
  /** The opponent's colour; venues use it sparingly (a rim light, a lantern). */
  accent: Color;
  /** Called while the place is still being made, with its light and environment: the programs of all that will be seen in them can be started. */
  lit?(scene: Scene): void;
}

export interface Venue {
  readonly id: VenueId;
  /** Backdrop, lights and props; the table itself is not part of it (venues/table.ts). */
  readonly object: Object3D;
  /**
   * Installs scene-wide state (environment map, background, fog) and returns
   * the function that removes it again.
   */
  enter(scene: Scene): () => void;
  update(dt: number, time: number): void;
  setAccent(accent: Color): void;
  /** Another tier: the shadows follow at once, the geometry stays as it was built. */
  setQuality(quality: QualityLevel): void;
  /** Another window: what stands outside it need not cast shadows. `view` is all that will be seen in it (Stage.viewAtRest). */
  frame(view: Camera): void;
  /** A short swell of light for big moments (0..1), e.g. a scopa. */
  flash(strength: number): void;
  dispose(): void;
}

export type VenueFactory = (options: VenueOptions) => Promise<Venue>;

/** The table: wood, and a cloth of the player's choice. */
export interface TableObject {
  readonly object: Object3D;
  /** The cloth before stays on the table until the new one is ready; fails if it cannot be made. */
  setCloth(cloth: ClothId): Promise<void>;
  /** Warm glow on the playing surface while a dragged card can be dropped (0..1). */
  setDropGlow(amount: number): void;
  update(dt: number): void;
  dispose(): void;
}
