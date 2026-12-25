// The neck of an android: a dark column of vertebrae, two slim pistons that
// run from the breastbone to behind the jaw as the muscles of a neck do, and
// cables from the nape. Pistons slide and cables bow as the head moves.

import { BufferAttribute, BufferGeometry, Mesh, Quaternion, Vector3, type MeshStandardMaterial } from 'three';
import type { BodyPlan } from '../rig/body';
import type { Humanoid } from '../rig/Humanoid';
import type { BoneDef, RigBone } from '../rig/skeleton';
import { dress } from '../sculpt/materials';
import { alongY } from '../sculpt/place';
import { join, lathe, limb, torus, type Shape, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { neckRadius } from './body';
import { both, mix, RIGID, type AndroidLook } from './bodyLook';

const VERTEBRAE = 6;
const UP = new Vector3(0, 1, 0);

/** Ends of the left piston: on the chest, and on the skull behind the jaw. */
function pistonEnds(plan: BodyPlan, radius: number): { low: Vec3; high: Vec3 } {
  const [, y0, z0] = plan.neck, [, y1, z1] = plan.skull;
  return { low: [radius * 0.42, y0 - 0.12, z0 + radius * 0.82], high: [radius * 0.98, y1 + 0.12, z1 + radius * 0.12] };
}

/** Middle of a vertebra at rest. The first sits in the collar, the last under the skull. */
function vertebraAt(plan: BodyPlan, i: number): Vec3 {
  const t = (i + 0.1) / (VERTEBRAE - 0.6);
  return mix(plan.neck, plan.skull, t);
}

/** Bones of the vertebrae and the pistons, for HumanoidSpec.extraBones. */
export function neckBones(plan: BodyPlan, look: AndroidLook): BoneDef[] {
  const { low, high } = pistonEnds(plan, neckRadius(look));
  const spine = Array.from({ length: VERTEBRAE }, (_, i): BoneDef => ({ name: `vertebra${i}`, parent: 'chest', at: vertebraAt(plan, i) }));
  return [...spine, ...(['L', 'R'] as const).flatMap((side): BoneDef[] => {
    const at = ([x, y, z]: Vec3): Vec3 => [side === 'L' ? x : -x, y, z];
    const along = new Vector3(...at(high)).sub(new Vector3(...at(low))).normalize();
    const rest = new Quaternion().setFromUnitVectors(UP, along);
    return [
      { name: `sleeve${side}`, parent: 'chest', at: at(low), rest },
      { name: `rod${side}`, parent: 'head', at: at(high), rest },
    ];
  })];
}

export function neckParts(plan: BodyPlan, look: AndroidLook): SculptPart[] {
  const radius = neckRadius(look);
  const [x0, y0, z0] = vertebraAt(plan, 0), [x1, y1, z1] = vertebraAt(plan, 1);
  const axis = alongY([x1 - x0, y1 - y0, z1 - z0]);
  const pitch = Math.hypot(y1 - y0, z1 - z0);
  const column = radius * 0.62;
  // A disc with a rounded rim, and a waist to the next one
  const vertebra = join(
    lathe([[0, -pitch * 0.2], [column * 0.86, -pitch * 0.2], [column * 0.86, pitch * 0.2], [0, pitch * 0.2]], column * 0.14),
    limb([0, -pitch * 0.5, 0], [0, pitch * 0.5, 0], column * 0.68),
  );
  const stack = join(...Array.from({ length: VERTEBRAE }, (_, i) => vertebra.place(axis, vertebraAt(plan, i))));

  const { low, high } = pistonEnds(plan, radius);
  const along: Vec3 = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
  const reach = Math.hypot(...along);
  const r = radius * 0.12;
  const sleeve = join(
    lathe([[0, -0.1], [r * 1.1, -0.1], [r * 1.1, reach * 0.36], [r * 0.9, reach * 0.4], [0, reach * 0.4]], 0.008).skin(look.joint),
    torus(r * 1.12, r * 0.26).at(0, reach * 0.33, 0).skin(look.trim),
  );
  const rod = join(
    limb([0, -reach * 0.78, 0], [0, 0.05, 0], r * 0.56).skin(look.trim),
    lathe([[0, -reach * 0.24], [r * 0.85, -reach * 0.24], [r * 1.1, -reach * 0.18], [r * 1.1, 0.06], [0, 0.06]], 0.008).skin(look.joint),
  );
  const rows = alongY(along);
  const piston = (name: string, bone: string, shape: Shape, at: Vec3): SculptPart =>
    ({ name, shape: shape.place(rows, at).mirrored(), cell: 0.0185, bones: both(bone), sharpness: RIGID });
  return [
    {
      name: 'neck', shape: stack.skin(look.spine ?? look.joint), cell: 0.0275, sharpness: RIGID, occlusionReach: 0.25,
      bones: Array.from({ length: VERTEBRAE }, (_, i) => `vertebra${i}`),
    },
    piston('sleeves', 'sleeve', sleeve, low),
    piston('rods', 'rod', rod, high),
  ];
}

const RINGS = 15;
const SIDES = 7;

const from = new Vector3();
const to = new Vector3();
const way = new Vector3();
const point = new Vector3();
const last = new Vector3();
const tangent = new Vector3();
const across = new Vector3();
const normal = new Vector3();
const turn = new Quaternion();

/** A cable between chest and skull, given for one side of the neck. */
interface Cable {
  /** Ends and the way the cable leaves them, at rest in seat space. */
  low: Vector3;
  lowWay: Vector3;
  high: Vector3;
  highWay: Vector3;
  radius: number;
  /** Distance of its ends at rest. */
  span: number;
}

export class NeckWorks {
  private readonly vertebrae: RigBone[];
  private readonly pistons: { sleeve: RigBone; rod: RigBone }[];
  private readonly cables: Cable[];
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly chest: RigBone;
  private readonly neck: RigBone;
  private readonly head: RigBone;

  constructor(figure: Humanoid, look: AndroidLook) {
    const { skeleton, spec: { plan } } = figure;
    this.chest = skeleton.get('chest');
    this.head = skeleton.get('head');
    this.vertebrae = Array.from({ length: VERTEBRAE }, (_, i) => skeleton.get(`vertebra${i}`));
    this.neck = skeleton.get('neck');
    this.pistons = ['L', 'R'].map((side) => ({ sleeve: skeleton.get(`sleeve${side}`), rod: skeleton.get(`rod${side}`) }));
    const radius = neckRadius(look);
    const [, y0, z0] = plan.neck, [, y1, z1] = plan.skull;
    const count = look.cables.length;
    this.cables = [1, -1].flatMap((side) => look.cables.map((_, i): Cable => {
      // Round the side of the neck, from beside the piston to the nape
      const a = (72 + (i * 62) / Math.max(1, count - 1)) * (Math.PI / 180);
      const x = Math.sin(a) * side, z = Math.cos(a);
      const low = new Vector3(x * radius * 0.86, y0 - 0.16, z0 + z * radius * 0.86);
      // The skull is cut off at a slant: those at the nape have to go up further to end inside it
      const back = Math.max(0, -z);
      const high = new Vector3(x * radius * (0.78 - 0.06 * i), y1 + 0.14 + 0.2 * back, z1 + z * radius * (0.8 - 0.25 * back) - 0.02);
      return {
        low, high,
        lowWay: new Vector3(x * 0.3, 1, z * 0.3), highWay: new Vector3(x * 0.25, -1, z * 0.25),
        radius: radius * (i % 2 ? 0.085 : 0.115), span: low.distanceTo(high),
      };
    }));
    const pieces = this.cables.map((_, i) => tubeGeometry(look.cables[i % count]));
    this.mesh = new Mesh(mergeGeometries(pieces), figure.material);
    pieces.forEach((piece) => piece.dispose());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    figure.object.add(this.mesh);
  }

  /** After the spine and the head are placed. */
  update(): void {
    // The vertebrae share the way from the chest over the neck to the head between them
    const { chest, neck, head } = this;
    for (let i = 0; i < VERTEBRAE; i++) {
      const bone = this.vertebrae[i];
      const t = i / (VERTEBRAE - 1);
      neck.carry(bone.restPosition, point);
      head.carry(bone.restPosition, to);
      point.lerp(to, t * t * t);
      chest.carry(bone.restPosition, to);
      point.lerp(to, (1 - t) ** 3).sub(bone.position.copy(bone.offset).applyQuaternion(chest.rotation).add(chest.position));
      // Shift in the frame of the chest
      point.applyQuaternion(turn.copy(chest.rotation).invert());
      turn.copy(chest.rotation).slerp(head.rotation, t);
      bone.aim(turn, point);
    }
    for (const { sleeve, rod } of this.pistons) {
      // Each half points at the foot of the other
      sleeve.bend(turn.identity());
      rod.bend(turn);
      way.subVectors(rod.position, sleeve.position).normalize();
      turn.setFromUnitVectors(UP, way);
      sleeve.aim(turn);
      rod.aim(turn);
    }
    const position = this.mesh.geometry.getAttribute('position');
    const normals = this.mesh.geometry.getAttribute('normal');
    for (let c = 0; c < this.cables.length; c++) {
      const cable = this.cables[c];
      this.chest.carry(cable.low, from);
      this.head.carry(cable.high, to);
      const stretch = from.distanceTo(to) / cable.span;
      // The closer its ends, the further the cable bows out; pulled, it runs straight
      const bow = cable.span * Math.max(0.35, 1.15 + 2.4 * (1 - stretch));
      last.copy(from);
      across.set(0, 0, 1);
      for (let ring = 0; ring < RINGS; ring++) {
        const t = ring / (RINGS - 1), u = 1 - t;
        // Hermite curve between the ends along the ways they are plugged in
        way.copy(cable.lowWay).applyQuaternion(this.chest.rotation).multiplyScalar(bow * t * u * u);
        point.copy(from).multiplyScalar(u * u * (1 + 2 * t)).addScaledVector(to, t * t * (1 + 2 * u)).add(way);
        way.copy(cable.highWay).applyQuaternion(this.head.rotation).multiplyScalar(bow * t * t * u);
        point.add(way);
        if (ring === 0) tangent.copy(cable.lowWay).applyQuaternion(this.chest.rotation);
        else tangent.subVectors(point, last);
        tangent.normalize();
        last.copy(point);
        normal.crossVectors(across, tangent).normalize();
        across.crossVectors(tangent, normal);
        for (let k = 0; k < SIDES; k++) {
          const a = (k / SIDES) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
          const nx = normal.x * x + across.x * y, ny = normal.y * x + across.y * y, nz = normal.z * x + across.z * y;
          const at = (c * RINGS + ring) * SIDES + k;
          position.setXYZ(at, point.x + nx * cable.radius, point.y + ny * cable.radius, point.z + nz * cable.radius);
          normals.setXYZ(at, nx, ny, nz);
        }
      }
    }
    position.needsUpdate = true;
    normals.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}

/** Rings of points to be laid along a curve every frame. */
function tubeGeometry(surface: AndroidLook['cables'][number]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3));
  const index: number[] = [];
  for (let i = 0; i < RINGS - 1; i++) {
    for (let k = 0; k < SIDES; k++) {
      const a = i * SIDES + k, b = i * SIDES + ((k + 1) % SIDES);
      index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  }
  geometry.setIndex(index);
  return dress(geometry, surface);
}
