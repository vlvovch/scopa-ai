import { describe, expect, it } from 'vitest';
import type { PlayManner } from '../characters/Character';
import { type Card, type CardValue, type Mood, PERSONA_IDS, type PersonaId, type Seat, type Suit, type TableSnapshot } from '../contract';
import { seeded } from '../venues/kit/random';
import { chooseManner, Manners, type Occasion, occasionOf } from './manner';

const card = (id: string): Card => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const cards = (ids: string) => ids.split(' ').filter(Boolean).map(card);

const emptyPile = { cards: [], scopaCards: [] };
const base: TableSnapshot = {
  game: 'scopa', roundKey: '1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'cpu',
  deckCount: 20, trump: null, hands: { human: cards('cups-9'), cpu: [] }, handFaceUp: { human: true, cpu: false },
  table: cards('cups-3 swords-5 clubs-9'), trick: null, piles: { human: emptyPile, cpu: emptyPile }, play: null,
  selection: { handCardId: null, targetIds: [], chosenIds: [] },
  canAct: false, thinking: null, scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};

const plays = (id: string, captured = '', more: Partial<TableSnapshot> = {}): TableSnapshot => ({
  ...base, play: { seat: 'cpu', card: card(id), captured: cards(captured), phase: 'reveal' }, ...more,
});
const answers = (id: string, lead: string, trump: string | null): TableSnapshot => plays(id, '', {
  game: 'briscola', table: cards(lead), trump: trump ? card(trump) : null,
  trick: { lead: { seat: 'human' as Seat, card: card(lead) }, follow: null, winner: null },
});

const ANY_CARD: Occasion = { merit: 0, dealt: 0 };

/** Shares of the manners over a long evening. */
function evening(persona: PersonaId, merit: number, mood: Mood = 'neutral') {
  const random = seeded(7);
  const count: Record<PlayManner, number> = { lay: 0, slide: 0, toss: 0, snap: 0, show: 0 };
  const played: PlayManner[] = [];
  let last: PlayManner = 'lay';
  const n = 6000;
  for (let i = 0; i < n; i++) {
    last = chooseManner(persona, { merit, dealt: i % 40 }, mood, last, random);
    count[last] += 1 / n;
    played.push(last);
  }
  return { count, played };
}

describe('the usual way', () => {
  it.each(PERSONA_IDS)('%s mostly just lays an ordinary card down, and seldom shows it off', (persona) => {
    const { count } = evening(persona, 0);
    expect(count.lay).toBeGreaterThan(0.55);
    expect(count.lay).toBeLessThan(0.78);
    expect(count.show).toBeLessThan(0.14);
  });

  it.each(PERSONA_IDS)('%s never does the same flourish twice in a row', (persona) => {
    for (const merit of [0, 0.5, 1]) {
      const { played } = evening(persona, merit);
      played.forEach((manner, i) => {
        if (i > 0 && manner !== 'lay') expect(manner).not.toBe(played[i - 1]);
      });
    }
  });

  it('is a matter of character', () => {
    const share = (persona: PersonaId, manner: PlayManner) => evening(persona, 0).count[manner];
    expect(share('scimmietta', 'toss')).toBeGreaterThan(0.12);
    expect(share('esperto', 'toss')).toBeLessThan(0.03);
    expect(share('esperto', 'slide')).toBeGreaterThan(0.18);
    expect(share('furbo', 'snap')).toBeGreaterThan(share('claude', 'snap') + 0.08);
    expect(share('maschera', 'show')).toBeGreaterThan(share('gpt', 'show'));
    expect(share('gpt', 'toss')).toBe(0);
  });

  it('is a matter of mood', () => {
    expect(evening('furbo', 0, 'angry').count.snap).toBeGreaterThan(evening('furbo', 0).count.snap + 0.08);
    const sad = evening('furbo', 0, 'sad').count;
    expect(sad.show + sad.snap + sad.toss).toBeLessThan(0.15);
  });
});

describe('occasions', () => {
  it('knows a scopa, but not in the last card of a round', () => {
    expect(occasionOf(plays('clubs-8', 'cups-3 swords-5', { table: cards('cups-3 swords-5') })).merit).toBe(1);
    const end = { table: cards('cups-3 swords-5'), deckCount: 0, hands: { human: [], cpu: cards('clubs-8') } };
    expect(occasionOf(plays('clubs-8', 'cups-3 swords-5', end)).merit).toBeLessThan(0.2);
  });

  it('knows a good capture from an ordinary one', () => {
    expect(occasionOf(plays('clubs-7', 'coins-7', { table: cards('coins-7 cups-3') })).merit).toBe(0.9);
    expect(occasionOf(plays('clubs-3', 'cups-3')).merit).toBeLessThan(0.2);
    expect(occasionOf(plays('clubs-2')).merit).toBe(0);
  });

  it('knows what wins a trick in Briscola', () => {
    expect(occasionOf(answers('cups-1', 'cups-3', 'swords-2')).merit).toBe(0.8);
    expect(occasionOf(answers('swords-4', 'cups-1', 'swords-2')).merit).toBe(0.8);
    expect(occasionOf(answers('swords-4', 'cups-5', 'swords-2')).merit).toBe(0.3);
    // Given away, and it was worth ten
    expect(occasionOf(answers('coins-3', 'cups-5', 'swords-2')).merit).toBe(0);
    expect(occasionOf(answers('cups-7', 'cups-8', 'swords-2')).merit).toBe(0);
  });

  it('makes a scene of a scopa far more often than of any card', () => {
    const special = (persona: PersonaId, merit: number) => 1 - evening(persona, merit).count.lay;
    for (const persona of PERSONA_IDS) expect(special(persona, 1)).toBeGreaterThan(special(persona, 0) + 0.08);
    expect(special('furbo', 1)).toBeGreaterThan(0.7);
  });

  it('gives nothing away: the cards still held make no difference', () => {
    const rest = { human: cards('cups-9'), cpu: cards('coins-7 swords-1') };
    expect(occasionOf(plays('clubs-2', '', { hands: rest }))).toEqual(occasionOf(plays('clubs-2')));
  });
});

describe('Manners', () => {
  it('remembers the trump suit after the last trump card is drawn', () => {
    const manners = new Manners();
    // Always seizes the moment, and takes the first flourish there is
    const eager = () => 0;
    const ordinary = () => 0.5;
    manners.choose(answers('coins-2', 'cups-2', 'swords-2'), 'furbo', 'neutral', ordinary);
    expect(manners.choose(answers('swords-4', 'cups-1', null), 'furbo', 'neutral', eager)).toBe('snap');
    // Another round, another trump
    expect(manners.choose({ ...answers('swords-4', 'cups-1', null), roundKey: '2' }, 'furbo', 'neutral', eager)).toBe('lay');
  });

  it('plays an ordinary card the ordinary way', () => {
    expect(chooseManner('claude', ANY_CARD, 'neutral', 'lay', () => 0.3)).toBe('lay');
  });
});
