// Six fibre-optic leads sweep across Relay's crown between copper sockets.
// They share one draw call. The tips stay put while the arcs trail the head.
import { BufferAttribute, Color, Mesh, Quaternion, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HOLD_BACK } from '../android/light';
import { relay } from '../ceramic/head';
import type { Humanoid } from '../rig/Humanoid';
import type { RigBone } from '../rig/skeleton';
import { SpringVector } from '../rig/spring';
import { surfaceMaterial } from '../sculpt/materials';
import { SurfaceProbe } from '../sculpt/place';
import { onLine, tubeAlong, turned, wayOf } from './tubes';
import { FIBRES } from './Voices';

const COPPER = { color: 0xd78354, metal: 0.78, roughness: 0.32 };
const PETROL = { color: 0x10353e, metal: 0.37, roughness: 0.28 };
const RADIUS = 0.055;

// Run the front lead just over the visor. Each following arc sweeps a
// little further back, with the highest point off centre like a quiff.
function path(probe: SurfaceProbe, i: number): Vector3[] {
  const u = i / (FIBRES.length - 1);
  function guide(x: number, y: number, z: number, lift: number) {
    const { at, normal } = probe.hit([x * 2, y * 2, z * 2], [-x, -y, -z]);
    return new Vector3(...at).addScaledVector(new Vector3(...normal), lift);
  }
  return [
    guide(0.74 + 0.23 * u, 0.75 - 0.32 * u, 0.43 - 0.86 * u, -0.052),
    guide(0.62 + 0.30 * u, 0.80 - 0.18 * u, 0.51 - 0.87 * u, 0.074),
    guide(0.19 + 0.18 * u, 0.87, 0.69 - 0.95 * u, 0.075 + 0.095 * u),
    guide(-0.32, 0.88, 0.78 - 0.93 * u, 0.094 + 0.24 * u),
    guide(-0.78, 0.66, 0.69 - 0.89 * u, 0.126 + 0.192 * u),
    guide(-0.99, 0.4, 0.47 - 0.87 * u, 0.097 + 0.081 * u),
    guide(-1, 0.26, 0.375 - 0.875 * u, -0.048),
  ];
}

function cable(probe: SurfaceProbe, i: number): BufferGeometry[] {
  const points = path(probe, i);
  const geometry = tubeAlong(points, { line: i, radius: RADIUS, rings: 28, sides: 10, surface: PETROL });

  function collar(t: number) {
    const socket = turned(
      [[0.079, -0.066], [0.083, -0.054], [0.083, 0.032], [0.075, 0.052], [0.059, 0.052]],
      12, onLine(points, t, new Vector3()), wayOf(points, t, new Vector3()), COPPER,
    );
    const count = socket.getAttribute('position').count;
    socket.setAttribute('cable', new BufferAttribute(new Float32Array(count * 2).fill(-1), 2));
    socket.setAttribute('cableAxis', new BufferAttribute(new Float32Array(count * 3), 3));
    return socket;
  }

  return [geometry, collar(0.071), collar(0.933)];
}

const VERTEX_PARS = /* glsl */ `
#include <common>
attribute vec2 cable; // progress, line index (-1 for sockets)
attribute vec3 cableAxis;
uniform vec3 maneLag;
uniform vec3 fibres[ ${FIBRES.length} ];
varying vec2 vCable;
varying vec3 vTint, vAxis;
`;
const VERTEX = /* glsl */ `
#include <begin_vertex>
{
  float flex = max(0.0, 1.0 - pow(abs(cable.x - 0.5) / 0.4, 2.0));
  transformed += maneLag * flex * flex;
  vCable = cable;
  vTint = fibres[int(max(0.0, cable.y))];
  vAxis = normalMatrix * cableAxis;
}
`;
const FRAGMENT_PARS = /* glsl */ `
#include <common>
uniform vec3 route;
varying vec2 vCable;
varying vec3 vTint, vAxis;
`;
const GLOW = /* glsl */ `
#include <emissivemap_fragment>
if (vCable.y > -0.5) {
  vec3 side = cross(normalize(vViewPosition), vAxis);
  float off = dot(normal, side) * inversesqrt(max(dot(side, side), 0.0001));
  float core = exp(-off * off * 21.0);
  float delta = vCable.x - route.y * 1.65;
  float pulse = (1.0 - step(0.5, abs(vCable.y - route.x))) * route.z * exp(-delta * delta * 48.0);
  totalEmissiveRadiance += vTint * (0.016 + 0.55 * core + pulse * (1.56 + 2.2 * core));
  totalEmissiveRadiance += vec3(0.86, 1.0, 0.97) * core * pulse;
}
`;

const inverse = new Quaternion();

export class Mane {
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly head: RigBone;
  private readonly lag = new Vector3();
  private readonly weight = new SpringVector();
  private readonly weightRest: Vector3;
  private settled = false;

  constructor(figure: Humanoid, route: Vector3) {
    const material = surfaceMaterial('low');
    const base = material.onBeforeCompile;
    const fibres = FIBRES.map((tint) => new Color(tint));
    material.onBeforeCompile = (shader, renderer) => {
      base.call(material, shader, renderer);
      Object.assign(shader.uniforms, { maneLag: { value: this.lag }, route: { value: route }, fibres: { value: fibres } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_PARS).replace('#include <begin_vertex>', VERTEX);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', FRAGMENT_PARS)
        .replace('#include <emissivemap_fragment>', GLOW)
        .replace('vec3 totalDiffuse =', HOLD_BACK);
    };
    material.customProgramCacheKey = () => 'table3d-openrouter-mane';
    const probe = new SurfaceProbe(relay);
    const pieces = FIBRES.flatMap((_, i) => cable(probe, i));
    this.mesh = new Mesh(mergeGeometries(pieces), material);
    this.mesh.name = 'openrouter-cables';
    pieces.forEach((piece) => piece.dispose());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.head = figure.skeleton.get('head');
    this.weightRest = new Vector3(-0.2, 1.1, -0.2).add(new Vector3(...figure.spec.plan.head));
    this.weight.frequency = 1.9;
    this.weight.damping = 0.48;
    figure.addToHead(this.mesh);
  }

  update(dt: number): void {
    const { head, weight, lag } = this;
    head.carry(this.weightRest, lag);
    if (this.settled) weight.step(lag, dt);
    else weight.settle(lag);
    this.settled = true;
    lag.subVectors(weight.value, lag).applyQuaternion(inverse.copy(head.rotation).invert()).multiplyScalar(0.33).clampLength(0, 0.055);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
