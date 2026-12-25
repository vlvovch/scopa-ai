// Where the camera sits for a given window shape. Pure numbers, no three.js.
//
// The player's own cards are held in front of the camera (cards/layout.ts
// places them in camera space), so the framing only has to show the table's
// middle and the opponent's face.

export interface Framing {
  position: [number, number, number];
  target: [number, number, number];
  /** Vertical field of view, degrees. */
  fov: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Wide window (16:10 and wider). */
const LANDSCAPE: Framing = { position: [0, 8.6, 12.4], target: [0, 1.55, -1.1], fov: 36 };
/** Phone held upright (about 9:19). */
const PORTRAIT: Framing = { position: [0, 12.4, 14.6], target: [0, 0.35, -0.2], fov: 46 };

/** `aspect` = width / height. */
export function framingFor(aspect: number): Framing {
  const t = clamp01((aspect - 0.5) / (1.5 - 0.5));
  const pick = (a: [number, number, number], b: [number, number, number]) =>
    a.map((v, i) => mix(v, b[i], t)) as [number, number, number];
  return {
    position: pick(PORTRAIT.position, LANDSCAPE.position),
    target: pick(PORTRAIT.target, LANDSCAPE.target),
    fov: mix(PORTRAIT.fov, LANDSCAPE.fov, t),
  };
}
