// From one cloth to the next: which one is made when, and how the one before
// it goes.

import {
  ConstantAlphaFactor,
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusConstantAlphaFactor,
  ZeroFactor,
  type MeshStandardMaterial,
} from 'three';
import type { ClothId } from '../contract';
import type { Dress } from './cloth';

/**
 * Makes one cloth at a time. Whatever is asked for meanwhile waits, and only
 * the last of it counts; what nobody wants any more when it is done is freed.
 */
export class ClothChange {
  private wanted: ClothId | null = null;
  private laid: ClothId | null = null;
  private busy = false;
  private closed = false;

  constructor(
    private readonly make: (cloth: ClothId) => Promise<Dress>,
    private readonly lay: (dress: Dress) => void,
  ) {}

  /**
   * Resolves when the cloth lies on the table, or at once while another one is
   * being made. Fails if the last one asked for cannot be made.
   */
  async ask(cloth: ClothId): Promise<void> {
    this.wanted = cloth;
    if (this.busy) return;
    this.busy = true;
    try {
      while (!this.closed && this.wanted !== this.laid) {
        const next: ClothId = this.wanted;
        let dress: Dress;
        try {
          dress = await this.make(next);
        } catch (error) {
          if (next !== this.wanted) continue;
          throw error;
        }
        if (this.closed || next !== this.wanted) {
          dress.dispose();
          continue;
        }
        this.laid = next;
        this.lay(dress);
      }
    } finally {
      this.busy = false;
    }
  }

  /** What is still being made is freed as soon as it is done. */
  close(): void {
    this.closed = true;
  }
}

const CROSSING_SEC = 0.35;

/**
 * The cloth before fades away on top of the new one, then it is freed. Only
 * blending and opacity change: neither makes three.js compile a shader again.
 */
export class Crossing {
  private left = CROSSING_SEC;

  constructor(
    private readonly before: Dress,
    private readonly next: Dress,
  ) {
    before.object.position.y = 0.003;
    for (const mesh of meshes(before)) {
      mesh.renderOrder++;
      const { material } = mesh;
      material.depthWrite = false;
      if (material.transparent) continue;
      material.blending = CustomBlending;
      material.blendSrc = ConstantAlphaFactor;
      material.blendDst = OneMinusConstantAlphaFactor;
      material.blendSrcAlpha = ZeroFactor;
      material.blendDstAlpha = OneFactor;
    }
    this.show(1);
  }

  /** False once it is over. */
  update(dt: number): boolean {
    this.left -= dt;
    if (this.left <= 0) {
      this.end();
      return false;
    }
    const t = this.left / CROSSING_SEC;
    this.show(t * t * (3 - 2 * t));
    return true;
  }

  end(): void {
    this.show(0);
    this.before.object.removeFromParent();
    this.before.dispose();
  }

  /** How much of the cloth before is still to be seen. */
  private show(share: number): void {
    for (const { material } of meshes(this.before)) {
      if (material.transparent) material.opacity = share;
      else material.blendAlpha = share;
    }
    // What is transparent (the embroidery) is drawn after the old cloth, and would lie on it
    for (const { material } of meshes(this.next)) if (material.transparent) material.opacity = 1 - share;
  }
}

function meshes(dress: Dress): Mesh<Mesh['geometry'], MeshStandardMaterial>[] {
  const found: Mesh<Mesh['geometry'], MeshStandardMaterial>[] = [];
  dress.object.traverse((child) => {
    if (child instanceof Mesh) found.push(child);
  });
  return found;
}
