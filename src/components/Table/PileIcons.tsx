// The symbols of the pile statistics, the same at the 2D and the 3D table.

import { assetUrl } from '../../assetUrl';
import { useDeck } from '../../contexts/DeckContext';
import styles from './CapturedPile.module.css';

// Denari (Coins) icon using authentic SVG from deck
export function DenariIcon({ size = 14 }: { size?: number }) {
  const deckType = useDeck();
  const coinPath = assetUrl(`/cards/${deckType}/suits/coins.svg`);
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} style={{ verticalAlign: 'middle' }}>
      <image href={coinPath} x="2" y="2" width="20" height="20" />
    </svg>
  );
}

// Sette Bello indicator with "7" and coin icon
export function SetteBelloIndicator() {
  const deckType = useDeck();
  const coinPath = assetUrl(`/cards/${deckType}/suits/coins.svg`);
  return (
    <span className={styles.setteBelloContent}>
      <span>7</span>
      <svg viewBox="0 0 24 24" width={12} height={12} style={{ verticalAlign: 'middle', marginLeft: '1px' }}>
        <image href={coinPath} x="2" y="2" width="20" height="20" />
      </svg>
    </span>
  );
}

// Star icon for the points pill in Briscola's pile stats row — matches the
// visual weight of Scopa's DenariIcon so the two games look consistent.
export function StarIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="var(--color-accent)"
      aria-hidden="true"
    >
      <path d="M12 2.5 14.6 9 21.5 9.5 16.2 14 17.8 20.7 12 17 6.2 20.7 7.8 14 2.5 9.5 9.4 9z" />
    </svg>
  );
}
