// The engine's queue of scene changes, without a graphics context: whoever
// builds something is a stand-in that is ready when the test says so.

import { Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { SPEED_MULTIPLIER } from '../hooks/useSettings';
import type { QualityLevel, QualitySetting, TableSnapshot } from './contract';
import { Director } from './director/Director';
import { Music } from './music/Music';
import { CardSounds } from './sound/CardSounds';
import { Speaker } from './speech/Speaker';
import { known, learn, meet } from './stage/aptitude';
import { QUALITY, type Light } from './stage/quality';
import { acquireTableEngine, dismissTable, prepareTable, releaseEngine, type EngineOptions, type TableEngine } from './TableEngine';

const world = vi.hoisted(() => ({
  /** What is being built: name -> let it finish, or fail. */
  building: new Map<string, { done: () => void; fail: () => void }>(),
  stage: { choose: vi.fn(), measure: vi.fn(), setFade: vi.fn(), start: vi.fn(), stop: vi.fn(), lost: () => {}, tier: null as ((level: string, hair?: string) => void) | null, examine: vi.fn<() => Promise<void>>(() => Promise.resolve()) },
  shown: vi.fn(),
  /** Goes on while the table is being made. */
  meanwhile: () => {},
  /** The cloth of every table that was made. */
  laid: [] as string[],
  /** Everything that was made, and for which tier; and the stage it is on. */
  made: [] as string[],
  on: null as { light: Light } | null,
  setCloth: vi.fn<(cloth: string) => Promise<void>>(() => Promise.resolve()),
  setVenueQuality: vi.fn(),
  /** What the place was told to throw its shadows for; `resized` is what the stage tells after a change of its size. */
  frame: vi.fn<(view: unknown) => void>(),
  resized: () => {},
  setEffectsQuality: vi.fn(),
  setCharacterQuality: vi.fn(),
  cards: { made: vi.fn(), setSpeed: vi.fn(), setDeck: vi.fn() },
  /** One after the other. */
  cardTables: [] as { setActions: Mock; dispose: Mock }[],
  resize: vi.fn<(width: number, height: number) => void>(),
  /** The testers' button (?stats=2) is taken away. */
  hideButton: vi.fn(),
  startSculpting: vi.fn(),
  stopSculpting: vi.fn(),
  keepSculptures: vi.fn(),
  /** Asks the server for a voice; whoever wants an answer has to give it. */
  fetch: vi.fn<(url: string) => Promise<Response>>(() => new Promise(() => {})),
  musicUrl: vi.fn<() => string | null>(() => null),
}));

const built = vi.hoisted(() => <T,>(name: string, thing: T) => new Promise<T>((resolve, reject) => {
  world.building.set(name, { done: () => resolve(thing), fail: () => reject(new Error(name)) });
}));

vi.mock('./stage/Stage', async () => {
  const { levelFor } = await import('./stage/quality');
  return { Stage: class {
    quality: string = levelFor('auto');
    examine = world.stage.examine;
    calm = false;
    renderer = {};
    camera = {};
    viewAtRest = () => 'at rest';
    scene = new Object3D();
    canvas = {
      addEventListener: (type: string, fn: () => void) => {
        if (type === 'webglcontextlost') world.stage.lost = fn;
      },
      remove: vi.fn(),
    };
    light: Light = 'full';
    constructor() {
      world.on = this;
    }
    choose = (setting: QualitySetting) => {
      this.quality = levelFor(setting);
      world.stage.choose(setting);
    };
    measure = world.stage.measure;
    setFade = world.stage.setFade;
    setParallax = vi.fn();
    nudgeCamera = vi.fn();
    onResize = (fn: () => void) => void (world.resized = fn);
    drawnSize = { width: 100, height: 100 };
    onQuality = (fn: (shadows: string, hair: string) => void) => {
      world.stage.tier = (level, hair = level) => {
        this.quality = level;
        fn(level, hair);
      };
    };
    onFrame = vi.fn();
    resize = world.resize;
    start = world.stage.start;
    stop = world.stage.stop;
    prepare = () => Promise.resolve();
    preparePasses = () => Promise.resolve();
    warmUp = () => Promise.resolve();
    dispose = vi.fn();
  } };
});
vi.mock('./ui/load', () => ({ asksToMeasure: true }));
vi.mock('./stage/Measuring', () => ({ Measuring: class { hide = world.hideButton; dispose = vi.fn(); } }));
vi.mock('./venues', () => ({
  createTable: ({ cloth, quality }: { cloth: string; quality: string }) => {
    world.laid.push(cloth);
    world.made.push(`${cloth} ${quality}`);
    world.meanwhile();
    return Promise.resolve({ object: new Object3D(), setCloth: world.setCloth, dispose: vi.fn() });
  },
  createVenue: (id: string, { quality }: { quality: string }) => world.made.push(`${id} ${quality}`) && built(id, {
    id, object: new Object3D(), enter: () => vi.fn(), setAccent: vi.fn(), setQuality: world.setVenueQuality, frame: world.frame, dispose: vi.fn(),
  }),
}));
vi.mock('./characters', () => ({
  createCharacter: (id: string, { quality }: { quality: string }) => world.made.push(`${id} ${quality}`) && built(id, {
    id, object: new Object3D(), setSpeed: vi.fn(), setThinking: vi.fn(), setMood: vi.fn(), react: vi.fn(), speak: vi.fn(), dispose: vi.fn(),
    setQuality: world.setCharacterQuality,
  }),
}));
vi.mock('./characters/sculpt/sculptor', () => ({ startSculpting: world.startSculpting, stopSculpting: world.stopSculpting }));
vi.mock('./characters/sculpt/keep', () => ({ keepSculptures: world.keepSculptures }));
// What is fetched here are voices; the card sounds and the music have tests of their own
vi.mock('./sound/packUrl', () => ({ KIT_URL: null }));
vi.mock('./music/packUrls', () => ({ musicUrl: world.musicUrl }));
vi.mock('./speech/packUrls', () => ({ packUrl: (persona: string, language: string) => `${persona}.${language}` }));
vi.mock('./effects/Effects', () => ({ Effects: class { object = new Object3D(); setQuality = world.setEffectsQuality; setViewHeight = vi.fn(); dispose = vi.fn(); } }));
vi.mock('./cards/CardTable', () => ({
  CardTable: class {
    object = new Object3D();
    ready = Promise.resolve();
    setActions = vi.fn();
    setSpeed = world.cards.setSpeed;
    setDeck = world.cards.setDeck;
    setOpponent = vi.fn();
    cancelPointer = vi.fn();
    update = world.shown;
    dispose = vi.fn();
    constructor(made: { deck: string }) {
      world.cards.made(made.deck);
      world.cardTables.push(this);
    }
  },
}));

const round: TableSnapshot = {
  game: 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'human', thinking: null, canAct: true,
  deckCount: 30, trump: null, hands: { human: [], cpu: [] }, handFaceUp: { human: true, cpu: false }, table: [], trick: null,
  piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
  selection: { handCardId: null, chosenIds: [], targetIds: [] }, scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};

const options: EngineOptions = {
  opponent: 'furbo', deck: 'napoletane', tableCloth: 'place', speed: 'normal',
  quality: 'auto', soundEnabled: false, voice: 'speech', music: true, language: 'en',
};

describe('TableEngine', () => {
  let engine: TableEngine;
  const settle = () => vi.advanceTimersByTimeAsync(300);
  const finish = async (...names: string[]) => {
    await settle();
    for (const name of names) world.building.get(name)!.done();
    await settle();
  };
  /** pending until the promise has settled. */
  const watch = (scene: Promise<void>) => {
    const state = { is: 'pending' };
    scene.then(() => { state.is = 'up'; }, () => { state.is = 'failed'; });
    return state;
  };
  /** Nothing is known about the device. */
  const forget = () => ['another chip', 'a chip'].forEach(meet);
  const attach = () => engine.attach({ appendChild: vi.fn(), clientWidth: 100, clientHeight: 100 } as unknown as HTMLElement);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('innerWidth', 1200);
    vi.stubGlobal('innerHeight', 800);
    vi.stubGlobal('document', { hidden: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('fetch', world.fetch);
    // On this device 'auto' is the highest
    vi.stubGlobal('navigator', { hardwareConcurrency: 10 });
    forget();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    world.building.clear();
    world.laid = [];
    world.made = [];
    world.cardTables = [];
    world.meanwhile = () => {};
    engine = acquireTableEngine();
  });

  afterEach(() => {
    releaseEngine(engine);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('applies the saved quality before anything is built', async () => {
    void engine.configure({ ...options, quality: 'low' });
    expect(world.stage.choose).toHaveBeenCalledExactlyOnceWith('low');
    await finish('osteria', 'furbo');
    void engine.configure({ ...options, quality: 'low', deck: 'sarde' });
    expect(world.stage.choose).toHaveBeenCalledOnce();
    void engine.configure(options);
    expect(world.stage.choose).toHaveBeenLastCalledWith('auto');
  });

  it('takes settings that change while the table is being made', async () => {
    world.meanwhile = () => void engine.configure({ ...options, deck: 'sarde', tableCloth: 'night', speed: 'fast' });
    void engine.configure(options);
    await settle();
    expect(world.cards.made).toHaveBeenCalledOnce();
    expect(world.cards.setDeck).toHaveBeenLastCalledWith('sarde');
    expect(world.cards.setSpeed).toHaveBeenLastCalledWith(SPEED_MULTIPLIER.fast);
    expect(world.laid).toEqual(['redCheck', 'night']);
  });

  it('lays the cloth of the place, and another one only in the dark', async () => {
    void engine.configure(options);
    await finish('osteria', 'furbo');
    expect(world.laid).toEqual(['redCheck']);

    void engine.configure({ ...options, opponent: 'esperto' });
    await vi.advanceTimersByTimeAsync(200);
    // The old scene is still fading out
    expect(world.laid).toEqual(['redCheck']);
    await finish('studio', 'esperto');
    expect(world.laid).toEqual(['redCheck', 'green']);
    expect(world.setCloth).not.toHaveBeenCalled();
  });

  it('changes the cloth in mid-game without a new scene', async () => {
    attach();
    const scene = engine.configure(options);
    await finish('osteria', 'furbo');
    expect(engine.configure({ ...options, tableCloth: 'lemon' })).toBe(scene);
    expect(world.setCloth).toHaveBeenLastCalledWith('lemon');
    // The cloth of the place, chosen by name, is the one that lies there
    void engine.configure({ ...options, tableCloth: 'place' });
    void engine.configure({ ...options, tableCloth: 'redCheck' });
    expect(world.setCloth.mock.calls).toEqual([['lemon'], ['redCheck']]);

    // A cloth of the player's own stays for the next opponent
    void engine.configure({ ...options, tableCloth: 'redCheck', opponent: 'esperto' });
    await finish('studio', 'esperto');
    expect(world.laid).toEqual(['redCheck']);
  });

  it('tries again with the next change of an option when a cloth could not be made', async () => {
    attach();
    void engine.configure(options);
    await finish('osteria', 'furbo');
    world.setCloth.mockRejectedValueOnce(new Error('no memory'));
    void engine.configure({ ...options, tableCloth: 'wine' });
    await settle();
    expect(console.error).toHaveBeenCalledOnce();
    void engine.configure({ ...options, tableCloth: 'wine', soundEnabled: !options.soundEnabled });
    expect(world.setCloth.mock.calls).toEqual([['wine'], ['wine']]);
  });

  it('has the cloth ready that was chosen while the place was made or nobody looked', async () => {
    const leave = attach();
    void engine.configure(options);
    await settle();
    void engine.configure({ ...options, tableCloth: 'wine' });
    const scene = watch(engine.configure({ ...options, tableCloth: 'night' }));
    await finish('osteria', 'furbo');
    expect(world.laid).toEqual(['redCheck', 'night']);
    expect(scene.is).toBe('up');
    leave();

    // The next match does not begin behind the loading picture
    world.shown.mockClear();
    const steps: number[] = [];
    const next = watch(engine.configure({ ...options, tableCloth: 'blueCheck' }));
    engine.onProgress((fraction) => steps.push(fraction));
    world.meanwhile = () => engine.update(round);
    expect(next.is).toBe('pending');
    await settle();
    expect(next.is).toBe('up');
    expect(world.laid).toEqual(['redCheck', 'night', 'blueCheck']);
    expect(steps).toEqual([0, 1]);
    expect(world.shown).toHaveBeenCalledOnce();
    expect(world.setCloth).not.toHaveBeenCalled();
  });

  it('passes the quality tier on to the place, also one that was being built, and to the opponent', async () => {
    void engine.configure(options);
    await settle();
    world.stage.tier!('medium');
    await finish('osteria', 'furbo');
    expect(world.setVenueQuality).toHaveBeenLastCalledWith('medium');
    world.stage.tier!('low');
    expect(world.setVenueQuality).toHaveBeenLastCalledWith('low');
    expect(world.setEffectsQuality).toHaveBeenLastCalledWith('low');
    expect(world.setCharacterQuality).toHaveBeenLastCalledWith('low');
    // The hair stays longer than the finer shadows
    world.stage.tier!('low', 'medium');
    expect(world.setVenueQuality).toHaveBeenLastCalledWith('low');
    expect(world.setCharacterQuality).toHaveBeenLastCalledWith('medium');
  });

  it('has the place cast its shadows for the camera at rest, wherever that is when the size of the window is told', async () => {
    void engine.configure(options);
    await finish('osteria', 'furbo');
    world.resized();
    expect(world.frame.mock.calls).toEqual([['at rest'], ['at rest']]);
  });

  it('is ready again only when the next opponent sits there, and says how far it is', async () => {
    const steps: number[] = [];
    attach();
    const first = engine.configure(options);
    await finish('osteria', 'furbo');
    expect(watch(first)).toEqual({ is: 'pending' });
    await settle();
    expect(engine.configure({ ...options, deck: 'sarde' })).toBe(first);

    engine.onProgress((fraction) => steps.push(fraction));
    const second = watch(engine.configure({ ...options, opponent: 'esperto' }));
    await finish('studio');
    expect(second.is).toBe('pending');
    expect(world.stage.measure).toHaveBeenLastCalledWith(false);
    await finish('esperto');
    expect(second.is).toBe('up');
    expect(world.stage.measure).toHaveBeenLastCalledWith(true);
    expect(steps).toEqual([1, 0, 0.15, 0.525, 0.9, 1]);
  });

  it('has nothing to do for an opponent who is back before the other one came', async () => {
    void engine.configure(options);
    await finish('osteria', 'furbo');
    const steps: number[] = [];
    engine.onProgress((fraction) => steps.push(fraction));
    void engine.configure({ ...options, opponent: 'esperto' });
    const back = watch(engine.configure(options));
    await settle();
    expect(back.is).toBe('up');
    expect(world.building.has('esperto')).toBe(false);
    expect(steps[steps.length - 1]).toBe(1);
  });

  it('counts only what has to be made', async () => {
    void engine.configure({ ...options, opponent: 'claude' });
    await finish('terrazza', 'claude');
    const steps: number[] = [];
    engine.onProgress((fraction) => steps.push(fraction));
    void engine.configure({ ...options, opponent: 'gemini' });
    await settle();
    // The place stays: no progress before the new opponent is there
    expect(steps).toEqual([1, 0, 0.15]);
    await finish('gemini');
    expect(steps).toEqual([1, 0, 0.15, 0.9, 1]);
  });

  it('reports a failure to the view, also for an opponent queued behind it', async () => {
    attach();
    void engine.configure(options);
    await finish('osteria', 'furbo');
    const second = watch(engine.configure({ ...options, opponent: 'esperto' }));
    await settle();
    const third = watch(engine.configure({ ...options, opponent: 'claude' }));
    world.building.get('studio')!.fail();
    await settle();
    expect([second.is, third.is]).toEqual(['failed', 'failed']);
    // The view lets go of it
    expect(acquireTableEngine()).toBe(engine);
  });

  it('is not used again if it breaks while no view shows it', async () => {
    attach()();
    void engine.configure(options).catch(() => undefined);
    await settle();
    world.building.get('furbo')!.fail();
    await settle();
    const next = acquireTableEngine();
    expect(next).not.toBe(engine);

    engine = next;
    world.stage.lost();
    engine = acquireTableEngine();
    expect(engine).not.toBe(next);
    attach();
    world.stage.lost();
    expect(acquireTableEngine()).toBe(engine);
  });

  it('never opens for an opponent nobody waits for any more', async () => {
    void engine.configure({ ...options, opponent: 'esperto' });
    await settle();
    const last = watch(engine.configure({ ...options, opponent: 'scimmietta' }));
    engine.update({ ...round, phase: 'dealing', dealStage: 'table' });
    await finish('studio', 'esperto');
    expect(world.shown).not.toHaveBeenCalled();
    await finish('piazza', 'scimmietta');
    expect(last.is).toBe('up');
    expect(world.shown).toHaveBeenCalledOnce();
  });

  // -- before there is a view --------------------------------------------------

  const gone = () => acquireTableEngine() !== engine;
  /** The one the page has now, for afterEach. */
  const current = () => (engine = acquireTableEngine());
  const minutes = (n: number) => vi.advanceTimersByTimeAsync(n * 60_000);

  it('is there at once for a view that comes up when everything is ready', async () => {
    expect(engine.isUp).toBe(false);
    const prepared = watch(prepareTable(options));
    // In the shape of the window, where the view is going to be
    expect(world.resize).toHaveBeenLastCalledWith(300, 200);
    expect(engine.isUp).toBe(false);
    await finish('osteria', 'furbo');
    expect(prepared.is).toBe('up');
    // Nothing moves without a view
    expect(world.stage.start).not.toHaveBeenCalled();

    world.building.clear();
    const scene = engine.configure(options);
    expect(engine.isUp).toBe(true);
    world.stage.setFade.mockClear();
    attach();
    expect(world.stage.setFade).toHaveBeenCalledExactlyOnceWith(0);
    expect(engine.configure(options)).toBe(scene);
    await settle();
    expect(world.building.size).toBe(0);
    expect(world.laid).toEqual(['redCheck']);
    // Someone else: the game has to know at once that it must wait again
    void engine.configure({ ...options, opponent: 'esperto' });
    expect(engine.isUp).toBe(false);
  });

  it('goes on being made for a view that comes up early, and says how far it is', async () => {
    void prepareTable(options);
    await finish('osteria');
    const scene = watch(engine.configure(options));
    attach();
    expect(engine.isUp).toBe(false);
    const steps: number[] = [];
    engine.onProgress((fraction) => steps.push(fraction));
    await finish('furbo');
    expect(scene.is).toBe('up');
    expect(steps).toEqual([0.525, 0.9, 1]);
    expect(world.laid).toEqual(['redCheck']);
  });

  it('is let go when nobody comes for some minutes, but not from under a view', async () => {
    void prepareTable(options);
    await finish('osteria', 'furbo');
    await minutes(2.5);
    expect(gone()).toBe(false);
    // Another choice, another wait
    void prepareTable({ ...options, deck: 'sarde' });
    await minutes(2.5);
    expect(gone()).toBe(false);
    const leave = attach();
    await minutes(10);
    expect(gone()).toBe(false);
    leave();
    await minutes(0.4);
    expect(gone()).toBe(false);
    await minutes(0.2);
    expect(gone()).toBe(true);
    current();
    void prepareTable(options);
    await finish('osteria', 'furbo');
    await minutes(3.1);
    expect(gone()).toBe(true);
    current();
  });

  it('is not touched by a preparation that comes too late', async () => {
    attach();
    const scene = engine.configure(options);
    world.resize.mockClear();
    void prepareTable({ ...options, opponent: 'esperto' });
    await minutes(4);
    expect(gone()).toBe(false);
    expect(engine.configure(options)).toBe(scene);
    expect(world.resize).not.toHaveBeenCalled();
    expect(world.building.has('esperto')).toBe(false);
  });

  it('stops being made when the classic table is chosen, and goes soon if it is ready', async () => {
    const prepared = watch(prepareTable(options));
    await settle();
    dismissTable(false);
    expect(world.stopSculpting).toHaveBeenCalled();
    expect(gone()).toBe(true);
    await finish('osteria', 'furbo');
    expect(prepared.is).not.toBe('pending');
    expect(console.error).not.toHaveBeenCalled();

    current();
    void prepareTable(options);
    await finish('osteria', 'furbo');
    dismissTable(false);
    await minutes(0.05);
    // 3D after all
    void prepareTable(options);
    await minutes(1);
    expect(gone()).toBe(false);
    dismissTable(false);
    await minutes(0.1);
    expect(gone()).toBe(true);
    current();
    attach();
    dismissTable(false);
    await minutes(1);
    expect(gone()).toBe(false);
  });

  it('stops being made for a player who gives up on the loading picture, but waits for one who has played at it', async () => {
    const leave = attach();
    const scene = watch(engine.configure(options));
    await settle();
    leave();
    dismissTable(true);
    expect(world.stopSculpting).toHaveBeenCalled();
    expect(gone()).toBe(true);
    await finish('osteria', 'furbo');
    expect(scene.is).not.toBe('pending');
    expect(console.error).not.toHaveBeenCalled();

    current();
    const leaveAgain = attach();
    void engine.configure(options);
    await finish('osteria', 'furbo');
    leaveAgain();
    dismissTable(true);
    await minutes(0.4);
    expect(gone()).toBe(false);
    await minutes(0.2);
    expect(gone()).toBe(true);
    current();
  });

  it('is not ready before the deck is that was chosen last', async () => {
    void prepareTable(options);
    await finish('osteria', 'furbo');
    expect(engine.isUp).toBe(true);

    /** The deck asked for last is printed. */
    let print = () => {};
    world.cards.setDeck.mockImplementation(() => new Promise((resolve) => (print = () => resolve(undefined))));
    // For the view that comes up now, or on the start screen
    const next = watch(engine.configure({ ...options, deck: 'piacentine' }));
    expect(world.cards.setDeck).toHaveBeenLastCalledWith('piacentine');
    expect(engine.isUp).toBe(false);
    const leave = attach();
    // The view's first snapshot comes in a microtask, too (useEngine.ts)
    await Promise.resolve();
    engine.update({ ...round, phase: 'dealing', dealStage: 'table' });
    await settle();
    expect(next.is).toBe('pending');
    expect(world.shown).not.toHaveBeenCalled();
    print();
    await settle();
    expect(next.is).toBe('up');
    expect(world.shown).toHaveBeenCalledOnce();
    leave();

    // Together with another opponent
    const other = watch(engine.configure({ ...options, opponent: 'esperto', deck: 'sarde' }));
    await finish('studio', 'esperto');
    expect(world.cards.setDeck).toHaveBeenLastCalledWith('sarde');
    expect(other.is).toBe('pending');
    print();
    await settle();
    expect(other.is).toBe('up');

    // Before the eyes of the player the old one stays until the new one is printed
    attach();
    void engine.configure({ ...options, opponent: 'esperto', deck: 'romagnole' });
    expect(engine.isUp).toBe(true);
    world.cards.setDeck.mockReset();
  });

  it('spoils nothing for the view when it could not be made', async () => {
    const prepared = watch(prepareTable(options));
    await settle();
    world.building.get('furbo')!.fail();
    await settle();
    expect(prepared.is).toBe('failed');
    expect(gone()).toBe(true);
    current();
    attach();
    const scene = watch(engine.configure(options));
    await finish('osteria', 'furbo');
    expect(scene.is).toBe('up');
  });

  it('does not wait for the sculpture of somebody who will not be seen', async () => {
    void prepareTable(options);
    await finish('osteria');
    // As the sculptor does it: whoever waits for the figure hears that it has failed
    world.stopSculpting.mockImplementationOnce(() => world.building.get('furbo')!.fail());
    const next = watch(prepareTable({ ...options, opponent: 'esperto' }));
    expect(world.stopSculpting).toHaveBeenCalledOnce();
    expect(world.startSculpting).toHaveBeenCalledOnce();
    await finish('studio', 'esperto');
    expect(next.is).toBe('up');
    expect(world.startSculpting).toHaveBeenCalledTimes(2);
    expect(console.error).not.toHaveBeenCalled();
    expect(gone()).toBe(false);
    // Nobody is being sculpted now: nothing to stop
    world.stopSculpting.mockClear();
    void prepareTable(options);
    expect(world.stopSculpting).not.toHaveBeenCalled();
  });

  it('is made anew for another quality, as long as nobody looks', async () => {
    void prepareTable(options);
    await finish('osteria', 'furbo');
    // The tier it has anyway
    void prepareTable({ ...options, quality: 'high' });
    expect(gone()).toBe(false);
    void prepareTable({ ...options, quality: 'low' });
    expect(gone()).toBe(true);
    current();
  });

  describe('a tier chosen in the middle of a match', () => {
    /** A match at one tier, in which another one is chosen. */
    const play = async (from: QualitySetting, to: QualitySetting) => {
      const leave = attach();
      void engine.configure({ ...options, quality: from });
      await finish('osteria', 'furbo');
      void engine.configure({ ...options, quality: to });
      world.stage.tier!(to);
      expect(gone()).toBe(false);
      world.made = [];
      return leave;
    };

    it.each([['medium', 'low'], ['low', 'medium']] as const)('is that of the next one in full (%s, then %s)', async (from, to) => {
      (await play(from, to))();
      void prepareTable({ ...options, quality: to });
      expect(gone()).toBe(true);
      current();
      await finish('osteria', 'furbo');
      expect(world.made.sort()).toEqual([`furbo ${to}`, `osteria ${to}`, `redCheck ${to}`]);
      expect(world.on!.light).toBe(QUALITY[to].light);
      expect(world.setVenueQuality).toHaveBeenLastCalledWith(to);
      // That was that
      void prepareTable({ ...options, quality: to });
      expect(gone()).toBe(false);
    });

    it('also if the player presses Start before anything can be made ready, but not for one that was given up again', async () => {
      const leave = await play('medium', 'low');
      expect(acquireTableEngine({ ...options, quality: 'low' })).toBe(engine);
      void engine.configure({ ...options, quality: 'medium' });
      leave();
      expect(acquireTableEngine({ ...options, quality: 'medium' })).toBe(engine);
      const next = acquireTableEngine({ ...options, quality: 'low' });
      expect(next).not.toBe(engine);
      engine = next;
    });

    it('leaves the light as it is until then, and with the simpler one the small shadow map that belongs to it', async () => {
      await play('low', 'medium');
      expect(world.on!.light).toBe('least');
      expect(world.setVenueQuality).toHaveBeenLastCalledWith('low');
      expect(world.setCharacterQuality).toHaveBeenLastCalledWith('medium');
      // Nor is a new cloth lit in another way than what is beside it
      void engine.configure({ ...options, quality: 'medium', tableCloth: 'lemon' });
      expect(world.on!.light).toBe('least');
    });

    it('is the same with a match that began at medium, which has that filter, too', async () => {
      await play('medium', 'high');
      expect(world.on!.light).toBe('less');
      expect(world.setVenueQuality).toHaveBeenLastCalledWith('medium');
      expect(world.setCharacterQuality).toHaveBeenLastCalledWith('high');
    });

    it('is that of all that is to be seen when somebody else sits down in it, at the same place too', async () => {
      attach();
      void engine.configure({ ...options, opponent: 'claude', quality: 'medium' });
      await finish('terrazza', 'claude');
      engine.update(round);
      void engine.configure({ ...options, opponent: 'claude', quality: 'low' });
      expect(world.on!.light).toBe(QUALITY.medium.light);
      world.made = [];
      const next = watch(engine.configure({ ...options, opponent: 'gemini', quality: 'low' }));
      await finish('terrazza', 'gemini');
      expect(next.is).toBe('up');
      expect(world.made.sort()).toEqual(['gemini low', 'lemon low', 'terrazza low']);
      expect(world.on!.light).toBe('least');
      // The new cards know nothing of the game before
      expect(world.shown.mock.calls.map(([snapshot]) => snapshot)).toEqual([round, round]);
    });
  });

  describe('on a phone, with \'auto\'', () => {
    /** The chip says what a picture at medium takes, after so many seconds. */
    const says = (level: 'low' | 'medium', ms: number, sec = 0.2) =>
      world.stage.examine.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(learn(level, ms)), sec * 1000)));
    /** Everything that is made at a time, once. */
    const made = () => {
      const all = [...world.made].sort();
      world.made = [];
      return all;
    };
    const sceneAt = (level: QualityLevel) => [`furbo ${level}`, `osteria ${level}`, `redCheck ${level}`];

    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      vi.stubGlobal('navigator', { hardwareConcurrency: 8, deviceMemory: 8, vendor: 'Google Inc.' });
      releaseEngine(engine);
      engine = acquireTableEngine();
      says('low', 43);
    });

    it('is made once, for low, if the chip is slow, and not asked about again while the page is open', async () => {
      const prepared = watch(prepareTable(options));
      await finish('osteria', 'furbo');
      expect(prepared.is).toBe('up');
      expect(made()).toEqual(sceneAt('low'));
      expect(world.stage.examine).toHaveBeenCalledOnce();
      expect(acquireTableEngine(options)).toBe(engine);
    });

    it('is made anew for medium before anybody sees it if the chip is quick, cards and all', async () => {
      says('medium', 12);
      const prepared = watch(prepareTable(options)), actions = { onHandCardClick: vi.fn() };
      engine.setActions(actions);
      const steps: number[] = [];
      engine.onProgress((fraction) => steps.push(fraction));
      await finish('osteria', 'furbo');
      // The view that comes up now takes this one, too
      expect(acquireTableEngine(options)).toBe(engine);
      attach();
      const scene = watch(engine.configure(options));
      engine.update(round);
      expect([prepared.is, scene.is, engine.isUp]).toEqual(['pending', 'pending', false]);
      expect(world.shown).not.toHaveBeenCalled();
      await finish('osteria', 'furbo');
      expect([prepared.is, scene.is]).toEqual(['up', 'up']);
      expect(made()).toEqual([...sceneAt('low'), ...sceneAt('medium')].sort());
      const [first, second] = world.cardTables;
      expect(world.cardTables).toHaveLength(2);
      expect(first.dispose).toHaveBeenCalledOnce();
      expect(second.setActions).toHaveBeenLastCalledWith(actions);
      expect(world.shown).toHaveBeenCalledOnce();
      expect(world.on!.light).toBe(QUALITY.medium.light);
      expect(steps).toEqual([...steps].sort((a, b) => a - b));
      expect(world.stage.examine).toHaveBeenCalledOnce();
    });

    it('is made for medium on one of Apple\'s, and anew for low before anybody sees it if the chip is slow', async () => {
      vi.stubGlobal('navigator', { hardwareConcurrency: 4, vendor: 'Apple Computer, Inc.' });
      releaseEngine(engine);
      const prepared = watch(prepareTable(options));
      current();
      await finish('osteria', 'furbo');
      expect(prepared.is).toBe('pending');
      expect([made(), world.on!.light]).toEqual([[...sceneAt('low'), ...sceneAt('medium')].sort(), 'least']);
      await finish('osteria', 'furbo');
      expect(prepared.is).toBe('up');
      expect(acquireTableEngine(options)).toBe(engine);
    });

    it('is asked about again at the next visit, but only while nobody waits', async () => {
      learn('low', 43);
      attach();
      void engine.configure(options);
      await finish('osteria', 'furbo');
      expect(engine.isUp).toBe(true);
      expect(world.stage.examine).not.toHaveBeenCalled();
    });

    it('does not wait for the opponent with that, and stops him if he would be made for nothing', async () => {
      says('medium', 12);
      attach();
      const scene = watch(engine.configure(options));
      await settle();
      const first = world.building.get('furbo');
      world.stopSculpting.mockImplementationOnce(() => first!.fail());
      world.building.get('osteria')!.done();
      await vi.advanceTimersByTimeAsync(250);
      expect(world.stage.examine).toHaveBeenCalledOnce();
      expect(world.building.get('furbo')).not.toBe(first);
      // Whom it was for nothing to make is no progress
      const far = vi.fn();
      engine.onProgress(far);
      expect(far.mock.lastCall![0]).toBeLessThan(0.6);
      await finish('osteria', 'furbo');
      expect(scene.is).toBe('up');
      expect(made()).toEqual([...sceneAt('low'), ...sceneAt('medium')].sort());
      expect(console.error).not.toHaveBeenCalled();
    });

    it('is made as it was taken for if the chip says nothing', async () => {
      world.stage.examine.mockResolvedValue();
      const prepared = watch(prepareTable(options));
      await finish('osteria', 'furbo');
      expect(prepared.is).toBe('up');
      expect(made()).toEqual(sceneAt('low'));
      expect(acquireTableEngine(options)).toBe(engine);
    });

    it('is what the player has chosen by hand, and nobody is asked; and with \'auto\' again somebody is', async () => {
      says('medium', 12);
      for (const quality of ['high', 'low'] as const) {
        void prepareTable({ ...options, quality });
        engine = acquireTableEngine();
        await finish('osteria', 'furbo');
        expect(made()).toEqual(sceneAt(quality));
      }
      expect(world.stage.examine).not.toHaveBeenCalled();
      expect(known()).toBeNull();
      void prepareTable(options);
      expect(gone()).toBe(true);
      current();
      await finish('osteria', 'furbo');
      await finish('osteria', 'furbo');
      expect(made()).toEqual([...sceneAt('low'), ...sceneAt('medium')].sort());
    });

    it('stops with everything else when it is not wanted any more', async () => {
      says('medium', 12);
      const prepared = watch(prepareTable(options));
      await settle();
      for (const name of ['osteria', 'furbo']) world.building.get(name)!.done();
      await vi.advanceTimersByTimeAsync(50);
      expect(world.stage.examine).toHaveBeenCalledOnce();
      dismissTable(false);
      expect(gone()).toBe(true);
      await settle();
      expect(prepared.is).toBe('up');
      expect(made()).toEqual(sceneAt('low'));
      expect(console.error).not.toHaveBeenCalled();
      current();
    });
  });

  it('performs nothing of a game whose view is gone', async () => {
    const observe = vi.spyOn(Director.prototype, 'observe');
    const leave = attach();
    void engine.configure(options);
    engine.update({ ...round, phase: 'dealing', dealStage: 'table' });
    await settle();
    leave();
    void prepareTable(options);
    await finish('osteria', 'furbo');
    expect(engine.isUp).toBe(true);
    expect(observe).not.toHaveBeenCalled();
    expect(world.shown).not.toHaveBeenCalled();
  });

  it('has the sculpture kept when the table is up, not before', async () => {
    void prepareTable(options);
    await finish('furbo');
    expect(world.keepSculptures).not.toHaveBeenCalled();
    await finish('osteria');
    expect(world.keepSculptures).toHaveBeenCalledOnce();
  });

  // -- the voice --------------------------------------------------------------

  const loud: EngineOptions = { ...options, soundEnabled: true };
  const asked = () => world.fetch.mock.calls.map(([url]) => url);

  it('opens without a voice that cannot be loaded, and does not count it as a failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    world.fetch.mockResolvedValueOnce(new Response('<!doctype html>', { status: 200 }));
    const scene = watch(engine.configure(loud));
    await finish('osteria', 'furbo');
    expect(scene.is).toBe('up');
    expect(warn).toHaveBeenCalledOnce();
    expect(console.error).not.toHaveBeenCalled();
    expect(acquireTableEngine()).toBe(engine);
  });

  it('waits a little for a voice that is late, but not long', async () => {
    const scene = watch(engine.configure(loud));
    // Asked for at once, not when the opponent is ready
    expect(asked()).toEqual(['furbo.en']);
    await finish('osteria', 'furbo');
    await vi.advanceTimersByTimeAsync(1200);
    expect(scene.is).toBe('pending');
    await vi.advanceTimersByTimeAsync(600);
    expect(scene.is).toBe('up');
  });

  it('does not wait for the voice of someone who will not be seen', async () => {
    void engine.configure(loud);
    await settle();
    const next = watch(engine.configure({ ...loud, opponent: 'esperto', voice: 'murmur' }));
    await finish('osteria', 'furbo');
    // The one before is dropped at once, and the next one is being made
    expect(world.building.has('esperto')).toBe(true);
    await finish('studio', 'esperto');
    expect(next.is).toBe('up');
  });

  it('asks for a voice only when it can be heard, also in mid-game', async () => {
    const scene = engine.configure(options);
    await finish('osteria', 'furbo');
    void engine.configure({ ...loud, voice: 'murmur' });
    void engine.configure({ ...loud, voice: 'off' });
    expect(asked()).toEqual([]);
    expect(engine.configure(loud)).toBe(scene);
    void engine.configure({ ...loud, language: 'it' });
    void engine.configure({ ...loud, language: 'it', deck: 'sarde' });
    expect(asked()).toEqual(['furbo.en', 'furbo.it']);
  });

  it('leaves nothing beside a view that is gone', async () => {
    const leave = attach();
    await settle();
    expect(world.hideButton).not.toHaveBeenCalled();
    leave();
    expect(world.hideButton).toHaveBeenCalledOnce();
  });

  it('is quiet when its view is gone', async () => {
    const stop = vi.spyOn(Speaker.prototype, 'stop');
    const leave = attach();
    void engine.configure(options);
    await finish('osteria', 'furbo');
    stop.mockClear();
    leave();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('breaks a line off when the page goes to the background', async () => {
    const stop = vi.spyOn(Speaker.prototype, 'stop');
    const said = vi.fn();
    engine.onSpeech(said);
    attach();
    void engine.configure(options);
    await finish('osteria', 'furbo');
    const told = vi.mocked(document.addEventListener).mock.calls.filter(([type]) => type === 'visibilitychange');
    const hide = (hidden: boolean) => {
      Object.assign(document, { hidden });
      told.forEach(([, changed]) => (changed as () => void)());
    };
    engine.pokeOpponent();
    expect(said).toHaveBeenLastCalledWith(expect.objectContaining({ text: expect.any(String), sec: expect.any(Number), heard: false }));
    stop.mockClear();
    world.stage.start.mockClear();
    hide(true);
    expect(world.stage.stop).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
    expect(said).toHaveBeenLastCalledWith(null);
    hide(false);
    expect(world.stage.start).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('is heard as long as somebody sees it, and leaves the sounds to the game in the dark', async () => {
    const show = vi.spyOn(CardSounds.prototype, 'show');
    const configured = vi.spyOn(CardSounds.prototype, 'configure');
    const now = () => show.mock.lastCall![0];
    const leave = attach();
    void engine.configure({ ...options, soundEnabled: true, voice: 'off' });
    expect(now()).toBe('away');
    await finish('osteria', 'furbo');
    expect(now()).toBe('seen');
    expect(configured).toHaveBeenLastCalledWith({ on: true, venue: 'osteria', cloth: 'redCheck' });

    const told = vi.mocked(document.addEventListener).mock.calls.filter(([type]) => type === 'visibilitychange');
    const hide = (hidden: boolean) => {
      Object.assign(document, { hidden });
      told.forEach(([, changed]) => (changed as () => void)());
    };
    hide(true);
    expect(now()).toBe('hidden');
    hide(false);
    expect(now()).toBe('seen');

    // The next opponent is made in the dark
    void engine.configure({ ...options, soundEnabled: true, voice: 'off', opponent: 'esperto' });
    await settle();
    expect(now()).toBe('away');
    await finish('studio', 'esperto');
    expect(now()).toBe('seen');
    leave();
    expect(now()).toBe('away');
  });

  it('has music where the table is seen, for its opponent, and only if both sound and music are on', async () => {
    const show = vi.spyOn(Music.prototype, 'show');
    const configured = vi.spyOn(Music.prototype, 'configure');
    const silent: EngineOptions = { ...loud, voice: 'off' };
    const told = () => configured.mock.lastCall![0];
    const leave = attach();
    void engine.configure(silent);
    expect(told()).toEqual({ on: true, persona: 'furbo', venue: 'osteria' });
    expect(show.mock.lastCall![0]).toBe('away');
    await finish('osteria', 'furbo');
    expect(show.mock.lastCall![0]).toBe('seen');
    void engine.configure({ ...silent, music: false });
    expect(told().on).toBe(false);
    void engine.configure({ ...silent, soundEnabled: false });
    expect(told().on).toBe(false);
    // At once, not when the next opponent sits there
    void engine.configure({ ...silent, opponent: 'esperto' });
    expect(told()).toEqual({ on: true, persona: 'esperto', venue: 'studio' });
    leave();
    expect(show.mock.lastCall![0]).toBe('away');
  });

  it('has the music make room for the voice', () => {
    const cast = vi.spyOn(Speaker.prototype, 'cast');
    const giveWay = vi.spyOn(Music.prototype, 'giveWay');
    void engine.configure(loud);
    const speaker = cast.mock.contexts[0] as Speaker;
    speaker.onVoice(true);
    expect(giveWay).toHaveBeenLastCalledWith(true);
    speaker.onVoice(false);
    expect(giveWay).toHaveBeenLastCalledWith(false);
  });

  it('fetches the music after the voice, which somebody waits for', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    world.musicUrl.mockReturnValue('furbo.music');
    let voice!: (response: Response) => void;
    world.fetch.mockImplementationOnce(() => new Promise((resolve) => (voice = resolve)));
    attach();
    void engine.configure(loud);
    await finish('osteria', 'furbo');
    // The table does not wait for ever, the music does
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked()).toEqual(['furbo.en']);
    voice(new Response('', { status: 404 }));
    await settle();
    expect(asked()).toEqual(['furbo.en', 'furbo.music']);
    world.musicUrl.mockReturnValue(null);
  });

  it('takes the music along when it goes', () => {
    const dispose = vi.spyOn(Music.prototype, 'dispose');
    void engine.configure(loud);
    expect(dispose).not.toHaveBeenCalled();
    releaseEngine(engine);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('takes a game that went on without a view as it is, and a new one as news', async () => {
    const observe = vi.spyOn(Director.prototype, 'observe');
    const catchUp = vi.spyOn(Director.prototype, 'catchUp');
    const leave = attach();
    void engine.configure(options);
    engine.update({ ...round, phase: 'dealing', dealStage: 'table' });
    await finish('osteria', 'furbo');
    expect(observe.mock.lastCall![1]).toEqual([{ type: 'roundStart' }]);
    engine.update(round);
    expect(observe).toHaveBeenCalledTimes(2);
    leave();

    catchUp.mockClear();
    attach();
    engine.update({ ...round, roundKey: 'same round, new view' });
    expect(catchUp).toHaveBeenCalledOnce();
    expect(observe).toHaveBeenCalledTimes(2);
  });

  it('starts a new match with the greeting, not with what an abandoned one left to be said', async () => {
    const calls: string[] = [];
    const catchUp = vi.spyOn(Director.prototype, 'catchUp').mockImplementation(() => void calls.push('clean slate'));
    const observe = vi.spyOn(Director.prototype, 'observe').mockImplementation((_, events) => void calls.push(...events.map(({ type }) => type)));
    const leave = attach();
    void engine.configure(options);
    engine.update(round);
    await finish('osteria', 'furbo');
    leave();
    calls.length = 0;
    attach();
    engine.update({ ...round, roundKey: 'r2', phase: 'dealing', dealStage: 'table' });
    expect(calls).toEqual(['clean slate', 'roundStart']);
    catchUp.mockRestore();
    observe.mockRestore();
  });
});
