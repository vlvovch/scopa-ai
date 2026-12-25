// The glass cranium with the night sky inside (nightSky.ts), and what goes
// on in that sky: it turns slowly, races while something is being worked
// out, goes dim with the heart, has its dawns and its thunderstorms, and now
// and then a star falls. All this is there to be read from across the table,
// where a smile is five pixels wide.

import { BufferAttribute, Matrix3, Mesh, MeshStandardMaterial, Vector3, Vector4, type SkinnedMesh } from 'three';
import type { Humanoid } from '../rig/Humanoid';
import { HOLD_BACK } from '../android/light';
import { compile } from '../sculpt/field';
import { FADE, PEARLY } from './head';
import { SKY_LIGHT, SKY_OUT, SKY_PARS, SKY_SURFACE } from './nightSky';

/** The ellipsoid that comes closest to the cranium (head.ts). */
const CENTRE = [0, 0.29, -0.08] as const;
const RADII = [0.74, 0.87, 0.9] as const;
/** Two places on the course of the milky way: where the pearl of the forehead runs out, and beyond the crown. */
const STREAM = [[0.27, 0.72, 0.72], [-0.08, 1.05, -0.45]] as const;

/** The stars turn about this direction, which the player sees on the dome: a sky with a pole star. */
const POLE = new Vector3(-0.34, 0.78, 0.52).normalize();

interface World {
  radius: number;
  distance: number;
  /** Seconds for one turn, and where on its way it starts (turns). */
  period: number;
  start: number;
  color: readonly [number, number, number];
  /** Square to its orbit. */
  axis: Vector3;
}

const WORLDS: readonly World[] = [
  { radius: 0.082, distance: 0.36, period: 58, start: 0.85, color: [1.25, 1.16, 0.98], axis: new Vector3(0.24, 0.93, 0.27).normalize() },
  { radius: 0.034, distance: 0.5, period: -31, start: 0.62, color: [1.1, 0.62, 0.86], axis: new Vector3(-0.38, 0.86, 0.33).normalize() },
];

/** Seconds a shooting star takes, and how far it flies (radians). */
const FALL = 1.15;
const FLIGHT = 3;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export class Dome {
  private readonly material: MeshStandardMaterial;
  private readonly state = new Vector4(0, 0, 1, 0);
  private readonly heart = new Vector3();
  private readonly tint = new Vector3(1, 1, 1);
  private readonly worlds: { spec: World; place: Vector4; across: Vector3; ahead: Vector3; turn: number }[];
  private readonly meteorAt = { value: new Vector3() };
  private readonly meteorWay = { value: new Vector3() };
  private readonly meteorLight = { value: 0 };
  /** Seconds since the last star fell. */
  private fallen = Infinity;
  private falls = 0;
  private wished = false;
  private pace = 0;

  /** Takes over the part 'dome' of the sculpture. It belongs to the head alone, so it needs no skin. `plain`: fewer stars. */
  constructor(private readonly figure: Humanoid, sculpted: SkinnedMesh, plain: boolean) {
    const { geometry } = sculpted;
    const [x, y, z] = figure.spec.plan.head;
    geometry.translate(-x, -y, -z);
    const border = compile(PEARLY.node), at = geometry.getAttribute('position').array;
    const beyond = Float32Array.from({ length: at.length / 3 }, (_, i) => border.at(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]));
    geometry.setAttribute('beyondFace', new BufferAttribute(beyond, 1));
    sculpted.removeFromParent();
    this.worlds = WORLDS.map((spec) => {
      const across = new Vector3(0, 0, 1).cross(spec.axis).normalize();
      return { spec, place: new Vector4(0, 0, 0, spec.radius), across, ahead: across.clone().cross(spec.axis), turn: spec.start };
    });
    const east = new Vector3(0, 0, 1).cross(POLE).normalize(), south = east.clone().cross(POLE);
    const [from, over] = STREAM.map((p) => new Vector3(...p.map((v, i) => (v - CENTRE[i]) / RADII[i])).normalize());
    this.material = new MeshStandardMaterial({ color: 0x02030c, roughness: 0.17, metalness: 0, envMapIntensity: 0.45, transparent: true, premultipliedAlpha: true });
    if (plain) this.material.defines = { ...this.material.defines, PLAIN_SKY: '' };
    const uniforms = {
      skyCentre: { value: new Vector3(...CENTRE) },
      skyRadii: { value: new Vector3(...RADII) },
      skyFrame: { value: new Matrix3().set(east.x, east.y, east.z, POLE.x, POLE.y, POLE.z, south.x, south.y, south.z) },
      skyState: { value: this.state },
      heartColor: { value: this.heart },
      skyTint: { value: this.tint },
      streamFrom: { value: from },
      streamPole: { value: from.clone().cross(over).normalize() },
      world: { value: this.worlds.map(({ place }) => place) },
      worldLight: { value: WORLDS.map(({ color }) => new Vector3(...color)) },
      orbit: { value: WORLDS.map(({ axis }) => axis) },
      meteorAt: this.meteorAt,
      meteorWay: this.meteorWay,
      meteorLight: this.meteorLight,
    };
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float beyondFace;\nvarying vec3 vAt, vRay, vOut;\nvarying float vBeyond;')
        .replace('#include <fog_vertex>', `#include <fog_vertex>
vAt = position;
vOut = normal;
vBeyond = beyondFace;
vRay = transpose( mat3( modelViewMatrix ) ) * mvPosition.xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `const float FADE = ${FADE.toFixed(3)};\n${SKY_PARS}\nvoid main() {`)
        .replace('#include <metalnessmap_fragment>', SKY_SURFACE)
        .replace('#include <emissivemap_fragment>', SKY_LIGHT)
        .replace('vec3 totalDiffuse =', HOLD_BACK)
        .replace('#include <opaque_fragment>', SKY_OUT)
        .replace('#include <premultiplied_alpha_fragment>', '');
    };
    this.material.customProgramCacheKey = () => 'table3d-gemini-dome';
    const glass = new Mesh(geometry, this.material);
    glass.castShadow = true;
    figure.addToHead(glass);
  }

  /**
   * Every frame. `prop` (something is being worked out) makes the stars race, `wag` below 0 makes them dim, and each
   * time `prop2` rises above a half a star falls. `prop3` is the weather: up to 1 a rosy dawn, down to -1 a thunderstorm.
   */
  update(dt: number, time: number): void {
    const { figure, state } = this;
    const racing = clamp(figure.value('prop'), 0, 1.2), glow = clamp(figure.value('wag'), -1, 1.2);
    this.pace += (racing - this.pace) * (1 - Math.exp(-3 * dt));
    state.x += dt * (0.05 + 1.5 * this.pace * this.pace);
    state.y = clamp(this.pace * 1.15 - 0.12, 0, 1);
    state.z = glow < 0 ? 1 + 0.88 * glow : 1 + 0.15 * glow;
    state.w = time;
    this.weather(clamp(figure.value('prop3'), -1, 1), time);
    for (const world of this.worlds) {
      const { spec, place, across, ahead } = world;
      world.turn = (world.turn + (dt * (1 + 7 * this.pace * this.pace)) / spec.period) % 1;
      const a = world.turn * 2 * Math.PI, c = Math.cos(a) * spec.distance, s = Math.sin(a) * spec.distance;
      place.set(across.x * s + ahead.x * c, across.y * s + ahead.y * c, across.z * s + ahead.z * c, spec.radius);
    }
    this.fall(dt);
  }

  private weather(sky: number, time: number): void {
    const dawn = Math.max(0, sky), storm = Math.max(0, -sky), power = this.state.z;
    // Lightning: two uneven rhythms that rarely meet
    const flash = storm * Math.max(0, Math.sin(time * 2.3) * Math.sin(time * 5.1 + 1)) ** 10;
    const light = (0.35 + 0.65 * power) * (1 + 0.15 * dawn + 7 * flash);
    this.heart.set(0.05 + 0.42 * dawn + 0.24 * storm, 0.085 + 0.045 * dawn - 0.07 * storm, 0.34 - 0.04 * dawn - 0.22 * storm).multiplyScalar(light);
    this.tint.set(1 + 0.12 * dawn + 0.05 * storm, 1 - 0.12 * dawn - 0.6 * storm, 1 - 0.1 * dawn - 0.45 * storm);
  }

  private fall(dt: number): void {
    const wish = this.figure.value('prop2') > 0.5;
    if (wish && !this.wished) {
      this.fallen = 0;
      this.falls++;
    }
    this.wished = wish;
    this.fallen += dt;
    const t = this.fallen / FALL;
    this.meteorLight.value = t < 1 ? Math.min(1, t * 8) * Math.min(1, (1 - t) * 4) : 0;
    if (t >= 1) return;
    // Over the front of the dome, from one side to the other, alternating
    const side = this.falls % 2 ? 1 : -1;
    const a = (t - 0.5) * FLIGHT;
    const at = this.meteorAt.value.set(side * Math.sin(a), 0.62 * Math.cos(a) - side * 0.22 * Math.sin(a), 0.78 * Math.cos(a)).normalize();
    this.meteorWay.value.set(side * Math.cos(a), -0.62 * Math.sin(a) - side * 0.22 * Math.cos(a), -0.78 * Math.sin(a));
    this.meteorWay.value.addScaledVector(at, -this.meteorWay.value.dot(at)).normalize();
  }

  dispose(): void {
    // The geometry is the sculpture's, which the figure frees itself
    this.material.dispose();
  }
}
