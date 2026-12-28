// Which of the screen's pictures are drawn: every one, every second, every
// third and so on. Only such a share of the screen's rate is even. A chip that is asked for
// more than it can do delivers a picture after 11, then after 33 milliseconds,
// and gets hot because it never rests; the same table looks calmer, and leaves
// the phone cooler, with fewer pictures that all come in time.

/** Pictures a second: more than that nobody misses at a card table, and a phone gets hot for nothing. */
const MOST = 63;
/** Less often than that the hand of a player no longer feels the card it drags. */
const LEAST = 19.5;
/** A screen a little quicker than MOST (75 a second) is not cut in half for it. */
const TOO_FEW = 39;
/** So many pictures, each of them after one that was left out, tell how quick the screen is; half of them if they are all alike. */
const LOOKS = 12;
/** But for that no two pictures shall be further apart (s). */
const LOOKED_ENOUGH = 0.1;
/** Times that differ by no more than this share are the same. */
const ALIKE = 0.08;
/** So many of so many pictures, that came much sooner than they could, all equally soon: the screen has become quicker. */
const SOONER = { count: 6, of: 40 };
/**
 * So many in a row that came late by a fifth or more, but all equally late: the
 * screen may have become slower. A chip does that too, now and then: if it was
 * the chip, that is not asked again for `rest` pictures.
 */
const LATER = { by: 1.2, count: 15, rest: 300 };
/** Seconds from one picture of a screen to the next, at least and at most. */
const SCREENS = { least: 0.0035, most: 0.06 };

/** The rates a screen can show evenly, the quickest first. */
export function evenRates(screen: number): number[] {
  let n = Math.max(1, Math.ceil(screen / MOST));
  if (n > 1 && screen / n < TOO_FEW) n--;
  const rates = [screen / n];
  while (screen / ++n >= LEAST) rates.push(screen / n);
  return rates;
}

const mean = (numbers: readonly number[]) => numbers.reduce((sum, x) => sum + x, 0) / numbers.length;
const areAlike = (numbers: readonly number[]) => Math.max(...numbers) < Math.min(...numbers) * (1 + ALIKE);

export class Pacer {
  /** The device can do no more than so many pictures a second (Governor). */
  most = Infinity;
  /** For a moment as many as the device can do: what that is can only be seen so. */
  free = false;

  /** Seconds from one picture of the screen to the next. */
  private interval = 1 / 60;
  /** What comes after a picture that was left out comes when the screen wants it; otherwise it may have waited for the chip. */
  private readonly looks: number[] = [];
  private looking = true;
  private sooner: number[] = [];
  private seen = 0;
  /** How many came equally late in a row, and how long each took. */
  private later = { count: 0, sec: 0 };
  /** Since the last picture that was drawn: pictures of the screen, and seconds. */
  private left = 0;
  private waited = 0;

  /** Pictures a second of the screen. */
  get screen(): number {
    return 1 / this.interval;
  }

  /** Pictures a second that are drawn when none is late. */
  get rate(): number {
    return this.screen / this.every;
  }

  /** The quickest even rate with no more than so many, or hardly more: how quick the screen is, is only measured. */
  rateFor(most: number): number {
    const rates = evenRates(this.screen);
    return rates.find((rate) => rate <= most * 1.03) ?? rates[rates.length - 1];
  }

  /** Seconds after which a picture has come too late. */
  get late(): number {
    return (this.every + 0.5) * this.interval;
  }

  private get every(): number {
    const every = this.free ? 1 : Math.round(this.screen / this.rateFor(this.most));
    return this.looking ? Math.max(2, every) : every;
  }

  /** Leaves out some pictures to see how quick the screen is: a phone that saves power shows 30 a second, however quick its chip is. */
  look(): void {
    this.looking = true;
    this.looks.length = 0;
  }

  /** Once for each picture of the screen, `dt` seconds after the one before. Returns the seconds since the last one drawn if this one is to be drawn, otherwise 0. */
  tick(dt: number): number {
    this.learn(dt);
    this.left++;
    this.waited += dt;
    const { every, interval } = this;
    // One that comes late counts for those that did not come. Unless the screen may be slower than was believed
    const early = this.looking ? this.waited + dt * 0.9 < LOOKED_ENOUGH : this.waited < (every - 0.4) * interval;
    if (this.left < every && early) return 0;
    const { waited } = this;
    this.left = this.waited = 0;
    return waited;
  }

  private learn(dt: number): void {
    if (dt < SCREENS.least || dt > SCREENS.most) return;
    if (this.left > 0) {
      this.looks.push(dt);
      const { length } = this.looks;
      if (length < LOOKS && !(length === LOOKS / 2 && areAlike(this.looks))) return;
      // On a chip with too much to do many of them are late all the same. Safari knows only whole milliseconds
      const quick = this.looks.sort((a, b) => a - b)[1];
      const interval = mean(this.looks.filter((sec) => Math.abs(sec / quick - 1) < 0.2));
      this.later.count = Math.abs(interval / this.interval - 1) < ALIKE ? Math.min(this.later.count, 0) : 0;
      this.interval = interval;
      this.looks.length = 0;
      this.looking = false;
      this.sooner.length = this.seen = 0;
      return;
    }
    if (this.isLater(dt)) return this.look();
    if (dt < this.interval * 0.75) this.sooner.push(dt);
    const { sooner } = this, quicker = sooner.length >= SOONER.count && areAlike(sooner);
    if (quicker) this.interval = mean(sooner);
    if (quicker || ++this.seen >= SOONER.of) sooner.length = this.seen = 0;
  }

  private isLater(dt: number): boolean {
    const { later } = this;
    if (later.count < 0) later.count++;
    else if (dt < this.interval * LATER.by) later.count = 0;
    else {
      later.count = Math.abs(dt / later.sec - 1) < ALIKE ? later.count + 1 : 1;
      later.sec = dt;
    }
    if (later.count < LATER.count) return false;
    later.count = -LATER.rest;
    return true;
  }
}
