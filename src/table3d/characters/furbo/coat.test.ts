import { BufferAttribute, BufferGeometry, ShaderLib, type WebGLRenderer } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SEATED, bodyBones, type BodyPlan } from '../rig/body';
import { RigSkeleton } from '../rig/skeleton';
import { surfaceMaterial } from '../sculpt/materials';
import type { Vec3 } from '../sculpt/sdf';
import { sculpt, type Sculpture } from '../sculpt/sculptor';
import { bodyParts, TAIL, TAIL_BONES } from './body';
import { alongLimb, away, comb, lumps, straight, wearCoat, type Combing } from './coat';
import { hairOf } from './furbo';
import { BROW, EAR, EYE, headParts, JAW } from './head';

const at = (combing: Combing, [x, y, z]: Vec3) => {
  const out = new Float32Array(4);
  combing(x, y, z, out);
  return [...out];
};
const apart = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));

describe('the way the hair runs', () => {
  it('keeps the first three numbers along a hair, and counts its length in the fourth', () => {
    const fromNose = away([0, 0, 1], 0.05, 0.5), down = straight([0, -1, 0], 0.05, 0.4);
    const [a, b] = [at(fromNose, [0.3, 0.4, 0]), at(fromNose, [0.6, 0.8, -1])];
    expect(apart(a.slice(0, 3), b.slice(0, 3))).toBeCloseTo(0, 4);
    expect(b[3]).toBeCloseTo(2 * a[3], 4);
    expect(at(down, [0.2, 1, 0.1]).slice(0, 3)).toEqual(at(down, [0.2, 0.3, 0.1]).slice(0, 3));
    expect(at(down, [0.2, 0.3, 0.1])[3]).toBeGreaterThan(at(down, [0.2, 1, 0.1])[3]);
  });

  it('is the same on both arms', () => {
    const arm = straight([-0.2, -0.17, 0.965], 0.05, 0.3);
    expect(at(arm, [-1.3, 0.4, 1.2])).toEqual(at(arm, [1.3, 0.4, 1.2]));
  });

  it('follows the curve of the tail without a break', () => {
    const tail = alongLimb(TAIL, 7, 0.36);
    let before: number[] | null = null;
    // Up the front of the tail, from the first joint to the last
    for (let t = 0.5; t < TAIL.length - 1.5; t += 0.02) {
      const i = Math.floor(t), [a, b] = [TAIL[i], TAIL[i + 1]];
      const now = at(tail, [0, 1, 2].map((d) => a[d] + (b[d] - a[d]) * (t - i) + (d === 2 ? 0.4 : 0)) as unknown as Vec3);
      if (before) expect(apart(now, before)).toBeLessThan(0.5);
      before = now;
    }
  });
});

describe('comb', () => {
  it('leaves out what is not fur, and asks the bone which way', () => {
    const geometry = new BufferGeometry();
    const row = (...values: number[][]) => values.flat();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3]), 3));
    // Fur, fur of another bone, tweed, a nose
    geometry.setAttribute('surfaceA', new BufferAttribute(new Uint8Array(row([217, 191, 255, 0], [217, 191, 255, 0], [235, 140, 0, 255], [61, 13, 64, 0])), 4, true));
    geometry.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(row([0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0])), 4));
    const along = (which: number): Combing => (_x, _y, _z, out) => void out.fill(12 * which);
    comb(geometry, [along(1), along(2)]);
    const coat = geometry.getAttribute('coat');
    expect([0, 1, 2, 3].map((i) => Number((coat.getX(i) * 48).toFixed(1)))).toEqual([12, 24, 0, 0]);
  });
});

describe('the whole figure', () => {
  const plan: BodyPlan = { ...SEATED, eye: EYE, jaw: JAW, brow: BROW, ear: EAR };
  let figure: Sculpture;
  let skeleton: RigSkeleton;

  beforeAll(async () => {
    skeleton = new RigSkeleton(bodyBones(plan, [
      { name: 'cap', parent: 'head', at: [0, 4, -1] }, ...TAIL_BONES,
    ]));
    figure = await sculpt([...headParts(plan), ...bodyParts(plan)], { skeleton, detail: 0.2 });
    const hair = skeleton.bones.map(({ name }) => hairOf(name));
    Object.values(figure).forEach((geometry) => comb(geometry, hair));
  }, 60_000);

  it('has no streaks: the numbers fit, and do not jump within a triangle', () => {
    for (const geometry of Object.values(figure)) {
      const coat = geometry.getAttribute('coat'), position = geometry.getAttribute('position'), index = geometry.getIndex()!;
      const read = (from: typeof coat, i: number) => [0, 1, 2].map((c) => from.getComponent(i, c));
      let largest = 0, steepest = 0;
      for (let i = 0; i < index.count; i++) {
        const a = index.getX(i), b = index.getX(i % 3 === 2 ? i - 2 : i + 1);
        largest = Math.max(largest, ...read(coat, a).map(Math.abs), Math.abs(coat.getW(a)));
        const steps = apart(read(coat, a), read(coat, b)) * 48;
        // The tip of the tail is a point: there the hairs do meet
        if (steps > 4 && position.getY(a) < 3.2) steepest = Math.max(steepest, steps / apart(read(position, a), read(position, b)));
      }
      expect(largest).toBeGreaterThan(0.2);
      expect(largest).toBeLessThan(0.99);
      expect(steepest).toBeLessThan(120);
    }
  });
});

describe('wearCoat', () => {
  const compiled = (material: ReturnType<typeof surfaceMaterial>) => {
    const { vertexShader, fragmentShader } = ShaderLib.physical;
    const shader = { vertexShader, fragmentShader, uniforms: {} as Record<string, unknown> };
    material.onBeforeCompile(shader as never, {} as WebGLRenderer);
    return shader;
  };
  afterAll(() => void vi.restoreAllMocks());

  it.each(['low', 'high'] as const)('fits the material of all figures (%s), and changes his only', (quality) => {
    const his = surfaceMaterial(quality), another = surfaceMaterial(quality);
    const takeOff = wearCoat(his);
    const { vertexShader, fragmentShader, uniforms } = compiled(his);
    expect(vertexShader).toContain('vCoat = coat;');
    expect(fragmentShader).toContain('+ coatRise;');
    expect(Object.keys(uniforms)).toEqual(expect.arrayContaining(['coatMap', 'coatCream', 'coatDark']));
    expect(his.customProgramCacheKey()).not.toBe(another.customProgramCacheKey());
    expect(compiled(another).fragmentShader).not.toContain('coatMap');
    takeOff();
    his.dispose();
    another.dispose();
  });

  it('draws with lumps that are as often high as low', () => {
    const { data } = lumps().image as unknown as { data: Uint8Array };
    let sum = 0;
    for (let i = 3; i < data.length; i += 4) sum += data[i];
    expect(sum / (data.length / 4)).toBeGreaterThan(122);
    expect(sum / (data.length / 4)).toBeLessThan(133);
  });
});
