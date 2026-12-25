// Quality tiers, and the governor that keeps the frame rate up in 'auto'.

import type { QualityLevel, QualitySetting } from '../contract';

export interface QualitySpec {
  /** Upper limit for devicePixelRatio. */
  maxPixelRatio: number;
  /** Multisampling of the main target. */
  samples: number;
  bloom: boolean;
  shadowMapSize: number;
  /** Geometry and particle budgets scale with this (0..1). */
  detail: number;
}

export const QUALITY: Record<QualityLevel, QualitySpec> = {
  low: { maxPixelRatio: 1.25, samples: 2, bloom: false, shadowMapSize: 1024, detail: 0.5 },
  medium: { maxPixelRatio: 1.75, samples: 4, bloom: true, shadowMapSize: 2048, detail: 0.8 },
  high: { maxPixelRatio: 2, samples: 4, bloom: true, shadowMapSize: 4096, detail: 1 },
};

/** First guess from what the browser says about the device. */
function initialQuality(): QualityLevel {
  if (typeof navigator === 'undefined') return 'medium';
  const cores = navigator.hardwareConcurrency || 4;
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  if (cores <= 4 && touch) return 'low';
  if (touch || cores <= 6) return 'medium';
  return 'high';
}

/** The tier a setting starts with. */
export const levelFor = (setting: QualitySetting): QualityLevel => (setting === 'auto' ? initialQuality() : setting);

const LEVELS: QualityLevel[] = ['low', 'medium', 'high'];
/** Frames per second below which the picture is made cheaper. */
const SMOOTH = 45;
/** Seconds without a verdict: the first moments compile shaders and upload textures. */
const GRACE = 1.5;
/** A frame that takes longer (s) is a return from the background, unless so many come in a row. */
const LONG = { sec: 0.25, inRow: 3 };
/** The rate to which phones and browsers cap everything when they save power. */
const POWER_SAVING = { min: 27, max: 33 };

/**
 * Watches frame times. Too slow for a while: first draw fewer pixels, then
 * drop a tier. Never climbs back up, so the picture does not flicker
 * between two states. The one exception: if half the pixels are no faster
 * and the rate is about 30, it is capped to save power. The pixels are given
 * back then, and 30 is good enough from there on.
 */
export class FrameRateGovernor {
  private elapsed = 0;
  private frames = 0;
  private skip = GRACE;
  private longInRow = 0;
  private scale = 1;
  private enough = SMOOTH;
  /** The rate that led to the first reduction in this tier. */
  private slow: number | null = null;

  constructor(
    private level: QualityLevel,
    private readonly apply: (level: QualityLevel, pixelScale: number) => void,
  ) {}

  /** Forget what was measured so far: the scene is another one. */
  restart(): void {
    this.elapsed = 0;
    this.frames = 0;
    this.skip = GRACE;
  }

  sample(dt: number): void {
    this.longInRow = dt > LONG.sec ? this.longInRow + 1 : 0;
    if (this.longInRow > 0 && this.longInRow < LONG.inRow) return;
    if (this.skip > 0) {
      this.skip -= dt;
      return;
    }
    this.elapsed += dt;
    this.frames += 1;
    if (this.elapsed < 2) return;
    const fps = this.frames / this.elapsed;
    this.elapsed = 0;
    this.frames = 0;
    if (fps >= this.enough) return;
    this.slow ??= fps;
    if (this.scale > 0.75) {
      this.scale = this.scale > 0.9 ? 0.85 : 0.7;
    } else if (fps < this.slow * 1.1 && fps >= POWER_SAVING.min && fps <= POWER_SAVING.max) {
      this.scale = 1;
      this.enough = POWER_SAVING.min;
    } else {
      const index = LEVELS.indexOf(this.level);
      if (index === 0) return;
      this.level = LEVELS[index - 1];
      this.scale = 0.9;
      this.slow = null;
    }
    this.skip = 1;
    this.apply(this.level, this.scale);
  }
}
