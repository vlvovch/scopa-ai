import { useEffect, useRef, type RefObject } from 'react';
import { DenariIcon, SetteBelloIndicator, StarIcon } from '../../components/Table/PileIcons';
import { useT } from '../../i18n/LanguageContext';
import { SEATS, type Seat, type TableSnapshot } from '../contract';
import { LABEL_MARGIN } from '../cards/layout';
import type { Point, TableEngine, TableLabels } from '../TableEngine';
import type { PileFacts, TableHud } from './hud';
import styles from './PlaceLabels.module.css';

const BROOM = '🧹';

/** From the window's edge. */
const MARGIN = `${LABEL_MARGIN}px`;

/**
 * Centres a label on its place, but keeps it inside the window. Its own size
 * (the 100%) is left to the style: asking for it would lay out the page again
 * for every label, in every frame in which the camera moves.
 */
function place(label: HTMLElement | null, point: Point | null, { width, height }: TableLabels['size']) {
  if (!label) return;
  label.style.visibility = point ? 'visible' : 'hidden';
  if (!point) return;
  const x = `min(${width}px - 100% - ${MARGIN}, max(${MARGIN}, ${Math.round(point.x)}px - 50%))`;
  const y = `min(${height}px - 100% - ${MARGIN}, ${Math.round(point.y)}px - 50%)`;
  label.style.transform = `translate(${x}, ${y})`;
}

/** The same words and symbols as under the piles of the 2D table. */
function Facts({ facts }: { facts: PileFacts }) {
  const t = useT();
  return (
    <>
      <span>{t.table.cardsCount(facts.cards)}</span>
      <span className={styles.stats}>
        {facts.coins !== undefined && (
          <span title={t.table.denariTitle} className={styles.fact}>
            <DenariIcon size={16} />
            {facts.coins}
          </span>
        )}
        {!!facts.scopas && (
          <span title={t.table.scopaCount(facts.scopas)} className={styles.fact}>
            {BROOM}
            <span>{facts.scopas}</span>
          </span>
        )}
        {facts.setteBello && (
          <span title={t.table.setteBelloTitle} className={styles.setteBello}>
            <SetteBelloIndicator />
          </span>
        )}
        {facts.points !== undefined && (
          <span title={t.briscola.pointsCaptured} className={styles.fact}>
            <StarIcon />
            {facts.points}
          </span>
        )}
      </span>
    </>
  );
}

/** Small labels that stay with the deck and the two piles. */
export function PlaceLabels({ engine, snapshot, hud, onPileClick }: {
  engine: TableEngine;
  snapshot: TableSnapshot;
  hud: TableHud;
  onPileClick?: (seat: Seat) => void;
}) {
  const t = useT();
  const deck = useRef<HTMLDivElement>(null);
  const human = useRef<HTMLElement>(null);
  const cpu = useRef<HTMLElement>(null);

  useEffect(
    () => engine.onLabels((labels) => {
      place(deck.current, labels.deck, labels.size);
      place(human.current, labels.pileHuman, labels.size);
      place(cpu.current, labels.pileCpu, labels.size);
    }),
    [engine],
  );

  // The table finds a place for the player's label between the cards: with every size of text, and whatever it says
  const opens = !!onPileClick && hud.seats.human.pileOpens;
  useEffect(() => {
    const label = human.current;
    if (!label) return;
    const observer = new ResizeObserver(([{ borderBoxSize }]) => {
      const size = borderBoxSize?.[0];
      // Nothing while it is hidden
      if (size?.inlineSize) engine.setPileLabel({ width: size.inlineSize, height: size.blockSize });
    });
    observer.observe(label);
    return () => observer.disconnect();
  }, [engine, opens]);

  return (
    <>
      <div ref={deck} className={styles.label} hidden={snapshot.deckCount === 0} title={t.table3d.deckLeft(snapshot.deckCount)}>
        <span className={styles.fact}>{snapshot.deckCount}</span>
      </div>
      {SEATS.map((seat) => {
        const { pile, pileOpens, name } = hud.seats[seat];
        const ref = seat === 'human' ? human : cpu;
        const hidden = !pile || pile.cards === 0;
        const className = seat === 'cpu' ? `${styles.label} ${styles.cpu}` : styles.label;
        return pileOpens && onPileClick ? (
          <button
            key={seat}
            type="button"
            ref={ref as RefObject<HTMLButtonElement>}
            className={className}
            hidden={hidden}
            aria-label={seat === 'human' ? t.table3d.yourPile : t.table3d.pileOf(name)}
            onClick={() => onPileClick(seat)}
          >
            {pile && <Facts facts={pile} />}
          </button>
        ) : (
          <div key={seat} ref={ref as RefObject<HTMLDivElement>} className={className} hidden={hidden}>
            {pile && <Facts facts={pile} />}
          </div>
        );
      })}
      {/* Never placed, so never seen. The first broom keeps the browser looking for its picture, and must not do so in the frame of a scopa */}
      {SEATS.some((seat) => hud.seats[seat].pile?.scopas !== undefined) && <div className={styles.label} aria-hidden="true">{BROOM}</div>}
    </>
  );
}
