// The silver wire along the lower end of the glass, from one temple round
// the nape to the other. It is traced along the line where two surfaces
// meet: a wire in the sculpture itself would show the steps of its cells.

import { CatmullRomCurve3, Mesh, MeshStandardMaterial, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { compile, type Field } from '../sculpt/field';
import type { Shape } from '../sculpt/sdf';
import { SILVER } from './body';

const STEP = 0.03;
const RADIUS = 0.0125;

/** Which way a field grows at p; its value there is returned. */
function slope(field: Field, { x, y, z }: Vector3, out: Vector3): number {
  const e = 0.002;
  out.set(
    field.at(x + e, y, z) - field.at(x - e, y, z), field.at(x, y + e, z) - field.at(x, y - e, z), field.at(x, y, z + e) - field.at(x, y, z - e),
  ).divideScalar(2 * e);
  return field.at(x, y, z);
}

/** Follows the line where both fields are 0 (the order of the two sets the direction), from the point of it next to `from`, until `done`. */
function trace(a: Field, b: Field, from: Vector3, done: (p: Vector3) => boolean): Vector3[] {
  const p = from.clone(), ga = new Vector3(), gb = new Vector3();
  const points: Vector3[] = [];
  for (let i = 0; i < 400; i++) {
    for (let n = 0; n < (i ? 2 : 6); n++) {
      const va = slope(a, p, ga);
      p.addScaledVector(ga, -va / ga.lengthSq());
      const vb = slope(b, p, gb);
      p.addScaledVector(gb, -vb / gb.lengthSq());
    }
    if (i > 3 && done(p)) break;
    points.push(p.clone());
    p.addScaledVector(ga.cross(gb).normalize(), STEP);
  }
  return points;
}

/** `cranium` and `face` as in head.ts, `base`: the half space above the lower end of the glass. All in head coordinates. */
export function silverWire(cranium: Shape, face: Shape, base: Shape): Mesh<BufferGeometry, MeshStandardMaterial> {
  const front = compile(face.node);
  const line = trace(compile(base.node), compile(cranium.node), new Vector3(-0.7, 0.03, 0.1), ({ x, y, z }) => front.at(x, y, z) < 0);
  const { color, roughness } = SILVER;
  // Not all metal: between lamp and night sky a mirror so thin would be black
  return new Mesh(new TubeGeometry(new CatmullRomCurve3(line), line.length * 2, RADIUS, 6), new MeshStandardMaterial({ color, roughness, metalness: 0.7 }));
}
