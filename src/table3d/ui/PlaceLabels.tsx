import { useEffect, useRef, type RefObject } from 'react';
import { DenariIcon, SetteBelloIndicator, StarIcon } from '../../components/Table/PileIcons';
import { useT } from '../../i18n/LanguageContext';
import { SEATS, type Seat, type TableSnapshot } from '../contract';
import type { Point, TableEngine } from '../TableEngine';
import type { PileFacts, TableHud } from './hud';
import styles from './PlaceLabels.module.css';

const MARGIN = 8;

/** Centres a label on its place, but keeps it inside the window. */
function place(label: HTMLElement | null, point: Point | null) {
  if (!label) return;
  label.style.visibility = point ? 'visible' : 'hidden';
  if (!point) return;
  const half = label.offsetWidth / 2 + MARGIN;
  const width = label.parentElement!.clientWidth;
  const bottom = label.parentElement!.clientHeight - label.offsetHeight / 2 - MARGIN;
  const x = Math.min(width - half, Math.max(half, point.x));
  label.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.min(bottom, point.y))}px) translate(-50%, -50%)`;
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
            🧹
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
      place(deck.current, labels.deck);
      place(human.current, labels.pileHuman);
      place(cpu.current, labels.pileCpu);
    }),
    [engine],
  );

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
    </>
  );
}
