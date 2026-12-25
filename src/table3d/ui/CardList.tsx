import { useEffect, useLayoutEffect, useRef } from 'react';
import { useT } from '../../i18n/LanguageContext';
import { SEATS, type TableActions, type TableCard, type TableSnapshot } from '../contract';
import type { TableEngine } from '../TableEngine';
import { cardName } from './cardName';
import type { TableHud } from './hud';
import styles from './CardList.module.css';

type ListName = 'hand' | 'table';

/** The buttons in the TurnPanel. */
const MOVES = '[data-moves]';

/**
 * The cards as buttons, for the keyboard and for screen readers. Nothing to
 * see here: the card in focus stands out on the 3D table instead. The other
 * buttons, which have no such counterpart, show up while they have the focus.
 */
export function CardList({ engine, snapshot, actions, hud }: {
  engine: TableEngine;
  snapshot: TableSnapshot;
  actions: TableActions;
  hud: TableHud;
}) {
  const t = useT();
  const { selection, canAct, handFaceUp, hands, table, piles } = snapshot;

  const lists = useRef<Record<ListName, HTMLUListElement | null>>({ hand: null, table: null });
  /** `atMoves`: the focus went on to the buttons that make a move with this card. */
  const focused = useRef<{ list: ListName; id: string; index: number; atMoves: boolean } | null>(null);

  // A card that is played or taken goes, and its button with it, and so do the
  // buttons that make a move. React does not report that as a blur, and the
  // browser drops the focus: it moves on to the card that is in this place
  // now, or waits at the empty list.
  useLayoutEffect(() => {
    const was = focused.current;
    if (!was) return;
    const index = (was.list === 'hand' ? hands.human : table).findIndex((card) => card.id === was.id);
    if (index >= 0) {
      was.index = index;
      if (!was.atMoves) return;
    } else engine.setHover(null);
    const active = document.activeElement;
    if (active?.closest(MOVES)) return;
    focused.current = null;
    const list = lists.current[was.list];
    if (!list || active !== document.body) return;
    const buttons = list.querySelectorAll('button');
    (buttons[Math.min(was.index, buttons.length - 1)] ?? list).focus({ preventScroll: true });
  }, [hands.human, table, hud.buttons, engine]);

  useEffect(() => () => engine.setHover(null), [engine]);

  const list = (
    name: ListName, cards: TableCard[], label: string, isPressed: (id: string) => boolean, onClick?: (id: string) => void,
  ) => (
    <ul
      ref={(element) => {
        lists.current[name] = element;
      }}
      aria-label={label}
      tabIndex={-1}
    >
      {cards.map((card, index) => (
        <li key={card.id}>
          <button
            type="button"
            aria-pressed={isPressed(card.id)}
            // Not `disabled`: focus must survive the opponent's turn
            aria-disabled={!canAct || !onClick}
            onClick={() => canAct && onClick?.(card.id)}
            onFocus={() => {
              focused.current = { list: name, id: card.id, index, atMoves: false };
              engine.setHover(card.id);
            }}
            onBlur={({ relatedTarget }) => {
              if (focused.current && relatedTarget?.closest(MOVES)) focused.current.atMoves = true;
              else focused.current = null;
              engine.setHover(null);
            }}
          >
            {cardName(card, t)}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <div className={styles.cards}>
        {handFaceUp.human && list('hand', hands.human, t.table3d.yourHand, (id) => selection.handCardId === id, actions.onHandCardClick)}
        {list('table', table, t.table3d.cardsOnTable, (id) => selection.chosenIds.includes(id), actions.onTableCardClick)}
      </div>
      {/* With the statistics on, the label at the pile is the button (PlaceLabels) */}
      {actions.onPileClick && SEATS.map((seat) => {
        const { pile, pileOpens, name } = hud.seats[seat];
        return pileOpens && !pile && piles[seat].cards.length > 0 && (
          <button key={seat} type="button" className={styles.aside} onClick={() => actions.onPileClick!(seat)}>
            {seat === 'human' ? t.table3d.yourPile : t.table3d.pileOf(name)}
          </button>
        );
      })}
      {actions.onHandClick && (['cpu', 'human'] as const).map((seat) => (
        <button
          key={seat}
          type="button"
          className={styles.aside}
          aria-pressed={handFaceUp[seat]}
          onClick={() => actions.onHandClick!(seat)}
        >
          {hud.seats[seat].name}: {t.table3d.showHands}
        </button>
      ))}
      <button type="button" className={styles.aside} onClick={() => engine.pokeOpponent()}>{t.table3d.pokeOpponent}</button>
    </>
  );
}
