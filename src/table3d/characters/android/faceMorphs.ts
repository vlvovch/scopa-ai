// The expressions of an android's face as deformations of its shell, which
// gives like fine silicone: a corner of the mouth that rises takes the cheek
// and the lower lid along. Written for the average face (faceForm.ts) and a
// good deal stronger than in a person: they are read from across a table.

import type { Morph } from '../sculpt/morph';
import type { Vec3 } from '../sculpt/sdf';
import { MOUTH_Y, type FaceShape } from './faceForm';

/** All with weight 0..1, except browL, browR and _tilt (-1..1). Those with a _ are mixed by AndroidFace. */
export function faceMorphs(face: FaceShape): Morph[] {
  const corner: Vec3 = [0.262 * (face.lips?.width ?? 1), MOUTH_Y, 0.74];
  const left = (v: Vec3): Vec3 => v;
  const right = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];

  const smile = (name: string, side: (v: Vec3) => Vec3): Morph => ({
    name,
    brushes: [
      // Outwards as much as up, and only near the corner: further in the line of the lips has to stay a bow, or it
      // becomes the V of a grin
      { at: side([corner[0] + 0.04, corner[1], corner[2]]), size: [0.27, 0.27, 0.5], move: side([0.1, 0.112, -0.05]) },
      { at: side([0.1, MOUTH_Y, 0.84]), size: [0.36, 0.22, 0.4], move: side([0.012, 0.02, -0.012]) },
      // The cheek gathers under the eye
      { at: side([0.47, -0.2, 0.66]), size: [0.32, 0.27, 0.4], puff: 0.055 },
      { at: side([0.44, -0.19, 0.68]), size: [0.34, 0.3, 0.45], move: side([0.01, 0.05, 0]) },
    ],
  });
  const brow = (name: string, side: (v: Vec3) => Vec3): Morph => ({
    name,
    brushes: [
      { at: side([0.33, 0.36, 0.78]), size: [0.46, 0.3, 0.6], move: side([0.005, 0.125, -0.02]) },
    ],
  });
  return [
    smile('smileL', left),
    smile('smileR', right),
    {
      name: 'frown',
      brushes: [
        { at: corner, size: [0.26, 0.24, 0.5], move: [0.02, -0.085, 0.0], mirrored: true },
        { at: [0, MOUTH_Y - 0.09, 0.86], size: [0.24, 0.16, 0.4], move: [0, 0.035, 0.018] },
        { at: [0, -0.84, 0.82], size: [0.24, 0.18, 0.4], puff: 0.02 },
      ],
    },
    {
      name: 'pucker',
      brushes: [
        { at: corner, size: [0.34, 0.24, 0.5], move: [-0.12, 0.0, 0.075], mirrored: true },
        { at: [0, MOUTH_Y, 0.86], size: [0.3, 0.2, 0.45], move: [0, 0, 0.065] },
      ],
    },
    {
      name: 'sneer',
      brushes: [
        { at: [0.14, MOUTH_Y + 0.07, 0.86], size: [0.2, 0.16, 0.4], move: [0.012, 0.06, 0.0], mirrored: true },
        { at: [0.12, -0.24, 0.92], size: [0.15, 0.15, 0.3], move: [0.012, 0.035, 0], mirrored: true },
      ],
    },
    {
      name: 'squint',
      brushes: [
        { at: [0.38, -0.12, 0.72], size: [0.36, 0.2, 0.4], move: [0, 0.055, 0.012], mirrored: true },
      ],
    },
    { name: 'puff', brushes: [{ at: [0.46, -0.44, 0.6], size: [0.36, 0.34, 0.5], puff: 0.12, mirrored: true }] },
    brow('browL', left),
    brow('browR', right),
    {
      name: '_tilt',
      brushes: [
        { at: [0.13, 0.33, 0.84], size: [0.26, 0.26, 0.6], move: [-0.03, -0.1, 0.012], mirrored: true },
        { at: [0.5, 0.35, 0.7], size: [0.3, 0.26, 0.6], move: [0, 0.06, 0], mirrored: true },
      ],
    },
    {
      name: '_wide',
      brushes: [{ at: [0.33, 0.2, 0.78], size: [0.36, 0.16, 0.5], move: [0, 0.04, -0.012], mirrored: true }],
    },
    {
      name: '_open',
      brushes: [
        { at: corner, size: [0.3, 0.3, 0.5], move: [-0.035, -0.045, 0.01], mirrored: true },
        { at: [0.46, -0.42, 0.62], size: [0.36, 0.42, 0.5], move: [-0.03, 0, -0.01], mirrored: true },
      ],
    },
  ];
}
