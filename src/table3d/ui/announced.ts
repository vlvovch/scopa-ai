import { hasPlayedHere, shouldAnnounceOtherGame } from '../../games/gameSelection';
import { storedRoom } from '../../multiplayer/storedSeat';
import { HAS_TABLE_3D } from '../../platform/native';
import { storage } from '../../platform/storage';
import { canShowTable3D, mayLoadAhead } from './load';

/** This player has had the 3D table on, or has been told of it (Table3DAnnouncement.tsx). */
export const TABLE_3D_KNOWN_KEY = 'table3d-known';
/**
 * The table was online for some days before that was written down. On phones and
 * tablets what it found out about the chip tells of it (stage/aptitude.ts).
 */
const EARLIER_TRACE_KEY = 'table3d-aptitude-2';

/** When this visit was found to be one without the notice (session storage). */
const NOT_NOW_KEY = 'table3d-not-now';
/** A tab can stay open for weeks: after this, coming back to it is another visit. */
const VISIT_MS = 12 * 60 * 60 * 1000;

/**
 * Asked as the page loads: whoever plays their very first match now is not a
 * returning player when it is over. And one notice in a visit is enough: the
 * one about the other game goes first. A no holds for the whole visit, because
 * a page is loaded again within one: by a new version of the site, on the way
 * back from signing in to OpenRouter, by the player.
 */
function isReturning(): boolean {
  if (!HAS_TABLE_3D) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(NOT_NOW_KEY) ?? 0) < VISIT_MS) return false;
    if (hasPlayedHere() && !shouldAnnounceOtherGame()) return true;
    sessionStorage.setItem(NOT_NOW_KEY, String(Date.now()));
  } catch {
    // Nothing can be kept here, the answer to the notice neither
  }
  return false;
}
const returning = isReturning();

/** Whether to tell this player of the 3D table: they have played here before, never had it on, and it would work here. */
export function shouldAnnounceTable3D(): boolean {
  // Somebody with a seat in an online match is about to be taken back to it
  if (!returning || storedRoom('scopa') || storedRoom('briscola')) return false;
  try {
    // The last question makes a drawing context, so only if all the others are answered
    return [TABLE_3D_KNOWN_KEY, EARLIER_TRACE_KEY].every((key) => storage.get(key) === null) && mayLoadAhead() && canShowTable3D();
  } catch {
    return false;
  }
}

export function markTable3DKnown(): void {
  try {
    if (storage.get(TABLE_3D_KNOWN_KEY) === null) storage.set(TABLE_3D_KNOWN_KEY, '1');
  } catch {
    // Then they are told again next time
  }
}
