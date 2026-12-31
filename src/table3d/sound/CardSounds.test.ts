import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardSounds, type HeardSound } from './CardSounds';
import { type Clip, keyOf, ON_SURFACE, SOUND_NAMES, VARIANTS, writeKit } from './kit';

const world = vi.hoisted(() => ({ ctx: null as unknown, hearTable: vi.fn<(itself: boolean) => void>() }));
vi.mock('../../hooks/useSound', () => ({ getTableAudioContext: () => world.ctx, hearTable: world.hearTable }));
vi.mock('./packUrl', () => ({ KIT_URL: '/assets/cards.pack' }));

/** Just enough of Web Audio to see what is started, and when. */
function fakeContext() {
  interface Source {
    buffer: { duration: number } | null;
    loop: boolean;
    playbackRate: { value: number };
    onended: (() => void) | null;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }
  const sources: Source[] = [];
  const newParam = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn<(value: number, at: number, by: number) => void>() });
  const params: Array<ReturnType<typeof newParam>> = [];
  const param = () => {
    const made = newParam();
    params.push(made);
    return made;
  };
  const clock = {
    get currentTime() {
      return ctx.currentTime;
    },
  };
  const node = () => ({ context: clock, connect: vi.fn((next: unknown) => next), disconnect: vi.fn() });
  const ctx: { state: string; currentTime: number; outputLatency: number; resume: ReturnType<typeof vi.fn> } & Record<string, unknown> & { sources: Source[]; params: typeof params } = {
    state: 'running', currentTime: 10, sampleRate: 8000, baseLatency: 0.01, outputLatency: 0.01, destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createBuffer: (_: number, length: number, rate: number) => ({
      duration: length / rate, copyToChannel: vi.fn(), getChannelData: () => new Float32Array(length),
    }),
    createGain: () => ({ ...node(), gain: param() }),
    createStereoPanner: () => ({ ...node(), pan: param() }),
    createBiquadFilter: () => ({ ...node(), type: '', frequency: param() }),
    createConvolver: () => ({ ...node(), normalize: true, buffer: null }),
    createBufferSource: () => {
      const source: Source = { buffer: null, loop: false, playbackRate: { value: 1 }, onended: null, start: vi.fn(), stop: vi.fn() };
      sources.push(source);
      return { ...node(), ...source, start: source.start, stop: source.stop };
    },
    sources, params,
  };
  return ctx;
}

/** Second of the tap in the sound of the pack that is squared. */
const TAP = 0.02;
const clips = (count: number, at = 0): Clip[] => Array.from({ length: count }, (_, i) => ({ samples: new Float32Array(2205 + i).fill(0.1), at }));
const PACK = writeKit('test', Object.fromEntries(SOUND_NAMES.map((name) => [
  ON_SURFACE.has(name) ? keyOf(name, 'cloth') : name, clips(VARIANTS[name], name === 'square' ? TAP : 0),
])));

const MIDDLE = { x: 0, z: 0 };
const setting = { on: true, venue: 'osteria', cloth: 'redCheck' } as const;

describe('CardSounds', () => {
  let ctx: ReturnType<typeof fakeContext>;
  let sounds: CardSounds;
  let heard: HeardSound[];
  let answer: () => Promise<Response>;
  const fetched = vi.fn(() => answer());
  /** The time between two sounds that nobody would take for one. */
  const later = (sec = 0.1) => void (ctx.currentTime += sec);
  const enough = () => new Promise((resolve) => setTimeout(resolve, 20));

  beforeEach(async () => {
    ctx = world.ctx = fakeContext();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('fetch', fetched);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    answer = () => Promise.resolve(new Response(PACK.slice()));
    heard = [];
    globalThis.__cardSounds = (one) => heard.push(one);
    sounds = new CardSounds();
    sounds.configure(setting);
    await sounds.ready;
    sounds.show('seen');
  });

  afterEach(() => {
    sounds.dispose();
    globalThis.__cardSounds = undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetched.mockClear();
    world.hearTable.mockClear();
  });

  const itself = () => world.hearTable.mock.lastCall![0];

  it('plays at once, and never the same variant twice in a row', () => {
    const buffers = new Set<unknown>();
    let last: unknown = null;
    for (let i = 0; i < 40; i++) {
      later();
      sounds.play('land', MIDDLE);
      const { sources } = ctx;
      expect(heard[i]).toMatchObject({ name: 'land', surface: 'cloth', t: ctx.currentTime, from: ctx.currentTime });
      const { duration } = heard[i];
      expect(Math.abs(duration * heard[i].rate - (last as number ?? 0))).toBeGreaterThan(1e-6);
      last = duration * heard[i].rate;
      buffers.add((last as number).toFixed(6));
      expect(sources).toHaveLength(i + 1);
      sounds.show('hidden');
      sounds.show('seen');
    }
    expect(buffers.size).toBe(VARIANTS.land);
  });

  it('is softer from the other side of the table, and comes from the side where it is', () => {
    const average = (at: { x: number; z: number }) => {
      heard = [];
      for (let i = 0; i < 60; i++) {
        later();
        sounds.play('land', at);
        sounds.show('hidden');
        sounds.show('seen');
      }
      return heard.reduce((sum, { gain }) => sum + gain, 0) / heard.length;
    };
    expect(average({ x: 0, z: -4 })).toBeLessThan(0.75 * average({ x: 0, z: 4 }));
    average({ x: -4, z: 0 });
    expect(heard[0].pan).toBeLessThan(-0.1);
    expect(heard[0].pan).toBeGreaterThan(-0.5);
  });

  it('begins early enough for the tap to come when the pack is squared', () => {
    expect(sounds.before('square')).toBeCloseTo(TAP);
    expect(sounds.before('land')).toBe(0);
    sounds.play('square', MIDDLE, { in: 0.05 });
    const [{ t, from, rate }] = heard;
    expect(t).toBeCloseTo(10.05);
    expect(from).toBeCloseTo(10.05 - TAP / rate);
    // Asked for too late, it leaves out what should have been heard before
    later(1);
    sounds.play('square', MIDDLE);
    const [from2, offset] = ctx.sources[1].start.mock.lastCall!;
    expect(from2).toBe(ctx.currentTime);
    expect(offset).toBeCloseTo(TAP);
  });

  it('takes back what was still to come', () => {
    const silence = sounds.play('square', MIDDLE, { in: 0.3 });
    silence!();
    expect(ctx.sources[0].stop).toHaveBeenCalledOnce();
    expect(ctx.sources[0].stop.mock.lastCall![0]).toBeLessThan(10.1);
  });

  it('asks to be told earlier where the loudspeaker is late, but not for what it cannot be', () => {
    ctx.outputLatency = 0.16;
    sounds.play('land', MIDDLE);
    expect(sounds.ahead).toBeCloseTo(0.13);
    // Told so much ahead, the sound leaves at once
    later();
    sounds.play('land', MIDDLE, { in: 0.13 });
    expect(heard[1].t).toBeCloseTo(ctx.currentTime);
    ctx.outputLatency = 3;
    later();
    sounds.play('land', MIDDLE);
    expect(sounds.ahead).toBe(0.2);
  });

  it('is no machine gun: one sound for two at the same moment, and only so many at once', () => {
    sounds.play('land', MIDDLE);
    sounds.play('land', MIDDLE);
    expect(heard).toHaveLength(1);
    for (let i = 0; i < 30; i++) {
      later(0.03);
      sounds.play('land', MIDDLE);
      sounds.play('flick', MIDDLE);
    }
    // None of them has ended
    expect(heard).toHaveLength(9);
    expect(heard.filter(({ name }) => name === 'flick').length).toBeLessThanOrEqual(6);
  });

  it.each(['hidden', 'away'] as const)('is silent within 0.2 s when the table is %s, and plays nothing', (presence) => {
    sounds.play('square', MIDDLE, { in: 0.3 });
    sounds.rub(MIDDLE, 8);
    later(0.01);
    sounds.show(presence);
    for (const { stop } of ctx.sources) {
      expect(stop).toHaveBeenCalled();
      expect(stop.mock.lastCall![0]).toBeLessThan(ctx.currentTime + 0.2);
    }
    const before = ctx.sources.length;
    sounds.play('land', MIDDLE);
    sounds.rub(MIDDLE, 8);
    expect(ctx.sources).toHaveLength(before);
    // Hidden is still the 3D table: the other sounds must not come instead
    expect(itself()).toBe(presence === 'hidden');
  });

  it('is switched off and on in the middle of it', () => {
    sounds.play('land', MIDDLE);
    sounds.configure({ ...setting, on: false });
    expect(ctx.sources[0].stop).toHaveBeenCalled();
    sounds.play('flick', MIDDLE);
    expect(ctx.sources).toHaveLength(1);
    sounds.configure(setting);
    sounds.play('flick', MIDDLE);
    expect(ctx.sources).toHaveLength(2);
    expect(fetched).toHaveBeenCalledOnce();
  });

  it('starts nothing in a context that is held up: it would all come later', () => {
    // After a phone call; nobody else would ask for it back
    ctx.state = 'interrupted';
    sounds.play('land', MIDDLE);
    sounds.rub(MIDDLE, 8);
    expect(ctx.resume).toHaveBeenCalledOnce();
    expect(ctx.sources).toHaveLength(0);
    ctx.state = 'running';
    sounds.play('land', MIDDLE);
    expect(ctx.sources).toHaveLength(1);
  });

  it('rubs as loud and as bright as the card is fast, with one source for the whole way', () => {
    const [slow, fast] = [2, 9].map((speed) => {
      sounds.rub(MIDDLE, speed);
      const targets = ctx.params.map(({ setTargetAtTime }) => setTargetAtTime.mock.lastCall?.[0]);
      return Math.max(...targets.filter((value): value is number => value !== undefined));
    });
    expect(fast).toBeGreaterThan(2 * slow);
    expect(ctx.sources).toHaveLength(1);
    // The same speed again costs nothing
    const calls = () => ctx.params.reduce((sum, { setTargetAtTime }) => sum + setTargetAtTime.mock.calls.length, 0);
    const before = calls();
    for (let i = 0; i < 20; i++) sounds.rub(MIDDLE, 9.1);
    expect(calls()).toBe(before);
    later(0.4);
    sounds.rub(MIDDLE, 0);
    expect(ctx.sources[0].stop).toHaveBeenCalled();
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ name: 'rub', t: 10, duration: expect.closeTo(0.4) });
  });

  describe('and the sounds of the game', () => {
    it('are silent only while the table is there to be heard', () => {
      expect(itself()).toBe(true);
      sounds.show('away');
      expect(itself()).toBe(false);
      sounds.show('seen');
      expect(itself()).toBe(true);
      sounds.dispose();
      expect(itself()).toBe(false);
    });

    it.each([
      ['cannot be fetched', () => Promise.reject(new TypeError('offline'))],
      ['is not on the server', () => Promise.resolve(new Response('', { status: 404 }))],
      ['is a page of the game', () => Promise.resolve(new Response('<!doctype html><html></html>'))],
      ['lacks a sound', () => Promise.resolve(new Response(writeKit('half', { flick: clips(4) }).slice()))],
    ])('stay when the pack %s; the next view asks for it again', async (_, reply) => {
      sounds.dispose();
      answer = reply;
      sounds = new CardSounds();
      sounds.configure(setting);
      sounds.show('seen');
      await enough();
      expect(itself()).toBe(false);
      expect(sounds.play('land', MIDDLE)).toBeNull();
      sounds.show('away');
      answer = () => Promise.resolve(new Response(PACK.slice()));
      sounds.show('seen');
      await sounds.ready;
      expect(itself()).toBe(true);
      expect(sounds.play('land', MIDDLE)).not.toBeNull();
    });

    it('go on until the pack is there, and nothing is fetched while the sound is off', async () => {
      sounds.dispose();
      fetched.mockClear();
      sounds = new CardSounds();
      sounds.configure({ ...setting, on: false });
      sounds.show('seen');
      expect(fetched).not.toHaveBeenCalled();
      sounds.configure(setting);
      expect(itself()).toBe(false);
      await sounds.ready;
      expect(itself()).toBe(true);
    });
  });
});
