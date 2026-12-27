// Lays a chain of bones along a smooth curve, from its leading end (the
// head, the tip of the tail) backwards. The chain keeps its length: what the
// curve does not need stays out of sight at its far end, so the snake
// slides along its own path instead of stretching.

import { Matrix4, Quaternion, Vector3 } from 'three';
import type { RigBone, RigSkeleton } from '../rig/skeleton';

const STEPS = 12;

const t0 = new Vector3();
const t1 = new Vector3();
const chord = new Vector3();
const side = new Vector3();
const point = new Vector3();
const forward = new Vector3();
const front = new Vector3();
const basis = new Matrix4();
const rotation = new Quaternion();
const turn = new Quaternion();

export class SnakeSpine {
  /** The curve goes through these, the leading end first. Move them, then lay(). */
  readonly nodes: Vector3[];
  private readonly bones: RigBone[];
  private readonly count: number;
  private readonly points: Vector3[];
  /** Towards the leading end, and out of the belly, at every sample. */
  private readonly tangents: Vector3[];
  private readonly fronts: Vector3[];
  private readonly at: Float64Array;

  /**
   * `distances` of the bones from the leading end, growing; `front` is where the belly faces at the far end.
   * `clear` moves a place of the curve, so far from the leading end, out of what it may not go through.
   */
  constructor(
    skeleton: RigSkeleton, name: string, private readonly distances: readonly number[], nodes: number, readonly front: Vector3,
    private readonly clear?: (place: Vector3, distance: number) => void,
  ) {
    this.bones = distances.map((_, i) => skeleton.get(`${name}${i}`));
    this.nodes = Array.from({ length: nodes }, () => new Vector3());
    this.count = (nodes - 1) * STEPS + 1;
    const make = () => Array.from({ length: this.count }, () => new Vector3());
    this.points = make();
    this.tangents = make();
    this.fronts = make();
    this.at = new Float64Array(this.count);
  }

  /**
   * Sets the bones. `lead` is where the belly should face at the leading end
   * (or null); the turn that takes is spread over `twistLength`.
   */
  lay(lead: Vector3 | null = null, twistLength = 2): void {
    const { nodes, points, tangents, fronts, at, count } = this;
    // Centripetal Catmull-Rom: no loops, however unevenly the nodes lie
    for (let i = 0; i < nodes.length - 1; i++) {
      const b = nodes[i], c = nodes[i + 1];
      const before = i > 0 ? nodes[i - 1] : null, after = i + 2 < nodes.length ? nodes[i + 2] : null;
      const bc = Math.sqrt(b.distanceTo(c)) + 1e-4;
      chord.subVectors(c, b);
      tangentAt(before, b, c, 1, bc, chord, t0);
      tangentAt(after, c, b, -1, bc, chord, t1);
      for (let s = 0; s < STEPS; s++) {
        const t = s / STEPS, tt = t * t, ttt = tt * t;
        points[i * STEPS + s].set(0, 0, 0)
          .addScaledVector(b, 2 * ttt - 3 * tt + 1).addScaledVector(t0, ttt - 2 * tt + t)
          .addScaledVector(c, 3 * tt - 2 * ttt).addScaledVector(t1, ttt - tt);
      }
    }
    points[count - 1].copy(nodes[nodes.length - 1]);
    this.clear?.(points[0], 0);
    for (let i = 1; i < count; i++) {
      // Moved out of the way it is a little further from the end
      if (this.clear) this.clear(points[i], at[i - 1] + points[i].distanceTo(points[i - 1]));
      at[i] = at[i - 1] + points[i].distanceTo(points[i - 1]);
    }
    for (let i = 0; i < count; i++) {
      tangents[i].subVectors(points[Math.max(0, i - 1)], points[Math.min(count - 1, i + 1)]).normalize();
    }
    // Carry the belly's direction along from the far end without twisting it
    let last = count - 1;
    fronts[last].copy(this.front);
    for (let i = last; i >= 0; i--) {
      if (i < last) fronts[i].copy(fronts[i + 1]).applyQuaternion(turn.setFromUnitVectors(tangents[i + 1], tangents[i]));
      fronts[i].addScaledVector(tangents[i], -fronts[i].dot(tangents[i])).normalize();
    }
    if (lead) {
      front.copy(lead).addScaledVector(tangents[0], -lead.dot(tangents[0])).normalize();
      side.crossVectors(tangents[0], fronts[0]);
      const angle = Math.atan2(front.dot(side), front.dot(fronts[0]));
      for (last = 0; last < count && at[last] < twistLength; last++) {
        const share = 1 - at[last] / twistLength;
        fronts[last].applyAxisAngle(tangents[last], angle * share * share * (3 - 2 * share));
      }
    }

    let k = 0;
    for (let i = 0; i < this.bones.length; i++) {
      const d = this.distances[i];
      while (k < count - 2 && at[k + 1] < d) k++;
      const f = (d - at[k]) / Math.max(1e-6, at[k + 1] - at[k]);
      if (f < 0) {
        // Beyond the leading end: straight on
        point.copy(points[0]).addScaledVector(tangents[0], -d);
        forward.copy(tangents[0]);
        front.copy(fronts[0]);
      } else {
        const g = Math.min(1, f);
        point.lerpVectors(points[k], points[k + 1], g);
        forward.lerpVectors(tangents[k], tangents[k + 1], g).normalize();
        front.lerpVectors(fronts[k], fronts[k + 1], g);
      }
      side.crossVectors(forward, front).normalize();
      front.crossVectors(side, forward);
      rotation.setFromRotationMatrix(basis.makeBasis(side, forward, front));
      const bone = this.bones[i];
      bone.aim(rotation, point.sub(bone.restPosition));
    }
  }

  /** Place and orientation of the chain at a distance from the leading end (between the bones: the nearer one's turn). */
  frameAt(d: number, position: Vector3, orientation: Quaternion): void {
    const { distances, bones } = this;
    let i = 0;
    while (i < bones.length - 2 && distances[i + 1] < d) i++;
    const f = Math.min(1, Math.max(0, (d - distances[i]) / (distances[i + 1] - distances[i])));
    position.lerpVectors(bones[i].position, bones[i + 1].position, f);
    orientation.slerpQuaternions(bones[i].rotation, bones[i + 1].rotation, f);
  }
}

/** Slope at one end `p` of the stretch between p and q; `way` = -1 when the curve runs from q to p. */
function tangentAt(beyond: Vector3 | null, p: Vector3, q: Vector3, way: 1 | -1, stretch: number, along: Vector3, out: Vector3): void {
  if (!beyond) {
    out.copy(along);
    return;
  }
  const other = Math.sqrt(beyond.distanceTo(p)) + 1e-4;
  // Mean of the slopes on both sides, weighted by how near they are
  out.subVectors(p, beyond).divideScalar(other).multiplyScalar(way)
    .addScaledVector(side.subVectors(q, beyond).multiplyScalar(way), -1 / (other + stretch))
    .addScaledVector(along, 1 / stretch).multiplyScalar(stretch);
}
