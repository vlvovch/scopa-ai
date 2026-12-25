// What La Maschera is dressed in.

import { SURFACES } from '../sculpt/materials';
import type { Surface } from '../sculpt/sdf';

type Cloth = Partial<Surface> & { color: number };

/** Papier-mache under many coats of chalk, burnished with wax. */
export const PAPIER: Cloth = { ...SURFACES.clay, color: 0xddd0b8, roughness: 0.72, scatter: 0.35 };
export const GOLD: Cloth = { ...SURFACES.brass, color: 0xd9a441, roughness: 0.34 };
/** Black cloth is never black: without some colour of its own its folds would not show. */
export const SILK: Cloth = { ...SURFACES.silk, color: 0x241f2d, roughness: 0.62, fuzz: 0.5, weave: 0.15 };
export const FELT: Cloth = { ...SURFACES.felt, color: 0x201c28, felt: 0.7, fuzz: 0.45 };
export const MIDNIGHT: Cloth = { ...SURFACES.silk, color: 0x1d2c68, roughness: 0.8, fuzz: 0.45, weave: 0.07 };
export const LINING: Cloth = { ...SURFACES.silk, color: 0x6e1825, roughness: 0.7, fuzz: 0.2, weave: 0.1 };
export const VELVET: Cloth = { ...SURFACES.felt, color: 0x5e1622, felt: 0.35, fuzz: 0.95 };
export const LACE: Cloth = { ...SURFACES.cloth, color: 0xd8cebb, roughness: 0.85, fuzz: 0.15, weave: 0.25, scatter: 0.3 };
/** No whiter than this: raised to the brow it is close under the lamp, and would glow. */
export const KID: Cloth = { ...SURFACES.leather, color: 0xd2c8b5, roughness: 0.7, fuzz: 0.04, scatter: 0.2 };
export const RUBY: Cloth = { ...SURFACES.ceramic, color: 0xa30f24, roughness: 0.05, scatter: 0.7 };
/** The face behind the mask is only there to blink. */
export const SHADOW: Cloth = { ...SURFACES.skin, color: 0x2a1a15 };
