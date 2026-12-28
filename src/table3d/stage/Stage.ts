// Renderer, camera, post-processing and the frame loop.

import {
  Color,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three';
import type { QualityLevel, QualitySetting } from '../contract';
import { fullLight, simplerLight } from '../venues/simplerLight';
import { examine, meet } from './aptitude';
import { chipOf } from './chip';
import { framingFor } from './framing';
import { Governor } from './Governor';
import type { Moment } from './moment';
import { Pacer } from './Pacer';
import { Picture, type PixelSize } from './Picture';
import { drawables, prepare, programsReady, rehearse, unveiled } from './programs';
import { hairLevel, levelFor, NOTHING, pixelRatios, QUALITY, type HairLevel, type Saving } from './quality';
import { Readout } from './Readout';

export type FrameCallback = (dt: number, time: number) => void;
/** The tier of the place's shadows, and of the opponent's hair; `sparse`: with half of the gold dust. */
export type QualityListener = (shadows: QualityLevel, hair: HairLevel, sparse: boolean) => void;

/** Pixels of the screen for one of the page's. */
const screenRatio = () => globalThis.devicePixelRatio || 1;

/** How far the picture moves to the left to make room beside it, in a window wider than high: share of the width, and seconds. */
const ASIDE = { share: 0.24, sec: 0.9 };

/**
 * Seconds that things move on at once: more, and springs overshoot. On a device
 * with fewer than 20 pictures a second they move on several times for a picture,
 * so that all keeps its speed; what takes longer than that is a hitch, or a
 * return from the background, and nothing shall jump.
 */
const MOVE = { atOnce: 0.05, most: 0.1 };

/** How many things are drawn ahead with one picture (tryOut). */
const TRIED_AT_ONCE = 4;

export interface StageOptions {
  quality?: QualitySetting;
  /** Lab and tests: no animation loop, frames are drawn with step(). */
  manual?: boolean;
}

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(37, 1, 0.3, 120);
  readonly canvas: HTMLCanvasElement;
  quality: QualityLevel;
  /**
   * What is made ready from now on is lit with less work (venues/simplerLight.ts).
   * `quality` may change in the middle of a match; this may not, or things would lie
   * side by side in two kinds of light. So whoever makes them says it.
   */
  simpleLight: boolean;
  /** The camera does not sway by itself (prefers-reduced-motion). */
  calm = false;
  /** What goes on at the table (moment.ts). */
  moment: Moment = 'still';

  private readonly picture: Picture;
  private readonly readout: Readout | null;
  private readonly callbacks = new Set<FrameCallback>();
  private readonly resizeListeners = new Set<(width: number, height: number) => void>();
  private readonly qualityListeners = new Set<QualityListener>();
  private readonly pacer = new Pacer();
  private governor: Governor | null;
  private measuring = true;
  private raf = 0;
  private last = 0;
  private running = false;
  private readonly manual: boolean;
  private width = 1;
  private height = 1;
  /** What is done without on this device. */
  savings: Saving = NOTHING;
  private drawn: PixelSize = { width: 1, height: 1 };
  /** The screen's ratio that the canvas was made for. */
  private madeFor = 0;
  /** The canvas is black, as a new one is. */
  private dark = true;
  /** So many times over each picture is drawn (Governor), and what is still due of that. */
  private strained = 1;
  private due = 0;
  /** What may never have been drawn into a target like this one. */
  private untried: Object3D[] = [];
  time = 0;

  // Camera: a base pose from the framing, plus small eased offsets.
  private readonly basePosition = new Vector3();
  private readonly baseTarget = new Vector3();
  private readonly offsetPosition = new Vector3();
  private readonly offsetTarget = new Vector3();
  private readonly wantedOffsetPosition = new Vector3();
  private readonly wantedOffsetTarget = new Vector3();
  private readonly parallax = new Vector2();
  private readonly wantedParallax = new Vector2();
  private readonly lookTarget = new Vector3();
  /** 0..1: how much of the way aside the picture has gone, and shall go. */
  private aside = 0;
  private wantedAside = 0;
  private offsetRate = 2.4;
  private offsetShare = 1;

  constructor(options: StageOptions = {}) {
    this.manual = options.manual ?? false;
    this.renderer = new WebGLRenderer({
      antialias: false, // Picture's multisampled target does it
      depth: false, // and has the depth: the canvas only gets the finished picture
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    // Asking for errors waits for each program (programs.ts)
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.scene.background = new Color(0x120c0a);
    meet(chipOf(this.renderer));
    const setting = options.quality ?? 'auto';
    this.quality = levelFor(setting);
    this.simpleLight = this.quality === 'low';
    this.governor = this.governorFor(setting);
    this.picture = new Picture(this.renderer, this.scene, this.camera);
    this.picture.configure(QUALITY[this.quality]);
    this.picture.settle();
    this.readout = Readout.asked ? new Readout(this) : null;
  }

  /**
   * The player's setting. A tier chosen by hand keeps what it shows: glow,
   * shadows, hair. Rate, sharpness and gold dust are the device's in any case:
   * without a chip that can do it nobody can choose them.
   */
  choose(setting: QualitySetting): void {
    this.governor = this.governorFor(setting);
    this.strain(1);
    this.setQuality(levelFor(setting), NOTHING);
  }

  /** Off while the scene is built: those frame times say nothing about the device. */
  measure(on: boolean): void {
    this.measuring = on;
    this.pacer.free = false;
    this.strain(1);
    if (!on) return;
    this.governor?.restart();
    // Place and opponent may be new ones, which know only the tier they were made for
    this.tellTiers();
  }

  private governorFor(setting: QualitySetting): Governor | null {
    if (this.manual) return null;
    // The lowest tier has no extras, but a little hair
    const hair = setting === 'auto', extras = hair && QUALITY[levelFor(setting)].bloom;
    return new Governor({
      save: (saving) => this.save(saving),
      pixels: (saving) => this.ratios(saving).drawn ** 2,
      strain: (times) => this.strain(times),
    }, this.pacer, { extras, hair });
  }

  private strain(times: number): void {
    this.strained = times;
    this.due = 0;
  }

  private save(saving: Saving): void {
    const { extras, pixels, hair } = this.savings;
    if (saving.extras !== extras || saving.pixels !== pixels || saving.hair !== hair) return this.setQuality(this.quality, saving);
    // Another rate must not cost a new target
    this.savings = saving;
    this.pacer.most = saving.most;
    this.tellTiers();
  }

  private setQuality(level: QualityLevel, saving: Saving): void {
    this.quality = level;
    this.savings = saving;
    this.pacer.most = saving.most;
    const { samples, bloom, packed } = QUALITY[level];
    const changes = this.picture.configure(saving.extras ? { samples: Math.min(samples, 2), bloom: false, packed } : { samples, bloom, packed });
    if (changes) this.untried = drawables(this.scene);
    this.resize(this.width, this.height);
    this.tellTiers();
  }

  private tellTiers(): void {
    const shadows = this.savings.extras ? 'low' : this.quality, hair = hairLevel(this.quality, this.savings);
    this.qualityListeners.forEach((fn) => fn(shadows, hair, this.savings.sparks));
  }

  /** For what depends on the tier outside the stage: shadows and hair may be those of a lower one. */
  onQuality(fn: QualityListener): () => void {
    this.qualityListeners.add(fn);
    return () => this.qualityListeners.delete(fn);
  }

  // -- size -----------------------------------------------------------------

  resize(width: number, height: number): void {
    if (width < 2 || height < 2) return;
    this.width = width;
    this.height = height;
    this.fitPixels();
    const framing = framingFor(width / height);
    this.camera.aspect = width / height;
    this.camera.fov = framing.fov;
    this.offsetShare = framing.moves;
    this.basePosition.fromArray(framing.position);
    this.baseTarget.fromArray(framing.target);
    this.camera.updateProjectionMatrix();
    this.applyCamera(0);
    this.resizeListeners.forEach((fn) => fn(width, height));
  }

  private ratios(saving = this.savings) {
    return pixelRatios(this.quality, saving, this.width, this.height, screenRatio());
  }

  /** The canvas gets the screen's own pixels, and the scene as many of them as the device can draw. */
  private fitPixels(): void {
    const { drawn, shown } = this.ratios();
    this.madeFor = screenRatio();
    // The place in the page need not be whole CSS pixels wide, and one device pixel more or less would blur all
    const box = this.canvas.getBoundingClientRect();
    const exact = (size: number, there: number) => (Math.abs(size - there) < 1 ? there : size);
    const width = Math.round(exact(this.width, box.width) * shown);
    const height = Math.round(exact(this.height, box.height) * shown);
    this.renderer.setDrawingBufferSize(width, height, 1);
    const scale = drawn / shown;
    this.drawn = scale > 0.99 ? { width, height } : { width: Math.round(width * scale), height: Math.round(height * scale) };
    this.picture.setSize(this.drawn, { width, height });
  }

  /** Pixels with which the scene is drawn; the canvas may have more. */
  get drawnSize(): PixelSize {
    return this.drawn;
  }

  /** For the measuring run (Measuring.ts). */
  drawOtherwise(spec: Parameters<Picture['drawOtherwise']>[0]): () => void {
    return this.picture.drawOtherwise(spec);
  }

  /**
   * Finds out whether the chip can do medium (aptitude.ts): draws what there is as at
   * medium, as large as in the window, wherever the canvas is. Only in the dark:
   * nobody sees that then. `opponent` may come while that goes on, and is left out,
   * or the answer would depend on it.
   */
  async examine(opponent: () => Object3D | undefined): Promise<void> {
    await this.preparePrograms();
    const { picture, renderer } = this, { innerWidth, innerHeight } = window;
    const ratio = pixelRatios('medium', NOTHING, innerWidth, innerHeight, screenRatio()).drawn;
    const size = { width: Math.round(innerWidth * ratio), height: Math.round(innerHeight * ratio) };
    const draw = () => {
      // The first time, and again if a view has come up meanwhile, which has given it another size
      if (this.drawn !== size) {
        this.drawn = size;
        picture.configure(QUALITY.medium);
        picture.settle();
        picture.setSize(size, this.canvas);
      }
      const left = opponent();
      if (left) left.visible = false;
      picture.render(this.time);
      if (left) left.visible = true;
    };
    const isLost = () => renderer.getContext().isContextLost();
    await examine(this.simpleLight ? 'low' : 'medium', draw, () => picture.caughtUp(), () => document.hidden || isLost());
    if (isLost()) return;
    this.setQuality(this.quality, this.savings);
    picture.settle();
    // All of it has been drawn into a target like that one already
    this.untried = [];
  }

  /** The level that the match has shown to be right for this device; null if it has not. */
  get proven(): QualityLevel | null {
    const keepsUp = this.governor?.keepsUp ?? null;
    // There is none below it, and whether there might be more it does not show
    if (keepsUp === null || this.quality === 'low') return null;
    return keepsUp ? this.quality : this.quality === 'high' ? 'medium' : 'low';
  }

  onResize(fn: (width: number, height: number) => void): () => void {
    this.resizeListeners.add(fn);
    return () => this.resizeListeners.delete(fn);
  }

  get size(): { width: number; height: number; aspect: number } {
    return { width: this.width, height: this.height, aspect: this.width / this.height };
  }

  // -- camera ---------------------------------------------------------------

  /**
   * What there is to be seen in a window of this shape: from where the camera
   * rests, and as much wider as the picture can move aside. What is decided once
   * for a window goes by this and not by `camera`, which may be anywhere just
   * then: it moves at the end of a round, and under a summary.
   */
  viewAtRest(): PerspectiveCamera {
    const { width, height, camera: { fov, near, far } } = this;
    const view = new PerspectiveCamera(fov, width / height, near, far);
    view.position.copy(this.basePosition);
    view.lookAt(this.baseTarget);
    if (width > height) view.setViewOffset(width, height, 0, 0, width * (1 + ASIDE.share), height);
    return view;
  }

  /** Ease the camera away from its resting pose (world units); `rate` is how fast (1/s). */
  nudgeCamera(position: [number, number, number], target: [number, number, number] = [0, 0, 0], rate = 2.4): void {
    this.wantedOffsetPosition.fromArray(position);
    this.wantedOffsetTarget.fromArray(target);
    this.offsetRate = rate;
  }

  /** The pointer's place in the window, -1..1 each way: a slight parallax. */
  setParallax(x: number, y: number): void {
    this.wantedParallax.set(x, y);
  }

  /**
   * In a wide window: moves the picture to the left, or back. The camera only
   * looks past the middle, so the window stays full and toScreen() stays right.
   */
  moveAside(on: boolean): void {
    this.wantedAside = on ? 1 : 0;
  }

  private applyCamera(dt: number): void {
    const k = dt > 0 ? 1 - Math.exp(-this.offsetRate * dt) : 0;
    this.offsetPosition.lerp(this.wantedOffsetPosition, k);
    this.offsetTarget.lerp(this.wantedOffsetTarget, k);
    this.parallax.lerp(this.wantedParallax, dt > 0 ? 1 - Math.exp(-3 * dt) : 0);
    const t = this.time;
    const sway = this.calm ? 0 : 0.035;
    this.camera.position
      .copy(this.basePosition)
      .addScaledVector(this.offsetPosition, this.offsetShare);
    this.camera.position.x += this.parallax.x * 0.55 + Math.sin(t * 0.31) * sway;
    this.camera.position.y += this.parallax.y * 0.3 + Math.sin(t * 0.43 + 1) * sway;
    this.lookTarget.copy(this.baseTarget).addScaledVector(this.offsetTarget, this.offsetShare);
    this.camera.lookAt(this.lookTarget);
    this.camera.updateMatrixWorld();
    this.applyAside(dt);
  }

  private applyAside(dt: number): void {
    const step = this.calm ? 1 : dt / ASIDE.sec;
    this.aside += Math.max(-step, Math.min(step, this.wantedAside - this.aside));
    const { width, height, aside } = this;
    if (aside > 0 && width > height) {
      const shift = ASIDE.share * aside * aside * (3 - 2 * aside);
      this.camera.setViewOffset(width, height, shift * width, 0, width, height);
    } else if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
    }
  }

  /** World position to CSS pixels in the canvas; null when behind the camera. */
  toScreen(world: Vector3): { x: number; y: number } | null {
    const v = world.clone().project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (-v.y * 0.5 + 0.5) * this.height };
  }

  // -- frames ---------------------------------------------------------------

  /** 0 = black, 1 = the full picture. */
  setFade(value: number): void {
    this.picture.fade = value;
  }

  /** Starts the programs of everything that is done to a picture once the scene is drawn. */
  preparePasses(): Promise<void> {
    return rehearse(this.renderer, () => this.picture.rehearse());
  }

  /** Starts the programs of what is going to be in the scene, for the light in `lit`. */
  prepare(object: Object3D, lit: Scene = this.scene): Promise<void> {
    (this.simpleLight ? simplerLight : fullLight)(object);
    return prepare(this.renderer, object, this.camera, lit);
  }

  /**
   * Makes programs and uploads textures ahead of the first visible frame, for
   * what does not show yet as well: the picture is black, so all of it is drawn.
   */
  async warmUp(): Promise<void> {
    await this.preparePrograms();
    const dark = this.picture.fade === 0;
    this.untried = dark ? [] : drawables(this.scene);
    if (dark) unveiled(this.scene, this.camera, () => this.render());
    else this.render();
  }

  private async preparePrograms(): Promise<void> {
    await Promise.all([this.preparePasses(), this.prepare(this.scene)]);
    // Most have been started long before, by those who made what is in the scene
    await programsReady(this.renderer);
  }

  /**
   * After a change of the target in the middle of a game: a few things with
   * every picture, in a single pixel under it. All at once would be a hitch,
   * and on the very device that is slow already.
   */
  private tryOut(): void {
    const few = this.untried.splice(0, TRIED_AT_ONCE);
    unveiled(this.scene, this.camera, () => this.picture.touch(), few);
  }

  onFrame(fn: FrameCallback): () => void {
    this.callbacks.add(fn);
    return () => this.callbacks.delete(fn);
  }

  start(): void {
    if (this.running || this.manual) return;
    this.running = true;
    const now = performance.now();
    if (this.last > 0) this.governor?.rested((now - this.last) / 1000);
    this.last = now;
    this.pacer.look();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const raw = this.pacer.tick((now - this.last) / 1000);
      this.last = now;
      if (raw === 0) return;
      if (this.measuring) this.governor?.sample(raw, this.moment);
      // On another screen the window may have the same size in the page's pixels, and then nobody tells
      if (this.madeFor !== screenRatio()) this.resize(this.width, this.height);
      let left = Math.min(raw, MOVE.most);
      for (; left > MOVE.atOnce * 1.01; left -= MOVE.atOnce) this.advance(MOVE.atOnce);
      this.step(left);
      this.readout?.frame(raw, performance.now() - now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Pictures a second: that are asked for, and of the screen. */
  get rates(): { asked: number; screen: number } {
    const { rate, screen } = this.pacer;
    return { asked: rate, screen };
  }

  /** Advance by dt seconds and draw one frame. */
  step(dt: number): void {
    this.advance(dt);
    this.picture.settle(dt);
    // What nobody sees is not drawn: it may be half built, and its programs would be made for nothing
    if (this.picture.fade === 0 && this.dark) return;
    this.render();
    // The same once more, or with every second picture: that shows nowhere but in the time it takes
    for (this.due += this.strained - 1; this.due >= 1; this.due--) this.picture.render(this.time);
  }

  /** Advance without drawing (the lab uses it to fast-forward). */
  advance(dt: number): void {
    this.time += dt;
    this.applyCamera(dt);
    this.callbacks.forEach((fn) => fn(dt, this.time));
  }

  render(): void {
    if (this.untried.length > 0 && this.picture.fade > 0) this.tryOut();
    this.picture.render(this.time);
    this.dark = this.picture.fade === 0;
  }

  dispose(): void {
    this.stop();
    this.callbacks.clear();
    this.resizeListeners.clear();
    this.qualityListeners.clear();
    this.picture.dispose();
    this.readout?.dispose();
    this.renderer.dispose();
    // Otherwise the browser keeps the context, and its memory, until the next garbage collection
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
