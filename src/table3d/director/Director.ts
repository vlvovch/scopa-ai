// Turns what happens in the game into a performance: reactions, looks,
// moods, remarks, camera moves and light. The game knows nothing about it;
// the director only watches the snapshots go by.
//
// What the opponent feels comes from what both players can see: plot.ts gets
// the table without the hands. So nothing it does gives its cards away.

import { Vector3 } from 'three';
import type { Act, PersonaId, TableEvent, TableSnapshot } from '../contract';
import type { Character, PlayManner } from '../characters/Character';
import type { Venue } from '../venues/Venue';
import type { Stage } from '../stage/Stage';
import type { Effects } from '../effects/Effects';
import type { Speaker, Speech } from '../speech/Speaker';
import type { Attendance } from './Attendance';
import { isLastMove, isSetteBello, TRICK_POINTS } from './events';
import { Fortune, leadOf, moodOf } from './Fortune';
import { Grievance } from './Grievance';
import { LINES, type Language, type LineCue } from './lines';
import { Manners } from './manner';
import { Musing } from './Musing';
import type { Noise, NotedCue, SoundCue } from './noises';
import { Outbursts } from './Outbursts';
import { Patience, type Nudge } from './Patience';
import { PERSONAS, type Persona } from './personas';
import { openTable, Plot, RICH, type Beat } from './plot';
import { Restraint } from './Restraint';
import { Sayings } from './Sayings';
import { speechSeconds } from './voice';

export interface SpeechLine {
  text: string;
  /** How long it is there: to be read, and as long as the voice needs. */
  sec: number;
  /**
   * The recording is playing, so nobody has to read it. Should it turn out
   * later that it is not, the same line comes once more, unheard.
   */
  heard: boolean;
  /** Only a sound (noises.ts): whoever has heard it has nothing to read. */
  wordless: boolean;
}

interface DirectorDeps {
  stage: Stage;
  effects: Pick<Effects, 'scopa' | 'hearScopa' | 'coinBurst' | 'hearCoins' | 'confetti'>;
  say: (line: SpeechLine | null) => void;
  /** Left out, nothing is heard (the lab). */
  speaker?: Pick<Speaker, 'say' | 'stop'>;
  /** Left out, the player always sits there and keeps still. */
  player?: Pick<Attendance, 'hasStirred' | 'isMoving' | 'seesTable'>;
}

/** What the cards tell about themselves (cards/CardTable.ts). */
export interface WatchedTable {
  /** Where the card or packet is that is on its way now, of either side; null when all lie still. */
  readonly action: Vector3 | null;
  /** Where a card is; null if nobody knows it. */
  spotOf(cardId: string): Vector3 | null;
}

/** How much an act matters: a lesser one never cuts off a greater one. */
const WEIGHT: Record<Act, number> = {
  winMatch: 9, loseMatch: 9,
  winRound: 8, loseRound: 8, tieRound: 8,
  scopa: 7, oppScopa: 7,
  setteBello: 6, oppSetteBello: 6,
  robbedDespair: 5.5, robbedAgain: 5.4, robbed: 5.3, resigned: 5.2, snatched: 5, byAHair: 5,
  bigCapture: 4, oppBigCapture: 4, respect: 4,
  greet: 4, poked: 3, pickUpCards: 3, relieved: 3, gloat: 3,
  capture: 2, oppCapture: 2, nervous: 1.5, noCapture: 1, impatient: 1, yourTurn: 0,
};

/** Seconds an act holds the stage before a lesser one may follow. */
const HOLD: Partial<Record<Act, number>> = {
  winMatch: 4, loseMatch: 4, winRound: 3, loseRound: 3, tieRound: 2.5,
  scopa: 2.4, oppScopa: 2.4, setteBello: 2, oppSetteBello: 2, greet: 1.8, poked: 1.4,
  robbed: 2.2, robbedAgain: 2.4, robbedDespair: 3.2, resigned: 1.4, snatched: 1.6, respect: 2, byAHair: 1.8,
};

/** The same for a remark made while it thinks: anything else that is said takes over. */
const MUSING = 0.5;

/** Seconds the bubble stays after the last word: a little more than it takes the voice to begin. */
const AFTERWORD = 0.5;

/** Seconds of quiet, at least, between anything else that goes on and a remark about the player's slowness, or to itself. */
const QUIET = 1.2;
/** Whoever has just picked a card is choosing what it takes: at least so many seconds for that. */
const CHOOSING = 7;
/** While a dialog lies over the table it does not mutter, and looks again after so many seconds. */
const ASIDE = 5;
/** A mouse that never comes to rest holds that remark up for so many seconds at most. */
const RESTLESS = 4;

/** Acts that come with a line whenever there is one that is not worn; the others are up to the persona. */
const ALWAYS_SPEAKS = new Set<Act>([
  'greet', 'scopa', 'oppScopa', 'setteBello', 'oppSetteBello', 'winRound', 'loseRound', 'tieRound', 'winMatch', 'loseMatch', 'poked',
  'robbedDespair',
]);

/** Small talk about what happens all the time: not on the heels of another remark. */
const SMALL_TALK = new Set<LineCue>(['capture', 'noCapture', 'oppCapture', 'nervous', 'relieved', 'gloat']);
/** Seconds since the last word, at least, before any of that. */
const LULL = 12;

/**
 * How many of the small remarks are a sound without words instead (noises.ts),
 * or, if none is due, nothing but the act. So hardly more is heard than with
 * words alone: in ten minutes with Furbo eight sounds and seven sentences in
 * Briscola, fourteen in Scopa. The cards nobody overlooks come on top of that.
 */
const WORDLESS = 0.85;
/** From this weight on an act has its words as long as they are not worn. */
const GREAT = 6;
/** Seconds between a sound and the line that had to wait for it, or the other way round. */
const BREATH = 0.1;

/** How much a card nobody overlooks matters: more than any trick, less than what becomes of it. */
const NOTED = 4.5;
/** Seconds its sound waits, at most, until somebody has finished speaking. After that it is no news. */
const STILL_NEWS = 3;

/**
 * How long a line rests before it is said again, as a share of the usual time
 * (Sayings.ts). The great moments are rare enough and always have their word.
 */
const REST: Partial<Record<LineCue, number>> = {
  greet: 0, scopa: 0, oppScopa: 0, robbedDespair: 0, winRound: 0, loseRound: 0, tieRound: 0, winMatch: 0, loseMatch: 0,
  // Once in every round, but few have more than one line for it
  setteBello: 0.5, oppSetteBello: 0.5,
  // Whoever pokes it wants an answer, though not the same one five times over
  poked: 0.15,
};

/** What the player is told when patience has run out (Patience.ts). */
const NUDGES: Record<Nudge, readonly LineCue[]> = {
  first: ['impatient'], again: ['stillWaiting'], any: ['impatient', 'stillWaiting'], silent: [],
};

interface CameraMove {
  position: [number, number, number];
  target: [number, number, number];
  rate: number;
}

/**
 * While cards are played the camera stays where it is, at the great moments
 * too: the player watches the cards then, and the same move at every sette
 * bello looks scripted. What is great about it the opponent has to show.
 */
export const CAMERA = {
  rest: { position: [0, 0, 0], target: [0, 0, 0], rate: 1.6 },
  /** The end of a round: slow push in, the summary comes over it. */
  farewell: { position: [0, -2.1, -3.2], target: [0, 1.0, -0.9], rate: 0.9 },
} satisfies Record<string, CameraMove>;

/** Where the player holds the cards, seen from across the table: short of the eyes behind them. */
const PLAYER_HAND = new Vector3(0, 4.76, 5.4);

const weightOf = (cue: LineCue) => (cue === 'thinking' ? MUSING : WEIGHT[cue === 'stillWaiting' ? 'impatient' : cue]);

/** The player has picked a card, or put it back, or chosen what it is to take. */
const hasChosen = ({ selection: a }: TableSnapshot, { selection: b }: TableSnapshot) =>
  a.handCardId !== b.handCardId || a.chosenIds.length !== b.chosenIds.length;

/** An act the last moves call for. */
interface Bid {
  act: Act;
  after: number;
  /** What else will do if it is worn out. */
  instead?: Act;
  /** No reason to laugh, or to groan: next to nothing has happened, or something else than it calls for. */
  trifle?: boolean;
  /** It is about a card nobody overlooks, or one goes with it: always shown, and always with a sound. */
  noted?: Note;
}

interface Note {
  cue: NotedCue;
  cardId: string;
  /** It takes the trick: that calls for an act of its own, whether or not the cards still lie there. */
  taking?: boolean;
}

const weightOfBid = ({ act, noted }: Bid) => Math.max(WEIGHT[act], noted ? NOTED : 0);

/**
 * What a trick of the player's costs it. While there are cards to draw, the ace or
 * the three of trumps is worth more in the hand: spent, it is no loss to the other
 * side. The highest trump of a trick is the winner's.
 */
function lossOf({ points, cards }: Extract<TableEvent, { type: 'trickWon' }>, snapshot: TableSnapshot): number {
  if (snapshot.deckCount === 0) return points;
  const { trumpSuit } = openTable(snapshot);
  const spent = Math.max(0, ...cards.filter(({ suit }) => suit === trumpSuit).map(({ value }) => TRICK_POINTS[value] ?? 0));
  return spent >= RICH ? points - spent : points;
}

const lies = ({ table, trump }: TableSnapshot, cardId: string) => trump?.id === cardId || table.some(({ id }) => id === cardId);

export class Director {
  /** Where the viewer points on the table while dragging a card; null otherwise. */
  attention: Vector3 | null = null;
  /** The cards, once they are there: the eyes follow what moves. */
  table: WatchedTable | null = null;

  language: Language = 'en';
  /** Off: the mouth moves, but nothing is heard. */
  sound = true;
  /** prefers-reduced-motion: the camera stays put, and nothing flies across the table. What would be heard of it is. */
  calm = false;
  /** Animation speed, 1 = normal; 0.5 = the player set 'fast' (durations halve). */
  duration = 1;

  private character: Character | null = null;
  private persona: Persona = PERSONAS.furbo;
  private personaId: PersonaId = 'furbo';
  private venue: Venue | null = null;
  private snapshot: TableSnapshot | null = null;

  /** The last card of note that was seen. */
  private latest: Note | null = null;
  private queue: Array<{ at: number; run: () => void }> = [];
  private now = 0;
  private busyUntil = 0;
  private busyWeight = -1;
  /** When the bubble goes, and until when somebody is speaking, about what, and with which voice. */
  private speechEnds = 0;
  private speaking: { until: number; weight: number; speech: Speech | null; wordless: boolean } | null = null;
  private lastWord = -Infinity;
  private readonly sayings = new Sayings();
  private readonly patience = new Patience();
  private readonly musing = new Musing();
  private readonly outbursts = new Outbursts();
  private lookPhase = 0;
  private lookUntil = 0;
  private lastPoke = -10;
  /** What the last moves call for; only the weightiest is performed. */
  private bid: Bid | null = null;
  private readonly plot = new Plot();
  private readonly fortune = new Fortune();
  private readonly restraint = new Restraint();
  private readonly grievance = new Grievance();
  private readonly manners = new Manners();
  /** The card it worries about while the player chooses, if it lets that show. */
  private worry: string | null = null;
  /** The eyes were on something that moved until just now. */
  private followed = false;
  private readonly eyeTarget = new Vector3();
  private readonly tableSpot = new Vector3();
  private readonly handSpot = new Vector3();
  private readonly coinSpot = new Vector3();

  constructor(private readonly deps: DirectorDeps) {}

  setCast(id: PersonaId, character: Character | null, venue: Venue | null): void {
    this.personaId = id;
    this.persona = PERSONAS[id];
    this.character = character;
    this.venue = venue;
    const { patience, talkative } = this.persona;
    this.patience.cast(patience, talkative > 0.5 ? 4 : 3);
    this.musing.cast(talkative);
    this.outbursts.cast(id);
    this.dropCues();
    this.hush();
    // Someone else sits there now, with moods of their own
    this.fortune.clear();
    this.restraint.clear();
    this.grievance.clear();
    if (character && this.snapshot) this.applyStandingState(this.snapshot);
  }

  // -- game -----------------------------------------------------------------

  observe(snapshot: TableSnapshot, events: TableEvent[]): void {
    if (this.snapshot && hasChosen(this.snapshot, snapshot)) {
      this.patience.stir();
      if (snapshot.selection.handCardId) this.patience.hold(CHOOSING);
    }
    this.snapshot = snapshot;
    const beats = this.plot.read(openTable(snapshot), events);
    if (events.some((event) => event.type === 'roundStart')) this.fortune.ease();
    this.fortune.read([...events, ...beats], this.persona.temper.memory);
    for (const event of events) this.handle(event, snapshot);
    for (const beat of beats) this.feel(beat, events);
    if (!this.plot.dangerFor('cpu')) this.worry = null;
    // The closing line comes in half a second: nothing else is begun before it
    if (events.some(({ type }) => type === 'roundEnd' || type === 'matchEnd')) this.bid = null;
    this.accept(snapshot);
    this.applyStandingState(snapshot);
  }

  /** What happened while nobody was looking is not performed: just how things stand now. */
  catchUp(snapshot: TableSnapshot): void {
    if (snapshot.turn === 'cpu' && this.snapshot?.turn !== 'cpu') this.musing.turn();
    this.snapshot = snapshot;
    this.dropCues();
    this.plot.forget();
    this.patience.restart();
    this.camera(CAMERA.rest);
    this.applyStandingState(snapshot);
  }

  /** How the opponent brings the card to the table that `snapshot.play` is about; the cards ask when it leaves the hand. */
  mannerFor(snapshot: TableSnapshot): PlayManner {
    const { sensitivity, temper } = this.persona;
    const { mood } = moodOf(leadOf(snapshot), this.fortune.value, sensitivity, temper);
    return this.manners.choose(snapshot, this.personaId, mood, Math.random);
  }

  private dropCues(): void {
    this.queue = [];
    this.busyUntil = 0;
    this.busyWeight = -1;
    this.worry = null;
    this.bid = null;
  }

  private applyStandingState(snapshot: TableSnapshot): void {
    this.character?.setThinking(snapshot.thinking === 'cpu');
    if (snapshot.thinking === 'cpu') this.character?.setMood('focused');
    else if (this.worry) this.character?.setMood('worried');
    else {
      const { sensitivity, temper } = this.persona;
      const { mood, strength } = moodOf(leadOf(snapshot), this.fortune.value, sensitivity, temper);
      this.character?.setMood(mood, strength);
    }
  }

  /** One of the acts the last moves call for; the weightiest wins, and the others never happened: but a card of note keeps its sound. */
  private propose(act: Act, after: number, more: Pick<Bid, 'instead' | 'trifle' | 'noted'> = {}): void {
    const [bid, rival]: [Bid, Bid | null] = [{ act, after, ...more }, this.bid];
    const [best, other] = rival && weightOfBid(rival) > weightOfBid(bid) ? [rival, bid] : [bid, rival];
    this.bid = { ...best, noted: best.noted ?? other?.noted };
  }

  private accept(snapshot: TableSnapshot): void {
    const { bid } = this;
    this.bid = null;
    if (!bid) return;
    // After the last move the closing line follows within a second or two, and would cut this one off
    const silent = isLastMove(snapshot);
    const { noted } = bid;
    if (noted) this.latest = noted;
    if (noted && !noted.taking) {
      this.after(bid.after, () => this.marvel(bid.act, noted, silent));
      return;
    }
    const act = [bid.act, bid.instead].find((one) => one && (noted || this.shows(one)));
    if (!act) return;
    this.grievance.shown(act);
    this.after(bid.after, () => {
      if (!noted) this.perform(act, { chance: silent ? 0 : undefined, moved: !bid.trifle });
      else if (this.enact(act) && !silent) this.marvelAloud(noted);
    });
  }

  private shows(act: Act): boolean {
    return this.restraint.allows(act, Math.random());
  }

  private handle(event: TableEvent, snapshot: TableSnapshot): void {
    switch (event.type) {
      case 'roundStart':
        this.camera(CAMERA.rest);
        if (snapshot.scores.human === 0 && snapshot.scores.cpu === 0) {
          this.grievance.clear();
          this.after(0.35, () => this.perform('greet'));
        }
        break;
      case 'handsDealt':
        this.after(0.1, () => this.perform('pickUpCards'));
        break;
      case 'turn':
        if (event.seat === 'cpu') {
          this.musing.turn();
          break;
        }
        this.patience.turn();
        this.after(0.5, () => {
          if (this.worry) this.perform('nervous');
          else if (this.shows('yourTurn')) this.perform('yourTurn');
        });
        break;
      case 'thinking':
        this.lookUntil = 0;
        break;
      case 'cardPlayed':
        // Laid down without taking anything: only the character's own is worth a shrug. The sette bello is worth more, once it lies there
        if (event.seat === 'cpu' && snapshot.game === 'scopa' && !snapshot.play?.captured.length && !isSetteBello(event.card)) {
          this.propose('noCapture', 0.35);
        }
        break;
      case 'capture':
        if (event.seat === 'cpu') this.propose(event.value >= 1 ? 'bigCapture' : 'capture', 0.75);
        else this.suffer(event.value >= 1, 0.3);
        break;
      case 'trickWon':
        if (event.seat === 'cpu') this.propose(event.points >= 10 ? 'bigCapture' : 'capture', 0.2, { trifle: !event.points });
        else {
          const loss = lossOf(event, snapshot);
          // Nothing lost to a great trump: it has been surprised at that already
          if (loss || !event.points) this.suffer(loss >= RICH, 0.2, !loss);
        }
        break;
      case 'setteBello':
        this.propose(event.seat === 'cpu' ? 'setteBello' : 'oppSetteBello', 0.35);
        this.after(0.5, () => {
          this.coinSpot.set(0, 0, event.seat === 'cpu' ? -0.8 : 0.6);
          if (this.calm) this.deps.effects.hearCoins(this.coinSpot);
          else this.deps.effects.coinBurst(this.coinSpot);
        });
        break;
      case 'scopa':
        // The broom comes after the cards, once the one that did it has been held up
        this.after(0.6, () => {
          if (this.calm) this.deps.effects.hearScopa(event.seat);
          else this.deps.effects.scopa(event.seat);
        });
        this.propose(event.seat === 'cpu' ? 'scopa' : 'oppScopa', 0.3);
        this.after(0.3, () => this.venue?.flash(1));
        break;
      case 'roundEnd':
        this.after(0.5, () => {
          this.perform(event.winner === 'cpu' ? 'winRound' : event.winner === 'human' ? 'loseRound' : 'tieRound');
          this.camera(CAMERA.farewell);
        });
        break;
      case 'matchEnd':
        this.after(0.6, () => {
          this.perform(event.winner === 'cpu' ? 'winMatch' : 'loseMatch');
          this.camera(CAMERA.farewell);
          this.venue?.flash(event.winner === 'human' ? 1 : 0.5);
          if (event.winner === 'human' && !this.calm) this.deps.effects.confetti();
        });
        break;
    }
  }

  /** What the moves mean beyond themselves (plot.ts). */
  private feel(beat: Beat, events: readonly TableEvent[]): void {
    const { nerves, cheek } = this.persona.temper;
    switch (beat.type) {
      case 'robbed':
        // At once: the face falls while the card is still on its way
        if (beat.seat === 'cpu') this.propose(this.mourn(beat, events), 0.05, { instead: 'oppCapture' });
        else this.propose('snatched', this.snapshot?.game === 'briscola' ? 0.3 : 0.95, { instead: 'capture' });
        break;
      case 'byAHair':
        if (beat.seat === 'cpu') this.propose('byAHair', 0.2);
        break;
      case 'danger':
        if (beat.seat === 'cpu') this.worry = Math.random() < nerves && this.shows('nervous') ? beat.cardId : null;
        break;
      case 'spared':
        // Only who was seen to tremble is seen to be relieved
        if (!this.worry) break;
        if (Math.random() >= cheek) this.propose('relieved', 0.4);
        // They have taken something else: no moment for a laugh, only for a word about it
        else this.propose('gloat', 0.4, { trifle: events.some((event) => event.type === 'capture') });
        break;
      case 'noted': {
        const { act, after, ...note } = this.sizeUp(beat, events);
        this.propose(act, after, { noted: { ...note, cardId: beat.card.id } });
        break;
      }
    }
  }

  /**
   * A card nobody overlooks lies there: is that good or bad? Its own hand has
   * no say in it. A bot's card has just arrived, the player's is on its way.
   */
  private sizeUp({ seat }: Extract<Beat, { type: 'noted' }>, events: readonly TableEvent[]): { act: Act; after: number; cue: NotedCue; taking?: boolean } {
    if (this.snapshot?.game === 'briscola') {
      // Its own cards come first: they are dealt by then, and looked at
      if (!seat) return { cue: 'trumpTurned', act: 'oppCapture', after: 3.6 };
      const won = events.find((event) => event.type === 'trickWon');
      const taking = won !== undefined;
      if (seat === 'cpu') return { cue: 'ownTrump', act: taking ? 'bigCapture' : 'gloat', after: 0.3, taking };
      // Wide eyes and no loss, unless it takes an ace or a three, or every point counts
      const hurts = this.snapshot.deckCount === 0 || (won !== undefined && lossOf(won, this.snapshot) >= RICH);
      if (!hurts) return { cue: 'trumpSpent', act: 'respect', after: 0.55, taking };
      return { cue: 'oppTrump', act: taking ? 'oppBigCapture' : 'oppCapture', after: 0.55, taking };
    }
    // While the hands are still to come
    if (!seat) return { cue: 'belloDealt', act: 'oppCapture', after: 1.2 };
    return seat === 'cpu' ? { cue: 'belloGivenUp', act: 'noCapture', after: 0.3 } : { cue: 'belloOffered', act: 'gloat', after: 0.6 };
  }

  private mourn({ card, times }: Extract<Beat, { type: 'robbed' }>, events: readonly TableEvent[]): Act {
    const { snapshot } = this;
    const big = events.some((event) => event.type === 'capture' && event.seat === 'human' && event.value >= 1);
    return this.grievance.answer({ card, times, big, game: snapshot?.game ?? 'scopa', lead: snapshot ? leadOf(snapshot) : 0 });
  }

  /** The player takes something. A very good move earns dismay, or respect. */
  private suffer(big: boolean, after: number, trifle = false): void {
    if (!big) this.propose('oppCapture', after, { trifle });
    else if (Math.random() < this.persona.temper.gallant) this.propose('respect', after, { instead: 'oppBigCapture' });
    else this.propose('oppBigCapture', after);
  }

  // -- performance ------------------------------------------------------------

  poke(): void {
    if (this.now - this.lastPoke < 1.2) return;
    this.lastPoke = this.now;
    this.perform('poked');
  }

  /**
   * `chance`: how likely it comes with a line, 0..1; `cues`: which, if it is not
   * the act's own; `moved`: enough for a laugh or a groan (noises.ts).
   */
  private perform(reaction: Act, { chance = this.chanceOfLine(reaction), cues = [reaction], moved = true }: { chance?: number; cues?: readonly LineCue[]; moved?: boolean } = {}): void {
    const weight = WEIGHT[reaction];
    if (!this.enact(reaction) || Math.random() >= chance) return;
    const wordless = weight < GREAT && Math.random() < WORDLESS;
    if (!wordless && this.speak(...cues)) return;
    // Meant to be one, or the words are worn
    if (moved && this.exclaim(reaction, weight)) return;
    // Whoever wants an answer gets one; about anything else the act says enough
    if (wordless && chance === 1) this.speak(...cues);
  }

  /** The act without a word. False if a greater one holds the stage. */
  private enact(act: Act, weight = WEIGHT[act]): boolean {
    if (!this.character || (this.now < this.busyUntil && weight < this.busyWeight)) return false;
    this.busyWeight = weight;
    this.busyUntil = this.now + (HOLD[act] ?? 1);
    this.character.react(act);
    return true;
  }

  /** Whether a card of note is still worth a word: it lies there, and none has come since, like the ace that takes the three. */
  private isNews(note: Note): boolean {
    return note === this.latest && this.snapshot !== null && lies(this.snapshot, note.cardId);
  }

  /**
   * A card nobody overlooks lies there: the act, and its sound with it. A
   * greeting, or anything else that matters as much, is performed to its end first.
   */
  private marvel(act: Act, note: Note, silent: boolean, until = this.now + STILL_NEWS): void {
    if (!this.isNews(note)) return;
    if (this.now < this.busyUntil && this.busyWeight >= WEIGHT.greet) {
      const { busyUntil, quietFrom } = this;
      const at = !silent && quietFrom < until ? Math.max(busyUntil, quietFrom) : busyUntil;
      if (at < until) this.queue.push({ at: at + BREATH, run: () => this.marvel(act, note, silent, until) });
      return;
    }
    // What it is afraid of now is that very card
    const shown = act === 'noCapture' && this.worry ? 'nervous' : act;
    // Any lesser act gives way to it, and so does this one, once it is on, to whatever the next move calls for.
    // Only its own sigh is not to be followed by the fear for the same card
    this.busyUntil = 0;
    this.enact(shown, act === 'noCapture' ? WEIGHT.oppCapture : WEIGHT.noCapture);
    if (!silent) this.marvelAloud(note, until);
  }

  /** The sound alone, once nobody is speaking: if that takes a while, only as long as the card lies there. */
  private marvelAloud(note: Note, until = this.now + STILL_NEWS): void {
    const { quietFrom } = this;
    if (quietFrom <= this.now) this.exclaim(note.cue, NOTED);
    else if (quietFrom < until) {
      this.queue.push({ at: quietFrom + BREATH, run: () => this.isNews(note) && this.marvelAloud(note, until) });
    }
  }

  /** When the last word has been heard, or read. */
  private get quietFrom(): number {
    const { speaking, utterance } = this;
    return speaking && !speaking.speech ? this.speechEnds : utterance?.until ?? 0;
  }

  private chanceOfLine(act: Act): number {
    return ALWAYS_SPEAKS.has(act) ? 1 : this.persona.talkative * (WEIGHT[act] >= 4 ? 0.9 : 0.35);
  }

  /** What is being said at this moment, or the sound it makes. */
  private get utterance() {
    const { speaking } = this;
    return speaking && this.now < speaking.until && speaking.speech?.lips.now() !== null ? speaking : null;
  }

  /** A line for any of these cues, if it has one that is not worn and may speak now. True if it is said. */
  private speak(...cues: LineCue[]): boolean {
    const [cue] = cues;
    const book = LINES[this.personaId]?.[this.language];
    if (!cue || !book || !this.character) return false;
    const weight = weightOf(cue);
    const { utterance } = this;
    if (utterance && weight < utterance.weight) return false;
    if (SMALL_TALK.has(cue) && this.now < this.lastWord + LULL) return false;
    if (utterance?.wordless) {
      // Nobody breaks off in the middle of a laugh to speak
      this.queue.push({ at: utterance.until + BREATH, run: () => this.speak(...cues) });
      return true;
    }
    const text = this.sayings.choose(cues.flatMap((one) => book[one] ?? []), this.now, REST[cue]);
    if (text === null) return false;
    this.utter(text, weight);
    return true;
  }

  /** A sound without words, if one is due: never over a line, nor over another one. True if it is made. */
  private exclaim(cue: SoundCue, weight: number): boolean {
    if (!this.character || this.utterance) return false;
    const noise = this.outbursts.choose(cue, this.now, this.now - this.lastWord, this.fortune.value < 0);
    if (!noise) return false;
    this.utter(noise.text[this.language], weight, noise);
    return true;
  }

  private utter(text: string, weight: number, noise?: Noise): void {
    const { character } = this;
    if (!character) return;
    const wordless = noise !== undefined;
    const voice = this.persona.voice;
    const murmuring = voice ? speechSeconds(text, voice) : 1;
    // Long enough to be read
    const reading = Math.max(1.7, 0.9 + text.length * 0.055);
    // The recording is broken, or the browser has stopped the sound: the mouth goes on by itself
    const unheard = () => {
      if (this.speaking !== speaking) return;
      speaking.speech = null;
      speaking.until = this.now + murmuring;
      character.speak(murmuring);
      this.show({ text, sec: reading, heard: false, wordless });
    };
    const speech = (this.sound && this.deps.speaker?.say(text, unheard)) || null;
    const talking = speech?.seconds ?? murmuring;
    const speaking = { until: this.now + talking, weight, speech, wordless };
    this.speaking = speaking;
    this.lastWord = speaking.until;
    this.show({ text, sec: Math.max(reading, speech ? speech.seconds + AFTERWORD : 0), heard: speech !== null, wordless });
    character.speak(talking, speech?.lips, noise?.laugh ?? false);
  }

  private show(line: SpeechLine): void {
    this.speechEnds = this.now + line.sec;
    this.deps.say(line);
  }

  /** Not another word: someone else sits down, or nobody is there to listen any more. */
  hush(): void {
    this.deps.speaker?.stop();
    // The lips of a recording end with it; a mouth that moves by itself has to be told
    if (this.speaking && !this.speaking.speech) this.character?.speak(0);
    this.speaking = null;
    this.endLine();
  }

  private endLine(): void {
    this.speechEnds = 0;
    this.deps.say(null);
  }

  private camera(move: CameraMove): void {
    if (this.calm) return;
    this.deps.stage.nudgeCamera(move.position, move.target, move.rate);
  }

  // -- time -----------------------------------------------------------------

  private after(sec: number, run: () => void): void {
    this.queue.push({ at: this.now + sec * Math.max(0.15, this.duration), run });
  }

  tick(dt: number): void {
    this.now += dt;
    if (this.queue.length) {
      const due = this.queue.filter((item) => item.at <= this.now);
      if (due.length) {
        this.queue = this.queue.filter((item) => item.at > this.now);
        due.forEach((item) => item.run());
      }
    }
    if (this.speechEnds && this.now >= this.speechEnds) this.endLine();
    this.watchTheClock(dt);
    this.ponder(dt);
    this.look();
  }

  /** The player takes their time: a remark, later another one, and in the end only looks and sighs. */
  private watchTheClock(dt: number): void {
    const s = this.snapshot;
    if (!s || s.turn !== 'human' || !s.canAct) return;
    const { patience, deps: { player } } = this;
    // They are at it: something touched, a card in their fingers. Or they have just come back to the table
    if (player?.hasStirred() || this.attention) patience.stir();
    patience.pass(dt);
    // First what is under way: a line, an act, a card
    if (this.speechEnds || this.now < this.busyUntil || this.table?.action) patience.hold(QUIET);
    if (patience.overdue < 0 || (player?.isMoving && patience.overdue < RESTLESS)) return;
    // It would speak to somebody who is reading the settings, say
    if (player && !player.seesTable()) return patience.stir();
    this.perform('impatient', { chance: 1, cues: NUDGES[patience.nudge()] });
    this.character?.lookAt(this.eyeTarget.copy(this.deps.stage.camera.position));
    this.lookUntil = this.now + 1.6;
  }

  /** It has been thinking for long: now and then a word to itself, and only into the silence. */
  private ponder(dt: number): void {
    if (this.snapshot?.thinking !== 'cpu') return;
    const { musing, deps: { player } } = this;
    musing.pass(dt);
    if (this.speechEnds || this.now < this.busyUntil || this.table?.action) musing.hold(QUIET);
    if (!musing.isDue) return;
    if (player && !player.seesTable()) return musing.hold(ASIDE);
    musing.done();
    if (Math.random() < WORDLESS && this.exclaim('thinking', MUSING)) return;
    this.speak('thinking');
  }

  /** Where the character looks. Between cues it wanders: cards, table, player. */
  private look(): void {
    const character = this.character;
    const s = this.snapshot;
    if (!character || !s) return;
    if (this.attention) {
      character.lookAt(this.attention);
      this.lookUntil = 0;
      return;
    }
    // Whatever moves draws the eye, and then: did the player see that too?
    const moving = this.table?.action ?? null;
    if (moving) {
      character.lookAt(this.tableSpot.copy(moving));
      this.followed = true;
      this.lookUntil = 0;
      return;
    }
    if (this.followed) {
      this.followed = false;
      character.lookAt(this.eyeTarget.copy(this.deps.stage.camera.position));
      this.lookUntil = this.now + 0.5 + Math.random() * 0.5;
      return;
    }
    if (this.now < this.busyUntil && this.busyWeight >= 4) {
      character.lookAt(this.eyeTarget.copy(this.deps.stage.camera.position));
      this.lookUntil = 0;
      return;
    }
    if (this.now < this.lookUntil) return;
    this.lookPhase += 1;
    if (this.worry && s.turn === 'human') {
      this.fret(character, this.worry);
      return;
    }
    const thinking = s.thinking === 'cpu';
    const roll = Math.random();
    if (thinking && roll < 0.55) {
      character.lookAt(null); // its own cards, as the character sees fit
      this.lookUntil = this.now + 0.9 + Math.random() * 1.2;
    } else if (s.table.length && roll < (thinking ? 0.9 : 0.35)) {
      // Along the cards on the table
      this.tableSpot.set((Math.random() - 0.5) * Math.min(5, s.table.length * 1.2), 0, -0.6 + Math.random() * 1.4);
      character.lookAt(this.tableSpot);
      this.lookUntil = this.now + 0.5 + Math.random() * 0.9;
    } else if (this.patience.hasSpoken && s.turn === 'human' && roll < 0.6) {
      // Well? Which one is it going to be?
      character.lookAt(this.handSpot.copy(PLAYER_HAND).setX((Math.random() - 0.5) * 3));
      this.lookUntil = this.now + 0.6 + Math.random() * 0.8;
    } else if (roll < 0.86 || s.turn === 'human') {
      character.lookAt(this.eyeTarget.copy(this.deps.stage.camera.position));
      this.lookUntil = this.now + 1.2 + Math.random() * 2;
    } else {
      character.lookAt(null);
      this.lookUntil = this.now + 0.8 + Math.random() * 1.4;
    }
  }

  /** Along the player's cards, back to the one that may go, and now and then up to the player. */
  private fret(character: Character, cardId: string): void {
    const step = this.lookPhase % 5;
    const card = step === 1 || step === 3 ? this.table?.spotOf(cardId) : null;
    if (card) character.lookAt(this.tableSpot.copy(card));
    else if (step === 4) character.lookAt(this.eyeTarget.copy(this.deps.stage.camera.position));
    else character.lookAt(this.handSpot.copy(PLAYER_HAND).setX((Math.random() - 0.5) * 3));
    this.lookUntil = this.now + (step === 4 ? 0.9 : 0.45) + Math.random() * 0.6;
  }
}
