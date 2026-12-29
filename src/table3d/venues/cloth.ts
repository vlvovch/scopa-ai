// What every cloth on the table is made with: its material, and the shape of
// one that hangs down over the edge.

import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Vector2,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { ClothId, QualityLevel } from '../contract';
import { TABLE } from '../space';
import { QUALITY } from '../stage/quality';
import { arc, contourFill, roundedContour, type ContourPoint } from './kit/loft';
import type { Pace } from './kit/pace';

export interface TableOptions {
  quality: QualityLevel;
  cloth: ClothId;
  renderer: WebGLRenderer;
  /** Makes ready what is about to be laid on the table. */
  prepare?(object: Object3D): Promise<void>;
}

/** Everything that changes when another cloth is chosen. */
export interface Dress {
  object: Group;
  dispose(): void;
}

/** 0..1: the warm light on the playing area; one value for the whole table. */
export interface Glow {
  value: number;
}

export type DressMaker = (options: TableOptions, glow: Glow, pace: Pace) => Promise<Dress>;

export function disposeAll(...items: { dispose(): void }[]): void {
  items.forEach((item) => item.dispose());
}

export interface ClothLook {
  map: Texture;
  normalMap: Texture;
  shape: Texture;
  normalScale: number;
  roughness: number;
  sheen: Color;
  /** The part of a drop target's light that does not take on the cloth's colour. */
  glowFloor?: Color;
  /** Mean colour of the pattern, and how far the playing area fades towards it. */
  faded?: { color: Color; amount: number };
}

/** Cloth that knows where on the table it lies: undulation, tone, and the glow of a drop target. */
export class ClothMaterial extends MeshPhysicalMaterial {
  constructor(look: ClothLook, quality: QualityLevel, glow: Glow) {
    super({
      map: look.map,
      normalMap: look.normalMap,
      normalScale: new Vector2(look.normalScale, look.normalScale),
      roughness: look.roughness,
      metalness: 0,
    });
    if (QUALITY[quality].light === 'full') {
      this.sheen = 1;
      this.sheenColor = look.sheen;
      this.sheenRoughness = 0.42;
    }
    const uniforms = {
      clothShape: { value: look.shape },
      dropGlow: glow,
      glowFloor: { value: look.glowFloor ?? new Color(0.02, 0.0132, 0.006) },
      fadeColor: { value: look.faded?.color ?? new Color(0) },
      fadeAmount: { value: look.faded?.amount ?? 0 },
    };
    this.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vTable;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvTable = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vTable;
          uniform sampler2D clothShape;
          uniform float dropGlow, fadeAmount;
          uniform vec3 fadeColor, glowFloor;
          const vec2 TABLE_HALF = vec2( ${TABLE.halfW.toFixed(2)}, ${TABLE.halfD.toFixed(2)} );
          float playArea( vec2 p, float soft ) {
            vec2 q = abs( p - vec2( 0.0, ${(TABLE.centerZ - 0.55).toFixed(2)} ) ) - vec2( 4.6, 2.6 );
            return 1.0 - smoothstep( 0.0, soft, length( max( q, 0.0 ) ) );
          }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec4 shapeTexel = texture2D( clothShape, vec2( vTable.x, ${TABLE.centerZ.toFixed(2)} - vTable.y ) / TABLE_HALF * 0.5 + 0.5 );
          diffuseColor.rgb = mix( diffuseColor.rgb, fadeColor, fadeAmount * playArea( vTable, 2.6 ) );
          diffuseColor.rgb *= shapeTexel.b * 2.0;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          normal = normalize( normal - mat3( viewMatrix ) * vec3( shapeTexel.r - 0.5, 0.0, 0.5 - shapeTexel.g ) * 0.5 );`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += ( diffuseColor.rgb * vec3( 1.5, 0.99, 0.45 ) + glowFloor ) * dropGlow * playArea( vTable, 2.2 );`,
        );
    };
  }
}

export const DRAPE_LENGTH = 2.6;
/** Radius with which the cloth bends over the table's edge. */
const DRAPE_BEND = 0.14;

/**
 * A cloth that covers the whole table and hangs down all round. Its uv is the
 * place on the cloth spread out flat, in units of `tile`: (x, -z), and on
 * past the table's edge (TABLE.halfW, centerZ +- TABLE.halfD) by DRAPE_LENGTH.
 * `textures` are freed with it.
 */
export function hangingDress(cloth: ClothMaterial, tile: number, textures: Texture[]): Dress {
  const contour = roundedContour({ ...TABLE }, 24, 0.12);
  const top = new Mesh(contourFill(contour, DRAPE_BEND, 0, 1 / tile), cloth);
  const drape = new Mesh(drapeGeometry(contour, tile), cloth);
  const object = new Group();
  for (const mesh of [top, drape]) {
    mesh.receiveShadow = true;
    object.add(mesh);
  }
  return { object, dispose: () => disposeAll(top.geometry, drape.geometry, cloth, ...textures) };
}

/** The part of the cloth that bends over the edge and hangs down in folds, gathered at the corners. */
function drapeGeometry(contour: ContourPoint[], tile: number): BufferGeometry {
  const total = contour[contour.length - 1].s;
  const folds = Math.round(total / 1.5);
  const rows: { r: number; y: number; along: number }[] = [];
  arc(-DRAPE_BEND, -DRAPE_BEND, DRAPE_BEND, 90, 0, 6).forEach(([r, y], i) => {
    rows.push({ r, y, along: (i / 6) * DRAPE_BEND * (Math.PI / 2) });
  });
  const bend = rows[rows.length - 1].along;
  for (let i = 1; i <= 10; i++) {
    const d = (DRAPE_LENGTH * i) / 10;
    rows.push({ r: 0.02 * i, y: -DRAPE_BEND - d, along: bend + d });
  }
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const n = contour.length;
  rows.forEach(({ r, y, along }, j) => {
    const down = Math.max(0, -y - DRAPE_BEND) / DRAPE_LENGTH;
    contour.forEach((p, i) => {
      const phase = (p.s / total) * folds * Math.PI * 2;
      const wave = Math.sin(phase + 0.9 * Math.sin(phase * 0.37)) * 0.5 + 0.5;
      const out = r + Math.pow(down, 0.8) * (0.1 + 0.26 * p.turn) * wave;
      const x = p.x + p.nx * out;
      const z = p.z + p.nz * out;
      position.push(x, y, z);
      // The checks carry on from the flat part: straight down each side, fanned at the corners.
      const flat = (value: number, nv: number) => value + nv * (along - DRAPE_BEND);
      uv.push(flat(p.x, p.nx) / tile, -flat(p.z, p.nz) / tile);
      if (j > 0 && i < n - 1) {
        const a = (j - 1) * n + i;
        index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
