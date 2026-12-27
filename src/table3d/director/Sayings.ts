// What the opponent has said already. A good line is a good line once: heard
// for the fifth time in a match it wears, whoever wrote it. So a small remark
// comes back late, and later every time. When all that it could say has been
// heard lately it says nothing, and the act has to speak for itself.

/** Seconds before a line is said again: so long after the first time, twice as long after the second, and so on. */
const REST = 8 * 60;
const LONGEST_REST = 30 * 60;

export class Sayings {
  private readonly told = new Map<string, { at: number; times: number }>();

  /**
   * One of these lines, at `now` (seconds): the one that was not said for the
   * longest time, any of those that were never said. Null if they are all
   * worn; `rest`: how long that takes, as a share of the usual time. With 0
   * there is always one.
   */
  choose(options: readonly string[], now: number, rest = 1): string | null {
    const fresh = options.filter((text) => now >= this.freshFrom(text, rest));
    const never = fresh.filter((text) => !this.told.has(text));
    const [first] = never.length ? [never[Math.floor(Math.random() * never.length)]] : [...fresh].sort((a, b) => this.told.get(a)!.at - this.told.get(b)!.at);
    if (first === undefined) return null;
    this.told.set(first, { at: now, times: (this.told.get(first)?.times ?? 0) + 1 });
    return first;
  }

  private freshFrom(text: string, rest: number): number {
    const told = this.told.get(text);
    return told ? told.at + Math.min(LONGEST_REST, REST * told.times) * rest : -Infinity;
  }
}
