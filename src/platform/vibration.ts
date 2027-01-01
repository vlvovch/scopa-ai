// What a player feels in the hand, in the packaged apps: a tap when a card of
// one's own touches the table, something stronger for a scopa or the sette
// bello, a small pattern for a match won. The website has no motor, and there
// all of this does nothing.
//
// Which vibration that is, is the business of each system: VibrationPlugin in
// ios/App/App and in android/app.

/** card: one's own card has touched the table; strong: a scopa, the sette bello; win: the match. */
export type Feeling = 'card' | 'strong' | 'win';

/** The phone's motor, as the apps' own plugin offers it (vibrationPlugin.ts). */
export interface Motor {
  feel(options: { what: Feeling }): Promise<void>;
}

/**
 * A scopa with the sette bello in it is one thing to feel, not two; and a
 * card that is late, on a slow phone, must not cut off what is stronger.
 */
const APART_MS = 400;

let motor: Motor | null = null;
let wanted = false;
let last: { what: Feeling; at: number } | null = null;

/** Once, before the first render (bootstrap.ts); null: an iPad, or a phone without one. */
export function setMotor(found: Motor | null): void {
  motor = found;
}

export const hasMotor = (): boolean => motor !== null;

/** Whether the game on screen is to be felt: the player's setting, and not while two others play. */
export function wantFeelings(on: boolean): void {
  wanted = on;
}

export function feel(what: Feeling): void {
  if (wanted) tryFeeling(what);
}

/** Whatever the setting says: for the one who has just turned it on. */
export function tryFeeling(what: Feeling): void {
  if (!motor) return;
  const now = performance.now();
  if (last && now - last.at < APART_MS && (last.what === what || what === 'card')) return;
  last = { what, at: now };
  void motor.feel({ what }).catch(() => undefined);
}
