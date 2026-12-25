import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { viewFor, project } from '../cards/layout';
import { CHARACTER, OPPONENT_SEAT } from '../space';
import type { Point, TableEngine } from '../TableEngine';
import { bubbleHang, bubblePlace, type BubbleSide } from './bubblePlace';
import styles from './SpeechBubble.module.css';

/** Radius of the opponent's head on the screen. */
function headRadius(width: number, height: number): number {
  const view = viewFor(width / height);
  const y = CHARACTER.headY;
  const at = (x: number) => project(view, OPPONENT_SEAT.x + x, y, OPPONENT_SEAT.z).x * width;
  return at(CHARACTER.headR) - at(0);
}

/** Least distance from the window's edge, px. */
const EDGE = 5;

/**
 * What the opponent says, in a paper bubble that moves with its head. The
 * children of `corners` lie in the upper corners of the window and are not to
 * be covered.
 */
export function SpeechBubble({ engine, corners }: { engine: TableEngine; corners: RefObject<HTMLElement> }) {
  const [line, setLine] = useState<{ id: number; text: string } | null>(null);
  /** Counts the changes of side in the middle of a line: the bubble pops up anew there. */
  const [turns, setTurns] = useState(0);
  const anchor = useRef<HTMLDivElement>(null);
  /** The bubble of the last line; the one before it may still be fading out. */
  const bubble = useRef<HTMLDivElement | null>(null);
  const follow = useRef<(begins: boolean) => void>(() => {});

  useEffect(() => {
    let timer = 0;
    let id = 0;
    let head: Point | null = null;
    let side: BubbleSide = 'right';
    follow.current = (begins) => {
      const element = anchor.current;
      if (!element || !head) return;
      const { clientWidth: width, clientHeight: height } = element.parentElement!;
      const place = bubblePlace(head, headRadius(width, height), width, height, begins ? null : side);
      if (place.side !== side && !begins) setTurns((n) => n + 1);
      side = place.side;
      element.dataset.side = side;
      element.style.setProperty('--room', `${Math.round(place.room)}px`);
      if (!bubble.current?.isConnected) return;
      // Its size follows from the room it has; a long word may need more, then it comes closer
      const { offsetLeft, offsetWidth, offsetHeight } = bubble.current;
      const x = Math.round(side === 'left' ? Math.max(place.x, EDGE - offsetLeft) : Math.min(place.x, width - EDGE - offsetLeft - offsetWidth));
      const left = x + offsetLeft;
      const taken = Array.from(corners.current?.children ?? [], (child) => child.getBoundingClientRect());
      const hang = bubbleHang(place.y, { left, right: left + offsetWidth, height: offsetHeight }, taken);
      element.dataset.tail = hang.tailUp ? 'up' : 'down';
      element.style.transform = `translateX(${x}px)`;
      element.style.setProperty('--top', `${Math.round(hang.top)}px`);
      element.style.setProperty('--tail', `${Math.round(hang.tail)}px`);
    };
    const forgetSpeech = engine.onSpeech((spoken) => {
      window.clearTimeout(timer);
      id += 1;
      if (spoken) follow.current(true);
      setLine(spoken && { id, text: spoken.text });
      if (spoken) timer = window.setTimeout(() => setLine(null), spoken.sec * 1000);
    });
    const forgetHead = engine.onLabels((labels) => {
      head = labels.head;
      follow.current(false);
    });
    return () => {
      window.clearTimeout(timer);
      forgetSpeech();
      forgetHead();
    };
  }, [engine, corners]);

  // Only now is it known how large the bubble is
  useLayoutEffect(() => {
    if (line) follow.current(false);
  }, [line, turns]);

  return (
    <div ref={anchor} className={styles.anchor}>
      <AnimatePresence key={turns}>
        {line && (
          <motion.div
            key={line.id}
            ref={(element: HTMLDivElement | null) => {
              if (element) bubble.current = element;
            }}
            className={styles.bubble}
            initial={{ opacity: 0, scale: 0.6, rotate: -3 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.16 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          >
            <span>{line.text}</span>
            <svg className={styles.tail} viewBox="0 0 22 18" aria-hidden="true">
              <path d="M21 1C14 5 8 10 1 17c8-2 14-3 20-5" />
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
