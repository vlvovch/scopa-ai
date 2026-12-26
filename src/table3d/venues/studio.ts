// The study: an old scholar's library at night. Moonlight in the tall
// window, a green-shaded lamp, candles, leather and gold.

import type { VenueFactory } from './Venue';
import type { LightingRecipe } from './lighting';
import { buildVenue } from './kit/VenueScene';
import { books, chamberstick, inkwell, wineGlass } from './kit/props';
import { studioSet } from './studioSet';

const LIGHTING: LightingRecipe = {
  key: {
    color: 0xfff0da,
    intensity: 545,
    position: [-3.8, 15, 3.6],
    target: [0, 0.6, 0.4],
    angle: 66,
    penumbra: 0.7,
    softness: 0.14,
  },
  fill: { color: 0xf4efe8, intensity: 0.92, position: [2.5, 9, 14] },
  rims: [
    { color: 0x8fb2ff, intensity: 1100, position: [7.5, -0.4, -14], target: [0, 3.4, -4.9], angle: 19, penumbra: 0.6, accent: 0.08 },
    { color: 0xffc27a, intensity: 600, position: [-7.5, -0.4, -14], target: [0, 3.4, -4.9], angle: 19, penumbra: 0.6, accent: 0.15 },
    { color: 0xa9c2ff, intensity: 800, position: [0, 14, -7.4], target: [0, 4.5, -5.6], angle: 10, penumbra: 0.7 },
  ],
  ambient: { sky: 0x66748c, ground: 0x2a2016, intensity: 0.35 },
  environment: {
    zenith: 0x14201e,
    horizon: 0x26352c,
    floor: 0x0c0a07,
    intensity: 0.42,
    cards: [
      { at: [-9, 11, 6], size: [4, 4], color: 0xffe6c4, intensity: 18 },
      { at: [13, 6, 5], size: [5, 9], color: 0x86a8e8, intensity: 2.2 },
      { at: [0, 5, -14], size: [5, 6], color: 0x7fa2ee, intensity: 1.6 },
      { at: [-12, 2.5, -7], size: [3, 1.4], color: 0x48d090, intensity: 6 },
      { at: [11, 3, -8], size: [1.4, 1.4], color: 0xffb060, intensity: 14 },
    ],
  },
};

const createStudio: VenueFactory = (options) =>
  buildVenue(
    {
      id: 'studio',
      lighting: LIGHTING,
      set: studioSet,
      planes: [-30, -18],
      blur: 0.013,
      setAmbience: 0.3,
      glints: [
        { min: [-4.0, 1.0, -4.8], max: [-1.7, 2.2, -4.8], layer: 1, count: 6, color: 0x9a7040 },
        { min: [1.7, 1.2, -4.8], max: [4.0, 2.2, -4.8], layer: 1, count: 6, color: 0x9a7040 },
      ],
      dust: { count: 130, color: 0xdfe6ff },
      floor: { color: 0x4f2018, gap: 0x1c120c, tile: [2.2, 5] },
      props: () => [
        books([-6.15, 0, -2.5], 0.1, [0x5a1f1a, 0x24402f], 0.75),
        chamberstick([-6.1, 0, -0.75], { light: 6, turn: 2.4, seed: 2 }),
        inkwell([-6.25, 0, 1.75], 0.4),
        wineGlass([5.75, 0, 2.95], [LIGHTING.key.position[0] - 5.75, LIGHTING.key.position[2] - 2.95], { scale: 0.7, deep: 0x240c02, thin: 0xa85a12 }),
      ],
    },
    options,
  );

export default createStudio;
