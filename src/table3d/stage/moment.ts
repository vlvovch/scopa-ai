// What goes on at the table just now, as far as it matters to the governor.

import type { TableSnapshot } from '../contract';

/**
 * `still`: no card moves, and none will before the player has made up their mind.
 * `festive`: something flies about, which takes more to draw than the rest of a match.
 */
export type Moment = 'still' | 'busy' | 'festive';

/** `lying`: every card lies in its place; `flying`: broom, coins, confetti. */
export function momentOf(snapshot: TableSnapshot | null, lying: boolean, flying: boolean): Moment {
  if (flying) return 'festive';
  // Whoever has picked a card is about to play it. In watch mode it is the near seat that thinks
  const thinks = snapshot !== null && (snapshot.canAct || snapshot.thinking === 'human') && snapshot.selection.handCardId === null;
  return thinks && lying ? 'still' : 'busy';
}
