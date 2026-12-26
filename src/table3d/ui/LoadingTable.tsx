import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n/LanguageContext';
import type { ClothId, Suit } from '../contract';
import { SuitIcon } from './SuitIcon';
import styles from './LoadingTable.module.css';

const SUITS: readonly Suit[] = ['coins', 'cups', 'swords', 'clubs'];
/** After this long the way back to the classic table is offered. */
const PATIENCE_MS = 6000;
/** As long as the fade in the stylesheet. */
const FADE_MS = 500;

/** The table's edge as the camera shows it. */
const EDGE = 'M-179 885 171 413Q205 367 296 367H984Q1075 367 1109 413L1459 885Z';
/** The stripes of a checked cloth in the same view: along the table, and across it. */
const across = (z: number) => Math.round(12125 / (16.9 - z) - 219);
const STRIPES = [
  Array.from({ length: 14 }, (_, i) => `M640-219 ${127 * i - 186} 900h64Z`).join(''),
  Array.from({ length: 10 }, (_, i) => `M-200 ${across(1.1 * i - 4.4)}H1480V${across(1.1 * i - 3.85)}H-200Z`).join(''),
];

/** While the 3D table is laid: its outline in the dark, on which the four suits light up. */
export function LoadingTable({ cloth, fraction, done, onGiveUp }: {
  /** The one that will lie on the table. */
  cloth: ClothId;
  /** 0..1 */
  fraction: number;
  /** Fades away and leaves the table to the player. */
  done: boolean;
  onGiveUp: () => void;
}) {
  const t = useT();
  const [slow, setSlow] = useState(false);
  const [gone, setGone] = useState(false);
  // At a table that was ready before the first picture there is nothing to fade away
  const seen = useRef(false);
  useEffect(() => {
    if (done) return;
    const frame = requestAnimationFrame(() => {
      seen.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [done]);
  useEffect(() => {
    setGone(false);
    setSlow(false);
    const timer = setTimeout(() => (done ? setGone(true) : setSlow(true)), done ? FADE_MS : PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [done]);
  if (done && (gone || !seen.current)) return null;
  const latest = Math.min(SUITS.length - 1, Math.floor(fraction * SUITS.length));
  return (
    <div className={`${styles.screen} ${done ? styles.leaving : ''}`} data-testid="table3d-loading">
      {/* Where the table will appear, so that the scene fades in over it */}
      <svg className={styles.table} viewBox="0 0 1280 720" data-cloth={cloth} aria-hidden="true">
        <clipPath id="loading-table">
          <path d={EDGE} />
        </clipPath>
        <path className={styles.wood} d={EDGE} />
        <path className={styles.cloth} d="M-129 885 200 413Q223 380 288 380H992Q1057 380 1080 413L1409 885Z" />
        <path className={styles.seam} d="M-67 885 227 425Q246 397 301 397H979Q1034 397 1053 425L1347 885" />
        <g className={styles.stripes} clipPath="url(#loading-table)">
          {STRIPES.map((d) => <path key={d} d={d} />)}
        </g>
      </svg>
      <div
        className={styles.suits}
        role="progressbar"
        aria-label={t.table3d.loadingLabel}
        aria-valuenow={Math.round(fraction * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {SUITS.map((suit, i) => (
          // The latest one breathes: some steps take a while, and nothing here should look stuck
          <span key={suit} className={i > latest ? styles.unlit : i === latest ? styles.latest : styles.lit}>
            <SuitIcon suit={suit} />
          </span>
        ))}
      </div>
      <p className={styles.text}>{t.table3d.loading}</p>
      {/* Always there, so that the suits do not jump when it appears */}
      <button
        type="button"
        className={`${styles.giveUp} ${slow && !done ? styles.offered : ''}`}
        disabled={!slow || done}
        onClick={onGiveUp}
      >
        {t.table3d.switchTo2d}
      </button>
    </div>
  );
}
