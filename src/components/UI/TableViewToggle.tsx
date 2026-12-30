// "Table: Classic | 3D", the choice between the two views of the table.
// Used on both start screens and in Settings; the small button for
// switching during a game is TableViewButton (GameControls, 3D HUD).

import { TABLE_VIEWS, type TableView } from '../../hooks/useSettings';
import { useT } from '../../i18n/LanguageContext';
import { HAS_TABLE_3D } from '../../platform/native';
import { preloadTable3D } from '../../table3d/ui/load';
import { askForPortraits, CPU_SITTERS } from '../../table3d/ui/portraits';
import styles from './TableViewToggle.module.css';

interface TableViewToggleProps {
  value: TableView;
  onChange: (view: TableView) => void;
  /** Start screens: with its caption, centred above the start button. */
  withCaption?: boolean;
}

/** The table seen from above / from the player's chair. */
function ViewIcon({ view }: { view: TableView }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {view === '2d' ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <rect x="8" y="9" width="3.2" height="6" rx="0.6" />
          <rect x="13" y="9" width="3.2" height="6" rx="0.6" />
        </>
      ) : (
        <>
          <circle cx="12" cy="6" r="3" />
          <path d="M7.5 13.5a4.5 4.5 0 0 1 9 0" />
          <path d="M6 13.5h12l3.5 6.5h-19z" />
        </>
      )}
    </svg>
  );
}

export function TableViewToggle({ value, onChange, withCaption = false }: TableViewToggleProps) {
  const t = useT();
  if (!HAS_TABLE_3D) return null;
  const control = (
    <div role="group" aria-label={t.table3d.view} className={styles.toggle} data-testid="table-view-toggle">
      {TABLE_VIEWS.map((view) => {
        const active = view === value;
        // Whoever chooses "3D" on the start screen sees portraits next. Not when the pointer or the
        // keyboard only passes on its way to the start button: the classic table needs none
        const lookAhead = withCaption && view === '3d' && !active ? () => askForPortraits(CPU_SITTERS) : undefined;
        return (
          <button
            key={view}
            type="button"
            className={`${styles.option} ${active ? styles.selected : ''}`}
            aria-pressed={active}
            data-view={view}
            title={view === '3d' ? t.table3d.threeDTitle : t.table3d.classicTitle}
            onPointerDown={lookAhead}
            onClick={() => {
              if (active) return;
              // On the start screen the 3D code comes while the player is still choosing
              if (view === '3d') {
                lookAhead?.();
                preloadTable3D();
              }
              onChange(view);
            }}
          >
            <ViewIcon view={view} />
            {view === '3d' ? t.table3d.threeD : t.table3d.classic}
          </button>
        );
      })}
    </div>
  );
  if (!withCaption) return control;
  return (
    <div className={styles.captioned}>
      <span className={styles.caption}>{t.table3d.view}</span>
      {control}
    </div>
  );
}

/** One icon button that switches to the other view during a game. */
export function TableViewButton({ value, onChange, className }: {
  value: TableView;
  onChange: (view: TableView) => void;
  /** The look of the buttons around it. */
  className: string;
}) {
  const t = useT();
  if (!HAS_TABLE_3D) return null;
  const target: TableView = value === '3d' ? '2d' : '3d';
  const label = target === '3d' ? t.table3d.switchTo3d : t.table3d.switchTo2d;
  return (
    <button
      type="button"
      className={className}
      onClick={() => onChange(target)}
      title={label}
      aria-label={label}
      data-testid="table-view-button"
    >
      <ViewIcon view={target} />
    </button>
  );
}
