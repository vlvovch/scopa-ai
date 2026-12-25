// What moves on the terrace besides the lamps: the moon's glitter on the
// water, and a few fireflies in the garden.

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { layerOrder, projectToWorld, worldScale } from './kit/backdrop';
import { seeded } from './kit/random';
import type { Prop } from './kit/VenueScene';
import { TERRAZZA_EYE, moonPath, onSea } from './terrazzaView';

/** Short flashes of moonlight on the swell, each a small disc of the lens. `plane` and `blur` as for the backdrop. */
export function glitter(count: number, plane: number, blur: number): Prop {
  const random = seeded(88);
  const place = new Float32Array(count * 4);
  const trait = new Float32Array(count * 2);
  const at = new Vector3();
  for (let i = 0; i < count; i++) {
    const { u, v } = moonPath(random);
    projectToWorld(at.set(...onSea(u, v)), TERRAZZA_EYE, plane, at);
    place.set([at.x, at.y, at.z, blur * worldScale(1, plane) * (0.35 + 0.5 * random())], i * 4);
    trait.set([random(), random()], i * 2);
  }
  const quad = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('place', new InstancedBufferAttribute(place, 4));
  geometry.setAttribute('trait', new InstancedBufferAttribute(trait, 2));
  geometry.instanceCount = count;
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, color: { value: new Color(0xffd79a) }, gain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 place;
      attribute vec2 trait;
      uniform float time, gain;
      varying vec2 vAt;
      varying float vLight;
      void main() {
        vAt = position.xy;
        // most of the time a wave points elsewhere
        float wave = sin(time * (0.9 + 1.3 * trait.x) + trait.y * 6.2832) * 0.5 + 0.5;
        vLight = gain * 0.62 * pow(wave, 7.0);
        vec3 at = place.xyz + vec3(position.xy * place.w, 0.0);
        at.x += 0.05 * sin(time * 0.7 + trait.y * 40.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying vec2 vAt;
      varying float vLight;
      void main() {
        gl_FragColor = vec4(color * vLight * smoothstep(1.0, 0.7, length(vAt)), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
    blending: AdditiveBlending,
  });
  const object = new Mesh(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = layerOrder(0) + 1;
  return {
    object,
    update(time, flash) {
      material.uniforms.time.value = time;
      material.uniforms.gain.value = 1 + flash;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      object.removeFromParent();
    },
  };
}

/** Fireflies wandering at the sides of the table; each glows for a moment, then is dark for a while. */
export function fireflies(count: number): Prop {
  const random = seeded(19);
  const home = new Float32Array(count * 3);
  const trait = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // left and right in turn, behind the table; never in front of the opponent or the cards
    const side = i % 2 ? 1 : -1;
    home.set([side * (3.4 + 6.2 * random()), 0.4 + 4.4 * random(), -11 + 5.6 * random()], i * 3);
    trait.set([random(), random(), random()], i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(home, 3));
  geometry.setAttribute('trait', new BufferAttribute(trait, 3));
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, pixels: { value: 720 }, gain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 trait;
      uniform float time, pixels, gain;
      varying float vLight;
      void main() {
        float phase = trait.x * 6.2832, pace = 0.16 + 0.14 * trait.y;
        vec3 at = position + vec3(
          1.3 * sin(time * pace + phase) + 0.45 * sin(time * pace * 2.7 + phase * 3.0),
          0.7 * sin(time * pace * 1.4 + phase * 2.0) + 0.2 * sin(time * pace * 4.1 + phase),
          0.8 * cos(time * pace * 0.9 + phase * 1.7));
        // a slow swell of light, about a third of the time
        float cycle = sin(time * (0.55 + 0.4 * trait.z) + phase * 5.0);
        vLight = gain * smoothstep(0.25, 0.85, cycle);
        vec4 view = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = 0.62 * projectionMatrix[1][1] * pixels / -view.z;
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float body = smoothstep(0.16, 0.05, r), halo = pow(max(0.0, 1.0 - r), 3.0);
        gl_FragColor = vec4((vec3(1.5, 1.6, 0.55) * body + vec3(0.5, 0.6, 0.08) * halo * 0.55) * vLight, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const object = new Points(geometry, material);
  object.frustumCulled = false;
  object.onBeforeRender = (renderer) => {
    material.uniforms.pixels.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
  };
  return {
    object,
    update(time, flash) {
      material.uniforms.time.value = time;
      material.uniforms.gain.value = 1 + flash;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      object.removeFromParent();
    },
  };
}
