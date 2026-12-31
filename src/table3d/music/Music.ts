// Somebody plays in the corner while two play cards: when there is music at the
// 3D table, and which. Each opponent has a pack of its own (pack.ts); Band.ts
// makes it sound. It begins some seconds after the greeting, gets softer while
// the opponent speaks, and never plays a page from the middle: whoever comes
// back hears a new one.

import { getTableAudioContext } from '../../hooks/useSound';
import type { PersonaId, VenueId } from '../contract';
import type { Presence } from '../sound/CardSounds';
import { Band } from './Band';
import { type MusicPack, type Page, readMusic } from './pack';
import { musicUrl } from './packUrls';
import { Programme } from './Programme';
import { type ReadyTone, readyTones } from './tones';

interface Setting {
  on: boolean;
  persona: PersonaId;
  venue: VenueId;
}

/** Told of every page that begins, when a test or the lab has put a function into `__tableMusic`. */
declare global {
  var __tableMusic: ((page: Page, at: number) => void) | undefined;
}

/** The packs are at -23 LUFS, the voices at -18: this makes 14 dB between them (docs/table3d.md, Music). */
const LEVEL = 10 ** (-9 / 20);
/** Seconds of quiet after the table has come up, for the greeting; after a break; and after a word that was said into it. */
const FIRST = 6;
const AGAIN = 2;
const AFTER_WORDS = 1.5;
/** Seconds in which it comes up, goes when the player goes, and goes when it is turned off or nobody looks. */
const RISE = 3;
const SLOWLY = 1;
const AT_ONCE = 0.25;
/** Notes are handed over so many seconds ahead, and it is looked after so often. */
const AHEAD = 1.5;
const EVERY = 0.4;
/** If the browser was busy for so long that a note is late, the music goes on this much after now. */
const BREATH = 0.05;
/** Milliseconds: a clock that has not moved for longer stands still. After a busy moment two looks can come so close together that both see the same time. */
const STILL = 200;

/** What is on the stand. */
interface Score {
  music: MusicPack;
  tones: readonly ReadyTone[];
  programme: Programme;
}

/** The page that is being played: when it began, and the next of its notes. */
interface Turn {
  page: Page;
  at: number;
  next: number;
}

function audio(): AudioContext | null {
  try {
    return getTableAudioContext();
  } catch {
    return null;
  }
}

export class Music {
  private setting: Setting | null = null;
  private presence: Presence = 'away';
  /** When the table came up. */
  private upSince = 0;
  private speaking = false;

  private score: Score | null = null;
  private request: AbortController | null = null;
  private loading: Promise<void> = Promise.resolve();

  private band: Band | null = null;
  private turn: Turn | null = null;
  /** No note has been handed over yet. */
  private fresh = false;
  /** When the first one is heard. */
  private begins = 0;
  private timer: number | null = null;
  /** The clock of the context when it moved on last, and when that was seen. */
  private clock = -1;
  private moved = 0;

  /** `first` is waited for before anything is fetched. */
  constructor(private readonly first: () => Promise<void> = () => Promise.resolve()) {}

  configure(next: Setting): void {
    const prev = this.setting;
    this.setting = next;
    if (next.persona !== prev?.persona) {
      this.request?.abort();
      this.request = this.score = null;
    }
    if (!next.on) this.leave(AT_ONCE);
    else if (next.persona !== prev?.persona || next.venue !== prev.venue) this.leave(SLOWLY);
    this.attend();
  }

  /** Whether somebody sees the table. */
  show(presence: Presence): void {
    if (presence === this.presence) return;
    if (this.presence === 'away') this.upSince = performance.now();
    this.presence = presence;
    if (presence !== 'seen') this.leave(presence === 'hidden' ? AT_ONCE : SLOWLY);
    this.attend();
  }

  /** The opponent is heard, or not any more. */
  giveWay(speaking: boolean): void {
    if (speaking === this.speaking) return;
    this.speaking = speaking;
    const { band, turn } = this;
    // The first notes are handed over, but nothing is heard yet: the same page begins after the word
    if (speaking && band && !this.fresh && band.ctx.currentTime < this.begins) {
      this.leave(0);
      this.begin(band.ctx, this.score!, AFTER_WORDS, turn!.page);
    } else band?.giveWay(speaking);
  }

  /** Resolves when the music asked for last is there, or will not come. Never fails. */
  get ready(): Promise<void> {
    return this.loading;
  }

  /** For the lab: this page now, and then on as always. */
  play(page: number): void {
    const ctx = audio();
    if (!ctx || !this.score) return;
    this.leave(AT_ONCE);
    this.begin(ctx, this.score, AT_ONCE, this.score.music.pages[page]);
    this.attend();
  }

  private get heard(): boolean {
    return this.presence === 'seen' && !!this.setting?.on;
  }

  /** Looks after the music for as long as it is to be heard. */
  private attend(): void {
    if (this.heard && !this.score) this.load(this.setting!.persona);
    const busy = this.heard && this.score !== null;
    if (busy === (this.timer !== null)) return;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = busy ? window.setInterval(this.look, EVERY * 1000) : null;
    this.clock = -1;
    if (busy) this.look();
  }

  // -- the pack -----------------------------------------------------------------

  /** What could not be loaded is asked for again when an option changes, or the table comes up. */
  private load(persona: PersonaId): void {
    const url = musicUrl(persona);
    if (this.request || !url) return;
    const request = (this.request = new AbortController());
    this.loading = this.fetchScore(url, persona, request.signal).then(
      (score) => {
        if (request.signal.aborted) return;
        this.request = null;
        this.score = score;
        this.attend();
      },
      (error: unknown) => {
        if (request.signal.aborted) return;
        this.request = null;
        console.warn(`3D table: no music for ${persona}:`, error);
      },
    );
  }

  private async fetchScore(url: string, persona: PersonaId, signal: AbortSignal): Promise<Score> {
    await this.first();
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const music = readMusic(await response.arrayBuffer());
    if (music.persona !== persona) throw new Error(`the pack is ${music.persona}'s`);
    return { music, tones: await readyTones(getTableAudioContext(), music), programme: new Programme(music.pages) };
  }

  // -- playing ------------------------------------------------------------------

  private readonly look = (): void => {
    const ctx = audio();
    if (!ctx) return;
    const { currentTime: now } = ctx, seen = performance.now();
    if (now !== this.clock) [this.clock, this.moved] = [now, seen];
    // Held up by the browser, or it says that it runs while its clock stands still (Safari): nothing is kept for later
    if (ctx.state !== 'running' || seen - this.moved > STILL) return this.leave(0);
    if (!this.band) this.begin(ctx, this.score!, Math.max(AGAIN, FIRST - (performance.now() - this.upSince) / 1000));
    this.playOn(now);
  };

  private readonly onState = (): void => {
    if (this.band && this.band.ctx.state !== 'running') this.leave(0);
  };

  private begin(ctx: BaseAudioContext, score: Score, wait: number, page?: Page): void {
    this.band = new Band(ctx, score.music, score.tones, this.setting!.venue);
    ctx.addEventListener('statechange', this.onState);
    this.turn = { page: page ?? this.choose(), at: ctx.currentTime + wait, next: 0 };
    this.fresh = true;
  }

  private choose(): Page {
    const { music, programme } = this.score!;
    return music.pages[programme.next()];
  }

  /** Hands over what is due soon. */
  private playOn(now: number): void {
    const band = this.band!;
    for (;;) {
      const turn = this.turn!, { page } = turn;
      if (turn.next === page.notes.length) {
        const [least, most] = page.rest, next = this.choose();
        this.turn = { page: next, at: turn.at + page.seconds + Math.max(next.needs, least + Math.random() * (most - least)), next: 0 };
        continue;
      }
      // Not into the greeting
      if (this.fresh && this.speaking) {
        turn.at = Math.max(turn.at, now + AFTER_WORDS);
        return;
      }
      const note = page.notes[turn.next];
      if (turn.at + note.at < now) turn.at = now + BREATH - note.at;
      const at = turn.at + note.at;
      if (at > now + AHEAD) return;
      if (turn.next === 0) globalThis.__tableMusic?.(page, turn.at);
      if (this.fresh) {
        band.rise(LEVEL, at, RISE);
        [this.fresh, this.begins] = [false, at];
      }
      band.strike(note, at);
      turn.next++;
    }
  }

  /** The music ends; what comes after it begins with a new page. */
  private leave(sec: number): void {
    const { band } = this;
    if (!band) return;
    this.band = this.turn = null;
    band.ctx.removeEventListener('statechange', this.onState);
    band.leave(sec);
  }

  dispose(): void {
    this.leave(SLOWLY);
    this.show('away');
    this.request?.abort();
    this.score = null;
  }
}
