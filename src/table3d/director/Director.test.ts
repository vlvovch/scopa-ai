import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Act, CardValue, Seat, Suit, TableCard, TableEvent, TableSnapshot } from '../contract';
import { otherSeat } from '../contract';
import type { Character, Lips } from '../characters/Character';
import type { Stage } from '../stage/Stage';
import { Director, type SpeechLine } from './Director';
import { diffSnapshots } from './events';
import { LINES, type LineCue } from './lines';
import { NOISES, spellings } from './noises';
import { PERSONAS } from './personas';
import { speechSeconds } from './voice';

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
  let effects: Record<'scopa' | 'hearScopa' | 'coinBurst' | 'hearCoins' | 'confetti', ReturnType<typeof vi.fn>>;
  /** Where the camera was sent, as the distance from where it rests. */
  let nudges: number[];
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) director.tick(0.05); };
  const see = (events: TableEvent[], snapshot = base) => director.observe(snapshot, events);

  const chance = (seed: number) => vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);

  const begin = () => {
    cast = fakeCharacter();
    said = [];
    nudges = [];
    // All that may move the camera: whatever else it is asked for is an error
    const nudgeCamera = (position: number[], target: number[] = [0, 0, 0]) => { nudges.push(Math.hypot(...position, ...target)); };
    const stage = { camera: new PerspectiveCamera(), nudgeCamera } as unknown as Stage;
    effects = { scopa: vi.fn(), hearScopa: vi.fn(), coinBurst: vi.fn(), hearCoins: vi.fn(), confetti: vi.fn() };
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

  it('keeps the camera still while cards are played, whatever is taken, and moves it for the end of a round only', () => {
    for (const seat of ['cpu', 'human'] as const) {
      const events: TableEvent[][] = [
        [{ type: 'turn', seat }], [{ type: 'thinking', seat, on: true }], [{ type: 'thinking', seat, on: false }],
        [{ type: 'capture', seat, cards: [], value: 0 }], [{ type: 'capture', seat, cards: [], value: 1 }],
        [{ type: 'trickWon', seat, points: 21, cards: [] }], [{ type: 'setteBello', seat }], [{ type: 'scopa', seat }],
      ];
      for (const now of events) {
        see(now);
        run(4);
      }
    }
    expect(cast.reactions).toEqual(expect.arrayContaining(['setteBello', 'oppSetteBello', 'scopa', 'oppScopa']));
    expect(nudges.filter((far) => far > 0)).toEqual([]);
    see([{ type: 'roundEnd', winner: 'cpu' }]);
    run(1);
    expect(last(nudges)).toBeGreaterThan(1);
    see([{ type: 'roundStart' }]);
    expect(last(nudges)).toBe(0);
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

  // -- while it thinks itself ---------------------------------------------------

  const itsTurn: TableSnapshot = { ...base, turn: 'cpu', canAct: false };
  /** What Furbo may have for a cue, in words or without. */
  const heardFor = (cue: LineCue) => [...LINES.furbo!.en[cue]!, ...NOISES.furbo!.filter((noise) => noise.for.includes(cue)).map(({ text }) => text.en)];
  /** One of its turns, `seconds` of thinking long; the lines said in it. */
  const ponder = (seconds: number) => {
    said.length = 0;
    see([{ type: 'thinking', seat: 'cpu', on: true }, { type: 'turn', seat: 'cpu' }], { ...itsTurn, thinking: 'cpu' });
    run(seconds);
    const lines = said.filter((line) => line !== null);
    see([{ type: 'thinking', seat: 'cpu', on: false }], itsTurn);
    run(1);
    return lines;
  };

  it('mutters to itself now and then in the course of a match, however long it thinks', () => {
    chance(11);
    director.setCast('claude', cast.character, null);
    const turns = Array.from({ length: 60 }, () => ponder(60).map(({ text }) => text));
    expect(turns.some((lines, i) => lines.length > 0 && turns[i + 1]?.length > 0)).toBe(false);
    expect(Math.max(...turns.map((lines) => lines.length))).toBe(2);
    expect(turns.filter((lines) => lines.length).length).toBeLessThan(15);
    const spoken = turns.flat().filter((text) => !spellings('claude', 'en').includes(text));
    expect(LINES.claude!.en.thinking).toEqual(expect.arrayContaining(spoken));
    // Mostly it hums, but in an hour of it there is a word or two
    expect(spoken.length).toBeGreaterThan(0);
    expect(spoken.length).toBeLessThan(turns.flat().length / 2);
    for (const text of spoken) expect(spoken.filter((one) => one === text).length).toBeLessThanOrEqual(3);
  });

  it('never mutters in a turn of a few seconds', () => {
    chance(12);
    for (let i = 0; i < 40; i++) expect(ponder(9)).toEqual([]);
  });

  it('counts a turn once, however often it stops and begins to think in it', () => {
    evenly();
    director.setCast('furbo', cast.character, null);
    for (let i = 0; i < 2; i++) expect(ponder(30)).toEqual([]);
    see([{ type: 'thinking', seat: 'cpu', on: true }, { type: 'turn', seat: 'cpu' }], { ...itsTurn, thinking: 'cpu' });
    said.length = 0;
    for (let i = 0; i < 5; i++) {
      run(2);
      see([{ type: 'thinking', seat: 'cpu', on: false }], itsTurn);
      run(30);
      see([{ type: 'thinking', seat: 'cpu', on: true }], { ...itsTurn, thinking: 'cpu' });
    }
    expect(said.filter(Boolean)).toEqual([]);
    run(10);
    expect(said.filter(Boolean)).toHaveLength(1);
  });

  it('mutters into the silence only, and not behind a dialog', () => {
    evenly();
    const player = somebody();
    for (let i = 0; i < 2; i++) ponder(30);
    player.seesTable.mockReturnValue(false);
    see([{ type: 'thinking', seat: 'cpu', on: true }, { type: 'turn', seat: 'cpu' }], { ...itsTurn, thinking: 'cpu' });
    said.length = 0;
    run(40);
    expect(said.filter(Boolean)).toEqual([]);
    player.seesTable.mockReturnValue(true);
    director.poke();
    run(1);
    expect(lines()).toHaveLength(1);
    expect(heardFor('poked')).toContain(lines()[0].text);
    run(9);
    expect(lines()).toHaveLength(2);
    expect(heardFor('thinking')).toContain(lines()[1].text);
  });

  // -- how often ----------------------------------------------------------------

  it('says nothing about small things right after another remark', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(8);
    see([{ type: 'capture', seat: 'cpu', cards: [], value: 0 }]);
    run(1);
    expect(cast.reactions).toEqual(['scopa', 'capture']);
    expect(lines()).toHaveLength(1);
    run(10);
    see([{ type: 'capture', seat: 'cpu', cards: [], value: 0 }]);
    run(1);
    expect(lines()).toHaveLength(2);
  });

  it('lets small lines rest: later on the act has to do', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    // The fox has one line for it. A capture every half minute
    const heard = Array.from({ length: 60 }, () => {
      said.length = 0;
      see([{ type: 'capture', seat: 'human', cards: [], value: 0 }], itsTurn);
      run(30);
      return lines().length;
    });
    expect(heard[0]).toBe(1);
    expect(heard.filter(Boolean).length).toBeLessThanOrEqual(3);
  });

  it('answers a poke, but not with the same words over and over', () => {
    for (let i = 0; i < 10; i++) {
      director.poke();
      run(2);
    }
    expect(count('poked')).toBe(10);
    const inWords = lines().filter(({ wordless }) => !wordless).map(({ text }) => text);
    expect(new Set(inWords).size).toBe(inWords.length);
    expect(LINES.furbo!.en.poked).toEqual(expect.arrayContaining(inWords));
    // The act has to do most of the time
    expect(lines().length).toBeLessThan(8);
    run(120);
    const before = lines().length;
    director.poke();
    run(0.5);
    expect(lines()).toHaveLength(before + 1);
  });

  it('spares a viewer who prefers less motion what flies about, but not the sound of it', () => {
    director.calm = true;
    see([{ type: 'scopa', seat: 'cpu' }, { type: 'setteBello', seat: 'cpu' }]);
    run(3);
    see([{ type: 'matchEnd', winner: 'human' }]);
    run(1);
    expect(cast.reactions).toEqual(['scopa', 'loseMatch']);
    for (const effect of ['scopa', 'coinBurst', 'confetti'] as const) expect(effects[effect]).not.toHaveBeenCalled();
    expect(effects.hearScopa).toHaveBeenCalledExactlyOnceWith('cpu');
    expect(effects.hearCoins).toHaveBeenCalledOnce();
  });

  it('never speaks for a person playing online', () => {
    director.setCast('maschera', cast.character, null);
    said.length = 0;
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(2);
    expect(cast.reactions).toEqual(['scopa']);
    expect(said.filter(Boolean)).toHaveLength(0);
  });

  // -- the voice --------------------------------------------------------------

  /** A director whose lines are spoken, each for `seconds`; null: the voice only murmurs. */
  function withVoice(seconds: number | null) {
    let mouth: ReturnType<Lips['now']> = { open: 0.5, round: 0 };
    let fails = () => {};
    const lips: Lips = { now: () => mouth };
    const speaker = {
      say: vi.fn((_: string, murmured: () => void) => {
        fails = murmured;
        mouth = { open: 0.5, round: 0 };
        return seconds === null ? null : { seconds, lips };
      }),
      stop: vi.fn(),
    };
    const stage = { camera: new PerspectiveCamera(), nudgeCamera: vi.fn() } as unknown as Stage;
    director = new Director({ stage, effects, speaker, say: (line) => said.push(line) });
    director.setCast('furbo', cast.character, null);
    said.length = 0;
    return { speaker, lips, end: () => { mouth = null; }, fail: () => fails() };
  }
  const lines = () => said.filter((line) => line !== null);

  it('lets the mouth follow the voice, and keeps the bubble until after its last word', () => {
    const { speaker, lips } = withVoice(3);
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    const [line] = lines();
    expect(speaker.say).toHaveBeenCalledExactlyOnceWith(line.text, expect.any(Function));
    expect(cast.character.speak).toHaveBeenCalledExactlyOnceWith(3, lips, false);
    expect(line.sec).toBeGreaterThanOrEqual(3.4);
    run(2.7);
    expect(last(said)).toBe(line);
    run(0.8);
    expect(last(said)).toBeNull();
  });

  it('moves the mouth by itself for a murmur, also when the recording turns out to be broken', () => {
    const murmuring = (text: string) => speechSeconds(text, PERSONAS.furbo.voice!);
    withVoice(null);
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    expect(cast.character.speak).toHaveBeenLastCalledWith(murmuring(lines()[0].text), undefined, false);

    const { fail, lips } = withVoice(3);
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    expect(cast.character.speak).toHaveBeenLastCalledWith(3, lips, false);
    fail();
    expect(cast.character.speak).toHaveBeenLastCalledWith(murmuring(lines()[0].text));
  });

  it('does not interrupt a line for a lesser remark, but still acts', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { speaker, end } = withVoice(4);
    see([{ type: 'scopa', seat: 'cpu' }]);
    // The act is over, the voice is not
    run(3);
    see([{ type: 'capture', seat: 'cpu', cards: [], value: 1 }]);
    run(1);
    expect(cast.reactions).toEqual(['scopa', 'bigCapture']);
    expect(speaker.say).toHaveBeenCalledOnce();
    expect(lines()).toHaveLength(1);
    // Of the same weight, it takes over
    see([{ type: 'scopa', seat: 'human' }]);
    run(1);
    expect(lines()).toHaveLength(2);
    // Cut off, or over sooner than expected: now the lesser one is said as well
    end();
    run(2);
    see([{ type: 'setteBello', seat: 'human' }]);
    run(1);
    expect(lines()).toHaveLength(3);
  });

  // -- sounds without words -----------------------------------------------------

  /** What was heard, or would have been: sounds only. */
  const sounds = () => lines().filter(({ wordless }) => wordless);
  const capture = (seat: Seat, value = 0) => see([{ type: 'capture', seat, cards: [], value }], itsTurn);
  /** Every sound that may come does, and never a line in its place. */
  const onlySounds = () => vi.spyOn(Math, 'random').mockReturnValue(0.2);

  it('laughs or groans instead of a remark, with the whole body for a laugh', () => {
    onlySounds();
    const { speaker, lips } = withVoice(1);
    capture('cpu', 1);
    run(1);
    const [laugh] = lines();
    expect(laugh).toMatchObject({ wordless: true, heard: true });
    expect(spellings('furbo', 'en')).toContain(laugh.text);
    expect(speaker.say).toHaveBeenCalledExactlyOnceWith(laugh.text, expect.any(Function));
    expect(cast.character.speak).toHaveBeenCalledExactlyOnceWith(1, lips, NOISES.furbo!.find(({ text }) => text.en === laugh.text)!.laugh ?? false);
  });

  it('makes no sound over a line, nor soon after one, nor over another sound', () => {
    onlySounds();
    const { end } = withVoice(3);
    see([{ type: 'scopa', seat: 'cpu' }], itsTurn);
    run(4);
    end();
    capture('human', 1);
    run(4);
    expect(sounds()).toHaveLength(0);
    run(20);
    capture('human', 1);
    run(1);
    expect(sounds()).toHaveLength(1);
    // Poked in the middle of it
    director.poke();
    run(1);
    expect(sounds()).toHaveLength(1);
  });

  it('finishes its laugh before it says something', () => {
    onlySounds();
    const { speaker, end } = withVoice(1.2);
    capture('cpu', 1);
    run(1);
    expect(sounds()).toHaveLength(1);
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    expect(last(cast.reactions)).toBe('oppScopa');
    expect(speaker.say).toHaveBeenCalledOnce();
    end();
    run(1);
    expect(LINES.furbo!.en.oppScopa).toContain(last(lines())!.text);
    expect(lines()).toHaveLength(2);
  });

  it('never makes a sound at a player who is thinking, but answers a poke', () => {
    onlySounds();
    see([{ type: 'turn', seat: 'human' }]);
    run(300);
    expect(sounds()).toHaveLength(0);
    run(20);
    director.poke();
    run(1);
    expect(sounds()).toHaveLength(1);
  });

  it.each(['cpu', 'human'] as const)('neither laughs nor groans at a trick worth nothing (%s)', (seat) => {
    onlySounds();
    const heard = [0, 4].map((points) => {
      begin();
      see([{ type: 'trickWon', seat, points, cards: [] }], itsTurn);
      run(2);
      expect(cast.reactions).toEqual([seat === 'cpu' ? 'capture' : 'oppCapture']);
      return sounds().length;
    });
    expect(heard).toEqual([0, 1]);
  });

  it('lets a small thing pass in silence rather than say a sentence about it, but answers a poke', () => {
    onlySounds();
    for (let i = 0; i < 3; i++) {
      capture('human', 1);
      run(4);
    }
    expect(cast.reactions).toHaveLength(3);
    expect(sounds()).toHaveLength(1);
    expect(lines()).toHaveLength(1);
    // Too soon for another sound
    director.poke();
    run(1);
    expect(LINES.furbo!.en.poked).toContain(last(lines())!.text);
  });

  it('keeps its words for the great moments', () => {
    onlySounds();
    const great: TableEvent[] = [{ type: 'scopa', seat: 'cpu' }, { type: 'scopa', seat: 'human' }, { type: 'setteBello', seat: 'cpu' }, { type: 'roundEnd', winner: 'cpu' }, { type: 'matchEnd', winner: 'human' }];
    for (const event of great) {
      see([event], itsTurn);
      run(30);
    }
    expect(lines()).toHaveLength(great.length);
    expect(sounds()).toHaveLength(0);
  });

  it('says nothing aloud without sound, and stops for good when it is told to', () => {
    const { speaker } = withVoice(3);
    director.sound = false;
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(0.5);
    expect(lines()).toHaveLength(1);
    expect(speaker.say).not.toHaveBeenCalled();
    director.sound = true;
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    speaker.stop.mockClear();
    director.hush();
    expect(speaker.stop).toHaveBeenCalledOnce();
    expect(last(said)).toBeNull();
    // The end of a bubble alone does not stop a voice
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(6);
    expect(last(said)).toBeNull();
    expect(speaker.stop).toHaveBeenCalledOnce();
    director.setCast('gpt', cast.character, null);
    expect(speaker.stop).toHaveBeenCalledTimes(2);
  });

  it('goes on after it was hushed: the act, and the next line', () => {
    const { speaker } = withVoice(3);
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(0.5);
    director.hush();
    // These lips end by themselves
    expect(cast.character.speak).toHaveBeenCalledOnce();
    run(3);
    see([{ type: 'capture', seat: 'cpu', cards: [], value: 0 }]);
    run(1);
    expect(cast.reactions).toEqual(['scopa', 'capture']);
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    expect(speaker.say).toHaveBeenLastCalledWith(last(lines())!.text, expect.any(Function));
    expect(LINES.furbo!.en.oppScopa).toContain(last(said)?.text);
  });

  it('shuts the mouth of a murmur that is hushed', () => {
    withVoice(null);
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(0.5);
    director.hush();
    expect(cast.character.speak).toHaveBeenLastCalledWith(0);
  });

  it('says which lines are heard and need no bubble', () => {
    withVoice(null);
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    expect(lines()).toMatchObject([{ heard: false }]);
    withVoice(3);
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    expect(lines()).toMatchObject([{ heard: true }]);
    director.sound = false;
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(0.5);
    expect(last(lines())).toMatchObject({ heard: false });
  });

  it('gives a line once more, to be read, when it is not heard after all', () => {
    const { fail } = withVoice(4);
    see([{ type: 'scopa', seat: 'human' }]);
    run(3);
    const [line] = lines();
    fail();
    expect(lines()).toHaveLength(2);
    expect(lines()[1]).toMatchObject({ text: line.text, heard: false });
    // Long enough to be read from now on
    run(1.5);
    expect(last(said)).toBe(lines()[1]);
    run(1.5);
    expect(last(said)).toBeNull();
  });

  it('forgets about a line that fails when it is over: another one is being said, or nobody sits there', () => {
    const first = withVoice(3);
    see([{ type: 'scopa', seat: 'human' }]);
    run(0.5);
    const [[, fail]] = first.speaker.say.mock.calls;
    see([{ type: 'scopa', seat: 'cpu' }]);
    run(0.5);
    fail();
    expect(lines()).toHaveLength(2);
    expect(last(said)).toMatchObject({ heard: true });
    director.hush();
    first.fail();
    expect(last(said)).toBeNull();
  });

  // -- a player who takes long -------------------------------------------------

  /** Somebody at the table: what they do, and what they have before them. */
  const somebody = () => {
    const player = { stirred: false, isMoving: false, hasStirred: () => { const { stirred } = player; player.stirred = false; return stirred; }, seesTable: vi.fn(() => true) };
    const stage = { camera: new PerspectiveCamera(), nudgeCamera: vi.fn() } as unknown as Stage;
    director = new Director({ stage, effects, player, say: (line) => said.push(line) });
    director.sound = false;
    director.setCast('furbo', cast.character, null);
    said.length = 0;
    return player;
  };
  const patience = PERSONAS.furbo.patience;
  const yourTurn = () => see([{ type: 'turn', seat: 'human' }]);
  const count = (act: Act) => cast.reactions.filter((one) => one === act).length;
  /** The middle of every range: no pause is longer or shorter than meant. */
  const evenly = () => vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const cuesOf = (list: SpeechLine[]) => list.map(({ text }) => (['impatient', 'stillWaiting'] as const).find((cue) => LINES.furbo!.en[cue]!.includes(text)));

  it.each(['scimmietta', 'furbo', 'esperto', 'claude', 'apple'] as const)('speaks up when the player takes long (%s)', (id) => {
    for (let seed = 1; seed < 6; seed++) {
      begin();
      chance(seed * 77);
      director.setCast(id, cast.character, null);
      said.length = 0;
      yourTurn();
      run(PERSONAS[id].patience * 0.8);
      expect(count('impatient')).toBe(0);
      run(PERSONAS[id].patience * 0.4);
      expect(count('impatient')).toBe(1);
      expect(LINES[id]!.en.impatient).toContain(lines()[0].text);
    }
  });

  it('has another word or two, never the same, and then only sighs', () => {
    evenly();
    yourTurn();
    run(patience * 23);
    const spoken = lines();
    expect(cuesOf(spoken)).toEqual(['impatient', 'stillWaiting', 'stillWaiting', 'stillWaiting']);
    expect(new Set(spoken.map(({ text }) => text)).size).toBe(4);
    expect(count('impatient')).toBeGreaterThan(5);
  });

  it('is as patient at a fast table as at any other', () => {
    evenly();
    director.duration = 0.5;
    yourTurn();
    run(patience - 0.5);
    expect(count('impatient')).toBe(0);
    run(1);
    expect(count('impatient')).toBe(1);
  });

  it.each<[string, Partial<TableSnapshot>]>([
    ['it is not the player’s turn', { turn: 'cpu', canAct: false, thinking: 'cpu' }],
    ['nothing can be played, or the player only watches', { canAct: false }],
    ['the cards are being dealt', { turn: null, canAct: false, phase: 'dealing' }],
  ])('does not count time while %s', (_, patch) => {
    evenly();
    yourTurn();
    see([], { ...base, ...patch });
    run(60);
    expect(count('impatient')).toBe(0);
    see([]);
    run(patience + 0.5);
    expect(count('impatient')).toBe(1);
  });

  it('never hurries a person who plays online', () => {
    director.setCast('maschera', cast.character, null);
    yourTurn();
    run(300);
    expect(count('impatient')).toBe(0);
  });

  it('begins a shorter wait when the player picks a card', () => {
    evenly();
    yourTurn();
    run(patience - 1);
    see([], { ...base, selection: { ...base.selection, handCardId: 'cups-1' } });
    run(patience / 2 - 0.5);
    expect(count('impatient')).toBe(0);
    run(patience / 2);
    expect(count('impatient')).toBe(1);
  });

  it('gives even the least patient time to choose what the card is to take', () => {
    evenly();
    director.setCast('scimmietta', cast.character, null);
    yourTurn();
    run(6);
    see([], { ...base, selection: { ...base.selection, handCardId: 'cups-7' } });
    run(4);
    // Another card for it, and one more: each time it begins anew
    see([], { ...base, selection: { ...base.selection, handCardId: 'cups-7', chosenIds: ['cups-3'] } });
    run(6.5);
    expect(count('impatient')).toBe(0);
    run(1);
    expect(count('impatient')).toBe(1);
  });

  it('keeps quiet while the player holds a card, and for a while after', () => {
    evenly();
    yourTurn();
    run(3);
    director.attention = new Vector3();
    run(40);
    director.attention = null;
    run(patience / 2 - 0.5);
    expect(count('impatient')).toBe(0);
    run(1);
    expect(count('impatient')).toBe(1);
  });

  it('keeps quiet when the player has just touched something, or come back to the page', () => {
    evenly();
    const player = somebody();
    yourTurn();
    run(patience - 0.5);
    player.stirred = true;
    run(patience / 2 - 0.5);
    expect(count('impatient')).toBe(0);
    run(1);
    expect(count('impatient')).toBe(1);
  });

  it('lets the mouse come to rest, but not for ever', () => {
    evenly();
    const player = somebody();
    yourTurn();
    player.isMoving = true;
    run(patience + 2);
    expect(count('impatient')).toBe(0);
    player.isMoving = false;
    run(0.1);
    expect(count('impatient')).toBe(1);
    cast.reactions.length = 0;
    player.isMoving = true;
    run(patience * 2 + 5);
    expect(count('impatient')).toBe(1);
  });

  it('says nothing to somebody who has a dialog before them, and does not ask the page all the time', () => {
    evenly();
    const player = somebody();
    player.seesTable.mockReturnValue(false);
    yourTurn();
    run(60);
    expect(count('impatient')).toBe(0);
    expect(player.seesTable.mock.calls.length).toBeLessThan(12);
    // Whoever closes it has pressed something
    player.seesTable.mockReturnValue(true);
    player.stirred = true;
    run(patience / 2 - 0.5);
    expect(count('impatient')).toBe(0);
    run(1);
    expect(count('impatient')).toBe(1);
  });

  it('waits for what is going on: a line that is being said, a card on its way', () => {
    evenly();
    const { speaker, end } = withVoice(patience + 4);
    see([{ type: 'turn', seat: 'human' }, { type: 'scopa', seat: 'cpu' }]);
    run(patience + 3);
    expect(speaker.say).toHaveBeenCalledOnce();
    expect(count('impatient')).toBe(0);
    end();
    run(3.5);
    expect(count('impatient')).toBe(1);

    begin();
    const table = { action: new Vector3() as Vector3 | null, spotOf: () => null };
    director.table = table;
    yourTurn();
    run(patience + 5);
    expect(count('impatient')).toBe(0);
    table.action = null;
    run(1);
    expect(count('impatient')).toBe(0);
    run(0.5);
    expect(count('impatient')).toBe(1);
  });

  it('starts afresh with what happened while nobody was looking', () => {
    evenly();
    yourTurn();
    run(patience - 1);
    director.catchUp(base);
    run(patience - 1);
    expect(count('impatient')).toBe(0);
    run(2);
    expect(count('impatient')).toBe(1);
  });

  it('looks at the player when it speaks up, and then at the cards in their hand as well', () => {
    chance(5);
    yourTurn();
    run(patience * 0.8);
    expect(cast.looks.some((at) => at && at.y > 4)).toBe(false);
    while (!count('impatient')) run(0.05);
    expect(last(cast.looks)?.toArray()).toEqual([0, 0, 0]);
    run(12);
    expect(cast.looks.some((at) => at && at.y > 4)).toBe(true);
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

  it('laughs at a player who missed the chance, not at one who took something else', () => {
    onlySounds();
    const laughs = [undefined, 'cups-3'].map((taken) => {
      begin();
      const { move } = game({ table: cards('cups-3') });
      move('cpu', 'cups-4');
      // They hold a card for long
      director.attention = new Vector3();
      run(20);
      director.attention = null;
      said.length = 0;
      move('human', taken ? 'clubs-3' : 'clubs-9', taken);
      run(1);
      expect(last(cast.reactions)).toBe('gloat');
      return sounds().length;
    });
    expect(laughs).toEqual([1, 0]);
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

  // -- the end of a round -----------------------------------------------------

  const noTrick = { lead: null, follow: null, winner: null };
  const takes = (id: string, taken: string) => ({ human: emptyPile, cpu: { cards: cards(`${taken} ${id}`), scopaCards: [] } });
  /** Each: how things stand before the last card is played, the moment that calls for the act, and the act. */
  const LAST_MOVES: Array<[string, Partial<TableSnapshot>, Partial<TableSnapshot>, Act]> = [
    ['lays the last card down', { hands: { human: [], cpu: cards('cups-4') } },
      // Still on its way, and still in the hand
      { play: { seat: 'cpu', card: card('cups-4'), captured: [], phase: 'moving' } }, 'noCapture'],
    ['takes something with the last card, and others are left', { hands: { human: [], cpu: cards('coins-10') } },
      { play: { seat: 'cpu', card: card('coins-10'), captured: cards('cups-10'), phase: 'capturing' }, hands: { human: [], cpu: [] }, table: cards('swords-10'), piles: takes('coins-10', 'cups-10'), turn: null }, 'capture'],
    ['takes the sette bello with the last card', { hands: { human: [], cpu: cards('cups-7') }, table: cards('coins-7 swords-10') },
      { play: { seat: 'cpu', card: card('cups-7'), captured: cards('coins-7'), phase: 'capturing' }, hands: { human: [], cpu: [] }, table: cards('swords-10'), piles: takes('cups-7', 'coins-7'), turn: null }, 'setteBello'],
    ['loses the last trick', { game: 'briscola', trump: null, table: cards('cups-1'), hands: { human: cards('cups-3'), cpu: [] }, trick: { ...noTrick, lead: { seat: 'human', card: card('cups-1') } } },
      // Both cards lie there a little longer
      { hands: { human: [], cpu: [] }, table: cards('cups-1 cups-3'), trick: { lead: { seat: 'human', card: card('cups-1') }, follow: { seat: 'cpu', card: card('cups-3') }, winner: 'human' }, turn: null }, 'byAHair'],
  ];

  it.each(LAST_MOVES)('leaves the last word to the end of the round when it %s', (_, before, after, act) => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { show } = game({ deckCount: 0, ...before });
    show(after);
    run(1.2);
    expect(cast.reactions).toEqual([act]);
    expect(said.filter(Boolean)).toHaveLength(0);
    show({ play: null, hands: { human: [], cpu: [] }, phase: 'roundEnd', roundResult: { winner: 'cpu', matchWinner: null } });
    run(1);
    expect(cast.reactions).toEqual([act, 'winRound']);
    expect(LINES.furbo!.en.winRound).toContain(said.find(Boolean)?.text);
  });

  it('speaks about the move before the last one, also when the last follows at once', () => {
    const { move } = game({ deckCount: 0, table: cards('coins-7 cups-10'), hands: { human: cards('clubs-9'), cpu: cards('cups-7') } });
    move('cpu', 'cups-7', 'coins-7');
    run(0.1);
    move('human', 'clubs-9');
    run(1);
    expect(LINES.furbo!.en.setteBello).toContain(said.find(Boolean)?.text);
  });

  it('speaks about a scopa while the last card is only being chosen', () => {
    const { show } = game({ deckCount: 0, table: cards('cups-9'), hands: { human: cards('clubs-9'), cpu: cards('cups-7') }, turn: 'human' });
    show({
      hands: { human: [], cpu: cards('cups-7') }, table: [], piles: { human: { cards: cards('cups-9 clubs-9'), scopaCards: cards('clubs-9') }, cpu: emptyPile },
      play: { seat: 'cpu', card: card('cups-7'), captured: [], phase: 'reveal' }, turn: 'cpu',
    });
    run(1);
    expect(LINES.furbo!.en.oppScopa).toContain(said.find(Boolean)?.text);
  });

  it('has a last word for a match that ends before its last card', () => {
    const { show } = game();
    show({ phase: 'roundEnd', roundResult: { winner: 'cpu', matchWinner: 'cpu' } });
    run(1);
    expect(LINES.furbo!.en.winMatch).toContain(said.find(Boolean)?.text);
  });

  it.each(['roundEnd', 'matchEnd'] as const)('begins nothing else when the %s is there already', (type) => {
    // The leftovers go to it, and the sette bello is among them
    see([{ type: 'setteBello', seat: 'cpu' }, { type, winner: 'cpu' }]);
    run(4);
    expect(cast.reactions).toEqual([type === 'roundEnd' ? 'winRound' : 'winMatch']);
    expect(said.filter(Boolean)).toHaveLength(1);
    expect(effects.coinBurst).toHaveBeenCalledOnce();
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
