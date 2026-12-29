// The soft light around lamps, candles and glints: what is brighter than
// white is taken out of the picture and blurred at five sizes. grade.ts adds
// it again.
//
// It is made of the same few pixels in every window: soft as it is, nobody
// could tell, and it keeps its size when 'auto' changes the number of pixels in
// the middle of a game.

import { HalfFloatType, WebGLRenderTarget, type ShaderMaterial, type Texture, type Vector2, type WebGLRenderer } from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { passMaterial } from './grade';

/** Rows of the first layer if it is fine; each further one has half as many. */
const ROWS = 360;
/**
 * The first layer: its rows, how many readings it takes from the picture each way from
 * the middle, and how far apart, in pixels of its own. `fine` reads more than all the
 * others together; `plain` an eighth of that, and tiny glints that move light up in it
 * somewhat more often.
 */
const FIRST = { fine: { rows: ROWS, reads: 3, apart: 0.55 }, plain: { rows: ROWS / 2, reads: 2, apart: 0.825 } };
export type GlowKind = keyof typeof FIRST;
/** How far each layer after the first is blurred, in pixels of its own. */
const REACH = [5, 7, 9, 11];

const HEAD = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;`;

/**
 * The first layer: only what is brighter than white, blurred a little. Many
 * pixels become one, so it reads a good part of them, or small lights would
 * flicker. A pixel without a valid value (a normal of no length is enough) is
 * passed over: blurred on and on, a single one would blacken the whole picture.
 * The bits tell, because some compilers take it that isnan() is never true.
 */
const bright = ({ reads, apart }: typeof FIRST.fine) => /* glsl */ `${HEAD}
  void main() {
    vec4 sum = vec4(0.0);
    for (int y = -${reads}; y <= ${reads}; y++) for (int x = -${reads}; x <= ${reads}; x++) {
      vec2 at = vec2(x, y) * ${apart};
      vec3 c = texture2D(source, vUv + at * texel).rgb;
      float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
      if ((floatBitsToUint(light) & 0x7f800000u) == 0x7f800000u) continue;
      sum += vec4(c * smoothstep(1.0, 1.01, light), 1.0) * exp(-0.5 * dot(at, at));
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

export class Glow {
  /** Counts from the next setAspect() on. */
  kind: GlowKind = 'plain';
  /** From the narrowest to the widest; each is made from the one before. */
  private readonly layers = [0, ...REACH].map(() => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }));
  private readonly first: Record<GlowKind, ShaderMaterial> = { fine: passMaterial('GlowBright', bright(FIRST.fine)), plain: passMaterial('GlowBright', bright(FIRST.plain)) };
  private readonly blurs = REACH.map((reach) => passMaterial(`GlowBlur${reach}`, blur(reach)));

  get textures(): Texture[] {
    return this.layers.map(({ texture }) => texture);
  }

  /** The layer that is drawn last. */
  get last(): WebGLRenderTarget {
    return this.layers[this.layers.length - 1];
  }

  setAspect(aspect: number): void {
    this.layers.forEach((layer, i) => {
      const rows = i === 0 ? FIRST[this.kind].rows : ROWS / 2 ** i;
      layer.setSize(Math.max(1, Math.round(rows * aspect)), Math.round(rows));
    });
  }

  render(renderer: WebGLRenderer, quad: FullScreenQuad, light: Texture): void {
    let source = light;
    this.layers.forEach((layer, i) => {
      const material = i === 0 ? this.first[this.kind] : this.blurs[i - 1];
      material.uniforms.source.value = source;
      (material.uniforms.texel.value as Vector2).set(1 / layer.width, 1 / layer.height);
      quad.material = material;
      renderer.setRenderTarget(layer);
      quad.render(renderer);
      source = layer.texture;
    });
  }

  dispose(): void {
    for (const part of [...this.layers, ...Object.values(this.first), ...this.blurs]) part.dispose();
  }
}
