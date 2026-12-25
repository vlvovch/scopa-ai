import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Act, CardValue, Seat, Suit, TableCard, TableEvent, TableSnapshot } from '../contract';
import { otherSeat } from '../contract';
import type { Character } from '../characters/Character';
import type { Stage } from '../stage/Stage';
import { Director, type SpeechLine } from './Director';
import { diffSnapshots } from './events';
import { LINES } from './lines';

function fakeCharacter() {
  const reactions: Act[] = [];
  const looks: Array<Vector3 | null> = [];
  const character: Character = {
    id: 'furbo',
    object: new Object3D(), fanAnchor: new Object3D(), pinchAnchor: new Object3D(), headAnchor: new Object3D(),
    update: vi.fn(), setSpeed: vi.fn(), setHandCount: vi.fn(), setMood: vi.fn(), setThinking: vi.fn(),
    lookAt: (target) => { looks.push(target && target.clone()); },
    react: (reaction) => { reactions.push(reaction); },
    playCard: vi.fn(), collect: vi.fn(), speak: vi.fn(), dispose: vi.fn(),
  };
  return { character, reactions, looks };
}

const last = <T,>(list: T[]): T | undefined => list[list.length - 1];

const emptyPile = { cards: [], scopaCards: [] };
const base: TableSnapshot = {
  game: 'scopa', roundKey: '1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'human',
  deckCount: 30, trump: null, hands: { human: [], cpu: [] }, handFaceUp: { human: true, cpu: false },
  table: [], trick: null, piles: { human: emptyPile, cpu: emptyPile }, play: null,
  selection: { handCardId: null, targetIds: [], chosenIds: [] },
  canAct: true, thinking: null, scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};

describe('Director', () => {
  let cast: ReturnType<typeof fakeCharacter>;
  let said: Array<SpeechLine | null>;
  let director: Director;
  let effects: { scopa: ReturnType<typeof vi.fn>; coinBurst: ReturnType<typeof vi.fn>; confetti: ReturnType<typeof vi.fn> };
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) director.tick(0.05); };
  const see = (events: TableEvent[], snapshot = base) => director.observe(snapshot, events);

  const chance = (seed: number) => vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);

  const begin = () => {
    cast = fakeCharacter();
    said = [];
    const stage = { camera: new PerspectiveCamera(), nudgeCamera: vi.fn(), shake: vi.fn() } as unknown as Stage;
    effects = { scopa: vi.fn(), coinBurst: vi.fn(), confetti: vi.fn() };
    director = new Director({ stage, effects, say: (line) => said.push(line) });
    director.sound = false;
    director.setCast('furbo', cast.character, null);
    said.length = 0;
  };
  beforeEach(begin);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('celebrates its own scopa and suffers the player’s', () => {
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(3);
    see([{ type: 'scopa', seat: 'human' }]);
    run(1);
    expect(cast.reactions).toEqual(['scopa', 'oppScopa']);
  });

  it('throws confetti only for a match the player wins', () => {
    see([{ type: 'matchEnd', winner: 'cpu' }]);
    run(1);
    expect(effects.confetti).not.toHaveBeenCalled();
    see([{ type: 'matchEnd', winner: 'human' }]);
    run(1);
    expect(effects.confetti).toHaveBeenCalledOnce();
  });

  it('does not let a small reaction cut off a big one', () => {
    see([{ type: 'scopa', seat: 'cpu' }, { type: 'capture', seat: 'cpu', cards: [], value: 0 }]);
    run(1.2);
    expect(cast.reactions).toEqual(['scopa']);
  });

  it('speaks in the chosen language, then falls silent', () => {
    director.language = 'it';
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    const line = last(said);
    expect(LINES.furbo!.it.oppScopa).toContain(line?.text);
    run(6);
    expect(last(said)).toBeNull();
  });

  it('grows impatient only while the player may act', () => {
    see([{ type: 'turn', seat: 'human' }], { ...base, canAct: false });
    run(40);
    expect(cast.reactions).not.toContain('impatient');
    see([], base);
    run(17);
    expect(cast.reactions.filter((r) => r === 'impatient')).toHaveLength(1);
  });

  it('follows the card the player drags', () => {
    see([]);
    director.attention = new Object3D().position.set(1, 2, 3);
    director.tick(0.05);
    expect(last(cast.looks)?.toArray()).toEqual([1, 2, 3]);
  });

  it('performs nothing of what happened while nobody was looking', () => {
    see([{ type: 'scopa', seat: 'cpu' }, { type: 'thinking', seat: 'cpu', on: true }], { ...base, thinking: 'cpu' });
    director.catchUp({ ...base, thinking: null });
    said.length = 0;
    run(5);
    expect(cast.reactions).toEqual([]);
    expect(said.filter(Boolean)).toHaveLength(0);
    expect(cast.character.setThinking).toHaveBeenLastCalledWith(false);
    see([{ type: 'capture', seat: 'cpu', cards: [], value: 0 }]);
    run(1);
    expect(cast.reactions).toEqual(['capture']);
  });

  it('keeps to one chain of remarks, however often it begins to think', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const idle: TableSnapshot = { ...base, turn: 'cpu', canAct: false };
    const thinking: TableSnapshot = { ...idle, thinking: 'cpu' };
    // Three turns within the 9 seconds between two remarks
    for (let turn = 0; turn < 3; turn++) {
      see([{ type: 'thinking', seat: 'cpu', on: true }], thinking);
      run(4);
      see([{ type: 'thinking', seat: 'cpu', on: false }], idle);
    }
    see([{ type: 'thinking', seat: 'cpu', on: true }], thinking);
    said.length = 0;
    run(3.4);
    expect(said.filter(Boolean)).toHaveLength(0);
    run(17);
    expect(said.filter(Boolean)).toHaveLength(2);
  });

  it('spares a viewer who prefers less motion what flies about', () => {
    director.calm = true;
    see([{ type: 'scopa', seat: 'cpu' }, { type: 'setteBello', seat: 'cpu' }, { type: 'matchEnd', winner: 'human' }]);
    run(3);
    expect(cast.reactions).toContain('scopa');
    for (const effect of Object.values(effects)) expect(effect).not.toHaveBeenCalled();
  });

  it('never speaks for a person playing online', () => {
    director.setCast('maschera', cast.character, null);
    said.length = 0;
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(2);
    expect(cast.reactions).toEqual(['scopa']);
    expect(said.filter(Boolean)).toHaveLength(0);
  });

  // -- what the moves mean ----------------------------------------------------

  const card = (id: string): TableCard => {
    const [suit, value] = id.split('-');
    return { id, suit: suit as Suit, value: Number(value) as CardValue };
  };
  const cards = (ids: string) => ids.split(' ').filter(Boolean).map(card);
  const without = (list: readonly TableCard[], gone: readonly TableCard[]) => list.filter(({ id }) => !gone.some((g) => g.id === id));

  /** A game that shows each move in one step. Online, nobody knows the other's cards. */
  function game(start: Partial<TableSnapshot> = {}, online = false) {
    let now: TableSnapshot = {
      ...base, turn: 'cpu', canAct: false, table: cards('cups-10 swords-10'),
      hands: { human: cards('clubs-6 coins-5 swords-4 clubs-9'), cpu: online ? Array.from({ length: 4 }, (_, i) => ({ id: `hidden-${i}`, suit: 'cups', value: 1, hidden: true } as TableCard)) : cards('cups-6 swords-5 cups-4 cups-9') },
      ...start,
    };
    see([], now);
    const show = (patch: Partial<TableSnapshot>) => {
      const next = { ...now, ...patch };
      see(diffSnapshots(now, next), next);
      now = next;
    };
    const move = (seat: Seat, id: string, takes = '') => {
      const { hands, table, piles } = now;
      const taken = cards(takes);
      const left = without(table, taken);
      const hand = hands[seat].some((c) => c.id === id) ? without(hands[seat], [card(id)]) : hands[seat].slice(1);
      const other = otherSeat(seat);
      show({
        hands: { ...hands, [seat]: hand }, table: takes ? left : [...table, card(id)], turn: other, canAct: other === 'human',
        piles: takes ? { ...piles, [seat]: { cards: [...piles[seat].cards, ...taken, card(id)], scopaCards: left.length ? [] : [card(id)] } } : piles,
      });
    };
    return { show, move, get now() { return now; } };
  }
  const moods = () => vi.mocked(cast.character.setMood).mock.calls.map(([mood]) => mood);

  it.each([false, true])('takes a robbery worse every time (online: %s)', (online) => {
    const { move } = game({}, online);
    for (const [mine, yours] of [['cups-6', 'clubs-6'], ['swords-5', 'coins-5'], ['cups-4', 'swords-4']]) {
      move('cpu', mine);
      run(3);
      move('human', yours, mine);
      run(4);
    }
    expect(cast.reactions.filter((act) => act.startsWith('robbed'))).toEqual(['robbed', 'robbedAgain', 'robbedDespair']);
    // Instead of the usual reaction to a capture, not on top of it
    expect(cast.reactions).not.toContain('oppCapture');
  });

  it('collapses once in a match, however often it is robbed', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { move, show } = game({ scores: { human: 3, cpu: 3 } });
    const [start, hands] = [cards('cups-10 swords-10'), { human: cards('clubs-6 coins-5 swords-4 clubs-9'), cpu: cards('cups-6 swords-5 cups-4 cups-9') }];
    const robbedAll = () => {
      for (const [mine, yours] of [['cups-6', 'clubs-6'], ['swords-5', 'coins-5'], ['cups-4', 'swords-4'], ['cups-9', 'clubs-9']]) {
        move('cpu', mine);
        run(3);
        move('human', yours, mine);
        run(4);
      }
      return cast.reactions.splice(0).filter((act) => /^robbed|resigned/.test(act));
    };
    const deal = (roundKey: string, scores: TableSnapshot['scores']) => {
      show({ roundKey, scores, hands, table: start, turn: 'cpu', canAct: false, piles: { human: emptyPile, cpu: emptyPile } });
      run(4);
    };
    expect(robbedAll()).toEqual(['robbed', 'robbedAgain', 'robbedDespair', 'resigned']);
    deal('2', { human: 5, cpu: 4 });
    expect(robbedAll()).toEqual(['robbed', 'robbedAgain', 'resigned', 'robbedAgain']);
    deal('new match', { human: 0, cpu: 0 });
    expect(robbedAll()).toContain('robbedDespair');
  });

  it('suffers a robbery like any big capture when much goes along', () => {
    const { move } = game({ table: cards('coins-2 coins-1 cups-10'), hands: { human: cards('clubs-7'), cpu: cards('cups-4 cups-9') } });
    move('cpu', 'cups-4');
    run(3);
    cast.reactions.length = 0;
    move('human', 'clubs-7', 'cups-4 coins-2 coins-1');
    run(0.5);
    expect(cast.reactions).toEqual(['oppBigCapture']);
  });

  it('says something else each time, whatever was said in between', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const lines = Array.from({ length: 6 }, (_, i) => {
      said.length = 0;
      see([{ type: 'scopa', seat: i % 2 ? 'cpu' : 'human' }]);
      run(3);
      return said.find(Boolean)!.text;
    });
    lines.slice(2).forEach((text, i) => expect(text).not.toBe(lines[i]));
  });

  it('sweeps the table once the card of a scopa has been held up', () => {
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(0.4);
    expect(effects.scopa).not.toHaveBeenCalled();
    run(0.4);
    expect(effects.scopa).toHaveBeenCalledExactlyOnceWith('cpu');
  });

  it('thanks the player for a card just laid down', () => {
    const { move } = game({ turn: 'human', canAct: true });
    move('human', 'clubs-6');
    run(1);
    move('cpu', 'cups-6', 'clubs-6');
    run(1);
    expect(cast.reactions).not.toContain('capture');
    expect(last(cast.reactions.filter((act) => act !== 'yourTurn'))).toBe('snatched');
  });

  it('fears for what the player could take, and breathes again', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.3);
    const { move } = game({ table: cards('cups-3') });
    move('cpu', 'cups-4');
    run(1);
    expect(last(cast.reactions)).toBe('nervous');
    expect(last(moods())).toBe('worried');
    move('human', 'clubs-9');
    run(1);
    expect(last(cast.reactions)).toBe('gloat');
    expect(last(moods())).not.toBe('worried');
  });

  it('is relieved only if it was seen to tremble', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { move } = game({ table: cards('cups-3') });
    move('cpu', 'cups-4');
    run(1);
    move('human', 'clubs-9');
    run(1);
    for (const act of ['nervous', 'relieved', 'gloat']) expect(cast.reactions).not.toContain(act);
  });

  it('watches the player’s hand while it is nervous, never its own cards', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.3);
    const { move } = game({ table: cards('cups-3') });
    move('cpu', 'cups-4');
    run(0.1);
    cast.looks.length = 0;
    run(8);
    expect(cast.looks).not.toContain(null);
    expect(cast.looks.some((at) => at!.y > 4 && at!.y < 5.5 && at!.z < 6)).toBe(true);
  });

  it('gives nothing away about its hand', () => {
    const story = (cpu: string) => {
      begin();
      chance(7);
      const { move } = game({ table: cards('cups-3'), hands: { human: cards('clubs-6 coins-5 clubs-9'), cpu: cards(cpu) } });
      move('cpu', 'cups-4');
      run(4);
      move('human', 'clubs-9');
      run(4);
      return { reactions: cast.reactions, moods: moods(), said, looks: cast.looks };
    };
    expect(story('cups-4 coins-7 clubs-7')).toEqual(story('cups-4 swords-8 clubs-8'));
  });

  it('performs one thing for one move', () => {
    const { move } = game({ table: cards('cups-1') });
    move('cpu', 'cups-6');
    run(3);
    cast.reactions.length = 0;
    // Robbed, a scopa and a big capture all at once
    move('human', 'clubs-7', 'cups-6 cups-1');
    run(0.45);
    expect(cast.reactions).toEqual(['oppScopa']);
  });

  it('leaves small things out now and then, and never storms', () => {
    chance(3);
    const { move } = game({ table: cards('cups-10 swords-10 clubs-10 coins-10') });
    const suits = ['cups', 'swords', 'clubs', 'coins'];
    let shown = 0;
    for (let i = 0; i < 24; i++) {
      const before = cast.reactions.length;
      move(i % 2 ? 'human' : 'cpu', `${suits[i % 4]}-${8 + (i % 2)}`);
      run(2.5);
      shown += cast.reactions.length - before;
      expect(cast.reactions.length - before).toBeLessThanOrEqual(2);
    }
    expect(shown).toBeLessThan(24);
    expect(shown).toBeGreaterThan(3);
  });

  it('mourns an ace that a small trump takes, and respects what cannot be helped', () => {
    const none = { lead: null, follow: null, winner: null };
    const { show } = game({ game: 'briscola', trump: card('cups-7'), table: [], trick: none, hands: { human: cards('cups-2'), cpu: cards('clubs-1') } });
    const [lead, follow] = [{ seat: 'cpu' as const, card: card('clubs-1') }, { seat: 'human' as const, card: card('cups-2') }];
    show({ hands: { human: cards('cups-2'), cpu: [] }, table: [lead.card], trick: { lead, follow: null, winner: null }, turn: 'human' });
    run(2);
    show({ hands: { human: [], cpu: [] }, table: [lead.card, follow.card], trick: { lead, follow, winner: 'human' }, turn: null });
    run(1.5);
    expect(cast.reactions).toContain('robbed');
    expect(cast.reactions).not.toContain('oppBigCapture');
  });

  it('keeps its eyes on what moves, then on the player', () => {
    see([]);
    const card = new Vector3(2, 0.4, -1);
    const table = { action: card as Vector3 | null, spotOf: () => null };
    director.table = table;
    run(0.2);
    expect(last(cast.looks)?.toArray()).toEqual([2, 0.4, -1]);
    card.set(4, 0.2, 2);
    run(0.05);
    expect(last(cast.looks)?.toArray()).toEqual([4, 0.2, 2]);
    table.action = null;
    run(0.05);
    expect(last(cast.looks)?.toArray()).toEqual([0, 0, 0]);
  });

  it('grows sour over a bad streak, and is itself again after a while', () => {
    const { move, show } = game();
    for (const [mine, yours] of [['cups-6', 'clubs-6'], ['swords-5', 'coins-5'], ['cups-4', 'swords-4']]) {
      move('cpu', mine);
      move('human', yours, mine);
    }
    expect(last(moods())).toBe('angry');
    for (let i = 0; i < 8; i++) show({ turn: i % 2 ? 'cpu' : 'human' });
    expect(last(moods())).not.toBe('angry');
  });
});
