import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { TableView } from '../../hooks/useSettings';

/**
 * In watch mode the start screen's card has a line more with the 3D table. Where
 * the window has room to spare the card stands in the middle of it, and all of
 * it would jump when the table is changed: it glides to its new place instead.
 * `remember` is called before the change. `offsetTop` and not the place on the
 * screen: a card higher than the window may be scrolled, and the browser then
 * keeps what the player looks at where it is.
 */
export function useCardGlide(tableView: TableView): { card: RefObject<HTMLDivElement>; remember: () => void } {
  const card = useRef<HTMLDivElement>(null);
  const top = useRef<number | null>(null);
  useLayoutEffect(() => {
    const before = top.current;
    top.current = null;
    if (!card.current || before === null) return;
    const way = before - card.current.offsetTop;
    if (Math.abs(way) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    card.current.animate([{ transform: `translateY(${way}px)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
  }, [tableView]);
  const remember = () => {
    top.current = card.current?.offsetTop ?? null;
  };
  return { card, remember };
}
