// What stands on the table must not hide the cards, seen from the player's
// chair: not the deck, not the piles, and not the cards that lie there.

import { type InstancedMesh, type Mesh, type MeshStandardMaterial, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { deckPose, layoutFor, type LyingPose, pilePose, project, scopaPose, tablePose, type TableLayout, trickPose, trumpPose } from '../cards/layout';
import { SEATS, type TableSnapshot } from '../contract';
import { CARD_H, CARD_W } from '../space';
import type { VenueRecipe } from './kit/VenueScene';
import createOsteria from './osteria';
import createPiazza from './piazza';
import createStudio from './studio';
import createTerrazza from './terrazza';
import type { VenueFactory, VenueOptions } from './Venue';

// Only the recipe is wanted, and of it only what stands on the table; that is not painted
vi.mock('./kit/VenueScene', () => ({ buildVenue: (recipe: VenueRecipe) => recipe }));
vi.mock('./kit/shaderTexture', () => ({ shaderTexture: () => null }));

type Point = [number, number];

const VENUES: Record<string, VenueFactory> = { osteria: createOsteria, piazza: createPiazza, studio: createStudio, terrazza: createTerrazza };
const WINDOWS = [[360, 640], [412, 727], [390, 844], [430, 932], [768, 1024], [820, 1180], [900, 1000], [844, 390], [1280, 720]] as const;

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (from: Point[]) => {
    const line: Point[] = [];
    for (const p of from) {
      while (line.length > 1 && cross(line[line.length - 2], line[line.length - 1], p) <= 0) line.pop();
      line.push(p);
    }
    return line.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** Where the line from `eye` through a point meets the table. */
function onTable([x, y, z]: readonly [number, number, number], at: Vector3): Point {
  const t = y / (y - at.y);
  return [x + (at.x - x) * t, z + (at.z - z) * t];
}

/** How far two convex shapes overlap (separating axes, the first one found will do); not above 0 = there is a gap. */
function overlap(a: Point[], b: Point[]): number {
  let least = Infinity;
  for (const shape of [b, a]) {
    for (let i = 0; i < shape.length && least > 0; i++) {
      const [p, q] = [shape[i], shape[(i + 1) % shape.length]];
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (length < 1e-6) continue;
      const along = (points: Point[]) => points.map(([x, z]) => (x * (q[1] - p[1]) - z * (q[0] - p[0])) / length);
      const [m, n] = [along(a), along(b)];
      least = Math.min(least, Math.max(...m) - Math.min(...n), Math.max(...n) - Math.min(...m));
    }
  }
  return least;
}

function corners({ x, z, yaw, scale }: LyingPose): Point[] {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Point[]).map(([u, v]) => {
    const [a, b] = [(u * CARD_W * scale) / 2, (v * CARD_H * scale) / 2];
    return [x + a * cos + b * sin, z - a * sin + b * cos];
  });
}

/** The part of a shape on the table between the left and the right edge of the window: beyond them a thing may stand as it likes. */
function inWindow(shape: Point[], view: TableLayout['view']): Point[] {
  /** Half the width that the window shows at this z. */
  const half = (z: number) => 0.5 / (project(view, 1, 0, z).x - 0.5);
  return ([1, -1] as const).reduce((rest: Point[], side) => rest.flatMap((p, i) => {
    const q = rest[(i + 1) % rest.length];
    const [a, b] = [p, q].map(([x, z]) => half(z) - side * x);
    const at = a / (a - b);
    const cut: Point = [p[0] + (q[0] - p[0]) * at, p[1] + (q[1] - p[1]) * at];
    return [...(a >= 0 ? [p] : []), ...(a >= 0 !== b >= 0 ? [cut] : [])];
  }), shape);
}

/**
 * Where cards lie: up to ten of them on the table, and those of four scopas.
 * Of a stack the lowest: what stands clear of that one neither goes through
 * the stack nor stands before it.
 */
function cardsOf(layout: TableLayout, game: TableSnapshot['game']): [string, LyingPose][] {
  const stacks = SEATS.flatMap((seat): [string, LyingPose][] => [
    [`deck of ${seat}`, deckPose(layout, seat, 0, false)],
    [`pile of ${seat}`, pilePose(layout, seat, 0, 'cups-1')],
  ]);
  const scopas = SEATS.flatMap((seat) => [0, 1, 2, 3].map((nth): [string, LyingPose] => [`scopa ${nth + 1} of ${seat}`, scopaPose(layout, seat, 0, nth, `cups-${nth + 4}`)]));
  if (game === 'briscola') {
    return [...stacks, ...SEATS.flatMap((seat): [string, LyingPose][] => [
      [`trump of ${seat}`, trumpPose(layout, seat)],
      ...SEATS.map((dealer): [string, LyingPose] => [`trick, ${seat}`, trickPose(layout, seat, false, dealer, 'cups-1')]),
    ])];
  }
  return [...stacks, ...scopas, ...layout.grids.filter(({ rows, cols }) => rows * cols <= 10).flatMap((grid) => (
    Array.from({ length: grid.rows * grid.cols }, (_, i): [string, LyingPose] => {
      const slot = { row: Math.floor(i / grid.cols), col: i % grid.cols };
      return [`${grid.rows} x ${grid.cols}, place ${i + 1}`, tablePose(grid, slot, 'cups-1')];
    })
  ))];
}

/** The things on the table, part by part, as points in the world; their light and what floats in the air do not count. */
async function partsOf(create: VenueFactory): Promise<Vector3[][]> {
  const options = { renderer: { capabilities: { getMaxAnisotropy: () => 1 } }, quality: 'low' } as unknown as VenueOptions;
  const recipe = (await create(options)) as unknown as VenueRecipe;
  const parts: Vector3[][] = [];
  for (const { object } of recipe.props(options)) {
    object.updateMatrixWorld(true);
    object.traverse((child) => {
      const { isMesh, material, geometry } = child as Mesh;
      if (!isMesh || (child as InstancedMesh).isInstancedMesh || !(material as MeshStandardMaterial).isMeshStandardMaterial) return;
      const { position } = geometry.attributes;
      parts.push(Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld)));
    });
  }
  return parts;
}

describe.each(Object.entries(VENUES))('the things on the table (%s)', (_, create) => {
  let parts: Vector3[][];

  beforeAll(async () => {
    parts = await partsOf(create);
    expect(parts.length).toBeGreaterThan(4);
  });

  it.each(WINDOWS)('stand clear of the cards (%i x %i)', (width, height) => {
    const { view } = layoutFor(width / height, 'scopa');
    const hidden = parts.map((points) => hull(points.map((at) => onTable(view.eye, at))));
    for (const game of ['scopa', 'briscola'] as const) {
      for (const [name, pose] of cardsOf(layoutFor(width / height, game), game)) {
        const covered = Math.max(...hidden.map((part) => overlap(part, inWindow(corners(pose), view))));
        expect(covered, `${game}: ${name}`).toBeLessThan(0.05);
      }
    }
  });
});
