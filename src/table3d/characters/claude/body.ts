// Claude below the head: ivory shells with a satin gloss over warm graphite,
// divided by hairlines of copper; terracotta where he touches things, and an
// ember in the chest. The proportions are the common ones (android/plan.ts).

import type { AndroidLook } from '../android/bodyLook';
import type { InnerLightLook, SeamLook } from '../android/light';

export const IVORY = { color: 0xd3c3aa, roughness: 0.36, scatter: 0.25 };
export const GRAPHITE = { color: 0x3b332e, roughness: 0.4, metal: 0.45 };
export const COPPER = { color: 0xc07a50, roughness: 0.3, metal: 1 };
export const TERRACOTTA = { color: 0xb4573a, roughness: 0.62, scatter: 0.35 };
/** The same, glazed: shells. */
const CLAY = { color: 0x94452d, roughness: 0.4, scatter: 0.25 };

export const BODY: AndroidLook = {
  shell: IVORY,
  joint: GRAPHITE,
  trim: COPPER,
  spine: { color: 0x6a5a50, roughness: 0.34, metal: 0.85 },
  pad: TERRACOTTA,
  cables: [
    { color: 0x9c4a30, roughness: 0.45, scatter: 0.1 },
    { color: 0x3a312c, roughness: 0.5 },
    { color: 0x9c4a30, roughness: 0.45, scatter: 0.1 },
  ],
  inlay: CLAY,
  trunk: { flank: { surface: { ...GRAPHITE, roughness: 0.55 }, line: [[0.66, 1.12], [0.57, 0.5]] } },
  core: { y: 1.34, size: [0.15, 0.15], hot: 0xffd08a },
};

export const SEAMS: SeamLook = { color: 0x9a5a38, metal: 0.9, roughness: 0.38 };

/** The ember. */
export const LIGHT: InnerLightLook = { color: 0xff7a35 };
