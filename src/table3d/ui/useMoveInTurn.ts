import { useState } from 'react';

/** The move to show: the one that is being shown, as long as that is `busy`, else the newest. */
export const moveInTurn = <Move>(shown: Move | null, newest: Move | null, busy: boolean): Move | null =>
  newest && shown && busy ? shown : newest;

/**
 * Online a move may come in while the one before it is still shown: the other
 * player's table can be quicker. It then waits its turn.
 */
export function useMoveInTurn<Move>(newest: Move | null, busy: boolean): Move | null {
  const [shown, setShown] = useState(newest);
  const move = moveInTurn(shown, newest, busy);
  if (move !== shown) setShown(move);
  return move;
}
