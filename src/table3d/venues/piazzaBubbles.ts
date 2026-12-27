// Soap bubbles that a child is blowing somewhere behind the table.

import {
  CustomBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { between, seeded } from './kit/random';
import type { Prop } from './kit/VenueScene';

/** Bubbles rise on both sides of the opponent, never in front of the face and never over the cards. */
export function soapBubbles(count: number): Prop {
  const random = seeded(64);
  const place = new Float32Array(count * 4);
  const trait = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    // behind the chair, clear of the head; the inner ones are what a phone shows
    place.set([side * between(random, 3.4, i % 4 < 2 ? 4.6 : 8), between(random, -9, -6), random(), between(random, 0.13, 0.34)], i * 4);
    trait.set([random(), between(random, 0.75, 1.25)], i * 2);
  }
  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(2, 2);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('place', new InstancedBufferAttribute(place, 4));
  geometry.setAttribute('trait', new InstancedBufferAttribute(trait, 2));
  geometry.instanceCount = count;
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, gain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 place; // x, z, where on its way up, radius
      attribute vec2 trait; // phase, pace
      uniform float time;
      varying vec2 vAt;
      varying float vPhase, vShow;
      const float LOW = -2.4, RISE = 9.0;
      void main() {
        float way = fract(place.z + time * 0.016 * trait.y);
        float phase = trait.x * 6.2832;
        vec3 at = vec3(place.x, LOW + RISE * way, place.y);
        at.x += 0.45 * sin(time * 0.33 + phase) + 0.2 * sin(time * 0.71 + phase * 2.0);
        at.z += 0.3 * sin(time * 0.27 + phase * 3.0);
        // still wobbling from the ring it was blown through
        float wobble = 0.035 * sin(time * 3.1 + phase * 5.0);
        vAt = position.xy * 1.08;
        vPhase = trait.x;
        vShow = smoothstep(0.0, 0.08, way) * smoothstep(1.0, 0.94, way);
        vec4 view = viewMatrix * vec4(at, 1.0);
        view.xy += vAt * place.w * vec2(1.0 + wobble, 1.0 - wobble);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time, gain;
      varying vec2 vAt;
      varying float vPhase, vShow;
      void main() {
        float r2 = dot(vAt, vAt);
        float r = sqrt(r2);
        float disc = smoothstep(1.02, 0.95, r);
        if (disc <= 0.0) discard;
        float z = sqrt(max(0.0, 1.0 - r2));
        float rim = pow(1.0 - z, 2.2);
        // the film is thin at the top and thick at the bottom, and it swirls
        float film = 1.6 + 1.1 * (-vAt.y) + 0.5 * sin(vAt.x * 3.0 + time * 0.5 + vPhase * 20.0) + 1.3 * (1.0 - z);
        vec3 sheen = 0.5 + 0.5 * cos(6.2832 * (film * vec3(0.8, 1.0, 1.22) + vPhase));
        vec3 light = mix(vec3(0.75, 0.6, 0.85), sheen, 0.75) * (0.045 + 0.62 * rim);
        // the bright sky mirrored near the top, and upside down in the far wall of the bubble
        vec2 a = (vAt - vec2(-0.42, 0.5)) * mat2(0.8, 0.6, -0.6, 0.8);
        vec2 b = (vAt - vec2(0.44, -0.52)) * mat2(0.8, 0.6, -0.6, 0.8);
        light += vec3(1.25, 1.1, 0.95) * smoothstep(1.0, 0.35, length(a / vec2(0.1, 0.24)));
        light += vec3(0.6, 0.45, 0.4) * smoothstep(1.0, 0.2, length(b / vec2(0.07, 0.17)));
        gl_FragColor = vec4(light * gain, 0.05 + 0.3 * rim) * disc * vShow;
      }`,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const object = new Mesh(geometry, material);
  object.frustumCulled = false;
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
