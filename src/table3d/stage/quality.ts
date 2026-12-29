// Quality tiers, how many pixels they draw, and what can be saved on a slow
// device. When that is done is up to the governor (Governor.ts).
//
// What the player notices first is whether the cards are sharp. So pixels are
// the last thing to be saved, and never so many that the cards get hard to read.

import type { Trim } from '../characters/sculpt/simplify';
import type { QualityLevel, QualitySetting } from '../contract';
import type { GlowKind } from './Glow';
import { isOpen, known } from './aptitude';

/**
 * How much is done for the light on each pixel (venues/simplerLight.ts). `less`: without
 * what hardly anybody sees, the lamps behind the opponent on all that is not him, the
 * finest steps at the edge of a shadow, the sheen of the cloth. `least`: what a lamp
 * does comes from a short formula besides, and bright edges are duller.
 */
export type Light = 'full' | 'less' | 'least';

export interface QualitySpec {
  /** Pixels drawn for one of the page's, each way, in a window of any size. */
  pixelRatio: number;
  /** A small window, on a phone, can have more: up to `pixelRatio`, as long as that makes no more than so many million pixels. */
  small: { pixelRatio: number; megapixels: number };
  /** Multisampling of the scene. */
  samples: number;
  /** The glow around bright spots (Glow.ts). */
  bloom: GlowKind | null;
  /** Share of the work that goes with what can be done without first (Saving.extras): measured on an M4. */
  extras: number;
  /** Light in four bytes for a pixel instead of eight. */
  packed: boolean;
  shadowMapSize: number;
  light: Light;
  /** Geometry and particle budgets scale with this (0..1). */
  detail: number;
  /** Triangles that say nothing are left out: of the figures by so much (characters/sculpt/simplify.ts), of cards and Esperto's tubes from the start. */
  trim: Trim | null;
}

export const QUALITY: Record<QualityLevel, QualitySpec> = {
  low: { pixelRatio: 1.25, small: { pixelRatio: 1.75, megapixels: 1 }, samples: 2, bloom: null, extras: 0, packed: true, shadowMapSize: 1024, light: 'least', detail: 0.5, trim: { error: 0.006, shadow: 0.012 } },
  medium: { pixelRatio: 1.75, small: { pixelRatio: 2.25, megapixels: 1.6 }, samples: 2, bloom: 'plain', extras: 0.1, packed: true, shadowMapSize: 1024, light: 'less', detail: 0.6, trim: { error: 0.0047, shadow: 0.012 } },
  high: { pixelRatio: 2, small: { pixelRatio: 3, megapixels: 3 }, samples: 4, bloom: 'fine', extras: 0.2, packed: false, shadowMapSize: 4096, light: 'full', detail: 1, trim: null },
};

const isTouched = (): boolean => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** The best that can be expected, from what the browser says about the device. */
function likelyBest(): QualityLevel {
  if (typeof navigator === 'undefined') return 'medium';
  const cores = navigator.hardwareConcurrency || 4;
  // In GB, and only Chrome tells. Without it, four cores may as well be the quick ones of an iPhone
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const touch = isTouched();
  if (touch && cores <= 4 && memory <= 4) return 'low';
  if (touch || cores <= 6) return 'medium';
  return 'high';
}

/** Phones and tablets are made with chips of every kind, and only a quick one can draw medium. */
const isUnclear = (): boolean => isTouched() && likelyBest() === 'medium';

/**
 * A quick one has a second table made in no time once it has shown that; a slow one
 * shall not have to make two. Most of Apple's are quick.
 */
function bestForDevice(): QualityLevel {
  if (!isUnclear()) return likelyBest();
  return known()?.level ?? (navigator.vendor?.startsWith('Apple') ? 'medium' : 'low');
}

/** The tier a setting starts with. */
export const levelFor = (setting: QualitySetting): QualityLevel => (setting === 'auto' ? bestForDevice() : setting);

/** Whether the first table is to show if the device can do medium. A computer is not asked: there low would be seen, on a screen of that size. */
export const isInDoubt = (): boolean => isUnclear() && isOpen();

// -- pixels -----------------------------------------------------------------

/** What is done without on a device that is too slow (Governor). */
export interface Saving {
  /** The glow, and at the highest tier half of the multisampling, the finer shadows and some of the layers of hair: hardly anybody sees that. Only 'auto' gives it up. */
  extras: boolean;
  /** 1: fewer pixels, but cards that are still sharp; 2: the fewest they can be read with. */
  pixels: 0 | 1 | 2;
  /** All of the hair. Only 'auto' gives it up. */
  hair: boolean;
  /** Half of the gold dust. */
  sparks: boolean;
  /** No more than so many pictures a second are asked for. */
  most: number;
}

export const NOTHING: Saving = { extras: false, pixels: 0, hair: false, sparks: false, most: Infinity };

/**
 * How few pixels will do: a share of what the screen has (or the picture looks
 * soft beside the texts of the page), and so many millions (or a card has too
 * few of them). On an upright phone with 2.6 pixels to one of the page's that
 * is 1.8 and 1.5.
 */
const FEWEST = { 1: { share: 0.7, megapixels: 1 }, 2: { share: 0.57, megapixels: 0.67 } } as const;
/** Screens finer than this are finer than the eye. */
const FINE_ENOUGH = 3;
/** The canvas has the screen's own pixels, but no more than so many million, or as many as are drawn. */
const SHOWN_MEGAPIXELS = 9;

/** The ratio with which so many million pixels fill a window of this size (in the page's pixels). */
const ratioOf = (megapixels: number, width: number, height: number) => Math.sqrt((megapixels * 1e6) / (width * height));

export interface PixelRatios {
  /** Of the scene. */
  drawn: number;
  /** Of the canvas: if it is higher, the picture is enlarged (enlarge.ts). */
  shown: number;
}

/** Pixels for one of the page's, each way, in a window of this size on a screen that has `device`. */
export function pixelRatios(level: QualityLevel, saving: Saving, width: number, height: number, device: number): PixelRatios {
  const { pixelRatio, small } = QUALITY[level];
  let drawn = Math.min(device, Math.max(pixelRatio, Math.min(small.pixelRatio, ratioOf(small.megapixels, width, height))));
  if (saving.pixels > 0) {
    const { share, megapixels } = FEWEST[saving.pixels as 1 | 2];
    drawn = Math.min(drawn, Math.max(share * Math.min(device, FINE_ENOUGH), ratioOf(megapixels, width, height)));
  }
  return { drawn, shown: Math.min(device, Math.max(drawn, ratioOf(SHOWN_MEGAPIXELS, width, height))) };
}

/** How much hair an opponent has: that of a tier, or none at all. */
export type HairLevel = QualityLevel | 'none';

/**
 * The tier of the opponent's hair. To lose his fur before the player's eyes is
 * no small thing, and to get it back as odd. So all of it goes with the last step
 * only, on a device that is really slow, and hardly ever comes back.
 */
export function hairLevel(level: QualityLevel, { extras, hair }: Saving): HairLevel {
  if (hair) return 'none';
  return extras && level === 'high' ? 'medium' : level;
}
