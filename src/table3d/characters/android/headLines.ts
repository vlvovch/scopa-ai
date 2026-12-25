// Lines and inlays on a head: seams between panels, thin lights, brows, lash
// lines, lips. They are far finer than the mesh, so they are not modelled:
// each vertex learns its distance to them, and the shader (headShell.ts)
// draws them from there, sharp at any size, bending with the face.

import { BufferAttribute, type BufferGeometry } from 'three';
import { compile, type Field } from '../sculpt/field';
import type { Shape } from '../sculpt/sdf';

/** A line drawn where the border of a shape crosses the surface, only inside of `within`. */
export interface Line {
  border: Shape;
  within?: Shape;
  /** 0..1, default 1: fainter lines. */
  strength?: number;
}

/** A spot of a head, in head coordinates, with the way the surface faces there. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

/** What lies on a mesh. Distances are in units, negative inside. */
export interface Drawing {
  seams: readonly Line[];
  lights: readonly Line[];
  /** The brows: how far above their middle line, and half their thickness there (negative beyond the ends). */
  brow(spot: Spot): readonly [number, number];
  /** Closed forms: the dark line at the lids, and the lips. They share a channel and must not come near each other. */
  lash(spot: Spot): number;
  lips(spot: Spot): number;
  /** Distance to the circle of a light ring. */
  ring(spot: Spot): number;
}

/** Distances beyond this are all the same to the shader. */
export const LINE_REACH = 0.16;

/** Height in the head between the lids and the lips. */
export const LIPS_BELOW = -0.3;

const FAR = 1;

interface Traced {
  border: Field;
  within: Field | null;
  strength: number;
}

const trace = (lines: readonly Line[]): Traced[] =>
  lines.map((line) => ({ border: compile(line.border.node), within: line.within ? compile(line.within.node) : null, strength: line.strength ?? 1 }));

/** Lines fade out over this much at their ends. */
const FADE = 0.05;

/** Distance to the nearest line along the surface, and how strong it is here: written to out. */
function nearest(lines: readonly Traced[], s: Spot, out: [number, number]): void {
  out[0] = FAR;
  out[1] = 0;
  for (const { border, within, strength } of lines) {
    const inside = within ? -within.at(s.x, s.y, s.z) : FAR;
    if (inside < -0.02) continue;
    let d = border.at(s.x, s.y, s.z);
    if (Math.abs(d) < LINE_REACH) {
      // A border that cuts the surface at a slant is further away along the surface than straight through
      const e = 0.004;
      const gx = (border.at(s.x + e, s.y, s.z) - d) / e, gy = (border.at(s.x, s.y + e, s.z) - d) / e, gz = (border.at(s.x, s.y, s.z + e) - d) / e;
      const across = gx * s.nx + gy * s.ny + gz * s.nz;
      d /= Math.max(0.35, Math.sqrt(Math.max(0, gx * gx + gy * gy + gz * gz - across * across)));
    }
    if (Math.abs(d) >= Math.abs(out[0])) continue;
    out[0] = d;
    out[1] = strength * Math.min(1, Math.max(0, inside / FADE));
  }
}

const packed = (d: number) => Math.round(Math.min(1, Math.max(-1, d / LINE_REACH)) * 32767);

/** Writes the distances into the geometry of a head (seat space; `centre` = plan.head). */
export function drawLines(geometry: BufferGeometry, centre: readonly number[], drawing: Drawing): void {
  const position = geometry.getAttribute('position').array;
  const normal = geometry.getAttribute('normal').array;
  const count = position.length / 3;
  const a = new Int16Array(count * 4), b = new Int16Array(count * 4);
  const seams = trace(drawing.seams), lights = trace(drawing.lights);
  const spot: Spot = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
  const found: [number, number] = [0, 0];
  for (let i = 0; i < count; i++) {
    const p = i * 3, q = i * 4;
    spot.x = position[p] - centre[0];
    spot.y = position[p + 1] - centre[1];
    spot.z = position[p + 2] - centre[2];
    spot.nx = normal[p];
    spot.ny = normal[p + 1];
    spot.nz = normal[p + 2];
    nearest(seams, spot, found);
    a[q] = packed(found[0]);
    a[q + 1] = Math.round(found[1] * 32767);
    nearest(lights, spot, found);
    a[q + 2] = packed(found[0]);
    a[q + 3] = Math.round(found[1] * 32767);
    const [across, half] = drawing.brow(spot);
    b[q] = packed(across);
    b[q + 1] = packed(half);
    b[q + 2] = packed(spot.y > LIPS_BELOW ? drawing.lash(spot) : drawing.lips(spot));
    b[q + 3] = packed(drawing.ring(spot));
  }
  geometry.setAttribute('lineA', new BufferAttribute(a, 4, true));
  geometry.setAttribute('lineB', new BufferAttribute(b, 4, true));
}
