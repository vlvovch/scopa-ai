// Procedural textures drawn once by the GPU: a fragment shader is rendered
// into a texture (with mipmaps). Much faster than a canvas for wood, wool and
// brick, and nothing blocks the page: the programs of all textures are made
// side by side, and each is drawn when its own is ready.

import {
  LinearFilter,
  LinearMipmapLinearFilter,
  NoBlending,
  RawShaderMaterial,
  GLSL3,
  RepeatWrapping,
  ClampToEdgeWrapping,
  SRGBColorSpace,
  NoColorSpace,
  WebGLRenderTarget,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { rehearse } from '../../stage/programs';

/** Hashes without sin() (exact on every GPU) and noise that repeats after `period` cells. */
const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float noise(vec2 p, vec2 period) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 a = mod(i, period), b = mod(i + 1.0, period);
  return mix(mix(hash12(a), hash12(vec2(b.x, a.y)), f.x), mix(hash12(vec2(a.x, b.y)), hash12(b), f.x), f.y);
}
/** Fractal noise, 0..1. The period doubles with every octave, so it still repeats. */
float fbm(vec2 p, vec2 period, int octaves) {
  float sum = 0.0, weight = 0.5, total = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += weight * noise(p, period);
    total += weight;
    p *= 2.0;
    period *= 2.0;
    weight *= 0.5;
  }
  return sum / total;
}
/** Short hairs scattered over a repeating grid: 1 in the middle of a hair, 0 between them. */
float hairs(vec2 p, vec2 period, float len, float width) {
  vec2 cell = floor(p);
  float best = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) for (int k = 0; k < 3; k++) {
    vec2 c = cell + vec2(x, y);
    vec2 id = mod(c, period) + float(k) * 71.7;
    vec2 h = hash22(id), g = hash22(id + 19.19);
    float a = h.x * 6.28318;
    vec2 dir = vec2(cos(a), sin(a));
    vec2 d = p - (c + g);
    float along = clamp(dot(d, dir), -len, len);
    float bend = (h.y - 0.5) * 0.9 * along * along / len;
    vec2 off = d - dir * along - vec2(-dir.y, dir.x) * bend;
    float hair = smoothstep(width, 0.0, length(off)) * (0.45 + 0.55 * h.y);
    best = max(best, hair * (1.0 - 0.6 * abs(along) / len));
  }
  return best;
}
`;

const VERTEX = /* glsl */ `
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export interface ShaderTextureSpec {
  width: number;
  height: number;
  /**
   * GLSL. For a colour texture it defines `vec4 texel(vec2 uv)` (linear colour);
   * for a normal map `float height(vec2 uv)`.
   */
  glsl: string;
  kind?: 'color' | 'data' | 'normal';
  /** Normal maps: slope per unit of height. */
  strength?: number;
  uniforms?: Record<string, IUniform>;
  repeat?: boolean;
}

/** The textures that are still empty. */
const waiting = new WeakMap<WebGLRenderer, Set<Promise<void>>>();

/** Resolves when all textures asked for so far are drawn: whoever shows them waits for this. */
export async function texturesDrawn(renderer: WebGLRenderer): Promise<void> {
  await Promise.all(waiting.get(renderer) ?? []);
}

/** The texture is there at once, its picture a little later (texturesDrawn). */
export function shaderTexture(renderer: WebGLRenderer, spec: ShaderTextureSpec): Texture {
  const { width, height, kind = 'color', repeat = true } = spec;
  const target = new WebGLRenderTarget(width, height, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: repeat ? RepeatWrapping : ClampToEdgeWrapping,
    wrapT: repeat ? RepeatWrapping : ClampToEdgeWrapping,
    colorSpace: kind === 'color' ? SRGBColorSpace : NoColorSpace,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  });
  const main =
    kind === 'normal'
      ? /* glsl */ `
        void main() {
          float l = height(vUv - vec2(px.x, 0.0)), r = height(vUv + vec2(px.x, 0.0));
          float d = height(vUv - vec2(0.0, px.y)), u = height(vUv + vec2(0.0, px.y));
          vec3 n = normalize(vec3((l - r) * strength, (d - u) * strength, 1.0));
          outColor = vec4(n * 0.5 + 0.5, 1.0);
        }`
      : 'void main() { outColor = texel(vUv); }';
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: `precision highp float;\nprecision highp int;\nin vec2 vUv;\nout vec4 outColor;\nuniform vec2 px;\nuniform float strength;\n${NOISE}\n${spec.glsl}\n${main}`,
    uniforms: {
      px: { value: [1 / width, 1 / height] },
      strength: { value: spec.strength ?? 1 },
      ...spec.uniforms,
    },
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(material);
  const draw = () => {
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    quad.render(renderer);
    renderer.setRenderTarget(previous);
  };
  let wanted = true;
  const drawn = rehearse(renderer, draw).then(() => {
    if (wanted) draw();
    quad.dispose();
    material.dispose();
    others.delete(drawn);
  });
  const others = waiting.get(renderer) ?? new Set();
  waiting.set(renderer, others.add(drawn));
  // Whoever owns the texture disposes of it as of any other.
  target.texture.addEventListener('dispose', () => {
    wanted = false;
    target.dispose();
  });
  return target.texture;
}
