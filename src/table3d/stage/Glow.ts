// The soft light around lamps, candles and glints: what is brighter than
// white is taken out of the picture and blurred at five sizes. grade.ts adds
// it again.
//
// It is made of the same few pixels in every window and at every quality:
// soft as it is, nobody could tell, and it keeps its size when 'auto' changes
// the number of pixels in the middle of a game.

import { HalfFloatType, WebGLRenderTarget, type Texture, type Vector2, type WebGLRenderer } from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { passMaterial } from './grade';

/** Rows of the first two layers; each further one has half as many. */
const ROWS = 180;
/** Readings the first layer takes from the picture, each way from the middle. */
const READS = 2;
/** How far each layer after the first is blurred, in pixels of its own. */
const REACH = [5, 7, 9, 11];

const HEAD = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;`;

/**
 * The first layer: only what is brighter than white, blurred a little. Many
 * pixels become one, and a small light between two readings would flicker as
 * it moves. So each reading takes four pixels at once, at the corner they
 * share, and the readings lie side by side; in a picture of more than 1800 rows
 * a little apart, or they would not reach the next pixel of the layer. A pixel
 * without a valid value (a normal of no length is enough) is passed over:
 * blurred on and on, a single one would blacken the whole picture. The bits
 * tell, because some compilers take it that isnan() is never true.
 */
const BRIGHT = /* glsl */ `${HEAD}
  void main() {
    vec4 sum = vec4(0.0);
    vec2 size = vec2(textureSize(source, 0)), here = vUv * size, pixel = size * texel;
    float apart = max(2.0, 0.2 * pixel.y);
    for (int y = -${READS}; y <= ${READS}; y++) for (int x = -${READS}; x <= ${READS}; x++) {
      vec2 at = floor(here + 0.5) + vec2(x, y) * apart;
      vec3 c = texture2D(source, at / size).rgb;
      float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
      if ((floatBitsToUint(light) & 0x7f800000u) == 0x7f800000u) continue;
      vec2 away = 2.0 * (at - here) / pixel;
      sum += vec4(c * smoothstep(1.0, 1.01, light), 1.0) * exp(-0.5 * dot(away, away));
    }
    gl_FragColor = vec4(sum.rgb / max(sum.a, 0.001), 1.0);
  }`;

/**
 * A Gaussian blur in both directions at once: the layers are so small that
 * many readings cost less than a second pass. Two neighbours are read
 * together, between them.
 */
function blur(reach: number): string {
  const weight = (i: number) => (Math.abs(i) < reach ? Math.exp(-4.5 * (i / reach) ** 2) : 0);
  const taps = [{ at: 0, share: weight(0) }];
  for (let i = 1; i < reach; i += 2) {
    const share = weight(i) + weight(i + 1);
    const at = (i * weight(i) + (i + 1) * weight(i + 1)) / share;
    taps.push({ at, share }, { at: -at, share });
  }
  const total = taps.reduce((sum, { share }) => sum + share, 0);
  const list = taps.map(({ at, share }) => `vec2(${at.toFixed(5)}, ${(share / total).toFixed(6)})`).join(', ');
  return /* glsl */ `${HEAD}
  const vec2 TAPS[${taps.length}] = vec2[](${list});
  void main() {
    vec3 sum = vec3(0.0);
    for (int y = 0; y < ${taps.length}; y++) for (int x = 0; x < ${taps.length}; x++) {
      sum += texture2D(source, vUv + vec2(TAPS[x].x, TAPS[y].x) * texel).rgb * TAPS[x].y * TAPS[y].y;
    }
    gl_FragColor = vec4(sum, 1.0);
  }`;
}

const layer = (name: string, shader: string) => ({
  target: new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }),
  material: passMaterial(name, shader),
});

export class Glow {
  /** From the narrowest to the widest; each is made from the one before. */
  private readonly layers = [layer('GlowBright', BRIGHT), ...REACH.map((reach) => layer(`GlowBlur${reach}`, blur(reach)))];

  get textures(): Texture[] {
    return this.layers.map(({ target }) => target.texture);
  }

  /** The layer that is drawn last. */
  get last(): WebGLRenderTarget {
    return this.layers[this.layers.length - 1].target;
  }

  setAspect(aspect: number): void {
    this.layers.forEach(({ target }, i) => {
      const rows = ROWS / 2 ** Math.max(0, i - 1);
      target.setSize(Math.max(1, Math.round(rows * aspect)), Math.round(rows));
    });
  }

  render(renderer: WebGLRenderer, quad: FullScreenQuad, light: Texture): void {
    let source = light;
    for (const { target, material } of this.layers) {
      material.uniforms.source.value = source;
      (material.uniforms.texel.value as Vector2).set(1 / target.width, 1 / target.height);
      quad.material = material;
      renderer.setRenderTarget(target);
      quad.render(renderer);
      source = target.texture;
    }
  }

  dispose(): void {
    for (const { target, material } of this.layers) {
      target.dispose();
      material.dispose();
    }
  }
}
