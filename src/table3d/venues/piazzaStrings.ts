// What hangs across the square: bulbs, paper lanterns and pennants, all from
// a mast behind the opponent out to the houses, so the lines open up around
// the face; and where the carousel stands. The set takes the cords from here,
// the venue the lights.

import type { FestoonString, LampRing } from './kit/festoon';

/** Eye height of the viewer in the set, metres. */
export const PIAZZA_EYE = 1.55;

/** A point by its place in the picture (see piazzaSet.ts) and its distance. */
const seen = (u: number, v: number, z: number): [number, number, number] => [u * -z, PIAZZA_EYE + v * -z, z];

const FLAGS = [0xd8362e, 0xf4e6c8, 0x2f8a72, 0xf0a830, 0x4a7ac0, 0xee7f96];
const PAPER = {
  left: [0xf47a9e, 0xf8b43c, 0x3cb0a8, 0xe84a3c],
  right: [0x9478e0, 0xf0604a, 0xf8b43c, 0x3cb0a8],
};

export const PIAZZA_STRINGS: readonly FestoonString[] = [-1, 1].flatMap((side): FestoonString[] => {
  // lanterns hang between the bulbs, on the same cord
  const lights = { from: seen(0, 0.175, -18), to: seen(side * 0.6, 0.165, -17), sag: 1.6 };
  return [
    { from: seen(side * 0.02, 0.2, -30), to: seen(side * 0.44, 0.16, -30), sag: 1.1, hang: 'pennant', count: 12, size: 0.42, colors: FLAGS, strength: 0.6 },
    { ...lights, hang: 'bulb', count: 21, span: [0.0, 1.05], size: 0.05, colors: [0xffa648], strength: 2 },
    { ...lights, hang: 'lantern', count: 5, span: [0.08, 1.03], size: 0.47, colors: side < 0 ? PAPER.left : PAPER.right, strength: 1.4 },
  ];
});

/** The carousel: where it stands, radius of its floor, height of its canopy's rim. */
export const PIAZZA_CAROUSEL: { at: [number, number, number]; radius: number; rim: number } = { at: [-7.7, 0, -22], radius: 2.5, rim: 3.05 };

export const PIAZZA_RINGS: readonly LampRing[] = [
  { at: [PIAZZA_CAROUSEL.at[0], 0.42, PIAZZA_CAROUSEL.at[2]], radius: PIAZZA_CAROUSEL.radius + 0.1, count: 14, color: 0xffc070, strength: 1.8 },
];
