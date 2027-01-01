// The heart of an android. CoreLens is the lens in the chest: a dome of dark
// glass, and under it a hollow with a light at the bottom. The hollow is
// worked out in the shader from the direction of the look, so it has depth
// from every side. Heartbeat makes it live.

import { BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Humanoid } from '../rig/Humanoid';
import { facing } from '../sculpt/place';
import type { CoreSeat } from './body';
import type { InnerLight } from './light';

const RINGS = 8;
const SPOKES = 40;

const LIGHT = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 into = normalize( vLensInto );
  // Bent towards the axis, as by glass
  into = normalize( into + vec3( 0.0, 0.0, -0.55 ) );
  vec2 slide = into.xy / max( 0.2, - into.z );
  vec2 floor_ = ( vLensAt + slide * 0.7 * lensSize.x ) / lensSize;
  vec2 rim = ( vLensAt + slide * 0.4 * lensSize.x ) / lensSize;
  float r = pow( pow( abs( rim.x ), lensPower ) + pow( abs( rim.y ), lensPower ), 1.0 / lensPower );
  float q = pow( pow( abs( floor_.x ), lensPower ) + pow( abs( floor_.y ), lensPower ), 1.0 / lensPower );
  float soft = fwidth( r ) + 0.015;
  // Fine blades on the wall of the hollow, lit from below
  float blades = 0.6 + 0.4 * cos( atan( rim.y, rim.x ) * 32.0 );
  float wall = smoothstep( 0.98, 0.35, r ) * smoothstep( 0.3, 0.5, r ) * blades;
  float ring = smoothstep( 0.035 + soft, 0.035 - soft, abs( r - 0.72 ) );
  vec3 light = lensOuter * ( 0.16 * wall + 0.7 * ring + 0.9 * exp( - q * q * 3.2 ) ) + lensHot * 1.7 * exp( - q * q * 11.0 );
  totalEmissiveRadiance += light * lensLevel;
}
`;

export class CoreLens {
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly level = { value: 0.3 };

  constructor(figure: Humanoid, { look, at, normal }: CoreSeat, color: number) {
    const material = new MeshStandardMaterial({ color: 0x0c0806, roughness: 0.08, metalness: 0 });
    const [w, h] = look.size;
    const uniforms = {
      lensOuter: { value: new Color(look.color ?? color) },
      lensHot: { value: new Color(look.hot) },
      lensSize: { value: [w, h] },
      lensPower: { value: look.squareness ?? 2 },
      lensLevel: this.level,
    };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'varying vec2 vLensAt;\nvarying vec3 vLensInto;\nvoid main() {')
        .replace('#include <project_vertex>', `#include <project_vertex>
vLensAt = position.xy;
vLensInto = transpose( mat3( modelViewMatrix ) ) * mvPosition.xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `varying vec2 vLensAt;\nvarying vec3 vLensInto;
uniform vec3 lensOuter, lensHot;\nuniform vec2 lensSize;\nuniform float lensPower, lensLevel;\nvoid main() {`)
        .replace('#include <emissivemap_fragment>', LIGHT);
    };
    material.customProgramCacheKey = () => 'table3d-android-core';
    this.mesh = new Mesh(dome(w, h, look.squareness ?? 2), material);
    const m = facing(normal);
    const chest = figure.skeleton.get('chest');
    const place = new Matrix4().set(m[0], m[1], m[2], at[0], m[3], m[4], m[5], at[1], m[6], m[7], m[8], at[2], 0, 0, 0, 1);
    this.mesh.applyMatrix4(place);
    this.mesh.position.sub(chest.restPosition).addScaledVector(new Vector3(...normal), -0.012);
    this.mesh.receiveShadow = true;
    chest.bone.add(this.mesh);
  }

  /** Brightness, 1 = as designed. */
  set(level: number): void {
    this.level.value = level;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** A shallow dome over a rounded outline (|x/w|^n + |y/h|^n = 1), facing +z. */
function dome(w: number, h: number, power: number): BufferGeometry {
  const rise = Math.min(w, h) * 0.22;
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS;
    for (let k = 0; k < SPOKES; k++) {
      const a = (k / SPOKES) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      positions.push(
        Math.sign(c) * Math.abs(c) ** (2 / power) * w * t, Math.sign(s) * Math.abs(s) ** (2 / power) * h * t, rise * Math.sqrt(1 - 0.92 * t * t) - rise * 0.283,
      );
      if (i === RINGS) continue;
      const p = i * SPOKES + k, q = i * SPOKES + ((k + 1) % SPOKES);
      index.push(p, p + SPOKES, q + SPOKES, p, q + SPOKES, q);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export interface HeartLook {
  /** Beats, or breaths, per second at rest. */
  rate: number;
  /** 0 = burns evenly .. 1 = almost goes out between two of them. */
  depth: number;
  /** How bright it is at rest; default 1. */
  rest?: number;
}

/**
 * All light in the body from one source, the pose channel `wag`: 0 at rest,
 * 1 beside himself with joy or thinking hard, -1 nearly out. From about 0.4
 * on, waves of light leave the lens along the seams of the chest.
 */
export class Heartbeat {
  private beat = 0;
  private wave = 0;

  constructor(private readonly figure: Humanoid, private readonly light: InnerLight, private readonly core: CoreLens | null, private readonly look: HeartLook) {}

  update(dt: number, time: number): void {
    const { rate, depth, rest = 1 } = this.look;
    const glow = Math.max(-0.85, this.figure.value('wag'));
    const lively = Math.max(0, glow);
    this.beat = (this.beat + dt * rate * (1 + 0.6 * lively)) % 1;
    this.wave = (this.wave + dt * (0.35 + 0.25 * lively)) % 1;
    const breath = 0.5 + 0.5 * Math.cos(this.beat * 2 * Math.PI);
    const level = rest * (1 + glow) * (1 - depth * (1 - breath));
    this.core?.set(level);
    this.light.set(0.6 * level, time);
    this.light.heart(0.8 * level, 4 * Math.min(1, Math.max(0, lively - 0.3) * 2.5), this.wave * 2.1);
  }
}
