import type { Translation } from '../../i18n/en';
import type { TableCard } from '../contract';

/** What a screen reader says for a card. */
export const cardName = ({ value, suit }: TableCard, t: Translation): string =>
  t.table3d.cardName(t.table3d.ranks[value] ?? String(value), t.table3d.suits[suit]);
