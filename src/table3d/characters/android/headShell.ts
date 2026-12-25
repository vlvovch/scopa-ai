// The material of a head: the smooth surfaces of the toolkit, and on them
// the lines of headLines.ts. Seams are grooves with a fine inlay; lights
// glow from the bottom of theirs.

import { Color, Vector2, Vector3, Vector4, type MeshStandardMaterial } from 'three';
import { surfaceMaterial } from '../sculpt/materials';
import type { Vec3 } from '../sculpt/sdf';
import { LINE_REACH, LIPS_BELOW } from './headLines';
import { HOLD_BACK } from './light';

export interface ShellLook {
  /** Seams between the panels: half width in units, and what shines at the bottom of the groove. */
  seam: { color: number; width: number; metal: number };
  /** Thin lights and the ring at the temple. */
  light: { color: number; width: number };
  /** Brows: an inlay. `glow` 0..1 makes them a light of the same colour. */
  brow: { color: number; metal: number; glow: number };
  lash: number;
  lips: { color: number; amount: number };
}

const VERTEX = /* glsl */ `
attribute vec4 lineA;
attribute vec4 lineB;
varying vec4 vLineA;
varying vec4 vLineB;
#include <common>`;

/**
 * A face is lit without the shadow of its own nose and brows: it would fall on lips and cheeks with a grainy edge, and
 * make the face hard and old. So whatever is nearer than this towards the lamp does not count; hands and cards still do.
 */
const SHADOW = /* glsl */ `
#include <shadowmap_vertex>
#if NUM_SPOT_LIGHT_COORDS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
    vSpotLightCoord[ i ] -= spotLightMatrix[ i ] * vec4( 0.32 * normalize( vec3( spotLightMatrix[ i ][ 0 ].w, spotLightMatrix[ i ][ 1 ].w, spotLightMatrix[ i ][ 2 ].w ) ), 0.0 );
  }
  #pragma unroll_loop_end
#endif`;

const PARS = /* glsl */ `
#include <common>
varying vec4 vLineA;
varying vec4 vLineB;
uniform vec3 seamColor, shellLight, browColor, lashColor, lipColor;
/** seam: half width, metal; light: half width, level */
uniform vec4 shellShape;
/** brow: metal, glow; lips: amount; ring: level */
uniform vec4 shellTouch;
/** The middle of the head, in the seat. */
uniform vec3 headCentre;
/** The ring at the left temple: its middle in the head, and two directions in its plane. */
uniform vec3 ringAt, ringAcross, ringUp;
/** How much of the ring's light gathers in a running arc, and where that is (turns). */
uniform vec2 ringSpin;
const float LIPS_BELOW = ${LIPS_BELOW.toFixed(3)};
const float LINE_REACH = ${LINE_REACH.toFixed(3)};
float shellSlope = 0.0;
float shellGlow = 0.0;
float shellBrow = 0.0;
/** 1 in the middle of the face, where no light from behind can come. */
float shellFront = 0.0;
/** How much of this pixel a line of half width w covers; s = distance to its middle, which grows by at most steep. */
float lineCover( float s, float w, float pixel, float steep ) {
  float e = fwidth( s );
  // Where the nearest line changes, distances jump: that is not a line
  if ( e > steep * pixel ) return 0.0;
  float drawn = max( w, 0.55 * e );
  return ( w / drawn ) * ( 1.0 - smoothstep( drawn - 0.5 * e, drawn + 0.5 * e, abs( s ) ) );
}
float insideOf( float d ) {
  float e = 0.75 * fwidth( d ) + 1e-5;
  return 1.0 - smoothstep( - e, e, d );
}
`;

const COLOR = /* glsl */ `
#include <alphamap_fragment>
{
  float pixel = max( length( dFdx( vRestPosition ) ), length( dFdy( vRestPosition ) ) );
  float seam = vLineA.x * LINE_REACH, seamOn = max( 0.0, vLineA.y );
  float light = vLineA.z * LINE_REACH, lightOn = max( 0.0, vLineA.w );
  float ring = vLineB.w * LINE_REACH;

  float edge = insideOf( vLineB.z * LINE_REACH );
  float lips = vRestPosition.y - headCentre.y < LIPS_BELOW ? edge : 0.0;
  shellFront = smoothstep( 0.52, 0.36, abs( vRestPosition.x - headCentre.x ) ) * smoothstep( 0.45, 0.6, vRestPosition.z - headCentre.z );
  diffuseColor.rgb = mix( diffuseColor.rgb, lipColor, lips * shellTouch.z );
  matterA.x *= 1.0 - 0.25 * lips;

  float brow = ( abs( vLineB.x ) - vLineB.y ) * LINE_REACH;
  shellBrow = insideOf( brow );
  diffuseColor.rgb = mix( diffuseColor.rgb, browColor, shellBrow );
  matterA.x = mix( matterA.x, 0.3, shellBrow );
  matterB.y = mix( matterB.y, shellTouch.x, shellBrow );
  diffuseColor.rgb *= 1.0 - 0.5 * lineCover( brow, 0.006, pixel, 3.0 );

  float width = shellShape.x;
  float groove = seamOn * lineCover( seam, width * 2.1, pixel, 2.0 );
  float inlay = seamOn * lineCover( seam, width, pixel, 2.0 );
  diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.72 * groove ), seamColor, inlay );
  matterA.x = mix( matterA.x, 0.34, inlay );
  matterB.y = mix( matterB.y, shellShape.y, inlay );
  // The walls of the groove
  float u = seam / ( width * 3.0 );
  shellSlope = abs( u ) < 1.0 && fwidth( seam ) < 2.0 * pixel ? seamOn * u * ( 1.0 - u * u ) * 2.2 : 0.0;

  float core = lightOn * lineCover( light, shellShape.z, pixel, 2.0 );
  float ringCore = lineCover( ring, shellShape.z * 1.25, pixel, 4.0 );
  vec3 spoke = vec3( abs( vRestPosition.x - headCentre.x ), vRestPosition.yz - headCentre.yz ) - ringAt;
  float behindArc = fract( atan( dot( spoke, ringUp ), dot( spoke, ringAcross ) ) / 6.2831853 - ringSpin.y );
  ringCore *= mix( 1.0, 0.12 + 2.4 * pow( behindArc, 3.0 ) * smoothstep( 1.0, 0.96, behindArc ), ringSpin.x );
  float bed = max( lightOn * lineCover( light, shellShape.z * 2.4, pixel, 2.0 ), lineCover( ring, shellShape.z * 3.4, pixel, 4.0 ) );
  diffuseColor.rgb *= 1.0 - 0.94 * bed;
  shellGlow = shellShape.w * ( core + 0.16 * lightOn * exp( - abs( light ) * 34.0 ) ) + shellTouch.w * ( ringCore + 0.14 * exp( - abs( ring ) * 26.0 ) );

  float lash = edge - lips;
  diffuseColor.rgb = mix( diffuseColor.rgb, lashColor, lash );
}
`;

const LIGHT = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 px = dFdx( vViewPosition ), py = dFdy( vViewPosition );
  float s = vLineA.x * LINE_REACH;
  float pixel = max( length( dFdx( vRestPosition ) ), length( dFdy( vRestPosition ) ) );
  // Grooves narrower than a pixel have no walls to see
  float seen = smoothstep( 1.6, 0.4, pixel / ( shellShape.x * 3.0 ) );
  vec2 rise = shellSlope * seen * vec2( dFdx( s ), dFdy( s ) );
  vec3 r1 = cross( py, normal ), r2 = cross( normal, px );
  float det = dot( px, r1 );
  normal = normalize( abs( det ) * normal - sign( det ) * ( rise.x * r1 + rise.y * r2 ) );
  totalEmissiveRadiance += shellLight * shellGlow + browColor * shellBrow * shellTouch.y;
}
`;

const BALANCE = /* glsl */ `
{
  // The pale chest and the table throw light up under nose and chin
  #if NUM_HEMI_LIGHTS > 0
    float under = saturate( - dot( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) );
    reflectedLight.indirectDiffuse += material.diffuseColor * dot( hemisphereLights[ 0 ].skyColor, vec3( 0.33 ) ) * vec3( 1.25, 1.0, 0.8 ) * under * ( 1.0 + shellFront );
    // A face turned from the lamp would go grey: keep it the warmest thing about the figure
    reflectedLight.indirectDiffuse += material.diffuseColor * dot( hemisphereLights[ 0 ].skyColor, vec3( 0.33 ) ) * vec3( 0.42, 0.29, 0.2 ) * shellFront;
  #endif
}`;

export class HeadShell {
  readonly material: MeshStandardMaterial;
  private readonly shape: Vector4;
  private readonly touch: Vector4;
  private readonly spin = new Vector2();

  /** `centre`: the middle of the head in the seat (plan.head); `ring`: place of the ring at the left temple in the head, and the way it faces. */
  constructor(look: ShellLook, centre: Vec3, ring: { at: Vec3; normal: Vec3 }) {
    // Without the fibre textures: nothing on a shell is woven
    const material = surfaceMaterial('low');
    this.shape = new Vector4(look.seam.width, look.seam.metal, look.light.width, 1);
    this.touch = new Vector4(look.brow.metal, look.brow.glow, look.lips.amount, 1);
    const [nx, ny, nz] = ring.normal;
    const up = new Vector3(-nx * ny, 1 - ny * ny, -nz * ny).normalize();
    const uniforms = {
      ringAt: { value: new Vector3(...ring.at) },
      ringUp: { value: up },
      ringAcross: { value: new Vector3(nx, ny, nz).cross(up) },
      ringSpin: { value: this.spin },
      seamColor: { value: new Color(look.seam.color) },
      shellLight: { value: new Color(look.light.color) },
      browColor: { value: new Color(look.brow.color) },
      lashColor: { value: new Color(look.lash) },
      lipColor: { value: new Color(look.lips.color) },
      shellShape: { value: this.shape },
      shellTouch: { value: this.touch },
      headCentre: { value: new Vector3(...centre) },
    };
    const base = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      base.call(material, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', VERTEX)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLineA = lineA;\nvLineB = lineB;')
        .replace('#include <shadowmap_vertex>', SHADOW);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', PARS)
        .replace('RE_Direct_Physical( directLight', 'directLight.color *= 1.0 - behind * shellFront;\n  RE_Direct_Physical( directLight')
        .replace('#include <alphamap_fragment>', COLOR)
        .replace('#include <emissivemap_fragment>', LIGHT)
        .replace('vec3 totalDiffuse =', `${BALANCE}\n${HOLD_BACK}`);
    };
    material.customProgramCacheKey = () => 'table3d-android-head';
    this.material = material;
  }

  /** Brightness of the thin lights and of the ring, 1 = as designed. */
  light(lines: number, ring: number): void {
    this.shape.w = lines;
    this.touch.w = ring;
  }

  /** The ring at the temple: `arc` 0 = an even circle .. 1 = a comet that runs round, at `turn` of its way. */
  spinRing(arc: number, turn: number): void {
    this.spin.set(arc, turn);
  }

  dispose(): void {
    this.material.dispose();
  }
}
