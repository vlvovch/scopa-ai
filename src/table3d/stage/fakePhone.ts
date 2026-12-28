// For tests: a phone. Its chip takes a while for each picture, gets hot from
// what it does, and is slowed down by its system then; its browser asks for no
// picture while two are still being drawn.

export interface FakePhone {
  /** Pictures a second of the screen, also as a function of the time (s). */
  screen: number | ((sec: number) => number);
  /** Milliseconds the cool chip takes for a picture drawn now. */
  cost(sec: number): number;
  /** The heat (0..1: always busy at full speed) from which on it is slowed down, and how slow it is at 1. */
  heat?: { from: number; slowed: number };
}

export interface Played {
  /** When each picture was drawn (s). */
  at: number[];
  /** Share of the time in which the chip was at work. */
  busy: number;
  hottest: number;
}

/** Seconds in which it gets about two thirds as hot as what it does makes it. */
const SLUGGISH = 240;
/** Seconds between two looks of the system at the heat. */
const LOOKS = 5;

/** `picture` is called for every picture of the screen, `dt` seconds after the one before, and says whether it has drawn it. */
export function playOn({ screen, cost, heat = { from: 1, slowed: 1 } }: FakePhone, seconds: number, picture: (dt: number, sec: number) => boolean): Played {
  const queue: number[] = [];
  const played: Played = { at: [], busy: 0, hottest: 0 };
  let done = 0, last = 0, speed = 1, look = 0, hot = 0, seed = 7;
  for (let now = 0; now < seconds;) {
    const interval = 1 / (typeof screen === 'number' ? screen : screen(now));
    now += interval;
    const work = Math.max(0, Math.min(interval, done - (now - interval)));
    played.busy += work / seconds;
    // A chip at half its speed makes far less than half the heat
    hot += ((work / interval) * speed ** 2.5 - hot) * (interval / SLUGGISH);
    played.hottest = Math.max(played.hottest, hot);
    if (now > look) {
      look = now + LOOKS;
      speed = 1 - (1 - heat.slowed) * Math.max(0, Math.min(1, (hot - heat.from) / (1 - heat.from || 1)));
    }
    while (queue.length > 0 && queue[0] <= now) queue.shift();
    if (queue.length >= 2) continue;
    const dt = now - last;
    last = now;
    if (!picture(dt, now)) continue;
    played.at.push(now);
    seed = (seed * 16807) % 2147483647;
    done = Math.max(done, now) + ((cost(now) / 1000) * (0.93 + (0.14 * seed) / 2147483647)) / speed;
    queue.push(done);
  }
  return played;
}

/** Of the pictures between two moments (s): how many a second, and the share of them that took another time than the one before. */
export function evenness(at: readonly number[], from: number, to: number): { rate: number; uneven: number } {
  const seen = at.filter((sec) => sec >= from && sec < to);
  const gaps = seen.slice(1).map((sec, i) => sec - seen[i]);
  const uneven = gaps.slice(1).filter((gap, i) => Math.abs(gap - gaps[i]) > 0.003).length;
  return { rate: gaps.length / (seen[seen.length - 1] - seen[0]), uneven: uneven / gaps.length };
}
