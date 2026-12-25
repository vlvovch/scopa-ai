import { AnimatePresence, motion } from 'framer-motion';
import { useT } from '../../i18n/LanguageContext';
import type { HudCelebration } from './hud';
import styles from './Celebration.module.css';

/** "Scopa!" across the table, under the opponent's face: it has a reaction to show. */
export function Celebration({ kind, show, name, onComplete }: HudCelebration) {
  const t = useT();
  return (
    <AnimatePresence onExitComplete={onComplete}>
      {show && (
        <motion.div
          className={`${styles.banner} ${kind === 'setteBello' ? styles.setteBello : ''}`}
          role="status"
          initial={{ opacity: 0, scale: 0.7, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, y: -18, transition: { duration: 0.28 } }}
          transition={{ type: 'spring', stiffness: 300, damping: 17 }}
        >
          <span className={styles.word}>{kind === 'scopa' ? t.table3d.scopa : t.table3d.setteBello}</span>
          <svg className={styles.stroke} viewBox="0 0 300 16" preserveAspectRatio="none" aria-hidden="true">
            <motion.path
              d="M4 11C70 3 190 2 296 7"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45, delay: 0.12, ease: 'easeOut' }}
            />
          </svg>
          <span className={styles.who}>
            {kind === 'scopa' ? t.celebrate.sweptTable(name) : t.celebrate.capturedSetteBello(name)}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
