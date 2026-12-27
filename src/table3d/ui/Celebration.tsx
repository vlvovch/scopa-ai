import { AnimatePresence, usePresence } from 'framer-motion';
import { useEffect, type AnimationEvent } from 'react';
import { useT } from '../../i18n/LanguageContext';
import type { HudCelebration } from './hud';
import styles from './Celebration.module.css';

/** A banner that leaves (0.28 s) is gone after this at the latest: the game goes on half a second after it began to. */
const GONE_MS = 450;

/** "Scopa!" across the table, under the opponent's face: it has a reaction to show. */
export function Celebration({ show, onComplete, ...banner }: HudCelebration) {
  return <AnimatePresence onExitComplete={onComplete}>{show && <Banner {...banner} />}</AnimatePresence>;
}

/**
 * Painted once and then only moved and faded, all of it by the style sheet:
 * the browser does that beside the page, which has the coins or the broom to
 * see to. For the same reason the stroke is uncovered and not drawn.
 */
function Banner({ kind, name }: Pick<HudCelebration, 'kind' | 'name'>) {
  const t = useT();
  const [isPresent, leave] = usePresence();
  // The stroke's animations come by here as well
  const onAnimationEnd = ({ target, currentTarget }: AnimationEvent) => {
    if (target === currentTarget && !isPresent) leave();
  };
  // In a hidden tab the end of an animation is not told, nor where a browser is made to show none
  useEffect(() => {
    if (isPresent) return;
    const timer = window.setTimeout(leave, GONE_MS);
    return () => window.clearTimeout(timer);
  }, [isPresent, leave]);
  return (
    <div
      className={`${styles.banner} ${kind === 'setteBello' ? styles.setteBello : ''} ${isPresent ? '' : styles.leaving}`}
      role="status"
      onAnimationEnd={onAnimationEnd}
    >
      <span className={styles.word}>{kind === 'scopa' ? t.table3d.scopa : t.table3d.setteBello}</span>
      <span className={styles.stroke} aria-hidden="true">
        <svg viewBox="0 0 300 16" preserveAspectRatio="none">
          <path d="M4 11C70 3 190 2 296 7" />
        </svg>
      </span>
      <span className={styles.who}>
        {kind === 'scopa' ? t.celebrate.sweptTable(name) : t.celebrate.capturedSetteBello(name)}
      </span>
    </div>
  );
}
