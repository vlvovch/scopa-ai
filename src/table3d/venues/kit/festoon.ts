// Strings of bulbs, paper lanterns and pennants across a photographed set, and
// the lamps of a carousel.
// They are drawn live, already out of focus, so that they can sway and
// twinkle; their cords are part of the set (`cordOf`). One draw call.

import {
  Color,
  CustomBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type ColorRepresentation,
} from 'three';
import { layerOrder, projectToWorld, worldScale } from './backdrop';
import { seeded } from './random';
import type { Prop } from './VenueScene';

export interface FestoonString {
  /** Ends of the cord, metres in the set. */
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  /** How far the middle hangs below the straight line, metres. */
  sag: number;
  hang: 'bulb' | 'lantern' | 'pennant';
  count: number;
  /** The stretch of the cord they are spread over; all of it (0 to 1) unless told otherwise. */
  span?: readonly [number, number];
  /** Radius of what hangs there, metres (pennants: half the width). */
  size: number;
  /** Used in turn. */
  colors: readonly ColorRepresentation[];
  /** Radiance: about 1 for paper with a light in it, 2 to 4 for bulbs. */
  strength: number;
}

/** Lamps going round and round on a carousel; only those in front are seen. */
export interface LampRing {
  /** Centre of the ring, metres in the set. */
  at: readonly [number, number, number];
  radius: number;
  count: number;
  color: ColorRepresentation;
  strength: number;
}

export interface FestoonOptions {
  strings: readonly FestoonString[];
  rings?: readonly LampRing[];
  /** As for the backdrop: eye height, the layer the strings hang in front of, its plane, the blur. */
  eye: number;
  layer: number;
  plane: number;
  blur: number;
}

const KIND = { bulb: 0, lantern: 1, pennant: 2, ring: 3 } as const;

/** Point of the cord at `t` (0..1). */
export function cordAt(string: FestoonString, t: number, out = new Vector3()): Vector3 {
  const { from, to, sag } = string;
  return out.set(
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
    from[2] + (to[2] - from[2]) * t,
  );
}

export function festoon({ strings, rings = [], eye, layer, plane, blur }: FestoonOptions): Prop {
  const total = [...strings, ...rings].reduce((sum, { count }) => sum + count, 0);
  const place = new Float32Array(total * 4);
  const shape = new Float32Array(total * 4);
  const tint = new Float32Array(total * 3);
  const random = seeded(311);
  const at = new Vector3();
  const color = new Color();
  let i = 0;
  strings.forEach((string, line) => {
    const [start, end] = string.span ?? [0, 1];
    for (let k = 0; k < string.count; k++, i++) {
      const t = start + ((end - start) * (k + 0.5)) / string.count;
      cordAt(string, t, at);
      const scale = worldScale(-at.z, plane);
      if (string.hang !== 'bulb') at.y -= string.size * (string.hang === 'lantern' ? 1.25 : 1.1);
      projectToWorld(at, eye, plane, at);
      // a bulb is a point: all one sees of it is the disc the lens makes
      const softness = blur * worldScale(1, plane);
      const radius = string.hang === 'bulb' ? softness * (0.9 + 0.2 * random()) : string.size * scale;
      place.set([at.x, at.y, at.z, radius], i * 4);
      // kind, phase, how far it swings (world units), softness of the edge relative to the radius
      shape.set([KIND[string.hang], line * 0.37 + t * 0.21 + random() * 0.04, 4 * t * (1 - t) * 0.07 * string.sag * scale, softness / radius], i * 4);
      color.set(string.colors[k % string.colors.length]).multiplyScalar(string.strength * (0.88 + 0.24 * random())).toArray(tint, i * 3);
    }
  });
  for (const ring of rings) {
    const distance = -ring.at[2];
    projectToWorld(at.set(...ring.at), eye, plane, at);
    for (let k = 0; k < ring.count; k++, i++) {
      place.set([at.x, at.y, at.z, 0.8 * blur * worldScale(1, plane)], i * 4);
      // kind, place on the ring, its radius, how steeply one looks up at it
      shape.set([KIND.ring, k / ring.count, ring.radius * worldScale(distance, plane), (ring.at[1] - eye) / distance], i * 4);
      color.set(ring.color).multiplyScalar(ring.strength).toArray(tint, i * 3);
    }
  }
  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(2, 2);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('place', new InstancedBufferAttribute(place, 4));
  geometry.setAttribute('shape', new InstancedBufferAttribute(shape, 4));
  geometry.setAttribute('tint', new InstancedBufferAttribute(tint, 3));
  geometry.instanceCount = total;

  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, gain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 place, shape;
      attribute vec3 tint;
      uniform float time, gain;
      varying vec2 vAt;
      varying vec3 vColor;
      varying vec2 vShape;
      void main() {
        float phase = shape.y * 6.2832;
        // the breeze moves the whole cord; each thing on it swings a little on its own
        float breeze = sin(time * 0.83 - phase) + 0.5 * sin(time * 1.37 - phase * 1.6);
        float own = sin(time * 2.1 + phase * 7.0) * (0.6 + 0.4 * sin(time * 0.29 + phase));
        float level = 1.0;
        float reach = 1.0 + shape.w;
        vec2 offset = vec2(breeze, 0.25 * breeze) * shape.z;
        vec2 p = position.xy;
        if (shape.x < 0.5) {
          reach = 2.6;
          // every bulb breathes, and now and then one has a loose contact
          level = 0.94 + 0.06 * sin(time * 1.9 + phase * 23.0) - 0.45 * smoothstep(0.985, 1.0, sin(time * 0.7 + phase * 31.0)) * step(0.0, sin(time * 37.0));
        } else if (shape.x < 1.5) {
          reach = 1.9;
          level = 0.92 + 0.08 * sin(time * 1.3 + phase * 11.0);
        } else if (shape.x > 2.5) {
          reach = 2.6;
          float turn = phase + time * 0.45;
          level = smoothstep(-0.05, 0.5, cos(turn));
          offset = shape.z * vec2(sin(turn), shape.w * cos(turn));
        }
        vAt = p * reach;
        vShape = shape.xw;
        vColor = tint * level * gain;
        float angle = shape.x < 0.5 || shape.x > 2.5 ? 0.0 : 0.07 * own + 0.05 * breeze;
        // things hang from the cord, one radius above their middle
        vec2 q = p * reach * place.w - vec2(0.0, place.w);
        if (shape.x > 1.5 && shape.x < 2.5) q.x *= 0.82 + 0.18 * sin(time * 1.7 + phase * 9.0);
        q = vec2(q.x * cos(angle) - q.y * sin(angle), q.x * sin(angle) + q.y * cos(angle)) + vec2(0.0, place.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(place.xyz + vec3(offset + q, 0.0), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying vec3 vColor;
      varying vec2 vShape;
      void main() {
        float r = length(vAt);
        if (vShape.x < 0.5 || vShape.x > 2.5) {
          float disc = smoothstep(1.0, 0.76, r) * (0.72 + 0.28 * smoothstep(0.35, 0.9, r));
          float halo = 0.16 * pow(max(0.0, 1.0 - r / 2.6), 2.5);
          gl_FragColor = vec4(vColor * (disc + halo), 0.55 * disc * min(1.0, vColor.r));
        } else if (vShape.x < 1.5) {
          float soft = min(vShape.y, 0.8);
          float body = smoothstep(1.0 + soft * 0.6, 1.0 - soft * 0.8, length(vAt * vec2(1.0, 1.08)));
          // the light inside sits low; the paper is darker towards its rim and its cap
          float inside = exp(-1.5 * dot(vAt - vec2(0.0, -0.18), vAt - vec2(0.0, -0.18)));
          vec3 paper = vColor * (0.34 + 0.95 * inside) * (1.0 - 0.45 * smoothstep(0.45, 1.0, vAt.y));
          paper += vec3(0.5, 0.34, 0.16) * pow(inside, 5.0) * dot(vColor, vec3(0.33));
          float halo = 0.13 * pow(max(0.0, 1.0 - r / 1.9), 2.0);
          gl_FragColor = vec4(paper * body + vColor * halo, body);
        } else {
          // a triangle, point down, seen through the same lens
          float soft = vShape.y;
          float edge = min(0.95 - vAt.y, dot(vec2(-abs(vAt.x), vAt.y), normalize(vec2(1.9, 0.95))) + 0.46);
          float flag = smoothstep(-soft * 0.8, soft * 0.8, edge);
          gl_FragColor = vec4(vColor * flag, flag);
        }
      }`,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  });
  const object = new Mesh(geometry, material);
  object.frustumCulled = false;
  // over its own layer and that layer's lamps, under the next layer
  object.renderOrder = layerOrder(layer) + 1.5;
  return {
    object,
    update(time, flash) {
      material.uniforms.time.value = time;
      material.uniforms.gain.value = 1 + flash * 0.6;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      object.removeFromParent();
    },
  };
}
