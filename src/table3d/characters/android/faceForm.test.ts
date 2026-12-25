import { describe, expect, it } from 'vitest';
import { compile } from '../sculpt/field';
import { SurfaceProbe } from '../sculpt/place';
import { EYE, faceSolid, headForm, MOUTH_Y, type FaceShape } from './faceForm';

const FACES: Record<string, FaceShape> = {
  average: {},
  'narrow and sharp': { width: 0.93, jaw: 0.88, cheekbones: 1.8, nose: { out: 1.2, width: 0.8 } },
  'broad and soft': { width: 1.08, jaw: 1.15, cheeks: 1, nose: { out: 0.8, width: 1.25, tip: 0.03 }, lips: { upper: 1.3, lower: 1.3 } },
};

describe.each(Object.entries(FACES))('the %s face', (_, face) => {
  const probe = new SurfaceProbe(faceSolid(face));
  const front = (y: number) => probe.hit([0, y, 2], [0, 0, -1]).at[2];

  it('has a profile: the nose stands out most, then the lips, with hollows between', () => {
    const nose = front(-0.22), hollow = front(-0.41), lips = front(MOUTH_Y + 0.05), root = front(0.2);
    expect(nose).toBeGreaterThan(lips);
    expect(nose).toBeGreaterThan(root + 0.08);
    expect(lips).toBeGreaterThan(hollow);
  });

  it('is the same left and right', () => {
    for (const [x, y] of [[0.3, 0.3], [0.45, -0.2], [0.2, -0.7]]) {
      expect(probe.hit([x, y, 2], [0, 0, -1]).at[2]).toBeCloseTo(probe.hit([-x, y, 2], [0, 0, -1]).at[2], 3);
    }
  });

  it('covers the eyeballs', () => {
    const head = compile(headForm(face).node);
    expect(head.at(EYE.at[0], EYE.at[1], EYE.at[2])).toBeLessThan(-0.1);
  });
});
