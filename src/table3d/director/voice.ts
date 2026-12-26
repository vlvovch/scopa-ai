// The opponents' voices without words: short murmurs made with Web Audio, one
// blip per syllable, tuned to the character. No recordings, nothing to
// download, the same in every language. For whoever prefers them to speech
// (speech/Speaker.ts), and for lines whose recording is not at hand.

import type { VoiceSpec } from './personas';

let hiss: AudioBuffer | null = null;

function hissBuffer(ctx: AudioContext): AudioBuffer {
  if (hiss) return hiss;
  hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return hiss;
}

/** How many syllables a line has, roughly: groups of vowels. */
export function syllables(text: string): number {
  return Math.max(1, (text.toLowerCase().match(/[aeiouyàèéìòù]+/g) ?? []).length);
}

/** Seconds the voice needs for a line. */
export function speechSeconds(text: string, voice: VoiceSpec): number {
  return Math.min(2.6, syllables(text) / voice.pace);
}

/** Say `text` as a murmur into `room`; returns the seconds until its last sound. */
export function murmur(ctx: AudioContext, room: AudioNode, text: string, voice: VoiceSpec): number {
  const out = ctx.createGain();
  out.gain.value = voice.gain * 0.16;
  out.connect(room);
  const count = Math.min(syllables(text), Math.ceil(voice.pace * 2.6));
  const step = 1 / voice.pace;
  const question = text.trimEnd().endsWith('?');
  const exclaim = text.includes('!');
  let at = ctx.currentTime + 0.02;
  for (let i = 0; i < count; i++) {
    const last = i === count - 1;
    const melody = Math.sin(i * 2.1 + text.length) * 0.5 + (Math.random() - 0.5) * 0.6;
    const lift = last ? (question ? 1 : exclaim ? 0.6 : -0.7) : 0;
    const pitch = voice.pitch * 2 ** (((melody + lift) * voice.range) / 12);
    const length = step * (last ? 1.35 : 0.82);

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(1, at + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.02, at + length);
    envelope.connect(out);

    const vowel = ctx.createBiquadFilter();
    vowel.type = 'bandpass';
    vowel.frequency.value = voice.formant * (0.8 + Math.random() * 0.5);
    vowel.Q.value = 1.4;
    vowel.connect(envelope);

    const tone = ctx.createOscillator();
    tone.type = voice.wave;
    tone.frequency.setValueAtTime(pitch * 0.94, at);
    tone.frequency.linearRampToValueAtTime(pitch, at + 0.03);
    tone.frequency.linearRampToValueAtTime(pitch * (question && last ? 1.2 : 0.95), at + length);
    tone.connect(vowel);
    // The fundamental itself, so that high formants do not sound thin
    const body = ctx.createGain();
    body.gain.value = 0.35;
    tone.connect(body);
    body.connect(envelope);
    tone.start(at);
    tone.stop(at + length + 0.02);

    if (voice.breath > 0) {
      const noise = ctx.createBufferSource();
      noise.buffer = hissBuffer(ctx);
      noise.loop = true;
      const air = ctx.createBiquadFilter();
      air.type = 'highpass';
      air.frequency.value = 3200;
      const amount = ctx.createGain();
      amount.gain.value = voice.breath * 0.35;
      noise.connect(air).connect(amount).connect(envelope);
      noise.start(at, Math.random() * 0.5);
      noise.stop(at + length + 0.02);
    }
    at += step;
  }
  return at - ctx.currentTime + 0.5 * step;
}
