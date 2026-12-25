// What a venue's set description hands over to be photographed.

import type { ColorRepresentation, Object3D, Scene, Vector3 } from 'three';

/** A light source in the picture; the kit lays a live glow over it. */
export interface SetLamp {
  /** Position in the set, metres. */
  at: Vector3;
  /** Index of the backdrop layer it belongs to. */
  layer: number;
  color: ColorRepresentation;
  /** Relative size of the live glow. */
  size: number;
  /** How it moves: a steady lamp, a candle, a twinkling glint. */
  live: 'lamp' | 'candle' | 'glint';
}

export interface StageSet {
  /** Lights and environment. */
  scene: Scene;
  /** Eye height of the viewer in the set, metres. */
  eye: number;
  /** Objects of each depth layer, far to near. */
  layers: Object3D[][];
  lamps: SetLamp[];
  dispose(): void;
}
