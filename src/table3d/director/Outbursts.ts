// When the opponent lets out a sound without words (noises.ts), and which. A
// laugh is alive once; after every card it is a laugh track. So there is a
// silence before each, and none is heard again before it has rested. How often
// it comes to that is up to the Director: a sound takes the place of a remark.
// Only the cards nobody overlooks are rare enough to need no silence.

import type { PersonaId } from '../contract';
import { isNoted, NOISES, type Noise, type SoundCue } from './noises';

/** Seconds without a word before a sound, at least. After a poke only sounds count: whoever does that wants an answer. */
const SILENCE = 12;
/** Seconds before the same sound is heard again, after a poke, and for a card nobody overlooks. */
const REST = 120;
const REST_WHEN_POKED = 15;
const REST_WHEN_NOTED = 20;

export class Outbursts {
  private noises: readonly Noise[] = [];
  private readonly heardAt = new Map<Noise, number>();
  private latest: Noise | null = null;

  /** Somebody else sits down. */
  cast(id: PersonaId): void {
    this.noises = NOISES[id] ?? [];
    this.heardAt.clear();
    this.latest = null;
  }

  /**
   * A sound for this cue at `now` (seconds), after `silence` seconds without a
   * word or a sound; null if none is due. The one not heard for the longest
   * time comes first, any of those never heard before. `glum`: things go badly
   * for it, and it does not giggle when it is poked.
   */
  choose(cue: SoundCue, now: number, silence: number, glum = false): Noise | null {
    const poked = cue === 'poked';
    const age = (noise: Noise | null) => now - ((noise && this.heardAt.get(noise)) ?? -Infinity);
    const noted = isNoted(cue);
    if (!noted && (poked ? age(this.latest) : silence) < SILENCE) return null;
    const rest = noted ? REST_WHEN_NOTED : poked ? REST_WHEN_POKED : REST;
    const fit = this.noises.filter((noise) => noise.for.includes(cue) && noise !== this.latest && !(poked && glum && noise.laugh) && age(noise) >= rest);
    const oldest = Math.max(...fit.map(age));
    const choice = fit.filter((noise) => age(noise) === oldest);
    if (!choice.length) return null;
    const noise = choice[Math.floor(Math.random() * choice.length)];
    this.heardAt.set(noise, now);
    this.latest = noise;
    return noise;
  }
}
