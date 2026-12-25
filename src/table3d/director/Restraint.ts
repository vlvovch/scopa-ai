// Small reactions wear out: right after one has been shown, the same one is
// likely to be left out the next time. A nod after every card is a twitch.

import type { Act } from '../contract';

/** How quickly what happens all the time wears out, 0..1. All others are always shown. */
const WEAR: Partial<Record<Act, number>> = {
  yourTurn: 0.8, noCapture: 0.7, oppCapture: 0.55, capture: 0.5, snatched: 0.6, nervous: 0.5, relieved: 0.5, gloat: 0.5, respect: 0.5,
  robbed: 0.25, robbedAgain: 0.35, resigned: 0.3,
};

export class Restraint {
  private readonly worn = new Map<Act, number>();

  /** Whether to show it this time. `roll`: 0..1 at random. */
  allows(act: Act, roll: number): boolean {
    const wear = WEAR[act];
    if (wear === undefined) return true;
    const worn = this.worn.get(act) ?? 0;
    const shown = roll >= worn;
    // Left out once, it is nearly fresh again
    this.worn.set(act, shown ? Math.min(0.9, wear + worn * 0.3) : worn * 0.25);
    return shown;
  }

  clear(): void {
    this.worn.clear();
  }
}
