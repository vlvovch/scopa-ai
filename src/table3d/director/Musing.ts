// When the opponent mutters something while it thinks. A language model can
// take a minute, and that for every card: with a word each time it would soon
// be a tic. So most turns pass in silence, and never do two in a row have a
// remark. In real seconds, whatever the animation speed.

/** Seconds of thinking before it says anything: of the most talkative, and of the quietest. */
const SOONEST = 11;
const LATEST = 19;
/** The second remark of a turn comes after a pause so many times as long, and it is the last one. */
const LONGER = 2.5;
const MOST_REMARKS = 2;
/** Not like clockwork: a pause is longer or shorter by up to this share. */
const SPREAD = 0.2;
/** Turns without a word after one with a remark. They become more with every such turn, up to the most. */
const SILENT_TURNS = 3;
const MOST_SILENT_TURNS = 8;

export class Musing {
  private first = Infinity;
  private left = Infinity;
  /** Remarks in this turn. */
  private remarks = 0;
  /** Turns it still has to pass in silence, and how many it will be after the next remark. */
  private silent = 0;
  private rest = SILENT_TURNS;

  /** Somebody else sits down. `talkative`: 0..1; with 0 it never says a word. */
  cast(talkative: number): void {
    this.first = talkative > 0 ? LATEST + (SOONEST - LATEST) * talkative : Infinity;
    this.rest = SILENT_TURNS;
    this.remarks = 0;
    // Not in its very first turn either
    this.silent = 1 + Math.floor(Math.random() * SILENT_TURNS);
    this.left = Infinity;
  }

  /** Its turn begins. */
  turn(): void {
    if (this.remarks > 0) {
      this.silent = this.rest + Math.floor(Math.random() * 2);
      this.rest = Math.min(MOST_SILENT_TURNS, this.rest + 1);
    }
    this.remarks = 0;
    this.wait(this.silent > 0 ? Infinity : this.first);
    this.silent = Math.max(0, this.silent - 1);
  }

  private wait(seconds: number): void {
    this.left = seconds * (1 + (Math.random() * 2 - 1) * SPREAD);
  }

  /** It has been thinking for so long. */
  pass(dt: number): void {
    this.left -= dt;
  }

  /** Not before so many seconds from now. */
  hold(seconds: number): void {
    this.left = Math.max(this.left, seconds);
  }

  /** It is time for a remark. */
  get isDue(): boolean {
    return this.left <= 0;
  }

  /** The remark has been made. */
  done(): void {
    this.remarks += 1;
    this.wait(this.remarks < MOST_REMARKS ? this.first * LONGER : Infinity);
  }
}
