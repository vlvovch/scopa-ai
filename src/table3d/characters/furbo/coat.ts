// Furbo's coat: combed locks of fur instead of the wool that felt and other
// animals are made of, and borders where the locks of one colour lie over the
// other. The sculpture gives the big locks; the fine ones are finer than its
// mesh and are drawn by the material, as a brush would paint them on a puppet.
//
// - Which way the hair runs is worked out for each vertex from where it sits
//   (the attribute `coat`): away from the muzzle over the head, down the throat,
//   along the tail and towards the claws. Its first three numbers stay the same
//   along a hair, so that locks follow the form without a seam. That is done on
//   every visit, after the sculpture, and is not kept with it.
// - How much of it shows is the surface's `felt`.
// - Dark, orange or cream is painted with TONE, in wide soft borders: here
//   every lock decides for itself on which side it is.

import {
  Color, Data3DTexture, Int16BufferAttribute, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType, Vector3,
  type BufferGeometry, type MeshStandardMaterial,
} from 'three';
import { seededRandom } from '../sculpt/noise';
import type { Vec3 } from '../sculpt/sdf';

export const COLOURS = { orange: 0xc05a1c, cream: 0xe9d8ba, dark: 0x38211a } as const;

/** Painted into `glow`, which only figures with a light inside use. */
export const TONE = { dark: { glow: 0 }, orange: { glow: 0.5 }, cream: { glow: 1 } } as const;

// -- which way it runs ----------------------------------------------------------

/**
 * Out: the place across the hair in locks (three numbers), and along it in lengths
 * of a lock; then the direction in which it runs; then the place of its root in a
 * space where hairs stand in locks, wide across and drawn out along the way they run.
 */
export type Combing = (x: number, y: number, z: number, out: Float32Array) => void;

/** Roots for each length of a lock, in locks. */
const ROOTS = 2.8;

/** The direction, and the root: along `n`, in which the place across the hair does not change. */
function write(out: Float32Array, dx: number, dy: number, dz: number, nx: number, ny: number, nz: number): void {
  const on = out[3] * ROOTS;
  out[4] = dx;
  out[5] = dy;
  out[6] = dz;
  out[7] = out[0] + nx * on;
  out[8] = out[1] + ny * on;
  out[9] = out[2] + nz * on;
}

/** Away from a point; the locks get wider with the distance. `width` is that at a distance of 1; nearer than `even` it hardly changes. */
export function away(from: Vec3, width: number, length: number, even = 0): Combing {
  return (x, y, z, out) => {
    const dx = x - from[0], dy = y - from[1], dz = z - from[2];
    const far = Math.hypot(dx, dy, dz);
    const f = 1 / (Math.max(0.05, Math.hypot(even, far)) * width);
    out[0] = dx * f;
    out[1] = dy * f;
    out[2] = dz * f;
    out[3] = far / length;
    write(out, dx / far, dy / far, dz / far, dx / far, dy / far, dz / far);
  };
}

/** In one direction (of length 1); on the other side of the figure in its mirror image. */
export function straight([ax, ay, az]: Vec3, width: number, length: number): Combing {
  return (x, y, z, out) => {
    const side = Math.abs(x);
    const along = side * ax + y * ay + z * az;
    out[0] = (side - ax * along) / width;
    out[1] = (y - ay * along) / width;
    out[2] = (z - az * along) / width;
    out[3] = along / length;
    write(out, x < 0 ? -ax : ax, ay, az, ax, ay, az);
  };
}

/** Along a curved limb given by [x, y, z, radius], `round` locks for each radian of its girth. */
export function alongLimb(points: readonly (readonly number[])[], round: number, length: number): Combing {
  const at = points.map(([x, y, z]) => new Vector3(x, y, z));
  // A frame carried from joint to joint without turning about the limb
  const across = new Vector3(0, 0, 1), dir = new Vector3(), other = new Vector3();
  const joints = at.slice(1).map((end, i) => {
    dir.subVectors(end, at[i]).normalize();
    across.addScaledVector(dir, -across.dot(dir)).normalize();
    return { dir: dir.clone(), u: across.clone(), v: other.crossVectors(dir, across).clone(), length: end.distanceTo(at[i]) };
  });
  const p = new Vector3(), u = new Vector3(), v = new Vector3();
  return (x, y, z, out) => {
    let best = Infinity, before = 0, along = 0, joint = 0, share = 0;
    joints.forEach((j, i) => {
      p.set(x, y, z).sub(at[i]);
      const t = Math.min(1, Math.max(0, p.dot(j.dir) / j.length));
      const d = p.addScaledVector(j.dir, -t * j.length).lengthSq();
      if (d < best) [best, along, joint, share] = [d, before + t * j.length, i, t];
      before += j.length;
    });
    // From one joint's frame to the next's, or the locks would break at every joint
    const a = joints[joint], other = share < 0.5 ? joints[joint - 1] : joints[joint + 1];
    const mix = other ? Math.abs(share - 0.5) : 0;
    u.copy(a.u).lerp((other ?? a).u, mix);
    v.copy(a.v).lerp((other ?? a).v, mix);
    p.set(x, y, z).sub(at[joint]).addScaledVector(a.dir, -share * a.length);
    const cu = p.dot(u), cv = p.dot(v), f = round / Math.max(1e-4, Math.hypot(cu, cv));
    out[0] = cu * f;
    out[1] = cv * f;
    out[2] = 0;
    out[3] = along / length;
    write(out, a.dir.x, a.dir.y, a.dir.z, 0, 0, 1);
  };
}

/** Largest number a vertex can hold. */
const RANGE = 48;
/** Fur is rough and soft; what else sits in the same mesh (nose, teeth, cloth) is not. */
export const isFur = (roughness: number, weave: number) => roughness > 90 && weave === 0;

/** Combs a mesh. `hair` says how, by the bone that a vertex follows most: that tells the parts of the figure apart. */
export function comb(geometry: BufferGeometry, hair: readonly Combing[]): void {
  const [position, matter, bone] = ['position', 'surfaceA', 'skinIndex'].map((name) => geometry.getAttribute(name).array);
  const count = position.length / 3;
  const coat = new Int16Array(count * 4);
  const out = new Float32Array(4);
  for (let i = 0; i < count; i++) {
    if (!isFur(matter[i * 4], matter[i * 4 + 3])) continue;
    hair[bone[i * 4]](position[i * 3], position[i * 3 + 1], position[i * 3 + 2], out);
    for (let c = 0; c < 4; c++) coat[i * 4 + c] = Math.max(-1, Math.min(1, out[c] / RANGE)) * 32767;
  }
  geometry.setAttribute('coat', new Int16BufferAttribute(coat, 4, true));
}

// -- how it looks ---------------------------------------------------------------

const SIZE = 32;
/** Points of the texture for one lock. */
const GRAIN = 3.2;

/** Soft lumps in space that repeat: their slope in red, green and blue, the height in alpha. */
export function lumps(): Data3DTexture {
  const random = seededRandom(29);
  const at = (x: number, y: number, z: number) => ((z & 31) * SIZE + (y & 31)) * SIZE + (x & 31);
  let height = Float32Array.from({ length: SIZE ** 3 }, () => random() - 0.5);
  for (const step of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) {
    const soft = new Float32Array(height.length);
    for (let z = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      soft[at(x, y, z)] = 0.5 * height[at(x, y, z)]
        + 0.25 * (height[at(x + step[0], y + step[1], z + step[2])] + height[at(x - step[0], y - step[1], z - step[2])]);
    }
    height = soft;
  }
  const spread = Math.sqrt(height.reduce((sum, h) => sum + h * h, 0) / height.length);
  const data = new Uint8Array(height.length * 4);
  const byte = (v: number) => Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, v)));
  const h = (x: number, y: number, z: number) => height[at(x, y, z)] / (spread * 2.4);
  for (let z = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = at(x, y, z) * 4;
    data[i] = byte(h(x + 1, y, z) - h(x - 1, y, z));
    data[i + 1] = byte(h(x, y + 1, z) - h(x, y - 1, z));
    data[i + 2] = byte(h(x, y, z + 1) - h(x, y, z - 1));
    data[i + 3] = byte(h(x, y, z));
  }
  const texture = new Data3DTexture(data, SIZE, SIZE, SIZE);
  texture.format = RGBAFormat;
  texture.type = UnsignedByteType;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const DECLARE = /* glsl */ `
uniform mediump sampler3D coatMap;
uniform vec3 coatCream;
uniform vec3 coatDark;
varying vec4 vCoat;
vec2 coatRise = vec2( 0.0 );
/** Locks: slope in the space of vCoat, and height -1..1. */
vec4 locks( vec3 across, float shift ) {
  return texture( coatMap, across * GRAIN + shift ) * 2.0 - 1.0;
}
`;

const COLOUR = /* glsl */ `
vec3 detailSlope = vec3( 0.0 );
{
  vec4 combed = vCoat * RANGE;
  vec3 combedX = dFdx( combed.xyz ), combedY = dFdy( combed.xyz );
  float hair = any( greaterThan( abs( vCoat ), vec4( 0.002 ) ) ) ? matterA.z : 0.0;
  if ( hair > 0.01 ) {
    // Two layers of broad locks that lean against each other, and thin ones over both
    vec3 lean = vec3( 0.31, 0.43, 0.29 ) * combed.w;
    vec4 broad = locks( combed.xyz + lean, 0.0 ), under = locks( combed.xyz * 0.93 - lean, 0.37 );
    broad = mix( broad, under, smoothstep( - 0.12, 0.12, under.a - broad.a ) );
    vec4 thin = locks( combed.xyz * 2.7 + lean.zxy, 0.6 );
    float height = hair * ( broad.a * 0.7 + thin.a * 0.4 );
    // Every lock on its own side of the border; where the hair is short it is only a little uneven
    float side = 0.5 - ( 0.08 + 0.23 * smoothstep( 0.4, 0.9, hair ) ) * clamp( broad.a * 1.2 + thin.a * 0.25, - 1.0, 1.0 );
    float pale = clamp( matterB.w * 2.0 - 1.0, 0.0, 1.0 ), deep = clamp( 1.0 - matterB.w * 2.0, 0.0, 1.0 );
    pale = smoothstep( side - 0.12, side + 0.12, pale );
    deep = smoothstep( side - 0.12, side + 0.12, deep );
    // Dark between the locks, and sun-bleached at their backs
    vec3 orange = diffuseColor.rgb * mix( vec3( 0.55, 0.4, 0.4 ), vec3( 1.25, 1.5, 1.9 ), 0.5 + 0.5 * height );
    vec3 cream = coatCream * mix( vec3( 0.64, 0.53, 0.41 ), vec3( 1.1, 1.12, 1.15 ), smoothstep( - 1.0, 0.8, height ) );
    vec3 dark = coatDark * mix( vec3( 0.55 ), vec3( 1.9, 1.6, 1.4 ), 0.5 + 0.5 * height );
    diffuseColor.rgb = mix( mix( orange, cream, pale ), dark, deep );
    matterA.y *= 0.7 + 0.5 * height;
    vec3 slope = broad.rgb * 0.7 + thin.rgb * 0.4 * 2.7;
    coatRise = hair * 0.012 * vec2( dot( slope, combedX ), dot( slope, combedY ) );
    matterA.z = 0.0;
  }
}
`;

/** Puts the coat onto Furbo's material. The returned function frees what it needs. */
export function wearCoat(material: MeshStandardMaterial): () => void {
  const map = lumps();
  const uniforms = { coatMap: { value: map }, coatCream: { value: new Color(COLOURS.cream) }, coatDark: { value: new Color(COLOURS.dark) } };
  const plain = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.defines = { ...material.defines, RANGE: RANGE.toFixed(1), GRAIN: (GRAIN / SIZE).toFixed(4) };
  material.onBeforeCompile = (shader, renderer) => {
    plain.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    const change = (code: string, from: string, to: string) => {
      if (!code.includes(from)) throw new Error(`Furbo's coat does not fit the material: ${from}`);
      return code.replace(from, to);
    };
    shader.vertexShader = change(shader.vertexShader, 'attribute vec4 surfaceB;', 'attribute vec4 surfaceB;\nattribute vec4 coat;\nvarying vec4 vCoat;');
    shader.vertexShader = change(shader.vertexShader, 'vSurfaceB = surfaceB;', 'vSurfaceB = surfaceB;\nvCoat = coat;');
    let fragment = change(shader.fragmentShader, 'vec4 matterA, matterB;', `vec4 matterA, matterB;\n${DECLARE}`);
    fragment = change(fragment, 'vec3 detailSlope = vec3( 0.0 );', COLOUR);
    shader.fragmentShader = change(
      fragment, 'dot( detailSlope, dFdy( vRestPosition ) ) );', 'dot( detailSlope, dFdy( vRestPosition ) ) ) + coatRise;',
    );
  };
  material.customProgramCacheKey = () => `${key}-coat`;
  return () => map.dispose();
}
