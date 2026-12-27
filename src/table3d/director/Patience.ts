// How long the opponent watches the player think before it says something,
// and how often. In real seconds, whatever the animation speed.

/**
 * What it does when its patience has run out: a first remark, another one in
 * the same turn, or only a look and a sigh. 'any': the first one of a turn,
 * once the player has heard a few; what comes after them will do as well.
 */
export type Nudge = 'first' | 'again' | 'any' | 'silent';

/** What it waits for each remark of a turn, as shares of its patience. */
const PAUSES = [1, 2, 3, 4];
/** And between the sighs, when it has nothing more to say. */
const LAST_PAUSE = 4;
/**
 * It gets to know the player: whoever always thinks for half a minute is not
 * taking long. A turn has to be so many times as long as their usual one.
 */
const UNUSUAL = 2;
/** How much the last turn counts for what is usual, and the longest that does (they went to the door). */
const LEARNS = 0.3;
const LONGEST_TURN = 90;
/** Not like clockwork: a pause is longer or shorter by up to this share. */
const SPREAD = 0.15;
/** Once the player has done something, at least this share of the pause begins again. */
const AFRESH = 0.5;
/** Whoever has been told in one turn is left in peace in the next ones: patience grows by this share of itself. */
const LENIENCE = 2;
/** How much of that is left from one turn to the next. */
const REMEMBERS = 0.65;
/** Turns with a remark after which it need not begin like the first time. */
const A_FEW = 2;

export class Patience {
  private seconds = Infinity;
  /** How long the player usually takes, as far as it knows, and how long this turn is by now. */
  private usual = 0;
  private turnLasts = 0;
  private remarks = 0;
  private lenience = 0;
  private toldTurns = 0;
  /** Times it has run out in this turn. */
  private nudges = 0;
  private pause = Infinity;
  private left = Infinity;

  /** Somebody else sits down: patient for so many seconds at least, and with so many remarks for one turn. */
  cast(seconds: number, remarks: number): void {
    this.seconds = seconds;
    this.remarks = remarks;
    this.lenience = this.nudges = this.toldTurns = 0;
    this.usual = this.turnLasts = 0;
    this.wait(1);
  }

  /** The player's turn begins. */
  turn(): void {
    if (this.turnLasts > 0) {
      const lasted = Math.min(LONGEST_TURN, this.turnLasts);
      this.usual += (lasted - this.usual) * (this.usual > 0 ? LEARNS : 1);
      this.turnLasts = 0;
    }
    this.lenience = this.lenience * REMEMBERS + (this.nudges > 0 ? LENIENCE : 0);
    this.nudges = 0;
    this.wait(1 + this.lenience);
  }

  /** Nobody was looking for a while: it begins anew, and has learned nothing from this turn. */
  restart(): void {
    this.turnLasts = 0;
    this.turn();
  }

  private wait(share: number): void {
    const patience = Math.max(this.seconds, this.usual * UNUSUAL);
    this.pause = this.left = patience * share * (1 + (Math.random() * 2 - 1) * SPREAD);
  }

  pass(dt: number): void {
    this.turnLasts += dt;
    this.left -= dt;
  }

  /** The player has done something: a shorter wait begins. */
  stir(): void {
    this.hold(this.pause * AFRESH);
  }

  /** Not before so many seconds from now. */
  hold(seconds: number): void {
    this.left = Math.max(this.left, seconds);
  }

  /** Seconds since it has run out; negative as long as it has not. */
  get overdue(): number {
    return -this.left;
  }

  /** The player has been told in this turn. */
  get hasSpoken(): boolean {
    return this.nudges > 0;
  }

  /** It has run out: what follows, and the next pause begins. */
  nudge(): Nudge {
    const nth = this.nudges++;
    this.wait(nth + 1 < this.remarks ? PAUSES[Math.min(nth + 1, PAUSES.length - 1)] : LAST_PAUSE);
    if (nth >= this.remarks) return 'silent';
    if (nth > 0) return 'again';
    return ++this.toldTurns > A_FEW ? 'any' : 'first';
  }
}
