// Things to furnish a set with. They are seen strongly out of focus, so what
// counts is silhouette, colour and where they catch the light. Metres.

import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Path,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';

type Profile = readonly (readonly [number, number])[];

export const lathe = (profile: Profile, segments = 20): BufferGeometry =>
  new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), segments);

const cache = new Map<string, BufferGeometry>();

/** Geometry that many pieces share while a set is being built. */
function shared(key: string, make: () => BufferGeometry): BufferGeometry {
  let geometry = cache.get(key);
  if (!geometry) cache.set(key, (geometry = make()));
  return geometry;
}

/** Forget the shared shapes once the sets are built (they were only copied from). */
export function releaseSetPieces(): void {
  cache.forEach((geometry) => geometry.dispose());
  cache.clear();
}

export const unitBox = (): BufferGeometry => shared('box', () => new BoxGeometry(1, 1, 1));
export const unitBall = (): BufferGeometry => shared('ball', () => new SphereGeometry(1, 16, 12));
export const unitTube = (): BufferGeometry => shared('tube', () => new CylinderGeometry(1, 1, 1, 14));

export type BottleShape = 'bordeaux' | 'burgundy' | 'fiasco' | 'grappa' | 'squat';

const BOTTLES: Record<BottleShape, Profile> = {
  bordeaux: [[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.19], [0.034, 0.215], [0.016, 0.24], [0.0145, 0.3], [0.017, 0.302], [0.017, 0.315], [0, 0.315]],
  burgundy: [[0, 0], [0.041, 0], [0.043, 0.01], [0.043, 0.14], [0.036, 0.19], [0.018, 0.245], [0.0145, 0.3], [0.017, 0.302], [0.017, 0.312], [0, 0.312]],
  fiasco: [[0, 0], [0.05, 0.005], [0.068, 0.05], [0.066, 0.1], [0.044, 0.15], [0.018, 0.19], [0.0145, 0.26], [0.018, 0.262], [0.018, 0.275], [0, 0.275]],
  grappa: [[0, 0], [0.03, 0], [0.032, 0.01], [0.032, 0.16], [0.012, 0.19], [0.011, 0.29], [0.015, 0.292], [0.015, 0.31], [0, 0.31]],
  squat: [[0, 0], [0.048, 0], [0.052, 0.015], [0.052, 0.12], [0.03, 0.16], [0.018, 0.17], [0.018, 0.2], [0.022, 0.202], [0.022, 0.23], [0, 0.23]],
};

export const bottle = (kind: BottleShape): BufferGeometry => shared(`bottle-${kind}`, () => lathe(BOTTLES[kind], 14));

/** Straw jacket of a Chianti flask. */
export const flaskBasket = (): BufferGeometry =>
  shared('basket', () => lathe([[0.03, 0], [0.056, 0.004], [0.073, 0.05], [0.07, 0.1], [0.05, 0.135]], 16));

export const copperPan = (): BufferGeometry =>
  shared('pan', () => lathe([[0, 0], [0.12, 0], [0.135, 0.02], [0.14, 0.09], [0.146, 0.092], [0.14, 0.094], [0.128, 0.022], [0, 0.01]], 24));

/** Enamelled pendant shade, open downwards; the rim is at y = 0. */
export const pendantShade = (): BufferGeometry =>
  shared('shade', () => lathe([[0.2, 0], [0.205, 0.004], [0.19, 0.03], [0.12, 0.085], [0.05, 0.115], [0.035, 0.17], [0.012, 0.18]], 28));

export const wineGlassFar = (): BufferGeometry =>
  shared('glass', () => lathe([[0.032, 0], [0.004, 0.006], [0.004, 0.08], [0.02, 0.09], [0.036, 0.12], [0.036, 0.15], [0.028, 0.19]], 14));

export interface Opening {
  x: number;
  /** Bottom of the opening. */
  y: number;
  halfW: number;
  /** Height at which the round arch starts. */
  spring: number;
}

function openingPath(o: Opening, path: Path): Path {
  path.moveTo(o.x - o.halfW, o.y);
  path.lineTo(o.x + o.halfW, o.y);
  path.lineTo(o.x + o.halfW, o.spring);
  path.absarc(o.x, o.spring, o.halfW, 0, Math.PI, false);
  path.lineTo(o.x - o.halfW, o.y);
  return path;
}

/** A wall in the xy plane (front face at z = 0) with arched openings; uv = metres. */
export function wallWithOpenings(x0: number, x1: number, y0: number, y1: number, depth: number, openings: Opening[]): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(x0, y0);
  shape.lineTo(x1, y0);
  shape.lineTo(x1, y1);
  shape.lineTo(x0, y1);
  shape.closePath();
  openings.forEach((o) => shape.holes.push(openingPath(o, new Path())));
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 32 });
  geometry.translate(0, 0, -depth);
  return geometry;
}

/** Places of the wedge bricks around an arch: position, angle. */
export function archStones(o: Opening, count: number, ringWidth: number): { x: number; y: number; angle: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + 0.5) / count) * Math.PI;
    const r = o.halfW + ringWidth / 2;
    return { x: o.x + Math.cos(angle) * r, y: o.spring + Math.sin(angle) * r, angle };
  });
}

/** Half a tube, open downwards: the vault of a cellar. Its axis is z. */
export const barrelVault = (radius: number, length: number): BufferGeometry =>
  new CylinderGeometry(radius, radius, length, 32, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);

/** A head of garlic, a chilli: for strings hanging on a wall. */
export const garlic = (): BufferGeometry =>
  shared('garlic', () => lathe([[0, 0], [0.02, 0.003], [0.034, 0.02], [0.03, 0.042], [0.01, 0.06], [0.005, 0.085]], 10));
export const chilli = (): BufferGeometry =>
  shared('chilli', () => lathe([[0, 0], [0.006, 0.02], [0.012, 0.055], [0.013, 0.08], [0.004, 0.09], [0.003, 0.11]], 8));

/** A cured ham hanging by the shank (top at y = 0). */
export const ham = (): BufferGeometry =>
  shared('ham', () => lathe([[0, -0.62], [0.06, -0.6], [0.12, -0.52], [0.135, -0.42], [0.11, -0.3], [0.055, -0.17], [0.03, -0.08], [0.035, -0.02], [0, 0]], 18));

/** Pear-shaped provolone (top at y = 0). */
export const provolone = (): BufferGeometry =>
  shared('provolone', () => lathe([[0, -0.36], [0.07, -0.34], [0.1, -0.26], [0.09, -0.16], [0.045, -0.09], [0.03, -0.06], [0.04, -0.03], [0.02, 0], [0, 0]], 18));

export const ringShape = (radius: number, tube: number): BufferGeometry => new TorusGeometry(radius, tube, 8, 28);

/** Hollow-backed lampshade of a banker's desk lamp: a half tube, open downwards, 1 long in x. */
export const deskShade = (): BufferGeometry =>
  shared('desk-shade', () => new CylinderGeometry(0.5, 0.5, 1, 24, 1, true, 0, Math.PI).rotateZ(Math.PI / 2));

/** A turned baluster, 1 high: table legs, lamp stems, candlesticks. */
export const baluster = (): BufferGeometry =>
  shared('baluster', () =>
    lathe([[0, 0], [0.16, 0], [0.17, 0.04], [0.07, 0.09], [0.05, 0.2], [0.09, 0.34], [0.05, 0.46], [0.04, 0.7], [0.07, 0.8], [0.045, 0.88], [0.09, 0.97], [0.09, 1], [0, 1]], 14),
  );

/** A curtain hanging in folds: 1 wide, 1 high, centred. */
export function curtain(folds: number, depth: number): BufferGeometry {
  const geometry = new PlaneGeometry(1, 1, folds * 8, 1);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const phase = (position.getX(i) + 0.5) * folds * Math.PI * 2;
    position.setZ(i, (Math.sin(phase) + 0.35 * Math.sin(phase * 2.3 + 1)) * depth);
  }
  geometry.computeVertexNormals();
  return geometry;
}
