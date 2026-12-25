// How the opponent brings a card to the table: mostly without any fuss, now
// and then with a flourish that suits the card, the mood and the character.
//
// Pure, and blind to what the opponent holds: `Occasion` is only about the
// card that is being played, which both players see a moment later, and about
// what lies open on the table. So no gesture can give a hidden card away.

import type { PlayManner } from '../characters/Character';
import type { Mood, PersonaId, Suit, TableCard, TableSnapshot } from '../contract';
import { captureValue, TRICK_POINTS } from './events';

export type Random = () => number;
type Weights = Record<PlayManner, number>;

export interface Occasion {
  /** How much the play is worth making a scene of: 0 = any card, 1 = a scopa. */
  merit: number;
  /** Cards that have left the deck so far: some change their style in the course of a game. */
  dealt: number;
}

interface Style {
  /** How ordinary cards are played. */
  usual: Weights;
  /** 0..1: how readily a good moment is made the most of, and in which way. */
  showmanship: number;
  flourish: Partial<Weights>;
}

const usual = (lay: number, slide: number, toss: number, snap: number, show: number): Weights => ({ lay, slide, toss, snap, show });

const STYLES: Record<PersonaId, Style> = {
  // Throws them about; see WEATHER
  scimmietta: { usual: usual(56, 7, 21, 9, 7), showmanship: 0.75, flourish: { show: 3, snap: 4, toss: 3 } },
  furbo: { usual: usual(61, 9, 9, 13, 8), showmanship: 0.62, flourish: { show: 5, snap: 5 } },
  esperto: { usual: usual(63, 30, 1, 2, 4), showmanship: 0.55, flourish: { show: 6, slide: 4 } },
  // Now and then a card gives quiet pleasure
  claude: { usual: usual(70, 17, 2, 1, 10), showmanship: 0.55, flourish: { show: 8, slide: 2 } },
  gemini: { usual: usual(61, 9, 21, 4, 5), showmanship: 0.6, flourish: { show: 4, toss: 4, snap: 2 } },
  gpt: { usual: usual(72, 21, 0, 2, 5), showmanship: 0.45, flourish: { show: 7, slide: 3 } },
  openrouter: { usual: usual(59, 11, 12, 10, 8), showmanship: 0.75, flourish: { show: 4, snap: 4, toss: 2 } },
  apple: { usual: usual(72, 23, 3, 0, 2), showmanship: 0.25, flourish: { show: 5, slide: 5 } },
  maschera: { usual: usual(56, 26, 3, 4, 13), showmanship: 1, flourish: { show: 7, slide: 2, snap: 1 } },
};

/** What the mood makes of the ordinary cards. */
const MOODS: Partial<Record<Mood, Partial<Weights>>> = {
  happy: { toss: 1.3, show: 1.1 },
  smug: { toss: 1.2, snap: 1.2, show: 1.3 },
  worried: { toss: 0.4, snap: 0.5, show: 0.3 },
  sad: { slide: 1.4, toss: 0.3, snap: 0.3, show: 0.2 },
  angry: { slide: 0.6, toss: 1.5, snap: 2.6, show: 0.4 },
};

/** Scimmietta's style changes like the weather, every few cards. */
const WEATHER: readonly Partial<Weights>[] = [{ toss: 1.7, slide: 0.4 }, { snap: 2.2, toss: 0.7 }, { lay: 0.8, slide: 2.6, show: 1.5 }, { lay: 1.3 }];
const WEATHER_LASTS = 7;

const MANNERS = ['lay', 'slide', 'toss', 'snap', 'show'] as const satisfies readonly PlayManner[];

function draw(random: Random, weight: (manner: PlayManner) => number): PlayManner {
  const total = MANNERS.reduce((sum, manner) => sum + weight(manner), 0);
  let at = random() * total;
  for (const manner of MANNERS) {
    at -= weight(manner);
    if (at < 0) return manner;
  }
  return 'lay';
}

const isSetteBello = (card: TableCard) => card.id === 'coins-7';

/** Points in Briscola that make a trick a good one. */
const RICH = 10;

/** What there is to see about the card that is being played. `trump`: the trump suit, in Briscola. */
export function occasionOf(snapshot: TableSnapshot, trump: Suit | null = snapshot.trump?.suit ?? null): Occasion {
  const { play, table, trick, deckCount, hands } = snapshot;
  const dealt = 40 - deckCount;
  if (!play) return { merit: 0, dealt };
  const { card, captured } = play;
  if (snapshot.game === 'scopa') {
    if (captured.length === 0) return { merit: 0, dealt };
    // The last card of a round clears the table without a scopa
    const last = deckCount === 0 && hands.human.length === 0 && hands.cpu.every(({ id }) => id === card.id);
    if (captured.length >= table.length && !last) return { merit: 1, dealt };
    const taken = [card, ...captured];
    if (taken.some(isSetteBello)) return { merit: 0.9, dealt };
    return { merit: captureValue(taken) >= 1 ? 0.6 : 0.12, dealt };
  }
  const lead = trick?.lead?.card;
  // Leading an ace or a three is bold as well
  if (!lead) return { merit: (TRICK_POINTS[card.value] ?? 0) >= RICH ? 0.45 : 0, dealt };
  const strength = ({ value }: TableCard) => (TRICK_POINTS[value] ?? 0) * 100 + value;
  const wins = card.suit === lead.suit ? strength(card) > strength(lead) : card.suit === trump;
  if (!wins) return { merit: 0, dealt };
  const points = (TRICK_POINTS[card.value] ?? 0) + (TRICK_POINTS[lead.value] ?? 0);
  return { merit: points >= RICH ? 0.8 : card.suit === trump ? 0.3 : 0.1, dealt };
}

/** `last`: how the card before this one was played. No flourish comes twice in a row. */
export function chooseManner(persona: PersonaId, occasion: Occasion, mood: Mood, last: PlayManner, random: Random): PlayManner {
  const style = STYLES[persona];
  const fresh = (manner: PlayManner) => (manner === last && manner !== 'lay' ? 0 : 1);
  if (random() < occasion.merit * style.showmanship) return draw(random, (manner) => (style.flourish[manner] ?? 0) * fresh(manner));
  const feeling = MOODS[mood];
  const weather = persona === 'scimmietta' ? WEATHER[Math.floor(occasion.dealt / WEATHER_LASTS) % WEATHER.length] : undefined;
  return draw(random, (manner) => style.usual[manner] * (feeling?.[manner] ?? 1) * (weather?.[manner] ?? 1) * fresh(manner));
}

/** Remembers what the choice depends on from card to card. */
export class Manners {
  private last: PlayManner = 'lay';
  private roundKey = '';
  /** The trump card itself is drawn in the end. */
  private trump: Suit | null = null;

  choose(snapshot: TableSnapshot, persona: PersonaId, mood: Mood, random: Random): PlayManner {
    const { roundKey, trump } = snapshot;
    if (trump) this.trump = trump.suit;
    else if (roundKey !== this.roundKey) this.trump = null;
    this.roundKey = roundKey;
    this.last = chooseManner(persona, occasionOf(snapshot, this.trump), mood, this.last, random);
    return this.last;
  }
}
