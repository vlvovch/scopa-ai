// What a figure plays for an occasion. Things that happen all the time have
// several performances that take turns, so that it never does the same
// twice in a row.

import type { Act } from '../../contract';
import type { Clip } from './pose';

/** One performance, or several for the same occasion. */
export type Takes = Clip | readonly Clip[];

/** Lists have a method called keys. */
const isClip = (takes: Takes): takes is Clip => 'keys' in takes && typeof takes.keys !== 'function';
export const asList = (takes: Takes): readonly Clip[] => (isClip(takes) ? [takes] : takes);

export class Repertoire {
  private readonly last = new Map<Act, number>();

  /**
   * `own` goes before `shared`. A list of its own stands for itself; a single
   * clip of its own takes turns with the `quiet` ones, which suit every figure.
   */
  constructor(
    private readonly own: Partial<Record<Act, Takes>>,
    private readonly shared: Partial<Record<Act, Takes>> = {},
    private readonly quiet: Partial<Record<Act, readonly Clip[]>> = {},
  ) {}

  takes(act: Act): readonly Clip[] {
    const own = this.own[act];
    if (own) return isClip(own) ? [own, ...(this.quiet[act] ?? [])] : own;
    return asList(this.shared[act] ?? []);
  }

  /** `take`: which one, for rehearsals (the lab); otherwise any but the last. */
  choose(act: Act, take?: number): Clip | null {
    const all = this.takes(act);
    if (all.length === 0) return null;
    const last = this.last.get(act);
    let next = take ?? Math.floor(Math.random() * (last === undefined ? all.length : all.length - 1));
    // Counting past the last one
    if (take === undefined && last !== undefined && all.length > 1 && next >= last) next += 1;
    next = Math.min(Math.max(0, next), all.length - 1);
    this.last.set(act, next);
    return all[next];
  }
}
