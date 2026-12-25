// The 3D table as one object: stage, venue, table, cards, opponent and
// director. The React side (ui/useEngine.ts) attaches its canvas and feeds it
// snapshots. One engine per page: building the scene takes a moment, so it
// survives the summary screens between rounds, and goes away by itself a
// little after the last view has left.

import { Color, Raycaster, Vector2, Vector3 } from 'three';
import {
  clothIn, type AnimationSpeed, type ClothId, type DeckType, type PersonaId, type QualitySetting, type TableActions,
  type TableCloth, type TableSnapshot, type VenueId,
} from './contract';
import { SPEED_MULTIPLIER } from '../hooks/useSettings';
import { CardTable } from './cards/CardTable';
import { createCharacter } from './characters';
import type { Character } from './characters/Character';
import { Director, type SpeechLine } from './director/Director';
import { Effects } from './effects/Effects';
import { diffSnapshots } from './director/events';
import type { Language } from './director/lines';
import { PERSONAS } from './director/personas';
import { OPPONENT_SEAT } from './space';
import { Stage } from './stage/Stage';
import { createTable, createVenue } from './venues';
import type { TableObject, Venue } from './venues/Venue';

export interface EngineOptions {
  opponent: PersonaId;
  deck: DeckType;
  tableCloth: TableCloth;
  speed: AnimationSpeed;
  quality: QualitySetting;
  soundEnabled: boolean;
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
}

type Listener<T> = (value: T) => void;

/** How fast the opponent moves; "instant" still has to be a movement. */
const playbackRate = (speed: AnimationSpeed) => 1 / Math.max(0.2, SPEED_MULTIPLIER[speed]);

/** How long an engine without a view is kept before its memory is released. */
const LINGER_MS = 30_000;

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
  private character: Character | null = null;
  private cards: CardTable | null = null;
  private readonly director: Director;
  private readonly effects = new Effects();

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

  constructor() {
    this.stage = new Stage();
    this.stage.setFade(0);
    this.stage.measure(false);
    this.stage.scene.add(this.effects.object);
    this.stage.onQuality((level) => this.venue?.setQuality(level));
    this.stage.onResize(() => this.effects.setViewHeight(this.stage.canvas.height));
    this.director = new Director({ stage: this.stage, effects: this.effects, say: (line) => this.speech.emit(line) });
    this.stage.onFrame((dt, time) => this.frame(dt, time));
    const canvas = this.stage.canvas;
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('webglcontextlost', () => this.dropIfUnseen());
  }

  get canvas(): HTMLCanvasElement {
    return this.stage.canvas;
  }

  // -- view -------------------------------------------------------------------

  /** Put the canvas into `container` and run. The returned function takes it out again. */
  attach(container: HTMLElement): () => void {
    window.clearTimeout(this.lingerTimer);
    this.container = container;
    // What went on without a view is no news: the opponent takes it as it is
    this.shown = null;
    container.appendChild(this.stage.canvas);
    const fit = () => this.stage.resize(container.clientWidth, container.clientHeight);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    const visibility = () => (document.hidden ? this.stage.stop() : this.stage.start());
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      // Another view may have taken the canvas over already
      if (this.container !== container) return;
      this.container = null;
      this.stage.stop();
      this.cards?.cancelPointer();
      this.stage.canvas.remove();
      this.lingerTimer = window.setTimeout(() => releaseEngine(this), LINGER_MS);
    };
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
      this.enqueue(() => this.recast());
    } else if (this.isCast() && this.clothFor(next) !== this.cloth) {
      // Before the eyes of the player at once; a view that is only coming up waits for it
      if (this.container) this.changeCloth();
      else {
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

  onSpeech(fn: Listener<SpeechLine | null>): () => void {
    return this.speech.on(fn);
  }

  // -- building -----------------------------------------------------------------

  private enqueue(job: () => Promise<void>): void {
    this.ready = this.ready.then(job);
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
    this.fadeTarget = live ? 1 : 0;
    this.stage.measure(live);
    if (live && this.snapshot) this.show(this.snapshot);
  }

  private async build(): Promise<void> {
    this.setProgress(0.05);
    await this.layTable();
    if (this.disposed) return;
    // The settings may have changed in the meantime; cast() sees to the cloth
    const options = this.options!;
    this.cards = new CardTable({ stage: this.stage, deck: options.deck, manner: (snapshot) => this.director.mannerFor(snapshot) });
    this.cards.setActions(this.actions);
    this.cards.setSpeed(SPEED_MULTIPLIER[options.speed]);
    this.stage.scene.add(this.cards.object);
    this.director.table = this.cards;
    this.effects.cards = this.cards;
    await Promise.all([this.cards.ready, this.cast()]);
    if (this.disposed) return;
    await this.stage.warmUp();
    this.open();
  }

  /** Another opponent sits down (watch mode, a new game against someone else). */
  private async recast(): Promise<void> {
    if (this.isCast()) {
      this.changeCloth();
      return this.open();
    }
    this.setLive(false);
    await new Promise((resolve) => window.setTimeout(resolve, 260));
    if (this.disposed) return;
    await this.cast();
    if (this.disposed) return;
    await this.stage.warmUp();
    this.open();
  }

  /** Another cloth for the next match, chosen while nobody looked. */
  private async relay(): Promise<void> {
    this.setLive(false);
    await this.layTable();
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
      const table = await createTable({ quality: this.stage.quality, cloth, renderer: this.stage.renderer });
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

  private async cast(): Promise<void> {
    const options = this.options!;
    const id = options.opponent;
    const accent = new Color(PERSONAS[id].accent);
    const venueId = this.venueFor(options);
    // The opponent is sculpted in workers while the venue is being photographed
    const jobs: Array<Promise<void>> = [];
    if (this.venue?.id === venueId) this.venue.setAccent(accent);
    else jobs.push(this.openVenue(venueId, accent));
    if (this.character?.id !== id) jobs.push(this.seat(id));
    // Only what has to be made counts: a place that stays is no progress
    let done = 0;
    this.setProgress(0.15);
    await Promise.all([this.layTable(), ...jobs.map((job) => job.then(() => this.setProgress(0.15 + (0.75 * ++done) / jobs.length)))]);
    if (this.disposed) return;
    // The cloth may have been changed while the rest was made
    await this.layTable();
    if (this.disposed) return;
    this.director.setCast(id, this.character, this.venue);
  }

  private async openVenue(id: VenueId, accent: Color): Promise<void> {
    this.removeVenue();
    const venue = await createVenue(id, { renderer: this.stage.renderer, quality: this.stage.quality, accent });
    if (this.disposed) return venue.dispose();
    // The tier may have changed in the meantime
    venue.setQuality(this.stage.quality);
    this.venue = venue;
    this.leaveVenue = venue.enter(this.stage.scene);
    this.stage.scene.add(venue.object);
  }

  private async seat(id: PersonaId): Promise<void> {
    this.removeCharacter();
    const character = await createCharacter(id, { quality: this.stage.quality, speed: playbackRate(this.options!.speed) });
    if (this.disposed) return character.dispose();
    // The setting may have changed in the meantime
    character.setSpeed(playbackRate(this.options!.speed));
    this.character = character;
    character.object.position.set(OPPONENT_SEAT.x, OPPONENT_SEAT.y, OPPONENT_SEAT.z);
    this.stage.scene.add(character.object);
    this.cards!.setOpponent(character);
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
    const joined = !this.shown && snapshot.phase !== 'dealing';
    const events = diffSnapshots(this.shown, snapshot);
    this.shown = snapshot;
    this.cards?.update(snapshot, document.hidden);
    // Nobody watches and time stands still: a performance would pile up until the return
    if (document.hidden || joined) this.director.catchUp(snapshot);
    else this.director.observe(snapshot, events);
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
    const next: TableLabels = {
      head: head && this.stage.toScreen(head),
      deck: points.deck && this.stage.toScreen(points.deck),
      pileHuman: points.pileHuman && this.stage.toScreen(points.pileHuman),
      pileCpu: points.pileCpu && this.stage.toScreen(points.pileCpu),
    };
    // Whole pixels: the camera's slight sway must not restyle the page every frame
    const key = Object.values(next).map((p: Point | null) => (p ? `${Math.round(p.x)},${Math.round(p.y)}` : '-')).join(' ');
    if (key === this.lastLabels) return;
    this.lastLabels = key;
    this.labels.emit(next);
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
    this.stage.stop();
    this.removeCharacter();
    this.removeVenue();
    this.cards?.dispose();
    this.table?.dispose();
    this.effects.dispose();
    this.stage.dispose();
  }
}

let shared: TableEngine | null = null;

/** The page's engine, created on first use. */
export function acquireTableEngine(): TableEngine {
  shared ??= new TableEngine();
  return shared;
}

/** Drop an engine: nobody looks at it any more, or its graphics context is lost. */
export function releaseEngine(engine: TableEngine): void {
  if (shared === engine) shared = null;
  engine.dispose();
}
