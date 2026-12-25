// Round things that are too thin for the sculptor's grid: cables, bars, and
// the turned pieces on them. All of them are ready for surfaceMaterial().

import { BufferAttribute, BufferGeometry, LatheGeometry, Quaternion, Vector2, Vector3 } from 'three';
import { dress } from '../sculpt/materials';
import type { Surface } from '../sculpt/sdf';

export interface TubeLook {
  /** Radius at t = 0..1 of its way. */
  radius: (t: number) => number;
  rings: number;
  sides: number;
  surface: Partial<Surface>;
  /** How much of the sky reaches it at t, 0..1. */
  open?: (t: number) => number;
}

/** A tube, and for every vertex where on it that is: share of the way, and length. */
export interface Tube {
  geometry: BufferGeometry;
  along: Float32Array;
  /** Direction of the tube at each vertex. */
  axis: Float32Array;
}

const UP = new Vector3(0, 1, 0);
const across = new Vector3(), normal = new Vector3(), tangent = new Vector3(), point = new Vector3(), before = new Vector3();
const turn = new Quaternion();

/** Smooth line through the points (Catmull-Rom), t = 0..1. */
export function onLine(points: readonly Vector3[], t: number, out: Vector3): Vector3 {
  const last = points.length - 1;
  const u = t * last, i = Math.min(last - 1, Math.floor(u)), f = u - i;
  const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(last, i + 2)];
  const f2 = f * f, f3 = f2 * f;
  return out.set(0, 0, 0)
    .addScaledVector(p0, 0.5 * (-f + 2 * f2 - f3)).addScaledVector(p1, 0.5 * (2 - 5 * f2 + 3 * f3))
    .addScaledVector(p2, 0.5 * (f + 4 * f2 - 3 * f3)).addScaledVector(p3, 0.5 * (f3 - f2));
}

const STEP = 0.004;
/** The way the line runs at t. */
export function wayOf(points: readonly Vector3[], t: number, out: Vector3): Vector3 {
  return onLine(points, Math.min(1, t + STEP), out).sub(onLine(points, Math.max(0, t - STEP), before)).normalize();
}

const SAMPLES = 72;
/** A bend of one radian counts as this much length. */
const BEND = 0.4;

/** Where the rings go: close together in the bends, far apart where it runs straight. */
function spread(points: readonly Vector3[], rings: number): number[] {
  const spent = [0];
  onLine(points, 0, point);
  onLine(points, 1 / SAMPLES, tangent).sub(point).normalize();
  for (let i = 1; i <= SAMPLES; i++) {
    onLine(points, i / SAMPLES, normal).sub(point);
    const step = normal.length();
    point.add(normal);
    normal.normalize();
    spent.push(spent[i - 1] + step + BEND * normal.angleTo(tangent));
    tangent.copy(normal);
  }
  let sample = 1;
  return Array.from({ length: rings }, (_, ring) => {
    const wanted = (ring / (rings - 1)) * spent[SAMPLES];
    while (sample < SAMPLES && spent[sample] < wanted) sample++;
    return Math.min(1, (sample - 1 + (wanted - spent[sample - 1]) / (spent[sample] - spent[sample - 1])) / SAMPLES);
  });
}

/** Its ends are open: they belong inside of something. */
export function tubeAlong(points: readonly Vector3[], { radius, rings, sides, surface, open = () => 1 }: TubeLook): Tube {
  const count = rings * sides;
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), axis = new Float32Array(count * 3), along = new Float32Array(count * 2);
  const index: number[] = [];
  const last = new Vector3();
  let length = 0;
  onLine(points, 0, last);
  across.set(1, 0, 0);
  spread(points, rings).forEach((t, ring) => {
    onLine(points, t, point);
    length += point.distanceTo(last);
    last.copy(point);
    wayOf(points, t, tangent);
    normal.crossVectors(across, tangent).normalize();
    across.crossVectors(tangent, normal);
    const r = radius(t);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const v = ring * sides + k;
      for (const [i, n] of [normal.x * c + across.x * s, normal.y * c + across.y * s, normal.z * c + across.z * s].entries()) {
        normals[v * 3 + i] = n;
        positions[v * 3 + i] = point.getComponent(i) + n * r;
        axis[v * 3 + i] = tangent.getComponent(i);
      }
      along.set([t, length], v * 2);
      if (ring === rings - 1) continue;
      const q = ring * sides + ((k + 1) % sides);
      index.push(v, q, v + sides, q, q + sides, v + sides);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(index);
  dress(geometry, surface);
  const colour = geometry.getAttribute('color');
  for (let i = 0; i < count; i++) colour.setW(i, open(along[i * 2]));
  return { geometry, along, axis };
}

/** A turned piece: radius and height pairs, from bottom to top, its height pointing along `way`. */
export function turned(profile: readonly (readonly [number, number])[], sides: number, at: Vector3, way: Vector3, surface: Partial<Surface>): BufferGeometry {
  const geometry = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides);
  geometry.deleteAttribute('uv');
  geometry.applyQuaternion(turn.setFromUnitVectors(UP, tangent.copy(way).normalize()));
  geometry.translate(at.x, at.y, at.z);
  return dress(geometry, surface);
}
