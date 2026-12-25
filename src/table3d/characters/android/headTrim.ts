// Shells are sculpted as solid pieces; what lies inside the head is never
// seen. This takes it out of the finished mesh.

import { BufferAttribute, type BufferGeometry } from 'three';
import { compile } from '../sculpt/field';
import type { Shape } from '../sculpt/sdf';

/** Removes the triangles that lie inside `hidden` with all corners (`centre`: origin of the shape in the mesh's space). */
export function trimHidden(geometry: BufferGeometry, hidden: Shape, centre: readonly number[]): void {
  const field = compile(hidden.node);
  const position = geometry.getAttribute('position').array;
  const index = geometry.getIndex()!.array;
  const count = position.length / 3;
  const inside = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    inside[i] = field.at(position[i * 3] - centre[0], position[i * 3 + 1] - centre[1], position[i * 3 + 2] - centre[2]) < 0 ? 1 : 0;
  }
  const renumbered = new Int32Array(count).fill(-1);
  const triangles: number[] = [];
  let kept = 0;
  for (let i = 0; i < index.length; i += 3) {
    if (inside[index[i]] && inside[index[i + 1]] && inside[index[i + 2]]) continue;
    for (let c = 0; c < 3; c++) {
      const v = index[i + c];
      if (renumbered[v] < 0) renumbered[v] = kept++;
      triangles.push(renumbered[v]);
    }
  }
  const pack = (attribute: BufferAttribute): BufferAttribute => {
    const { array, itemSize, normalized } = attribute;
    const packed = new (array.constructor as new (length: number) => typeof array)(kept * itemSize);
    for (let i = 0; i < count; i++) {
      if (renumbered[i] < 0) continue;
      for (let c = 0; c < itemSize; c++) packed[renumbered[i] * itemSize + c] = array[i * itemSize + c];
    }
    const result = new BufferAttribute(packed, itemSize, normalized);
    result.name = attribute.name;
    return result;
  };
  for (const [name, attribute] of Object.entries(geometry.attributes)) geometry.setAttribute(name, pack(attribute as BufferAttribute));
  const { morphAttributes } = geometry;
  if (morphAttributes.position) morphAttributes.position = morphAttributes.position.map((a) => pack(a as BufferAttribute));
  if (morphAttributes.normal) morphAttributes.normal = morphAttributes.normal.map((a) => pack(a as BufferAttribute));
  geometry.setIndex(new BufferAttribute(Uint32Array.from(triangles), 1));
}
