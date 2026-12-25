// Step 7.6: CapturedPile Component with enhanced stats

import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Card as CardType, PlayerId } from '../../games/scopa/types';
import type { ExtendedAIType } from '../../games/scopa/ai';
import { CardBack } from '../Card/CardImage';
import { AIPlayerLabel } from '../UI/AIPlayerLabel';
import { DenariIcon, SetteBelloIndicator } from './PileIcons';
import { useT } from '../../i18n/LanguageContext';
import styles from './CapturedPile.module.css';

interface CapturedPileProps {
  /** Cards in the captured pile */
  cards: CardType[];
  /** Number of scopas scored this round */
  scopaCount: number;
  /** Which player's pile this is */
  player: PlayerId;
  /** Optional custom label (for spectator mode, fallback if aiType not provided) */
  playerLabel?: string;
  /** AI type for this player (for rendering proper icon) */
  aiType?: ExtendedAIType;
  /** Model ID for LLM AIs */
  aiModel?: string;
  /** Optional click handler (for viewing captured cards) */
  onClick?: () => void;
  /** Override card count for multiplayer (when actual cards aren't available) */
  capturedCount?: number;
  /** Override coins count for multiplayer */
  coinsCount?: number;
  /** Override hasSetteBello for multiplayer */
  hasSetteBello?: boolean;
  /** Whether to show stats (coins, sette bello, scopas) - defaults to true */
  showStats?: boolean;
}

export function CapturedPile({
  cards,
  scopaCount,
  player,
  playerLabel,
  aiType,
  aiModel,
  onClick,
  capturedCount,
  coinsCount: coinsCountOverride,
  hasSetteBello: hasSetteBelloOverride,
  showStats = true,
}: CapturedPileProps) {
  const t = useT();
  // Use capturedCount if provided (multiplayer mode), otherwise use cards.length
  const cardCount = capturedCount ?? cards.length;

  // Calculate visual stack depth based on card count (max 6 layers)
  // More cards = thicker stack appearance
  const stackLayers = Math.min(6, Math.max(1, Math.ceil(cardCount / 4)));
  const isClickable = !!onClick && cardCount > 0;

  // Calculate stats (use overrides for multiplayer mode, otherwise calculate from cards)
  const stats = useMemo(() => {
    const denariCount = coinsCountOverride ?? cards.filter(c => c.suit === 'coins').length;
    const hasSetteBello = hasSetteBelloOverride ?? cards.some(c => c.suit === 'coins' && c.value === 7);
    return { denariCount, hasSetteBello };
  }, [cards, coinsCountOverride, hasSetteBelloOverride]);

  // Render player label with proper AI icon if available
  const renderLabel = (): ReactNode => {
    if (aiType) {
      return <AIPlayerLabel aiType={aiType} model={aiModel} />;
    }
    return playerLabel ?? (player === 'human' ? t.common.you : 'CPU');
  };

  return (
    <div
      className={`${styles.pile} ${isClickable ? styles.clickable : ''}`}
      onClick={isClickable ? onClick : undefined}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick?.(); } : undefined}
    >
      <span className={styles.playerLabel}>{renderLabel()}</span>

      <div className={styles.pileStack}>
        {cardCount === 0 ? (
          <div className={styles.emptyPile}>
            <span>{t.table.empty}</span>
          </div>
        ) : (
          /* Render stack layers for 3D depth effect based on card count */
          Array.from({ length: stackLayers }).map((_, i) => (
            <div
              key={i}
              className={styles.stackedCard}
              style={{
                transform: `translate(${i * 1}px, ${i * 1}px)`,
                zIndex: stackLayers - i,
              }}
            >
              <CardBack />
            </div>
          ))
        )}
      </div>

      <div className={styles.pileInfo}>
        {showStats && (
          <span className={styles.cardCount}>{t.table.cardsCount(cardCount)}</span>
        )}

        {showStats && (
          <div className={styles.statsRow}>
            {/* Denari (coins) count */}
            <div className={styles.stat} title={t.table.denariTitle}>
              <DenariIcon />
              <span>{stats.denariCount}</span>
            </div>

            {/* Scopa count */}
            {scopaCount > 0 && (
              <div className={styles.stat} title={t.table.scopaCount(scopaCount)}>
                <span className={styles.scopaIcon}>🧹</span>
                <span>{scopaCount}</span>
              </div>
            )}

            {/* Sette Bello indicator */}
            {stats.hasSetteBello && (
              <div className={styles.setteBello} title={t.table.setteBelloTitle}>
                <SetteBelloIndicator />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
