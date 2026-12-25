// Renderer, camera, post-processing and the frame loop.

import {
  Color,
  HalfFloatType,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { QualityLevel, QualitySetting } from '../contract';
import { framingFor } from './framing';
import { GradeShader } from './grade';
import { FrameRateGovernor, levelFor, QUALITY } from './quality';

export type FrameCallback = (dt: number, time: number) => void;

/** How far the picture moves to the left to make room beside it: share of the width, and seconds. */
const ASIDE = { share: 0.24, sec: 0.9 };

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
  /** The camera does not sway by itself (prefers-reduced-motion). */
  calm = false;

  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private grade: ShaderPass | null = null;
  private readonly callbacks = new Set<FrameCallback>();
  private readonly resizeListeners = new Set<(width: number, height: number) => void>();
  private readonly qualityListeners = new Set<(level: QualityLevel) => void>();
  private governor: FrameRateGovernor | null;
  private measuring = true;
  private raf = 0;
  private last = 0;
  private running = false;
  private readonly manual: boolean;
  private width = 1;
  private height = 1;
  private pixelScale = 1;
  private fade = 1;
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
  private shakeAmount = 0;
  /** 0..1: how much of the way aside the picture has gone, and shall go. */
  private aside = 0;
  private wantedAside = 0;
  private offsetRate = 2.4;

  constructor(options: StageOptions = {}) {
    this.manual = options.manual ?? false;
    const setting = options.quality ?? 'auto';
    this.quality = levelFor(setting);
    this.renderer = new WebGLRenderer({
      antialias: false, // the composer's multisampled target does it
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
    this.scene.background = new Color(0x120c0a);
    this.governor = this.governorFor(setting);
    this.buildComposer();
  }

  /** The player's setting. A tier stays as chosen; only 'auto' follows the frame rate. */
  choose(setting: QualitySetting): void {
    this.governor = this.governorFor(setting);
    this.setQuality(levelFor(setting), 1);
  }

  /** Off while the scene is built: those frame times say nothing about the device. */
  measure(on: boolean): void {
    this.measuring = on;
    if (on) this.governor?.restart();
  }

  private governorFor(setting: QualitySetting): FrameRateGovernor | null {
    if (setting !== 'auto' || this.manual) return null;
    return new FrameRateGovernor(levelFor(setting), (level, scale) => this.setQuality(level, scale));
  }

  private setQuality(level: QualityLevel, pixelScale: number): void {
    const changed = level !== this.quality;
    this.quality = level;
    this.pixelScale = pixelScale;
    if (changed) this.buildComposer();
    this.resize(this.width, this.height);
    if (changed) this.qualityListeners.forEach((fn) => fn(level));
  }

  /** For what depends on the tier outside the stage: the venue's shadows. */
  onQuality(fn: (level: QualityLevel) => void): () => void {
    this.qualityListeners.add(fn);
    return () => this.qualityListeners.delete(fn);
  }

  private disposeComposer(): void {
    // The composer frees its own targets only; the bloom has a dozen more
    this.composer?.passes.forEach((pass) => pass.dispose());
    this.composer?.dispose();
    this.composer = null;
  }

  private buildComposer(): void {
    this.disposeComposer();
    const q = QUALITY[this.quality];
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: q.samples });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = null;
    if (q.bloom) {
      this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.32, 0.7, 1.0);
      composer.addPass(this.bloom);
    }
    composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.grade.uniforms.fade.value = this.fade;
    composer.addPass(this.grade);
    this.composer = composer;
  }

  // -- size -----------------------------------------------------------------

  resize(width: number, height: number): void {
    if (width < 2 || height < 2) return;
    this.width = width;
    this.height = height;
    const q = QUALITY[this.quality];
    const ratio = Math.min(globalThis.devicePixelRatio || 1, q.maxPixelRatio) * this.pixelScale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(width, height);
    const framing = framingFor(width / height);
    this.camera.aspect = width / height;
    this.camera.fov = framing.fov;
    this.basePosition.fromArray(framing.position);
    this.baseTarget.fromArray(framing.target);
    this.camera.updateProjectionMatrix();
    this.applyCamera(0);
    this.resizeListeners.forEach((fn) => fn(width, height));
  }

  onResize(fn: (width: number, height: number) => void): () => void {
    this.resizeListeners.add(fn);
    return () => this.resizeListeners.delete(fn);
  }

  get size(): { width: number; height: number; aspect: number } {
    return { width: this.width, height: this.height, aspect: this.width / this.height };
  }

  // -- camera ---------------------------------------------------------------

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

  shake(amount: number): void {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  private applyCamera(dt: number): void {
    const k = dt > 0 ? 1 - Math.exp(-this.offsetRate * dt) : 0;
    this.offsetPosition.lerp(this.wantedOffsetPosition, k);
    this.offsetTarget.lerp(this.wantedOffsetTarget, k);
    this.parallax.lerp(this.wantedParallax, dt > 0 ? 1 - Math.exp(-3 * dt) : 0);
    this.shakeAmount *= Math.exp(-6 * dt);
    const t = this.time;
    const sway = this.calm ? 0 : 0.035;
    this.camera.position
      .copy(this.basePosition)
      .add(this.offsetPosition);
    this.camera.position.x += this.parallax.x * 0.55 + Math.sin(t * 0.31) * sway;
    this.camera.position.y += this.parallax.y * 0.3 + Math.sin(t * 0.43 + 1) * sway;
    if (this.shakeAmount > 0.001) {
      this.camera.position.x += Math.sin(t * 61) * this.shakeAmount * 0.12;
      this.camera.position.y += Math.sin(t * 73 + 2) * this.shakeAmount * 0.12;
    }
    this.lookTarget.copy(this.baseTarget).add(this.offsetTarget);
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
    this.fade = value;
    if (this.grade) this.grade.uniforms.fade.value = value;
  }

  /** Compile shaders and upload textures ahead of the first visible frame. */
  async warmUp(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera);
    this.render();
  }

  onFrame(fn: FrameCallback): () => void {
    this.callbacks.add(fn);
    return () => this.callbacks.delete(fn);
  }

  start(): void {
    if (this.running || this.manual) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const raw = (now - this.last) / 1000;
      this.last = now;
      if (this.measuring) this.governor?.sample(raw);
      // After a pause (background tab) carry on from where we were.
      this.step(Math.min(raw, 0.05));
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Advance by dt seconds and draw one frame. */
  step(dt: number): void {
    this.advance(dt);
    this.render();
  }

  /** Advance without drawing (the lab uses it to fast-forward). */
  advance(dt: number): void {
    this.time += dt;
    this.applyCamera(dt);
    this.callbacks.forEach((fn) => fn(dt, this.time));
  }

  render(): void {
    if (this.grade) this.grade.uniforms.time.value = this.time % 100;
    this.composer?.render();
  }

  dispose(): void {
    this.stop();
    this.callbacks.clear();
    this.resizeListeners.clear();
    this.qualityListeners.clear();
    this.disposeComposer();
    this.renderer.dispose();
    // Otherwise the browser keeps the context, and its memory, until the next garbage collection
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
