// What Esperto wears and keeps at hand: borsalino, glasses, bow tie, and the
// little stand of walnut and brass for his cards.

import { Mesh, SphereGeometry, type BufferGeometry, type MeshPhysicalMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glassMaterial, SURFACES } from '../sculpt/materials';
import {
  blend, box, cylinder, ellipsoid, halfSpace, join, lathe, limb, slab, sphere, torus, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { GLASSES, HEAD, TIE_AT } from './plan';

const FELT = { ...SURFACES.felt, color: 0x2e2523, fuzz: 0.5 };
const BAND = { ...SURFACES.silk, color: 0x6a1022, roughness: 0.5, weave: 0.1, fuzz: 0.12 };
const SILK = { ...SURFACES.silk, color: 0x7d1024, roughness: 0.42, weave: 0.2, fuzz: 0.12 };
const GOLD = { ...SURFACES.brass, color: 0xe2b04a, roughness: 0.24 };
const WALNUT = { ...SURFACES.wood, color: 0x54301c, roughness: 0.4 };

/** The borsalino: a crown with a crease along the top and a pinch on each side in front, brim down before and up behind. */
function hat(): SculptPart[] {
  // The head is an oval: the hat is turned round, then drawn out along z
  const oval = (shape: Shape) => shape.stretch(0.94, 1, 1.04);
  const crown = oval(lathe([[0, -0.05], [0.84, -0.05], [0.8, 0.4], [0.71, 0.72], [0.53, 0.84], [0, 0.86]], 0.05, 5))
    .cut(0.16, ellipsoid(0.17, 0.2, 0.62).rotate(-6, 0, 0).at(0, 0.92, 0.06))
    .cut(0.2, ellipsoid(0.22, 0.42, 0.34).rotate(0, 24, 14).at(0.62, 0.74, 0.66).mirrored());
  const brim = oval(lathe([[0.7, 0], [0.95, -0.015], [1.2, 0.0], [1.36, 0.045]], 0.036, 5));
  // Bent by hand: down over the brow, up at the sides and behind
  const bent = blend(0.08,
    brim.keep(0.1, halfSpace([0, 0, -1], [0, 0, 0.2])).rotate(9, 0, 0),
    brim.keep(0.1, halfSpace([0, 0, 1], [0, 0, 0.3])).rotate(5, 0, 0),
  );
  // Lies on the brim, which is lower in front
  const ribbon = oval(lathe([[0.8, -0.05], [0.99, -0.05], [0.95, 0.1], [0.925, 0.23], [0.8, 0.23]], 0.012));
  const bow = blend(0.02,
    slab([[-0.13, -0.1], [0.13, -0.12], [0.15, 0.1], [-0.11, 0.12]], 0.05, 0.04),
    cylinder(0.035, 0.12, 0.03).at(0.02, 0, 0.03),
  ).rotate(0, 90, 0).at(0.94, 0.11, 0.06);
  const set = (shape: Shape) => shape.rotate(-13, 0, 5).at(0.02, 0.74, -0.2);
  const on = { mesh: 'wear', origin: HEAD, bones: 'hat' };
  return [
    { ...on, name: 'hat', shape: set(blend(0.09, crown, bent).noise({ amount: 0.012, size: 0.4, seed: 6 }).skin(FELT)), cell: 0.037, shadedBy: ['ribbon'] },
    { ...on, name: 'ribbon', shape: set(join(ribbon, bow).rotate(6, 0, 0).skin(BAND)), cell: 0.03 },
  ];
}

const ringAt = (side: 1 | -1): Vec3 => [side * GLASSES.apart, -0.01, -0.03];

/** A pince-nez, since a snake has no ears: two thin gold rims and a spring bridge over the snout. */
function glasses(): SculptPart {
  const { ring, apart, at } = GLASSES;
  const wire = 0.021;
  const rim = torus(ring, wire).rotate(90, 0, 0).rotate(0, 9, 0).at(...ringAt(1)).mirrored();
  const bridge = tube([[-(apart - ring) - 0.01, 0.07, 0.03, wire], [0, 0.17, 0.05, wire * 1.15], [apart - ring + 0.01, 0.07, 0.03, wire]], 6);
  // Little gold pads against the snout, and the loop for a cord
  const pad = ellipsoid(0.022, 0.06, 0.035).rotate(0, 0, 18).at(apart - ring - 0.02, -0.05, -0.04).mirrored();
  const loop = torus(0.032, 0.012).rotate(90, 0, 0).at(-(apart + ring + 0.04), 0, -0.08);
  return {
    name: 'glasses', mesh: 'wear', cell: 0.0165, bones: 'glasses',
    shape: join(rim, bridge, pad, loop).at(...at).skin(GOLD), origin: HEAD,
  };
}

/** The lenses, around the bridge of the glasses. */
export function lenses(): Mesh<BufferGeometry, MeshPhysicalMaterial> {
  // Slightly domed, like old reading glasses
  const dome = GLASSES.ring * 2.4;
  const disc = new SphereGeometry(dome, 28, 5, 0, Math.PI * 2, 0, Math.asin(GLASSES.ring / dome));
  disc.rotateX(Math.PI / 2).translate(0, 0, -dome * Math.cos(Math.asin(GLASSES.ring / dome)));
  const pair = ([1, -1] as const).map((side) => disc.clone().rotateY(side * 0.157).translate(...ringAt(side)));
  const geometry = mergeGeometries(pair);
  [disc, ...pair].forEach((g) => g.dispose());
  const material = glassMaterial({ color: 0xfff3da, opacity: 0.035, roughness: 0.05 });
  material.envMapIntensity = 0.35;
  // A broad soft streak, as a lamp behind the player would leave it
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
      {
        vec3 bounce = reflect( - normalize( vViewPosition ), normalize( normal ) );
        float across = dot( bounce.xy, vec2( 0.8, - 0.6 ) );
        float streak = ( 1.0 - smoothstep( 0.03, 0.09, abs( across + 0.16 ) ) ) + 0.6 * ( 1.0 - smoothstep( 0.01, 0.05, abs( across + 0.01 ) ) );
        float rim = pow( 1.0 - saturate( normal.z ), 3.0 );
        totalEmissiveRadiance += vec3( 1.0, 0.95, 0.85 ) * streak * 0.16;
        diffuseColor.a = saturate( diffuseColor.a + streak * 0.2 + rim * 0.08 );
      }
    `);
  };
  material.customProgramCacheKey = () => 'table3d-esperto-lens';
  return new Mesh(geometry, material);
}

/** Modelled on the straight neck, where the bow tie sits. */
function bowTie(): SculptPart {
  const loop = blend(0.05,
    slab([[0.02, -0.07], [0.3, -0.2], [0.5, -0.25], [0.56, -0.02], [0.52, 0.24], [0.3, 0.2], [0.02, 0.08]], 0.085, 0.07, 5),
    ellipsoid(0.2, 0.17, 0.12).at(0.36, 0, 0.0),
  )
    // Pleats that run into the knot
    .cut(0.05, limb([0.05, 0.02, 0.13], [0.42, 0.08, 0.14], 0.03, 0.022), limb([0.05, -0.02, 0.13], [0.36, -0.09, 0.14], 0.028, 0.018))
    .rotate(0, 14, -3);
  const knot = blend(0.04, ellipsoid(0.115, 0.13, 0.11).at(0, 0, 0.05), box(0.08, 0.12, 0.07, 0.05).at(0, 0, 0.04));
  const band = torus(0.475, 0.06).stretch(1, 1.25, 0.9);
  return {
    name: 'tie', mesh: 'wear', cell: 0.026, bones: 'tie', origin: [0, -TIE_AT, 0],
    shape: join(blend(0.015, loop.mirrored(), knot).at(0, -0.02, 0.5), band).skin(SILK),
  };
}

/** Where the cards stand: the lower edge of the fan's middle, and which way they lean. */
export const STAND: { at: Vec3; lean: number; turn: number } = { at: [1.62, 0.3, 1.5], lean: 0.13, turn: 0.16 };

/** Around the point STAND.at, z towards the player. */
function stand(): SculptPart[] {
  // The cards fan out of a shallow curve, so the wood is lower at its ends
  const block = blend(0.05,
    box(0.86, 0.13, 0.27, 0.07).at(0.08, -0.17, 0),
    box(0.98, 0.045, 0.34, 0.04).at(0.08, -0.255, 0),
  ).cut(0.02, box(0.76, 0.2, 0.07, 0.03).rotate(7, 0, 0).at(0.08, 0.06, 0));
  const lipOutline = [[-0.7, -0.2], [0.86, -0.2], [0.88, 0.0], [0.62, 0.03], [0.4, 0.13], [0.08, 0.17], [-0.24, 0.13], [-0.46, 0.03], [-0.72, 0.0]] as const;
  const front = slab(lipOutline, 0.035, 0.03, 4).rotate(7, 0, 0).at(0, 0.02, 0.12);
  const feet = join(...[-0.72, 0.88].flatMap((x) => [-0.22, 0.22].map((z) => sphere(0.055).at(x, -0.27, z))));
  const rail = tube([
    [-0.7, 0.05, 0.17, 0.018], [-0.45, 0.075, 0.18, 0.018], [-0.24, 0.17, 0.185, 0.018], [0.08, 0.215, 0.19, 0.018],
    [0.4, 0.17, 0.185, 0.018], [0.61, 0.075, 0.18, 0.018], [0.86, 0.05, 0.17, 0.018],
  ], 6);
  const medal = blend(0.01, cylinder(0.075, 0.02, 0.015).rotate(97, 0, 0), sphere(0.035).at(0, 0, 0.02)).at(0.08, -0.01, 0.185);
  const knobs = join(sphere(0.045).at(-0.71, 0.06, 0.165), sphere(0.045).at(0.87, 0.06, 0.165));
  const place = (shape: Shape) => shape.rotate(0, (STAND.turn * 180) / Math.PI, 0);
  const on = { mesh: 'wear', origin: STAND.at, bones: 'root' };
  return [
    { ...on, name: 'stand', shape: place(join(block, front).skin(WALNUT)), cell: 0.034 },
    { ...on, name: 'fittings', shape: place(join(rail, medal, knobs, feet).skin(SURFACES.brass)), cell: 0.018 },
  ];
}

export const wearParts = (): SculptPart[] => [...hat(), glasses(), bowTie(), ...stand()];
