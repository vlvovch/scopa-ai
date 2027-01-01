// Step 10.3: Game Controls Component

import type { ReactNode } from 'react';
import type { TableView } from '../../hooks/useSettings';
import { useT } from '../../i18n/LanguageContext';
import { FullscreenButton } from './FullscreenButton';
import { TableViewButton } from './TableViewToggle';
import styles from './GameControls.module.css';

interface GameControlsProps {
  onNewGame: () => void;
  onOpenSettings: () => void;
  onOpenStats: () => void;
  onOpenRules: () => void;
  /** For multiplayer: request restart instead of new game */
  onRequestRestart?: () => void;
  /** For multiplayer: quit and leave the game */
  onQuitGame?: () => void;
  /** Whether in multiplayer mode */
  isMultiplayer?: boolean;
  /** Switch to the other view of the table (3D) without leaving the game */
  onChangeView: (view: TableView) => void;
}

function Icon({ children, ...stroke }: { children: ReactNode; strokeLinecap?: 'round'; strokeLinejoin?: 'round' }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...stroke}>
      {children}
    </svg>
  );
}

export function RestartIcon() {
  return (
    <Icon>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </Icon>
  );
}

export function RulesIcon() {
  return (
    <Icon strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </Icon>
  );
}

export function StatsIcon() {
  return (
    <Icon>
      <path d="M18 20V10" />
      <path d="M12 20V4" />
      <path d="M6 20v-6" />
    </Icon>
  );
}

export function SettingsIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </Icon>
  );
}

export function QuitIcon() {
  return (
    <Icon>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </Icon>
  );
}

export function GameControls({
  onNewGame,
  onOpenSettings,
  onOpenStats,
  onOpenRules,
  onRequestRestart,
  onQuitGame,
  isMultiplayer = false,
  onChangeView,
}: GameControlsProps) {
  const t = useT();
  const viewButton = (look: string) => <TableViewButton value="2d" onChange={onChangeView} className={look} />;
  return (
    <div className={styles.controls}>
      {/* Row 1: Game actions */}
      <div className={styles.row}>
        {/* In multiplayer: show restart button */}
        {isMultiplayer ? (
          <button
            className={styles.button}
            onClick={onRequestRestart}
            title={t.controls.restartGame}
          >
            <RestartIcon />
          </button>
        ) : (
          <button
            className={styles.button}
            onClick={onNewGame}
            title={t.controls.newGame}
          >
            <RestartIcon />
          </button>
        )}
        <button
          className={styles.button}
          onClick={onOpenRules}
          title={t.controls.rules}
        >
          <RulesIcon />
        </button>
        <button
          className={styles.button}
          onClick={onOpenStats}
          title={t.controls.statistics}
        >
          <StatsIcon />
        </button>
        <button
          className={styles.button}
          onClick={onOpenSettings}
          title={t.controls.settings}
        >
          <SettingsIcon />
        </button>
        {!isMultiplayer && viewButton(`${styles.button} ${styles.ifRoom}`)}
        {!isMultiplayer && <FullscreenButton className={`${styles.button} ${styles.notOnPhones}`} />}
      </div>
      {/* Row 2 in multiplayer (below the first one on phones): Quit first, where it has always been */}
      {isMultiplayer && (
        <div className={styles.row}>
          <button
            className={`${styles.button} ${styles.quitButton}`}
            onClick={onQuitGame}
            title={t.controls.quitGame}
          >
            <QuitIcon />
          </button>
          {viewButton(styles.button)}
          <FullscreenButton className={styles.button} />
        </div>
      )}
    </div>
  );
}
