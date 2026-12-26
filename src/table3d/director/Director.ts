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
import { isLastMove } from './events';
import { Fortune, leadOf, moodOf } from './Fortune';
import { Grievance } from './Grievance';
import { LINES, type Language, type LineCue } from './lines';
import { Manners } from './manner';
import { PERSONAS, type Persona } from './personas';
import { openTable, Plot, type Beat } from './plot';
import { Restraint } from './Restraint';
import { speechSeconds } from './voice';

export interface SpeechLine {
  text: string;
  sec: number;
}

interface DirectorDeps {
  stage: Stage;
  effects: Pick<Effects, 'scopa' | 'coinBurst' | 'confetti'>;
  say: (line: SpeechLine | null) => void;
  /** Left out, nothing is heard (the lab). */
  speaker?: Pick<Speaker, 'say' | 'stop'>;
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

/** Acts that always come with a line; the others are up to the persona. */
const ALWAYS_SPEAKS = new Set<Act>([
  'greet', 'scopa', 'oppScopa', 'setteBello', 'oppSetteBello', 'winRound', 'loseRound', 'tieRound', 'winMatch', 'loseMatch', 'poked',
  'robbedDespair',
]);

interface CameraMove {
  position: [number, number, number];
  target: [number, number, number];
  rate: number;
}

const CAMERA = {
  rest: { position: [0, 0, 0], target: [0, 0, 0], rate: 1.6 },
  /** The opponent ponders: lean in a little. */
  listen: { position: [0, -0.25, -0.55], target: [0, 0.2, -0.1], rate: 0.9 },
  /** Big moments: closer to the face. */
  close: { position: [0, -1.5, -2.6], target: [0, 0.75, -0.7], rate: 2.6 },
  /** The end of a round: slow push in, the summary comes over it. */
  farewell: { position: [0, -2.1, -3.2], target: [0, 1.0, -0.9], rate: 0.9 },
} satisfies Record<string, CameraMove>;

/** Where the player holds the cards, seen from across the table: short of the eyes behind them. */
const PLAYER_HAND = new Vector3(0, 4.76, 5.4);

const pickOther = <T,>(list: readonly T[], last: T | undefined): T => {
  const rest = list.length > 1 ? list.filter((item) => item !== last) : list;
  return rest[Math.floor(Math.random() * rest.length)];
};

/** An act the last moves call for; `instead`: what else will do if it is worn out. */
interface Bid {
  act: Act;
  after: number;
  instead?: Act;
}

export class Director {
  /** Where the viewer points on the table while dragging a card; null otherwise. */
  attention: Vector3 | null = null;
  /** The cards, once they are there: the eyes follow what moves. */
  table: WatchedTable | null = null;

  language: Language = 'en';
  /** Off: the mouth moves, but nothing is heard. */
  sound = true;
  /** prefers-reduced-motion: the camera stays put, and nothing flies across the table. */
  calm = false;
  /** Animation speed, 1 = normal; 0.5 = the player set 'fast' (durations halve). */
  duration = 1;

  private character: Character | null = null;
  private persona: Persona = PERSONAS.furbo;
  private personaId: PersonaId = 'furbo';
  private venue: Venue | null = null;
  private snapshot: TableSnapshot | null = null;

  private queue: Array<{ at: number; run: () => void }> = [];
  private now = 0;
  private busyUntil = 0;
  private busyWeight = -1;
  /** When the bubble goes, and until when somebody is speaking, about what, and with which voice. */
  private speechEnds = 0;
  private speaking: { until: number; weight: number; speech: Speech | null } | null = null;
  /** What was said last for each cue: no remark comes twice in a row. */
  private readonly lastLines = new Map<LineCue, string>();
  private waiting = 0;
  private impatience = 0;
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
  /** Counts the times it began to think: remarks belong to one of them. */
  private ponderTurn = 0;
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
    this.snapshot = snapshot;
    this.dropCues();
    this.plot.forget();
    this.waiting = 0;
    this.impatience = 0;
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

  /** One of the acts the last moves call for; the weightiest wins, and the others never happened. */
  private propose(act: Act, after: number, instead?: Act): void {
    if (this.bid && WEIGHT[this.bid.act] > WEIGHT[act]) return;
    this.bid = { act, after, instead };
  }

  private accept(snapshot: TableSnapshot): void {
    const { bid } = this;
    this.bid = null;
    if (!bid) return;
    const act = [bid.act, bid.instead].find((one) => one && this.shows(one));
    if (!act) return;
    this.grievance.shown(act);
    // After the last move the closing line follows within a second or two, and would cut this one off
    const chance = isLastMove(snapshot) ? 0 : undefined;
    this.after(bid.after, () => this.perform(act, chance));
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
        this.waiting = 0;
        this.impatience = 0;
        if (event.seat === 'human') this.after(0.5, () => {
          if (this.worry) this.perform('nervous');
          else if (this.shows('yourTurn')) this.perform('yourTurn');
        });
        break;
      case 'thinking':
        this.lookUntil = 0;
        if (event.seat !== 'cpu') break;
        this.camera(event.on ? CAMERA.listen : CAMERA.rest);
        // Language models can take a while: a remark now and then
        if (event.on) {
          const turn = ++this.ponderTurn;
          this.after(3.5, () => this.ponderAloud(turn));
        }
        break;
      case 'cardPlayed':
        // Laid down without taking anything: only the character's own is worth a shrug
        if (event.seat === 'cpu' && snapshot.game === 'scopa' && !snapshot.play?.captured.length) {
          this.propose('noCapture', 0.35);
        }
        break;
      case 'capture':
        if (event.seat === 'cpu') this.propose(event.value >= 1 ? 'bigCapture' : 'capture', 0.75);
        else this.suffer(event.value >= 1, 0.3);
        break;
      case 'trickWon':
        if (event.seat === 'cpu') this.propose(event.points >= 10 ? 'bigCapture' : 'capture', 0.2);
        else this.suffer(event.points >= 10, 0.2);
        break;
      case 'setteBello':
        this.propose(event.seat === 'cpu' ? 'setteBello' : 'oppSetteBello', 0.35);
        if (!this.calm) {
          this.after(0.5, () => this.deps.effects.coinBurst(this.coinSpot.set(0, 0, event.seat === 'cpu' ? -0.8 : 0.6)));
        }
        break;
      case 'scopa':
        // The broom comes after the cards, once the one that did it has been held up
        this.after(0.6, () => {
          if (!this.calm) this.deps.effects.scopa(event.seat);
        });
        this.propose(event.seat === 'cpu' ? 'scopa' : 'oppScopa', 0.3);
        this.after(0.3, () => {
          this.venue?.flash(1);
          if (!this.calm) this.deps.stage.shake(0.5);
        });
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
        if (beat.seat === 'cpu') this.propose(this.mourn(beat, events), 0.05, 'oppCapture');
        else this.propose('snatched', this.snapshot?.game === 'briscola' ? 0.3 : 0.95, 'capture');
        break;
      case 'byAHair':
        if (beat.seat === 'cpu') this.propose('byAHair', 0.2);
        break;
      case 'danger':
        if (beat.seat === 'cpu') this.worry = Math.random() < nerves && this.shows('nervous') ? beat.cardId : null;
        break;
      case 'spared':
        // Only who was seen to tremble is seen to be relieved
        if (this.worry) this.propose(Math.random() < cheek ? 'gloat' : 'relieved', 0.4);
        break;
    }
  }

  private mourn({ card, times }: Extract<Beat, { type: 'robbed' }>, events: readonly TableEvent[]): Act {
    const { snapshot } = this;
    const big = events.some((event) => event.type === 'capture' && event.seat === 'human' && event.value >= 1);
    return this.grievance.answer({ card, times, big, game: snapshot?.game ?? 'scopa', lead: snapshot ? leadOf(snapshot) : 0 });
  }

  /** The player takes something. A very good move earns dismay, or respect. */
  private suffer(big: boolean, after: number): void {
    if (!big) this.propose('oppCapture', after);
    else if (Math.random() < this.persona.temper.gallant) this.propose('respect', after, 'oppBigCapture');
    else this.propose('oppBigCapture', after);
  }

  // -- performance ------------------------------------------------------------

  poke(): void {
    if (this.now - this.lastPoke < 1.2) return;
    this.lastPoke = this.now;
    this.perform('poked');
  }

  /** `chance`: how likely it comes with a line, 0..1. */
  private perform(reaction: Act, chance = this.chanceOfLine(reaction)): void {
    if (!this.character) return;
    const weight = WEIGHT[reaction];
    if (this.now < this.busyUntil && weight < this.busyWeight) return;
    this.busyWeight = weight;
    this.busyUntil = this.now + (HOLD[reaction] ?? 1);
    this.character.react(reaction);
    if (reaction === 'scopa' || reaction === 'oppScopa' || reaction === 'setteBello' || reaction === 'oppSetteBello') {
      this.camera(CAMERA.close);
      this.after(1.9, () => this.camera(CAMERA.rest));
    }
    if (Math.random() < chance) this.speak(reaction);
  }

  private chanceOfLine(act: Act): number {
    return ALWAYS_SPEAKS.has(act) ? 1 : this.persona.talkative * (WEIGHT[act] >= 4 ? 0.9 : 0.35);
  }

  private ponderAloud(turn: number): void {
    if (turn !== this.ponderTurn || this.snapshot?.thinking !== 'cpu') return;
    if (Math.random() < this.persona.talkative + 0.2) this.speak('thinking');
    this.after(9 + Math.random() * 6, () => this.ponderAloud(turn));
  }

  /** Whether something is being said that a remark of this weight must not interrupt. */
  private outweighed(weight: number): boolean {
    const { speaking } = this;
    if (!speaking || weight >= speaking.weight || this.now >= speaking.until) return false;
    return speaking.speech?.lips.now() !== null;
  }

  private speak(cue: LineCue): void {
    const { character } = this;
    const options = LINES[this.personaId]?.[this.language][cue];
    if (!options?.length || !character) return;
    const weight = cue === 'thinking' ? MUSING : WEIGHT[cue];
    if (this.outweighed(weight)) return;
    const text = pickOther(options, this.lastLines.get(cue));
    this.lastLines.set(cue, text);
    const voice = this.persona.voice;
    const murmuring = voice ? speechSeconds(text, voice) : 1;
    const murmured = () => {
      character.speak(murmuring);
      if (this.speaking) this.speaking.speech = null;
    };
    const speech = (this.sound && this.deps.speaker?.say(text, murmured)) || null;
    const talking = speech?.seconds ?? murmuring;
    this.speaking = { until: this.now + talking, weight, speech };
    // The bubble stays long enough to be read, and as long as the voice is heard
    const sec = Math.max(1.7, 0.9 + text.length * 0.055, speech ? speech.seconds + AFTERWORD : 0);
    this.speechEnds = this.now + sec;
    this.deps.say({ text, sec });
    character.speak(talking, speech?.lips);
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
    this.look();
  }

  /** The player takes their time: first a hint, then less and less often. */
  private watchTheClock(dt: number): void {
    const s = this.snapshot;
    if (!s || s.turn !== 'human' || !s.canAct || this.attention) return;
    this.waiting += dt;
    const limit = this.persona.patience * (1 + this.impatience * 1.6);
    if (this.waiting < limit || this.impatience >= 4) return;
    this.waiting = 0;
    this.impatience += 1;
    this.perform('impatient', this.impatience === 1 ? 1 : undefined);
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
