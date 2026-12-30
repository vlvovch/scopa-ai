// Which page comes next. Pages can follow each other in any order, so an
// evening is never the same twice.

import type { Page } from './pack';

/** So much of the book is played before a page comes back, if there is anything else that fits. */
const APART = 0.65;

export class Programme {
  /** The turn in which each page was played last. */
  private readonly played: number[];
  /** The form in which each name was heard last. */
  private readonly forms = new Map<string, number>();
  private turn = 0;
  /** The names of the last two pages, the later one first. */
  private lately: string[] = [];

  constructor(private readonly pages: ReadonlyArray<Pick<Page, 'name' | 'form' | 'opens' | 'weight'>>, private readonly random: () => number = Math.random) {
    this.played = pages.map(() => -pages.length);
  }

  /** The number of the next page: another name than the last two (some pages are short), not the form of it that was heard last, none that was played not long ago, and rather one that has not been heard for longest. */
  next(): number {
    const all = this.pages.map((_, i) => i);
    const fitting = this.lately.length === 0
      ? all.filter((i) => this.pages[i].opens)
      : all.filter((i) => !this.lately.includes(this.pages[i].name) && this.pages[i].form !== this.forms.get(this.pages[i].name));
    // A name with a single form, or a book with few names, comes again all the same
    const others = all.filter((i) => this.pages[i].name !== this.lately[0]);
    const rested = fitting.filter((i) => this.turn - this.played[i] > APART * all.length);
    const choice = [rested, fitting, others, all].find((some) => some.length > 0)!;
    let best = choice[0], most = -1;
    for (const i of choice) {
      const wish = this.pages[i].weight * (this.turn - this.played[i]) * (0.5 + this.random());
      if (wish > most) [best, most] = [i, wish];
    }
    const { name, form } = this.pages[best];
    this.played[best] = this.turn++;
    this.forms.set(name, form);
    this.lately = [name, ...this.lately].slice(0, 2);
    return best;
  }
}
