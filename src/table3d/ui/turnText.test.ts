// "Furbo is thinking…" may not stand there while Furbo plays, nothing may
// flash up, and what stands there must not run ahead of the cards.
import { describe, expect, it } from 'vitest';
import type { TableCard, TableSnapshot } from '../contract';
import { type Company, TurnTeller } from './turnText';

const card = (id: string): TableCard => ({ id, suit: 'coins', value: 7 });
const nobody = { cards: [], scopaCards: [] };

const table: TableSnapshot = {
  game: 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: null, deckCount: 30, trump: null,
  hands: { human: [], cpu: [] }, handFaceUp: { human: true, cpu: false }, table: [], trick: null, piles: { human: nobody, cpu: nobody },
  play: null, selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: false, thinking: null,
  scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};
const yours: Partial<TableSnapshot> = { turn: 'human', canAct: true };
const thinks: Partial<TableSnapshot> = { turn: 'cpu', thinking: 'cpu' };
const plays = (phase: 'reveal' | 'moving' | 'capturing', seat: 'human' | 'cpu' = 'cpu', id = 'a'): Partial<TableSnapshot> => ({
  turn: phase === 'capturing' ? null : seat, play: { seat, card: card(id), captured: [], phase },
});
const trick = (winner: 'human' | 'cpu', id = 'a'): Partial<TableSnapshot> => ({
  game: 'briscola', trick: { lead: { seat: 'human', card: card('lead') }, follow: { seat: 'cpu', card: card(id) }, winner },
});

/** `story`: from when on the table looks like that. Returns every text with the moment it came, looked at as rarely as the overlay does. */
function tell(story: Array<[ms: number, scene: Partial<TableSnapshot>]>, { company = 'bot' as Company, speed = 1, until = 10_000 } = {}) {
  const teller = new TurnTeller();
  const said: Array<[number, string]> = [];
  const heard: string[] = [];
  let last = '';
  let lastHeard = '';
  const look = (now: number, scene: Partial<TableSnapshot>) => {
    const shown = teller.update(now, { ...table, ...scene }, company, speed);
    const text = shown ? `${shown.seat} ${shown.what}` : '';
    if (text !== last) said.push([now, last = text]);
    const aloud = shown?.heard ? text : '';
    if (aloud !== lastHeard && (lastHeard = aloud)) heard.push(aloud);
  };
  story.forEach(([at, scene], i) => {
    look(at, scene);
    const end = story[i + 1]?.[0] ?? until;
    while (teller.next < end) look(teller.next, scene);
  });
  return { said, heard };
}

const MOVE: Array<[number, Partial<TableSnapshot>]> = [
  [0, yours], [1000, plays('moving', 'human')], [1480, thinks], [2480, plays('reveal')], [3080, plays('moving')], [3680, plays('capturing')], [5080, yours],
];

describe('whose turn it is, in words', () => {
  it('says that a bot is thinking exactly as long as it does', () => {
    expect(tell(MOVE).said).toEqual([[0, 'human yours'], [1000, ''], [1480, 'cpu thinks'], [2480, 'cpu plays'], [5080, 'human yours']]);
  });

  it('does not let it flash up when the game is set to be fast', () => {
    const fast = MOVE.map(([at, scene]): [number, Partial<TableSnapshot>] => [at / 2, scene]);
    expect(tell(fast, { speed: 0.5 }).said).toEqual([[0, 'human yours'], [500, ''], [740, 'cpu plays'], [2540, 'human yours']]);
    // Should one of them need longer after all
    expect(tell([[0, thinks], [4000, plays('reveal')]], { speed: 0.5 }).said).toEqual([[0, 'cpu plays'], [900, 'cpu thinks'], [4000, 'cpu plays']]);
  });

  it('never says that a language model plays while it is still thinking, at any speed', () => {
    for (const speed of [1, 0.5, 0.02]) {
      for (const ms of [400, 2500]) {
        const { said } = tell([[0, thinks], [ms, plays('reveal')], [ms + 1000, yours]], { company: 'model', speed });
        // With the animations off a text must last a moment before it is written
        const late = speed < 0.05 ? 150 : 0;
        expect(said, `${ms} ms at ${speed}`).toEqual([[late, 'cpu thinks'], [ms + late, 'cpu plays'], [ms + 1000 + late, 'human yours']]);
      }
    }
  });

  it('leaves out what lasts for a blink with the animations off', () => {
    const instant: typeof MOVE = [[0, yours], [1000, plays('moving', 'human')], [1010, thinks], [1030, plays('reveal')], [1042, plays('moving')], [1054, plays('capturing')], [1082, yours]];
    expect(tell(instant, { speed: 0.02 }).said).toEqual([[150, 'human yours']]);
  });

  it('says nothing while cards are dealt, and once the round is over', () => {
    expect(tell([[0, { ...yours, phase: 'dealing', dealStage: 'hands' }], [500, { phase: 'roundEnd' }]]).said).toEqual([]);
    // Briscola leaves the table as it is for a moment
    expect(tell([[0, { game: 'briscola', phase: 'roundEnd' }]]).said).toEqual([[0, 'cpu over']]);
  });

  it('never says that it is the player’s turn before the player can do something', () => {
    expect(tell([[0, { turn: 'human' }], [700, yours]]).said).toEqual([[700, 'human yours']]);
  });

  it('names the turn when a person plays, or two bots are watched, until the cards are away', () => {
    expect(tell(MOVE, { company: 'person' }).said).toEqual([[0, 'human yours'], [1000, ''], [1480, 'cpu turn'], [5080, 'human yours']]);
    const watched: typeof MOVE = [[0, thinks], [900, plays('reveal')], [2100, plays('capturing')], [3500, { turn: 'human', thinking: 'human' }], [4400, plays('reveal', 'human')]];
    expect(tell(watched, { company: 'watched' }).said).toEqual([[0, 'cpu turn'], [3500, 'human turn']]);
  });

  it('says who takes the trick once both cards lie there, until it has been carried off', () => {
    // The opponent's card has been brought: it lies
    expect(tell([[0, plays('moving')], [600, trick('cpu')], [1750, { game: 'briscola' }], [2650, yours]]).said)
      .toEqual([[0, 'cpu plays'], [600, 'cpu takes'], [2650, 'human yours']]);
    // The player's flies there first
    expect(tell([[0, yours], [1000, trick('human')], [2150, { game: 'briscola' }], [3050, yours]]).said)
      .toEqual([[0, 'human yours'], [1000, ''], [1480, 'human takes'], [3050, 'human yours']]);
    // Also when it answers a card that has been brought, however quickly
    expect(tell([[0, plays('moving', 'cpu', 'lead')], [600, yours], [610, trick('cpu')]], { company: 'person' }).said)
      .toEqual([[0, 'cpu turn'], [600, 'human yours'], [610, ''], [1090, 'cpu takes']]);
    // So does that of a person online
    expect(tell([[0, { turn: 'cpu', thinking: 'cpu' }], [1000, trick('cpu')], [2150, { game: 'briscola' }], [3050, yours]], { company: 'person' }).said)
      .toEqual([[0, 'cpu turn'], [1480, 'cpu takes'], [3050, 'human yours']]);
  });

  it('interrupts a screen reader only for what concerns the player', () => {
    expect(tell(MOVE).heard).toEqual(['human yours', 'human yours']);
    expect(tell([[0, thinks], [9000, plays('reveal')], [10_000, yours]]).heard).toEqual(['cpu thinks', 'human yours']);
  });
});
