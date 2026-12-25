// The mane: a loom of light guides, thick round cables of tinted glass. Each
// is plugged into a socket on the hairline, arches back over the crown and
// ends in the bridge at the nape (skull.ts). Every cable belongs to one of
// the six voices and carries the light of its lamp (Voices.ts). They are
// laid out once; from then on the shader bends them after the head and lets
// the light run in them.

import { BufferAttribute, Mesh, Quaternion, Vector3, type BufferGeometry, type Color, type MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FaceShape } from '../android/faceForm';
import { HOLD_BACK } from '../android/light';
import type { Humanoid } from '../rig/Humanoid';
import type { RigBone } from '../rig/skeleton';
import { SpringVector } from '../rig/spring';
import { surfaceMaterial } from '../sculpt/materials';
import { seededRandom } from '../sculpt/noise';
import type { Surface } from '../sculpt/sdf';
import { VOICES } from './body';
import { CORAL, GILT, GUNMETAL, PETROL, VIOLET } from './palette';
import { frameOf, Skull, wayAcross } from './skull';
import { onLine, tubeAlong, turned, wayOf } from './tubes';

interface Cable {
  points: Vector3[];
  radius: number;
  surface: Partial<Surface>;
  voice: number;
  /** How much it swings in the middle of its way. */
  loose: number;
  phase: number;
  /** Where a sleeve sits on it, 0 = none. */
  sleeve: number;
}

/** Glass of the cables, mostly violet, and the voice that speaks in each: neighbours differ. */
const DEEP: Partial<Surface> = { ...VIOLET, roughness: 0.24 };
const LIGHT: Partial<Surface> = { color: 0x7d55b4, roughness: 0.24, scatter: 0.2 };
const TEAL: Partial<Surface> = { ...PETROL, roughness: 0.24 };
const RED: Partial<Surface> = { ...CORAL, roughness: 0.28 };
const LOOM: readonly (readonly [glass: Partial<Surface>, voice: number])[] = [
  [DEEP, 1], [LIGHT, 5], [DEEP, 3], [TEAL, 4], [DEEP, 0], [LIGHT, 2], [DEEP, 5], [LIGHT, 3], [RED, 0], [LIGHT, 2], [DEEP, 1], [LIGHT, 4],
  [TEAL, 3], [LIGHT, 5], [DEEP, 0], [LIGHT, 2], [DEEP, 4],
];

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const bell = (x: number, middle: number, width: number): number => Math.exp(-(((x - middle) / width) ** 2));
const STEPS = 12;

/** Every other cable lies in the upper layer and arches higher, so that one looks between them. */
function layCable(skull: Skull, u: number, high: boolean): Vector3[] {
  const { root, crown, end, front } = wayAcross(u);
  const over = crown.multiplyScalar(2).addScaledVector(root, -0.5).addScaledVector(end, -0.5);
  // The wave above the forehead is highest at the parting
  const wave = front * mix(1.2, 0.15, u ** 0.8);
  const points: Vector3[] = [skull.towards(root, 0.02)];
  for (let i = 1; i <= STEPS; i++) {
    const s = i / STEPS, r = 1 - s;
    const way = root.clone().multiplyScalar(r * r).addScaledVector(over, 2 * r * s).addScaledVector(end, s * s);
    const arch = Math.sin(Math.PI * s) ** 0.6;
    points.push(skull.towards(way, 0.05 + (high ? 0.12 : 0.02) * arch + (high ? 0.3 : 0.2) * wave * bell(s, 0.24, 0.2)));
  }
  return points;
}

function loom(skull: Skull): Cable[] {
  const random = seededRandom(23);
  return LOOM.map(([surface, voice], i) => {
    const u = i / (LOOM.length - 1), high = i % 2 === 1;
    return {
      points: layCable(skull, u, high), radius: high ? 0.054 : 0.05, surface, voice,
      loose: high ? 0.9 : 0.4, phase: random(), sleeve: i % 3 === 1 ? 0.3 + 0.2 * random() : 0,
    };
  });
}

/** What the shader has to know of each vertex, the same for a whole piece unless `along` is given. */
function mark(geometry: BufferGeometry, o: { t?: number; loose?: number; phase?: number; voice?: number; along?: Float32Array; axis?: Float32Array }): BufferGeometry {
  const { t = 0, loose = 0, phase = 0, voice = -1, along, axis } = o;
  const count = geometry.getAttribute('position').count;
  const data = new Float32Array(count * 4), voices = new Float32Array(count);
  for (let i = 0; i < count; i++) data.set([along ? along[i * 2] : t, along ? along[i * 2 + 1] : 0, phase, loose], i * 4);
  voices.fill(voice);
  geometry.setAttribute('cable', new BufferAttribute(data, 4));
  geometry.setAttribute('cableVoice', new BufferAttribute(voices, 1));
  geometry.setAttribute('cableAxis', new BufferAttribute(axis ?? new Float32Array(count * 3), 3));
  return geometry;
}

const at = new Vector3(), way = new Vector3();

function cableParts(cable: Cable): BufferGeometry[] {
  const { points, radius: r, surface, voice, loose, phase, sleeve } = cable;
  const { geometry, along, axis } = tubeAlong(points, {
    radius: () => r, rings: 22, sides: loose > 0.5 ? 10 : 8, surface,
    // Less light reaches the roots
    open: (t) => mix(0.6, 1, Math.min(1, t * 8)),
  });
  const socket = turned(
    [[r * 1.24, -0.05], [r * 1.24, 0.025], [r * 1.16, 0.038], [r, 0.038]], 12,
    onLine(points, 0, at), wayOf(points, 0.01, way), GUNMETAL,
  );
  const parts = [mark(geometry, { loose, phase, voice, along, axis }), mark(socket, {})];
  if (sleeve > 0) {
    const place = { t: sleeve, loose };
    onLine(points, sleeve, at);
    wayOf(points, sleeve, way);
    parts.push(
      mark(turned([[r, -0.11], [r * 1.22, -0.1], [r * 1.22, 0.1], [r, 0.11]], 12, at, way, GUNMETAL), place),
      mark(turned([[r * 1.2, -0.022], [r * 1.36, -0.016], [r * 1.36, 0.016], [r * 1.2, 0.022]], 12, at, way, GILT), place),
    );
  }
  return parts;
}

const VERTEX_PARS = /* glsl */ `
#include <common>
/** Share of the way, length so far, phase, how loose; its voice (-1: metal); its direction. */
attribute vec4 cable;
attribute float cableVoice;
attribute vec3 cableAxis;
varying vec2 vCable;
varying vec3 vCableLight;
varying vec3 vCableAxis;
/** Where the middle of a cable is behind the head, in its own frame; and the time. */
uniform vec3 maneLag;
uniform float maneTime;
uniform vec3 maneVoice[ ${VOICES.length} ];
`;
const VERTEX = /* glsl */ `
#include <begin_vertex>
{
  // Both ends are plugged in
  float free = 4.0 * cable.x * ( 1.0 - cable.x ) * cable.w;
  transformed += maneLag * free;
  float stir = maneTime * 1.1 + cable.z * 40.0;
  transformed += vec3( sin( stir ), 0.4 * sin( stir * 1.3 ), sin( stir * 0.7 ) ) * 0.006 * free;
  vCable = cable.yz;
  vCableLight = cableVoice < -0.5 ? vec3( 0.0 ) : maneVoice[ int( cableVoice + 0.5 ) ];
  vCableAxis = normalMatrix * cableAxis;
}
`;
const FRAGMENT_PARS = /* glsl */ `
#include <common>
varying vec2 vCable;
varying vec3 vCableLight;
varying vec3 vCableAxis;
/** How far the pulses have run (units), how bright they are, and the light of the fibres themselves. */
uniform vec3 maneLight;
`;
const GLOW = /* glsl */ `
#include <emissivemap_fragment>
if ( dot( vCableAxis, vCableAxis ) > 0.01 ) {
  // Place across the cable as the eye sees it: 0 in the middle, 1 at the outline
  float off = abs( dot( normal, normalize( cross( normalize( vViewPosition ), vCableAxis ) ) ) );
  float fibre = exp( - off * off * 14.0 ), glass = 1.0 - off * off;
  // Tinted glass is darkest where one looks through most of its wall
  diffuseColor.rgb *= 0.5 + 0.6 * glass;
  // One pulse every so often: it swells up and dies away over a hand's breadth
  float place = fract( ( vCable.x - maneLight.x ) / 1.3 + vCable.y );
  float pulse = pow( place, 9.0 ) * smoothstep( 1.0, 0.86, place );
  totalEmissiveRadiance += vCableLight * ( fibre * ( maneLight.z + 1.5 * maneLight.y * pulse ) + ( 0.45 * maneLight.y * pulse + 0.06 ) * glass );
}
`;

const inverse = new Quaternion();

export class Mane {
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly head: RigBone;
  private readonly lag = { value: new Vector3() };
  private readonly time = { value: 0 };
  private readonly light = { value: new Vector3(0, 0.5, 0.03) };
  /** A weight on the crown: it comes after the head. */
  private readonly weight = new SpringVector();
  private readonly weightRest: Vector3;
  private settled = false;

  /** `voices`: the light of each of them, as it is now. */
  constructor(figure: Humanoid, face: FaceShape, voices: readonly Color[]) {
    const material = surfaceMaterial('low');
    const base = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      base.call(material, shader, renderer);
      Object.assign(shader.uniforms, { maneLag: this.lag, maneTime: this.time, maneLight: this.light, maneVoice: { value: voices } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_PARS).replace('#include <begin_vertex>', VERTEX);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', FRAGMENT_PARS)
        .replace('#include <emissivemap_fragment>', GLOW)
        .replace('vec3 totalDiffuse =', HOLD_BACK);
    };
    material.customProgramCacheKey = () => 'table3d-openrouter-mane';
    const skull = new Skull(face);
    const pieces = [...frameOf(skull).map((bar) => mark(bar, {})), ...loom(skull).flatMap(cableParts)];
    this.mesh = new Mesh(mergeGeometries(pieces), material);
    pieces.forEach((piece) => piece.dispose());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.head = figure.skeleton.get('head');
    this.weightRest = new Vector3(-0.2, 1.1, -0.2).add(new Vector3(...figure.spec.plan.head));
    this.weight.frequency = 1.9;
    this.weight.damping = 0.32;
    figure.addToHead(this.mesh);
  }

  /** `busy`: 0 at rest .. 1 thinking: the pulses run, and stand still the moment it is over. */
  update(dt: number, time: number, busy: number): void {
    const { head, weight, lag } = this;
    head.carry(this.weightRest, lag.value);
    if (this.settled) weight.step(lag.value, dt);
    else weight.settle(lag.value);
    this.settled = true;
    lag.value.subVectors(weight.value, lag.value).applyQuaternion(inverse.copy(head.rotation).invert()).multiplyScalar(0.5).clampLength(0, 0.16);
    this.time.value = time;
    const { value } = this.light;
    value.x = (value.x + dt * (0.14 + 2.4 * busy)) % 1.3;
    value.y = 1 + 0.3 * busy;
    value.z = 0.8;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
