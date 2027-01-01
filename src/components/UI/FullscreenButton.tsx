// The whole screen for the game and back, where the browser can do that
// (platform/fullscreen.ts). On the start screens beside the gear, in the
// controls of the 2D table and of the 3D table. It stays on from the start
// screen into the game.

import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { useT } from '../../i18n/LanguageContext';
import { isFullscreen, offersFullscreen, onFullscreenChange, toggleFullscreen } from '../../platform/fullscreen';

export interface Fullscreen {
  label: string;
  icon: ReactNode;
  toggle: () => void;
}

/** What the button says and does now, or null where there is none. */
export function useFullscreen(): Fullscreen | null {
  const t = useT();
  const on = useSyncExternalStore(onFullscreenChange, isFullscreen, () => false);
  if (!offersFullscreen()) return null;
  return {
    label: on ? t.controls.exitFullscreen : t.controls.fullscreen,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {on
          ? <path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" />
          : <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />}
      </svg>
    ),
    toggle: () => void toggleFullscreen(),
  };
}

export function FullscreenButton({ className, style }: { className?: string; style?: CSSProperties }) {
  const fullscreen = useFullscreen();
  if (!fullscreen) return null;
  const { label, icon, toggle } = fullscreen;
  return (
    <button type="button" className={className} style={style} onClick={toggle} title={label} aria-label={label} data-testid="fullscreen-button">
      {icon}
    </button>
  );
}

/** On the start screens, beside the gear in the top left corner. */
export function StartFullscreenButton() {
  return (
    <FullscreenButton
      style={{
        position: 'fixed',
        top: 'calc(0.75rem + var(--safe-top, 0px))',
        left: '4rem',
        zIndex: 50,
        display: 'flex',
        padding: '6px 10px',
        color: 'var(--color-text-secondary)',
        background: 'rgba(0, 0, 0, 0.3)',
        border: 'none',
        borderRadius: '10px',
        cursor: 'pointer',
        backdropFilter: 'blur(2px)',
      }}
    />
  );
}
