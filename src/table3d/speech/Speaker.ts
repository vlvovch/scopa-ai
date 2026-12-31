// The opponent's voice: says a line in recorded speech (pack.ts), or murmurs
// it (director/voice.ts) when that is what the player wants or the recording
// is not at hand. Only one line is heard at a time, and only the voice of the
// opponent on stage is in memory.

import { getTableAudioContext } from '../../hooks/useSound';
import type { OpponentVoice } from '../../hooks/useSettings';
import type { Lips } from '../characters/Character';
import { MOUTH_LAG } from '../characters/rig/Talk';
import type { PersonaId, VenueId } from '../contract';
import type { Language } from '../director/lines';
import { PERSONAS, type VoiceSpec } from '../director/personas';
import { murmur } from '../director/voice';
import { hasVowel, lipsAt, readLips, type LipTrack } from './lips';
import { readPack, type VoiceClip, type VoicePack } from './pack';
import { packUrl } from './packUrls';
import { Room } from './room';

export interface Casting {
  persona: PersonaId;
  language: Language;
  venue: VenueId;
  /** 'off' also while the sound of the game is off. */
  voice: OpponentVoice;
}

export interface Speech {
  seconds: number;
  lips: Lips;
}

/** Seconds in which a voice fades that is cut off. */
const FADE = 0.06;
/** Seconds after which a recording that has not begun to sound is given up: the line would come too late. */
const LATE = 1.2;
/** Browsers only estimate how long the sound takes to the ear: more than this is not believed. */
const MOST_LATENCY = 0.5;

/**
 * The one of the card sounds and the music: Safari lets a context start only from a touch, a
 * click or a key, and useSound listens for those. A reaction is none of them.
 */
function audio(): AudioContext | null {
  try {
    return getTableAudioContext();
  } catch {
    return null;
  }
}

/** A line being said. It has a gain of its own, so that it can fade out under the next one. */
class Utterance implements Lips {
  readonly out: GainNode;
  /** Cut off: not to be heard any more. */
  over = false;
  /** All of it has left the context. With a Bluetooth loudspeaker the end of it is still to be heard. */
  private ended = false;
  private source: AudioBufferSourceNode | null = null;
  private track: LipTrack | null = null;
  private startedAt = 0;
  private seconds = 0;
  private lost: () => void = () => {};

  /** `heard` is told when it begins to be heard, and when that is over. */
  constructor(private readonly ctx: AudioContext, room: Room, private readonly heard: (speaking: boolean) => void) {
    this.out = ctx.createGain();
    this.out.connect(room.input);
  }

  /**
   * The browser may stop all sound at any time (a phone call, another app), or
   * say that it runs while its clock stands still (Safari): that is the end of
   * the line, and `lost` is called.
   */
  watch(lost: () => void): void {
    this.lost = lost;
    this.ctx.addEventListener('statechange', this.onState);
    window.setTimeout(() => {
      if (!this.source || this.ctx.currentTime <= this.startedAt) this.giveUp();
    }, LATE * 1000);
  }

  private readonly onState = (): void => {
    if (this.ctx.state !== 'running') this.giveUp();
  };

  /** Not to be heard to its end, although nothing else is going to be said. */
  giveUp(): void {
    if (this.over || this.ended) return;
    this.stop();
    this.lost();
  }

  play(buffer: AudioBuffer, shut: boolean): void {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.out);
    source.onended = () => {
      if (!this.over) this.heard(false);
      this.ended = true;
      this.out.disconnect();
      this.ctx.removeEventListener('statechange', this.onState);
    };
    source.start();
    this.source = source;
    this.startedAt = this.ctx.currentTime;
    this.seconds = buffer.duration;
    this.track = readLips(buffer.getChannelData(0), buffer.sampleRate, shut);
    this.heard(true);
  }

  /** A murmur into `out` that lasts so long. */
  murmurs(seconds: number): void {
    this.heard(true);
    window.setTimeout(() => {
      if (!this.over) this.heard(false);
    }, seconds * 1000);
  }

  now(): { open: number; round: number } | null {
    if (this.over) return null;
    const { ctx, track } = this;
    // Not begun yet, or held up by the browser: then the clock stands still, and would never come to the end
    if (!track || ctx.state !== 'running') return this.ended ? null : { open: 0, round: 0 };
    // What is heard at this moment left the context a little earlier
    const latency = Math.min(MOST_LATENCY, (ctx.baseLatency || 0) + (ctx.outputLatency || 0));
    const heard = ctx.currentTime - this.startedAt - latency;
    if (heard >= this.seconds) return null;
    return lipsAt(track, heard + MOUTH_LAG);
  }

  stop(): void {
    if (this.over || this.ended) return;
    this.over = true;
    this.heard(false);
    this.ctx.removeEventListener('statechange', this.onState);
    const { ctx: { currentTime: now }, out, source } = this;
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(0, now + FADE);
    source?.stop(now + FADE);
    // A murmur has no source of its own to say when it ends
    window.setTimeout(() => out.disconnect(), FADE * 2000);
  }
}

export class Speaker {
  /** Told when the opponent begins to be heard, and when that is over: the music makes room. */
  onVoice: (speaking: boolean) => void = () => {};

  private casting: Casting | null = null;
  /** Of which voice the pack was asked for last, `<persona>.<language>`; null: nobody is to speak, or it did not come. */
  private wanted: string | null = null;
  private pack: VoicePack | null = null;
  private request: AbortController | null = null;
  private loading: Promise<void> = Promise.resolve();
  private line: Utterance | null = null;
  private room: Room | null = null;

  /** Who speaks from now on, where, and how. Fetches the voice if there is one to be heard. */
  cast(next: Casting): void {
    const prev = this.casting;
    this.casting = next;
    if (next.persona !== prev?.persona || next.venue !== prev.venue) this.stop();
    else if (next.voice !== prev.voice) {
      // In the middle of a line: whoever turns the voice off wants to read the rest
      this.line?.giveUp();
      this.stop();
    }
    const { persona, language } = next;
    if (this.pack && (this.pack.persona !== persona || this.pack.language !== language)) this.pack = null;
    // What is there or on its way is not asked for again; what could not be loaded is (load())
    const wanted = next.voice === 'speech' ? `${persona}.${language}` : null;
    if (wanted === this.wanted) return;
    this.wanted = wanted;
    this.request?.abort();
    this.request = null;
    this.loading = wanted && !this.pack ? this.load(persona, language) : Promise.resolve();
  }

  /** Resolves when the voice asked for last is there, or will not come. Never fails. */
  get ready(): Promise<void> {
    return this.loading;
  }

  /** Makes the room before the first line, which may come together with a burst of coins. */
  furnish(): void {
    const ctx = this.casting && this.casting.voice !== 'off' ? audio() : null;
    if (ctx) this.room ??= new Room(ctx, this.casting!.venue);
  }

  private async load(persona: PersonaId, language: Language): Promise<void> {
    const url = packUrl(persona, language);
    if (!url) return;
    const request = (this.request = new AbortController());
    try {
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const pack = readPack(await response.arrayBuffer());
      // Someone else sits there by now
      if (request.signal.aborted) return;
      if (pack.persona !== persona || pack.language !== language) throw new Error(`the pack is ${pack.persona}.${pack.language}`);
      this.pack = pack;
    } catch (error) {
      if (request.signal.aborted) return;
      // The next cast() tries again: a view that comes up, or an option that changes
      this.wanted = null;
      console.warn(`3D table: ${persona} murmurs, there is no voice (${language}):`, error);
    }
  }

  /**
   * Says a line; whatever was being said fades out. Returns the speech, or
   * null if no words are heard: a murmur, or silence. The recording may also
   * fail later, but never before this has returned: then `unheard` is called,
   * once. A broken one is murmured after all; one that the browser holds up,
   * or stops in the middle, is over.
   */
  say(text: string, unheard: () => void): Speech | null {
    if (document.hidden) return null;
    this.breakOff();
    const { casting, pack } = this;
    const manner = casting && PERSONAS[casting.persona].voice;
    if (!manner || casting.voice === 'off') return null;
    const ctx = audio();
    if (!ctx) return null;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
      return null;
    }
    const clip = casting.voice === 'speech' ? pack?.clip(text) : null;
    if (!clip) {
      this.murmur(ctx, casting, text, manner);
      return null;
    }
    const line = this.begin(ctx, casting);
    line.watch(unheard);
    void this.play(ctx, line, clip, !hasVowel(text)).catch((error: unknown) => {
      // One such clip and this browser will not decode the others either (the app's web view on a Mac has no MP3)
      if (this.pack === pack) this.pack = null;
      console.warn('3D table: a voice cannot be played:', error);
      if (line.over) return;
      line.stop();
      this.murmur(ctx, casting, text, manner);
      unheard();
    });
    return { seconds: clip.seconds, lips: line };
  }

  private async play(ctx: AudioContext, line: Utterance, { bytes }: VoiceClip, shut: boolean): Promise<void> {
    // A copy: decoding takes the buffer away
    const buffer = await ctx.decodeAudioData(bytes.slice().buffer);
    if (line.over) return;
    // It would be heard when the player comes back
    if (document.hidden) line.stop();
    else line.play(buffer, shut);
  }

  private murmur(ctx: AudioContext, casting: Casting, text: string, manner: VoiceSpec): void {
    const line = this.begin(ctx, casting), { out } = line;
    const seconds = murmur(ctx, out, text, manner);
    line.murmurs(seconds);
    window.setTimeout(() => out.disconnect(), (seconds + 1) * 1000);
  }

  private begin(ctx: AudioContext, { venue }: Casting): Utterance {
    this.room ??= new Room(ctx, venue);
    return (this.line = new Utterance(ctx, this.room, (speaking) => this.onVoice(speaking)));
  }

  private breakOff(): void {
    this.line?.stop();
    this.line = null;
  }

  /** Silence, at once: an echo from the osteria has no place at the classic table either. */
  stop(): void {
    this.breakOff();
    this.room?.leave(FADE * 2);
    this.room = null;
  }

  dispose(): void {
    this.stop();
    this.request?.abort();
    this.request = null;
    this.pack = null;
    this.casting = this.wanted = null;
  }
}
