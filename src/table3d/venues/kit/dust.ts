// Dust in the lamplight: a few motes drifting between the table and the lamp.

import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, type ColorRepresentation } from 'three';
import { seeded } from './random';

export class Dust {
  readonly object: Points<BufferGeometry, ShaderMaterial>;

  constructor(count: number, color: ColorRepresentation) {
    const random = seeded(5);
    const position = new Float32Array(count * 3);
    const trait = new Float32Array(count * 3);
    for (let i = 0; i < position.length; i++) {
      position[i] = random();
      trait[i] = random();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('trait', new BufferAttribute(trait, 3));
    const material = new ShaderMaterial({
      uniforms: { time: { value: 0 }, pixels: { value: 720 }, color: { value: new Color(color) }, gain: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 trait;
        uniform float time, gain, pixels;
        varying float vLight;
        const vec3 LOW = vec3(-8.0, 0.3, -8.5), SIZE = vec3(16.0, 8.0, 10.0);
        void main() {
          // drift upwards in the lamp's warmth and wrap around inside the box
          vec3 p = position;
          p.y += time * (0.006 + 0.012 * trait.x);
          p.x += time * 0.004 * (trait.y - 0.3);
          p = fract(p);
          vec3 edge = smoothstep(0.0, 0.12, p) * smoothstep(1.0, 0.88, p);
          vec3 world = LOW + p * SIZE;
          float phase = trait.z * 6.2832;
          world += 0.25 * vec3(sin(time * 0.23 + phase), 0.6 * sin(time * 0.31 + phase * 2.0), cos(time * 0.19 + phase));
          // a mote flashes when it turns its flat side to the lamp
          float glint = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(time * (0.5 + trait.x) + phase * 3.0), 4.0);
          float beam = smoothstep(7.5, 1.0, length(world.xz - vec2(-1.2 + world.y * -0.15, -0.6)));
          vLight = 0.42 * gain * glint * beam * edge.x * edge.y * edge.z * (0.4 + 0.6 * trait.y);
          vec4 view = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * view;
          float radius = 0.012 + 0.026 * trait.x * trait.x;
          gl_PointSize = max(1.5, radius * projectionMatrix[1][1] * pixels / -view.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        varying float vLight;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(color * vLight * smoothstep(1.0, 0.1, r), 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.object = new Points(geometry, material);
    this.object.frustumCulled = false;
    this.object.onBeforeRender = (renderer) => {
      material.uniforms.pixels.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    };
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
