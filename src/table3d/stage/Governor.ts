// Decides how many pictures a second are drawn, and what is done without, on a
// device that cannot keep up: because its chip is slow, or because a long match
// has made it hot and its system slows it down.
//
// Two things are asked of a rate. It is an even share of the screen's (Pacer),
// and the chip can do more, so that it rests in every picture: a phone that
// draws as fast as it can stutters at every scopa, and is hot after some
// minutes. How much a chip can do shows only when it is asked for all of it. So
// that is done for two seconds, when a match begins and after each step. After
// that the rate is kept, and only pictures that come late say that something has
// changed.

import type { Moment } from './moment';
import type { Pacer } from './Pacer';
import { NOTHING, type Saving } from './quality';

export interface Drawing {
  /** Draws with that saving from now on. */
  save(saving: Saving): void;
  /** How many pixels are drawn with it, in any unit. */
  pixels(saving: Saving): number;
  /** Draws every picture so many times over from now on, 1 as ever: nobody sees that, but the chip has as much more to do. */
  strain(times: number): void;
}

/**
 * A chip that can do `fine` times what is asked of it has some rest: for that
 * pixels or glow are given up. If the next rate would be below SMOOTH, where
 * everybody sees single pictures, `least` is enough to stay above it.
 */
const REST = { fine: 1.2, least: 1.08 };
const SMOOTH = 38;
/**
 * Up to so many pictures a second the sharpness is worth more than the rest:
 * enough if they come in time. And 27 that are not quite even look better than 20
 * that are: a lower rate only if hardly more would come anyway.
 */
const FEW = { rate: 31.5, rest: 1.03, more: 1.2 };
/** Who shows this share of the screen's pictures shows all of them, and may be able to do more. */
const ALL = 0.95;
/** Less than now, for the pacer. */
const LOWER = 0.95;
/** A step has to make the picture this much faster, or it is taken back: something else is slow then. */
const WORTH = 1.1;
/** Pixels are about this share of the work. If it cannot be enough to draw fewer, that is not tried. */
const PIXELS = 0.7;
/** And so much of it goes with the extras, and with the hair. */
const SHARE = { extras: 0.2, hair: 0.08 };
/** The pixels come back with a lower rate if the chip can do so many times what is asked of it then. */
const ROOM = 1.35;
/** Nothing is given back unless there is so much more room than is needed: it might have to go again. */
const SURE = 1.15;
/**
 * Only the start was slow if the device can now do so many times what it could
 * then; and no step alone makes it quicker than `step`. For such a one `sure`
 * times what is needed will do: it cannot have been slow for want of a little.
 */
const RECOVERED = { by: 1.25, step: 1.5, sure: 1.05 };

/** Seconds that do not count: while a match gets going, after a step, before the chip is watched (it takes a moment to run at full speed). */
const GRACE = { scene: 3, step: 1, lead: 0.5 };
/** Seconds of drawing all it can, and of watching whether pictures come late. */
const SOUND = 2;
const WATCH = 3;
/**
 * Drawing with a strain. It begins when the table has been still for `lull`
 * seconds: longer than a bot takes to think, and who has thought for so long
 * will go on for a while. If that does not come for `patience` seconds, as when
 * two bots play, `little` is enough. Seconds until it counts and until it is
 * over; if something moves before that it goes on at the next such moment, but not
 * more than so many `times`.
 */
const STRAIN = { lull: 1.1, patience: 30, little: 0.3, lead: 0.3, sec: 1, times: 12 };
/** Fewer gaps than that say nothing; `slow`: except that it is hopeless. */
const ENOUGH = { gaps: 10, slow: 6 };
/** Late is a device if this share of the pictures comes late, twice in a row. Single hitches are none. */
const LATE = 0.12;
/** A gap so many times as long as the middle one is a hitch, and says nothing about the rate. */
const HITCH = 2.5;
/** The screen is another one, or has another rate, if that differs by more than this share. */
const ANOTHER_SCREEN = 0.1;
/** A gap that takes longer (s) is a return from the background, unless so many come in a row. After a longer one the device has cooled down. */
const LONG = { sec: 0.25, inRow: 3, cool: 60 };
/**
 * After so many seconds without trouble it is asked if something can be given
 * back: soon if only the start of the first match was slow. Who gets slow later
 * is warm, and what it does without keeps it cool. So then it takes minutes, each
 * time twice as many, and `again` times as many if that has only made it warm
 * again.
 */
const PAUSE = { start: 60, soon: 30, warm: 300, again: 4 };
/** From a rate below this one the way back is asked for sooner, after so many seconds: something else may have kept the device busy. */
const LOWEST = { rate: 25, pause: 60 };

type Part = 'extras' | 'pixels' | 'hair';

/** How to take a step back, and how much faster it has made the picture. */
interface Step {
  undo: Partial<Saving>;
  gain: number;
}

export class Governor {
  private saving = NOTHING;
  private taken: Step[] = [];
  /** What has not made the picture faster: it is not slow because of that. */
  private readonly useless = new Set<Part>();
  /** The step that has yet to prove its worth, the rate before it, and how much faster it can make the picture at most. */
  private trial: { part: Part; undo: Partial<Saving>; rate: number; most: number } | null = null;
  /** The chip is drawing so many times what is seen, to show whether it could do without saving. */
  private strained = 1;
  /** So many times more that may be tried, as soon as the table is still; and for how long it has been. */
  private tries = 0;
  private lull = 0;
  /** The gaps from the tries that were broken off. */
  private heard: number[] = [];
  /** What was saved when everything was given back for a moment, to see if only the start was slow. */
  private before: { saving: Saving; taken: Step[] } | null = null;
  /** Pictures a second it can have been able to do with what is saved now, when it was too slow. */
  private could = 0;
  private gaveBack = false;

  private sounding = true;
  private skip = GRACE.scene;
  private gaps: number[] = [];
  private elapsed = 0;
  private late = 0;
  private festive = 0;
  private lateInRow = 0;
  private longInRow = 0;
  private age = 0;
  /** Seconds since something was changed or asked for. */
  private quiet = 0;
  private pause = PAUSE.soon;
  /** Pictures a second of the screen that the gaps are of. */
  private screen = 0;

  /** `may`: whether the extras and the hair may go. Otherwise what is shown stays, and only sharpness, rate and dust give way. */
  constructor(private readonly drawing: Drawing, private readonly pacer: Pacer, private readonly may: { extras: boolean; hair: boolean }) {}

  /** The scene is another one. What the device can do without is known already. */
  restart(): void {
    // A step without a verdict must not stay for good
    if (this.trial) this.save(this.trial.undo);
    else if (this.before) this.takeAgain();
    this.trial = this.before = null;
    this.tries = 0;
    this.relax();
    this.sound(GRACE.scene);
  }

  /** The table was put away for so many seconds. */
  rested(sec: number): void {
    if (sec > LONG.cool) this.quiet = Math.max(this.quiet, this.pause);
  }

  /**
   * Whether the device can do with what it was given: not if it needs the fewest pixels
   * there are, or so few pictures that everybody sees single ones. Null as long as
   * that cannot be said, because it is just being found out, or perhaps only the start was slow.
   */
  get keepsUp(): boolean | null {
    if (this.age < PAUSE.start || this.trial || this.before || this.tries > 0) return null;
    const { pixels, most } = this.saving, { pacer } = this;
    // A screen that shows only 30 to save power is no slow chip
    return pixels < 2 && pacer.rateFor(most) >= Math.min(SMOOTH, pacer.rateFor(NOTHING.most));
  }

  /** Seconds since the last picture. */
  sample(dt: number, moment: Moment = 'still'): void {
    const festive = moment === 'festive';
    this.longInRow = dt > LONG.sec ? this.longInRow + 1 : 0;
    if (this.longInRow > 0 && this.longInRow < LONG.inRow) return this.rested(dt);
    this.age += dt;
    this.quiet += dt;
    // A phone may show 60 a second as long as nobody touches it, and 90 or 120 when somebody does: that says nothing about its chip
    const { screen } = this.pacer;
    if (Math.abs(screen / this.screen - 1) > ANOTHER_SCREEN) {
      this.screen = screen;
      this.lateInRow = 0;
      // It must not draw all it can for longer because of that: a little will do for an answer
      const { elapsed } = this;
      this.clear();
      if (this.sounding) this.elapsed = elapsed;
      // Before this one pictures were left out, to see how quick the screen is: that is not the chip's fault
      return;
    }
    this.lull = moment === 'still' ? this.lull + dt : 0;
    if (this.strained > 1 && this.lull === 0) this.putOff();
    // Not now: it would say nothing about the rest of the match
    if (this.sounding && festive) this.sound(GRACE.step);
    const lull = this.quiet < this.pause + STRAIN.patience ? STRAIN.lull : STRAIN.little;
    if (this.tries > 0 && !this.sounding && this.lull >= lull) this.strain();
    if (this.skip > 0) {
      this.skip -= dt;
      this.pacer.free = this.sounding && this.skip < GRACE.lead;
      return;
    }
    this.gaps.push(dt);
    this.elapsed += dt;
    if (dt > this.pacer.late) this.late++;
    if (festive) this.festive += dt;
    const seconds = this.strained > 1 ? STRAIN.sec : this.sounding ? SOUND : WATCH;
    if ((this.elapsed < seconds || this.gaps.length < ENOUGH.gaps) && !this.isHopeless()) return;
    const rate = this.rate();
    const late = this.late / this.gaps.length > LATE;
    const wasFestive = this.festive > this.elapsed / 4;
    this.clear();
    if (this.sounding) this.sounded(rate);
    else this.watched(rate, late, wasFestive);
  }

  /** Pictures a second, if for so many seconds more they all come in time. */
  private rate(more = 0): number {
    const gaps = this.gaps.sort((a, b) => a - b);
    const counted = gaps.filter((dt) => dt < HITCH * gaps[Math.floor(gaps.length / 2)]);
    return (counted.length + more * this.pacer.screen) / counted.reduce((sum, dt) => sum + dt, more);
  }

  /** The strain is too much for it, however well it goes on: it has to be spared the rest. */
  private isHopeless(): boolean {
    if (this.strained === 1 || this.gaps.length < ENOUGH.slow) return false;
    const rate = this.rate(Math.max(0, STRAIN.sec - this.elapsed)), most = this.pacer.rateFor(NOTHING.most);
    return this.isQuicker(rate * this.strained) ? !this.canAll(rate * this.strained) : rate < this.need(most);
  }

  private clear(): void {
    this.gaps = [];
    this.elapsed = this.late = this.festive = 0;
  }

  // -- how much it can do -------------------------------------------------------

  /** Draws all it can for a moment, after so many seconds. */
  private sound(after: number): void {
    this.sounding = true;
    this.skip = after;
    this.pacer.free = false;
    this.clear();
  }

  private hold(): void {
    this.sounding = this.pacer.free = false;
    this.lateInRow = 0;
    this.clear();
  }

  private sounded(rate: number): void {
    const { trial, before } = this;
    this.trial = this.before = null;
    if (this.strained > 1) {
      const could = rate * this.strained;
      this.relax();
      this.tries = 0;
      if (this.isQuicker(could)) return this.recover(could);
      this.asked();
      if (rate >= this.need(this.pacer.rateFor(NOTHING.most))) return this.tryAll();
      return this.giveSome(Math.min(could, this.pacer.screen * ALL));
    }
    if (before) {
      if (!this.isEnough(rate)) this.takeAgain(before);
      return this.hold();
    }
    if (trial) {
      const gain = rate / trial.rate;
      // Where the screen can show no more, a gain cannot be seen either
      if (gain >= WORTH || this.isEnough(rate)) {
        // If it seems to be more the chip has got quicker meanwhile, and that is not the step's merit
        const own = Math.min(gain, trial.most);
        this.taken.push({ undo: trial.undo, gain: own });
        // Where the screen shows no more it may have been worth all it can be
        this.could = trial.rate * (rate < this.pacer.screen * ALL ? own : trial.most);
      } else {
        this.useless.add(trial.part);
        this.save(trial.undo);
        rate = trial.rate;
      }
    } else if (this.quiet >= this.pause) {
      return this.giveBack(rate);
    }
    if (this.isEnough(rate)) this.hold();
    else this.step(rate);
  }

  /** Pictures a second a chip has to be able to do to draw so many. */
  private need(rate: number, rest: number = REST.fine, sure = 1): number {
    return Math.min(rate * (rate > FEW.rate ? rest : FEW.rest) * sure, this.pacer.screen * ALL);
  }

  /** The rate now, the next lower one, and what the chip has to be able to do if it shall not come to that. */
  private rates(): { now: number; next: number; least: number } {
    const now = this.pacer.rateFor(this.saving.most), next = this.pacer.rateFor(now * LOWER);
    const least = now > FEW.rate ? this.need(now, next < SMOOTH ? REST.least : REST.fine) : next * FEW.more;
    return { now, next, least };
  }

  private isEnough(rate: number): boolean {
    return rate >= this.need(this.pacer.rateFor(this.saving.most));
  }

  // -- whether it keeps up --------------------------------------------------------

  private watched(rate: number, late: boolean, festive: boolean): void {
    if (!late) {
      this.lateInRow = 0;
      if (this.quiet >= this.pause && this.taken.length > 0 && this.tries === 0 && !festive) this.sound(GRACE.lead);
      return;
    }
    if (festive) {
      if (!this.saving.sparks) this.save({ sparks: true });
      return;
    }
    const { now, next, least } = this.rates();
    if (!this.nextPart(rate) && (next >= now || rate >= least)) return;
    // Perhaps the screen shows fewer pictures than before: a phone does that to save power
    if (++this.lateInRow === 1) {
      this.skip = GRACE.step;
      return this.pacer.look();
    }
    this.quiet = 0;
    this.step(rate);
    const pause = this.pacer.rateFor(this.saving.most) < LOWEST.rate ? LOWEST.pause : PAUSE.warm;
    if (this.age > PAUSE.start) this.pause = Math.max(this.pause, pause) * (this.gaveBack ? PAUSE.again : 1);
    this.gaveBack = false;
  }

  // -- steps ----------------------------------------------------------------------

  private save(part: Partial<Saving>): void {
    this.saving = { ...this.saving, ...part };
    this.drawing.save(this.saving);
  }

  /** The device can do `rate`, and that is not enough. */
  private step(rate: number): void {
    this.could = rate;
    this.tries = 0;
    const [part, saving] = this.nextPart(rate) ?? [];
    if (!part || !saving) return this.slower(rate);
    const { pixels } = this.drawing;
    const most = part === 'pixels' ? pixels(this.saving) / pixels({ ...this.saving, ...saving }) : RECOVERED.step;
    this.trial = { part, undo: { [part]: this.saving[part] }, rate, most };
    this.save({ ...saving, sparks: true });
    this.sound(GRACE.step);
  }

  /** What can be done without before the rate is lowered: what hardly anybody sees, then as many pixels as may be enough. */
  private nextPart(rate: number): [Part, Partial<Saving>] | null {
    const { saving, drawing, useless, may } = this;
    const { now, next, least } = this.rates();
    if (may.extras && !saving.extras && !useless.has('extras')) return ['extras', { extras: true }];
    // Before there are fewer than that everything is tried
    const few = now < FEW.rate;
    if (!useless.has('pixels')) {
      for (const pixels of [1, 2] as const) {
        // The fewest only if there would be less than forty a second otherwise
        if (pixels <= saving.pixels || (pixels === 2 && !few && next >= SMOOTH)) continue;
        const left = drawing.pixels({ ...saving, pixels }) / drawing.pixels(saving);
        const likely = rate / (1 - PIXELS * (1 - left));
        if (left < 0.9 && (few || likely >= least)) return ['pixels', { pixels }];
      }
    }
    return few && may.hair && !saving.hair && !useless.has('hair') ? ['hair', { hair: true }] : null;
  }

  private slower(rate: number): void {
    const { taken, saving: { most } } = this;
    const { now, next, least } = this.rates();
    if (next >= now || rate >= least) return this.hold();
    const saving: Partial<Saving> = { most: Math.max(next, Math.min(rate / REST.fine, now * LOWER)), sparks: true };
    // The pixels that were saved have not been enough, and now there may be room for them
    const last = taken[taken.length - 1];
    if (last?.undo.pixels !== undefined && rate / last.gain >= next * ROOM) {
      taken.pop();
      rate /= last.gain;
      saving.pixels = last.undo.pixels;
    }
    taken.push({ undo: { most }, gain: 1 });
    this.save(saving);
    if (this.isEnough(rate)) this.hold();
    else this.step(rate);
  }

  // -- and back ---------------------------------------------------------------------

  /** It has gone well for long, and can do `rate`. */
  private giveBack(rate: number): void {
    // As many as the screen has, and perhaps far more
    const most = rate >= this.pacer.screen * ALL, quicker = this.isQuicker(rate), all = quicker && this.canAll(rate);
    // What was saved at the start is asked for once more: perhaps only that was slow
    const first = this.pause === PAUSE.soon && this.taken.length > 0;
    if (first && quicker && (!most || all)) return this.recover(rate);
    if (most && !all && (first || quicker)) {
      // The screen is not quick enough to show what else the chip can do
      if (first && quicker) this.giveRate(rate);
      this.tries = STRAIN.times;
      this.heard = [];
      return this.hold();
    }
    this.asked();
    if (most && quicker) this.tryAll();
    else this.giveSome(rate);
  }

  /** The last steps first, as far as there is room for them for certain. */
  private giveSome(rate: number, sure = SURE): void {
    const { taken } = this;
    while (taken.length > 0) {
      const { undo, gain } = taken[taken.length - 1];
      if (rate / gain < this.need(this.pacer.rateFor(undo.most ?? this.saving.most), REST.fine, sure)) break;
      rate /= gain;
      taken.pop();
      this.gaveBack = true;
      this.save(undo);
    }
    this.hold();
  }

  /**
   * Only the start was slow: now it can do `rate`, however many of them the screen
   * shows. Everything comes back, or else what it would have if it had been so
   * quick from the beginning.
   */
  private recover(rate: number): void {
    this.asked();
    this.giveRate(rate);
    if (this.canAll(rate)) this.tryAll();
    else this.giveSome(rate, RECOVERED.sure);
  }

  /** Only pictures a second, and all else stays: what it can do then is what it does now. At the start they went last, so they come first. */
  private giveRate(rate: number): void {
    const { taken } = this;
    for (let i = taken.length - 1; i >= 0; i--) {
      const { undo } = taken[i];
      if (undo.most === undefined) continue;
      if (rate < this.need(this.pacer.rateFor(undo.most), REST.fine, RECOVERED.sure)) return;
      taken.splice(i, 1);
      this.gaveBack = true;
      this.save(undo);
    }
  }

  /** It is not asked again soon. */
  private asked(): void {
    this.quiet = 0;
    this.pause = Math.max(PAUSE.warm, this.pause * 2);
  }

  /** It can do so much more than when it was too slow that it cannot have been the same chip at the same speed. */
  private isQuicker(rate: number): boolean {
    return rate > this.could * RECOVERED.by;
  }

  /** How much work a picture is now, as a share of one with nothing saved. */
  private get work(): number {
    const { saving, drawing } = this, { extras, hair } = SHARE;
    const pixels = 1 - PIXELS * (1 - drawing.pixels(saving) / drawing.pixels({ ...saving, pixels: 0 }));
    return pixels * (saving.extras ? 1 - extras : 1) * (saving.hair ? 1 - hair : 1);
  }

  /** Who can do `rate` with what is saved now could do without saving anything. */
  private canAll(rate: number): boolean {
    return rate * this.work >= this.need(this.pacer.rateFor(NOTHING.most), REST.fine, RECOVERED.sure);
  }

  /**
   * On a screen with 60 pictures a second a chip that can just do them looks like
   * one that could do 200. To give everything back and take it away again would be
   * seen on all that are only just quick enough. So each picture is drawn several
   * times over for a moment, until it is as much work as one in full, and a little
   * more (SURE).
   */
  private strain(): void {
    this.tries--;
    this.strained = SURE / this.work;
    this.drawing.strain(this.strained);
    this.sound(STRAIN.lead);
    this.gaps = this.heard;
    this.elapsed = this.gaps.reduce((sum, dt) => sum + dt, 0);
  }

  private relax(): void {
    if (this.strained > 1) this.drawing.strain(1);
    this.strained = 1;
  }

  /** Something moves: that shall be seen as ever. The answer can wait, but whoever never keeps still is not asked for ever. */
  private putOff(): void {
    this.relax();
    this.heard = this.gaps;
    if (this.tries === 0) this.asked();
    this.hold();
  }

  /** Only trying tells for certain. */
  private tryAll(): void {
    this.before = { saving: this.saving, taken: this.taken };
    this.taken = [];
    this.save(NOTHING);
    this.sound(GRACE.step);
  }

  private takeAgain(before = this.before!): void {
    this.taken = before.taken;
    this.save(before.saving);
  }
}
