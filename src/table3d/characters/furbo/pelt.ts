// Furbo's pelt: real hair over the sculpted locks, in layers (shells). The furry
// part of the figure is drawn again a dozen times, each time a little further out
// and bent the way the hair is combed, and every layer keeps only the
// cross-sections of the hairs, thinner towards the tips.
//
// It has to be cheap: the skin below it is a coarser copy of the sculpture, the
// lamps are worked out for its points and not for its pixels, and the outermost
// layer is drawn first, so that what it hides is not drawn at all.
//
// At the outline one looks between the layers. There, and only there, thin fins
// stand up on the edges of the skin and show the hairs from the side.

import {
  BufferAttribute, BufferGeometry, Color, Data3DTexture, InstancedBufferGeometry, LessDepth, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshStandardMaterial,
  RepeatWrapping, RGFormat, UnsignedByteType, Vector3, type SkinnedMesh,
} from 'three';
import type { HairLevel } from '../../stage/quality';
import { Pace } from '../../venues/kit/pace';
import { FigureMesh } from '../rig/FigureMesh';
import type { Fur, GrowingFur } from '../rig/Humanoid';
import type { RigSkeleton } from '../rig/skeleton';
import { SpringVector } from '../rig/spring';
import { seededRandom } from '../sculpt/noise';
import type { Vec3 } from '../sculpt/sdf';
import { COLOURS, isFur, type Combing } from './coat';

/** Layers by quality. 0 would leave him the sculpted locks alone, as `none` does. */
export const LAYERS: Record<HairLevel, number> = { none: 0, low: 4, medium: 10, high: 14 };

/** Length of the hair at a vertex, in world units; 0 where it ends, and less where none is near. */
export type HairLength = (x: number, y: number, z: number, bone: number, felt: number, open: number) => number;

const SIZE = 64;
/** Hairs along an edge of the texture, and tufts of them. */
const HAIRS = 13;
const TUFTS = 4;
/** Hairs across one lock of the combing. */
const HAIRS_IN_A_LOCK = 3.4;
/** The longest hair, which gets all the layers. */
export const LONGEST = 0.23;

/** Soft lumps that repeat after TUFTS, -1..1. */
function lump(seed: () => number): (x: number, y: number, z: number) => number {
  const values = Float32Array.from({ length: TUFTS ** 3 }, () => 2 * seed() - 1);
  const wave = (v: number) => {
    const at = Math.floor(v), t = v - at;
    return { a: at % TUFTS, b: (at + 1) % TUFTS, t: t * t * (3 - 2 * t) };
  };
  return (x, y, z) => {
    const u = wave(x * TUFTS), v = wave(y * TUFTS), w = wave(z * TUFTS);
    const row = (j: number, k: number) => {
      const from = (k * TUFTS + j) * TUFTS;
      return values[from + u.a] + (values[from + u.b] - values[from + u.a]) * u.t;
    };
    const sheet = (k: number) => row(v.a, k) + (row(v.b, k) - row(v.a, k)) * v.t;
    return sheet(w.a) + (sheet(w.b) - sheet(w.a)) * w.t;
  };
}

/**
 * Hairs that stand in space, in tufts: red says up to which share of the
 * length a hair is there, green how light it is. Most are the soft wool below,
 * and one in three is a long one that stands out of it.
 */
export async function hairs(pace = new Pace()): Promise<Data3DTexture> {
  const random = seededRandom(41);
  const tuft = lump(random);
  const step = SIZE / HAIRS;
  const data = new Uint8Array(SIZE ** 3 * 2);
  const REACH = 0.85 * step;
  // Thinner towards its end, by the square of the distance from its middle. A little blunt, or the tips are lost between the points of the picture
  const thin = Float32Array.from({ length: 257 }, (_, i) => 255 * (1 - (i / 256) ** 0.75)), share = 256 / REACH ** 2;
  const within = (cell: number) => (cell + 0.1 + 0.8 * random()) * step;
  for (let c = 0; c < HAIRS ** 3; c++) {
    if (c % HAIRS === 0) await pace.turn();
    const x = within(c % HAIRS), y = within(Math.floor(c / HAIRS) % HAIRS), z = within(Math.floor(c / HAIRS ** 2));
    const high = tuft(x / SIZE, y / SIZE, z / SIZE);
    const long = random() < 0.36;
    const tall = Math.min(1, (long ? 0.78 + 0.22 * random() : 0.4 + 0.3 * random()) * (1 + 0.3 * high));
    const light = 255 * Math.min(1, Math.max(0, 0.5 + 0.33 * high + 0.42 * (random() - 0.5)));
    // The nearest point of the texture is at +0.5
    const first = (v: number) => Math.ceil(v - REACH - 0.5), last = (v: number) => Math.floor(v + REACH - 0.5);
    for (let k = first(z); k <= last(z); k++) for (let j = first(y); j <= last(y); j++) {
      const deep = k + 0.5 - z, up = j + 0.5 - y, across = (deep * deep + up * up) * share;
      if (across >= 256) continue;
      const row = ((k & 63) * SIZE + (j & 63)) * SIZE;
      for (let i = first(x); i <= last(x); i++) {
        const aside = i + 0.5 - x, far = across + aside * aside * share;
        if (far >= 256) continue;
        const height = tall * thin[far | 0], at = 2 * (row + (i & 63));
        if (height <= data[at]) continue;
        data[at] = height;
        data[at + 1] = light;
      }
    }
  }
  const texture = new Data3DTexture(data, SIZE, SIZE, SIZE);
  texture.format = RGFormat;
  texture.type = UnsignedByteType;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  // At the outline a layer is seen edge on, and its hairs would melt into one
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Edge of a cell, in world units: for long hair, and for short, which would not hide that its skin is a coarse one. */
const CELL = { long: 0.08, short: 0.05 } as const;
const SHORT = 0.06;

/**
 * The furry part of a mesh with fewer points: one for each cell of a grid, and
 * for each side of a thin lock. Its points are the means of those of the
 * sculpture, so it bends and pulls faces with it.
 */
export async function pelt(from: BufferGeometry, comb: readonly Combing[], lengthOf: HairLength, pace = new Pace(), coarser = 1): Promise<InstancedBufferGeometry> {
  const read = (name: string) => from.getAttribute(name).array as Float32Array;
  const position = read('position'), normal = read('normal'), color = read('color'), matter = read('surfaceA'), tone = read('surfaceB');
  const skinIndex = read('skinIndex'), skinWeight = read('skinWeight');
  const count = position.length / 3;
  /** Less than 0 where there is no fur at all. */
  const long = new Float32Array(count).fill(-1);
  for (let i = 0; i < count; i++) {
    if (!isFur(matter[i * 4], matter[i * 4 + 3])) continue;
    long[i] = lengthOf(position[i * 3], position[i * 3 + 1], position[i * 3 + 2], skinIndex[i * 4], matter[i * 4 + 2] / 255, color[i * 4 + 3] / 65535);
  }
  await pace.turn();
  // Points that share a cell and look the same way become one, but a brow does not become one with the skin under it
  const place = new Int32Array(count).fill(-1);
  const first = new Map<number, number>();
  const next: number[] = [], lead: number[] = [], shares: number[] = [], sum: number[] = [];
  for (let i = 0; i < count; i++) {
    if (long[i] < 0) continue;
    const a = i * 3, short = long[i] < SHORT, cell = coarser * (short ? CELL.short : CELL.long);
    // Nine bits a side are enough for a figure, and a small number is found faster
    const key = ((((Math.floor(position[a] / cell) & 511) << 9 | (Math.floor(position[a + 1] / cell) & 511)) << 9 | (Math.floor(position[a + 2] / cell) & 511)) << 1) | (short ? 1 : 0);
    let at = first.get(key) ?? -1;
    while (at >= 0) {
      const b = lead[at] * 3;
      if (comb[skinIndex[i * 4]] === comb[skinIndex[lead[at] * 4]] && normal[a] * normal[b] + normal[a + 1] * normal[b + 1] + normal[a + 2] * normal[b + 2] > 0.3) break;
      at = next[at];
    }
    if (at < 0) {
      at = lead.length;
      lead.push(i);
      shares.push(0);
      sum.push(0);
      next.push(first.get(key) ?? -1);
      first.set(key, at);
    }
    place[i] = at;
    shares[at]++;
    sum[at] += long[i];
  }
  await pace.turn();
  const points = lead.length;
  const mean = (source: ArrayLike<number>, size: number, from = 0, stride = size) => {
    const out = new Float32Array(points * size);
    for (let i = 0; i < count; i++) {
      const at = place[i];
      if (at < 0) continue;
      const f = 1 / shares[at];
      for (let c = 0; c < size; c++) out[at * size + c] += source[i * stride + from + c] * f;
    }
    return out;
  };
  const geometry = new InstancedBufferGeometry();
  const at = mean(position, 3), out = mean(normal, 3), hair = new Float32Array(points * 4), root = new Float32Array(points * 3);
  const length = Float32Array.from(sum);
  for (let i = 0; i < points; i++) length[i] /= shares[i];
  for (let i = 0; i < points; i++) {
    const a = i * 3;
    const l = Math.hypot(out[a], out[a + 1], out[a + 2]) || 1;
    for (let c = 0; c < 3; c++) out[a + c] /= l;
  }
  // On what is round and thin the means lie below the sculpture, which would show through in patches
  const lift = new Float32Array(points);
  for (let i = 0; i < count; i++) {
    const to = place[i] * 3, a = i * 3;
    if (to < 0) continue;
    const above = (position[a] - at[to]) * out[to] + (position[a + 1] - at[to + 1]) * out[to + 1] + (position[a + 2] - at[to + 2]) * out[to + 2];
    lift[place[i]] = Math.max(lift[place[i]], above);
  }
  const way = new Float32Array(10);
  for (let i = 0; i < points; i++) {
    const a = i * 3;
    for (let c = 0; c < 3; c++) at[a + c] += lift[i] * out[a + c];
    comb[skinIndex[lead[i] * 4]](at[a], at[a + 1], at[a + 2], way);
    // It lies along the skin, but for where it is combed straight away from it
    const up = way[4] * out[a] + way[5] * out[a + 1] + way[6] * out[a + 2];
    const flat = Math.min(1.5, 1 / Math.max(0.01, Math.sqrt(Math.max(0, 1 - up * up))));
    for (let c = 0; c < 3; c++) {
      hair[i * 4 + c] = (way[4 + c] - up * out[a + c]) * flat;
      root[a + c] = way[7 + c];
    }
    hair[i * 4 + 3] = length[i];
  }
  await pace.turn();
  /** How pale or dark it is (TONE); which end of a fin: none here, see fins(); the longest hair of the triangles around, as a share of LONGEST. */
  const mark = new Uint8Array(points * 4);
  const pale = mean(tone, 1, 3, 4), tint = mean(color, 4), colors = new Uint16Array(points * 4);
  for (let i = 0; i < points; i++) mark[i * 4] = Math.round(pale[i]);
  for (let i = 0; i < colors.length; i++) colors[i] = Math.round(tint[i]);
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('normal', new BufferAttribute(out, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 4, true));
  geometry.setAttribute('mark', new BufferAttribute(mark, 4, true));
  geometry.setAttribute('hair', new BufferAttribute(hair, 4));
  geometry.setAttribute('root', new BufferAttribute(root, 3));
  const pick = <T extends Uint8Array | Float32Array>(target: T, source: ArrayLike<number>) => {
    lead.forEach((i, to) => {
      for (let c = 0; c < 4; c++) target[to * 4 + c] = source[i * 4 + c];
    });
    return target;
  };
  geometry.setAttribute('skinIndex', new BufferAttribute(pick(new Uint8Array(points * 4), skinIndex), 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(
    pick(new (skinWeight.constructor as new (length: number) => Float32Array)(points * 4), skinWeight), 4, from.getAttribute('skinWeight').normalized,
  ));
  await pace.turn();
  const index = from.getIndex()!.array;
  const kept = points > 65535 ? new Uint32Array(index.length) : new Uint16Array(index.length);
  let corners = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = place[index[i]], b = place[index[i + 1]], c = place[index[i + 2]];
    if (a < 0 || b < 0 || c < 0 || a === b || b === c || a === c) continue;
    const longest = Math.max(length[a], length[b], length[c]);
    if (longest === 0) continue;
    kept[corners++] = a;
    kept[corners++] = b;
    kept[corners++] = c;
    // Rounded up: layers that no triangle at this point has any more need no light
    const share = Math.min(255, Math.ceil((255 * longest) / LONGEST));
    if (share > mark[a * 4 + 2]) mark[a * 4 + 2] = share;
    if (share > mark[b * 4 + 2]) mark[b * 4 + 2] = share;
    if (share > mark[c * 4 + 2]) mark[c * 4 + 2] = share;
  }
  geometry.setIndex(new BufferAttribute(kept.slice(0, corners), 1));
  const faces = [];
  for (const morph of from.morphAttributes.position ?? []) {
    await pace.turn();
    const moved = new BufferAttribute(mean(morph.array, 3), 3);
    moved.name = morph.name;
    faces.push(moved);
  }
  if (faces.length) geometry.morphAttributes.position = faces;
  geometry.morphTargetsRelative = true;
  geometry.boundingSphere = from.boundingSphere?.clone() ?? null;
  return geometry;
}

/** Shorter hair does not show from the side. */
const FIN = 0.07;

/** Two rows of points for the long hair of a pelt, at the roots and at the tips, and the fins between them on the edges of its triangles. */
export function fins(of: BufferGeometry): BufferGeometry {
  const hair = of.getAttribute('hair').array, index = of.getIndex()!.array;
  const row = new Int32Array(hair.length / 4).fill(-1), points: number[] = [], edges: number[] = [];
  const at = (i: number) => (row[i] < 0 ? (row[i] = points.push(i) - 1) : row[i]);
  for (let i = 0; i < index.length; i++) {
    // The triangle on the other side has every edge the other way round
    const a = index[i], b = index[i % 3 === 2 ? i - 2 : i + 1];
    if (a > b || hair[a * 4 + 3] < FIN || hair[b * 4 + 3] < FIN) continue;
    edges.push(at(a), at(b));
  }
  const count = points.length;
  const twice = (from: BufferAttribute): BufferAttribute => {
    const { array, itemSize: size } = from;
    const target = new (array.constructor as new (length: number) => typeof array)(2 * count * size);
    points.forEach((i, to) => {
      for (let c = 0; c < size; c++) target[to * size + c] = target[(count + to) * size + c] = array[i * size + c];
    });
    const copy = new BufferAttribute(target, size, from.normalized);
    copy.name = from.name;
    return copy;
  };
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(of.attributes)) geometry.setAttribute(name, twice(attribute as BufferAttribute));
  const mark = geometry.getAttribute('mark') as BufferAttribute;
  for (let i = 0; i < 2 * count; i++) mark.setY(i, i < count ? 0.5 : 1);
  // To be seen from both sides
  const faces = new Uint16Array(edges.length * 6);
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1];
    faces.set([a, b, b + count, a, b + count, a + count, b, a, b + count, b + count, a, a + count], i * 6);
  }
  geometry.setIndex(new BufferAttribute(faces, 1));
  if (of.morphAttributes.position) geometry.morphAttributes.position = of.morphAttributes.position.map((morph) => twice(morph as BufferAttribute));
  geometry.morphTargetsRelative = true;
  geometry.boundingSphere = of.boundingSphere?.clone() ?? null;
  return geometry;
}

const VERTEX = /* glsl */ `
// Only the fragment shader has these; a part of the lights asks for them that is not used here
#define dFdx( v ) ( v )
#define dFdy( v ) ( v )
#include <common>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <lights_pars_begin>
#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
  struct SpotLightShadow {
    float shadowIntensity;
    float shadowBias;
    float shadowNormalBias;
    float shadowRadius;
    vec2 shadowMapSize;
  };
  uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
  uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
  uniform highp sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
  float shade( const in SpotLightShadow light, highp sampler2DShadow map, vec4 coord ) {
    vec3 at = coord.xyz / coord.w;
    at.z += light.shadowBias;
    vec2 reach = light.shadowRadius / light.shadowMapSize;
    float lit = texture( map, at );
    lit += texture( map, at + vec3( reach.x, 0.3 * reach.y, 0.0 ) ) + texture( map, at + vec3( - reach.x, - 0.3 * reach.y, 0.0 ) );
    lit += texture( map, at + vec3( - 0.3 * reach.x, reach.y, 0.0 ) ) + texture( map, at + vec3( 0.3 * reach.x, - reach.y, 0.0 ) );
    return mix( 1.0, lit / 5.0, light.shadowIntensity );
  }
#endif
#ifdef USE_ENVMAP
  uniform float envMapIntensity;
  uniform mat3 envMapRotation;
  uniform samplerCube envMap;
#endif
attribute vec4 hair;
attribute vec3 root;
// How pale it is; 0.5 at the foot of a fin, 1 at its tips, and 0 for the layers; the longest hair around
attribute vec4 mark;
uniform float layers;
uniform vec3 give;
uniform vec3 coatCream;
uniform vec3 coatDark;
varying vec3 vRoot;
// Between the edge of a triangle and the middle of the pixel these would go beyond what they are at the corners
centroid varying vec3 vHair;
centroid varying vec3 vOther;
centroid varying vec4 vLit;
centroid varying vec2 vCover;
vec3 light, glow;

/** One lamp on the hair: around the form it reaches further than on a hard surface, and it shines through the tips. */
void shine( const in IncidentLight lamp, vec3 normal, vec3 view, float open ) {
  float behind = smoothstep( 0.2, - 0.4, dot( lamp.direction, view ) );
  vec3 falling = lamp.color * mix( 1.0, smoothstep( 0.35, 0.95, open ), behind );
  float facing = dot( lamp.direction, normal );
  float around = saturate( ( facing + 0.3 ) / 1.3 );
  light += falling * around * around;
  float edge = pow( 1.0 - saturate( dot( normal, view ) ), 2.0 ) * smoothstep( 0.03, 0.11, hair.w );
  glow += falling * ( edge * saturate( facing * 0.7 + 0.3 ) + 0.6 * saturate( facing + 0.7 ) * pow( saturate( - dot( lamp.direction, view ) ), 6.0 ) );
}

/** The number of the last layer for hair of a length: there are two at least, or a point would be divided by nothing. */
float lastFor( float share ) {
  return max( 1.0, layers * min( 1.0, 0.28 + 0.72 * share ) - 1.0 );
}

void main() {
  #include <beginnormal_vertex>
  // The outermost layer comes first: what it hides need not be painted.
  // Short hair needs fewer: the rest of them lie in the last one, where the depth test drops them
  float last = lastFor( hair.w / LONGEST );
  float high = mix( 0.94, 0.14, min( 1.0, float( gl_InstanceID ) / last ) );
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  vec3 normal = normalize( transformedNormal );
  // 1 where the skin is seen from the side, and the fins stand up
  float aside = 1.0 - smoothstep( 0.12, 0.42, abs( dot( normal, normalize( ( modelViewMatrix * vec4( position, 1.0 ) ).xyz ) ) ) );
  bool fin = mark.y > 0.25;
  if ( fin ) high = step( 0.75, mark.y );
  float on = fin ? high * aside : high;
  vec3 transformed = position + hair.w * ( objectNormal * ( 0.95 * on - 0.25 * on * on ) + hair.xyz * ( 0.35 * on + 0.7 * on * on ) );
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  transformed += hair.w * on * on * give;
  #include <project_vertex>
  // No light on what lies in the last layer again, and not to be drawn
  if ( ! fin && float( gl_InstanceID ) >= lastFor( mark.z ) + 1.0 ) {
    vCover = vec2( 1.0, 0.0 );
    return;
  }
  vec3 view = normalize( - mvPosition.xyz );
  #include <fog_vertex>
  vRoot = root * HAIR_GRAIN;

  float open = color.a;
  light = glow = vec3( 0.0 );
  IncidentLight lamp;
  #if NUM_POINT_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], mvPosition.xyz, lamp );
      shine( lamp, normal, view, open );
    }
    #pragma unroll_loop_end
  #endif
  #if NUM_SPOT_LIGHTS > 0
    vec3 up = transformDirectionByInverseViewMatrix( normal, viewMatrix );
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo( spotLights[ i ], mvPosition.xyz, lamp );
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
        if ( receiveShadow ) lamp.color *= shade( spotLightShadows[ i ], spotShadowMap[ i ], spotLightMatrix[ i ] * ( modelMatrix * vec4( transformed, 1.0 ) + vec4( up * 0.06, 0.0 ) ) );
      #endif
      shine( lamp, normal, view, open );
    }
    #pragma unroll_loop_end
  #endif
  #if NUM_DIR_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      getDirectionalLightInfo( directionalLights[ i ], lamp );
      shine( lamp, normal, view, open );
    }
    #pragma unroll_loop_end
  #endif
  vec3 around = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
      around += getHemisphereLightIrradiance( hemisphereLights[ i ], normal );
    }
    #pragma unroll_loop_end
  #endif
  #ifdef USE_ENVMAP
    // The last of its pictures is the light from all sides
    around += PI * envMapIntensity * textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( normal, viewMatrix ), 16.0 ).rgb;
  #endif
  light += around * open;
  // Held back where it is strongest, or single locks would flare up at the outline
  glow /= 1.0 + 0.35 * max( glow.r, max( glow.g, glow.b ) );

  // Next to a border the hair is of one colour or of the other
  float tone = mark.x * 2.0 - 1.0;
  // At a grazing angle the tips catch some light of their own, which shows most where the hair is dark
  float sheen = 0.05 * pow( 1.0 - saturate( dot( normal, view ) ), 2.0 ) * high;
  // The sculpted locks shine a little, which pales them; so that both look dyed alike
  const vec3 paler = vec3( 0.95, 0.99, 0.97 );
  vHair = color.rgb * paler + 0.006 + sheen;
  vOther = ( tone > 0.0 ? coatCream : coatDark ) * paler + 0.006 + sheen;
  // Little light gets down to the roots, and what does has taken their colour; short hair is light all through
  float lit = max( smoothstep( 0.0, 0.7, high ), 1.0 - 0.85 * smoothstep( 0.02, 0.12, hair.w ) );
  vec3 own = mix( vHair, vOther, step( 0.5, abs( tone ) ) );
  vLit.rgb = RECIPROCAL_PI * ( light * mix( 0.28 + 0.7 * own, vec3( 1.28 ), lit ) + glow * high * high );
  // Wider than the border itself, for smoothstep() is dear where it counts
  vLit.a = ( abs( tone ) - 0.81 ) / 0.24 + 0.5;
  vCover = vec2( high * TALLEST, 1.0 );
  if ( fin ) vCover.x *= 0.75;
  else {
    // The last layer is the wool under it all. The upper ones give way to the fins,
    // where one looks between them, or each would show as a row of dots
    float between = max( aside, 1.0 - smoothstep( 0.0, 0.5, dot( normal, view ) ) );
    vCover.x += 0.5 * between * high * smoothstep( 0.8 * FIN, FIN, hair.w ) - 4.0 * step( last, float( gl_InstanceID ) );
    vCover.y = smoothstep( 0.004, 0.016, hair.w );
  }
}
`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform mediump sampler3D hairMap;
uniform bool halves;
varying vec3 vRoot;
centroid varying mediump vec3 vHair;
centroid varying mediump vec3 vOther;
centroid varying mediump vec4 vLit;
centroid varying mediump vec2 vCover;

void main() {
  mediump vec2 strand = texture( hairMap, vRoot ).rg;
  // Where a hair is finer than the picture its tuft makes the outline, and softly
  vec3 wide = dFdx( vRoot ), tall = dFdy( vRoot );
  float fine = HAIR_SIZE * HAIR_SIZE * min( dot( wide, wide ), dot( tall, tall ) );
  mediump float cover = clamp( ( strand.r - vCover.x ) * 12.0 / ( 1.0 + 0.3 * min( fine, 12.0 ) ) + 0.5, 0.0, 1.0 ) * vCover.y;
  // Two samples can show a half; from a quarter a chip may make a pattern of dots
  if ( halves ) cover = floor( cover * 2.0 + 0.5 ) * 0.5;
  if ( cover < 0.12 ) discard;
  // Every hair is on its own side of the border
  mediump vec3 tint = mix( vHair, vOther, clamp( vLit.a + 2.6 * strand.g, 0.0, 1.0 ) );
  tint *= mix( vec3( 0.8, 0.72, 0.66 ), vec3( 1.27, 1.42, 1.62 ), strand.g );
  gl_FragColor = vec4( tint * vLit.rgb, cover );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/** A standard material by name only: that way three.js gives it the lamps and the surroundings. */
export function peltMaterial(uniforms: Record<string, { value: unknown }>): MeshStandardMaterial {
  // The layers in which short hair does not go on all lie in one place: only the first of them is drawn
  const material = new MeshStandardMaterial({ vertexColors: true, alphaToCoverage: true, depthFunc: LessDepth });
  material.defines = {
    ...material.defines,
    HAIR_GRAIN: (HAIRS_IN_A_LOCK / HAIRS).toFixed(4), HAIR_SIZE: SIZE.toFixed(1), TALLEST: '0.9', LONGEST: LONGEST.toFixed(2), FIN: FIN.toFixed(2),
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX;
    shader.fragmentShader = FRAGMENT;
  };
  material.customProgramCacheKey = () => 'table3d-pelt';
  return material;
}

/** Hair on one mesh of the figure, by its name. It lags behind where a point of a bone goes. */
export interface Patch {
  mesh: string;
  comb: readonly Combing[];
  bone: string;
  at: Vec3;
  /** How much coarser still the skin below the hair is at low quality. */
  coarser: number;
}

/** How far the tips stay behind for one unit that the figure is ahead, in lengths of the hair, and the most of it. */
const GIVE = { share: 2.4, most: 0.55, frequency: 3.2, damping: 0.45 } as const;

export class Pelt implements Fur {
  private readonly patches: { hair: FigureMesh[]; skin: SkinnedMesh; geometry: InstancedBufferGeometry; lag: SpringVector; give: Vector3; arm: Vector3; bone: string }[] = [];
  private readonly layers = { value: 1 };
  private readonly halves = { value: false };
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly ahead = new Vector3();
  private started = false;

  constructor(private readonly skeleton: RigSkeleton, private readonly hairMap: Data3DTexture) {}

  add(mesh: SkinnedMesh, { bone, at }: Patch, geometry: InstancedBufferGeometry, upright: BufferGeometry): void {
    const give = new Vector3();
    const material = peltMaterial({
      layers: this.layers, halves: this.halves, give: { value: give }, hairMap: { value: this.hairMap }, coatCream: { value: new Color(COLOURS.cream) }, coatDark: { value: new Color(COLOURS.dark) },
    });
    const hair = [upright, geometry].map((part, i) => {
      const drawn = new FigureMesh(part, material);
      drawn.name = `${mesh.name}-${i ? 'pelt' : 'pelt-fins'}`;
      drawn.bind(mesh.skeleton, new Matrix4());
      drawn.frustumCulled = false;
      drawn.receiveShadow = true;
      drawn.morphTargetInfluences = mesh.morphTargetInfluences;
      drawn.renderOrder = i - 3;
      mesh.parent!.add(drawn);
      return drawn;
    });
    const lag = new SpringVector();
    lag.frequency = GIVE.frequency;
    lag.damping = GIVE.damping;
    const { restPosition, restRotation } = this.skeleton.get(bone);
    const arm = new Vector3(...at).sub(restPosition).applyQuaternion(restRotation.clone().invert());
    this.materials.push(material);
    this.patches.push({ hair, skin: mesh, geometry, lag, give, arm, bone });
  }

  setQuality(level: HairLevel): void {
    const layers = LAYERS[level];
    this.layers.value = Math.max(2, layers);
    // The other tiers have two samples, and so has the highest when it goes without its extras
    this.halves.value = level !== 'high';
    for (const { hair, skin, geometry } of this.patches) {
      hair.forEach((mesh) => (mesh.visible = layers > 0));
      geometry.instanceCount = Math.max(2, layers);
      // The hair first: most of the skin is hidden below it
      skin.renderOrder = layers > 0 ? -1 : 0;
    }
  }

  update(dt: number): void {
    for (const { lag, give, arm, bone } of this.patches) {
      const { position, rotation } = this.skeleton.get(bone);
      this.ahead.copy(arm).applyQuaternion(rotation).add(position);
      if (!this.started) lag.settle(this.ahead);
      lag.step(this.ahead, dt);
      give.subVectors(lag.value, this.ahead).multiplyScalar(GIVE.share).clampLength(0, GIVE.most);
    }
    this.started = true;
  }

  dispose(): void {
    this.patches.forEach(({ hair }) => hair.forEach((mesh) => mesh.geometry.dispose()));
    this.materials.forEach((material) => material.dispose());
    this.hairMap.dispose();
  }
}

/**
 * Begins with the hairs, and goes on with each mesh as it comes: most of the
 * time that takes the page would only wait for the sculptor. In small steps,
 * as the page is in use meanwhile.
 */
export function growPelt(skeleton: RigSkeleton, patches: readonly Patch[], lengthOf: HairLength, quality: HairLevel): GrowingFur {
  const hairMap = hairs();
  const skins = new Map<string, Promise<[InstancedBufferGeometry, BufferGeometry]>>();
  const cover = async (geometry: BufferGeometry, { comb, coarser }: Patch): Promise<[InstancedBufferGeometry, BufferGeometry]> => {
    const pace = new Pace(), layers = await pelt(geometry, comb, lengthOf, pace, quality === 'low' ? coarser : 1);
    await pace.turn();
    return [layers, fins(layers)];
  };
  return {
    skin: (name, geometry) => {
      const patch = patches.find(({ mesh }) => mesh === name);
      if (patch) skins.set(name, cover(geometry, patch));
    },
    worn: async (meshes) => {
      const fur = new Pelt(skeleton, await hairMap);
      for (const patch of patches) fur.add(meshes[patch.mesh], patch, ...(await skins.get(patch.mesh)!));
      fur.setQuality(quality);
      return fur;
    },
  };
}
