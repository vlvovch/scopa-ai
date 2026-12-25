// Life over the photographed backdrop: lamps that breathe, candles that
// flicker, glints that twinkle. One instanced draw call per backdrop layer.

import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type ColorRepresentation,
} from 'three';
import { layerOrder, projectToWorld, worldScale } from './backdrop';
import { seeded } from './random';
import type { SetLamp } from './set';

/** Extra glints scattered in a box of the set (bottles, glasses, leaves). */
export interface GlintArea {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  layer: number;
  count: number;
  color: ColorRepresentation;
}

interface FieldOptions {
  lamps: SetLamp[];
  glints: GlintArea[];
  eye: number;
  /** The backdrop layer these lights belong to, and the world z of its plane. */
  layer: number;
  plane: number;
  /** Radius of a bokeh disc as a fraction of the distance (as in the backdrop). */
  blur: number;
}

const KIND = { lamp: 0, candle: 1, glint: 2 } as const;

export class LightField {
  readonly object: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor({ lamps, glints, eye, layer, plane, blur }: FieldOptions) {
    const random = seeded(77 + layer);
    const all: SetLamp[] = lamps.filter((lamp) => lamp.layer === layer);
    for (const area of glints) {
      if (area.layer !== layer) continue;
      for (let i = 0; i < area.count; i++) {
        all.push({
          at: new Vector3(...area.min.map((low, axis) => low + (area.max[axis] - low) * random())),
          layer: area.layer,
          color: area.color,
          size: 0.8 + 0.25 * random(),
          live: 'glint',
        });
      }
    }
    const place = new Float32Array(all.length * 4);
    const tint = new Float32Array(all.length * 3);
    const mode = new Float32Array(all.length * 2);
    const world = new Vector3();
    const color = new Color();
    all.forEach((lamp, i) => {
      projectToWorld(lamp.at, eye, plane, world);
      place.set([world.x, world.y, world.z, blur * worldScale(1, plane) * lamp.size], i * 4);
      color.set(lamp.color).toArray(tint, i * 3);
      mode.set([KIND[lamp.live], random()], i * 2);
    });
    const geometry = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(2, 2);
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('place', new InstancedBufferAttribute(place, 4));
    geometry.setAttribute('tint', new InstancedBufferAttribute(tint, 3));
    geometry.setAttribute('mode', new InstancedBufferAttribute(mode, 2));
    geometry.instanceCount = all.length;
    const material = new ShaderMaterial({
      uniforms: { time: { value: 0 }, gain: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 place;
        attribute vec3 tint;
        attribute vec2 mode;
        uniform float time, gain;
        varying vec2 vAt;
        varying vec3 vColor;
        varying float vHalo;
        float wave(float speed, float shift) { return sin(time * speed + mode.y * 6.2832 * shift); }
        void main() {
          float level, reach = 1.0;
          if (mode.x < 0.5) {
            level = 0.2 + 0.035 * wave(0.9, 3.0) + 0.02 * wave(2.3, 5.0);
            reach = 3.4;
          } else if (mode.x < 1.5) {
            level = 0.3 + 0.12 * wave(7.1, 3.0) * wave(2.7, 7.0) + 0.08 * wave(13.7, 11.0) + 0.1 * wave(1.3, 5.0);
            reach = 2.2 + 0.25 * wave(3.1, 2.0);
          } else {
            level = 0.3 * pow(0.5 + 0.5 * wave(0.35 + mode.y * 0.8, 9.0), 3.0);
          }
          vHalo = reach;
          vColor = tint * max(level, 0.0) * gain;
          vAt = position.xy * reach;
          gl_Position = projectionMatrix * viewMatrix * vec4(place.xyz + vec3(position.xy * place.w * reach, 0.0), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt;
        varying vec3 vColor;
        varying float vHalo;
        void main() {
          float r = length(vAt);
          // the disc itself, a touch brighter at its rim, and around lamps a soft halo
          float disc = smoothstep(1.0, 0.72, r) * (0.78 + 0.22 * smoothstep(0.4, 0.9, r));
          float halo = vHalo > 1.5 ? 0.55 * pow(max(0.0, 1.0 - r / vHalo), 2.4) : 0.0;
          gl_FragColor = vec4(vColor * (disc + halo), 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
      blending: AdditiveBlending,
    });
    this.object = new Mesh(geometry, material);
    this.object.frustumCulled = false;
    // over its own layer, under the next one: the wall hides what is behind it
    this.object.renderOrder = layerOrder(layer) + 1;
  }

  update(time: number, gain: number): void {
    this.object.material.uniforms.time.value = time;
    this.object.material.uniforms.gain.value = gain;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
