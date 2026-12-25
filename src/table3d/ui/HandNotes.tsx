import { useEffect, useRef, useState, type ReactNode } from 'react';
import { handPose, layoutFor, viewFor } from '../cards/layout';
import type { TableSnapshot } from '../contract';
import { CARD_H } from '../space';
import styles from './HandNotes.module.css';

interface Spot {
  x: number;
  y: number;
}

/** Window position of the top edge of a card in the player's hand, 0..1. */
function cardTop(aspect: number, game: TableSnapshot['game'], slot: number, count: number): Spot {
  const { tan } = viewFor(aspect);
  const pose = handPose(layoutFor(aspect, game), slot, count);
  const top = pose.y + (CARD_H / 2) * pose.scale;
  return { x: 0.5 + pose.x / (-pose.z * tan * aspect * 2), y: 0.5 - top / (-pose.z * tan * 2) };
}

/** The win-odds numbers, one on each card of the player's hand. */
export function HandNotes({ snapshot, notes }: { snapshot: TableSnapshot; notes?: Record<string, ReactNode> }) {
  const layer = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(0);
  const wanted = notes !== undefined;

  useEffect(() => {
    if (!wanted) return;
    const element = layer.current!;
    const observer = new ResizeObserver(() => setAspect(element.clientWidth / element.clientHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [wanted]);

  if (!notes) return null;
  // A card on its way to the table has left its place in the hand
  const hand = snapshot.hands.human.filter((card) => snapshot.play?.card.id !== card.id);
  return (
    <div ref={layer} className={styles.layer} aria-hidden="true">
      {aspect > 0 && hand.map((card, slot) => {
        const note = notes[card.id];
        if (!note) return null;
        const { x, y } = cardTop(aspect, snapshot.game, slot, hand.length);
        return (
          <span key={card.id} className={styles.note} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
            {note}
          </span>
        );
      })}
    </div>
  );
}
