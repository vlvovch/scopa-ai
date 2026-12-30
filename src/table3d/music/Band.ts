// Whoever plays: makes a note of a page sound, with what every browser has. A
// tone that goes round and dies away, a low-pass, the side it comes from, the
// echo of the place. scripts/music/render.py does the same with numbers, so a
// page sounds in the game as in the file one has listened to.

import type { VenueId } from '../contract';
import { Room } from '../speech/room';
import type { MusicPack, Note } from './pack';
import type { ReadyTone } from './tones';

/** So many notes are heard at once. The pages keep to it; when one still rings into the next, the oldest makes room. */
export const MOST = 12;
/** What is softer than this, of the loudest a note can be, is not counted. */
export const AUDIBLE = 0.006;
/** A note is over when it is 60 dB down: so many time constants. */
const OVER = Math.log(1000);
/** Seconds in which a note ends, so that it does not click; and one that makes room. */
const END = 0.006;
const GIVING_WAY = 0.06;
/** No note lasts longer. */
const LONGEST = 30;
/** dB at its edge: the low-pass has no hump. */
const PLAIN = -3.0103;
/** While the opponent speaks the music is so much softer (5 dB): time constants down and up, and seconds after the last word. */
const SOFTER = 10 ** (-5 / 20);
const MAKING_ROOM = { fall: 0.12, wait: 0.35, rise: 0.9 };

interface Sounding {
  from: number;
  /** When it begins to end. */
  until: number;
  /** 0..1, at a time of the context. */
  loudness(at: number): number;
  silence(at: number): void;
}

export class Band {
  /** What everything goes through: it comes up, it makes room for the voice, it goes. */
  private readonly level: GainNode;
  private readonly room: GainNode;
  private readonly exit: GainNode;
  /** One for each manner: the side it comes from. */
  private readonly places: AudioNode[];
  private readonly motors: OscillatorNode[] = [];
  private readonly sources = new Set<AudioBufferSourceNode>();
  private sounding: Sounding[] = [];

  /** Silent until it is told to rise(). */
  constructor(
    readonly ctx: BaseAudioContext, private readonly music: MusicPack, private readonly tones: readonly ReadyTone[], venue: VenueId,
  ) {
    this.exit = ctx.createGain();
    this.exit.connect(ctx.destination);
    this.room = ctx.createGain();
    this.room.connect(this.exit);
    this.level = ctx.createGain();
    this.level.gain.value = 0;
    this.level.connect(this.room);
    const { echo } = new Room(ctx, venue, music.echo, this.level);
    const parts = music.parts.map(({ gain, wet, motor }) => {
      const part = ctx.createGain();
      part.gain.value = gain;
      if (motor) {
        const [hz, depth] = motor;
        part.gain.value = gain * (1 - depth / 2);
        const swing = ctx.createGain();
        swing.gain.value = (gain * depth) / 2;
        const wheel = ctx.createOscillator();
        wheel.frequency.value = hz;
        wheel.connect(swing).connect(part.gain);
        wheel.start();
        this.motors.push(wheel);
      }
      part.connect(this.level);
      const send = ctx.createGain();
      send.gain.value = wet;
      part.connect(send).connect(echo);
      return part;
    });
    this.places = music.manners.map(({ part, pan }) => {
      const place = ctx.createStereoPanner();
      place.pan.value = pan;
      place.connect(parts[part]);
      return place;
    });
  }

  /** Comes up from silence to `level` in `sec` seconds. */
  rise(level: number, at: number, sec: number): void {
    const { gain } = this.level;
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(level, at + sec);
  }

  /** The note begins at that time of the context. */
  strike(note: Note, at: number): void {
    const { ctx } = this;
    const tone = this.tones[note.tone], { attack, release } = this.music.manners[note.manner];
    const speed = 2 ** (note.cents / 1200);

    // The course of its loudness: it dies away once it goes round, and faster when it is let go
    const { held } = note;
    const begin = tone.loop ? tone.loop[0] / speed : Infinity;
    const dying = tone.loop && tone.tau ? speed / tone.tau : 0;
    const damped = release ? 1 / release : 0;
    const own = !tone.loop ? tone.buffer.duration / speed : dying ? begin + OVER / dying : Infinity;
    const over = Math.min(own, release === null ? Infinity : held + OVER * release, LONGEST);
    const { at: until, fade } = note.stop && note.stop.at < over ? note.stop : { at: Math.max(0, over - END), fade: END };
    const course = (t: number) =>
      note.loud * (t < attack ? t / attack : 1) * Math.exp(-dying * Math.max(0, t - begin) - damped * Math.max(0, t - held));

    const source = ctx.createBufferSource();
    source.buffer = tone.buffer;
    if (tone.loop) {
      source.loop = true;
      [source.loopStart, source.loopEnd] = tone.loop;
    }
    source.playbackRate.value = speed;
    if (note.bend) follow(source.playbackRate, at, note.bend.map(([t, cents]) => [t, speed * 2 ** (cents / 1200)]));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = PLAIN;
    filter.frequency.value = Math.min(note.cutoff, 0.46 * ctx.sampleRate);

    const envelope = ctx.createGain(), { gain } = envelope;
    // A panner gives each ear 0.7 of a sound in the middle
    const volume = tone.gain * Math.SQRT2;
    const up = Math.min(attack, held, until);
    gain.setValueAtTime(volume * course(0), at);
    if (up > 0) gain.linearRampToValueAtTime(volume * course(up), at + up);
    for (const t of begin < held ? [begin, held] : [held, begin]) {
      const falls = (t >= begin ? dying : 0) + (t >= held ? damped : 0);
      if (falls > 0 && t < until) gain.setTargetAtTime(0, at + t, 1 / falls);
    }
    const stop = (t: number, sec: number) => {
      gain.setValueAtTime(volume * course(t), at + t);
      gain.linearRampToValueAtTime(0, at + t + sec);
      source.stop(at + t + sec);
    };

    source.connect(filter).connect(envelope);
    let last: AudioNode = envelope;
    if (note.swell) {
      const bellows = ctx.createGain();
      follow(bellows.gain, at, note.swell.map(([t, db]) => [t, 10 ** (db / 20)]));
      last = envelope.connect(bellows);
    }
    last.connect(this.places[note.manner]);
    source.start(at);
    stop(until, fade);

    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      last.disconnect();
    };
    this.makeRoom(at);
    this.sounding.push({
      from: at, until: at + until, loudness: (now) => course(now - at),
      silence: (now) => {
        gain.cancelScheduledValues(now);
        stop(now - at, GIVING_WAY);
      },
    });
  }

  /** For one more. */
  private makeRoom(at: number): void {
    this.sounding = this.sounding.filter(({ until }) => until > at);
    const heard = this.sounding.filter(({ from, loudness }) => from <= at && loudness(at) > AUDIBLE);
    if (heard.length < MOST) return;
    heard[0].silence(at);
    this.sounding.splice(this.sounding.indexOf(heard[0]), 1);
  }

  /** The opponent begins to speak, or has said the last word. */
  giveWay(speaking: boolean): void {
    const { gain } = this.room, { currentTime: now } = this.ctx;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(speaking ? SOFTER : 1, speaking ? now : now + MAKING_ROOM.wait, speaking ? MAKING_ROOM.fall : MAKING_ROOM.rise);
  }

  /** Falls silent within `sec` seconds and is gone then; at once if the clock of the context may stand still. */
  leave(sec: number): void {
    const { exit: { gain }, ctx: { currentTime: now } } = this;
    gain.setValueAtTime(1, now);
    gain.linearRampToValueAtTime(0, now + sec);
    for (const source of [...this.sources, ...this.motors]) source.stop(now + sec);
    const gone = () => this.exit.disconnect();
    if (sec > 0) window.setTimeout(gone, sec * 1000);
    else gone();
  }
}

/** Through these points (seconds after `at`, value above 0), even steps to the ear; before the first and after the last it stays as it is. */
function follow(param: AudioParam, at: number, points: ReadonlyArray<readonly [number, number]>): void {
  const [[first, value], ...others] = points;
  param.setValueAtTime(value, at);
  if (first > 0) param.setValueAtTime(value, at + first);
  for (const [t, to] of others) param.exponentialRampToValueAtTime(to, at + t);
}
