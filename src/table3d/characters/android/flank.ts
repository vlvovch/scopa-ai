// A dark panel in the side of the chest shell, under the arm. When a figure
// bends far over the table, the flank comes to lie beside the shoulder: two
// pale round shells next to each other look like something else altogether.
//
// Its upper border is the lower line of the breast plate (TrunkLook.plates),
// its front one a line of its own. Three plates cannot meet in one point with
// the seams of light.ts, so the shader works this one out: no vertices, and
// sharp on any mesh.

import { Color } from 'three';
import type { Surface } from '../sculpt/sdf';

export interface FlankLook {
  surface: Pick<Surface, 'color' | 'roughness'> & Partial<Pick<Surface, 'metal'>>;
  /** Two points of the line in front, seen from the front (x, y, left side): on the seam under the breast plate, and at the lower edge. */
  line: readonly [readonly [number, number], readonly [number, number]];
}

/** Marks the shell of the chest in the channel `glow`; far too little to be seen as light. */
export const CHEST_MARK = 0.02;

const float = (x: number): string => x.toFixed(4);

/** Before the colour is lit; needs shutLine() of light.ts. */
export function flankGlsl({ surface: { color, roughness, metal = 0 }, line: [[ax, ay], [bx, by]] }: FlankLook): string {
  const length = Math.hypot(ay - by, bx - ax);
  return /* glsl */ `
// No further out: in the forearms the glow runs through the same values
if ( matterB.w > 0.004 && matterB.w < 0.1 && abs( vRestPosition.x ) < 1.2 ) {
  // Marks of the seams (body.ts): on the plates the one of the other half
  float mark = vRestPosition.x > 0.0 ? matterB.x : 1.0 - matterB.x;
  float below = smoothstep( -0.5, 0.5, ( mark - 0.5 ) / max( 1e-4, fwidth( matterB.x ) ) );
  float front = dot( vec2( abs( vRestPosition.x ), vRestPosition.y ) - vec2( ${float(ax)}, ${float(ay)} ), vec2( ${float((ay - by) / length)}, ${float((bx - ax) / length)} ) );
  float e = 0.5 * fwidth( front );
  float flank = below * smoothstep( - e, e, front ) * ( 1.0 - seamLine );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${new Color(color).toArray().map(float).join(', ')} ), flank );
  matterA.x = mix( matterA.x, ${float(roughness)}, flank );
  matterB.y = mix( matterB.y, ${float(metal)}, flank );
  if ( mark > 0.5 ) shutLine( front, diffuseColor.rgb );
}`;
}
