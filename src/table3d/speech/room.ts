// A little of the room the opponent sits in: whatever its voice says goes
// through one of these, the sounds of the cards through another, and the music
// through a third. Subtle on purpose. A voice without any room sounds as if it
// came from the loudspeaker, not from across the table.

import type { VenueId } from '../contract';
import { seededRandom } from '../characters/sculpt/noise';

interface Echo {
  /** How loud the room is against the voice, 0..1. */
  wet: number;
  /** Seconds until it has died away, and until the first of it comes back. */
  length: number;
  after: number;
  /** Hz: the walls swallow what is above. */
  bright: number;
}

const ECHOES: Record<VenueId, Echo> = {
  /** A small brick vault. */
  osteria: { wet: 0.14, length: 0.75, after: 0.008, bright: 3400 },
  /** Books and carpets. */
  studio: { wet: 0.08, length: 0.32, after: 0.004, bright: 2000 },
  /** Open air: a trace from the houses across the square ... */
  piazza: { wet: 0.05, length: 0.6, after: 0.045, bright: 2600 },
  /** ... and hardly that above the sea. */
  terrazza: { wet: 0.04, length: 0.22, after: 0.012, bright: 2400 },
};

/**
 * The echo of a single clap: noise that dies away, a different one for each
 * ear. As loud as the clap itself, but for what the walls swallow.
 */
function clap(ctx: BaseAudioContext, { length, after, bright }: Echo): AudioBuffer {
  const { sampleRate } = ctx;
  const buffer = ctx.createBuffer(2, Math.ceil((after + length) * sampleRate), sampleRate);
  const k = 1 - Math.exp((-2 * Math.PI * bright) / sampleRate);
  for (let ear = 0; ear < 2; ear++) {
    const random = seededRandom(17 + ear);
    const data = buffer.getChannelData(ear);
    let dull = 0, energy = 0;
    for (let i = Math.floor(after * sampleRate); i < data.length; i++) {
      const t = (i / sampleRate - after) / length;
      // Down by 60 dB at the end
      const fading = 10 ** (-3 * t);
      const noise = random() * 2 - 1;
      dull += k * (noise - dull);
      data[i] = dull * fading;
      energy += (noise * fading) ** 2;
    }
    const scale = 1 / Math.sqrt(energy);
    for (let i = 0; i < data.length; i++) data[i] *= scale;
  }
  return buffer;
}

/** The last one: it takes a while to compute, and after a pause it is mostly the same room again. */
let kept: { venue: VenueId; buffer: AudioBuffer } | null = null;

function clapIn(ctx: BaseAudioContext, venue: VenueId): AudioBuffer {
  if (kept?.venue !== venue || kept.buffer.sampleRate !== ctx.sampleRate) kept = { venue, buffer: clap(ctx, ECHOES[venue]) };
  return kept.buffer;
}

export class Room {
  /** What sounds in the room is connected to this. */
  readonly input: GainNode;
  /** What is connected to this is heard as an echo only. */
  readonly echo: ConvolverNode;
  private readonly wet: GainNode;

  /** `share`: of the echo a voice gets here; what is close to the ear needs less. */
  constructor(ctx: BaseAudioContext, venue: VenueId, share = 1, to: AudioNode = ctx.destination) {
    const echo = ECHOES[venue];
    this.input = ctx.createGain();
    const convolver = this.echo = ctx.createConvolver();
    // Its own idea of how loud an echo should be knows nothing of `wet`
    convolver.normalize = false;
    convolver.buffer = clapIn(ctx, venue);
    this.wet = ctx.createGain();
    this.wet.gain.value = echo.wet * share;
    this.input.connect(to);
    this.input.connect(convolver);
    convolver.connect(this.wet);
    this.wet.connect(to);
  }

  /** Falls silent within `sec` seconds and is gone then. */
  leave(sec: number): void {
    const { input, wet } = this, { gain, context } = wet;
    gain.setValueAtTime(gain.value, context.currentTime);
    gain.linearRampToValueAtTime(0, context.currentTime + sec);
    window.setTimeout(() => {
      input.disconnect();
      wet.disconnect();
    }, sec * 1000);
  }
}
