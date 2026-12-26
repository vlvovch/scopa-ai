// Collects the pieces of a stage set and merges them into one mesh per
// layer and material, so that a set of hundreds of parts draws in a few calls.

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Group,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type ColorRepresentation,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pace } from './pace';

export interface Placement {
  at?: readonly [number, number, number];
  /** Euler angles, XYZ, radians. */
  turn?: readonly [number, number, number];
  scale?: number | readonly [number, number, number];
  /** Multiplies the material's colour. */
  tint?: ColorRepresentation;
}

export class SetBuilder<Layer extends string = string> {
  private readonly parts = new Map<Layer, Map<Material, BufferGeometry[]>>();
  /** Applied to everything added until it is changed: lets a group of parts be built around its own origin. */
  readonly origin = new Matrix4();

  add(layer: Layer, material: Material, source: BufferGeometry, place: Placement = {}): void {
    const geometry = uniform(source, new Color(place.tint ?? 0xffffff));
    const scale = place.scale ?? 1;
    const matrix = new Matrix4().compose(
      new Vector3(...(place.at ?? [0, 0, 0])),
      new Quaternion().setFromEuler(new Euler(...(place.turn ?? [0, 0, 0]))),
      typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale),
    );
    geometry.applyMatrix4(matrix.premultiply(this.origin));
    let byMaterial = this.parts.get(layer);
    if (!byMaterial) this.parts.set(layer, (byMaterial = new Map()));
    const list = byMaterial.get(material);
    if (list) list.push(geometry);
    else byMaterial.set(material, [geometry]);
  }

  /** One group per layer. The caller owns the materials; dispose of the geometries with `disposeGeometries`. */
  async build(layer: Layer, pace: Pace): Promise<Group> {
    const group = new Group();
    for (const [material, list] of this.parts.get(layer) ?? []) {
      const mesh = new Mesh(mergeGeometries(list), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      list.forEach((geometry) => geometry.dispose());
      await pace.turn();
    }
    this.parts.delete(layer);
    return group;
  }
}

export function disposeGeometries(root: Group): void {
  root.traverse((node) => {
    if (node instanceof Mesh) node.geometry.dispose();
  });
}

/** A copy with exactly the attributes the merge expects: position, normal, uv, colour and an index. */
function uniform(source: BufferGeometry, tint: Color): BufferGeometry {
  const geometry = source.clone();
  for (const name of Object.keys(geometry.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) geometry.deleteAttribute(name);
  }
  geometry.clearGroups();
  const count = geometry.getAttribute('position').count;
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  if (!geometry.getAttribute('uv')) geometry.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
  const own = geometry.getAttribute('color');
  const color = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    color[i * 3] = tint.r * (own ? own.getX(i) : 1);
    color[i * 3 + 1] = tint.g * (own ? own.getY(i) : 1);
    color[i * 3 + 2] = tint.b * (own ? own.getZ(i) : 1);
  }
  geometry.setAttribute('color', new BufferAttribute(color, 3));
  if (!geometry.index) {
    const index = new Uint32Array(count);
    for (let i = 0; i < count; i++) index[i] = i;
    geometry.setIndex(new BufferAttribute(index, 1));
  }
  return geometry;
}
