// Soft shadows with two scales, as under a real lamp: whatever touches the
// table has a tight shadow, whatever is held above it (hands, flying cards,
// the opponent) a wide, soft one. Three.js filters both with one radius, so
// its filter is replaced here, once, for all materials.

import { ShaderChunk } from 'three';
import { FEW_READS } from './simplerLight';

/** Depth range of the key light's shadow camera; the filter needs it to measure gaps. */
export const SHADOW_NEAR = 4;
export const SHADOW_FAR = 32;

/** Occluders closer than this to the surface count as touching it (world units). */
const CONTACT_GAP = 0.3;

const PER_UNIT = ((SHADOW_NEAR * SHADOW_FAR) / (SHADOW_FAR - SHADOW_NEAR)).toFixed(4);

/** Goes in front of the filter, outside any branch: it needs screen-space derivatives. */
const RECEIVER_PLANE = /* glsl */ `
			float shadowW = shadowCoord.w;
			shadowCoord.xyz /= shadowCoord.w;
			// Depth per world unit at this distance from the lamp.
			float perUnit = ${PER_UNIT} / ( shadowW * shadowW );
			// How the surface's own depth changes across the shadow map: tilted surfaces
			// would otherwise shade themselves wherever the filter reaches sideways.
			vec3 across = dFdx( shadowCoord.xyz ), down = dFdy( shadowCoord.xyz );
			float det = across.x * down.y - across.y * down.x;
			vec2 slope = abs( det ) > 1e-12
				? vec2( down.y * across.z - across.y * down.z, across.x * down.z - down.x * across.z ) / det
				: vec2( 0.0 );
			float steepest = perUnit * 0.2;
`;

const FILTER = /* glsl */ `
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				vec2 reach = shadowRadius / shadowMapSize;
				float gap = ${CONTACT_GAP.toFixed(2)} * perUnit;
				float touching = 0.0, tightFar = 0.0, soft = 0.0;
				for ( int i = 0; i < 6; i ++ ) {
					vec2 tight = vogelDiskSample( i, 6, phi ) * reach * 0.3;
					vec3 at = vec3( shadowCoord.xy + tight, shadowCoord.z + clamp( dot( slope, tight ), - steepest, steepest ) );
					touching += texture( shadowMap, at );
					tightFar += texture( shadowMap, at - vec3( 0.0, 0.0, gap ) );
					vec2 wide = vogelDiskSample( i + 8, 14, phi ) * reach;
					soft += texture( shadowMap, vec3( shadowCoord.xy + wide, shadowCoord.z - gap + clamp( dot( slope, wide ), - steepest, steepest ) ) );
				}
				if ( soft > 5.999 ) {
					soft = 1.0;
				} else {
					for ( int i = 0; i < 8; i ++ ) {
						vec2 wide = vogelDiskSample( i, 14, phi ) * reach;
						soft += texture( shadowMap, vec3( shadowCoord.xy + wide, shadowCoord.z - gap + clamp( dot( slope, wide ), - steepest, steepest ) ) );
					}
					soft /= 14.0;
				}
				shadow = min( soft, 1.0 - max( 0.0, tightFar - touching ) / 6.0 );
`;

/**
 * For less light (simplerLight.ts): four soft samples round about, and only where they do not
 * agree five more between them. Side by side they need no noise to look smooth. One
 * width will do for all: what lies on the table has its own soft shadow
 * (cards/cardMeshes.ts).
 */
const SHORT_FILTER = /* glsl */ `
				vec2 apart = shadowRadius * ${(0.4).toFixed(2)} / shadowMapSize;
				shadow = 0.0;
				for ( int i = 0; i < 4; i ++ ) {
					vec2 corner = vec2( i & 1, i >> 1 ) * 2.0 - 1.0;
					vec2 aside = corner * apart;
					shadow += texture( shadowMap, vec3( shadowCoord.xy + aside, shadowCoord.z + clamp( dot( slope, aside ), - steepest, steepest ) ) );
				}
				if ( shadow > 0.001 && shadow < 3.999 ) {
					vec2 slant = clamp( slope * apart, - steepest, steepest );
					shadow += 2.0 * texture( shadowMap, vec3( shadowCoord.xy + vec2( apart.x, 0.0 ), shadowCoord.z + slant.x ) );
					shadow += 2.0 * texture( shadowMap, vec3( shadowCoord.xy - vec2( apart.x, 0.0 ), shadowCoord.z - slant.x ) );
					shadow += 2.0 * texture( shadowMap, vec3( shadowCoord.xy + vec2( 0.0, apart.y ), shadowCoord.z + slant.y ) );
					shadow += 2.0 * texture( shadowMap, vec3( shadowCoord.xy - vec2( 0.0, apart.y ), shadowCoord.z - slant.y ) );
					shadow = ( shadow + 4.0 * texture( shadowMap, shadowCoord.xyz ) ) / 16.0;
				} else {
					shadow *= 0.25;
				}
`;

let installed = false;

/** Call before any material is compiled; later calls do nothing. */
export function installSoftShadows(): void {
  if (installed) return;
  installed = true;
  const source = ShaderChunk.shadowmap_pars_fragment;
  const start = source.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;');
  const end = source.indexOf(') * 0.2;', start);
  const divide = 'shadowCoord.xyz /= shadowCoord.w;';
  // Another version of three.js: keep its own filter.
  if (start < 0 || end < 0 || !source.includes(divide)) return;
  ShaderChunk.shadowmap_pars_fragment = (source.slice(0, start) + `#ifdef ${FEW_READS}\n${SHORT_FILTER}\n#else\n${FILTER}\n#endif\n` + source.slice(end + ') * 0.2;'.length)).replace(divide, RECEIVER_PLANE);
}
