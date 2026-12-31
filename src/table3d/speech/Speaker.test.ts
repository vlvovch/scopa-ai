import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOUTH_LAG } from '../characters/rig/Talk';
import { writePack } from './pack';
import { Speaker, type Casting } from './Speaker';

const world = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock('../../hooks/useSound', () => ({ getTableAudioContext: () => world.ctx }));
vi.mock('./packUrls', () => ({
  packUrl: (persona: string, language: string) => (persona === 'maschera' ? null : `/assets/${persona}.${language}.voice`),
}));

const RATE = 8000;

/** Just enough of Web Audio to hear what is played. */
function fakeContext() {
  const node = () => ({ context: { currentTime: 10 }, connect: vi.fn((next: unknown) => next), disconnect: vi.fn() });
  const param = () => ({ value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  interface Source {
    buffer: AudioBuffer;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
    endsAt: number;
  }
  const sources: Source[] = [];
  const murmurs: unknown[] = [];
  const gains: Array<{ gain: ReturnType<typeof param>; disconnect: ReturnType<typeof vi.fn> }> = [];
  const buffer = (length: number, sampleRate: number) => {
    const data = new Float32Array(length);
    return { duration: length / sampleRate, sampleRate, getChannelData: () => data };
  };
  const recordings = new Set<unknown>();
  /** Whose clips were decoded. */
  const voices: string[] = [];
  const watchers = new Set<() => void>();
  /** One second: loud, then silent. */
  const recording = () => {
    const made = buffer(RATE, RATE);
    recordings.add(made);
    made.getChannelData().forEach((_, i, data) => (data[i] = i < RATE / 2 ? 0.5 * Math.sin((2 * Math.PI * 1000 * i) / RATE) : 0));
    return made;
  };
  const ctx = {
    state: 'running', currentTime: 10, sampleRate: RATE, baseLatency: 0, outputLatency: 0, destination: node(),
    resume: vi.fn(() => Promise.resolve()),
    addEventListener: (_: 'statechange', fn: () => void) => watchers.add(fn),
    removeEventListener: (_: 'statechange', fn: () => void) => watchers.delete(fn),
    /** The browser takes the sound away, or gives it back. */
    turn: (state: string) => {
      ctx.state = state;
      [...watchers].forEach((fn) => fn());
    },
    createGain: () => {
      const made = { ...node(), gain: param() };
      gains.push(made);
      return made;
    },
    createConvolver: vi.fn(() => ({ ...node(), buffer: null })),
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: param() }),
    createOscillator: () => {
      const made = { ...node(), frequency: param(), start: vi.fn(), stop: vi.fn() };
      murmurs.push(made);
      return made;
    },
    createBufferSource: () => {
      const made: Source & ReturnType<typeof node> = {
        ...node(), buffer: null as unknown as AudioBuffer, onended: null, endsAt: Infinity,
        start: vi.fn(() => { made.endsAt = ctx.currentTime + made.buffer.duration; }),
        stop: vi.fn((at: number) => { made.endsAt = Math.min(made.endsAt, at); }),
      };
      sources.push(made);
      return made;
    },
    createBuffer: (_: number, length: number, sampleRate: number) => buffer(length, sampleRate),
    decodeAudioData: vi.fn((data: ArrayBuffer) => {
      if (!data.byteLength) return Promise.reject(new Error('detached'));
      voices.push(new TextDecoder().decode(data));
      // As the real one does: the buffer is gone afterwards
      structuredClone(data, { transfer: [data] });
      return Promise.resolve(recording());
    }),
    /** Time goes on. A source says that it has ended as soon as all of it has left the context, heard or not. */
    runTo: (time: number) => {
      ctx.currentTime = time;
      for (const source of sources) {
        if (source.endsAt > time) continue;
        source.endsAt = Infinity;
        source.onended?.();
      }
    },
    sources, murmurs, gains, recordings, voices, watchers,
  };
  return ctx;
}

const furbo: Casting = { persona: 'furbo', language: 'en', venue: 'osteria', voice: 'speech' };
const LINE = 'Such a line.';
const HUM = 'Hmm…';
/** Everybody has the same lines; the sound of them is their name. */
const packOf = (persona: string, language: 'en' | 'it') =>
  writePack({ persona, language, made: 'a test' }, ['Before.', LINE, HUM].map((text) => ({ text, mp3: new TextEncoder().encode(`${persona}.${language}`), seconds: 1 })));

describe('Speaker', () => {
  let ctx: ReturnType<typeof fakeContext>;
  let speaker: Speaker;
  let page: { hidden: boolean };
  let warn: ReturnType<typeof vi.spyOn>;
  const fetched = vi.fn<(url: string) => Promise<Response>>();
  const unheard = vi.fn();
  const heard = () => ({
    spoken: ctx.sources.filter(({ buffer, start }) => ctx.recordings.has(buffer) && start.mock.calls.length > 0).length,
    murmured: ctx.murmurs.length > 0,
  });
  const settled = () => vi.advanceTimersByTimeAsync(0);

  beforeEach(() => {
    vi.useFakeTimers();
    world.ctx = ctx = fakeContext();
    page = { hidden: false };
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', page);
    vi.stubGlobal('fetch', fetched);
    fetched.mockImplementation((url) => {
      const [, persona, language] = /(\w+)\.(en|it)\.voice$/.exec(url)!;
      return Promise.resolve(new Response(packOf(persona, language as 'en' | 'it')));
    });
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    speaker = new Speaker();
  });

  afterEach(() => {
    speaker.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetched.mockReset();
    unheard.mockReset();
  });

  it('has the room made before the first line, but none for somebody who is not heard', () => {
    speaker.cast({ ...furbo, voice: 'off' });
    speaker.furnish();
    expect(ctx.createConvolver).not.toHaveBeenCalled();
    speaker.cast({ ...furbo, voice: 'murmur' });
    speaker.furnish();
    expect(ctx.createConvolver).toHaveBeenCalledOnce();
    speaker.say(LINE, unheard);
    expect(ctx.createConvolver).toHaveBeenCalledOnce();
  });

  it('does not compute the same room again after a pause', () => {
    const buffers = vi.spyOn(ctx, 'createBuffer');
    speaker.cast({ ...furbo, venue: 'studio', voice: 'murmur' });
    speaker.furnish();
    const [echo] = buffers.mock.results;
    speaker.stop();
    buffers.mockClear();
    speaker.furnish();
    expect(ctx.createConvolver).toHaveBeenCalledTimes(2);
    expect(buffers).not.toHaveBeenCalled();
    expect(echo.type).toBe('return');
  });

  it('says a line, and tells the mouth what is heard of it at the moment', async () => {
    ctx.baseLatency = 0.02;
    ctx.outputLatency = 0.1;
    speaker.cast(furbo);
    await speaker.ready;
    const speech = speaker.say(LINE, unheard)!;
    expect(speech.seconds).toBe(1);
    expect(speech.lips.now()).toEqual({ open: 0, round: 0 });
    await settled();
    expect(heard()).toEqual({ spoken: 1, murmured: false });

    // Decoding took a while; the voice begins now, and is heard 0.12 s later
    const mouthAt = (sec: number) => {
      ctx.runTo(10 + 0.12 + sec);
      return speech.lips.now();
    };
    expect(mouthAt(-0.1)!.open).toBe(0);
    expect(mouthAt(0.25)!.open).toBeGreaterThan(0.8);
    // A little ahead of the sound, for the jaw follows with a delay
    expect(mouthAt(0.5 - MOUTH_LAG / 2)!.open).toBeLessThan(0.5);
    expect(mouthAt(0.99)).toEqual({ open: 0, round: 0 });
    expect(mouthAt(1.01)).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps the mouth nearly shut for a hum', async () => {
    speaker.cast(furbo);
    await speaker.ready;
    const { lips } = speaker.say(HUM, unheard)!;
    await settled();
    ctx.runTo(10.25);
    expect(lips.now()!.open).toBeGreaterThan(0);
    expect(lips.now()!.open).toBeLessThan(0.25);
  });

  it('moves the mouth to the last word that is heard, however late the loudspeaker is', async () => {
    ctx.outputLatency = 0.4;
    speaker.cast(furbo);
    await speaker.ready;
    const speak = async () => {
      const from = ctx.currentTime;
      const { lips } = speaker.say(LINE, unheard)!;
      await settled();
      return { lips, at: (sec: number) => ctx.runTo(from + sec) };
    };
    const first = await speak();
    // All of it has left the context, and 0.4 s of it are still to be heard
    first.at(1.05);
    expect(ctx.gains[2].disconnect).toHaveBeenCalledOnce();
    expect(first.lips.now()).not.toBeNull();
    first.at(1.38);
    expect(first.lips.now()).not.toBeNull();
    first.at(1.41);
    expect(first.lips.now()).toBeNull();

    // The clock stands still when the browser holds the sound up: that is the end as well
    const second = await speak();
    second.at(1.05);
    ctx.state = 'suspended';
    expect(second.lips.now()).toBeNull();
    speaker.stop();
    expect(ctx.sources[1].stop).not.toHaveBeenCalled();
  });

  it('can say the same line again: decoding must not use the pack up', async () => {
    speaker.cast(furbo);
    await speaker.ready;
    for (let i = 0; i < 2; i++) {
      speaker.say(LINE, unheard);
      await settled();
    }
    expect(heard()).toEqual({ spoken: 2, murmured: false });
  });

  it('lets a new line fade the old one out', async () => {
    speaker.cast(furbo);
    await speaker.ready;
    const first = speaker.say(LINE, unheard)!;
    await settled();
    const [source] = ctx.sources;
    speaker.say('Before.', unheard);
    expect(source.stop).toHaveBeenCalledExactlyOnceWith(10.06);
    expect(first.lips.now()).toBeNull();
    // And one that is cut off before it was decoded never begins
    speaker.stop();
    await settled();
    expect(heard().spoken).toBe(1);
  });

  it.each([
    ['is not on the server', () => Promise.resolve(new Response('', { status: 404 }))],
    ['is a page of the game', () => Promise.resolve(new Response('<!doctype html><title>Scopa</title>'))],
    ['is somebody else’s', () => Promise.resolve(new Response(packOf('gpt', 'en')))],
    ['cannot be fetched', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('murmurs when the voice %s, and asks for it again with the next change, not with every line', async (_, answer) => {
    fetched.mockImplementationOnce(answer);
    speaker.cast(furbo);
    await expect(speaker.ready).resolves.toBeUndefined();
    for (let i = 0; i < 3; i++) expect(speaker.say(LINE, unheard)).toBeNull();
    await settled();
    expect(heard()).toEqual({ spoken: 0, murmured: true });
    expect(fetched).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
    // The same cast, for another option has changed or a view has come up; two in a row ask once
    speaker.cast({ ...furbo });
    speaker.cast({ ...furbo });
    await speaker.ready;
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(speaker.say(LINE, unheard)).not.toBeNull();
  });

  it('murmurs what this browser cannot decode', async () => {
    ctx.decodeAudioData.mockRejectedValue(new Error('no MP3 here'));
    speaker.cast(furbo);
    await speaker.ready;
    const speech = speaker.say(LINE, unheard)!;
    await settled();
    expect(speech.lips.now()).toBeNull();
    expect(unheard).toHaveBeenCalledOnce();
    expect(heard()).toEqual({ spoken: 0, murmured: true });
    // Asking for it again would not help
    speaker.cast({ ...furbo });
    expect(fetched).toHaveBeenCalledOnce();
    expect(speaker.say(LINE, unheard)).toBeNull();
    await settled();
    expect(ctx.decodeAudioData).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
  });

  it.each(['suspended', 'interrupted'])('gives a line up when the browser stops the sound in the middle (%s), and says so', async (state) => {
    speaker.cast(furbo);
    await speaker.ready;
    const { lips } = speaker.say(LINE, unheard)!;
    await settled();
    ctx.runTo(10.3);
    expect(unheard).not.toHaveBeenCalled();
    ctx.turn(state);
    expect(unheard).toHaveBeenCalledOnce();
    expect(lips.now()).toBeNull();
    // Its rest must not be heard when the sound is back
    expect(ctx.sources[0].stop).toHaveBeenCalledOnce();
    ctx.turn('running');
    ctx.turn(state);
    await vi.advanceTimersByTimeAsync(3000);
    expect(unheard).toHaveBeenCalledOnce();
    expect(ctx.watchers.size).toBe(0);
  });

  it('gives a line up that does not begin: the sound is held up, or its clock stands still', async () => {
    speaker.cast(furbo);
    await speaker.ready;
    // Decoded and started, but the context only says that it is running
    speaker.say(LINE, unheard);
    await vi.advanceTimersByTimeAsync(1100);
    expect(unheard).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(unheard).toHaveBeenCalledOnce();
    // Never decoded
    ctx.decodeAudioData.mockReturnValueOnce(new Promise(() => {}));
    speaker.say(LINE, unheard);
    await vi.advanceTimersByTimeAsync(1300);
    expect(unheard).toHaveBeenCalledTimes(2);
    expect(heard()).toEqual({ spoken: 1, murmured: false });
  });

  it('calls no line unheard that was heard to its end, or that another one took over', async () => {
    speaker.cast(furbo);
    await speaker.ready;
    speaker.say(LINE, unheard);
    await settled();
    ctx.runTo(10.5);
    speaker.say('Before.', unheard);
    await settled();
    ctx.runTo(11.6);
    ctx.turn('suspended');
    await vi.advanceTimersByTimeAsync(3000);
    expect(heard().spoken).toBe(2);
    expect(unheard).not.toHaveBeenCalled();
    expect(ctx.watchers.size).toBe(0);
  });

  it('says so when the player turns the voice off in the middle of a line, but not when somebody else sits down', async () => {
    speaker.cast(furbo);
    await speaker.ready;
    speaker.say(LINE, unheard);
    await settled();
    speaker.cast({ ...furbo, voice: 'off' });
    expect(unheard).toHaveBeenCalledOnce();
    speaker.cast(furbo);
    speaker.say(LINE, unheard);
    await settled();
    speaker.cast({ ...furbo, persona: 'gpt', venue: 'terrazza', voice: 'off' });
    expect(unheard).toHaveBeenCalledOnce();
  });

  it('forgets a voice that arrives after somebody else has sat down', async () => {
    let late: (answer: Response) => void = () => {};
    fetched.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
    speaker.cast(furbo);
    speaker.cast({ ...furbo, persona: 'gpt', venue: 'terrazza' });
    await speaker.ready;
    late(new Response(packOf('furbo', 'en')));
    await settled();
    speaker.say(LINE, unheard);
    await settled();
    expect(ctx.voices).toEqual(['gpt.en']);
    speaker.cast({ ...furbo, persona: 'gpt', venue: 'terrazza', language: 'it' });
    await speaker.ready;
    expect(fetched.mock.calls.map(([url]) => url)).toEqual(['/assets/furbo.en.voice', '/assets/gpt.en.voice', '/assets/gpt.it.voice']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('fetches nothing as long as nobody wants to hear it, and then once', async () => {
    speaker.cast({ ...furbo, voice: 'off' });
    speaker.cast({ ...furbo, voice: 'murmur' });
    speaker.cast({ ...furbo, persona: 'maschera', venue: 'piazza' });
    expect(fetched).not.toHaveBeenCalled();
    expect(speaker.say(LINE, unheard)).toBeNull();
    speaker.cast(furbo);
    await speaker.ready;
    // Sound off and on again: the voice is still there
    speaker.cast({ ...furbo, voice: 'off' });
    speaker.cast(furbo);
    await speaker.ready;
    expect(fetched).toHaveBeenCalledOnce();
    expect(speaker.say(LINE, unheard)).not.toBeNull();
  });

  it('is silent at once when it is switched off, and says nothing more', async () => {
    speaker.cast(furbo);
    await speaker.ready;
    const speech = speaker.say(LINE, unheard)!;
    await settled();
    const [room, echo] = ctx.gains;
    speaker.cast({ ...furbo, voice: 'off' });
    expect(ctx.sources[0].stop).toHaveBeenCalledOnce();
    // The echo as well
    expect(echo.gain.linearRampToValueAtTime).toHaveBeenCalledExactlyOnceWith(0, 10.12);
    await vi.advanceTimersByTimeAsync(200);
    expect(room.disconnect).toHaveBeenCalledOnce();
    expect(speech.lips.now()).toBeNull();
    expect(speaker.say(LINE, unheard)).toBeNull();
    await settled();
    expect(heard()).toEqual({ spoken: 1, murmured: false });
  });

  describe('tells the music', () => {
    const told: boolean[] = [];
    beforeEach(() => {
      told.length = 0;
      speaker.onVoice = (speaking) => told.push(speaking);
    });

    it('when a recording is heard: not when it is asked for, but when it begins, until it has ended', async () => {
      speaker.cast(furbo);
      await speaker.ready;
      speaker.say(LINE, unheard);
      expect(told).toEqual([]);
      await settled();
      expect(told).toEqual([true]);
      ctx.runTo(10.9);
      expect(told).toEqual([true]);
      ctx.runTo(11);
      expect(told).toEqual([true, false]);
    });

    it('when a line takes over from another, whose end is no news then', async () => {
      speaker.cast(furbo);
      await speaker.ready;
      speaker.say(LINE, unheard);
      await settled();
      speaker.say('Before.', unheard);
      await settled();
      expect(told).toEqual([true, false, true]);
      ctx.runTo(10.5);
      expect(told).toEqual([true, false, true]);
      ctx.turn('interrupted');
      expect(told).toEqual([true, false, true, false]);
    });

    it('when it is murmured, for as long as that lasts, and nothing when it is silent', async () => {
      speaker.cast({ ...furbo, voice: 'murmur' });
      speaker.say(LINE, unheard);
      expect(told).toEqual([true]);
      await vi.advanceTimersByTimeAsync(3000);
      expect(told).toEqual([true, false]);
      speaker.cast({ ...furbo, voice: 'off' });
      told.length = 0;
      speaker.say(LINE, unheard);
      expect(told).toEqual([]);
    });
  });

  it('waits for the browser to allow sound, and does not begin in a hidden tab', async () => {
    speaker.cast(furbo);
    await speaker.ready;
    ctx.state = 'suspended';
    expect(speaker.say(LINE, unheard)).toBeNull();
    expect(ctx.resume).toHaveBeenCalledOnce();
    ctx.state = 'running';
    page.hidden = true;
    expect(speaker.say(LINE, unheard)).toBeNull();
    page.hidden = false;
    speaker.say(LINE, unheard);
    page.hidden = true;
    await settled();
    expect(heard()).toEqual({ spoken: 0, murmured: false });
  });

  it('has one room for all lines of a place, and gives it back', async () => {
    speaker.cast({ ...furbo, voice: 'murmur' });
    speaker.say(LINE, unheard);
    speaker.say(LINE, unheard);
    expect(ctx.createConvolver).toHaveBeenCalledOnce();
    const [room] = ctx.gains;
    speaker.cast({ ...furbo, persona: 'esperto', venue: 'studio', voice: 'murmur' });
    await vi.advanceTimersByTimeAsync(500);
    expect(room.disconnect).toHaveBeenCalledOnce();
    speaker.say(LINE, unheard);
    expect(ctx.createConvolver).toHaveBeenCalledTimes(2);
  });
});
