// What La Maschera is dressed in.

import { SURFACES } from '../sculpt/materials';
import type { Surface } from '../sculpt/sdf';

type Material = Partial<Surface> & { color: number };

export const SKIN: Material = { ...SURFACES.skin, color: 0xe5a47c, roughness: 0.71, scatter: 0.51 };
export const HAIR: Material = { color: 0x472024, roughness: 0.49, fuzz: 0.41, felt: 0.24 };
export const ENAMEL: Material = { ...SURFACES.ceramic, color: 0x077580, roughness: 0.32, metal: 0.23, scatter: 0.1 };
export const GOLD: Material = { ...SURFACES.brass, color: 0xe4ac5d, roughness: 0.39 };
export const GILT: Material = { ...GOLD, color: 0xe6b760, metal: 0.76 };
export const SILK: Material = { ...SURFACES.silk, color: 0x2b3d61, roughness: 0.62, fuzz: 0.5, weave: 0.15 };
export const FELT: Material = { ...SURFACES.felt, color: 0x172742, felt: 0.7, fuzz: 0.45 };
export const MIDNIGHT: Material = { ...SURFACES.silk, color: 0x164662, roughness: 0.8, fuzz: 0.45, weave: 0.07 };
export const LINING: Material = { ...SURFACES.silk, color: 0x93273b, roughness: 0.7, fuzz: 0.2, weave: 0.1 };
export const VELVET: Material = { ...SURFACES.felt, color: 0x852037, felt: 0.35, fuzz: 0.95 };
export const LACE: Material = { ...SURFACES.cloth, color: 0xd8cebb, roughness: 0.85, fuzz: 0.15, weave: 0.25, scatter: 0.3 };
/** No whiter than this: raised to the brow it is close under the lamp, and would glow. */
export const KID: Material = { ...SURFACES.leather, color: 0xd2c8b5, roughness: 0.7, fuzz: 0.04, scatter: 0.2 };
export const RUBY: Material = { ...SURFACES.ceramic, color: 0xa30f24, roughness: 0.05, scatter: 0.7 };
