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
  /** Share of the small moves of the camera (Stage.nudgeCamera) that it takes part in: from close by, a little goes a long way. */
  moves: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * By window shape (width / height); in between, a mixture.
 *
 * Upright, the camera is close to the table and high above it, with a wide
 * lens. That way it sees the cards from above, where they are not squashed,
 * and the opponent, who is further away, still from the front and with the
 * place behind it. From further away it would be the one or the other.
 */
const FRAMINGS: readonly (Framing & { aspect: number })[] = [
  { aspect: 0.8, position: [0, 11, 10.5], target: [0, 0.4, 0.53], fov: 56, moves: 0.45 },
  { aspect: 1, position: [0, 10.5, 13.5], target: [0, 0.95, -0.65], fov: 41, moves: 1 },
  { aspect: 1.5, position: [0, 8.6, 12.4], target: [0, 1.55, -1.1], fov: 36, moves: 1 },
];

/** `aspect` = width / height. */
export function framingFor(aspect: number): Framing {
  const next = FRAMINGS.findIndex((framing) => framing.aspect >= aspect);
  const b = FRAMINGS[next < 0 ? FRAMINGS.length - 1 : next];
  const a = FRAMINGS[Math.max(0, (next < 0 ? FRAMINGS.length : next) - 1)];
  const t = a === b ? 0 : clamp01((aspect - a.aspect) / (b.aspect - a.aspect));
  const pick = (from: Framing['position'], to: Framing['position']) => from.map((v, i) => mix(v, to[i], t)) as Framing['position'];
  return { position: pick(a.position, b.position), target: pick(a.target, b.target), fov: mix(a.fov, b.fov, t), moves: mix(a.moves, b.moves, t) };
}
