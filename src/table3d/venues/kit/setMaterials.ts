// Materials for sets: masonry, wood, metal, glass, and things that glow.

import {
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type ColorRepresentation,
  type MeshStandardMaterialParameters,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { shaderTexture } from './shaderTexture';

/** Metres covered by one repeat of the masonry textures. */
export const BRICK_TILE = 1.2;

const BRICKS = /* glsl */ `
  // x: distance from the mortar (0..1), yz: id of the brick
  vec3 brick(vec2 uv) {
    vec2 grid = vec2(5.0, 15.0);
    vec2 p = uv * grid;
    float row = floor(p.y);
    p.x += mod(row, 2.0) * 0.5 + 0.12 * (hash12(vec2(row, 5.0)) - 0.5);
    vec2 id = vec2(mod(floor(p.x), grid.x), row);
    vec2 f = fract(p);
    vec2 edge = min(f, 1.0 - f) / grid * 15.0;
    float wobble = 0.05 * fbm(uv * 30.0, vec2(30.0), 2);
    return vec3(smoothstep(0.03, 0.14, min(edge.x, edge.y) - wobble), id);
  }`;

/** The textures shared by the materials of a set; dispose of them after baking. */
export class SetMaterials {
  private readonly owned: { dispose(): void }[] = [];

  constructor(private readonly renderer: WebGLRenderer) {}

  private keep<T extends { dispose(): void }>(item: T): T {
    this.owned.push(item);
    return item;
  }

  private texture(glsl: string, size = 512): Texture {
    return this.keep(shaderTexture(this.renderer, { width: size, height: size, glsl }));
  }

  private bumps(glsl: string, strength: number, size = 512): Texture {
    return this.keep(shaderTexture(this.renderer, { width: size, height: size, glsl, kind: 'normal', strength }));
  }

  standard(parameters: MeshStandardMaterialParameters): MeshStandardMaterial {
    return this.keep(new MeshStandardMaterial({ vertexColors: true, ...parameters }));
  }

  /** Old brick; `limewash` (0..1) covers it in patches of pale plaster. */
  brick(limewash = 0.25): MeshStandardMaterial {
    const map = this.texture(/* glsl */ `${BRICKS}
      vec4 texel(vec2 uv) {
        vec3 b = brick(uv);
        float tone = hash12(b.yz + 3.7), burnt = step(0.86, hash12(b.yz + 9.1));
        vec3 c = mix(vec3(0.2, 0.082, 0.05), vec3(0.42, 0.2, 0.125), tone);
        c = mix(c, vec3(0.13, 0.055, 0.04), burnt * 0.8);
        c *= 0.75 + 0.5 * fbm(uv * 24.0, vec2(24.0), 3);
        c = mix(vec3(0.33, 0.255, 0.19), c, b.x);
        float lime = smoothstep(${(0.78 - limewash * 0.5).toFixed(3)}, ${(0.9 - limewash * 0.45).toFixed(3)}, fbm(uv * 4.0 + 2.0, vec2(4.0), 5));
        c = mix(c, vec3(0.52, 0.46, 0.34) * (0.8 + 0.3 * fbm(uv * 16.0, vec2(16.0), 2)), lime * 0.8);
        return vec4(c, 1.0);
      }`);
    const normalMap = this.bumps(`${BRICKS}\nfloat height(vec2 uv) { return brick(uv).x * (0.8 + 0.4 * hash12(brick(uv).yz)) + 0.25 * fbm(uv * 40.0, vec2(40.0), 2); }`, 2.2);
    for (const texture of [map, normalMap]) texture.repeat.setScalar(1 / BRICK_TILE);
    return this.standard({ map, normalMap, roughness: 0.92 });
  }

  /** Plaster, stained by the years. Coloured by the tint of each piece. */
  plaster(): MeshStandardMaterial {
    const map = this.texture(/* glsl */ `
      vec4 texel(vec2 uv) {
        float n = fbm(uv * 3.0, vec2(3.0), 6), stain = smoothstep(0.45, 0.75, fbm(uv * 2.0 + 5.0, vec2(2.0), 5));
        return vec4(vec3(1.0, 0.95, 0.86) * (0.55 + 0.55 * n) * (1.0 - 0.35 * stain), 1.0);
      }`);
    map.repeat.setScalar(0.5);
    return this.standard({ map, roughness: 0.95 });
  }

  /** Dark, waxed wood with the grain along u. */
  wood(roughness = 0.5): MeshStandardMaterial {
    const map = this.texture(/* glsl */ `
      vec4 texel(vec2 uv) {
        float g = fbm(uv * vec2(4.0, 40.0), vec2(4.0, 40.0), 4), w = fbm(uv * vec2(3.0, 6.0), vec2(3.0, 6.0), 3);
        return vec4(mix(vec3(0.1, 0.045, 0.02), vec3(0.34, 0.165, 0.07), smoothstep(0.2, 0.85, g * 0.7 + w * 0.4)), 1.0);
      }`);
    return this.standard({ map, roughness });
  }

  /** Terracotta floor, polished by feet, so that lamps are mirrored in it. */
  floor(): MeshStandardMaterial {
    const map = this.texture(/* glsl */ `
      vec4 texel(vec2 uv) {
        vec2 p = uv * 6.0; vec2 id = floor(p), f = fract(p);
        float joint = smoothstep(0.0, 0.05, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
        vec3 c = mix(vec3(0.2, 0.075, 0.04), vec3(0.36, 0.15, 0.08), hash12(id));
        return vec4(mix(vec3(0.07, 0.04, 0.03), c, joint) * (0.7 + 0.6 * fbm(uv * 10.0, vec2(10.0), 4)), 1.0);
      }`);
    return this.standard({ map, roughness: 0.34 });
  }

  metal(roughness = 0.28): MeshStandardMaterial {
    return this.standard({ metalness: 1, roughness });
  }

  glass(): MeshStandardMaterial {
    return this.standard({ roughness: 0.09, metalness: 0 });
  }

  matte(roughness = 0.85): MeshStandardMaterial {
    return this.standard({ roughness, side: DoubleSide });
  }

  /** A light source, or something that shows one: `strength` is its radiance (1 = white paper under the lamp). */
  glow(color: ColorRepresentation, strength: number, map?: Texture): MeshBasicMaterial {
    if (map) this.keep(map);
    return this.keep(new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), map: map ?? null, side: DoubleSide }));
  }

  dispose(): void {
    this.owned.forEach((item) => item.dispose());
    this.owned.length = 0;
  }
}
