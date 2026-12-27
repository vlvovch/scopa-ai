import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { viewFor, project } from '../cards/layout';
import { CHARACTER, OPPONENT_SEAT } from '../space';
import type { TableEngine, TableLabels } from '../TableEngine';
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

interface SpeechBubbleProps {
  engine: TableEngine;
  /** Its children lie in the upper corners of the window and are not to be covered. */
  corners: RefObject<HTMLElement>;
  /** Also while the voice is heard. */
  always: boolean;
}

/**
 * What the opponent says, in a paper bubble that moves with its head. A line
 * that is heard needs none: then the words are there for screen readers only,
 * and a laugh or a groan that is heard not even for them.
 */
export function SpeechBubble({ engine, corners, always }: SpeechBubbleProps) {
  const [line, setLine] = useState<{ id: number; text: string; heard: boolean; wordless: boolean } | null>(null);
  const visible = line !== null && (always || !line.heard);
  /** Counts the changes of side in the middle of a line: the bubble pops up anew there. */
  const [turns, setTurns] = useState(0);
  const anchor = useRef<HTMLDivElement>(null);
  /** The bubble of the last line; the one before it may still be fading out. */
  const bubble = useRef<HTMLDivElement | null>(null);
  const follow = useRef<(begins: boolean) => void>(() => {});

  useEffect(() => {
    let timer = 0;
    let id = 0;
    let text: string | null = null;
    let labels: TableLabels | null = null;
    let side: BubbleSide = 'right';
    follow.current = (begins) => {
      const element = anchor.current;
      if (!element || !labels?.head) return;
      const { head, size: { width, height } } = labels;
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
    const clear = () => {
      text = null;
      setLine(null);
    };
    const forgetSpeech = engine.onSpeech((spoken) => {
      window.clearTimeout(timer);
      // The same line once more, for it is not heard after all: a bubble that is there already stays
      const begins = spoken?.text !== text;
      if (begins) id += 1;
      text = spoken?.text ?? null;
      if (spoken) follow.current(begins);
      setLine(spoken && { id, text: spoken.text, heard: spoken.heard, wordless: spoken.wordless });
      if (spoken) timer = window.setTimeout(clear, spoken.sec * 1000);
    });
    const forgetHead = engine.onLabels((next) => {
      labels = next;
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
    if (visible) follow.current(false);
  }, [line, turns, visible]);

  return (
    <div ref={anchor} className={styles.anchor}>
      {line && !visible && !line.wordless && <span className={styles.unseen}>{line.text}</span>}
      <AnimatePresence key={turns}>
        {visible && (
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
