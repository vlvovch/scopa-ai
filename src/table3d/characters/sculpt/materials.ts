// The materials of sculpted figures.
//
// surfaceMaterial() covers everything matte or solid: what a spot is made of
// (fur, cloth, leather, clay, brass, glaze...) comes from the vertices, as
// sculpted with Shape.skin() and .paint(), so a whole figure is drawn with
// one material. SURFACES holds good starting values. Ordinary three.js
// geometry can use it too, after dress(); strands() makes whiskers and wires.
//
// On top of MeshStandardMaterial it adds
// - fibre and weave textures projected from three sides (no UVs needed),
// - `fuzz`: short hairs catching light at the rim (felt, fur, velvet),
// - `scatter`: light wrapping around soft matter (ears, clay, wax),
// - the sculpted occlusion, tinted by the colour of the surface.
//
// glassMaterial() is for clear shells; keep those few and small.

import {
  BufferAttribute, CatmullRomCurve3, Color, MeshPhysicalMaterial, MeshStandardMaterial, TubeGeometry, Uint16BufferAttribute, Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityLevel } from '../../contract';
import { SURFACE_DEFAULT, type Surface, type Vec3 } from './sdf';
import { acquireSurfaceTextures, releaseSurfaceTextures, type SurfaceTextures } from './textures';

/** Starting points; override what differs: { ...SURFACES.felt, color: 0x304a3a }. */
export const SURFACES = {
  fur: { roughness: 0.85, fuzz: 0.75, felt: 0.55, scatter: 0.25 },
  skin: { roughness: 0.55, fuzz: 0.15, scatter: 0.6 },
  clay: { roughness: 0.72, fuzz: 0.08, scatter: 0.3 },
  felt: { roughness: 0.92, fuzz: 0.8, felt: 1, scatter: 0.1 },
  cloth: { roughness: 0.88, fuzz: 0.4, weave: 0.55 },
  tweed: { roughness: 0.92, fuzz: 0.55, weave: 1, fleck: 0.8 },
  silk: { roughness: 0.45, fuzz: 0.5, weave: 0.2 },
  leather: { roughness: 0.42, fuzz: 0.05, felt: 0.12 },
  wood: { roughness: 0.55, scatter: 0.1 },
  brass: { color: 0xc99a45, roughness: 0.3, metal: 1 },
  silver: { color: 0xc9ccd2, roughness: 0.28, metal: 1 },
  ceramic: { roughness: 0.16, scatter: 0.35 },
  horn: { roughness: 0.35, scatter: 0.4 },
} as const satisfies Record<string, Partial<Surface>>;

const VERTEX_PARS = /* glsl */ `
#include <common>
attribute vec4 surfaceA;
attribute vec4 surfaceB;
varying vec4 vSurfaceA;
varying vec4 vSurfaceB;
varying vec3 vRestPosition;
varying vec3 vRestNormal;
`;

const VERTEX_MAIN = /* glsl */ `
#include <begin_vertex>
vSurfaceA = surfaceA;
vSurfaceB = surfaceB;
vRestPosition = position;
vRestNormal = normal;
`;

const FRAGMENT_PARS = /* glsl */ `
#include <lights_physical_pars_fragment>
varying vec4 vSurfaceA;
varying vec4 vSurfaceB;
varying vec3 vRestPosition;
varying vec3 vRestNormal;
#ifdef SURFACE_DETAIL
  uniform sampler2D feltMap;
  uniform sampler2D weaveMap;
#endif
float surfaceRim = 0.0;
vec4 matterA, matterB;
float sculptedOcclusion = 1.0;

void RE_Direct_Surface( const in IncidentLight incoming, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  IncidentLight directLight = incoming;
  // The lights behind a figure cast no shadows: keep them out of its hollows
  float behind = smoothstep( 0.2, - 0.4, dot( incoming.direction, geometryViewDir ) );
  directLight.color *= mix( 1.0, smoothstep( 0.35, 0.95, sculptedOcclusion ), behind );
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float dotNL = dot( geometryNormal, directLight.direction );
  float wrap = matterB.z * 0.6;
  // What reaches the shaded side has travelled through the matter and taken its colour
  float around = saturate( ( dotNL + wrap ) / ( 1.0 + wrap ) );
  vec3 through = max( 0.0, around * around - saturate( dotNL ) ) * mix( material.diffuseColor, vec3( 1.0 ), 0.15 );
  vec3 hairs = surfaceRim * saturate( dotNL * 0.7 + 0.3 ) * mix( material.diffuseColor, vec3( 1.0 ), 0.12 );
  reflectedLight.directDiffuse += ( through + hairs ) * directLight.color * RECIPROCAL_PI * ( 1.0 - material.metalness );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Surface
`;

const FRAGMENT_COLOR = /* glsl */ `
// At silhouettes, multisampling reads the vertex data a little outside its triangle
matterA = saturate( vSurfaceA );
matterB = saturate( vSurfaceB );
diffuseColor.rgb *= saturate( vColor.rgb );
sculptedOcclusion = saturate( vColor.a );
vec3 detailSlope = vec3( 0.0 );
#ifdef SURFACE_DETAIL
{
  vec3 side = abs( normalize( vRestNormal ) );
  side = side * side * side * side;
  side /= side.x + side.y + side.z;
  float feltAmount = matterA.z;
  float weaveAmount = matterA.w;
  if ( feltAmount > 0.01 ) {
    vec3 p = vRestPosition * 0.8;
    vec4 a = texture2D( feltMap, p.zy ), b = texture2D( feltMap, p.xz ), c = texture2D( feltMap, p.xy );
    vec4 s = vec4( a.xy, b.xy ) * 2.0 - 1.0;
    vec2 t = c.xy * 2.0 - 1.0;
    detailSlope += feltAmount * 0.55 * ( side.x * vec3( 0.0, s.y, s.x ) + side.y * vec3( s.z, 0.0, s.w ) + side.z * vec3( t, 0.0 ) );
    float height = dot( side, vec3( a.z, b.z, c.z ) );
    diffuseColor.rgb *= 1.0 + feltAmount * 0.75 * ( height - 0.55 );
  }
  if ( weaveAmount > 0.01 ) {
    vec3 p = vRestPosition * 0.85;
    vec4 a = texture2D( weaveMap, p.zy ), b = texture2D( weaveMap, p.xz ), c = texture2D( weaveMap, p.xy );
    vec4 s = vec4( a.xy, b.xy ) * 2.0 - 1.0;
    vec2 t = c.xy * 2.0 - 1.0;
    detailSlope += weaveAmount * 0.6 * ( side.x * vec3( 0.0, s.y, s.x ) + side.y * vec3( s.z, 0.0, s.w ) + side.z * vec3( t, 0.0 ) );
    float height = dot( side, vec3( a.z, b.z, c.z ) );
    float thread = dot( side, vec3( a.w, b.w, c.w ) );
    diffuseColor.rgb *= 1.0 + weaveAmount * 0.8 * ( height - 0.6 );
    diffuseColor.rgb *= 1.0 + matterB.x * 1.2 * ( thread - 0.5 );
  }
}
#endif
`;

const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
#ifdef SURFACE_DETAIL
{
  // Bump mapping without UVs (Mikkelsen): the slope is known in the space the
  // figure was modelled in, the screen derivatives carry it to the bent surface.
  vec3 px = dFdx( vViewPosition ), py = dFdy( vViewPosition );
  vec2 rise = vec2( dot( detailSlope, dFdx( vRestPosition ) ), dot( detailSlope, dFdy( vRestPosition ) ) );
  vec3 r1 = cross( py, normal ), r2 = cross( normal, px );
  float det = dot( px, r1 );
  normal = normalize( abs( det ) * normal - sign( det ) * ( rise.x * r1 + rise.y * r2 ) );
}
#endif
{
  float facing = saturate( dot( normal, normalize( vViewPosition ) ) );
  surfaceRim = matterA.y * pow( 1.0 - facing, 2.5 ) * 1.6;
}
`;

const FRAGMENT_OCCLUSION = /* glsl */ `
{
  vec3 crease = computeMultiBounceOcclusion( sculptedOcclusion, saturate( material.diffuseColor * 1.15 ) );
  reflectedLight.indirectDiffuse *= crease * ( 1.0 + surfaceRim );
  reflectedLight.directDiffuse *= mix( vec3( 1.0 ), crease, 0.55 );
  float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
  float glossOcclusion = computeSpecularOcclusion( dotNV, sculptedOcclusion, material.roughness );
  reflectedLight.indirectSpecular *= glossOcclusion;
  reflectedLight.directSpecular *= mix( 1.0, sculptedOcclusion, 0.6 );
}
`;

const FULL = 1;

/** Shared by all sculpted parts of a figure. Call its dispose() at the end. */
export function surfaceMaterial(quality: QualityLevel): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: FULL, metalness: FULL });
  const textures: SurfaceTextures | null = quality === 'low' ? null : acquireSurfaceTextures();
  if (textures) {
    material.defines = { ...material.defines, SURFACE_DETAIL: '' };
    material.addEventListener('dispose', releaseSurfaceTextures);
  }
  material.onBeforeCompile = (shader) => {
    if (textures) {
      shader.uniforms.feltMap = { value: textures.felt };
      shader.uniforms.weaveMap = { value: textures.weave };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_PARS)
      .replace('#include <begin_vertex>', VERTEX_MAIN);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', FRAGMENT_PARS)
      .replace('#include <color_fragment>', FRAGMENT_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * matterA.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * matterB.y;')
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
      .replace('#include <aomap_fragment>', FRAGMENT_OCCLUSION);
  };
  material.customProgramCacheKey = () => 'table3d-surface';
  return material;
}

/** Gives plain geometry the vertex data surfaceMaterial() reads. */
export function dress(geometry: BufferGeometry, surface: Partial<Surface>): BufferGeometry {
  const s = { ...SURFACE_DEFAULT, ...surface };
  const c = new Color(s.color);
  const count = geometry.getAttribute('position').count;
  const fill = <T extends Uint8Array | Uint16Array>(array: T, values: number[], top: number): T => {
    const row = values.map((v) => Math.round(v * top));
    for (let i = 0; i < array.length; i++) array[i] = row[i % 4];
    return array;
  };
  geometry.setAttribute('color', new Uint16BufferAttribute(fill(new Uint16Array(count * 4), [c.r, c.g, c.b, 1], 65535), 4, true));
  geometry.setAttribute('surfaceA', new BufferAttribute(fill(new Uint8Array(count * 4), [s.roughness, s.fuzz, s.felt, s.weave], 255), 4, true));
  geometry.setAttribute('surfaceB', new BufferAttribute(fill(new Uint8Array(count * 4), [s.fleck, s.metal, s.scatter, s.glow], 255), 4, true));
  return geometry;
}

/** Clear or tinted glass without a transmission pass (which would redraw the scene). */
export function glassMaterial(options: { color?: number; opacity?: number; roughness?: number } = {}): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: options.color ?? 0xffffff,
    transparent: true,
    opacity: options.opacity ?? 0.18,
    roughness: options.roughness ?? 0.04,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    depthWrite: false,
  });
}

/** Whiskers, wires, bristles: thin curved strands that taper to nothing, as one geometry. */
export function strands(curves: readonly (readonly Vec3[])[], radius: number, surface: Partial<Surface>): BufferGeometry {
  const rings = 10, sides = 5;
  const centre = new Vector3();
  const vertex = new Vector3();
  const parts = curves.map((points) => {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    const tube = new TubeGeometry(curve, rings, radius, sides - 1);
    const position = tube.getAttribute('position');
    for (let ring = 0; ring <= rings; ring++) {
      curve.getPointAt(ring / rings, centre);
      for (let i = ring * sides; i < (ring + 1) * sides; i++) {
        vertex.fromBufferAttribute(position, i).lerp(centre, (ring / rings) * 0.85);
        position.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
    }
    return tube;
  });
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return dress(merged, surface);
}
