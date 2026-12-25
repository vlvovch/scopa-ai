import { useT } from '../../i18n/LanguageContext';
import type { TableSnapshot } from '../contract';
import { cardName } from './cardName';
import type { TableHud } from './hud';
import { SuitIcon } from './SuitIcon';
import styles from './ScorePlate.module.css';

/** Top left: the names, the score, the round; with the odds panel below it. */
export function ScorePlate({ snapshot, hud }: { snapshot: TableSnapshot; hud: TableHud }) {
  const t = useT();
  return (
    <div className={styles.corner}>
      <section className={styles.plate} aria-label={`${t.scoreBoard.round} ${hud.roundNumber}`}>
        {(['cpu', 'human'] as const).map((seat) => (
          <div key={seat} className={styles.seat} data-turn={snapshot.turn === seat || undefined}>
            <span className={styles.name}>{hud.seats[seat].label}</span>
            <span className={styles.score}>{snapshot.scores[seat]}</span>
          </div>
        ))}
        <div className={styles.match}>
          <span>{t.scoreBoard.round} {hud.roundNumber}</span>
          <span>{t.scoreBoard.playingTo(snapshot.targetScore)}</span>
        </div>
        {hud.trumpSuit && (
          <div className={styles.trump} title={t.table3d.trump}>
            <SuitIcon suit={hud.trumpSuit} className={styles.trumpIcon} />
            <span>
              {t.table3d.trump}: {t.table3d.suits[hud.trumpSuit]}
              {/* Everybody sees the card itself under the deck */}
              {snapshot.trump && <span className="sr-only"> ({cardName(snapshot.trump, t)})</span>}
            </span>
          </div>
        )}
      </section>
      {(hud.seats.cpu.model || hud.seats.human.model) && (
        <div className={styles.models}>
          {hud.seats.cpu.model}
          {hud.seats.human.model}
        </div>
      )}
      {hud.odds && <div className={styles.odds}>{hud.odds}</div>}
    </div>
  );
}
