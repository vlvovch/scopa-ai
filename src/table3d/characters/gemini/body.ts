// Gemini below the head: slim, with narrow sloping shoulders and the longest
// neck of the family. Pearl shells, and let into them panels of the same
// midnight-blue glass as the dome, in which single stars glimmer.

import { coreSeat } from '../android/body';
import { ANDROID_PLAN } from '../android/plan';
import type { AndroidLook } from '../android/bodyLook';
import type { InnerLightLook, SeamLook } from '../android/light';
import type { BodyPlan } from '../rig/body';
import { slab, torus, type Shape } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';

export const PEARL = { color: 0xc0c6de, roughness: 0.34, scatter: 0.3 };
export const GUNMETAL = { color: 0x262b40, roughness: 0.4, metal: 0.5 };
export const SILVER = { color: 0xbcc4d8, roughness: 0.26, metal: 1 };
/** Glass with a night sky below it: whatever glows fully shows stars (STARS_IN_GLASS). */
const NIGHT = { color: 0x0a1036, roughness: 0.12, glow: 1 };

/** The two halves of the figure: each eye, and each of the two lights in the chest. */
export const BLUE = 0x6fb4ff;
export const VIOLET = 0xb884ff;

export const PLAN: BodyPlan = {
  ...ANDROID_PLAN,
  neck: [0, 1.97, -0.2],
  skull: [0, 2.9, -0.12],
  head: [0, 3.7, 0.06],
  collar: [0.3, 1.66, -0.14],
  shoulder: [1.08, 1.42, -0.12],
  elbow: [1.52, 0.42, 0.3],
  armRadius: 0.215,
};

/** Flanks of glass: they leave a slender leaf of pearl in the middle. */
const FLANK = [
  [0.86, 1.62], [0.66, 1.46], [0.53, 1.22], [0.45, 0.98], [0.4, 0.7], [0.36, 0.3], [1.5, 0.3], [1.5, 1.62],
] as const;

function flanks(chest: Shape): Shape {
  const flank = slab(FLANK, 2, 0.02, 4);
  // The marks of the seam differ left and right, as those of the breastbone do
  return chest.paint(flank, { ...NIGHT, fleck: 0 }, 0.12).paint(flank.flipped(), { ...NIGHT, fleck: 1 }, 0.12);
}

export const BODY: AndroidLook = {
  shell: PEARL,
  joint: GUNMETAL,
  trim: SILVER,
  spine: { color: 0x7480a4, roughness: 0.3, metal: 0.9 },
  pad: { color: 0x3a4478, roughness: 0.55, scatter: 0.3 },
  cables: [
    { color: 0x6d5fb8, roughness: 0.4, scatter: 0.1 },
    { color: 0xa9b2c8, roughness: 0.3, metal: 0.9 },
    { color: 0x3a58a8, roughness: 0.4, scatter: 0.1 },
  ],
  inlay: NIGHT,
  neck: 0.29,
  trunk: { breadth: 0.92, depth: 0.92, fullness: 0.55, waist: 0.45, arch: { top: 0.9, sides: 0.5 }, plates: [] },
  core: { y: 1.38, size: [0.165, 0.165], color: 0x141c58, hot: 0x000000 },
  shape: (piece, shape) => (piece === 'chest' ? flanks(shape) : shape),
};

/** A silver collar round the lens. It covers the edge of the hole, which the larger cells of the chest leave ragged. */
export const LENS_RING: SculptPart = (() => {
  const { at, normal } = coreSeat(PLAN, BODY);
  const tilt = Math.atan2(normal[1], normal[2]) * (180 / Math.PI);
  return {
    name: 'lensRing', mesh: 'body', bones: 'chest', cell: 0.022,
    shape: torus(0.216, 0.03).stretch(1, 0.75, 1).rotate(90, 0, 0).rotate(-tilt, 0, 0).at(...at).skin(SILVER),
  };
})();

export const SEAMS: SeamLook = { color: 0x8f9cc4, metal: 1, roughness: 0.3 };

/**
 * Where the shell glows fully it is glass with the sky of the dome below it: a drift of the milky way, and stars at two
 * depths, few and large enough to be seen from across the table. Everywhere else light runs in the seams only.
 */
const STARS_IN_GLASS = /* glsl */ `
  if ( matterB.w < 0.75 ) return lightColor * 1.1 * lightLevel * min( glow, seamLine );
  float drift = p.y * 0.8 + abs( p.x ) * 0.55 + 0.5 * noise( p * 2.6 );
  float milk = exp( - 14.0 * pow( fract( drift * 0.9 ) - 0.5, 2.0 ) ) * smoothstep( 0.25, 0.75, noise( p * 6.0 + 5.0 ) );
  vec3 light = vec3( 0.004, 0.008, 0.045 ) + milk * mix( vec3( 0.03, 0.08, 0.34 ), vec3( 0.13, 0.06, 0.3 ), noise( p * 1.7 + 9.0 ) );
  light += vec3( 0.05, 0.09, 0.34 ) * pow( 1.0 - facing, 3.0 );
  float pixel = max( length( dFdx( p ) ), length( dFdy( p ) ) );
  for ( int i = 0; i < 2; i ++ ) {
    float scale = 5.5 + 4.0 * float( i );
    vec3 q = p * scale + float( i ) * 13.7;
    vec3 cell = floor( q );
    float h = hash13( cell ), k = hash13( cell + 19.19 );
    vec3 star = vec3( 0.3 ) + 0.4 * vec3( k, hash13( cell + 7.3 ), h );
    // Never smaller than a pixel, but fainter instead
    float size = 0.075 + 0.15 * h * h, seen = max( size, pixel * scale * 0.8 );
    float spark = smoothstep( seen, seen * 0.2, length( fract( q ) - star ) ) * ( size * size ) / ( seen * seen );
    float twinkle = 0.65 + 0.35 * sin( lightTime * ( 0.5 + 1.7 * k ) + h * 40.0 );
    light += step( 0.3, k ) * spark * twinkle * mix( vec3( 0.7, 0.85, 1.0 ), vec3( 0.95, 0.8, 1.0 ), h ) * 5.0;
  }
  return light * ( 0.35 + lightLevel ) * glow;`;

/** Mother-of-pearl: the pale shells turn from blue to rose with the angle of the look. */
export const PEARL_SHEEN = /* glsl */ `
  float facingPearl = saturate( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
  float pale = smoothstep( 0.3, 0.5, min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) ) ) * ( 1.0 - matterB.y );
  float turned = 0.5 + 0.5 * cos( 6.2832 * ( 1.05 * facingPearl + 0.2 * vRestPosition.y ) );
  diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.9, 0.97, 1.1 ), vec3( 1.06, 0.95, 1.0 ), turned ), pale );`;

export const LIGHT: InnerLightLook = { color: BLUE, glsl: STARS_IN_GLASS, surfaceGlsl: PEARL_SHEEN };
