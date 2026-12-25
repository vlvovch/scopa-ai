// The terrace: high above the sea on the Amalfi coast, just after sunset. The
// moon has risen in the pink band over the water, the village lights are on.

import type { VenueFactory } from './Venue';
import type { LightingRecipe } from './lighting';
import { buildVenue } from './kit/VenueScene';
import { festoon } from './kit/festoon';
import { fireflies, glitter } from './terrazzaLife';
import { lantern, lemonBowl, limoncello, scallop } from './terrazzaProps';
import { terrazzaSet } from './terrazzaSet';
import { TERRAZZA_EYE, TERRAZZA_STRINGS } from './terrazzaView';

const PLANES = [-30, -18];
const BLUR = 0.0088;

const LIGHTING: LightingRecipe = {
  key: {
    // a touch warmer than indoors: the blue sky in the environment map cools the cards
    color: 0xffefd4,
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
    // Amber from the village, moonlight from the other side: both stand out against a blue sky.
    { color: 0xffa04e, intensity: 1300, position: [7.5, -0.4, -14], target: [0, 3.4, -4.9], angle: 19, penumbra: 0.6, accent: 0.08 },
    { color: 0xffe2c4, intensity: 1000, position: [-7.5, -0.4, -14], target: [0, 3.4, -4.9], angle: 19, penumbra: 0.6, accent: 0.06 },
    { color: 0xffc896, intensity: 760, position: [0, 14, -7.4], target: [0, 4.5, -5.6], angle: 10, penumbra: 0.7 },
  ],
  ambient: { sky: 0x7d86b0, ground: 0x4a2c26, intensity: 0.35 },
  environment: {
    zenith: 0x1f3768,
    horizon: 0x9a6a6c,
    floor: 0x14161f,
    intensity: 0.42,
    cards: [
      { at: [-9, 11, 6], size: [4, 4], color: 0xffe6c4, intensity: 18 },
      { at: [13, 6, 5], size: [5, 9], color: 0x86a8e8, intensity: 2.2 },
      { at: [-14, 3, -8], size: [9, 3], color: 0xffa478, intensity: 3 },
      { at: [5, 6, 15], size: [6, 4], color: 0xffd0a0, intensity: 2 },
      // the string of bulbs that goes on over the viewer's head
      ...[-7, -4.4, -1.6, 1.6, 4.4, 7].map((x) => ({ at: [x, 7.4 + x * x * 0.035, 11] as const, size: [0.55, 0.55] as const, color: 0xffc070, intensity: 16 })),
    ],
  },
};

const createTerrazza: VenueFactory = (options) =>
  buildVenue(
    {
      id: 'terrazza',
      lighting: LIGHTING,
      set: terrazzaSet,
      planes: PLANES,
      blur: BLUR,
      setAmbience: 0.35,
      glints: [],
      dust: { count: 0, color: 0xffffff },
      floor: { color: 0x6a5f74, gap: 0x3a3350, tile: [3, 3] },
      props: ({ renderer }) => [
        festoon({ strings: TERRAZZA_STRINGS, eye: TERRAZZA_EYE, layer: 0, plane: PLANES[1], blur: BLUR * 1.3 }),
        glitter(150, PLANES[0], BLUR),
        fireflies(14),
        lantern([-6.3, 0, -1.95], { turn: 0.24, light: 6 }),
        lemonBowl(renderer, [-6.4, 0, 0.55], 0.4),
        limoncello(renderer, [6.28, 0, 2.85], 0.35, [LIGHTING.key.position[0] - 6.28, LIGHTING.key.position[2] - 2.85]),
        scallop([6.3, 0, 1.8], 0.5, 0.52),
      ],
    },
    options,
  );

export default createTerrazza;
