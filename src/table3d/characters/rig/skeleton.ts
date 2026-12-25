// The skeleton of a seated figure. All positions are in seat space (space.ts:
// table top at y = 0, looking along +z) in the pose the figure is modelled in.
//
// Bones are driven by rotations in seat space, worked out from the root
// outwards each frame; three.js gets the local ones.

import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from 'three';
import type { BindSkeleton } from '../sculpt/sculptor';
import type { Vec3 } from '../sculpt/sdf';

export interface BoneDef {
  name: string;
  parent: string | null;
  at: Vec3;
  /** Other end of the bone, for automatic weights; default: a point. */
  to?: Vec3;
  /** Pull on the surface around it, roughly the limb's radius. */
  r?: number;
  /** Rest orientation, default upright. */
  rest?: Quaternion;
}

const inverse = new Quaternion();

export class RigBone {
  readonly bone = new Bone();
  readonly name: string;
  /** Rest pose, seat space. */
  readonly restPosition: Vector3;
  readonly restRotation: Quaternion;
  /** Rest pose relative to the parent. */
  readonly offset: Vector3;
  readonly localRest: Quaternion;
  /** Current pose, seat space. */
  readonly position = new Vector3();
  readonly rotation = new Quaternion();

  constructor(readonly def: BoneDef, readonly parent: RigBone | null) {
    this.name = this.bone.name = def.name;
    this.restPosition = new Vector3(...def.at);
    this.restRotation = def.rest?.clone() ?? new Quaternion();
    inverse.copy(parent ? parent.restRotation : this.restRotation).invert();
    if (parent) {
      this.offset = this.restPosition.clone().sub(parent.restPosition).applyQuaternion(inverse);
      this.localRest = inverse.clone().multiply(this.restRotation);
      parent.bone.add(this.bone);
    } else {
      this.offset = this.restPosition.clone();
      this.localRest = this.restRotation.clone();
    }
    this.rest();
  }

  rest(): void {
    this.position.copy(this.restPosition);
    this.rotation.copy(this.restRotation);
    this.bone.position.copy(this.offset);
    this.bone.quaternion.copy(this.localRest);
  }

  private follow(shift?: Vector3): void {
    this.bone.position.copy(this.offset);
    if (shift) this.bone.position.add(shift);
    if (this.parent) {
      this.position.copy(this.bone.position).applyQuaternion(this.parent.rotation).add(this.parent.position);
    } else {
      this.position.copy(this.bone.position);
    }
  }

  /** Turn by `by` from the rest pose, in the bone's own axes; `shift` moves it in its parent's. */
  bend(by: Quaternion, shift?: Vector3): void {
    this.follow(shift);
    this.bone.quaternion.copy(this.localRest).multiply(by);
    this.rotation.copy(this.bone.quaternion);
    if (this.parent) this.rotation.premultiply(this.parent.rotation);
  }

  /** Take this orientation in seat space. */
  aim(rotation: Quaternion, shift?: Vector3): void {
    this.follow(shift);
    this.rotation.copy(rotation);
    this.bone.quaternion.copy(rotation);
    if (this.parent) this.bone.quaternion.premultiply(inverse.copy(this.parent.rotation).invert());
  }

  /** A point given in the rest pose (seat space), carried along with the bone. */
  carry(rest: Vector3, out: Vector3): Vector3 {
    return out.copy(rest).sub(this.restPosition).applyQuaternion(inverse.copy(this.restRotation).invert())
      .applyQuaternion(this.rotation).add(this.position);
  }
}

export class RigSkeleton implements BindSkeleton {
  readonly bones: RigBone[];
  readonly skeleton: Skeleton;
  private readonly byName = new Map<string, RigBone>();

  constructor(defs: BoneDef[]) {
    this.bones = defs.map((def) => {
      const parent = def.parent === null ? null : this.byName.get(def.parent);
      if (parent === undefined) throw new Error(`bone ${def.name}: ${def.parent} must be defined before it`);
      const bone = new RigBone(def, parent);
      this.byName.set(def.name, bone);
      return bone;
    });
    const inverses = this.bones.map((b) =>
      new Matrix4().compose(b.restPosition, b.restRotation, new Vector3(1, 1, 1)).invert());
    this.skeleton = new Skeleton(this.bones.map((b) => b.bone), inverses);
  }

  get root(): Bone {
    return this.bones[0].bone;
  }

  has(name: string): boolean {
    return this.byName.has(name);
  }

  get(name: string): RigBone {
    const bone = this.byName.get(name);
    if (!bone) throw new Error(`no bone ${name}`);
    return bone;
  }

  indexOf(name: string): number {
    return this.bones.indexOf(this.get(name));
  }

  segment(name: string): { a: Vec3; b: Vec3; r: number } {
    const { def } = this.get(name);
    return { a: def.at, b: def.to ?? def.at, r: def.r ?? 0.3 };
  }

  dispose(): void {
    this.skeleton.dispose();
  }
}
