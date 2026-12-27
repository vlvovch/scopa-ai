// The opponent's voice: says a line in recorded speech (pack.ts), or murmurs
// it (director/voice.ts) when that is what the player wants or the recording
// is not at hand. Only one line is heard at a time, and only the voice of the
// opponent on stage is in memory.

import { getAudioContext } from '../../hooks/useSound';
import type { OpponentVoice } from '../../hooks/useSettings';
import type { Lips } from '../characters/Character';
import { MOUTH_LAG } from '../characters/rig/Talk';
import type { PersonaId, VenueId } from '../contract';
import type { Language } from '../director/lines';
import { PERSONAS, type VoiceSpec } from '../director/personas';
import { murmur } from '../director/voice';
import { lipsAt, readLips, type LipTrack } from './lips';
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
/** Browsers only estimate how long the sound takes to the ear: more than this is not believed. */
const MOST_LATENCY = 0.5;

/**
 * The one of the card sounds: Safari lets a context start only from a touch, a
 * click or a key, and useSound listens for those. A reaction is none of them.
 */
function audio(): AudioContext | null {
  try {
    return getAudioContext();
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

  constructor(private readonly ctx: AudioContext, room: Room) {
    this.out = ctx.createGain();
    this.out.connect(room.input);
  }

  play(buffer: AudioBuffer): void {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.out);
    source.onended = () => {
      this.ended = true;
      this.out.disconnect();
    };
    source.start();
    this.source = source;
    this.startedAt = this.ctx.currentTime;
    this.seconds = buffer.duration;
    this.track = readLips(buffer.getChannelData(0), buffer.sampleRate);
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
    const { ctx: { currentTime: now }, out, source } = this;
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(0, now + FADE);
    source?.stop(now + FADE);
    // A murmur has no source of its own to say when it ends
    window.setTimeout(() => out.disconnect(), FADE * 2000);
  }
}

export class Speaker {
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
    if (next.persona !== prev?.persona || next.venue !== prev.venue || next.voice !== prev.voice) this.stop();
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
   * null if there is none to follow: a murmur, or silence. If the recording
   * turns out to be broken it is murmured after all, and `murmured` called.
   */
  say(text: string, murmured: () => void): Speech | null {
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
    void this.play(ctx, line, clip).catch((error: unknown) => {
      // One such clip and this browser will not decode the others either (the app's web view on a Mac has no MP3)
      if (this.pack === pack) this.pack = null;
      console.warn('3D table: a voice cannot be played:', error);
      if (line.over) return;
      line.stop();
      this.murmur(ctx, casting, text, manner);
      murmured();
    });
    return { seconds: clip.seconds, lips: line };
  }

  private async play(ctx: AudioContext, line: Utterance, { bytes }: VoiceClip): Promise<void> {
    // A copy: decoding takes the buffer away
    const buffer = await ctx.decodeAudioData(bytes.slice().buffer);
    if (line.over) return;
    // Too late for this one: it would be heard when the player comes back
    if (document.hidden || ctx.state !== 'running') line.stop();
    else line.play(buffer);
  }

  private murmur(ctx: AudioContext, casting: Casting, text: string, manner: VoiceSpec): void {
    const { out } = this.begin(ctx, casting);
    const seconds = murmur(ctx, out, text, manner);
    window.setTimeout(() => out.disconnect(), (seconds + 1) * 1000);
  }

  private begin(ctx: AudioContext, { venue }: Casting): Utterance {
    this.room ??= new Room(ctx, venue);
    return (this.line = new Utterance(ctx, this.room));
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
