import { MeshDepthMaterial, SkinnedMesh, Sphere, Vector3, type BufferGeometry } from 'three';
import { SHADOW_ONLY } from '../../space';

/** So many points show well enough where a mesh is. */
const POINTS = 4000;

/**
 * A mesh that moves with the bones. Three.js wants to know once where it is, for
 * the order of drawing, and to find out takes every point along with the bones:
 * some 50 ms in the middle of the first picture. A few of them will do.
 */
export class FigureMesh extends SkinnedMesh {
  /**
   * What casts the shadow and is not seen itself. Its material is its own: a
   * renderer listens to every material it has seen until that is disposed of, so one
   * for all figures would keep all renderers that were ever put away.
   */
  private caster: { mesh: FigureMesh; material: MeshDepthMaterial } | null = null;

  /** Casts shadows and receives them. A sculpture that comes with a simpler form for it leaves the casting to that. */
  shade(): void {
    const form = this.geometry.userData.shadowForm as BufferGeometry | undefined;
    this.receiveShadow = true;
    this.castShadow = !form;
    if (!form) return;
    const material = new MeshDepthMaterial(), caster = new FigureMesh(form, material);
    this.caster = { mesh: caster, material };
    caster.name = `${this.name}-shadow`;
    caster.bind(this.skeleton, this.bindMatrix);
    caster.frustumCulled = false;
    caster.castShadow = true;
    caster.layers.set(SHADOW_ONLY);
    // Hidden with it, too
    this.add(caster);
  }

  /** What it holds on the graphics chip. */
  dispose(): void {
    this.geometry.dispose();
    this.caster?.mesh.dispose();
    this.caster?.material.dispose();
  }

  override computeBoundingSphere(): void {
    const sphere = (this.boundingSphere ??= new Sphere()).makeEmpty();
    const { count } = this.geometry.getAttribute('position');
    const point = new Vector3();
    for (let i = 0; i < count; i += Math.ceil(count / POINTS)) sphere.expandByPoint(this.getVertexPosition(i, point));
  }
}
