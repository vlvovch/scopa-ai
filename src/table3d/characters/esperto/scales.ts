// Snake skin: the shared surface material (sculpt/materials.ts) plus scales,
// belly plates and markings that are drawn in coordinates running along and
// around the body, so they follow every bend and stay crisp at any size.
//
// Vertex data on top of what surfaceMaterial() reads:
// - scaleAt: x = scales counted around the body (0 = middle of the belly),
//   y = rows counted towards the tail, z = distance from the edge of the
//   belly plates (negative on them), w = scales in a full turn; w = 0 for
//   parts without plates and markings (the head).
// - the spare byte of surfaceB: how strongly the scales show.

import { Color, type MeshStandardMaterial } from 'three';
import type { QualityLevel } from '../../contract';
import { surfaceMaterial } from '../sculpt/materials';

export const SKIN = {
  emerald: 0x1f8a4c,
  deep: 0x0c3a26,
  gold: 0xc9a544,
  cream: 0xe6cd8c,
  pale: 0xd9b45c,
} as const;

const VERTEX_PARS = /* glsl */ `
#include <color_pars_vertex>
attribute vec4 scaleAt;
varying vec4 vScaleAt;
`;

const FRAGMENT_PARS = /* glsl */ `
#include <color_pars_fragment>
varying vec4 vScaleAt;
uniform vec3 scaleDeep, scaleGold, scaleCream;
/** Slope of the relief across the screen, and what it does to the gloss. */
vec2 scaleSlope = vec2( 0.0 );
float scaleGloss = 1.0;
float scaleHash( vec2 p ) {
  return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 );
}
`;

const SKIN_COLOR = /* glsl */ `
{
  float amount = saturate( vSurfaceB.w );
  float around = vScaleAt.x, along = vScaleAt.y, turn = vScaleAt.w;
  vec2 acrossStep = vec2( dFdx( around ), dFdy( around ) ), alongStep = vec2( dFdx( along ), dFdy( along ) );

  // -- scales: a lattice of long diamonds, their tips towards the tail
  vec2 k = vec2( along + around, along - around );
  vec2 cell = floor( k ), f = k - cell;
  vec2 blur = max( abs( alongStep ), abs( acrossStep ) );
  float footprint = max( length( alongStep + acrossStep ), length( alongStep - acrossStep ) );
  float fine = amount * ( 1.0 - smoothstep( 0.3, 0.8, footprint ) );
  // Each one is a small shield that lies over the next two
  float lip = min( 1.0 - f.x, 1.0 - f.y );
  float root = min( f.x, f.y );
  float soft = max( 0.03, footprint * 0.7 );
  float shade = 1.0 - 0.62 * ( 1.0 - smoothstep( 0.0, 0.26, root ) ) * smoothstep( 0.0, 0.3, max( f.x, f.y ) + 0.35 );
  float groove = 1.0 - smoothstep( 0.02, 0.05 + soft, lip );
  float edge = smoothstep( 0.05, 0.12, lip ) * ( 1.0 - smoothstep( 0.14, 0.3, lip ) );
  float pick = scaleHash( cell + 3.0 );
  vec3 scale = diffuseColor.rgb * mix( 0.78, 1.24, pick );
  scale *= mix( vec3( 1.0 ), vec3( 1.25, 1.02, 0.6 ), 0.35 * scaleHash( cell.yx + 11.0 ) );

  if ( turn > 0.0 ) {
    // Whole scales take the colour of the markings: a saddle on the back, a spot on each flank
    vec2 middle = vec2( cell.x - cell.y, cell.x + cell.y + 1.0 ) * 0.5;
    float back = abs( mod( middle.x, turn ) - turn * 0.5 );
    float beat = middle.y / 9.0;
    float saddle = back / ( turn * 0.26 ) + abs( fract( beat ) - 0.5 ) * 2.7;
    float flank = abs( back - turn * 0.27 ) / ( turn * 0.085 ) + abs( fract( beat + 0.5 ) - 0.5 ) * 4.2;
    float mark = min( saddle, flank );
    float dark = 1.0 - step( 1.0, mark ), rim = step( 1.0, mark ) * ( 1.0 - step( 1.24, mark ) );
    scale = mix( scale, scaleDeep * mix( 0.8, 1.35, pick ), dark * 0.92 );
    scale = mix( scale, scaleGold * mix( 0.6, 1.0, pick ), rim * 0.7 );
  }
  vec3 lit = scale * shade;
  lit += scale * edge * 0.45;
  lit *= 1.0 - 0.6 * groove;
  diffuseColor.rgb = mix( diffuseColor.rgb, lit, fine );
  // Domed, and lifting towards the tip
  vec2 dome = ( 1.0 - 2.0 * f ) * ( f * ( 1.0 - f ) ).yx * 7.0;
  vec2 slope = ( vec2( 0.5 ) + dome ) * 0.055 * fine;
  scaleSlope = slope.x * ( alongStep + acrossStep ) + slope.y * ( alongStep - acrossStep );
  scaleGloss = mix( 1.0, mix( 0.8, 1.15, pick ), fine );

  // -- belly: broad plates right across, with rounded ends
  if ( turn > 0.0 ) {
    float t = fract( along );
    float end = vScaleAt.z + 0.05 - 0.09 * sqrt( saturate( 1.0 - 4.0 * ( t - 0.5 ) * ( t - 0.5 ) ) );
    float endBlur = max( fwidth( vScaleAt.z ), 0.006 );
    float on = 1.0 - smoothstep( - endBlur, endBlur, end );
    float plateBlur = max( fwidth( along ), 0.02 );
    float faint = 1.0 - smoothstep( 0.4, 1.0, plateBlur );
    float seam = max( 1.0 - smoothstep( 0.03, 0.05 + plateBlur, 1.0 - t ), 0.0 );
    float under = 1.0 - smoothstep( 0.0, 0.3, t );
    float tone = 0.9 + 0.16 * scaleHash( vec2( floor( along ), 5.0 ) );
    vec3 plate = scaleCream * tone;
    // Greener towards the flanks
    plate = mix( plate, plate * vec3( 0.62, 0.86, 0.5 ), smoothstep( - 0.28, 0.02, vScaleAt.z ) );
    plate *= 1.0 - faint * ( 0.5 * seam + 0.34 * under );
    plate += scaleCream * 0.1 * faint * smoothstep( 0.7, 0.9, t ) * ( 1.0 - seam );
    plate *= mix( 0.55, 1.0, smoothstep( 0.0, 0.045, - end ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, plate, on );
    scaleSlope = mix( scaleSlope, alongStep * ( 0.075 * faint * smoothstep( 0.0, 0.8, t ) ), on );
    scaleGloss = mix( scaleGloss, 1.0, on );
    matterB.z = mix( matterB.z, 0.25, on );
  }
}
#include <alphatest_fragment>
`;

const SKIN_NORMAL = /* glsl */ `
{
  // Bump mapping without UVs (Mikkelsen)
  vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition );
  vec3 r1 = cross( py, normal ), r2 = cross( normal, px );
  float det = dot( px, r1 ) * faceDirection;
  normal = normalize( abs( det ) * normal - sign( det ) * ( scaleSlope.x * r1 + scaleSlope.y * r2 ) );
  roughnessFactor = saturate( roughnessFactor * scaleGloss );
}
#include <clearcoat_normal_fragment_begin>
`;

export function skinMaterial(quality: QualityLevel): MeshStandardMaterial {
  const material = surfaceMaterial(quality);
  const surface = material.onBeforeCompile;
  const uniforms = {
    scaleDeep: { value: new Color(SKIN.deep) },
    scaleGold: { value: new Color(SKIN.gold) },
    scaleCream: { value: new Color(SKIN.cream) },
  };
  material.onBeforeCompile = (shader, renderer) => {
    surface.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <color_pars_vertex>', VERTEX_PARS)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvScaleAt = scaleAt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_pars_fragment>', FRAGMENT_PARS)
      .replace('#include <alphatest_fragment>', SKIN_COLOR)
      .replace('#include <clearcoat_normal_fragment_begin>', SKIN_NORMAL);
  };
  material.customProgramCacheKey = () => 'table3d-esperto-skin';
  return material;
}
