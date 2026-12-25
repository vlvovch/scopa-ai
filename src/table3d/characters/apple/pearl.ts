// The light of the little one: all colours of mother-of-pearl, gliding in
// broad soft fields under the surface. Head and body have a shader each;
// both get the same colours from here, worked out in the seat, so a field
// runs over the whole figure as if it were one piece.
//
// Two things make it a material and not paint. The film: seen at a slant a
// shell takes a deep colour, as a soap bubble does, so its contour is always
// darker than the sky behind it. And the light: it comes through from inside
// (surface channel `glow`), never at the contour, where it would melt into a
// halo. How bright it is and how fast it glides are uniforms (PearlLight).

import type { IUniform, MeshStandardMaterial } from 'three';
import type { InnerLightLook } from '../android/light';
import { WAIST } from './sleeves';

/**
 * pearlHue( p, facing ): the colour at a place, linear. Rose, blossom, cream, mint, sky, blue, violet, and round again:
 * between rose and mint it goes through white, or it would turn olive. No peach among them, and the cool ones have the
 * larger share: the lamps add warmth enough, and a head all peach looks like bare skin. A shell seen at a slant shows a colour further on,
 * as a pearl does when it is turned.
 */
const HUES = /* glsl */ `
/** Drift (turns of the colours), light of the body, light of the head, and how much colour there is at all. */
uniform vec4 pearlLife;
/** Tint of the shells looked at straight, and at the contour. */
const float VEIL = 0.4, FILM = 0.75;
float pearlStep( float u, float at ) {
  float d = abs( mod( u - at + 3.5, 7.0 ) - 3.5 );
  return d < 1.0 ? 1.0 - d * d * ( 3.0 - 2.0 * d ) : 0.0;
}
vec3 pearlHue( vec3 p, float facing ) {
  float t = pearlLife.x * 6.2831853;
  // Slanting, for a crown of one colour over a face of another would be a cap; and two slow swells bend the bands, so
  // that they never look like stripes
  float a = p.y * 0.25 + p.x * 0.24 - p.z * 0.1;
  a += 0.16 * sin( p.x * 1.9 + p.y * 0.7 + t * 2.0 ) + 0.13 * sin( p.y * 2.3 - p.z * 1.6 - t * 3.0 );
  float u = fract( a - pearlLife.x + 0.2 * ( 1.0 - facing ) );
  // The warm ones pass quickly
  u = ( u + 0.06 * sin( 6.2831853 * ( u - 0.1 ) ) ) * 7.0;
  return vec3( 1.0, 0.36, 0.68 ) * pearlStep( u, 0.0 ) + vec3( 1.0, 0.8, 0.84 ) * pearlStep( u, 1.0 )
    + vec3( 0.92, 0.94, 0.84 ) * pearlStep( u, 2.0 ) + vec3( 0.14, 0.82, 0.68 ) * pearlStep( u, 3.0 )
    + vec3( 0.1, 0.58, 0.95 ) * pearlStep( u, 4.0 ) + vec3( 0.2, 0.3, 1.0 ) * pearlStep( u, 5.0 )
    + vec3( 0.5, 0.2, 1.0 ) * pearlStep( u, 6.0 );
}
/** The same colour as a tint of a pale surface: as bright as the surface, and darker the deeper it is. */
vec3 pearlTint( vec3 hue, float facing, float share ) {
  float slant = 1.0 - facing;
  float amount = ( VEIL + FILM * slant * slant ) * share * pearlLife.w;
  vec3 tint = min( hue / max( 0.25, dot( hue, vec3( 0.3, 0.55, 0.15 ) ) ), vec3( 1.6 ) );
  return mix( vec3( 1.0 ), tint, min( 0.85, amount ) ) * ( 1.0 - 0.3 * slant * slant );
}
/** How much light leaves a shell: straight out most, along the contour none. */
float pearlOut( float facing ) {
  return smoothstep( 0.05, 0.8, facing );
}
`;

/** For the body, whose light the kit switches on where `glow` is above 0.5 (android/light.ts). */
export const PEARL_LIGHT: InnerLightLook = {
  color: 0xffffff,
  declare: HUES,
  surfaceGlsl: /* glsl */ `
if ( matterB.y < 0.1 ) {
  float pearlFacing = saturate( dot( normalize( vViewPosition ), normalize( vNormal ) ) );
  diffuseColor.rgb *= pearlTint( pearlHue( vRestPosition, pearlFacing ), pearlFacing, 1.0 );
}`,
  glsl: /* glsl */ `
vec3 hue = pearlHue( p, facing );
if ( matterB.y > 0.1 ) {
  // The waist: only from between its ribs, which the mesh is too coarse to mark
  float rib = ( p.y - ${WAIST.at.toFixed(3)} ) / ${WAIST.rib.toFixed(4)}, soft = 0.09 + fwidth( rib );
  return mix( hue, vec3( 1.0 ), 0.2 ) * smoothstep( soft, 0.0, abs( fract( rib ) - 0.5 ) ) * ( 0.1 / soft ) * 1.5 * pearlLife.y;
}
return hue * glow * pearlOut( facing ) * pearlLife.y;`,
};

export class PearlLight {
  /** Shared by both shaders. */
  readonly uniform: IUniform<[number, number, number, number]> = { value: [0, 1, 1, 1] };
  /** The line on the crown: how much of its light gathers in a running arc, and where that is (turns). */
  readonly halo: IUniform<[number, number]> = { value: [0, 0] };

  /** Teaches the material of the head the same light. */
  wash(material: MeshStandardMaterial): void {
    this.teach(material, /* glsl */ `
{
  float facing = saturate( dot( normalize( vViewPosition ), normal ) );
  vec3 hue = pearlHue( vRestPosition, facing );
  float open = matterB.w;
  // The middle of the face stays clean, but not white: under a crown of a clear colour that would be a cap
  diffuseColor.rgb *= pearlTint( hue, facing, matterB.y > 0.1 ? 0.0 : 0.36 + 0.5 * open );
  totalEmissiveRadiance += hue * pearlLife.z * open * pearlOut( facing );
  // The line on the crown, in a colour from the far side of the range, or it would drown in the shell around it. While
  // something is being worked out its light gathers and runs round
  vec3 way = vRestPosition - headCentre;
  float turn = atan( way.x, way.z ) / 6.2831853;
  float behindArc = fract( turn - haloRun.y );
  float arc = mix( 1.0, 0.2 + 2.4 * pow( behindArc, 2.5 ) * smoothstep( 1.0, 0.95, behindArc ), haloRun.x );
  totalEmissiveRadiance += mix( pearlHue( vRestPosition + vec3( 0.0, 1.3, 0.0 ), 1.0 ), vec3( 1.0 ), 0.2 ) * shellGlow * arc * ( 2.4 + 2.0 * haloRun.x );
  // It mostly lies in the shade: a breath of warmth from inside, or the cheeks go grey,
  float front = smoothstep( 0.0, 0.4, way.z );
  // when it looks at the player, and as much again from the pale table when it bows over the cards
  float down = - dot( normal, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  totalEmissiveRadiance += diffuseColor.rgb * ( vec3( 0.24, 0.175, 0.205 ) + vec3( 0.35, 0.27, 0.3 ) * smoothstep( - 0.1, 0.65, down ) ) * front;
}`, 'head');
  }

  /** Dark clear eyes that mirror the colours, most in the lower half of the iris. */
  mirror(material: MeshStandardMaterial): void {
    this.teach(material, /* glsl */ `
{
  vec3 p = normalize( vEye );
  vec2 q = p.xy / eyeShape.x;
  float r = length( q ), low = dot( q, - normalize( vEyeUp.xy + vec2( 0.0, 1e-4 ) ) );
  float lit = p.z > 0.0 ? smoothstep( 0.98, 0.8, r ) * smoothstep( eyeShape.y * 0.85, eyeShape.y * 1.25, r ) * ( 0.4 + 0.6 * smoothstep( - 0.35, 0.8, low ) ) : 0.0;
  // Aqua, blue, violet, rose from one side to the other, swaying a little
  float side = q.x * 1.1 + 0.35 * sin( pearlLife.x * 12.566 );
  vec3 sheen = mix( vec3( 0.1, 0.72, 0.8 ), vec3( 0.12, 0.3, 1.0 ), smoothstep( - 0.9, - 0.2, side ) );
  sheen = mix( mix( sheen, vec3( 0.42, 0.2, 1.0 ), smoothstep( - 0.1, 0.5, side ) ), vec3( 1.0, 0.3, 0.6 ), smoothstep( 0.55, 1.2, side ) );
  totalEmissiveRadiance += sheen * lit * 0.6;
  // The white stays white in the shade of the brow
  totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.3, 0.32, 0.4 ) * smoothstep( 1.0, 1.08, r );
}`, 'eye');
  }

  /** Adds to a material of the kit, just before the lamps are reckoned: colour and normal are final by then. */
  private teach(material: MeshStandardMaterial, glsl: string, key: string): void {
    const base = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      base.call(material, shader, renderer);
      Object.assign(shader.uniforms, { pearlLife: this.uniform, haloRun: this.halo });
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${HUES}\nuniform vec2 haloRun;\nvoid main() {`)
        // The kit keeps light from behind off the middle of a face by the width of the head, which leaves an edge down the
        // cheek. By the angle of the surface it fades out
        .replace('1.0 - behind * shellFront', '1.0 - behind * smoothstep( 0.05, 0.75, dot( geometryNormal, geometryViewDir ) )')
        // The kit's light from the table picks out whatever faces down most: with the head bowed the upper lip alone, a
        // pale wedge. This head has a broader one of its own
        .replace('under * ( 1.0 + shellFront )', '0.0')
        .replace('#include <lights_physical_fragment>', `${glsl}\n#include <lights_physical_fragment>`);
    };
    material.customProgramCacheKey = () => `table3d-android-pearl-${key}`;
  }

  /** `drift` in turns of the whole range of colours; brightness of body and head; `colour` 0 = plain white pearl. */
  set(drift: number, body: number, head: number, colour: number): void {
    const { value } = this.uniform;
    value[0] = drift % 1;
    value[1] = body;
    value[2] = head;
    value[3] = colour;
  }

  /** `arc` 0 = an even line .. 1 = a comet that runs round, at `turn` of its way. */
  run(arc: number, turn: number): void {
    this.halo.value[0] = arc;
    this.halo.value[1] = turn;
  }
}
