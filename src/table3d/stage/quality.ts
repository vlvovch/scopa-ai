// Quality tiers, how many pixels they draw, and the governor that keeps the
// frame rate up in 'auto'.
//
// What the player notices first is whether the cards are sharp. So pixels are
// the last thing to be saved, and never so many that the cards get hard to read.

import type { QualityLevel, QualitySetting } from '../contract';

export interface QualitySpec {
  /** Pixels drawn for one of the page's, each way, in a window of any size. */
  pixelRatio: number;
  /** A small window, on a phone, can have more: up to `pixelRatio`, as long as that makes no more than so many million pixels. */
  small: { pixelRatio: number; megapixels: number };
  /** Multisampling of the scene. */
  samples: number;
  bloom: boolean;
  shadowMapSize: number;
  /** Geometry and particle budgets scale with this (0..1). */
  detail: number;
}

export const QUALITY: Record<QualityLevel, QualitySpec> = {
  low: { pixelRatio: 1.25, small: { pixelRatio: 1.75, megapixels: 1 }, samples: 2, bloom: false, shadowMapSize: 1024, detail: 0.5 },
  medium: { pixelRatio: 1.75, small: { pixelRatio: 2.25, megapixels: 1.6 }, samples: 4, bloom: true, shadowMapSize: 2048, detail: 0.6 },
  high: { pixelRatio: 2, small: { pixelRatio: 3, megapixels: 3 }, samples: 4, bloom: true, shadowMapSize: 4096, detail: 1 },
};

/** First guess from what the browser says about the device. */
function initialQuality(): QualityLevel {
  if (typeof navigator === 'undefined') return 'medium';
  const cores = navigator.hardwareConcurrency || 4;
  // In GB, and only Chrome tells. Without it, four cores may as well be the quick ones of an iPhone
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  if (touch && cores <= 4 && memory <= 4) return 'low';
  if (touch || cores <= 6) return 'medium';
  return 'high';
}

/** The tier a setting starts with. */
export const levelFor = (setting: QualitySetting): QualityLevel => (setting === 'auto' ? initialQuality() : setting);

// -- pixels -----------------------------------------------------------------

/** What 'auto' does without, on a device that is too slow for its tier. */
export interface Saving {
  /** Glow, half of the multisampling, the finer shadows, some of the layers of hair: hardly anybody sees that. */
  extras: boolean;
  /** 1: fewer pixels, but cards that are still sharp; 2: the fewest they can be read with, and no hair. */
  pixels: 0 | 1 | 2;
}

export const NOTHING: Saving = { extras: false, pixels: 0 };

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

/**
 * The tier of the opponent's hair. To lose his fur before the player's eyes is
 * no small thing, and to get it back as odd. So it goes with the last step
 * only: that is taken on a device that is really slow and has gained a lot from
 * fewer pixels, and is hardly ever taken back.
 */
export function hairLevel(level: QualityLevel, { extras, pixels }: Saving): QualityLevel {
  if (pixels === 2) return 'low';
  return extras && level === 'high' ? 'medium' : level;
}

// -- the governor -----------------------------------------------------------

/**
 * What is given up one after the other, and the rate (frames per second)
 * below which that is worth it. For anything the player sees the rate has to
 * be really low: thirty sharp pictures a second are better than fifty blurred ones.
 */
const STEPS: readonly { below: number; save: Partial<Saving> }[] = [
  { below: 45, save: { extras: true } },
  { below: 33, save: { pixels: 1 } },
  { below: 27, save: { pixels: 2 } },
];
/** A step has to make the picture this much faster, or it is taken back: something else is slow then. */
const WORTH = 1.12;
/** The fewest pixels only if fewer pixels have been this much faster before. */
const PIXELS_COUNT = 1.25;
/** Seconds without a verdict: when a scene is up and the cards are dealt, and after a step. */
const GRACE = { scene: 3, step: 1 };
/** A verdict takes this long (s). */
const WATCH = 4;
/** The slowest frames do not count, this share of them: a hitch is not a slow device. */
const HITCHES = 0.1;
/** A frame that takes longer (s) is a return from the background, unless so many come in a row. */
const LONG = { sec: 0.25, inRow: 3 };
/**
 * After so many verdicts in a row at this rate the last saving is given up,
 * to see if it is still needed: perhaps only the start was slow. That is
 * tried so many times.
 */
const SMOOTH = { rate: 57, inRow: 6, tries: 2 };

/** A step that was taken: which of STEPS, and what was saved before it. */
interface Taken {
  index: number;
  saving: Saving;
}

/**
 * Watches frame times, and tries one step after the other while the picture is
 * too slow. A step that does not help is taken back and not tried again; what
 * helped stays, until the picture has been smooth for a while: then the full one
 * gets another chance. So there are a few changes at most, and then the picture
 * stays as it is, also if it is slow: a phone that shows 30 pictures a second to
 * save power, or whose processor is too slow, gets them sharp.
 */
export class FrameRateGovernor {
  private frames: number[] = [];
  private elapsed = 0;
  private skip = GRACE.scene;
  private longInRow = 0;
  private saving = NOTHING;
  private next = 0;
  /** A step that has yet to prove its worth: the rate before it, and what was saved then. */
  private trial: (Taken & { rate: number }) | null = null;
  /** Those that have. */
  private readonly taken: Taken[] = [];
  /** One of those, given up to see if it is still needed. */
  private without: { step: Taken; saving: Saving } | null = null;
  private smooth = 0;
  private tries = SMOOTH.tries;
  private pixelsCount = false;

  /** `apply` returns whether there is less to draw with that saving. */
  constructor(private readonly apply: (saving: Saving) => boolean) {}

  /** Forget what was measured so far: the scene is another one. */
  restart(): void {
    // A step without a verdict must not stay for good
    if (this.trial) this.undo(this.trial);
    this.trial = null;
    this.without = null;
    this.wait(GRACE.scene);
  }

  /** Back to how it was before that step, which can be tried again. */
  private undo({ index, saving }: Taken): void {
    this.next = index;
    this.saving = saving;
    this.apply(saving);
  }

  private wait(seconds: number): void {
    this.frames.length = 0;
    this.elapsed = 0;
    this.smooth = 0;
    this.skip = seconds;
  }

  sample(dt: number): void {
    this.longInRow = dt > LONG.sec ? this.longInRow + 1 : 0;
    if (this.longInRow > 0 && this.longInRow < LONG.inRow) return;
    if (this.skip > 0) {
      this.skip -= dt;
      return;
    }
    this.elapsed += dt;
    this.frames.push(dt);
    if (this.elapsed < WATCH) return;
    this.judge(this.rate());
  }

  private rate(): number {
    const frames = this.frames.sort((a, b) => a - b);
    const counted = frames.slice(0, frames.length - Math.floor(frames.length * HITCHES));
    this.frames = [];
    this.elapsed = 0;
    return counted.length / counted.reduce((sum, dt) => sum + dt, 0);
  }

  private judge(rate: number): void {
    const { trial, without } = this;
    if (without) {
      this.without = null;
      if (rate < STEPS[without.step.index].below) return this.retake(without);
    }
    if (trial) {
      this.trial = null;
      const gain = rate / trial.rate;
      if (gain < WORTH) {
        this.saving = trial.saving;
        this.apply(this.saving);
        return this.wait(GRACE.step);
      }
      this.pixelsCount = this.saving.pixels > trial.saving.pixels && gain >= PIXELS_COUNT;
      this.taken.push(trial);
    }
    if (this.isSmooth(rate)) return this.giveUp();
    while (this.next < STEPS.length && rate < STEPS[this.next].below) {
      const index = this.next++;
      const { save } = STEPS[index];
      if (save.pixels === 2 && !this.pixelsCount) continue;
      const before = this.saving;
      const saving = { ...before, ...save };
      if (!this.apply(saving)) continue;
      this.saving = saving;
      this.trial = { index, rate, saving: before };
      return this.wait(GRACE.step);
    }
  }

  /** Has it been smooth for so long that the last step may not be needed any more? */
  private isSmooth(rate: number): boolean {
    this.smooth = rate >= SMOOTH.rate ? this.smooth + 1 : 0;
    return this.smooth >= SMOOTH.inRow && this.taken.length > 0 && this.tries > 0;
  }

  private giveUp(): void {
    this.tries -= 1;
    const step = this.taken.pop()!;
    this.without = { step, saving: this.saving };
    this.undo(step);
    this.wait(GRACE.step);
  }

  /** It is needed after all, and there is no need to ask again. */
  private retake({ step, saving }: { step: Taken; saving: Saving }): void {
    this.tries = 0;
    this.taken.push(step);
    this.next = step.index + 1;
    this.saving = saving;
    this.apply(saving);
    this.wait(GRACE.step);
  }
}
