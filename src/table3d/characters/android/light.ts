// The finish of an android's shells: seams, and the light inside.
//
// Seams are drawn, not carved. seam() marks the two sides of a line in the
// vertices (the channel `fleck`, which only cloth uses); between the marks
// the shader finds the line itself, so it is even, crisp and thin on meshes
// far coarser than the line. Closed outlines and lines from edge to edge
// are fine; three plates cannot meet in one point.
//
// Light comes through wherever a surface has `glow`: up to 0.5 only its
// seams shine, above that the surface itself, 1 = fully. InnerLight.set()
// says how bright all of it is.
//
// The lens in the chest (works.ts) shines on the shell around it as well, and
// its light can run out along the seams of the chest: InnerLight.heart().

import { Color, Vector3, type IUniform, type MeshStandardMaterial } from 'three';
import type { Shape, Surface, Vec3 } from '../sculpt/sdf';
import { flankGlsl, type FlankLook } from './flank';

/** Distance over which the marks change sides: about three cells of the mesh. Seams must be further apart than this. */
const SEAM_REACH = 0.12;

/**
 * A seam along the border of `mask`. Seams over seams: with `side` 0 the
 * inside of the mask belongs with the plain shell again.
 */
export const seam = (shape: Shape, mask: Shape, side: 0 | 1 = 1, reach = SEAM_REACH): Shape => shape.paint(mask, { fleck: side }, reach);

/**
 * Another colour beyond a seam: a panel let into the shell. Paint alone would follow the triangles of the mesh and look
 * torn; with a seam along its border the shader finds the exact place where the colours meet.
 */
export const inlay = (shape: Shape, mask: Shape, surface: Partial<Surface>, reach = SEAM_REACH): Shape =>
  shape.paint(mask, { ...surface, fleck: 1 }, reach);

export interface SeamLook {
  color: number;
  metal?: number;
  roughness?: number;
  /** Half the width of the line at the bottom of the groove; the groove is a little wider. */
  width?: number;
}

export interface InnerLightLook {
  color: number;
  /**
   * Body of `vec3 innerLight( float glow, vec3 p, vec3 n, float facing )`:
   * glow = how much gets through here, p = place and n = outside in the
   * figure as sculpted (seat space), facing = 1 looked at straight .. 0 at
   * the silhouette. Available: lightColor, lightLevel, lightTime, noise(p).
   * Default: lightColor * 2.0 * lightLevel * glow.
   */
  glsl?: string;
  /** May change the colour before it is lit: `diffuseColor.rgb`, with `matterA` (roughness, ...) and `vRestPosition`. shutLine( d, color ) draws a seam where d = 0. */
  surfaceGlsl?: string;
  /** Declarations of further uniforms, for InnerLight.uniforms. */
  declare?: string;
}

const PARS = /* glsl */ `
uniform vec3 lightColor, seamColor;
uniform float lightLevel, lightTime;
uniform vec3 seamMatter;
/** Place of the lens; its light on the shell; light in the seams, and how far it has run. */
uniform vec3 heartAt, heartLight;
uniform vec3 heartGlow;
/** 1 in the gap; which way its marks rise; how far the rounded edge of the shell leans. */
float seamLine = 0.0, seamLean = 0.0;
float hash13( vec3 p ) {
  p = fract( p * 0.1031 );
  p += dot( p, p.zyx + 31.32 );
  return fract( ( p.x + p.y ) * p.z );
}
float noise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mix( hash13( i ), hash13( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash13( i + vec3( 0, 1, 0 ) ), hash13( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( hash13( i + vec3( 0, 0, 1 ) ), hash13( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash13( i + vec3( 0, 1, 1 ) ), hash13( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
/** Slope of a value over a surface, from its changes and those of the place from pixel to pixel. */
vec3 slopeOf( vec2 change, vec3 px, vec3 py, vec3 n ) {
  vec3 r1 = cross( py, n ), r2 = cross( n, px );
  float det = dot( px, r1 );
  return abs( det ) > 1e-12 ? ( change.x * r1 + change.y * r2 ) / det : vec3( 0.0 );
}
/** A shut line where d = 0, whatever the mesh: d is any smooth function of the place. */
void shutLine( float d, inout vec3 color ) {
  vec3 px = dFdx( vRestPosition ), py = dFdy( vRestPosition );
  float steep = max( 0.05, length( slopeOf( vec2( dFdx( d ), dFdy( d ) ), px, py, normalize( vRestNormal ) ) ) );
  float away = abs( d ) / steep, pixel = fwidth( d ) / steep;
  float half_ = max( seamMatter.x, 0.5 * pixel ), faint = min( 1.0, 1.25 * seamMatter.x / half_ );
  float line = faint * ( 1.0 - smoothstep( half_ - 0.5 * pixel, half_ + 0.5 * pixel, away ) );
  color *= 1.0 - 0.3 * faint * ( 1.0 - smoothstep( half_, 3.0 * half_, away ) );
  color = mix( color, seamColor, line );
  seamLine = max( seamLine, line );
}
`;

const SEAMS = /* glsl */ `
#include <alphamap_fragment>
{
  float mark = matterB.x;
  vec2 change = vec2( dFdx( vSurfaceB.x ), dFdy( vSurfaceB.x ) );
  if ( mark > 0.02 && mark < 0.98 && matterA.w < 0.01 ) {
    float steep = length( slopeOf( change, dFdx( vRestPosition ), dFdy( vRestPosition ), normalize( vRestNormal ) ) );
    float away = ( mark - 0.5 ) / max( steep, 2.5 );
    float pixel = length( change ) / max( steep, 1e-4 );
    // Between the marks the colours of the two sides run into each other as the marks do: part them at the line
    vec3 parted = ( dFdx( vColor.rgb ) * change.x + dFdy( vColor.rgb ) * change.y ) / max( dot( change, change ), 1e-9 );
    // Only between two colours that really differ, and not where the marks are flat: small changes give wild slopes
    parted *= smoothstep( 0.4, 1.2, steep ) * smoothstep( 0.3, 0.5, length( parted ) ) * step( length( parted ), 1.4 );
    diffuseColor.rgb = clamp( diffuseColor.rgb + ( step( 0.5, mark ) - mark ) * parted, 0.0, 1.0 );
    // Never thinner than a pixel: fainter instead
    float half_ = max( seamMatter.x, 0.5 * pixel );
    float faint = min( 1.0, 1.25 * seamMatter.x / half_ );
    float d = abs( away );
    seamLine = faint * ( 1.0 - smoothstep( half_ - 0.5 * pixel, half_ + 0.5 * pixel, d ) );
    // The dark walls of the groove on both sides of the line
    diffuseColor.rgb *= 1.0 - 0.72 * faint * ( 1.0 - smoothstep( 1.9 * half_ - 0.5 * pixel, 1.9 * half_ + 0.5 * pixel, d ) );
    float lip = 1.0 - smoothstep( 0.0, 0.03, d - half_ );
    seamLean = sign( away ) * lip * lip * ( 1.0 - seamLine ) * ( 1.0 - smoothstep( 0.008, 0.02, pixel ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, seamColor, seamLine );
    matterA.x = mix( matterA.x, seamMatter.z, seamLine );
    matterB.y = mix( matterB.y, seamMatter.y, seamLine );
    sculptedOcclusion *= 1.0 - 0.3 * lip * faint;
  }
}
`;

const LEAN = /* glsl */ `
#include <normal_fragment_maps>
if ( seamLean != 0.0 ) {
  vec3 way = slopeOf( vec2( dFdx( vSurfaceB.x ), dFdy( vSurfaceB.x ) ), dFdx( vViewPosition ), dFdy( vViewPosition ), normal );
  // vViewPosition points from the surface to the eye, so the slope comes out reversed
  normal = normalize( normal + 0.85 * seamLean * way / max( length( way ), 1e-4 ) );
}
`;

/**
 * Pale glossy shells under a lamp get brighter than the lights on them and
 * bloom (stage/Stage.ts: from 1.0 on), which wipes out seams and features.
 * This holds them back softly, so that only what shines by itself glows.
 */
export const HOLD_BACK = /* glsl */ `
{
  vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float peak = max( lit.r, max( lit.g, lit.b ) );
  const float KNEE = 0.5, ROOM = 0.5;
  if ( peak > KNEE ) {
    float held = ( KNEE + ROOM * ( 1.0 - exp( ( KNEE - peak ) / ROOM ) ) ) / peak;
    // The contour may shine: it lifts the figure off the background
    float edge = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
    held = mix( held, 1.0, 0.8 * edge * edge * edge );
    reflectedLight.directDiffuse *= held;
    reflectedLight.indirectDiffuse *= held;
  }
  vec3 gloss = reflectedLight.directSpecular;
  reflectedLight.directSpecular = gloss / ( 1.0 + 0.9 * max( gloss.r, max( gloss.g, gloss.b ) ) );
}
vec3 totalDiffuse =`;

const GLOW = /* glsl */ `
#include <emissivemap_fragment>
{
  float away = distance( vRestPosition, heartAt );
  if ( away < 1.6 ) {
    // Light that lies on the shell takes its colour; what runs in a seam is the light itself
    totalEmissiveRadiance += heartLight * diffuseColor.rgb * heartGlow.x * exp( - away * away * 9.0 );
    float wave = away - heartGlow.z;
    totalEmissiveRadiance += heartLight * seamLine * heartGlow.y * exp( - wave * wave * ( wave > 0.0 ? 90.0 : 9.0 ) ) * smoothstep( 1.5, 0.9, away );
  }
}
if ( matterB.w > 0.004 ) {
  float through = max( saturate( matterB.w * 2.0 - 1.0 ), saturate( matterB.w * 2.0 ) * seamLine );
  if ( through > 0.0 ) {
    totalEmissiveRadiance += innerLight( through, vRestPosition, normalize( vRestNormal ), saturate( dot( normalize( vViewPosition ), normal ) ) );
  }
}
`;

export class InnerLight {
  private readonly level = { value: 0 };
  private readonly time = { value: 0 };
  private readonly glow = { value: new Vector3() };
  /** Those named in look.declare: fill them in works(). */
  readonly uniforms: Record<string, IUniform> = {};

  /** `heart`: place of the lens in the chest as sculpted, and the colour of its light. `flank`: the panel under the arms (flank.ts). */
  constructor(
    id: string, material: MeshStandardMaterial, readonly look: InnerLightLook, seams: SeamLook, heart: { at: Vec3; color: number }, flank?: FlankLook,
  ) {
    const fixed = {
      heartAt: { value: new Vector3(...heart.at) },
      heartLight: { value: new Color(heart.color) },
      heartGlow: this.glow,
      lightColor: { value: new Color(look.color) },
      lightLevel: this.level,
      lightTime: this.time,
      seamColor: { value: new Color(seams.color) },
      seamMatter: { value: [seams.width ?? 0.0075, seams.metal ?? 0, seams.roughness ?? 0.6] },
    };
    const base = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      base.call(material, shader, renderer);
      Object.assign(shader.uniforms, fixed, this.uniforms);
      const light = look.glsl ?? 'return lightColor * 2.0 * lightLevel * glow;';
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${PARS}\n${look.declare ?? ''}
vec3 innerLight( float glow, vec3 p, vec3 n, float facing ) {\n${light}\n}\nvoid main() {`)
        .replace('#include <alphamap_fragment>', `${SEAMS}\n${flank ? flankGlsl(flank) : ''}\n${look.surfaceGlsl ? `{\n${look.surfaceGlsl}\n}` : ''}`)
        .replace('#include <normal_fragment_maps>', LEAN)
        .replace('#include <emissivemap_fragment>', GLOW)
        .replace('vec3 totalDiffuse =', HOLD_BACK);
    };
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => `${key}-android-${id}`;
  }

  /** `level`: brightness, 1 = as designed. `time` in seconds, for lights that move. */
  set(level: number, time: number): void {
    this.level.value = level;
    this.time.value = time;
  }

  /**
   * What the lens throws on the chest around it, and waves of light that
   * leave it along the seams: how bright, and how far this one has come (units).
   */
  heart(spill: number, wave: number, reached: number): void {
    this.glow.value.set(spill, wave, reached);
  }
}
