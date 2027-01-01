import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useT } from '../../i18n/LanguageContext';
import {
  QuitIcon, RestartIcon, RulesIcon, SettingsIcon, StatsIcon,
} from '../../components/UI/GameControls';
import { useFullscreen } from '../../components/UI/FullscreenButton';
import { TableViewButton } from '../../components/UI/TableViewToggle';
import type { TableHud } from './hud';
import styles from './Controls.module.css';

interface Item {
  key: string;
  label: string;
  icon: ReactNode;
  onClick: () => void;
}

/** Top right: the buttons of the 2D game's controls; on phones all but one in a menu. */
export function Controls({ hud, onLeave }: { hud: TableHud; onLeave: () => void }) {
  const t = useT();
  const fullscreen = useFullscreen();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const items: Item[] = [
    {
      key: 'new',
      label: hud.onQuitGame ? t.controls.restartGame : t.controls.newGame,
      icon: <RestartIcon />,
      onClick: hud.onNewGame,
    },
    { key: 'rules', label: t.controls.rules, icon: <RulesIcon />, onClick: hud.onOpenRules },
    { key: 'stats', label: t.controls.statistics, icon: <StatsIcon />, onClick: hud.onOpenStats },
    { key: 'settings', label: t.controls.settings, icon: <SettingsIcon />, onClick: hud.onOpenSettings },
  ];
  if (fullscreen) {
    items.push({ key: 'fullscreen', label: fullscreen.label, icon: fullscreen.icon, onClick: fullscreen.toggle });
  }
  if (hud.onQuitGame) {
    items.push({ key: 'quit', label: t.controls.quitGame, icon: <QuitIcon />, onClick: hud.onQuitGame });
  }

  return (
    <div className={styles.controls} ref={menu}>
      <TableViewButton value="3d" onChange={onLeave} className={styles.button} />
      <button
        type="button"
        className={`${styles.button} ${styles.menuButton}`}
        aria-expanded={open}
        aria-label={t.table3d.menu}
        title={t.table3d.menu}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <div className={`${styles.items} ${open ? styles.open : ''}`}>
        {items.map(({ key, label, icon, onClick }) => (
          <button
            key={key}
            type="button"
            className={styles.button}
            data-quit={key === 'quit' || undefined}
            title={label}
            aria-label={label}
            onClick={() => {
              setOpen(false);
              onClick();
            }}
          >
            {icon}
            <span className={styles.label} aria-hidden="true">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
