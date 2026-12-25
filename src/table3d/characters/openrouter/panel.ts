// A panel of another colour in the faceplate, and the seam along its border.
// Painted into the vertices the colour would follow the triangles, so the
// shader gets the distance to the border instead. It draws the seam from the
// same distance, never thinner than a pixel: the lines of the head
// (HeadLook.seams) get ragged where they are, and between two colours that
// shows.

import { BufferAttribute, Color, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { EYE, SOCKET } from '../android/faceForm';
import { compile } from '../sculpt/field';
import type { Shape, Surface } from '../sculpt/sdf';

export interface PanelLook {
  /** Seen from the front, in head coordinates. */
  mask: Shape;
  surface: Pick<Surface, 'color' | 'roughness'>;
  /** The brow on it, light if the ground is dark. */
  brow: { color: number; metal: number };
  /** The lids of the eye in it: a little lighter, or the look drowns in the panel. */
  lids: number;
  /** Half the width of the seam. */
  seam: number;
}

const COLOR = /* glsl */ `
#include <alphamap_fragment>
float onPanel = insideOf( vPanel );
diffuseColor.rgb = mix( diffuseColor.rgb, vPanel < -0.99 ? panelLids : panelColor, onPanel );
matterA.x = mix( matterA.x, panelMatter.x, onPanel );
`;

const SEAM = /* glsl */ `
#include <alphatest_fragment>
if ( abs( vPanel ) < 0.2 ) {
  float e = max( length( vec2( dFdx( vPanel ), dFdy( vPanel ) ) ), 1e-5 );
  float wide = max( panelMatter.z, 0.62 * e ), d = abs( vPanel );
  diffuseColor.rgb *= 1.0 - 0.6 * ( 1.0 - smoothstep( 1.9 * wide - 0.5 * e, 1.9 * wide + 0.5 * e, d ) );
  float line = 1.0 - smoothstep( wide - 0.5 * e, wide + 0.5 * e, d );
  diffuseColor.rgb = mix( diffuseColor.rgb, seamColor, line );
  matterA.x = mix( matterA.x, 0.34, line );
  matterB.y = mix( matterB.y, shellShape.y, line );
}
`;

/** Marks the vertices of face and lids, and teaches the material of the head to read them. Before the first frame. */
export function inlayPanel(material: MeshStandardMaterial, face: BufferGeometry, head: BufferGeometry, centre: readonly number[], look: PanelLook): void {
  const mask = compile(look.mask.node);
  const mark = (geometry: BufferGeometry, distance: (x: number, y: number, z: number) => number) => {
    const p = geometry.getAttribute('position').array;
    const marks = new Float32Array(p.length / 3);
    for (let i = 0; i < marks.length; i++) marks[i] = distance(p[i * 3] - centre[0], p[i * 3 + 1] - centre[1], p[i * 3 + 2] - centre[2]);
    geometry.setAttribute('panel', new BufferAttribute(marks, 1));
  };
  mark(face, (x, y, z) => mask.at(x, y, z));
  // Of the other pieces only the lids of the eye in the panel belong to it
  const [ex, ey, ez] = EYE.at;
  mark(head, (x, y, z) => (Math.hypot(x - ex, y - ey, z - ez) < SOCKET ? -1 : 1));

  const uniforms = {
    panelColor: { value: new Color(look.surface.color) },
    panelBrow: { value: new Color(look.brow.color) },
    panelLids: { value: new Color(look.lids) },
    panelMatter: { value: [look.surface.roughness, look.brow.metal, look.seam] },
  };
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'attribute float panel;\nvarying float vPanel;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPanel = panel;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPanel;\nuniform vec3 panelColor, panelBrow, panelLids, panelMatter;')
      .replace('#include <alphamap_fragment>', COLOR)
      .replace('#include <alphatest_fragment>', SEAM)
      .replace('browColor, shellBrow )', 'mix( browColor, panelBrow, onPanel ), shellBrow )')
      .replace('shellTouch.x, shellBrow )', 'mix( shellTouch.x, panelMatter.y, onPanel ), shellBrow )');
  };
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}-panel`;
}
