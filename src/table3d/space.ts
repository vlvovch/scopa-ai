// World dimensions of the 3D table. One unit is roughly 7 cm at the table;
// cards are drawn larger than life so they read well from the player's chair.
//
//   +y up, table top at y = 0
//   +z towards the player (camera), -z towards the opponent
//   +x to the right of the player

/** Card size (width : height matches the artwork, 0.6). */
export const CARD_W = 1.2;
export const CARD_H = 2.0;
/** Visual thickness of one card, and of one card in a stack. */
export const CARD_T = 0.014;
export const CARD_CORNER = 0.085;

/** Table top: a rounded rectangle centred at (0, 0, TABLE_CENTER_Z). */
export const TABLE = {
  halfW: 7.2,
  halfD: 4.7,
  corner: 1.5,
  centerZ: 0.9,
  thickness: 0.42,
} as const;

/** The opponent's chair: characters are modelled around the origin and placed here. */
export const OPPONENT_SEAT = { x: 0, y: 0, z: -4.75 } as const;

/** Rough envelope characters are built to (local to the seat, table top at y = 0). */
export const CHARACTER = {
  /** Centre of the head, and its rough radius. */
  headY: 3.75,
  headR: 1.5,
  shoulderY: 1.75,
  shoulderHalfW: 1.6,
  /** The table's far edge in front of the chest, in local z. */
  tableEdgeZ: 0.95,
  /** Resting place of the card fan: pivot (bottom centre of the cards), local. */
  fan: { x: 1.55, y: 0.55, z: 1.75 },
} as const;

/** The layer of what the lamp sees and the camera does not: simpler forms that cast the shadows. */
export const SHADOW_ONLY = 5;
