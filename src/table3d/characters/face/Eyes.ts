// Eyeballs. The white, the iris and the pupil are computed in the shader:
// the iris lies below a clear cornea, so it shifts against the pupil's rim
// as the eye turns, and light from above gathers in its lower half. Two
// painted highlights stay where a window behind the player would reflect,
// which keeps the eyes alive under any lighting.
//
// Large eyes need more than that (EyeLook.socket): seen from close by, a
// clean disc on an evenly lit ball looks like a doll's. Theirs lie in the
// shade of their sockets, the iris is a bowl with fibres in it, and of all
// the lamps around only the window is mirrored.

import { Color, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, Vector4, type Object3D } from 'three';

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
  /**
   * For large eyes: they lie in sockets and have depth (see the top). The
   * value is where the opening of the lids faces: degrees outwards, and up.
   */
  socket?: readonly [outwards: number, up: number];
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
  float window = ( 1.0 - smoothstep( 0.08, 0.17, abs( w.x ) ) ) * ( 1.0 - smoothstep( 0.12, 0.22, abs( w.y ) ) );
  float answer = 1.0 - smoothstep( 0.05, 0.2, length( bounce.xy - vec2( 0.42, - 0.5 ) ) );
  float front = step( 0.0, bounce.z + 0.2 );
  totalEmissiveRadiance += vec3( 1.0, 0.96, 0.9 ) * ( window * 0.62 + answer * 0.07 ) * front;
  totalEmissiveRadiance += diffuseColor.rgb * eyeShape.w * mix( 0.25, 1.0, eyeIrisMask );
}
`;

const DEEP_PARS = /* glsl */ `
/** Where the socket opens to, seen from the ball. */
uniform vec3 eyeSocket;
float eyeShade = 1.0;
`;

const DEEP_LIGHT = /* glsl */ `
#include <lights_physical_pars_fragment>
// The lamps behind the figure cast no shadows, and would shine into the eyes through the head
void RE_Direct_Eye( const in IncidentLight incoming, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  IncidentLight light = incoming;
  light.color *= smoothstep( - 0.25, 0.25, dot( incoming.direction, geometryViewDir ) );
  RE_Direct_Physical( light, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Eye
`;

const DEEP_COLOR = /* glsl */ `
float eyeIrisMask;
{
  vec3 p = normalize( vEye );
  vec3 v = normalize( vEyeView );
  float irisR = eyeShape.x;
  // Follow the view ray through the cornea into the bowl of the iris: at the pupil it is deeper than at the rim
  float rim = sqrt( 1.0 - irisR * irisR );
  vec3 bent = refract( - v, p, 0.76 );
  float reach = 1.0 / max( 0.15, - bent.z );
  vec2 q = p.z > 0.0 ? ( p + bent * max( 0.0, p.z - rim + 0.06 ) * reach ).xy : p.xy * 9.0;
  vec2 low = p.z > 0.0 ? ( p + bent * max( 0.0, p.z - rim + 0.2 ) * reach ).xy : p.xy * 9.0;
  float r = length( q ) / irisR;
  q = mix( low, q, smoothstep( 0.3, 1.0, r ) );
  float inner = length( q ) / irisR;
  float a = atan( q.y, q.x );
  // No finer than the picture: on a phone the whole iris is thirty pixels wide
  float fine = 1.0 - smoothstep( 0.02, 0.07, fwidth( inner ) );
  float streaks = sin( a * 19.0 + sin( a * 5.0 ) * 1.7 ) * 0.6 + sin( a * 31.0 + inner * 5.0 + sin( a * 8.0 ) * 2.0 ) * 0.4;
  float fibre = streaks * ( 0.35 + 0.65 * fine ) + sin( a * 67.0 - inner * 8.0 + sin( a * 13.0 ) ) * 0.45 * fine;
  // The white is hardly ever white: warmer and darker towards the corners
  vec3 white = eyeWhite * mix( vec3( 1.0 ), vec3( 0.8, 0.62, 0.54 ), smoothstep( 0.55, 1.05, length( p.xy ) ) );
  white *= 1.0 - 0.38 * smoothstep( 1.22, 1.0, r );
  vec3 iris = mix( eyeInner, eyeOuter, smoothstep( 0.42, 0.98, inner + fibre * 0.075 ) );
  iris *= 1.0 + 0.2 * fibre * smoothstep( 0.35, 0.6, inner ) * smoothstep( 1.02, 0.85, inner );
  // The frill around the pupil
  float frill = inner - eyeShape.y - 0.13 - 0.03 * streaks;
  iris *= 1.0 + 0.3 * smoothstep( 0.09, 0.0, abs( frill ) );
  // Light falls in from above on one side and gathers in the bowl on the other
  vec2 up = normalize( vEyeUp.xy + 1e-4 );
  vec2 fall = normalize( vec2( up.y, - up.x ) * 0.42 - up );
  float pool = dot( normalize( q + 1e-4 ), fall );
  iris *= 0.55 + 1.5 * smoothstep( - 0.35, 1.0, pool ) * smoothstep( 0.3, 0.68, inner );
  iris = mix( iris, eyeRing, smoothstep( 0.74, 1.0, inner ) * 0.92 );
  vec2 s = vec2( q.x / eyeShape.z, q.y ) / ( irisR * eyeShape.y );
  float dark = length( s );
  float soft = fwidth( dark ) + 0.07;
  iris = mix( vec3( 0.003, 0.002, 0.002 ), iris, smoothstep( 1.0 - soft, 1.0 + soft, dark ) );
  float edge = fwidth( r ) + 0.035;
  float inside = 1.0 - smoothstep( 1.0 - edge, 1.0 + edge, r );
  diffuseColor.rgb = mix( white, iris, inside );
  // The shade of the upper lid, and of the socket all around
  float height = dot( p, vEyeUp );
  diffuseColor.rgb *= 1.0 - 0.68 * smoothstep( eyeLid - 0.42, eyeLid + 0.02, height );
  eyeShade = smoothstep( 0.4, 0.8, dot( p, eyeSocket ) );
  diffuseColor.rgb *= mix( vec3( 0.4, 0.27, 0.22 ), vec3( 1.0 ), eyeShade );
  eyeIrisMask = inside;
}
`;

const DEEP_GLINT = /* glsl */ `
{
  vec3 bounce = reflect( - normalize( vViewPosition ), normalize( normal ) );
  // A window up left with rounded corners, soft enough not to flicker when it is three pixels wide
  vec2 w = abs( ( bounce.xy - vec2( - 0.35, 0.5 ) ) * mat2( 0.97, 0.24, - 0.24, 0.97 ) ) - vec2( 0.065, 0.09 );
  float away = length( max( w, 0.0 ) ) + min( max( w.x, w.y ), 0.0 );
  float window = 1.0 - smoothstep( 0.04, 0.1 + fwidth( away ), away );
  // and what the table throws back, low on the other side
  float answer = 1.0 - smoothstep( 0.0, 0.3, length( ( bounce.xy - vec2( 0.4, - 0.52 ) ) * vec2( 1.0, 1.35 ) ) );
  float front = step( 0.0, bounce.z + 0.2 );
  totalEmissiveRadiance += ( vec3( 1.0, 0.96, 0.9 ) * window * 0.7 + vec3( 1.0, 0.8, 0.6 ) * answer * answer * 0.09 ) * front;
  totalEmissiveRadiance += diffuseColor.rgb * eyeShape.w * mix( 0.25, 1.0, eyeIrisMask );
}
`;

/** After the lamps: one window is enough. What else they mirror, points of light and the glow of the place, only fogs the pupil. */
const SPECULAR = /* glsl */ `
#include <aomap_fragment>
reflectedLight.directSpecular *= 0.12;
reflectedLight.indirectSpecular *= 0.3;
`;

const DEEP_SPECULAR = /* glsl */ `
#include <aomap_fragment>
reflectedLight.directSpecular *= 0.08 * eyeShade;
reflectedLight.indirectSpecular *= 0.3 * eyeShade;
`;

const back = new Quaternion();

export class Eyes {
  readonly left: Mesh;
  readonly right: Mesh;
  private readonly geometry: SphereGeometry;
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly shape = { value: new Vector4() };
  private readonly lids = [{ value: 1 }, { value: 1 }];
  /** Where each socket opens to: in the head, and seen from the ball as it is turned. */
  private readonly openings: { rest: Vector3; value: Vector3 }[];

  constructor(private readonly look: EyeLook, parent: Object3D, at: Vector3) {
    this.geometry = new SphereGeometry(look.radius, 40, 28);
    const deep = look.socket !== undefined;
    const [outwards, up] = (look.socket ?? [0, 0]).map((degrees) => Math.tan((degrees * Math.PI) / 180));
    this.openings = [1, -1].map((m) => {
      const rest = new Vector3(m * outwards, up, 1).normalize();
      return { rest, value: rest.clone() };
    });
    const make = (side: 0 | 1): Mesh => {
      // A deep eye mirrors the place as a soft sheen: sharp, its lamps are hard little squares in the pupil
      const material = new MeshStandardMaterial({ roughness: deep ? 0.3 : 0.06, metalness: 0, envMapIntensity: 1.2 });
      const uniforms = {
        eyeWhite: { value: new Color(look.white) },
        eyeInner: { value: new Color(look.inner) },
        eyeOuter: { value: new Color(look.outer) },
        eyeRing: { value: new Color(look.ring) },
        eyeShape: this.shape,
        eyeLid: this.lids[side],
        ...(deep && { eyeSocket: this.openings[side] }),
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
          .replace('#include <common>', `#include <common>\n${PARS}${deep ? DEEP_PARS : ''}`)
          .replace('#include <color_fragment>', deep ? DEEP_COLOR : COLOR)
          .replace('#include <emissivemap_fragment>', deep ? DEEP_GLINT : GLINT)
          .replace('#include <aomap_fragment>', deep ? DEEP_SPECULAR : SPECULAR);
        if (deep) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', DEEP_LIGHT);
      };
      material.customProgramCacheKey = () => (deep ? 'table3d-eye-deep' : 'table3d-eye');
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
    this.openings[0].value.copy(this.openings[0].rest).applyQuaternion(back.copy(left).invert());
    this.openings[1].value.copy(this.openings[1].rest).applyQuaternion(back.copy(right).invert());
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
