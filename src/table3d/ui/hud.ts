// What the games tell the 3D view's overlay, on top of the TableSnapshot:
// names, texts, buttons and the panels they already have. Types only: the
// games import this file, and so does the lazy 3D view (sides.test.ts).

import type { ReactNode } from 'react';
import type { Seat, Suit } from '../contract';
import type { Company } from './turnText';

export interface PileFacts {
  cards: number;
  /** Scopa */
  coins?: number;
  setteBello?: boolean;
  scopas?: number;
  /** Briscola */
  points?: number;
}

export interface HudSeat {
  /** Name with its icon. */
  label: ReactNode;
  /** The same as plain text. */
  name: string;
  /** null: the viewer turned pile statistics off, or the host did. */
  pile: PileFacts | null;
  /** The captured cards may be looked through. */
  pileOpens: boolean;
  /** Language models: token badge and thought bubble. */
  model?: ReactNode;
}

export interface HudButton {
  key: string;
  label: ReactNode;
  onClick: () => void;
  /** The move to make now, as opposed to something one may do. */
  primary: boolean;
}

export interface HudCelebration {
  kind: 'scopa' | 'setteBello';
  show: boolean;
  /** null = the viewer. */
  name: string | null;
  /** The exit animation is over. */
  onComplete: () => void;
}

export interface TableHud {
  seats: Record<Seat, HudSeat>;
  roundNumber: number;
  /** Briscola; still worth knowing when the card itself has been drawn. */
  trumpSuit?: Suit;
  /** Who sits here: that decides how the overlay says whose turn it is (turnText.ts). */
  company: Company;
  /** Two bots that are being watched, and wait. */
  paused?: boolean;
  /** Scopa: how far the chosen cards add up. */
  sum?: ReactNode;
  buttons: HudButton[];
  /** Multiplayer with timed turns. */
  timer?: ReactNode;
  /** The win-odds panel, and a line for each card of the hand. */
  odds?: ReactNode;
  cardNotes?: Record<string, ReactNode>;
  celebrations?: HudCelebration[];
  onOpenRules: () => void;
  onOpenStats: () => void;
  onOpenSettings: () => void;
  /** Online: ask the other player for a restart. */
  onNewGame: () => void;
  /** Multiplayer only. */
  onQuitGame?: () => void;
}
