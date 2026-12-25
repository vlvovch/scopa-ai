// Briscola at the 3D table: turns what BriscolaBoard has at hand (against
// the CPU, watching, and online alike) into the snapshot and the overlay of
// Table3D.

import type { ReactNode } from 'react';
import type { ExtendedAIType } from '../../games/scopa/ai';
import type { BriscolaTableState } from '../../games/briscola/BriscolaApp';
import { PersonIcon } from '../../components/UI/PersonIcon';
import { sumPoints } from '../../games/briscola/scoring';
import type { Card, PlayerId } from '../../games/briscola/types';
import type { GameSettings } from '../../hooks/useSettings';
import { briscolaSnapshot } from '../adapters/briscola';
import { personaFor } from '../adapters/persona';
import type { TableActions } from '../contract';
import { Table3D } from '../Table3D';
import type { HudSeat, TableHud } from './hud';
import { useMatchKey } from './useMatchKey';
import type { Table3DControl } from './useTable3D';

export interface BriscolaTable3DProps {
  table3d: Table3DControl;
  settings: GameSettings;
  state: BriscolaTableState;
  /** The summary lies over the table. */
  covered: boolean;
  /** Watch mode: a bot plays the near seat as well. */
  watching: boolean;
  /** null = a person online. */
  opponent: ExtendedAIType | null;
  labels: Record<PlayerId, ReactNode>;
  names: Record<PlayerId, string>;
  /**
   * Points won so far: as the server says, 'count' to add up the cards, or
   * null to show no statistics.
   */
  points: Record<PlayerId, number> | 'count' | null;
  pilesOpen: boolean;
  badges: Record<PlayerId, ReactNode>;
  status: ReactNode;
  timer?: ReactNode;
  odds?: ReactNode;
  cardNotes?: Record<string, ReactNode>;
  onPlayCard: (card: Card) => void;
  onOpenPile: (seat: PlayerId) => void;
  menu: Pick<TableHud, 'onOpenRules' | 'onOpenStats' | 'onOpenSettings' | 'onNewGame' | 'onQuitGame'>;
}

export function BriscolaTable3D({
  table3d, settings, state, covered, watching, opponent, labels, names, points, pilesOpen, badges,
  status, timer, odds, cardNotes, onPlayCard, onOpenPile, menu,
}: BriscolaTable3DProps) {
  const { players, round, roundNumber } = state.status === 'drawing' ? state.preDrawGame : state.game;
  const matchKey = useMatchKey(roundNumber, round.deck.length + players.human.hand.length + players.cpu.hand.length);

  const seat = (id: PlayerId): HudSeat => ({
    label: id === 'human' && !watching ? <><PersonIcon /> {labels.human}</> : labels[id],
    name: names[id],
    pile: points && {
      cards: players[id].captured.length,
      points: points === 'count' ? sumPoints(players[id].captured) : points[id],
    },
    pileOpens: pilesOpen,
    model: badges[id],
  });
  const play = (cardId: string) => {
    const card = players.human.hand.find((c) => c.id === cardId);
    if (card) onPlayCard(card);
  };
  const actions: TableActions = {
    onHandCardClick: play,
    onHandCardDrop: (cardId, overTable) => {
      if (overTable) play(cardId);
    },
    onPileClick: pilesOpen ? onOpenPile : undefined,
  };

  return (
    <Table3D
      snapshot={briscolaSnapshot({ state, matchKey, watching })}
      actions={actions}
      opponent={personaFor(opponent ?? 'multiplayer')}
      settings={settings}
      hud={{
        seats: { human: seat('human'), cpu: seat('cpu') },
        roundNumber,
        trumpSuit: round.trumpSuit,
        status: state.status === 'dealing' || state.status === 'drawing' ? null : status,
        buttons: [],
        timer,
        odds,
        cardNotes,
        ...menu,
      }}
      covered={covered}
      table3d={table3d}
    />
  );
}
