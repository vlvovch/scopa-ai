// The osteria: a brick-vaulted wine bar in the evening. Lamps and candles
// inside, the blue hour outside the window.

import type { VenueFactory } from './Venue';
import type { LightingRecipe } from './lighting';
import { buildVenue } from './kit/VenueScene';
import { candle, espresso, olives, wineGlass } from './kit/props';
import { osteriaSet } from './osteriaSet';

const LIGHTING: LightingRecipe = {
  key: {
    color: 0xfff0dc,
    intensity: 550,
    position: [-3.8, 15, 3.6],
    target: [0, 0.6, 0.4],
    angle: 66,
    penumbra: 0.7,
    softness: 0.14,
  },
  fill: { color: 0xfff0e2, intensity: 0.95, position: [2.5, 9, 14] },
  rims: [
    // Just below the table top: they outline the opponent and never touch the cards.
    { color: 0x7fa6ff, intensity: 1100, position: [7.5, -0.4, -14], target: [0, 3.4, -4.9], angle: 19, penumbra: 0.6, accent: 0.12 },
    { color: 0xffa862, intensity: 640, position: [-7.5, -0.4, -14], target: [0, 3.4, -4.9], angle: 19, penumbra: 0.6, accent: 0.2 },
    { color: 0xb8ccff, intensity: 520, position: [0, 14, -7.4], target: [0, 4.5, -5.6], angle: 10, penumbra: 0.7 },
  ],
  ambient: { sky: 0x8a7a70, ground: 0x3a2416, intensity: 0.35 },
  environment: {
    zenith: 0x2a1a10,
    horizon: 0x4a2c18,
    floor: 0x120a06,
    intensity: 0.42,
    cards: [
      { at: [-9, 11, 6], size: [4, 4], color: 0xffe6c4, intensity: 18 },
      { at: [13, 6, 5], size: [5, 9], color: 0x86a8e8, intensity: 2.2 },
      { at: [-14, 3, -8], size: [3, 3], color: 0xffa050, intensity: 8 },
      { at: [-4, 6.5, -12], size: [0.9, 0.9], color: 0xffd9a0, intensity: 16 },
      { at: [3.5, 5.5, -13], size: [1, 1], color: 0xffd9a0, intensity: 16 },
      { at: [5, 6, 15], size: [6, 4], color: 0xffd0a0, intensity: 2 },
    ],
  },
};

const createOsteria: VenueFactory = (options) =>
  buildVenue(
    {
      id: 'osteria',
      lighting: LIGHTING,
      set: osteriaSet,
      planes: [-27, -18],
      blur: 0.014,
      setAmbience: 0.35,
      glints: [
        { min: [-3.4, 1.3, -4.85], max: [-1.8, 2.2, -4.85], layer: 1, count: 12, color: 0xffcf90 },
        { min: [-2.1, 1.0, -10], max: [-0.7, 1.9, -10], layer: 0, count: 5, color: 0xffb870 },
      ],
      dust: { count: 130, color: 0xffd9a8 },
      floor: { color: 0x6b3a22, gap: 0x2c160c, tile: [2.6, 2.6] },
      props: () => [
        wineGlass([-4.95, 0, -2.45], [LIGHTING.key.position[0] + 4.95, LIGHTING.key.position[2] + 2.45]),
        candle([-6.05, 0, -1.35], { light: 6 }),
        olives([-6.2, 0, 1.75], 0.74),
        espresso([5.75, 0, 3.1], -0.7, 0.92),
      ],
    },
    options,
  );

export default createOsteria;
