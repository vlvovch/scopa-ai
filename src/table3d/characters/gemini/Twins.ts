// The two lights in Gemini's chest: they circle one another inside the lens,
// each with a trail behind it, one blue and one violet as the eyes are.

import { AdditiveBlending, Color, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type { CoreSeat } from '../android/body';
import type { Humanoid } from '../rig/Humanoid';
import { facing } from '../sculpt/place';
import { BLUE, VIOLET } from './body';

const LIGHT = /* glsl */ `
#include <map_fragment>
{
  vec2 p = vLens;
  float r = length( p ), a = atan( p.y, p.x );
  vec3 sum = vec3( 0.0 );
  for ( int i = 0; i < 2; i ++ ) {
    float at = twinTurn + 3.14159265 * float( i );
    vec2 spot = vec2( cos( at ), sin( at ) ) * 0.56;
    float d = length( p - spot );
    float behind = fract( ( at - a ) / 6.2831853 );
    float trail = exp( - behind * 9.0 ) * exp( - pow( ( r - 0.56 ) * 10.0, 2.0 ) );
    sum += twinLight[ i ] * ( 0.3 * exp( - d * 7.0 ) + 0.6 * trail );
    sum += mix( twinLight[ i ], vec3( 1.0 ), 0.3 ) * 2.8 * smoothstep( 0.26, 0.14, d );
  }
  diffuseColor.rgb = sum * twinLevel * smoothstep( 1.0, 0.82, r );
}
`;

export class Twins {
  private readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly turn = { value: 0 };
  private readonly level = { value: 1 };

  constructor(private readonly figure: Humanoid, { look, at, normal }: CoreSeat) {
    const material = new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    const uniforms = { twinTurn: this.turn, twinLevel: this.level, twinLight: { value: [new Color(BLUE), new Color(VIOLET)] } };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLens;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLens = uv * 2.0 - 1.0;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLens;\nuniform float twinTurn, twinLevel;\nuniform vec3 twinLight[ 2 ];')
        .replace('#include <map_fragment>', LIGHT);
    };
    material.customProgramCacheKey = () => 'table3d-gemini-twins';
    const [w] = look.size;
    this.mesh = new Mesh(new PlaneGeometry(2 * w, 2 * w), material);
    const m = facing(normal);
    const chest = figure.skeleton.get('chest');
    this.mesh.applyMatrix4(new Matrix4().set(m[0], m[1], m[2], at[0], m[3], m[4], m[5], at[1], m[6], m[7], m[8], at[2], 0, 0, 0, 1));
    // Just above the dome of the lens
    this.mesh.position.sub(chest.restPosition).addScaledVector(new Vector3(...normal), 0.022);
    chest.bone.add(this.mesh);
  }

  /** They follow the heart: quicker and brighter in joy, slow and faint in defeat. */
  update(dt: number): void {
    const glow = Math.min(1.2, Math.max(-0.9, this.figure.value('wag')));
    const racing = Math.max(0, this.figure.value('prop'));
    this.turn.value = (this.turn.value + dt * (1.5 + 2.2 * Math.max(0, glow) + 3 * racing)) % (2 * Math.PI);
    this.level.value = glow < 0 ? 1 + 0.9 * glow : 1 + 0.35 * glow;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
