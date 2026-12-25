import type { TableHud } from './hud';
import styles from './TurnPanel.module.css';

/** Beside the hand (above it on phones held upright): whose turn it is, and the moves that need a button. */
export function TurnPanel({ hud }: { hud: TableHud }) {
  return (
    <div className={styles.panel}>
      {hud.timer && <div className={styles.timer}>{hud.timer}</div>}
      {hud.status && <div className={styles.status} role="status">{hud.status}</div>}
      {(hud.sum || hud.buttons.length > 0) && (
        <div className={styles.moves} data-moves>
          {hud.sum && <span className={styles.sum}>{hud.sum}</span>}
          {hud.buttons.map(({ key, label, onClick, primary }) => (
            <button key={key} type="button" className={primary ? styles.primary : styles.plain} onClick={onClick}>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
