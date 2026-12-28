import { describe, expect, it } from 'vitest';
import { boundsOf, compile } from './field';
import { meshField, type SurfaceMesh } from './mesher';
import { blend, box, ellipsoid, limb, loft, sphere, type Shape } from './sdf';
import { runJob, type SculptJob } from './job';
import { simplify } from './simplify';
import { computeWeights } from './skin';
import { runAtOnce } from './slices';

function mesh(shape: Shape, cell: number): SurfaceMesh {
  return runAtOnce(meshField(compile(shape.node), boundsOf(shape.node), { cell, occlusionReach: 0.3 }));
}

/** Directed edges that have no partner running the other way. */
function openEdges(indices: Uint32Array): number {
  const edges = new Map<string, number>();
  for (let i = 0; i < indices.length; i += 3) {
    for (let e = 0; e < 3; e++) {
      const a = indices[i + e], b = indices[i + ((e + 1) % 3)];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
    }
  }
  return [...edges.values()].filter((n) => n !== 0).length;
}

function volume({ positions: p, indices }: Pick<SurfaceMesh, 'positions' | 'indices'>): number {
  let sum = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    sum += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
      + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return sum / 6;
}

describe('meshField', () => {
  it('turns a ball into a closed surface facing outwards', () => {
    const ball = mesh(sphere(1), 0.12);
    expect(openEdges(ball.indices)).toBe(0);
    expect(volume(ball)).toBeCloseTo((4 / 3) * Math.PI, 1);
    for (let i = 0; i < ball.positions.length; i += 3) {
      const [x, y, z] = ball.positions.subarray(i, i + 3);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 2);
      expect(x * ball.normals[i] + y * ball.normals[i + 1] + z * ball.normals[i + 2]).toBeGreaterThan(0.99);
    }
  });

  it('closes blended, carved, mirrored and furry forms', () => {
    const form = blend(0.2, ellipsoid(1, 0.7, 0.8), limb([0.5, 0.2, 0], [1.4, 0.8, 0.1], 0.3, 0.15).mirrored())
      .cut(0.05, box(0.2, 0.2, 2).at(0, 0.6, 0))
      .fur({ amount: 0.04, width: 0.2, length: 0.4, from: [0, 0, 2] });
    const result = mesh(form, 0.06);
    expect(result.indices.length).toBeGreaterThan(3000);
    expect(openEdges(result.indices)).toBe(0);
  });

  it('raises steep strokes out of a loft without tearing it', () => {
    const egg = loft(1, [[-0.9, 0.3, 0.3, -0.3, 0], [0, 0.8, 0.9, -0.9, 0], [0.9, 0.4, 0.4, -0.4, 0]], 2.2);
    const nose = egg.swell({ path: [[0, 0.3, 0, 0.2, 0], [0, 0, 0, 0.16, 1]], push: 0.3, flat: true });
    const front = (result: SurfaceMesh) => Math.max(...result.positions.filter((_, i) => i % 3 === 2));
    const before = mesh(egg, 0.05), after = mesh(nose, 0.05);
    expect(openEdges(after.indices)).toBe(0);
    expect(front(before)).toBeCloseTo(0.9, 1);
    expect(front(after) - front(before)).toBeGreaterThan(0.24);
  });

  it('shades creases more than open places', () => {
    const { positions, occlusion } = mesh(blend(0, sphere(0.6).at(-0.55, 0, 0), sphere(0.6).at(0.55, 0, 0)), 0.06);
    const at = (x: number) => {
      let best = 0;
      for (let i = 1; i < occlusion.length; i++) {
        if (Math.abs(positions[i * 3] - x) < Math.abs(positions[best * 3] - x)) best = i;
      }
      return occlusion[best];
    };
    expect(at(0)).toBeLessThan(at(1.15) - 0.15);
  });
});

describe('computeWeights', () => {
  const segments = [
    { bone: 0, a: [0, 0, 0], b: [0, 1, 0], r: 0.3 },
    { bone: 2, a: [0, 1, 0], b: [0, 2, 0], r: 0.3 },
  ] as const;
  const { positions } = mesh(limb([0, 0, 0], [0, 2, 0], 0.3), 0.08);
  const share = (weights: ReturnType<typeof computeWeights>, n: number, bone: number) => {
    let sum = 0;
    for (let i = n * 4; i < n * 4 + 4; i++) if (weights.index[i] === bone) sum += weights.weight[i];
    return sum;
  };

  it('adds up to one, and follows the nearer bone', () => {
    const weights = computeWeights(positions, { segments: segments.map((s) => ({ ...s, a: [...s.a], b: [...s.b] })), sharpness: 4, paint: [] });
    for (let n = 0; n < positions.length / 3; n++) {
      const total = weights.weight.subarray(n * 4, n * 4 + 4).reduce((a, b) => a + b, 0);
      expect(total).toBeCloseTo(1, 4);
      if (positions[n * 3 + 1] < 0.4) expect(share(weights, n, 0)).toBeGreaterThan(0.8);
      if (positions[n * 3 + 1] > 1.6) expect(share(weights, n, 2)).toBeGreaterThan(0.8);
    }
  });

  it('hands painted regions to their bone', () => {
    const weights = computeWeights(positions, {
      segments: segments.map((s) => ({ ...s, a: [...s.a], b: [...s.b] })), sharpness: 4,
      paint: [{ bone: 1, mask: box(1, 0.3, 1).at(0, 2.2, 0).node, soft: 0.02 }],
    });
    for (let n = 0; n < positions.length / 3; n++) {
      if (positions[n * 3 + 1] > 2) expect(share(weights, n, 1)).toBeGreaterThan(0.95);
      if (positions[n * 3 + 1] < 1.8) expect(share(weights, n, 1)).toBeLessThan(0.05);
    }
  });
});

describe('simplify', () => {
  // A head with an eye socket and a coloured spot, whose jaw can open
  const spot = sphere(0.3).at(0.9, 0, 0).skin({ color: 0xff0000 });
  const shape = blend(0.1, sphere(1).skin({ color: 0xffffff }), spot).cut(0.05, sphere(0.35).at(0, 0.3, 1));
  const job: SculptJob = {
    node: shape.node, cell: 0.07, occlusionReach: 0.3, occluder: null, trim: null, morphs: [],
    binding: { segments: [{ bone: 0, a: [0, -1, 0], b: [0, 0, 0], r: 1 }, { bone: 1, a: [0, 0, 0], b: [0, 1, 0], r: 1 }], sharpness: 4, paint: [] },
  };
  const whole = runAtOnce(runJob(job));
  const trim = { error: 0.006, shadow: 0.012 };
  const less = runAtOnce(simplify(whole, trim));
  const redness = ({ colors }: typeof whole, v: number) => colors[v * 4] - colors[v * 4 + 1];

  it('leaves the same form closed, with fewer triangles, and fewer still for its shadow', () => {
    expect(less.indices.length).toBeLessThan(whole.indices.length * 0.6);
    expect(less.shadow!.indices.length).toBeLessThan(less.indices.length * 0.6);
    for (const { positions, indices } of [less, less.shadow!]) {
      expect(openEdges(indices)).toBe(0);
      expect(volume({ positions, indices }) / volume(whole)).toBeCloseTo(1, 1);
    }
    // No point is there that no triangle uses, for the chip would work on it all the same
    expect(new Set(less.indices).size).toBe(less.positions.length / 3);
    expect(new Set(less.shadow!.indices).size).toBe(less.shadow!.positions.length / 3);
  });

  it('keeps to points of the original, with their colours and bones', () => {
    const there = new Map<string, number>();
    const key = (p: Float32Array, v: number) => p.slice(v * 3, v * 3 + 3).join();
    for (let v = 0; v < whole.positions.length / 3; v++) there.set(key(whole.positions, v), v);
    let red = 0;
    for (let v = 0; v < less.positions.length / 3; v++) {
      const from = there.get(key(less.positions, v))!;
      expect(from).toBeDefined();
      expect(less.colors.slice(v * 4, v * 4 + 4)).toEqual(whole.colors.slice(from * 4, from * 4 + 4));
      expect(less.skinWeight!.slice(v * 4, v * 4 + 4)).toEqual(whole.skinWeight!.slice(from * 4, from * 4 + 4));
      if (redness(less, v) > 0) red++;
    }
    expect(red).toBeGreaterThan(10);
  });

  it('spares the edge of a colour, where a flat cheek may lose points', () => {
    const rim = ({ positions: p }: typeof whole) => {
      let edge = 0, cheek = 0;
      for (let v = 0; v < p.length / 3; v++) {
        const [x, y, z] = p.slice(v * 3, v * 3 + 3);
        if (x > 0.75) edge++;
        if (x < -0.75 && Math.abs(y) < 0.7 && Math.abs(z) < 0.7) cheek++;
      }
      return edge / cheek;
    };
    expect(rim(less)).toBeGreaterThan(rim(whole) * 1.3);
  });

  it('leaves a part that is drawn on as it is, and only its shadow simpler', () => {
    const drawn = runAtOnce(simplify(whole, { ...trim, error: 0 }));
    expect(drawn.indices.length).toBe(whole.indices.length);
    expect(drawn.shadow!.indices.length).toBeLessThan(whole.indices.length * 0.6);
  });
});
