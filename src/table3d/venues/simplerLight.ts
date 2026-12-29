// Less work for every pixel, as much less as the tier says (`light` in
// stage/quality.ts):
//
// - `less`: the lamps behind the opponent, which are there to outline him, light
//   him alone, and not cards, cloth and what stands on the table; and the shadow
//   map is read in few places (softShadows.ts).
// - `least`: besides, what a lamp does to matter is computed with the short
//   formula that games on phones use, and a lamp that does not reach a pixel is
//   skipped.
//
// It is switched on for each material (lightWith), by names that three.js makes
// part of the program: with `full` light nothing of this is in the shaders.

import { Mesh, ShaderChunk, type Material, type MeshStandardMaterial, type Object3D } from 'three';
import type { Light } from '../stage/quality';

/** The short formula. */
export const SIMPLER = 'SIMPLER_LIGHT';
/** The short filter for the shadows. */
export const FEW_READS = 'FEW_SHADOW_READS';
/** Only the lamp over the table, and none of those behind the opponent. */
export const NO_RIMS = 'NO_RIM_LIGHTS';
const NAMES = [SIMPLER, FEW_READS, NO_RIMS];

const DIRECT = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';

/** A short form of GGX with Fresnel and visibility in one (after Karis and Lazarov). */
const SHORT = /* glsl */ `
	#if defined( ${SIMPLER} ) && ! defined( USE_CLEARCOAT ) && ! defined( USE_SHEEN )
		vec3 arriving = saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * RECIPROCAL_PI;
		vec3 between = normalize( directLight.direction + geometryViewDir );
		float upright = saturate( dot( geometryNormal, between ) ), aslant = saturate( dot( directLight.direction, between ) );
		float alpha = material.roughness * material.roughness, square = alpha * alpha;
		float spread = upright * upright * ( square - 1.0 ) + 1.0001;
		float gloss = square / ( spread * spread * max( 0.1, aslant * aslant ) * ( alpha * 4.0 + 2.0 ) );
		reflectedLight.directSpecular += arriving * material.specularColorBlended * min( gloss, 100.0 );
		reflectedLight.directDiffuse += arriving * material.diffuseContribution * 0.96;
		return;
	#endif
`;

let installed = false;

/** Call before any material is compiled; later calls do nothing. */
export function installSimplerLight(): void {
  if (installed) return;
  installed = true;
  const start = ShaderChunk.lights_physical_pars_fragment.indexOf('void RE_Direct_Physical(');
  const at = ShaderChunk.lights_physical_pars_fragment.indexOf(DIRECT, start);
  const lamps = ShaderChunk.lights_fragment_begin;
  const each = 'for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {';
  const from = lamps.lastIndexOf('#pragma unroll_loop_start', lamps.indexOf(each));
  const end = '#pragma unroll_loop_end';
  const to = lamps.indexOf(end, from) + end.length;
  // Another version of three.js: light everything as ever.
  if (start < 0 || at < 0 || from < 0 || to < from) return;
  const physical = ShaderChunk.lights_physical_pars_fragment;
  ShaderChunk.lights_physical_pars_fragment = physical.slice(0, at) + SHORT + physical.slice(at);
  const loop = lamps.slice(from, to);
  // The lamp over the table is the one with shadows, and those come first
  const first = loop.replace(each, each.replace('NUM_SPOT_LIGHTS', 'NUM_SPOT_LIGHT_SHADOWS'));
  ShaderChunk.lights_fragment_begin = [
    `#ifdef ${SIMPLER}\n\t#define IF_LIT if ( directLight.visible )\n#else\n\t#define IF_LIT\n#endif\n`,
    lamps.slice(0, from), `#ifdef ${NO_RIMS}\n${first}\n#else\n${loop}\n#endif`, lamps.slice(to),
  ].join('').replace(/RE_Direct\( directLight,/g, 'IF_LIT RE_Direct( directLight,');
}

const isLit = (material: Material): material is MeshStandardMaterial => 'isMeshStandardMaterial' in material;

/** Whoever sits before the lamps behind him: everything in this group is lit by all of them. */
export const outlined = (object: Object3D): void => void (object.userData.outlined = true);

const litOf = (object: Object3D): MeshStandardMaterial[] =>
  (object instanceof Mesh ? ([object.material].flat() as Material[]).filter(isLit) : []);

/** Everything in `root` is lit like that from now on. */
export function lightWith(light: Light, root: Object3D, behind = root.userData.outlined === true): void {
  const less = light !== 'full', least = light === 'least';
  for (const material of litOf(root)) {
    const has = (name: string) => material.defines?.[name] !== undefined;
    // Another program only if it has to be
    if (has(FEW_READS) === less && has(SIMPLER) === least) continue;
    const others = Object.entries(material.defines ?? {}).filter(([name]) => !NAMES.includes(name));
    material.defines = {
      ...Object.fromEntries(others), ...(least && { [SIMPLER]: '' }), ...(less && { [FEW_READS]: '' }), ...(less && !behind && { [NO_RIMS]: '' }),
    };
    material.needsUpdate = true;
  }
  root.children.forEach((child) => lightWith(light, child, behind || child.userData.outlined === true));
}
