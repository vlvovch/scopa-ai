// What is heard at the table: cards, coins, the broom. Whoever moves a thing
// says when and where it touches something (cards/CardTable.ts,
// effects/Effects.ts), and it sounds at that moment, from that place: a little
// to the left or right, softer from the far side, in a trace of the room. Every
// time a little different, as nothing sounds the same twice.
//
// While this is heard the games' own sounds are silent (hearTable in
// hooks/useSound.ts). Without a pack nothing is played here, and they come as
// at the 2D table.

import { getTableAudioContext, hearTable } from '../../hooks/useSound';
import type { ClothId, VenueId } from '../contract';
import { TABLE } from '../space';
import { Room } from '../speech/room';
import { Pace } from '../venues/kit/pace';
import { type Kit, keyOf, RATE, readKit, type SoundName, SOUND_NAMES, SURFACE, type Surface } from './kit';
import { KIT_URL } from './packUrl';

/** Where it is on the table, world space. */
export interface Place {
  x: number;
  z: number;
}

export interface Touch {
  /** 1 = as loud as this sound ever needs to be .. 0. */
  loud?: number;
  /** Pitch and speed; below 1 it is something heavier. */
  rate?: number;
  /** Seconds until it touches; left out: now. */
  in?: number;
  /** It travels to this x while it is heard. */
  toX?: number;
}

/** What cards and effects need of all this. */
export interface TableSounds {
  /** So many seconds early a sound has to be asked for: what the loudspeaker takes longer than the screen. */
  readonly ahead: number;
  /** The same for one that has something to say before the touch itself. */
  before(name: SoundName): number;
  /** Returns how to take it back; null if it is not heard anyway. */
  play(name: SoundName, at: Place, touch?: Touch): (() => void) | null;
  /** A card is being drawn over the table: call it every frame, and with speed 0 (units a second) at the end. */
  rub(at: Place, speed: number): void;
}

/**
 * away: another view, or a scene in the dark; the games' own sounds come.
 * hidden: the table is there, but nobody looks. seen: it is heard.
 */
export type Presence = 'away' | 'hidden' | 'seen';

interface Setting {
  on: boolean;
  venue: VenueId;
  cloth: ClothId;
}

/** Told of every sound by CardSounds, when a test or a film has put one into `__cardSounds`. */
export interface HeardSound {
  /** On the clock of the audio context: when it touches, and when it begins to sound. */
  t: number;
  from: number;
  name: SoundName;
  surface: Surface;
  gain: number;
  pan: number;
  rate: number;
  duration: number;
}
declare global {
  var __cardSounds: ((heard: HeardSound) => void) | undefined;
}

/**
 * How loud each one is when it is as loud as it gets. All clips of the pack are
 * equally loud (-23 dB, scripts/sounds/dsp.py), so these are the differences.
 * Measured on the same scale the voices are at -16.5 dB and a card laid in the
 * middle of the table is at -25: docs/table3d.md, Sound.
 */
const LEVEL: Record<SoundName, number> = {
  flick: 0.6, land: 1.1, smack: 1.25, join: 0.42, rub: 0.7, packet: 1.1, square: 0.8, coin: 0.75, broom: 1.05,
};
/** A little louder or softer each time (dB), a little higher or lower (share). */
const VARY = { gain: 1.6, rate: 0.045 } as const;
/** So many at once, and so many of those that nobody would miss. */
const MOST = 9;
const MOST_SOFT = 6;
const SOFT: ReadonlySet<SoundName> = new Set<SoundName>(['flick', 'join', 'coin']);
/** The same sound twice within this time (seconds) is one. */
const CLOSEST = 0.025;
/** How far to the side the edge of the table is heard, 0..1. */
const WIDTH = 0.45;
/** What a unit further away from the player takes from the loudness: the opponent's side is about 5 dB down. */
const FAR = 0.08;
const NEAREST = 5;
/** Of the echo that a voice gets. */
const ECHO = 0.45;
/** Seconds in which everything fades when it has to be silent. */
const FADE = 0.06;
/** A card drawn as fast as this (units a second) hisses as loud and as bright as it can. */
const FAST = 11;
const DULL = 450;
const BRIGHT = 6500;
/** Slower than this it is not heard. */
const CREEPING = 1;
/** What is seen takes this long to the screen; and more than that much lag nobody believes. */
const SCREEN = 0.04;
const MOST_LAG = 0.2;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const vary = () => Math.random() * 2 - 1;
const panOf = (x: number) => WIDTH * clamp(x / TABLE.halfW, -1, 1);
const nearness = (z: number) => 1 / (1 + FAR * Math.max(0, NEAREST - z));

interface Clip {
  buffer: AudioBuffer;
  at: number;
}

/** The variants of one sound. */
interface Shelf {
  clips: Clip[];
  last: number;
  /** When it was played last, on the clock of the context. */
  playedAt: number;
  /** The longest that is heard of one of them before it touches. */
  before: number;
}

/** A card on the cloth, as long as it moves. */
interface Friction {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
  since: number;
  /** The speed it sounds like now. */
  speed: number;
  loudest: number;
}

function audio(): AudioContext | null {
  try {
    return getTableAudioContext();
  } catch {
    return null;
  }
}

export class CardSounds implements TableSounds {
  ahead = 0;

  private setting: Setting | null = null;
  private presence: Presence = 'away';
  private shelves: ReadonlyMap<string, Shelf> | null = null;
  private loading: Promise<void> | null = null;
  private disposed = false;

  /** Everything goes through this one, into the room. */
  private out: GainNode | null = null;
  private room: Room | null = null;
  private readonly playing = new Set<AudioBufferSourceNode>();
  private friction: Friction | null = null;

  configure(next: Setting): void {
    const prev = this.setting;
    this.setting = next;
    if (!next.on || (prev && next.venue !== prev.venue)) this.hush();
    // What could not be loaded is asked for again when an option changes
    if (next.on) this.load();
    this.enter();
  }

  /** Whether somebody sees the table. */
  show(presence: Presence): void {
    if (presence === this.presence) return;
    this.presence = presence;
    if (presence !== 'seen') this.hush();
    else if (this.setting?.on) this.load();
    this.enter();
  }

  /** Resolves when the sounds are there, or will not come. Never fails. */
  get ready(): Promise<void> {
    return this.loading ?? Promise.resolve();
  }

  private get heard(): boolean {
    return this.presence === 'seen' && this.shelves !== null && !!this.setting?.on;
  }

  private enter(): void {
    hearTable(this.presence !== 'away' && this.shelves !== null);
    // Computing the echo is nothing for the frame in which the first card lands
    if (this.heard) this.furnish();
  }

  // -- the pack -----------------------------------------------------------------

  private load(): void {
    if (this.shelves || !KIT_URL) return;
    this.loading ??= this.fetchKit(KIT_URL).then(
      (shelves) => {
        if (this.disposed) return;
        this.shelves = shelves;
        this.enter();
      },
      (error: unknown) => {
        this.loading = null;
        console.warn('3D table: the cards sound as at the 2D one:', error);
      },
    );
  }

  private async fetchKit(url: string): Promise<ReadonlyMap<string, Shelf>> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`status ${response.status}`);
    return this.unpack(readKit(await response.arrayBuffer()));
  }

  private async unpack(kit: Kit): Promise<ReadonlyMap<string, Shelf>> {
    const ctx = getTableAudioContext();
    const shelves = new Map<string, Shelf>();
    const pace = new Pace();
    for (const [key, variants] of kit.variants) {
      const clips: Clip[] = [];
      for (let i = 0; i < variants; i++) {
        const { samples, at } = kit.clip(key, i);
        const buffer = ctx.createBuffer(1, samples.length, RATE);
        buffer.copyToChannel(samples, 0);
        clips.push({ buffer, at });
        await pace.turn();
      }
      shelves.set(key, { clips, last: -1, playedAt: -1, before: Math.max(...clips.map(({ at }) => at)) });
    }
    const missing = SOUND_NAMES.find((name) => !shelves.get(keyOf(name, 'cloth'))?.clips.length);
    if (missing) throw new Error(`no sound for ${missing}`);
    return shelves;
  }

  private shelf(name: SoundName): Shelf {
    const shelves = this.shelves!;
    // What is missing for another surface sounds as on a cloth
    return shelves.get(keyOf(name, this.surface)) ?? shelves.get(keyOf(name, 'cloth'))!;
  }

  private get surface(): Surface {
    return SURFACE[this.setting!.cloth];
  }

  // -- playing ------------------------------------------------------------------

  private furnish(): GainNode | null {
    if (this.out) return this.out;
    const ctx = audio();
    if (!ctx) return null;
    this.room = new Room(ctx, this.setting!.venue, ECHO);
    this.out = ctx.createGain();
    this.out.connect(this.room.input);
    return this.out;
  }

  /** The context, if something would be heard now. One that is held up plays nothing later either. */
  private running(): AudioContext | null {
    if (!this.heard) return null;
    const ctx = audio();
    if (ctx?.state !== 'running') return null;
    this.ahead = clamp((ctx.baseLatency || 0) + (ctx.outputLatency || 0) - SCREEN, 0, MOST_LAG);
    return ctx;
  }

  /** After a call the phone keeps the sound to itself until somebody asks ('interrupted'); the game's own sounds, silent now, did. */
  private wake(): void {
    if (this.heard) void audio()?.resume().catch(() => undefined);
  }

  before(name: SoundName): number {
    return this.shelves ? this.shelf(name).before : 0;
  }

  play(name: SoundName, at: Place, { loud = 1, rate = 1, in: left = 0, toX }: Touch = {}): (() => void) | null {
    const ctx = this.running();
    if (!ctx) this.wake();
    if (!ctx || this.playing.size >= (SOFT.has(name) ? MOST_SOFT : MOST)) return null;
    const shelf = this.shelf(name);
    const touches = ctx.currentTime + Math.max(0, left - this.ahead);
    if (Math.abs(touches - shelf.playedAt) < CLOSEST) return null;
    const out = this.furnish();
    if (!out) return null;
    shelf.playedAt = touches;
    // Any but the last one
    const { clips } = shelf;
    shelf.last = (shelf.last + 1 + Math.floor(Math.random() * Math.max(1, clips.length - 1))) % clips.length;
    const clip = clips[shelf.last];

    const source = ctx.createBufferSource();
    source.buffer = clip.buffer;
    const speed = rate * (1 + VARY.rate * vary());
    source.playbackRate.value = speed;
    const volume = LEVEL[name] * loud * nearness(at.z) * 10 ** ((VARY.gain * vary()) / 20);
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();
    // A panner gives each ear 0.7 of a sound in the middle, unlike the voice, which has none
    gain.gain.value = volume * Math.SQRT2;
    pan.pan.value = panOf(at.x);
    const begins = touches - clip.at / speed;
    const from = Math.max(ctx.currentTime, begins);
    const duration = clip.buffer.duration / speed;
    if (toX !== undefined) {
      pan.pan.setValueAtTime(panOf(at.x), from);
      pan.pan.linearRampToValueAtTime(panOf(toX), from + duration);
    }
    source.connect(gain).connect(pan).connect(out);
    this.playing.add(source);
    source.onended = () => {
      this.playing.delete(source);
      pan.disconnect();
    };
    source.start(from, (from - begins) * speed);
    globalThis.__cardSounds?.({ t: touches, from, name, surface: this.surface, gain: volume, pan: panOf(at.x), rate: speed, duration });
    return () => {
      gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4);
      source.stop(ctx.currentTime + FADE);
    };
  }

  rub(at: Place, speed: number): void {
    if (speed < CREEPING) return this.settle();
    const ctx = this.running();
    if (!ctx) return this.settle();
    const { currentTime: now } = ctx;
    const share = Math.min(1, speed / FAST);
    const volume = LEVEL.rub * share * nearness(at.z);
    let { friction } = this;
    if (!friction) {
      const out = this.furnish();
      if (!out) return;
      const shelf = this.shelf('rub');
      const { buffer } = shelf.clips[Math.floor(Math.random() * shelf.clips.length)];
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = DULL;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      pan.pan.value = panOf(at.x);
      source.connect(filter).connect(gain).connect(pan).connect(out);
      source.start(now, Math.random() * buffer.duration);
      friction = this.friction = { source, filter, gain, pan, since: now, speed: 0, loudest: 0 };
    }
    friction.loudest = Math.max(friction.loudest, volume);
    // Not for a difference that nobody hears
    if (Math.abs(speed - friction.speed) < 0.06 * speed) return;
    friction.speed = speed;
    friction.gain.gain.setTargetAtTime(volume * Math.SQRT2, now, 0.012);
    friction.filter.frequency.setTargetAtTime(DULL + (BRIGHT - DULL) * share, now, 0.02);
    friction.pan.pan.setTargetAtTime(panOf(at.x), now, 0.03);
  }

  /** The card that was drawn along lies still, or has left the table. */
  private settle(): void {
    const { friction } = this;
    if (!friction) return;
    this.friction = null;
    const { source, gain, pan, since, loudest } = friction;
    const { currentTime: now } = gain.context;
    gain.gain.setTargetAtTime(0, now, 0.018);
    source.onended = () => pan.disconnect();
    source.stop(now + 0.12);
    globalThis.__cardSounds?.({ t: since, from: since, name: 'rub', surface: this.surface, gain: loudest, pan: pan.pan.value, rate: 1, duration: now - since });
  }

  /** Silence, at once: also for what was to come, and for the echo. */
  private hush(): void {
    this.settle();
    const { out, room } = this;
    if (!out || !room) return;
    this.out = this.room = null;
    const { currentTime: now } = out.context;
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(0, now + FADE);
    for (const source of this.playing) source.stop(now + FADE);
    this.playing.clear();
    room.leave(FADE * 2);
    window.setTimeout(() => out.disconnect(), FADE * 2000);
  }

  dispose(): void {
    this.disposed = true;
    this.show('away');
    this.shelves = null;
  }
}
