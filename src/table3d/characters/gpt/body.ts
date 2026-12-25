// GPT below the head: gloss white and deep black, as a concert grand would
// wear them. Broad straight shoulders, strict panels with sharp shut lines,
// and a slim upright bar of mint light in the chest.

import type { AndroidLook } from '../android/bodyLook';
import { seam, type InnerLightLook, type SeamLook } from '../android/light';
import { box, halfSpace } from '../sculpt/sdf';

export const WHITE = { color: 0xd2d8d6, roughness: 0.24, scatter: 0.12 };
export const BLACK = { color: 0x0b0d0e, roughness: 0.16 };
/** Where he bends. */
export const JOINT = { color: 0x15181a, roughness: 0.38, metal: 0.5 };
export const STEEL = { color: 0xaeb6b6, roughness: 0.22, metal: 1 };
export const MINT = 0x4fe3b4;

/** Marks the shell of the chest for the shader below; far too little to be seen as light. */
const CHEST = 0.02;

export const BODY: AndroidLook = {
  shell: WHITE,
  joint: JOINT,
  trim: STEEL,
  spine: { color: 0x23282a, roughness: 0.26, metal: 0.7 },
  pad: { color: 0x1d2123, roughness: 0.6 },
  cables: [{ color: 0x101314, roughness: 0.35 }, { color: 0x3d9c80, roughness: 0.4 }, { color: 0x101314, roughness: 0.35 }],
  inlay: BLACK,
  // Broad steel right up to the ball: against the black of the flanks a dark lip would look like a gap
  bearing: [{ outline: [[0.95, -0.06], [0.95, 0.05], [0.93, 0.09], [0.89, 0.115], [0.82, 0.13], [0.775, 0.12], [0.75, 0.085]], surface: STEEL }],
  neck: 0.41,
  grain: 1.16,
  trunk: { fullness: 0.3, depth: 0.95, breadth: 0.92, waist: 0.42, plates: [] },
  core: { y: 1.4, size: [0.042, 0.2], squareness: 5, hot: 0xe6fff4 },
  shape: (piece, shape) => {
    // One field without the kit's seam down the middle: the lines of the chest are drawn below
    if (piece === 'chest') {
      return shape.paint(box(3, 3, 3), { fleck: 0, glow: CHEST }, 0.01);
    }
    // Flat on top and outside, as far as the ball of the joint inside allows: a straight line from shoulder to shoulder;
    // and one seam along the slant of the lower edge
    if (piece === 'cap') {
      const squared = shape.grow(0.012).keep(0.04, halfSpace([-0.1, -1, 0], [0, -0.287, 0]), halfSpace([1, -0.1, 0], [0.29, 0, 0]));
      return seam(squared, halfSpace([0.5, 1, 0], [0, 0.16, 0]));
    }
    // One straight line down the forearm instead of the curved one, and a piece of it shines
    if (piece === 'fore') {
      const plain = shape.paint(box(3, 3, 3), { fleck: 0, glow: 0 }, 0.01);
      return seam(plain, halfSpace([-1, 0, 0])).paint(box(0.1, 0.17, 1).at(0, 0.42, -1), { glow: 0.5 }, 0.05);
    }
    return shape;
  },
};

export const SEAMS: SeamLook = { color: 0x07090a, roughness: 0.5, width: 0.0085 };

export const LIGHT: InnerLightLook = {
  color: MINT,
  surfaceGlsl: /* glsl */ `
    if ( matterB.w > 0.004 && matterB.w < 0.1 && abs( vRestPosition.x ) < 1.5 ) {
      vec2 c = vec2( abs( vRestPosition.x ), vRestPosition.y );
      // What faces the lamps would bloom, and lie as a haze over the black neck; from behind they glance off the shoulders
      float upward = smoothstep( 0.35, 0.9, normalize( vRestNormal ).y );
      diffuseColor.rgb *= 1.0 - 0.42 * upward;
      matterA.x = mix( matterA.x, 0.55, upward );
      // Black fields under the arms; the line falls from the armpit to the waist
      float flank = dot( c - vec2( 0.95, 1.25 ), normalize( vec2( 1.0, -0.36 ) ) );
      float e = fwidth( flank );
      float beyondLine = smoothstep( -0.5 * e, 0.5 * e, flank );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${[BLACK.color >> 16, (BLACK.color >> 8) & 255, BLACK.color & 255].map((v) => ((v / 255) ** 2.2).toFixed(4)).join(', ')} ), beyondLine );
      matterA.x = mix( matterA.x, ${BLACK.roughness.toFixed(2)}, beyondLine );
      shutLine( flank, diffuseColor.rgb );
      // So long a line in full light blooms over the black beside it and turns it green
      seamLine *= 0.4;
      if ( flank < 0.0 ) {
        shutLine( c.y - 1.0 - 0.16 * c.x, diffuseColor.rgb );
        shutLine( vRestPosition.x, diffuseColor.rgb );
      }
    }`,
};
