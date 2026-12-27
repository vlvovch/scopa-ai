import { useLayoutEffect, useState } from 'react';
import { SPEED_MULTIPLIER, type AnimationSpeed } from '../../hooks/useSettings';
import type { Translation } from '../../i18n/en';
import { useT } from '../../i18n/LanguageContext';
import type { TableSnapshot } from '../contract';
import type { TableHud } from './hud';
import { type Said, type Shown, TurnTeller } from './turnText';
import styles from './TurnPanel.module.css';

function useTurn(snapshot: TableSnapshot, { company }: TableHud, speed: number): Shown | null {
  const [teller] = useState(() => new TurnTeller());
  const [shown, setShown] = useState<Shown | null>(null);
  // In step with the figure and the cards, which hear of the snapshot at the same moment (useEngine)
  useLayoutEffect(() => {
    let timer = 0;
    const look = () => {
      const now = performance.now();
      setShown(teller.update(now, snapshot, company, speed));
      if (teller.next < Infinity) timer = window.setTimeout(look, teller.next - now + 1);
    };
    look();
    return () => window.clearTimeout(timer);
  }, [teller, snapshot, company, speed]);
  return shown;
}

function words({ what, seat }: Said, { seats, paused }: TableHud, t: Translation): string {
  const { name } = seats[seat];
  switch (what) {
    case 'yours': return t.game.yourTurn;
    case 'thinks': return t.game.thinking(name);
    case 'plays': return `${name} ${t.briscola.playsSuffix}`;
    case 'turn': return t.game.turnOf(name) + (paused ? t.game.pausedSuffix : '');
    // Online the player has a name as well: "Anna takes it"
    case 'takes': return `${name} ${t.briscola.takesIt(name === t.common.you)}`;
    case 'over': return t.briscola.roundOver;
  }
}

interface TurnPanelProps {
  snapshot: TableSnapshot;
  hud: TableHud;
  speed: AnimationSpeed;
}

/** Beside the hand (above it on phones held upright): whose turn it is, and the moves that need a button. */
export function TurnPanel({ snapshot, hud, speed }: TurnPanelProps) {
  const t = useT();
  const shown = useTurn(snapshot, hud, SPEED_MULTIPLIER[speed]);
  const text = shown ? words(shown, hud, t) : '';
  return (
    <div className={styles.panel}>
      {hud.timer && <div className={styles.timer}>{hud.timer}</div>}
      {/* Keeps its line when there is nothing to say, or the buttons and the timer would jump */}
      <div className={text ? styles.status : `${styles.status} ${styles.silent}`} aria-hidden="true">{text || '\u00a0'}</div>
      {/* Only what concerns the player: not every step of every move */}
      <div className="sr-only" role="status">{shown?.heard ? text : ''}</div>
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
