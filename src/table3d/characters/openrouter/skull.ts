// The skull behind the face: no shell, but a frame of bars over the bare
// mechanism. The left side stays open; the right one lies under the mane,
// whose cables are plugged into a bridge along the hairline and into a
// second one at the nape.
//
// Places on the skull: `phi` is a meridian from the front to the back pole
// (0 over the middle, + towards the left ear), `theta` how far along it
// (90 = highest point), degrees.

import { Vector3, type BufferGeometry } from 'three';
import { headForm, type FaceShape } from '../android/faceForm';
import type { Surface, Vec3 } from '../sculpt/sdf';
import { SurfaceProbe } from '../sculpt/place';
import { BRASS, CORAL, GILT, GUNMETAL, STEEL } from './palette';
import { tubeAlong, turned } from './tubes';

const DEG = Math.PI / 180;
const CENTRE = new Vector3(0, 0.1, -0.1);

/** The meridian of the parting: left of it the skull is bare. */
const PARTING = 25;
/** The last cable leaves here, above the right ear. */
const TEMPLE = -80;

/** Where the mane begins, degrees along each meridian: further back at the temples. */
const hairline = (phi: number): number => 43 + 32 * Math.min(1, Math.abs(phi) / 78) ** 1.4;

const away = new Vector3();

export class Skull {
  private readonly probe: SurfaceProbe;
  constructor(face: FaceShape) {
    this.probe = new SurfaceProbe(headForm(face));
  }

  /** The spot in this direction from the middle of the head, this high above the form. */
  towards(direction: Vector3, lift: number, out = new Vector3()): Vector3 {
    away.copy(direction).normalize();
    const d: Vec3 = [away.x, away.y, away.z];
    const { at, normal } = this.probe.hit([CENTRE.x + d[0] * 2, CENTRE.y + d[1] * 2, CENTRE.z + d[2] * 2], [-d[0], -d[1], -d[2]]);
    return out.set(at[0] + normal[0] * lift, at[1] + normal[1] * lift, at[2] + normal[2] * lift);
  }

  /** From the side: y and z on the left. */
  beside(y: number, z: number, lift: number): Vector3 {
    const { at, normal } = this.probe.hit([2, y, z], [-1, 0, 0]);
    return new Vector3(at[0] + normal[0] * lift, at[1] + normal[1] * lift, at[2] + normal[2] * lift);
  }
}

const direction = (phi: number, theta: number): Vector3 =>
  new Vector3(Math.sin(theta * DEG) * Math.sin(phi * DEG), Math.sin(theta * DEG) * Math.cos(phi * DEG), Math.cos(theta * DEG));

/** A spot on the hairline: v = 0 at the parting .. 1 at the right temple; `back`: degrees behind it. */
const rootAt = (v: number, back = 0): Vector3 => {
  const phi = PARTING + (TEMPLE - PARTING) * v;
  return direction(phi, hairline(phi) + back);
};

/** Share of the row of cables that starts from the rail along the parting; the others start from the hairline. */
const RAIL = 0.3;

/**
 * The way of cable number u, as three directions from the middle of the head: 0 comes from the back end of the rail,
 * 1 from the right temple. All of them sweep across the crown to the right; none crosses another.
 */
export function wayAcross(u: number): { root: Vector3; crown: Vector3; end: Vector3; front: number } {
  const v = Math.max(0, u - RAIL) / (1 - RAIL), back = Math.max(0, 1 - u / RAIL);
  return {
    root: back > 0 ? direction(PARTING, hairline(PARTING) + 58 * back) : rootAt(v, 4),
    crown: direction(-2 - 90 * u ** 0.85, 92 + 16 * back),
    end: endAt(u),
    front: 1 - back,
  };
}

/** Where cable u is plugged in at the nape: from the middle of the back of the head to behind the right ear. */
const endAt = (u: number): Vector3 => new Vector3(-0.12 - 0.76 * u, -0.05 - 0.3 * Math.sin(u * Math.PI) - 0.06 * u, -1 + 0.55 * u * u).normalize();

type Dye = Partial<Surface>;

/** A bar that lies on the skull, thinner towards its ends if `slim`. */
function bar(points: readonly Vector3[], radius: number, surface: Dye, o: { rings?: number; slim?: number } = {}): BufferGeometry {
  const { rings = 16, slim = 1 } = o;
  return tubeAlong(points, { radius: (t) => radius * (1 + (slim - 1) * t), rings, sides: 8, surface, open: () => 0.85 }).geometry;
}

/** All that does not move. */
export function frameOf(skull: Skull): BufferGeometry[] {
  // Ribs that fan out from the hinge of the ear up to the rail along the parting
  const ribs = [
    [[0.0, 0.0], [0.34, 0.14], [0.62, 0.2], [0.86, 0.19]],
    [[0.03, -0.1], [0.36, -0.14], [0.66, -0.17], [0.9, -0.18]],
    [[0.02, -0.2], [0.32, -0.38], [0.6, -0.5], [0.82, -0.5]],
    [[-0.06, -0.25], [0.12, -0.52], [0.34, -0.72], [0.52, -0.76]],
  ].map((rib) => bar(rib.map(([y, z]) => skull.beside(y, z, 0.01)), 0.047, STEEL, { slim: 0.7 }));
  const brace = bar([[0.47, 0.2], [0.47, 0], [0.46, -0.2], [0.42, -0.42], [0.31, -0.66]].map(([y, z]) => skull.beside(y, z, 0.045)), 0.024, GILT);
  const rail = bar([-3, 14, 34, 56, 78, 100, 116].map((back) => skull.towards(direction(PARTING + 9, hairline(PARTING) + back), 0.02)), 0.05, GILT, { rings: 24 });
  const steps = Array.from({ length: 13 }, (_, i) => i / 12);
  const bridge = bar(steps.map((v) => skull.towards(rootAt(-0.03 + 1.05 * v, -1), 0.005)), 0.034, BRASS, { rings: 28 });
  const nape = bar(steps.map((u) => skull.towards(endAt(-0.05 + 1.09 * u), 0.03 - 0.06 * (2 * u - 1) ** 8)), 0.075, GUNMETAL, { rings: 24, slim: 0.6 });
  // A knob where the rail begins, as on the hinge of the ear
  const start = skull.towards(direction(PARTING + 9, hairline(PARTING) - 3), 0.02);
  const out = start.clone().sub(CENTRE);
  const knob = turned([[0, -0.06], [0.07, -0.06], [0.075, 0.03], [0.055, 0.055], [0.03, 0.055], [0, 0.04]], 12, start, out, CORAL);
  return [...ribs, brace, rail, bridge, nape, knob];
}
