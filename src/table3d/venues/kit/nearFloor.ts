// The floor this side of the table, seen past its near edge on a phone held
// upright. It lies far out of focus in the table's shade: a dim colour with a
// memory of its pattern, so that the picture does not end in black.

import { Color, Mesh, PlaneGeometry, ShaderMaterial, type ColorRepresentation } from 'three';
import { TABLE } from '../../space';

export interface FloorLook {
  /** Tiles or boards, and what lies between them. */
  color: ColorRepresentation;
  gap: ColorRepresentation;
  /** Width and depth of one tile. */
  tile: readonly [number, number];
}

const HEIGHT = -8;

export function nearFloor({ color, gap, tile }: FloorLook): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms: { tileColor: { value: new Color(color) }, gapColor: { value: new Color(gap) } },
    vertexShader: /* glsl */ `
      varying vec2 vFloor;
      void main() {
        vec4 world = modelMatrix * vec4( position, 1.0 );
        vFloor = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tileColor, gapColor;
      varying vec2 vFloor;
      void main() {
        vec2 q = vFloor / vec2( ${tile[0].toFixed(2)}, ${tile[1].toFixed(2)} );
        // Every other row is shifted by half a tile; cosines are as soft as the lens
        q.x += 0.5 * smoothstep( - 0.2, 0.2, sin( 3.14159 * q.y ) );
        vec2 wave = 0.5 + 0.5 * cos( 6.28318 * q );
        float between = max( wave.x * wave.x, wave.y * wave.y );
        float uneven = 0.9 + 0.1 * sin( vFloor.x * 0.7 + 1.3 ) * sin( vFloor.y * 0.9 );
        // Light comes in from the player's side and is lost under the table
        float light = smoothstep( ${(TABLE.centerZ - 4).toFixed(1)}, ${(TABLE.centerZ + TABLE.halfD).toFixed(1)}, vFloor.y );
        light *= 1.0 - 0.55 * smoothstep( 3.0, 12.0, abs( vFloor.x ) );
        gl_FragColor = vec4( mix( tileColor, gapColor, between * 0.7 ) * uneven * ( 0.25 + 0.75 * light ), 1.0 );
      }`,
  });
  const floor = new Mesh(new PlaneGeometry(44, 26), material);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, HEIGHT, 4);
  return floor;
}
