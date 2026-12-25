// The black keys in his skull: glass, let in flush with the white. Their
// edges are drawn here, exact to the pixel (head.ts, KEYS). A hairline of
// mint light lies a little below the surface of each and shifts against it as
// he moves, which gives the glass its depth. While he thinks they light up
// one after the other from the forehead to the back, like a progress bar.

import { BufferAttribute, Color, MeshStandardMaterial, Vector2, Vector3, type BufferGeometry, type SkinnedMesh } from 'three';
import { trimHidden } from '../android/headTrim';
import type { Humanoid } from '../rig/Humanoid';
import type { Vec3 } from '../sculpt/sdf';
import { BEHIND_GLASS, KEY, KEYS, PIVOT, wayOverSkull } from './head';

const VERTEX_PARS = /* glsl */ `
#include <common>
attribute float along;
varying vec3 vPlace;
varying vec3 vInto;
varying float vAlong;`;

/** After the skin has been laid on the bones. */
const VERTEX = /* glsl */ `
#include <project_vertex>
vPlace = position - headCentre;
vAlong = along;
vInto = transpose( mat3( modelViewMatrix ) * mat3( skinMatrix ) ) * mvPosition.xyz;`;

const PARS = /* glsl */ `
#include <common>
varying vec3 vPlace;
varying vec3 vInto;
varying float vAlong;
uniform vec3 lineLight;
/** Of each key: where its middle lies, and half its width. */
uniform vec2 keys[ ${KEYS.length} ];
/** How many keys are lit, with a fraction. */
uniform float filled;
/** Light of a line where it is lit, and where it is not. */
uniform vec2 lineLevel;
const vec2 KEY = vec2( ${KEY.along.toFixed(3)}, ${KEY.round.toFixed(3)} );
/** Of the nearest key: which one, half its width, how far behind its middle this is, and how far inside its outline. */
float keyNumber = 0.0, keyAcross = 0.0, keyOff = 9.0, keyInside = 0.0;
`;

/** The keys, with rounded corners. The multisampled target turns the alpha into a smooth edge. */
const EDGES = /* glsl */ `
#include <alphamap_fragment>
{
  for ( int i = 0; i < ${KEYS.length}; i ++ ) {
    float off = vAlong - keys[ i ].x;
    if ( abs( off ) < abs( keyOff ) ) {
      keyOff = off;
      keyAcross = keys[ i ].y;
      keyNumber = float( i );
    }
  }
  vec2 q = abs( vec2( vPlace.x, keyOff ) ) - vec2( keyAcross, KEY.x ) + KEY.y;
  keyInside = KEY.y - length( max( q, 0.0 ) ) - min( max( q.x, q.y ), 0.0 );
  diffuseColor.a = saturate( keyInside / max( fwidth( keyInside ), 1e-5 ) + 0.5 );
  if ( diffuseColor.a < 0.02 ) discard;
}`;

/** Slope of a value over a surface with the places px, py from pixel to pixel. */
const SLOPE = /* glsl */ `
vec3 slopeOver( float d, vec3 px, vec3 py, vec3 n ) {
  vec3 r1 = cross( py, n ), r2 = cross( n, px );
  float det = dot( px, r1 );
  return abs( det ) > 1e-12 ? ( dFdx( d ) * r1 + dFdy( d ) * r2 ) / det : vec3( 0.0 );
}
`;

/** A polished bevel round every key. From across the table it would only glitter, so there it fades. */
const BEVEL = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 inwards = slopeOver( keyInside, dFdx( vViewPosition ), dFdy( vViewPosition ), normal );
  float pixel = max( length( dFdx( vPlace ) ), length( dFdy( vPlace ) ) );
  float edge = ( 1.0 - smoothstep( 0.0, 0.016, keyInside ) ) * smoothstep( 0.012, 0.005, pixel );
  normal = normalize( normal + 0.8 * edge * inwards / max( length( inwards ), 1e-4 ) );
}`;

const LIGHT = /* glsl */ `
#include <emissivemap_fragment>
{
  // The light lies below the surface: follow the look into the glass
  vec3 px = dFdx( vPlace ), py = dFdy( vPlace );
  vec3 into = normalize( vInto ) * 0.035;
  float off = keyOff + dot( into, slopeOver( vAlong, px, py, normalize( cross( px, py ) ) ) );
  float x = abs( vPlace.x + into.x );
  float lit = smoothstep( 0.0, 0.7, filled - keyNumber );
  // The last one lit is the brightest
  float head = lit * smoothstep( 2.6, 0.8, filled - keyNumber );
  float level = mix( lineLevel.y, lineLevel.x, lit ) + 1.1 * head * lineLevel.x;
  float e = fwidth( off ) + 1e-5, drawn = max( 0.009, 0.55 * e );
  float line = ( 0.009 / drawn ) * ( 1.0 - smoothstep( drawn - 0.5 * e, drawn + 0.5 * e, abs( off ) ) ) * smoothstep( keyAcross - 0.05, keyAcross - 0.065, x );
  float haze = exp( - abs( off ) * 42.0 ) * smoothstep( keyAcross, keyAcross - 0.14, x );
  totalEmissiveRadiance += lineLight * level * ( line + 0.12 * haze );
}`;

/** Seconds until the row begins anew, counted in keys. */
const REST = 5;

export class BlackGlass {
  private readonly mesh: SkinnedMesh;
  private readonly material: MeshStandardMaterial;
  private readonly filled = { value: 0 };
  private readonly level = { value: new Vector2() };
  private progress = 0;
  private busy = 0;

  constructor(private readonly figure: Humanoid, centre: Vec3, light: number) {
    this.mesh = figure.meshes.glass;
    trimHidden(this.mesh.geometry, BEHIND_GLASS, centre);
    measureAlong(this.mesh.geometry, centre);
    // As a metal nearly without colour: no light in the depth, and twice the reflection of plain glass
    this.material = new MeshStandardMaterial({ color: 0x343b39, roughness: 0.07, metalness: 1, envMapIntensity: 0.3, alphaToCoverage: true });
    const uniforms = {
      headCentre: { value: new Vector3(...centre) },
      lineLight: { value: new Color(light) },
      keys: { value: KEYS.map(({ at, across }) => new Vector2(at, across)) },
      filled: this.filled,
      lineLevel: this.level,
    };
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `uniform vec3 headCentre;\n${VERTEX_PARS}`)
        .replace('#include <project_vertex>', VERTEX);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', PARS + SLOPE)
        .replace('#include <alphamap_fragment>', EDGES)
        .replace('#include <normal_fragment_maps>', BEVEL)
        .replace('#include <emissivemap_fragment>', LIGHT)
        // Lamps behind him must not turn into stars on the edge of the glass
        .replace('vec3 totalSpecular =', 'reflectedLight.directSpecular /= 1.0 + 1.6 * max( reflectedLight.directSpecular.r, reflectedLight.directSpecular.g );\nvec3 totalSpecular =');
    };
    this.material.customProgramCacheKey = () => 'table3d-gpt-glass';
    this.mesh.material = this.material;
  }

  update(dt: number): void {
    const { figure } = this;
    const working = Math.min(1.2, Math.max(0, figure.value('prop')));
    const glow = Math.max(-0.8, figure.value('wag'));
    this.busy += (Math.min(1, working) - this.busy) * (1 - Math.exp(-6 * dt));
    this.progress = this.busy > 0.12 ? (this.progress + dt * (1.5 + 3 * working)) % (KEYS.length + REST) : 0;
    this.filled.value = this.progress;
    this.level.value.set(2 * this.busy, 0.8 * (1 + 0.8 * glow) * (1 - 0.7 * this.busy));
  }

  dispose(): void {
    this.material.dispose();
  }
}

/** Tells every vertex how far along the row it lies, in units over the surface: keys of equal length on a skull that is not round. */
function measureAlong(geometry: BufferGeometry, centre: Vec3): void {
  const step = 0.02;
  const way = wayOverSkull(step);
  const position = geometry.getAttribute('position');
  const along = new Float32Array(position.count);
  for (let i = 0; i < along.length; i++) {
    const angle = Math.atan2(position.getY(i) - centre[1] - PIVOT.y, position.getZ(i) - centre[2] - PIVOT.z);
    const t = (angle - PIVOT.start) / step;
    const n = Math.min(way.length - 2, Math.max(0, Math.floor(t)));
    along[i] = way[n] + (t - n) * (way[n + 1] - way[n]);
  }
  geometry.setAttribute('along', new BufferAttribute(along, 1));
}
