/**
 * Writes tones as ADPCM (src/table3d/sound/adpcm.ts decodes them). Two things
 * that encodeClip there does not do, and that a note sounding on for seconds
 * needs: it looks ahead, following the best few ways through the clip at the
 * same time, and it lets its noise lie low, where the note covers it.
 */
import { clipBytes, FASTER, STEPS } from '../../src/table3d/sound/adpcm';

/** So many ways are followed. */
const WAYS = 12;
/** How much of the last error the next one makes up for. */
const COLOUR = 0.55;
/** What decides about the step it begins with. */
const BEGINNING = 800;

const HEAD = 4;

/** Ways through the clip, the best first: where they are, and what they have cost. */
class Ways {
  readonly sample = new Int32Array(WAYS);
  readonly index = new Int32Array(WAYS);
  readonly error = new Float64Array(WAYS);
  readonly cost = new Float64Array(WAYS);
  count = 0;
}

/** For each sample and way: the code that led there, and from which way. */
interface Trail {
  codes: Uint8Array;
  from: Uint8Array;
}

function walk(wanted: Int16Array, length: number, start: number, { codes, from }: Trail): number {
  let now = new Ways(), next = new Ways();
  now.sample[0] = wanted[0];
  now.index[0] = start;
  now.count = 1;
  for (let k = 1; k < length; k++) {
    const row = k * WAYS;
    next.count = 0;
    for (let way = 0; way < now.count; way++) {
      const step = STEPS[now.index[way]], want = wanted[k] - now.sample[way];
      const sign = want < 0 ? 8 : 0;
      const near = Math.min(7, Math.floor((Math.abs(want) * 4) / step));
      for (let size = Math.max(0, near - 2); size <= Math.min(7, near + 1); size++) {
        const code = size | sign;
        const by = (step >> 3) + (size & 4 ? step : 0) + (size & 2 ? step >> 1 : 0) + (size & 1 ? step >> 2 : 0);
        const sample = Math.min(32767, Math.max(-32768, now.sample[way] + (sign ? -by : by)));
        const index = Math.min(STEPS.length - 1, Math.max(0, now.index[way] + FASTER[size]));
        const error = wanted[k] - sample, heard = error - COLOUR * now.error[way];
        const cost = now.cost[way] + heard * heard;
        // Two ways that meet are one from here on
        let place = 0;
        while (place < next.count && !(next.sample[place] === sample && next.index[place] === index)) place++;
        if (place < next.count) {
          if (next.cost[place] <= cost) continue;
        } else if (next.count < WAYS) next.count++;
        else if (next.cost[--place] <= cost) continue;
        for (; place > 0 && next.cost[place - 1] > cost; place--) {
          next.sample[place] = next.sample[place - 1];
          next.index[place] = next.index[place - 1];
          next.error[place] = next.error[place - 1];
          next.cost[place] = next.cost[place - 1];
          codes[row + place] = codes[row + place - 1];
          from[row + place] = from[row + place - 1];
        }
        next.sample[place] = sample;
        next.index[place] = index;
        next.error[place] = error;
        next.cost[place] = cost;
        codes[row + place] = code;
        from[row + place] = way;
      }
    }
    [now, next] = [next, now];
  }
  return now.cost[0];
}

/** Samples between -1 and 1. */
export function encodeTone(samples: Float32Array): Uint8Array {
  const wanted = Int16Array.from(samples, (x) => Math.min(32767, Math.max(-32768, Math.round(x * 32768))));
  const { length } = wanted;
  const trail: Trail = { codes: new Uint8Array(length * WAYS), from: new Uint8Array(length * WAYS) };
  let start = 0, least = Infinity;
  for (let index = 0; index < STEPS.length; index += 4) {
    const cost = walk(wanted, Math.min(length, BEGINNING), index, trail);
    if (cost < least) [start, least] = [index, cost];
  }
  walk(wanted, length, start, trail);
  const bytes = new Uint8Array(clipBytes(length));
  new DataView(bytes.buffer).setInt16(0, wanted[0], true);
  bytes[2] = start;
  for (let k = length - 1, way = 0; k > 0; k--) {
    const code = trail.codes[k * WAYS + way];
    way = trail.from[k * WAYS + way];
    bytes[HEAD + ((k - 1) >> 1)] |= k & 1 ? code : code << 4;
  }
  return bytes;
}
