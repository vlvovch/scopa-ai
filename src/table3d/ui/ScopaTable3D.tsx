// Scopa at the 3D table: turns what ScopaApp has at hand into the snapshot
// and the overlay of Table3D. ScopaTable3D is the game against the CPU and
// watch mode, ScopaOnlineTable3D the multiplayer game.

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AIPlayerLabel, formatModelName } from '../../components/UI/AIPlayerLabel';
import { PersonIcon } from '../../components/UI/PersonIcon';
import type { ExtendedAIType } from '../../games/scopa/ai';
import type { Card, PlayerId } from '../../games/scopa/types';
import type { GameSettings } from '../../hooks/useSettings';
import type { Translation } from '../../i18n/en';
import { useT } from '../../i18n/LanguageContext';
import { personaFor } from '../adapters/persona';
import {
  pileFacts, scopaMultiplayerSnapshot, scopaSnapshot, type ScopaMultiplayerInput, type ScopaTableInput,
} from '../adapters/scopa';
import type { Seat, TableActions, TableSnapshot } from '../contract';
import { Table3D } from '../Table3D';
import type { HudButton, HudCelebration, HudSeat, TableHud } from './hud';
import { useMatchKey } from './useMatchKey';
import type { Table3DControl } from './useTable3D';

interface CelebrationState {
  show: boolean;
  player: PlayerId;
}

interface CommonProps {
  table3d: Table3DControl;
  settings: GameSettings;
  /** A summary lies over the table. */
  covered: boolean;
  /** The move that is being put together. */
  move: {
    selected: Card | null;
    /** The selected card takes nothing: it needs a button to be laid down. */
    canOnlyPlace: boolean;
    chosen: Card[];
    isValidCapture: boolean;
    onPlace: () => void;
    onCapture: () => void;
  };
  /** The 2D table's handlers. */
  handlers: {
    onCardClick: (card: Card) => void;
    onCardDoubleClick: (card: Card) => void;
    onDragStart: (card: Card) => void;
    onDrop: (card: Card, overTable: boolean) => void;
    onTableCardClick: (card: Card) => void;
  };
  scopa: CelebrationState;
  setteBello: CelebrationState;
  onScopaShown: () => void;
  onSetteBelloShown: () => void;
  menu: Pick<TableHud, 'onOpenRules' | 'onOpenStats' | 'onOpenSettings' | 'onNewGame' | 'onQuitGame'>;
}

/** The 2D table's click handlers, for cards named by their id. */
function actionsFor(
  { onCardClick, onCardDoubleClick, onDragStart, onDrop, onTableCardClick }: CommonProps['handlers'],
  hand: Card[],
  table: Card[],
): TableActions {
  const on = (cards: Card[], handler: (card: Card) => void) => (id: string) => {
    const card = cards.find((c) => c.id === id);
    if (card) handler(card);
  };
  return {
    onHandCardClick: on(hand, onCardClick),
    onHandCardDoubleClick: on(hand, onCardDoubleClick),
    onHandCardDragStart: on(hand, onDragStart),
    onHandCardDrop: (id, overTable) => on(hand, (card) => onDrop(card, overTable))(id),
    onTableCardClick: on(table, onTableCardClick),
  };
}

/** `takesSingles`: against the CPU the capture of a single card goes off by itself, online it needs the button. */
function useMoveHud(move: CommonProps['move'], canAct: boolean, takesSingles: boolean): Pick<TableHud, 'sum' | 'buttons'> {
  const t = useT();
  const { selected, canOnlyPlace, chosen, isValidCapture, onPlace, onCapture } = move;
  if (!canAct || !selected) return { buttons: [] };
  const buttons: HudButton[] = [];
  if (canOnlyPlace) buttons.push({ key: 'place', label: t.game.placeCard, onClick: onPlace, primary: true });
  if (isValidCapture && (chosen.length > 1 || !takesSingles)) {
    buttons.push({ key: 'capture', label: t.scopa.captureButton, onClick: onCapture, primary: true });
  }
  if (chosen.length < 2) return { buttons };
  const sum = chosen.reduce((total, card) => total + card.value, 0);
  return { sum: `${t.scopa.sum}: ${sum}/${selected.value}`, buttons };
}

function celebrationsOf(props: CommonProps, nameOf: (seat: Seat) => string | null): HudCelebration[] {
  const { scopa, setteBello, onScopaShown, onSetteBelloShown } = props;
  return [
    { kind: 'scopa', show: scopa.show, name: nameOf(scopa.player), onComplete: onScopaShown },
    { kind: 'setteBello', show: setteBello.show, name: nameOf(setteBello.player), onComplete: onSetteBelloShown },
  ];
}

/** Not while cards are dealt, nor while the leftovers of a finished round still lie there. */
const inPlay = (snapshot: TableSnapshot, status: string) =>
  status === 'playing' && snapshot.phase === 'playing' && !snapshot.dealStage;

interface WatchControls {
  paused: boolean;
  onTogglePause: () => void;
}

/** Watch mode's only button. */
const pauseButton = ({ paused, onTogglePause }: WatchControls, t: Translation): HudButton => ({
  key: 'pause',
  label: paused ? `▶ ${t.game.resume}` : `⏸ ${t.game.pause}`,
  onClick: onTogglePause,
  primary: paused,
});

export interface ScopaTable3DProps extends CommonProps {
  game: Omit<ScopaTableInput, 'matchKey'>;
  /** The bots by seat; null = the viewer plays there. */
  bots: Record<PlayerId, { aiType: ExtendedAIType; model?: string } | null>;
  /** Token badge and thought bubble of the language models. */
  badges: Record<PlayerId, ReactNode>;
  odds?: ReactNode;
  cardNotes?: Record<string, ReactNode>;
  watch: WatchControls | null;
  onToggleHand: (seat: PlayerId) => void;
  onOpenPile: () => void;
}

export function ScopaTable3D(props: ScopaTable3DProps) {
  const { game, bots, badges, odds, cardNotes, watch, onToggleHand, onOpenPile, handlers, settings, table3d, covered, menu } = props;
  const t = useT();
  const { state } = game;
  const { players, round } = state;
  const matchKey = useMatchKey(state.roundNumber, round.deck.length + players.human.hand.length + players.cpu.hand.length);
  const snapshot = scopaSnapshot({ ...game, matchKey });
  const moveHud = useMoveHud(props.move, snapshot.canAct, true);

  const seat = (id: PlayerId): HudSeat => {
    const bot = bots[id];
    return {
      label: bot
        ? <AIPlayerLabel aiType={bot.aiType} model={bot.model} compact />
        : <><PersonIcon /> {t.common.you}</>,
      name: bot ? formatModelName(bot.aiType, bot.model) : t.common.you,
      pile: settings.showPileStats ? pileFacts(snapshot.piles[id]) : null,
      pileOpens: id === 'human' && !watch,
      model: badges[id],
    };
  };
  const seats = { human: seat('human'), cpu: seat('cpu') };
  // Of the snapshot, like the dot beside the names: nobody's while a catch is being carried off
  const { turn } = snapshot;
  const status = () => {
    if (!turn || !inPlay(snapshot, state.status)) return null;
    if (!watch) return turn === 'human' ? t.game.yourTurn : t.game.thinking(seats.cpu.name);
    return `${t.game.turnOf(seats[turn].name)}${watch.paused ? t.game.pausedSuffix : ''}`;
  };

  const hud: TableHud = {
    seats,
    roundNumber: state.roundNumber,
    status: status(),
    ...moveHud,
    buttons: watch ? [pauseButton(watch, t)] : moveHud.buttons,
    odds,
    cardNotes,
    celebrations: celebrationsOf(props, (id) => (bots[id] ? seats[id].name : null)),
    ...menu,
  };
  const actions: TableActions = watch
    ? { onHandClick: onToggleHand }
    : {
        ...actionsFor(handlers, players.human.hand, round.table),
        onPileClick: (id) => {
          if (id === 'human') onOpenPile();
        },
      };

  return (
    <Table3D
      snapshot={snapshot}
      actions={actions}
      opponent={personaFor(bots.cpu!.aiType)}
      settings={settings}
      hud={hud}
      covered={covered}
      table3d={table3d}
    />
  );
}

export interface ScopaOnlineTable3DProps extends CommonProps {
  game: Omit<ScopaMultiplayerInput, 'matchKey' | 'scopaCards'>;
  names: Record<Seat, string>;
  pileStats: boolean;
  timer?: ReactNode;
  /** Undefined: the host does not allow looking through the piles. */
  onOpenPile?: (seat: Seat) => void;
}

/** The card behind each scopa. The server only counts them, so they are noted as they are played. */
function useScopaCards({ state, moving }: ScopaOnlineTable3DProps['game']): Record<Seat, Card[]> {
  const [cards, setCards] = useState<Record<Seat, Card[]>>({ human: [], cpu: [] });
  const counts = useRef({ human: state.self.scopaCount, cpu: state.opponent.scopaCount });
  const human = state.self.scopaCount;
  const cpu = state.opponent.scopaCount;
  const played = moving?.phase === 'capturing' ? moving : null;
  // Before the table looks at the snapshot (useEngine): the card has to lie across the pile from the start
  useLayoutEffect(() => {
    const before = counts.current;
    counts.current = { human, cpu };
    if (human < before.human || cpu < before.cpu) {
      setCards({ human: [], cpu: [] });
    } else if (played && { human, cpu }[played.player] > before[played.player]) {
      setCards((prev) => ({ ...prev, [played.player]: [...prev[played.player], played.card] }));
    }
  }, [human, cpu, played]);
  return cards;
}

export function ScopaOnlineTable3D(props: ScopaOnlineTable3DProps) {
  const { game, names, pileStats, timer, onOpenPile, handlers, settings, table3d, covered, menu } = props;
  const t = useT();
  const { state } = game;
  const matchKey = useMatchKey(
    state.roundNumber,
    state.round.deckCount + state.self.hand.length + state.opponent.handCount,
  );
  const snapshot = scopaMultiplayerSnapshot({ ...game, matchKey, scopaCards: useScopaCards(game) });
  const moveHud = useMoveHud(props.move, snapshot.canAct, false);
  const { turn } = snapshot;

  const seat = (id: Seat): HudSeat => ({
    label: <><PersonIcon /> {names[id]}</>,
    name: names[id],
    pile: pileStats ? pileFacts(snapshot.piles[id]) : null,
    pileOpens: onOpenPile !== undefined,
  });

  const hud: TableHud = {
    seats: { human: seat('human'), cpu: seat('cpu') },
    roundNumber: state.roundNumber,
    status: turn && inPlay(snapshot, state.status) ? (turn === 'human' ? t.game.yourTurn : t.game.turnOf(names.cpu)) : null,
    ...moveHud,
    timer,
    celebrations: celebrationsOf(props, (id) => (id === 'human' ? null : names.cpu)),
    ...menu,
  };

  return (
    <Table3D
      snapshot={snapshot}
      actions={{ ...actionsFor(handlers, state.self.hand, state.round.table), onPileClick: onOpenPile }}
      opponent={personaFor('multiplayer')}
      settings={settings}
      hud={hud}
      covered={covered}
      table3d={table3d}
    />
  );
}
