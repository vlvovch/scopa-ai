// The piazza: the square of a small town on the evening of a feast. The sun
// has just gone behind the houses, the lanterns and the carousel are lit.

import { QUALITY } from '../stage/quality';
import type { VenueFactory } from './Venue';
import type { LightingRecipe } from './lighting';
import { buildVenue, type Prop } from './kit/VenueScene';
import { festoon } from './kit/festoon';
import { soapBubbles } from './piazzaBubbles';
import { carnivalMask, confetti, gelato, paperLantern, peanuts, spritz } from './piazzaProps';
import { piazzaSet } from './piazzaSet';
import { PIAZZA_EYE, PIAZZA_RINGS, PIAZZA_STRINGS } from './piazzaStrings';

/** How fast the lights sway, breathe and go round: unhurried, for they are right behind the opponent. */
const PACE = 0.6;

const PLANES = [-30, -18];
const BLUR = 0.0105;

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
    { color: 0xb494ff, intensity: 720, position: [7.5, -0.4, -14], target: [0, 3.4, -4.9], angle: 19, penumbra: 0.6, accent: 0.12 },
    { color: 0xffb45e, intensity: 1000, position: [-7.5, -0.4, -14], target: [0, 3.4, -4.9], angle: 19, penumbra: 0.6, accent: 0.1 },
    { color: 0xd0b4ff, intensity: 620, position: [0, 14, -7.4], target: [0, 4.5, -5.6], angle: 10, penumbra: 0.7 },
  ],
  ambient: { sky: 0x94809c, ground: 0x4a2c22, intensity: 0.35 },
  environment: {
    zenith: 0x33264a,
    horizon: 0x70422f,
    floor: 0x1c0f0a,
    intensity: 0.42,
    cards: [
      { at: [-9, 11, 6], size: [4, 4], color: 0xffe6c4, intensity: 18 },
      { at: [13, 6, 5], size: [5, 9], color: 0xc89ad8, intensity: 2 },
      { at: [-14, 3, -8], size: [6, 2.5], color: 0xff9a50, intensity: 5 },
      { at: [-4, 6.5, -12], size: [0.9, 0.9], color: 0xffd9a0, intensity: 16 },
      { at: [3.5, 5.5, -13], size: [1, 1], color: 0xffd9a0, intensity: 16 },
      { at: [5, 6, 15], size: [6, 4], color: 0xffd0a0, intensity: 2 },
    ],
  },
};

const slowly = (prop: Prop): Prop => ({ ...prop, update: (time, flash) => prop.update?.(time * PACE, flash) });

const createPiazza: VenueFactory = (options) =>
  buildVenue(
    {
      id: 'piazza',
      lighting: LIGHTING,
      set: piazzaSet,
      planes: PLANES,
      blur: BLUR,
      setAmbience: 0.35,
      flashGain: 0.1,
      glints: [],
      dust: { count: 0, color: 0xffffff },
      floor: { color: 0x6d4a44, gap: 0x38242c, tile: [1.6, 1.3] },
      props: ({ quality }) => [
        slowly(festoon({ strings: PIAZZA_STRINGS, rings: PIAZZA_RINGS, eye: PIAZZA_EYE, layer: 0, plane: PLANES[0], blur: BLUR })),
        soapBubbles(Math.round(12 * QUALITY[quality].detail)),
        spritz([-6.25, 0, -2.35], [LIGHTING.key.position[0] + 6.25, LIGHTING.key.position[2] + 2.35]),
        paperLantern([-6.4, 0, -0.95], { scale: 0.88 }),
        peanuts([-6.35, 0, 1.1], 0.3, 0.92),
        gelato([6.15, 0, 2.15], -0.5),
        carnivalMask([6.22, 0, 3.25], -0.35, 0.6),
        confetti([[-6.7, -2.2, -5.75, 2.1], [5.75, 1.5, 6.7, 4.4]], 22),
      ],
    },
    options,
  );

export default createPiazza;
