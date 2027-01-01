// An android's eyes: moist balls with an iris that shines by itself. The
// iris lies below a clear cornea and is built in layers, so it has depth
// when the eye turns: a dark ring outside, fine spokes, a brighter band of
// little segments, the pupil. Its light stays below the point where it
// would bloom, or the spokes would drown.

import { Color, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, Vector4, type Camera, type Object3D, type Quaternion } from 'three';

export interface IrisLook {
  /** Next to the pupil, and at the rim. */
  inner: number;
  outer: number;
}

export interface EyeballLook {
  /** Light porcelain reads as alive and shows where they look; dark glass as strange. */
  white: number;
  /** The figure's left eye, and its right one if that is different. */
  iris: IrisLook | readonly [IrisLook, IrisLook];
  /** Ring around the iris. */
  rim: number;
  /** Radius of the iris as a share of the ball's, and of the pupil as a share of that. */
  size: number;
  pupil: number;
  /** Light of the iris, 0..1. */
  power: number;
}

const PARS = /* glsl */ `
uniform vec3 eyeWhite, eyeInner, eyeOuter, eyeRim;
/** iris radius, pupil size, power, edge of the upper lid as the camera sees it (radians above the middle) */
uniform vec4 eyeShape;
varying vec3 vEye;
varying vec3 vEyeView;
varying vec3 vEyeUp;
vec3 eyeLight = vec3( 0.0 );
/** Fine uneven spokes. */
float spokes( float a, float r ) {
  float n = sin( a * 29.0 + sin( a * 5.0 ) * 1.6 ) * 0.5;
  n += sin( a * 53.0 + r * 4.0 + sin( a * 9.0 ) * 2.0 ) * 0.32;
  n += sin( a * 97.0 - r * 7.0 ) * 0.18;
  return n;
}
`;

const COLOR = /* glsl */ `
{
  vec3 p = normalize( vEye );
  vec3 v = normalize( vEyeView );
  float irisR = eyeShape.x;
  // Follow the view ray through the cornea: the band near the pupil lies deeper than the rim
  float rimAt = sqrt( 1.0 - irisR * irisR );
  vec3 bent = refract( - v, p, 0.76 );
  float reach = 1.0 / max( 0.15, - bent.z );
  vec2 q = p.z > 0.0 ? ( p + bent * max( 0.0, p.z - rimAt + 0.07 ) * reach ).xy : p.xy * 9.0;
  vec2 deep = p.z > 0.0 ? ( p + bent * max( 0.0, p.z - rimAt + 0.15 ) * reach ).xy : p.xy * 9.0;
  float r = length( q ) / irisR, rd = length( deep ) / irisR;
  float a = atan( q.y, q.x );
  float soft = fwidth( r );

  // Porcelain, shaded towards the corners and around the iris
  vec3 white = eyeWhite * mix( vec3( 1.0 ), vec3( 0.72, 0.66, 0.66 ), smoothstep( 0.5, 1.0, length( p.xy ) ) );
  white *= 1.0 - 0.5 * smoothstep( 1.3, 1.0, r );

  float fibre = spokes( a, r );
  float detail = smoothstep( 0.12, 0.03, soft );
  vec3 iris = mix( eyeInner, eyeOuter, smoothstep( 0.35, 0.92, r + fibre * 0.05 * detail ) );
  iris *= 0.86 + 0.26 * fibre * detail;
  // A band of segments, like the marks around a lens
  float ticks = mix( 0.5, smoothstep( 0.15, 0.3, abs( fract( a * 24.0 / 6.2831853 ) - 0.5 ) ), detail );
  iris += eyeInner * 0.5 * ticks * smoothstep( 0.075 + soft, 0.02, abs( rd - 0.61 ) );
  // Light from above gathers in the lower half
  float pool = dot( normalize( q + 1e-4 ), normalize( - vEyeUp.xy + 1e-4 ) );
  iris *= 0.6 + 0.75 * smoothstep( - 0.75, 0.95, pool );
  float dark = rd / eyeShape.y;
  float hole = fwidth( dark ) + 0.05;
  float open = smoothstep( 1.0 - hole, 1.0 + hole, dark );
  iris *= open;
  iris = mix( iris, eyeRim, smoothstep( 0.8, 0.97, r ) );

  float inside = 1.0 - smoothstep( 1.0 - soft - 0.035, 1.0 + soft + 0.035, r );
  diffuseColor.rgb = mix( white, iris * 0.75, inside );
  // Shade under the upper lid
  float edge = sin( eyeShape.w );
  float shade = 1.0 - 0.6 * smoothstep( edge - 0.42, edge + 0.02, dot( p, vEyeUp ) );
  diffuseColor.rgb *= shade;
  eyeLight = iris * inside * mix( 1.0, shade, 0.7 );
}
`;

const GLINT = /* glsl */ `
{
  vec3 bounce = reflect( - normalize( vViewPosition ), normalize( normal ) );
  // A tall window up left, but always below the lid, for without it an eye is dead; and a faint round answer low on
  // the other side
  float height = clamp( sin( 2.0 * eyeShape.w ) - 0.2, 0.06, 0.5 );
  vec2 w = ( bounce.xy - vec2( - 0.34, height ) ) * mat2( 0.96, 0.28, - 0.28, 0.96 );
  float window = ( 1.0 - smoothstep( 0.07, 0.15, abs( w.x ) ) ) * ( 1.0 - smoothstep( 0.11, 0.2, abs( w.y ) ) );
  float answer = 1.0 - smoothstep( 0.05, 0.2, length( bounce.xy - vec2( 0.42, - 0.5 ) ) );
  float front = step( 0.0, bounce.z + 0.2 );
  totalEmissiveRadiance += eyeLight * eyeShape.z;
  totalEmissiveRadiance += vec3( 1.0, 0.97, 0.93 ) * ( window * 0.6 + answer * 0.07 ) * front;
}
`;

/** After the lamps: one window is enough, what else they mirror only fogs the pupil (as in face/Eyes.ts). */
const SPECULAR = /* glsl */ `
#include <aomap_fragment>
reflectedLight.directSpecular *= 0.12;
reflectedLight.indirectSpecular *= 0.3;
`;

const toCamera = new Vector3();

export class Eyeballs {
  private readonly balls: readonly [Mesh, Mesh];
  /** Edge of the upper lids, radians above the middle of the ball. */
  private readonly lids: [number, number] = [1, 1];
  private readonly geometry: SphereGeometry;
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly shapes: readonly [Vector4, Vector4];

  /** `at`: the left eye, in the parent's frame. */
  constructor(private readonly look: EyeballLook, radius: number, parent: Object3D, at: Vector3) {
    this.geometry = new SphereGeometry(radius, 48, 32);
    this.shapes = [new Vector4(), new Vector4()];
    const irises = Array.isArray(look.iris) ? (look.iris as readonly [IrisLook, IrisLook]) : ([look.iris, look.iris] as readonly [IrisLook, IrisLook]);
    const make = (side: 0 | 1): Mesh => {
      const material = new MeshStandardMaterial({ roughness: 0.05, metalness: 0, envMapIntensity: 1.1 });
      const uniforms = {
        eyeWhite: { value: new Color(look.white) },
        eyeInner: { value: new Color(irises[side].inner) },
        eyeOuter: { value: new Color(irises[side].outer) },
        eyeRim: { value: new Color(look.rim) },
        eyeShape: { value: this.shapes[side] },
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
          .replace('#include <emissivemap_fragment>', GLINT)
          .replace('#include <aomap_fragment>', SPECULAR);
      };
      material.customProgramCacheKey = () => 'table3d-android-eye';
      this.materials.push(material);
      const ball = new Mesh(this.geometry, material);
      ball.position.set(side === 0 ? at.x : -at.x, at.y, at.z);
      ball.onBeforeRender = (_renderer, _scene, camera: Camera) => {
        parent.worldToLocal(toCamera.setFromMatrixPosition(camera.matrixWorld)).sub(ball.position);
        this.shapes[side].w = this.lids[side] - Math.atan2(toCamera.y, Math.hypot(toCamera.x, toCamera.z));
      };
      parent.add(ball);
      return ball;
    };
    this.balls = [make(0), make(1)];
  }

  /**
   * One eye (0 = the figure's left): where it looks, the edge of the upper lid
   * (radians above the middle), the size of the pupil (1 = normal) and the
   * strength of its light (1 = as designed).
   */
  pose(eye: 0 | 1, rotation: Quaternion, lid: number, pupil: number, power: number): void {
    this.balls[eye].quaternion.copy(rotation);
    this.lids[eye] = lid;
    this.shapes[eye].set(this.look.size, this.look.pupil * pupil, this.look.power * power, this.shapes[eye].w);
  }

  dispose(): void {
    this.geometry.dispose();
    this.materials.forEach((m) => m.dispose());
    this.balls.forEach((ball) => ball.removeFromParent());
  }
}
