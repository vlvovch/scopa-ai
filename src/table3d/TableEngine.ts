// The 3D table as one object: stage, venue, table, cards, opponent and
// director. The React side (ui/useEngine.ts) attaches its canvas and feeds it
// snapshots. One engine per page: building the scene takes a moment, so it
// survives the summary screens between rounds, and goes away by itself a
// little after the last view has left.

import { Color, Raycaster, Vector2, Vector3, type Object3D, type Scene } from 'three';
import {
  clothIn, type AnimationSpeed, type ClothId, type DeckType, type PersonaId, type QualityLevel, type QualitySetting,
  type TableActions, type TableCloth, type TableSnapshot, type VenueId,
} from './contract';
import { SPEED_MULTIPLIER, type OpponentVoice } from '../hooks/useSettings';
import { feel } from '../platform/vibration';
import { CardTable } from './cards/CardTable';
import type { Size2D } from './cards/layout';
import { createCharacter } from './characters';
import type { Character } from './characters/Character';
import { keepSculptures } from './characters/sculpt/keep';
import { startSculpting, stopSculpting } from './characters/sculpt/sculptor';
import { Attendance } from './director/Attendance';
import { Director, type SpeechLine } from './director/Director';
import { Effects } from './effects/Effects';
import { diffSnapshots } from './director/events';
import type { Language } from './director/lines';
import { PERSONAS } from './director/personas';
import { Music } from './music/Music';
import { CardSounds } from './sound/CardSounds';
import { OPPONENT_SEAT } from './space';
import { Speaker } from './speech/Speaker';
import { known } from './stage/aptitude';
import type { Measuring } from './stage/Measuring';
import { momentOf } from './stage/moment';
import { isInDoubt, levelFor, QUALITY } from './stage/quality';
import { Stage } from './stage/Stage';
import { asksToMeasure } from './ui/load';
import { createTable, createVenue } from './venues';
import { outlined } from './venues/simplerLight';
import type { TableObject, Venue } from './venues/Venue';

export interface EngineOptions {
  opponent: PersonaId;
  deck: DeckType;
  tableCloth: TableCloth;
  speed: AnimationSpeed;
  quality: QualitySetting;
  soundEnabled: boolean;
  /** How the opponent is heard; without sound, not at all. */
  voice: OpponentVoice;
  /** Whether somebody plays in the background; without sound, nobody. */
  music: boolean;
  language: Language;
  /** The viewer prefers reduced motion: the camera stays still, nothing flies about. */
  calm?: boolean;
  /** Overrides the opponent's home venue. */
  venue?: VenueId;
}

export interface Point {
  x: number;
  y: number;
}

export interface TableLabels {
  /** Above the opponent's head. */
  head: Point | null;
  deck: Point | null;
  pileHuman: Point | null;
  pileCpu: Point | null;
  /** Of the canvas they are in, so that nobody has to ask the page for it in every frame. */
  size: { width: number; height: number };
}

type Listener<T> = (value: T) => void;

/** How fast the opponent moves; "instant" still has to be a movement. */
const playbackRate = (speed: AnimationSpeed) => 1 / Math.max(0.2, SPEED_MULTIPLIER[speed]);

/**
 * How long an engine without a view is kept before its memory is released:
 * after a match, made ready on the start screen, and after the player has
 * turned to the classic table there.
 */
const LINGER_MS = { left: 30_000, prepared: 180_000, dismissed: 5000 };
/** Without a view the scene is drawn once, to have it warm: this share of the window will do, and is quick. */
const UNSEEN_SIZE = 1 / 4;

/** How long a finished scene waits for the opponent's voice, so that the greeting is not murmured. */
const VOICE_MS = 2000;

class Emitter<T> {
  private readonly listeners = new Set<Listener<T>>();
  on(fn: Listener<T>): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit(value: T): void {
    this.listeners.forEach((fn) => fn(value));
  }
}

export class TableEngine {
  private readonly stage: Stage;
  private table: TableObject | null = null;
  /** What lies on it, or will as soon as it is ready. */
  private cloth: ClothId | null = null;
  private venue: Venue | null = null;
  private leaveVenue: (() => void) | null = null;
  /** The scene with the light that falls on everything: known long before the place is there. */
  private light: Promise<Scene> = new Promise(() => {});
  private character: Character | null = null;
  private cards: CardTable | null = null;
  /**
   * The tier that place, table and opponent were made for: what it says about their
   * geometry and their light stays when another one is chosen in the middle of a match.
   * Null: nothing there is of any use.
   */
  private madeFor: QualityLevel | null = null;
  /** The player had chosen that tier: nobody has asked what the device can do. */
  private byHand = false;
  private readonly speaker = new Speaker();
  private readonly player = new Attendance(() => this.container);
  private readonly director: Director;
  private readonly effects = new Effects();
  private readonly sounds = new CardSounds();
  private readonly music = new Music(() => this.speaker.ready);
  private measuring: Measuring | null = null;

  private options: EngineOptions | null = null;
  private actions: TableActions = {};
  private snapshot: TableSnapshot | null = null;
  private shown: TableSnapshot | null = null;
  private live = false;
  private disposed = false;
  /**
   * Resolves when the scene that was asked for last is up. Scene changes are
   * queued behind it: a new opponent waits for the one still loading. If one
   * fails, the scene is incomplete, so all that follow fail as well: whoever
   * waits has to let go of the engine.
   */
  private ready: Promise<void> = Promise.resolve();
  /** Scene changes that have been asked for and are not done. */
  private pending = 0;
  /** Who is being sculpted. */
  private making: PersonaId | null = null;

  private readonly progress = new Emitter<number>();
  private readonly labels = new Emitter<TableLabels>();
  private readonly speech = new Emitter<SpeechLine | null>();
  private progressValue = 0;

  private container: HTMLElement | null = null;
  private lingerTimer = 0;
  private fade = 0;
  private fadeTarget = 0;

  private readonly pointer = new Vector2();
  private readonly raycaster = new Raycaster();
  private readonly attention = new Vector3();
  private readonly scratch = new Vector3();
  private pressedOpponent = false;
  private lastLabels = '';
  private pileLabel: Size2D | null = null;

  constructor() {
    this.stage = new Stage();
    this.stage.setFade(0);
    this.stage.measure(false);
    this.stage.scene.add(this.effects.object);
    this.effects.sounds = this.sounds;
    this.speaker.onVoice = (speaking) => this.music.giveWay(speaking);
    this.stage.onQuality((shadows, hair, sparse) => {
      this.venue?.setQuality(this.shadowsFor(shadows));
      this.effects.setQuality(shadows);
      this.character?.setQuality?.(hair);
      this.effects.sparse = sparse;
    });
    this.stage.onResize(() => {
      this.effects.setViewHeight(this.stage.drawnSize.height);
      this.venue?.frame(this.stage.viewAtRest());
    });
    this.director = new Director({
      stage: this.stage, effects: this.effects, speaker: this.speaker, player: this.player, say: (line) => this.speech.emit(line),
    });
    this.stage.onFrame((dt, time) => this.frame(dt, time));
    const canvas = this.stage.canvas;
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('webglcontextlost', () => this.dropIfUnseen());
    if (asksToMeasure) void this.offerMeasuring();
  }

  /** For testers (?stats=2): nobody else loads that file. */
  private async offerMeasuring(): Promise<void> {
    const { Measuring } = await import('./stage/Measuring');
    if (this.disposed) return;
    const { stage, effects } = this;
    this.measuring = new Measuring({
      stage, effects,
      parts: () => ({ figure: this.character?.object, place: this.venue?.object, table: this.table?.object, cards: this.cards?.object }),
    });
  }

  get canvas(): HTMLCanvasElement {
    return this.stage.canvas;
  }

  // -- view -------------------------------------------------------------------

  /** Put the canvas into `container` and run. The returned function takes it out again. */
  attach(container: HTMLElement): () => void {
    window.clearTimeout(this.lingerTimer);
    this.container = container;
    this.listen();
    // What went on without a view is no news: the opponent takes it as it is
    this.shown = null;
    // The scene may be there already: it comes up out of the dark all the same
    this.fade = 0;
    this.stage.setFade(0);
    container.appendChild(this.stage.canvas);
    const fit = () => this.stage.resize(container.clientWidth, container.clientHeight);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    const visibility = () => {
      this.listen();
      if (!document.hidden) return this.stage.start();
      this.stage.stop();
      // Otherwise the line goes on unseen, or its rest is heard after the return (iOS)
      this.director.hush();
    };
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      // Another view may have taken the canvas over already
      if (this.container !== container) return;
      this.container = null;
      this.listen();
      this.stage.stop();
      this.director.hush();
      this.cards?.cancelPointer();
      this.stage.canvas.remove();
      this.measuring?.hide();
      // Nobody plays that game here any more: a scene that is ready only now must not perform it
      this.snapshot = null;
      this.linger(LINGER_MS.left);
    };
  }

  private get isAuto(): boolean {
    return this.options?.quality === 'auto';
  }

  private linger(ms: number): void {
    window.clearTimeout(this.lingerTimer);
    this.lingerTimer = window.setTimeout(() => releaseEngine(this), ms);
  }

  /** Make the scene ready before there is a view, and keep it for a while. A view that comes up finds it with configure(). */
  prepare(options: EngineOptions): Promise<void> {
    // There is one after all, and it knows better
    if (this.container) return this.ready;
    this.linger(LINGER_MS.prepared);
    // The same picture as in the view, only smaller: what is outside of it would not be warm
    this.stage.resize(window.innerWidth * UNSEEN_SIZE, window.innerHeight * UNSEEN_SIZE);
    return this.configure(options);
  }

  /**
   * The classic table has been chosen: what is not finished stops. A finished
   * scene goes soon, but in the middle of a match (`inMatch`) as late as after
   * one: the player may well turn back to it.
   */
  dismiss(inMatch: boolean): void {
    if (this.container) return;
    if (!this.isUp) releaseEngine(this);
    else if (!inMatch) this.linger(LINGER_MS.dismissed);
  }

  /** Nobody looks, and the scene was made for another tier: opponent and place would keep their geometry and their light. Or nobody has asked yet if it was the right one. */
  isOutdated({ quality }: EngineOptions): boolean {
    if (this.container || this.options === null) return false;
    return levelFor(quality) !== (this.madeFor ?? this.stage.quality) || (this.byHand && quality === 'auto' && isInDoubt());
  }

  /** The scene that was asked for last is there, now and not only in a moment. */
  get isUp(): boolean {
    return this.live && this.pending === 0;
  }

  setActions(actions: TableActions): void {
    this.actions = actions;
    this.cards?.setActions(actions);
  }

  /** Resolves when the scene is as asked for, at once if it is already. */
  configure(next: EngineOptions): Promise<void> {
    const prev = this.options;
    this.options = next;
    this.director.language = next.language;
    this.director.sound = next.soundEnabled;
    // At once: the voice is on its way while the opponent is being made
    this.speaker.cast({
      persona: next.opponent, language: next.language, venue: this.venueFor(next), voice: next.soundEnabled ? next.voice : 'off',
    });
    this.sounds.configure({ on: next.soundEnabled, venue: this.venueFor(next), cloth: this.clothFor(next) });
    this.music.configure({ on: next.soundEnabled && next.music, persona: next.opponent, venue: this.venueFor(next) });
    const calm = next.calm ?? false;
    this.director.calm = calm;
    this.stage.calm = calm;
    if (calm) this.stage.setParallax(0, 0);
    const multiplier = SPEED_MULTIPLIER[next.speed];
    this.director.duration = multiplier;
    this.character?.setSpeed(playbackRate(next.speed));
    this.cards?.setSpeed(multiplier);
    this.cards?.setDeck(next.deck);
    if (next.quality !== prev?.quality) this.stage.choose(next.quality);
    if (!prev) this.enqueue(() => this.build());
    else if (next.opponent !== prev.opponent || next.venue !== prev.venue) {
      // At once: the view that comes up now would show the scene before it as done
      this.setProgress(0);
      if (this.making !== next.opponent) this.stopSeating();
      this.enqueue(() => this.recast());
    } else if (this.isCast()) {
      // Before the eyes of the player at once; a view that is only coming up waits for it
      if (this.container) this.changeCloth();
      else if (this.clothFor(next) !== this.cloth || next.deck !== prev.deck) {
        this.setProgress(0);
        this.enqueue(() => this.relay());
      }
    }
    return this.ready;
  }

  update(snapshot: TableSnapshot): void {
    this.snapshot = snapshot;
    if (this.live) this.show(snapshot);
  }

  /** A summary lies over the table, in a wide window on its right side: the opponent moves over. */
  setCovered(covered: boolean): void {
    this.stage.moveAside(covered);
  }

  pokeOpponent(): void {
    this.director.poke();
  }

  /** Keyboard focus on a card has the same effect as the pointer over it. */
  setHover(cardId: string | null): void {
    this.cards?.setHover(cardId);
  }

  onProgress(fn: Listener<number>): () => void {
    fn(this.progressValue);
    return this.progress.on(fn);
  }

  onLabels(fn: Listener<TableLabels>): () => void {
    this.lastLabels = '';
    return this.labels.on(fn);
  }

  /** How large the label of the player's pile is: it has to find room between the cards. */
  setPileLabel(size: Size2D): void {
    this.pileLabel = size;
    if (this.cards) this.cards.pileLabel = size;
  }

  onSpeech(fn: Listener<SpeechLine | null>): () => void {
    return this.speech.on(fn);
  }

  // -- building -----------------------------------------------------------------

  private enqueue(job: () => Promise<void>): void {
    this.pending++;
    this.ready = this.ready.then(job).then(() => {
      this.pending--;
      if (this.isUp) keepSculptures();
    });
    this.ready.catch((error: unknown) => {
      if (this.disposed) return;
      console.error('3D table:', error);
      this.dropIfUnseen();
    });
  }

  /** Broken while no view is attached: the next one shall not get this engine. */
  private dropIfUnseen(): void {
    if (!this.container) releaseEngine(this);
  }

  private setProgress(value: number): void {
    this.progressValue = value;
    this.progress.emit(value);
  }

  /** Down: the picture goes dark and the game is not followed while the scene changes. */
  private setLive(live: boolean): void {
    this.live = live;
    this.listen();
    this.fadeTarget = live ? 1 : 0;
    this.stage.measure(live);
    if (live && this.snapshot) this.show(this.snapshot);
  }

  /** Cards and music are heard while there is a picture of the table. In the dark, and without a view, the game makes its own sounds. */
  private listen(): void {
    const presence = !this.container || !this.live ? 'away' : document.hidden ? 'hidden' : 'seen';
    this.sounds.show(presence);
    this.music.show(presence);
  }

  private async build(): Promise<void> {
    this.setProgress(0.05);
    void this.stage.preparePasses();
    await this.furnish();
  }

  /** Another opponent sits down (watch mode, a new game against someone else). */
  private async recast(): Promise<void> {
    // Back before anyone else came: cloth and cards may be others by now
    if (this.isCast()) return this.relay();
    this.setLive(false);
    await new Promise((resolve) => window.setTimeout(resolve, 260));
    if (!this.disposed) await this.furnish();
  }

  /** Everything as it was asked for last, and up with the picture. */
  private async furnish(): Promise<void> {
    await this.cast();
    if (this.disposed) return;
    // The player may have chosen another one in the meantime
    await this.cards!.setDeck(this.options!.deck);
    if (this.disposed) return;
    await this.stage.warmUp();
    await this.findVoice();
    this.open();
  }

  /** A scene never fails for want of a voice, and does not wait long for it either. */
  private async findVoice(): Promise<void> {
    // Someone else has been asked for meanwhile: this scene is not going to open
    if (this.disposed || !this.isCast()) return;
    let timer = 0;
    await Promise.race([this.speaker.ready, new Promise<void>((resolve) => (timer = window.setTimeout(resolve, VOICE_MS)))]);
    window.clearTimeout(timer);
    if (!this.disposed) this.speaker.furnish();
  }

  /** Another cloth or other cards for the next match, chosen while nobody looked. */
  private async relay(): Promise<void> {
    this.setLive(false);
    await this.layTable();
    if (this.disposed) return;
    await this.cards!.setDeck(this.options!.deck);
    if (this.disposed) return;
    await this.stage.warmUp();
    this.open();
  }

  /** Up with the picture, unless someone else has been asked for meanwhile: the next job sees to that. */
  private open(): void {
    if (!this.isCast()) return;
    this.setProgress(1);
    if (!this.live) this.setLive(true);
  }

  /** Whether there is a table, with the opponent and the place asked for last. */
  private isCast(): boolean {
    const options = this.options!;
    return this.table !== null && this.character?.id === options.opponent && this.venue?.id === this.venueFor(options);
  }

  private venueFor(options: EngineOptions): VenueId {
    return options.venue ?? PERSONAS[options.opponent].venue;
  }

  private clothFor(options: EngineOptions): ClothId {
    return clothIn(this.venueFor(options), options.tableCloth);
  }

  /** The table with the cloth asked for last, made while nobody looks. */
  private async layTable(): Promise<void> {
    // Another cloth may be chosen in the meantime
    while (this.clothFor(this.options!) !== this.cloth) {
      const cloth = this.clothFor(this.options!);
      this.table?.dispose();
      this.table = null;
      const table = await createTable({
        quality: this.madeFor!, cloth, renderer: this.stage.renderer, prepare: (object) => this.startPrograms(object),
      });
      if (this.disposed) return table.dispose();
      this.table = table;
      this.cloth = cloth;
      this.stage.scene.add(table.object);
    }
  }

  /** In mid-game: the old cloth stays on the table until the new one is ready. */
  private changeCloth(): void {
    const cloth = this.clothFor(this.options!);
    if (cloth === this.cloth) return;
    this.cloth = cloth;
    const table = this.table!;
    table.setCloth(cloth).catch((error: unknown) => {
      console.error('3D table:', error);
      // The next change of any option tries again
      if (this.table === table) this.cloth = null;
    });
  }

  private async cast(from = 0.15): Promise<void> {
    const options = this.options!;
    const id = options.opponent;
    const accent = new Color(PERSONAS[id].accent);
    const venueId = this.venueFor(options);
    this.takeLevel();
    // The opponent is sculpted in workers while the venue is being photographed
    const jobs: Array<Promise<void>> = [], around = [this.layTable(), this.cards!.ready, this.effects.ready];
    if (this.venue?.id === venueId) this.venue.setAccent(accent);
    else {
      jobs.push(this.openVenue(venueId, accent));
      around.push(jobs[0]);
    }
    if (this.character?.id !== id) jobs.push(this.seat(id));
    // Only what has to be made counts: a place that stays is no progress
    let done = 0;
    this.setProgress(from);
    const [misjudged] = await Promise.all([
      // He takes the longest, and may be made for nothing: so nobody waits for him with that
      Promise.all(around).then(() => this.isMisjudged()),
      ...jobs.map((job) => job.then(() => {
        if (this.madeFor) this.setProgress(from + ((0.9 - from) * ++done) / jobs.length);
      })),
    ]);
    if (this.disposed) return;
    if (misjudged) return this.cast(this.progressValue);
    // The cloth may have been changed while the rest was made
    await this.layTable();
    if (this.disposed) return;
    this.director.setCast(id, this.character, this.venue);
  }

  /** Asks the chip, on a device that nobody knows, what it makes of all that is there already. If that is for the wrong level, it was for nothing. */
  private async isMisjudged(): Promise<boolean> {
    if (this.disposed || !this.isAuto || !isInDoubt()) return false;
    // It has been asked at an earlier visit: nobody shall have to wait for the answer
    if (this.container && known()) return false;
    await this.stage.examine(() => this.character?.object);
    if (this.disposed || !this.isAuto || levelFor('auto') === this.madeFor) return false;
    this.stage.choose('auto');
    this.madeFor = null;
    this.stopSeating();
    return true;
  }

  /** If the tier is another one than when the scene was made, nothing of it stays. */
  private takeLevel(): void {
    const { quality } = this.stage;
    if (this.madeFor === quality) return;
    this.byHand = !this.isAuto;
    this.removeVenue();
    this.removeCharacter();
    this.table?.dispose();
    this.table = this.cloth = null;
    this.madeFor = quality;
    this.stage.light = QUALITY[quality].light;
    this.takeCards();
  }

  private takeCards(): void {
    const { stage, options, cards: before } = this;
    if (before) {
      stage.scene.remove(before.object);
      before.dispose();
      // The new ones know nothing of the game yet
      this.shown = null;
    }
    const cards = this.cards = new CardTable({
      stage, deck: options!.deck, manner: (snapshot) => this.director.mannerFor(snapshot), sounds: this.sounds,
      felt: () => feel('card'),
    });
    cards.setActions(this.actions);
    cards.setSpeed(SPEED_MULTIPLIER[options!.speed]);
    if (this.pileLabel) cards.pileLabel = this.pileLabel;
    stage.scene.add(cards.object);
    this.director.table = cards;
    this.effects.cards = cards;
  }

  /** With less than the full light the shadow map is read in few places, and one larger than it was made for would show steps. */
  private shadowsFor(level: QualityLevel): QualityLevel {
    return this.stage.light === 'full' ? level : this.madeFor ?? level;
  }

  /** Resolves when what is going to be in the scene can be drawn in its light without waiting. */
  private async startPrograms(object: Object3D): Promise<void> {
    await this.stage.prepare(object, await this.light);
  }

  private async openVenue(id: VenueId, accent: Color): Promise<void> {
    this.removeVenue();
    let lit!: (scene: Scene) => void;
    this.light = new Promise((resolve) => (lit = resolve));
    // Cards, effects, and whoever and whatever stays
    void this.startPrograms(this.stage.scene);
    const venue = await createVenue(id, { renderer: this.stage.renderer, quality: this.madeFor!, accent, lit });
    if (this.disposed) return venue.dispose();
    // The tier may have changed in the meantime
    venue.setQuality(this.shadowsFor(this.stage.quality));
    venue.frame(this.stage.viewAtRest());
    this.venue = venue;
    this.leaveVenue = venue.enter(this.stage.scene);
    this.stage.scene.add(venue.object);
    this.light = Promise.resolve(this.stage.scene);
  }

  private async seat(id: PersonaId): Promise<void> {
    this.removeCharacter();
    this.making = id;
    startSculpting();
    let character: Character;
    try {
      character = await createCharacter(id, { quality: this.madeFor!, speed: playbackRate(this.options!.speed) });
    } catch (error) {
      // Stopped for someone else (configure): the next job makes that one
      if (!this.making) return;
      throw error;
    }
    this.making = null;
    if (this.disposed) return character.dispose();
    // The setting may have changed in the meantime
    character.setSpeed(playbackRate(this.options!.speed));
    this.character = character;
    character.object.position.set(OPPONENT_SEAT.x, OPPONENT_SEAT.y, OPPONENT_SEAT.z);
    outlined(character.object);
    this.stage.scene.add(character.object);
    void this.startPrograms(character.object);
    this.cards!.setOpponent(character);
  }

  /** Whoever comes next need not wait for somebody nobody is going to see. */
  private stopSeating(): void {
    if (!this.making) return;
    this.making = null;
    stopSculpting();
  }

  private removeVenue(): void {
    if (!this.venue) return;
    this.leaveVenue?.();
    this.leaveVenue = null;
    this.stage.scene.remove(this.venue.object);
    this.venue.dispose();
    this.venue = null;
  }

  private removeCharacter(): void {
    if (!this.character) return;
    this.cards?.setOpponent(null);
    this.stage.scene.remove(this.character.object);
    this.character.dispose();
    this.character = null;
  }

  // -- running ------------------------------------------------------------------

  private show(snapshot: TableSnapshot): void {
    if (snapshot === this.shown) return;
    const first = !this.shown;
    const events = diffSnapshots(this.shown, snapshot);
    this.shown = snapshot;
    this.cards?.update(snapshot, document.hidden);
    // Hidden: nobody watches and time stands still, a performance would pile up until the return.
    // At first sight: what an abandoned match left to be performed is over.
    if (document.hidden || first) this.director.catchUp(snapshot);
    if (!document.hidden && (!first || snapshot.phase === 'dealing')) this.director.observe(snapshot, events);
  }

  private frame(dt: number, time: number): void {
    if (this.fade !== this.fadeTarget) {
      const step = dt / 0.55;
      this.fade += Math.max(-step * 2.2, Math.min(step, this.fadeTarget - this.fade));
      this.stage.setFade(this.fade);
    }
    this.venue?.update(dt, time);
    if (this.live) this.director.tick(dt);
    this.character?.update(dt, time);
    if (this.cards) {
      this.cards.tick(dt, time);
      this.table?.setDropGlow(this.cards.dropGlow);
      this.followDrag();
    }
    this.table?.update(dt);
    this.effects.tick(dt);
    this.stage.moment = momentOf(this.snapshot, this.cards?.isStill ?? false, this.effects.isBusy);
    this.emitLabels();
  }

  /** The opponent watches the card the player drags about. */
  private followDrag(): void {
    if (!this.cards?.isDragging) {
      this.director.attention = null;
      return;
    }
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const { origin, direction } = this.raycaster.ray;
    const reach = direction.y < -0.01 ? (1 - origin.y) / direction.y : 12;
    this.director.attention = this.attention.copy(direction).multiplyScalar(Math.min(reach, 16)).add(origin);
  }

  private emitLabels(): void {
    if (!this.cards || !this.live) return;
    const points = this.cards.getLabelPoints();
    const head = this.character ? this.character.headAnchor.getWorldPosition(this.scratch) : null;
    const next = {
      head: head && this.stage.toScreen(head),
      deck: points.deck && this.stage.toScreen(points.deck),
      pileHuman: points.pileHuman && this.stage.toScreen(points.pileHuman),
      pileCpu: points.pileCpu && this.stage.toScreen(points.pileCpu),
    };
    // Whole pixels: the camera's slight sway must not restyle the page every frame
    const size = this.stage.size;
    const key = Object.values(next).map((p: Point | null) => (p ? `${Math.round(p.x)},${Math.round(p.y)}` : '-')).join(' ') + ` ${size.width},${size.height}`;
    if (key === this.lastLabels) return;
    this.lastLabels = key;
    this.labels.emit({ ...next, size });
  }

  // -- pointer ------------------------------------------------------------------

  private toPointer(event: PointerEvent): void {
    const rect = this.stage.canvas.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  /** Whether the pointer is on the opponent's head or chest. */
  private overOpponent(): boolean {
    if (!this.character) return false;
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const head = this.character.headAnchor.getWorldPosition(this.scratch);
    head.y -= 1.6;
    return this.raycaster.ray.distanceSqToPoint(head) < 1.7 * 1.7;
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.toPointer(event);
    if (event.pointerType === 'mouse' && !this.director.calm) this.stage.setParallax(this.pointer.x, this.pointer.y);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.toPointer(event);
    this.pressedOpponent = this.overOpponent();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.toPointer(event);
    if (this.pressedOpponent && !this.cards?.isDragging && this.overOpponent()) this.pokeOpponent();
    this.pressedOpponent = false;
  };

  // -- end ----------------------------------------------------------------------

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.clearTimeout(this.lingerTimer);
    stopSculpting();
    this.stage.stop();
    this.measuring?.dispose();
    this.speaker.dispose();
    this.player.dispose();
    this.sounds.dispose();
    this.music.dispose();
    this.removeCharacter();
    this.removeVenue();
    this.cards?.dispose();
    this.table?.dispose();
    this.effects.dispose();
    this.stage.dispose();
  }
}

let shared: TableEngine | null = null;

/** The page's engine, created on first use. A new one, too, if nobody looks at that and its scene was made for another tier than `options` ask for. */
export function acquireTableEngine(options?: EngineOptions): TableEngine {
  if (options && shared?.isOutdated(options)) releaseEngine(shared);
  shared ??= new TableEngine();
  return shared;
}

/** Make the page's engine ready for a match that has not begun. Fails like a scene does: the engine is gone then. */
export async function prepareTable(options: EngineOptions): Promise<void> {
  await acquireTableEngine(options).prepare(options);
}

/** The player has chosen the classic table. */
export function dismissTable(inMatch: boolean): void {
  shared?.dismiss(inMatch);
}

/** Drop an engine: nobody looks at it any more, or its graphics context is lost. */
export function releaseEngine(engine: TableEngine): void {
  if (shared === engine) shared = null;
  engine.dispose();
}
