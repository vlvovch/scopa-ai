// Reads from the sound of a line what the mouth has to do for it: how far it
// is open, and how round it is. Two bands are enough for that. Vowels said
// with round lips (o, u) have next to nothing above the split, the others
// quite a lot, and a hissed s has nearly everything up there.

export interface LipTrack {
  /** Seconds from one value to the next. */
  step: number;
  open: Float32Array;
  round: Float32Array;
}

/** One value for each hundredth of a second. */
const STEP = 0.01;
/** Between the bands, Hz. */
const SPLIT = 1100;
/** How much louder the upper band is than the lower one, in dB: from ... to. Measured on voices of all ages. */
const ROUND = [-16, -27] as const;
const HISS = [1, 10] as const;
/** A clip without anything louder than this is silent. */
const SILENCE = 1e-3;
/** What is left of all that when the mouth stays shut: a hum still stirs the lips. */
const SHUT = 0.18;

const share = (x: number, from: number, to: number): number => Math.min(1, Math.max(0, (x - from) / (to - from)));

/** `shut`: a hum, a tut or a growl through the teeth. For the ear a hum is an o, so it has to be told (hasVowel). */
export function readLips(samples: Float32Array, rate: number, shut = false): LipTrack {
  const hop = Math.max(1, Math.round(rate * STEP));
  const count = Math.ceil(samples.length / hop);
  const low = new Float64Array(count), high = new Float64Array(count);
  // Two gentle filters in a row on either side of the split
  const k = 1 - Math.exp((-2 * Math.PI * SPLIT) / rate);
  let low1 = 0, low2 = 0, high1 = 0, high2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    low1 += k * (x - low1);
    low2 += k * (low1 - low2);
    high1 += k * (x - high1);
    high2 += k * (x - high1 - high2);
    const upper = x - high1 - high2;
    const at = Math.floor(i / hop);
    low[at] += low2 * low2;
    high[at] += upper * upper;
  }

  // A deep voice needs more than one hundredth to be heard as loud: the neighbours count too
  const smooth = (band: Float64Array, i: number) => ((band[i - 1] ?? band[i]) + 2 * band[i] + (band[i + 1] ?? band[i])) / (4 * hop);
  const voice = new Float32Array(count), round = new Float32Array(count), open = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const below = smooth(low, i), above = smooth(high, i);
    const ratio = 10 * Math.log10((above + 1e-12) / (below + 1e-12));
    // The teeth stay together for an s
    voice[i] = Math.sqrt(below + above) * (1 - 0.85 * share(ratio, ...HISS));
    round[i] = share(ratio, ...ROUND);
  }

  const full = usualLoudness(voice), most = shut ? SHUT : 1;
  for (let i = 0; i < count; i++) {
    const loud = full > SILENCE ? share(voice[i] / full, 0.06, 1) : 0;
    // An o or u takes less room than an a
    open[i] = most * loud ** 1.2 * (1 - 0.3 * round[i]);
    // No pout in the pauses
    round[i] *= most * share(loud, 0.02, 0.2);
  }
  return { step: STEP, open, round };
}

/** Whether anybody opens the mouth to say this: not for "Hmm...", "Tsk, tsk." or "Grrr!". */
export const hasVowel = (text: string): boolean => /[aeiou\u00c0-\u00ff]/i.test(text);

/** What counts as loud in this clip: a whisper opens the mouth as well, and one bang does not shut it for the rest. */
function usualLoudness(voice: Float32Array): number {
  const most = voice.reduce((a, b) => Math.max(a, b), 0);
  const heard = voice.filter((x) => x > 0.1 * most).sort();
  return heard.length ? heard[Math.floor(0.85 * (heard.length - 1))] : 0;
}

/** The mouth at a moment of the clip; shut before it and after it. */
export function lipsAt({ step, open, round }: LipTrack, sec: number): { open: number; round: number } {
  // A value stands for the middle of its hundredth
  const at = sec / step - 0.5;
  const i = Math.floor(at), t = at - i;
  const between = (values: Float32Array) => (values[i] ?? 0) * (1 - t) + (values[i + 1] ?? 0) * t;
  return { open: between(open), round: between(round) };
}
