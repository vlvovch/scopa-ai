import { SkinnedMesh, Sphere, Vector3 } from 'three';

/** So many points show well enough where a mesh is. */
const POINTS = 4000;

/**
 * A mesh that moves with the bones. Three.js wants to know once where it is, for
 * the order of drawing, and to find out takes every point along with the bones:
 * some 50 ms in the middle of the first picture. A few of them will do.
 */
export class FigureMesh extends SkinnedMesh {
  override computeBoundingSphere(): void {
    const sphere = (this.boundingSphere ??= new Sphere()).makeEmpty();
    const { count } = this.geometry.getAttribute('position');
    const point = new Vector3();
    for (let i = 0; i < count; i += Math.ceil(count / POINTS)) sphere.expandByPoint(this.getVertexPosition(i, point));
  }
}
