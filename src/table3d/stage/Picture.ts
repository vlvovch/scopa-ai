// How a picture is made: the scene is drawn with its true light into a
// multisampled target, once. One pass turns that into colours for a screen
// (grade.ts), with the glow of bright spots (Glow.ts). If the scene was drawn
// with fewer pixels than the screen has, a last pass enlarges it (enlarge.ts).
//
// The multisampled target is by far the dearest thing here. So nothing but
// the scene is drawn into it, and there is only one.

import {
  HalfFloatType, RGBAFormat, RGBFormat, UnsignedInt101111Type, WebGLRenderTarget, type Camera, type Scene, type ShaderMaterial, type Vector2, type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { gpuCaughtUp } from '../venues/kit/pace';
import { enlargeMaterial } from './enlarge';
import { Glow, type GlowKind } from './Glow';
import { gradeMaterial } from './grade';
import { canPack, forgetSamples, forgetShadowColors, tryForgetting } from './samples';

export interface PictureSpec {
  /** Multisampling of the scene. */
  samples: number;
  /** How bright spots glow, if they do. */
  bloom: GlowKind | null;
  /** Light in four bytes for a pixel instead of eight: a little coarser in smooth dark shades. */
  packed: boolean;
}

export interface PixelSize {
  width: number;
  height: number;
}

/** Seconds in which the glow comes and goes when the quality changes in the middle of a game. */
const GLOW_SEC = 0.6;

export class Picture {
  /** 0 = black, 1 = the full picture. */
  fade = 1;
  // Nobody reads its depth afterwards, so that need not be made of the samples
  private readonly light = new WebGLRenderTarget(1, 1, { type: HalfFloatType, resolveDepthBuffer: false });
  private readonly small = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly glow = new Glow();
  private readonly quad = new FullScreenQuad();
  private readonly enlarge = enlargeMaterial();
  /** By whether there is a glow, and whether they write to the canvas. */
  private readonly grades: { glows: boolean; last: boolean; material: ShaderMaterial }[];
  private enlarges = false;
  private bloom: GlowKind | null = null;
  private glowing = 0;

  constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene, private readonly camera: Camera) {
    this.grades = [[true, true], [true, false], [false, true], [false, false]].map(([glows, last]) => ({
      glows, last, material: gradeMaterial(glows ? this.glow.textures : null, last),
    }));
    tryForgetting(renderer);
    forgetShadowColors(renderer);
  }

  /** Whether the scene is now drawn into a target of another kind. setSize() has to follow. */
  configure({ samples, bloom, packed }: PictureSpec): boolean {
    const { light } = this;
    const type = packed && canPack(this.renderer, samples) ? UnsignedInt101111Type : HalfFloatType;
    const changed = samples !== light.samples || type !== light.texture.type;
    if (changed) {
      light.samples = samples;
      light.texture.type = type;
      light.texture.format = type === HalfFloatType ? RGBAFormat : RGBFormat;
      // Made again with the next picture
      light.dispose();
    }
    this.bloom = bloom;
    // One that goes stays as it is until it is gone
    if (bloom) this.glow.kind = bloom;
    return changed;
  }

  /** `drawn`: pixels of the scene; `shown`: those of the canvas. */
  setSize(drawn: PixelSize, shown: PixelSize): void {
    this.light.setSize(drawn.width, drawn.height);
    this.enlarges = drawn.width !== shown.width || drawn.height !== shown.height;
    // One that is not needed takes no memory
    if (this.enlarges) this.small.setSize(drawn.width, drawn.height);
    else this.small.dispose();
    (this.enlarge.uniforms.size.value as Vector2).set(drawn.width, drawn.height);
    this.glow.setAspect(drawn.width / drawn.height);
  }

  /** With other samples, or a share of the scene's pixels, until the returned function is called (Measuring.ts). */
  drawOtherwise({ samples, pixels = 1 }: { samples?: number; pixels?: number }): () => void {
    const { light, bloom, renderer: { domElement: canvas } } = this;
    const { width, height, samples: had } = light, packed = light.texture.type === UnsignedInt101111Type;
    const share = Math.sqrt(pixels);
    this.configure({ samples: samples ?? had, bloom, packed });
    this.setSize({ width: Math.round(width * share), height: Math.round(height * share) }, canvas);
    return () => {
      this.configure({ samples: had, bloom, packed });
      this.setSize({ width, height }, canvas);
    };
  }

  /** The glow comes and goes slowly; without `dt` at once, for the first picture. */
  settle(dt = Infinity): void {
    const wanted = this.bloom ? 1 : 0;
    const way = wanted - this.glowing;
    this.glowing += Math.sign(way) * Math.min(Math.abs(way), dt / GLOW_SEC);
  }

  render(time: number): void {
    const { renderer, light } = this;
    renderer.setRenderTarget(light);
    renderer.render(this.scene, this.camera);
    forgetSamples(renderer, light.samples);
    this.finish(time, this.glowing > 0, this.enlarges);
  }

  /** Draws the scene into a single pixel, for what the first drawing of a thing brings about. The next picture covers it. */
  touch(): void {
    const { renderer, light } = this;
    const { width, height } = light;
    light.scissor.set(0, 0, 1, 1);
    light.scissorTest = true;
    renderer.setRenderTarget(light);
    renderer.render(this.scene, this.camera);
    light.scissor.set(0, 0, width, height);
    light.scissorTest = false;
  }

  /** Resolves when the chip is done with all pictures so far. They have to have a glow: that can be read, light that is `packed` cannot. */
  caughtUp(): Promise<void> {
    return gpuCaughtUp(this.renderer, this.glow.last);
  }

  /** Goes through all passes there may be, for their programs (programs.ts); nothing is to be seen of it. */
  rehearse(): void {
    for (const glows of [true, false]) for (const enlarges of [true, false]) this.finish(0, glows, enlarges);
  }

  private finish(time: number, glows: boolean, enlarges: boolean): void {
    const { renderer, quad, light, enlarge } = this;
    if (glows) this.glow.render(renderer, quad, light.texture);
    const { material } = this.grades.find((grade) => grade.glows === glows && grade.last === !enlarges)!;
    material.uniforms.light.value = light.texture;
    material.uniforms.glowing.value = this.glowing;
    material.uniforms.fade.value = this.fade;
    material.uniforms.time.value = time % 100;
    quad.material = material;
    renderer.setRenderTarget(enlarges ? this.small : null);
    quad.render(renderer);
    if (!enlarges) return;
    enlarge.uniforms.picture.value = this.small.texture;
    enlarge.uniforms.time.value = time % 100;
    quad.material = enlarge;
    renderer.setRenderTarget(null);
    quad.render(renderer);
  }

  dispose(): void {
    this.light.dispose();
    this.small.dispose();
    this.glow.dispose();
    this.enlarge.dispose();
    this.grades.forEach(({ material }) => material.dispose());
    this.quad.dispose();
  }
}
