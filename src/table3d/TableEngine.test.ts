// The engine's queue of scene changes, without a graphics context: whoever
// builds something is a stand-in that is ready when the test says so.

import { Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEED_MULTIPLIER } from '../hooks/useSettings';
import type { TableSnapshot } from './contract';
import { Director } from './director/Director';
import { acquireTableEngine, releaseEngine, type EngineOptions, type TableEngine } from './TableEngine';

const world = vi.hoisted(() => ({
  /** What is being built: name -> let it finish, or fail. */
  building: new Map<string, { done: () => void; fail: () => void }>(),
  stage: { choose: vi.fn(), measure: vi.fn(), setFade: vi.fn(), lost: () => {}, tier: null as ((level: string) => void) | null },
  shown: vi.fn(),
  /** Goes on while the table is being made. */
  meanwhile: () => {},
  /** The cloth of every table that was made. */
  laid: [] as string[],
  setCloth: vi.fn<(cloth: string) => Promise<void>>(() => Promise.resolve()),
  setVenueQuality: vi.fn(),
  cards: { made: vi.fn(), setSpeed: vi.fn() },
}));

const built = vi.hoisted(() => <T,>(name: string, thing: T) => new Promise<T>((resolve, reject) => {
  world.building.set(name, { done: () => resolve(thing), fail: () => reject(new Error(name)) });
}));

vi.mock('./stage/Stage', () => ({
  Stage: class {
    quality = 'high';
    calm = false;
    renderer = {};
    camera = {};
    scene = new Object3D();
    canvas = {
      addEventListener: (type: string, fn: () => void) => {
        if (type === 'webglcontextlost') world.stage.lost = fn;
      },
      remove: vi.fn(),
    };
    choose = world.stage.choose;
    measure = world.stage.measure;
    setFade = world.stage.setFade;
    setParallax = vi.fn();
    nudgeCamera = vi.fn();
    onResize = vi.fn();
    onQuality = (fn: (level: string) => void) => {
      world.stage.tier = (level) => {
        this.quality = level;
        fn(level);
      };
    };
    onFrame = vi.fn();
    resize = vi.fn();
    start = vi.fn();
    stop = vi.fn();
    warmUp = () => Promise.resolve();
    dispose = vi.fn();
  },
}));
vi.mock('./venues', () => ({
  createTable: ({ cloth }: { cloth: string }) => {
    world.laid.push(cloth);
    world.meanwhile();
    return Promise.resolve({ object: new Object3D(), setCloth: world.setCloth, dispose: vi.fn() });
  },
  createVenue: (id: string) => built(id, {
    id, object: new Object3D(), enter: () => vi.fn(), setAccent: vi.fn(), setQuality: world.setVenueQuality, dispose: vi.fn(),
  }),
}));
vi.mock('./characters', () => ({
  createCharacter: (id: string) => built(id, {
    id, object: new Object3D(), setSpeed: vi.fn(), setThinking: vi.fn(), setMood: vi.fn(), dispose: vi.fn(),
  }),
}));
vi.mock('./effects/Effects', () => ({ Effects: class { object = new Object3D(); dispose = vi.fn(); } }));
vi.mock('./cards/CardTable', () => ({
  CardTable: class {
    object = new Object3D();
    ready = Promise.resolve();
    setActions = vi.fn();
    setSpeed = world.cards.setSpeed;
    setDeck = vi.fn();
    setOpponent = vi.fn();
    cancelPointer = vi.fn();
    update = world.shown;
    dispose = vi.fn();
    constructor(made: { deck: string }) {
      world.cards.made(made.deck);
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
  quality: 'auto', soundEnabled: false, language: 'en',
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
  const attach = () => engine.attach({ appendChild: vi.fn(), clientWidth: 100, clientHeight: 100 } as unknown as HTMLElement);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { hidden: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    world.building.clear();
    world.laid = [];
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
    expect(world.cards.made).toHaveBeenCalledExactlyOnceWith('sarde');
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

  it('passes the quality tier on to the place, also one that was being built', async () => {
    void engine.configure(options);
    await settle();
    world.stage.tier!('medium');
    await finish('osteria', 'furbo');
    expect(world.setVenueQuality).toHaveBeenLastCalledWith('medium');
    world.stage.tier!('low');
    expect(world.setVenueQuality).toHaveBeenLastCalledWith('low');
  });

  it('is ready again only when the next opponent sits there, and says how far it is', async () => {
    const steps: number[] = [];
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

    attach();
    engine.update({ ...round, roundKey: 'same round, new view' });
    expect(catchUp).toHaveBeenCalledOnce();
    expect(observe).toHaveBeenCalledTimes(2);
  });
});
