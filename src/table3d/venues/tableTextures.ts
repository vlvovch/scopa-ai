// Wood, wool and cotton for the table, drawn by the GPU at load.

import type { Texture, WebGLRenderer } from 'three';
import { TABLE } from '../space';
import { shaderTexture } from './kit/shaderTexture';

/** World size of one repeat of each texture. */
export const FELT_TILE = 3.2;
export const CHECK_TILE = 2.2;
export const WOOD_TILE = { length: 9, width: 2.25 } as const;

/** Distances across the edge moulding, in world units (see table.ts): where varnish wears off. */
export interface WoodWear {
  crest: number;
  groove: number;
}

export function woodTextures(renderer: WebGLRenderer, wear: WoodWear): { map: Texture; normalMap: Texture } {
  const shared = /* glsl */ `
    const vec2 SIZE = vec2(${WOOD_TILE.length.toFixed(2)}, ${WOOD_TILE.width.toFixed(2)});
    float grain(vec2 uv) {
      float warp = fbm(uv * vec2(5.0, 3.0), vec2(5.0, 3.0), 3);
      float rings = fract(uv.y * 14.0 + warp * 4.2);
      return smoothstep(0.0, 0.75, rings) * (1.0 - smoothstep(0.86, 1.0, rings));
    }
    float pores(vec2 uv) {
      float n = noise(uv * vec2(64.0, 360.0), vec2(64.0, 360.0));
      return smoothstep(0.7, 0.86, n);
    }`;
  const map = shaderTexture(renderer, {
    width: 1024,
    height: 512,
    glsl: /* glsl */ `${shared}
      vec4 texel(vec2 uv) {
        float g = grain(uv);
        float streak = fbm(uv * vec2(7.0, 150.0), vec2(7.0, 150.0), 3);
        float patches = fbm(uv * vec2(6.0, 4.0) + 7.0, vec2(6.0, 4.0), 3);
        vec3 c = mix(vec3(0.085, 0.032, 0.013), vec3(0.27, 0.115, 0.043), g * 0.62 + streak * 0.5 - 0.1);
        c *= 0.72 + 0.56 * patches;
        c = mix(c, vec3(0.03, 0.011, 0.005), pores(uv) * 0.6);
        float across = uv.y * SIZE.y;
        float rub = smoothstep(0.09, 0.0, abs(across - ${wear.crest.toFixed(3)})) * smoothstep(0.35, 0.8, patches * 0.6 + streak * 0.5);
        c = mix(c, vec3(0.44, 0.23, 0.1), rub * 0.55);
        c *= mix(1.0, 0.22, smoothstep(0.035, 0.0, abs(across - ${wear.groove.toFixed(3)})));
        return vec4(c, 1.0);
      }`,
  });
  const normalMap = shaderTexture(renderer, {
    width: 1024,
    height: 512,
    kind: 'normal',
    strength: 0.55,
    glsl: `${shared}
      float height(vec2 uv) { return 0.35 * grain(uv) - pores(uv) + 0.5 * fbm(uv * vec2(9.0, 60.0), vec2(9.0, 60.0), 3); }`,
  });
  return { map, normalMap };
}

/** The map holds no colour but how light the wool is, 0..1: the dye does the rest. */
export function feltTextures(renderer: WebGLRenderer): { map: Texture; normalMap: Texture } {
  const fibres = /* glsl */ `
    float fibres(vec2 uv) {
      return max(0.8 * hairs(uv * 44.0, vec2(44.0), 0.62, 0.2), hairs(uv * 67.0 + 0.5, vec2(67.0), 0.55, 0.24));
    }`;
  const map = shaderTexture(renderer, {
    width: 512,
    height: 512,
    kind: 'data',
    glsl: /* glsl */ `${fibres}
      vec4 texel(vec2 uv) {
        float f = fibres(uv);
        float clumps = fbm(uv * 18.0, vec2(18.0), 4);
        return vec4(vec3(0.22 + 0.42 * f + 0.55 * (clumps - 0.5)), 1.0);
      }`,
  });
  const normalMap = shaderTexture(renderer, {
    width: 512,
    height: 512,
    kind: 'normal',
    strength: 1.5,
    glsl: `${fibres}
      float height(vec2 uv) { return 0.8 * fibres(uv) + 1.1 * fbm(uv * 56.0, vec2(56.0), 2); }`,
  });
  return { map, normalMap };
}

/** Checks in two colours of thread (GLSL, linear), woven: at every crossing either the warp or the weft is on top. */
export function checkedTextures(renderer: WebGLRenderer, thread: { dyed: string; plain: string }): { map: Texture; normalMap: Texture } {
  const weave = /* glsl */ `
    const float THREADS = 56.0;
    /** x: height of the thread on top, y: 1 when that is the warp. */
    vec2 weave(vec2 uv) {
      vec2 t = uv * THREADS;
      vec2 id = mod(floor(t), THREADS), f = fract(t) - 0.5;
      float warpUp = mod(id.x + id.y, 2.0);
      float across = warpUp > 0.5 ? f.x : f.y, along = warpUp > 0.5 ? f.y : f.x;
      float line = warpUp > 0.5 ? id.x : id.y + 57.0;
      float thick = 0.78 + 0.3 * hash12(vec2(line, 3.0));
      float h = sqrt(max(0.0, 1.0 - pow(2.0 * across / thick, 2.0))) * (0.62 + 0.38 * cos(along * 3.14159));
      return vec2(h, warpUp);
    }`;
  const map = shaderTexture(renderer, {
    width: 512,
    height: 512,
    glsl: /* glsl */ `${weave}
      vec4 texel(vec2 uv) {
        vec2 w = weave(uv);
        float stripe = step(0.5, fract((w.y > 0.5 ? uv.x : uv.y) * 2.0));
        float line = floor((w.y > 0.5 ? uv.x : uv.y) * THREADS);
        vec3 c = mix(${thread.plain}, ${thread.dyed}, stripe) * (0.86 + 0.22 * hash12(vec2(line, w.y * 9.0)));
        return vec4(c * mix(0.45, 1.0, w.x), 1.0);
      }`,
  });
  const normalMap = shaderTexture(renderer, {
    width: 512,
    height: 512,
    kind: 'normal',
    strength: 1.3,
    glsl: `${weave}\nfloat height(vec2 uv) { return weave(uv).x; }`,
  });
  return { map, normalMap };
}

/**
 * The whole table top at once: slow undulation of the cloth (rg = slope) and
 * its tone (b): the nap brushed this way and that, darker towards the border.
 * `creases`: the folds a tablecloth keeps from the cupboard.
 */
export function clothShape(renderer: WebGLRenderer, creases: boolean): Texture {
  return shaderTexture(renderer, {
    width: 512,
    height: 320,
    kind: 'data',
    repeat: false,
    glsl: /* glsl */ `
      const vec2 HALF = vec2(${TABLE.halfW.toFixed(2)}, ${TABLE.halfD.toFixed(2)});
      float crease(float x, float wobble) { x += (wobble - 0.5) * 0.12; return exp(-abs(x) * 9.0); }
      float height(vec2 p) {
        float h = 0.05 * fbm(p * 0.45 + 20.0, vec2(999.0), 3);
        ${
          creases
            ? `float w = fbm(p * 1.3 + 40.0, vec2(999.0), 2);
        h += 0.05 * fbm(vec2(p.x * 0.5 + p.y * 0.25, p.y * 1.1) + 9.0, vec2(999.0), 3);
        h += 0.022 * (crease(p.y - 0.05, w) - crease(p.x - 3.55, w) + crease(p.x + 3.6, w));`
            : ''
        }
        return h;
      }
      vec4 texel(vec2 uv) {
        vec2 p = (uv * 2.0 - 1.0) * HALF;
        const float e = 0.03;
        vec2 slope = vec2(height(p + vec2(e, 0.0)) - height(p - vec2(e, 0.0)), height(p + vec2(0.0, e)) - height(p - vec2(0.0, e))) / (2.0 * e);
        float nap = fbm(vec2(p.x * 0.5 + p.y * 0.2, p.y * 0.9) + 3.0, vec2(999.0), 4);
        vec2 q = abs(p) - (HALF - 0.46);
        float inside = -max(q.x, q.y);
        float tone = (0.84 + 0.32 * nap) * mix(0.8, 1.0, smoothstep(0.0, 0.5, inside));
        return vec4(clamp(slope * 2.0 + 0.5, 0.0, 1.0), clamp(tone * 0.5, 0.0, 1.0), 1.0);
      }`,
  });
}
