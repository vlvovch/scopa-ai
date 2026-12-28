// Less work for every pixel at the lowest quality. What a lamp does to matter is
// computed with the short formula that games on phones use, a lamp that does not
// reach a pixel is skipped, and the lamps behind the opponent, which are there
// to outline him, are left out where they do not reach at all: cards, cloth,
// what stands on the table. The filter for the shadows is in softShadows.ts.
//
// It is switched on for each material (simplerLight), by names that three.js
// makes part of the program: the shaders of the other tiers stay as they are.

import { Mesh, ShaderChunk, type Material, type MeshStandardMaterial, type Object3D } from 'three';

/** Defined in every material that is lit with less work. */
export const SIMPLER = 'SIMPLER_LIGHT';
/** Besides: only the lamp over the table, and none of those behind the opponent. */
const NO_RIMS = 'NO_RIM_LIGHTS';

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

/** Everything in `root` is lit with less work from now on. */
export function simplerLight(root: Object3D, behind = root.userData.outlined === true): void {
  for (const material of litOf(root)) {
    if (material.defines?.[SIMPLER] !== undefined) continue;
    material.defines = { ...material.defines, [SIMPLER]: '', ...(!behind && { [NO_RIMS]: '' }) };
    material.needsUpdate = true;
  }
  root.children.forEach((child) => simplerLight(child, behind || child.userData.outlined === true));
}

/** Everything in `root` is lit as at the other tiers again. */
export function fullLight(root: Object3D): void {
  root.traverse((node) => {
    for (const material of litOf(node)) {
      if (material.defines?.[SIMPLER] === undefined) continue;
      material.defines = Object.fromEntries(Object.entries(material.defines).filter(([name]) => name !== SIMPLER && name !== NO_RIMS));
      material.needsUpdate = true;
    }
  });
}
