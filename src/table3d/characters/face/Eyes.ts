// Eyeballs. The white, the iris and the pupil are computed in the shader:
// the iris lies below a clear cornea, so it shifts against the pupil's rim
// as the eye turns, and light from above gathers in its lower half. Two
// painted highlights stay where a window behind the player would reflect,
// which keeps the eyes alive under any lighting.

import { Color, Mesh, MeshStandardMaterial, SphereGeometry, Vector4, type Object3D, type Quaternion, type Vector3 } from 'three';

export interface EyeLook {
  radius: number;
  /** Radius of the iris as a share of the eyeball's. */
  iris: number;
  /** Pupil radius as a share of the iris, and its width against its height (1 = round, 0.4 = slit). */
  pupil: number;
  slit: number;
  white: number;
  /** Iris at the pupil, in the middle, and its dark outer ring. */
  inner: number;
  outer: number;
  ring: number;
  /** Light of its own. */
  glow?: number;
}

const PARS = /* glsl */ `
uniform vec3 eyeWhite, eyeInner, eyeOuter, eyeRing;
/** iris radius, pupil size, slit, glow */
uniform vec4 eyeShape;
uniform float eyeLid;
varying vec3 vEye;
varying vec3 vEyeView;
varying vec3 vEyeUp;
float eyeNoise( float a, float r ) {
  // Fibres: thin streaks around the pupil, a little uneven along the radius
  float n = 0.0;
  n += sin( a * 23.0 + sin( a * 7.0 ) * 2.0 ) * 0.5;
  n += sin( a * 47.0 + r * 5.0 + sin( a * 11.0 ) * 3.0 ) * 0.3;
  n += sin( a * 91.0 - r * 9.0 ) * 0.2;
  return n;
}
`;

const COLOR = /* glsl */ `
float eyeIrisMask;
{
  vec3 p = normalize( vEye );
  vec3 v = normalize( vEyeView );
  float irisR = eyeShape.x;
  // Follow the view ray through the cornea down to the plane of the iris
  float rim = sqrt( 1.0 - irisR * irisR );
  float plane = rim - 0.1;
  vec3 bent = refract( - v, p, 0.76 );
  vec2 q = p.z > 0.0 ? ( p + bent * ( ( p.z - plane ) / max( 0.15, - bent.z ) ) ).xy : p.xy * 9.0;
  float r = length( q ) / irisR;
  float a = atan( q.y, q.x );
  float edge = fwidth( r ) + 0.03;
  float inside = 1.0 - smoothstep( 1.0 - edge, 1.0 + edge, r );
  // The white is only white in the middle: veined and shaded towards the corners
  vec3 white = eyeWhite * mix( vec3( 1.0 ), vec3( 0.86, 0.66, 0.56 ), smoothstep( 0.45, 1.05, length( p.xy ) ) );
  white *= 1.0 - 0.45 * smoothstep( 1.28, 1.0, r );
  float fibre = eyeNoise( a, r );
  vec3 iris = mix( eyeInner, eyeOuter, smoothstep( 0.25, 0.95, r + fibre * 0.07 ) );
  iris *= 0.92 + 0.16 * fibre;
  // Light entering from above lands in the lower half
  float pool = dot( normalize( q + 1e-4 ), normalize( - vEyeUp.xy + 1e-4 ) );
  iris *= 0.72 + 0.75 * smoothstep( - 0.4, 1.0, pool ) * smoothstep( 0.1, 0.8, r );
  iris = mix( iris, eyeRing, smoothstep( 0.76, 0.97, r ) );
  vec2 s = vec2( q.x / eyeShape.z, q.y ) / ( irisR * eyeShape.y );
  float dark = length( s );
  iris = mix( vec3( 0.006 ), iris, smoothstep( 1.0 - fwidth( dark ) - 0.06, 1.0 + fwidth( dark ) + 0.06, dark ) );
  diffuseColor.rgb = mix( white, iris, inside );
  // Shade under the upper lid
  float height = dot( p, vEyeUp );
  diffuseColor.rgb *= 1.0 - 0.62 * smoothstep( eyeLid - 0.5, eyeLid + 0.02, height );
  eyeIrisMask = inside;
}
`;

const GLINT = /* glsl */ `
{
  vec3 bounce = reflect( - normalize( vViewPosition ), normalize( normal ) );
  // A tall window up left, and a faint round answer low on the other side
  vec2 w = ( bounce.xy - vec2( - 0.36, 0.52 ) ) * mat2( 0.96, 0.28, - 0.28, 0.96 );
  float window = ( 1.0 - smoothstep( 0.12, 0.2, abs( w.x ) ) ) * ( 1.0 - smoothstep( 0.17, 0.26, abs( w.y ) ) );
  float answer = 1.0 - smoothstep( 0.05, 0.2, length( bounce.xy - vec2( 0.42, - 0.5 ) ) );
  float front = step( 0.0, bounce.z + 0.2 );
  totalEmissiveRadiance += vec3( 1.0, 0.96, 0.9 ) * ( window * 1.25 + answer * 0.22 ) * front;
  totalEmissiveRadiance += diffuseColor.rgb * eyeShape.w * mix( 0.25, 1.0, eyeIrisMask );
}
`;

export class Eyes {
  readonly left: Mesh;
  readonly right: Mesh;
  private readonly geometry: SphereGeometry;
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly shape = { value: new Vector4() };
  private readonly lids = [{ value: 1 }, { value: 1 }];

  constructor(private readonly look: EyeLook, parent: Object3D, at: Vector3) {
    this.geometry = new SphereGeometry(look.radius, 40, 28);
    const make = (side: 0 | 1): Mesh => {
      const material = new MeshStandardMaterial({ roughness: 0.06, metalness: 0, envMapIntensity: 1.2 });
      const uniforms = {
        eyeWhite: { value: new Color(look.white) },
        eyeInner: { value: new Color(look.inner) },
        eyeOuter: { value: new Color(look.outer) },
        eyeRing: { value: new Color(look.ring) },
        eyeShape: this.shape,
        eyeLid: this.lids[side],
      };
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vEye;\nvarying vec3 vEyeView;\nvarying vec3 vEyeUp;')
          .replace('#include <fog_vertex>', `#include <fog_vertex>
            vEye = position;
            vEyeView = transpose( mat3( modelViewMatrix ) ) * - mvPosition.xyz;
            vEyeUp = transpose( mat3( modelViewMatrix ) ) * vec3( 0.0, 1.0, 0.0 );`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${PARS}`)
          .replace('#include <color_fragment>', COLOR)
          .replace('#include <emissivemap_fragment>', GLINT);
      };
      material.customProgramCacheKey = () => 'table3d-eye';
      this.materials.push(material);
      const mesh = new Mesh(this.geometry, material);
      mesh.position.set(side === 0 ? at.x : -at.x, at.y, at.z);
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    this.left = make(0);
    this.right = make(1);
    this.setPupil(1);
  }

  /** 1 = normal. */
  setPupil(size: number): void {
    this.shape.value.set(this.look.iris, this.look.pupil * size, this.look.slit, this.look.glow ?? 0);
  }

  turn(left: Quaternion, right: Quaternion): void {
    this.left.quaternion.copy(left);
    this.right.quaternion.copy(right);
  }

  /** Height of the upper lid's edge on the eyeball, -1..1, for the shade under it. 0 = left eye. */
  setLid(eye: 0 | 1, height: number): void {
    this.lids[eye].value = height;
  }

  dispose(): void {
    this.geometry.dispose();
    this.materials.forEach((m) => m.dispose());
  }
}
