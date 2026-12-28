import { describe, expect, it } from 'vitest';
import { CARD_H, CARD_W } from '../space';
import { COARSE, createCardGeometry, PART } from './cardGeometry';

describe('a card', () => {
  const fine = createCardGeometry(), coarse = createCardGeometry(COARSE), shadow = createCardGeometry(COARSE, false);
  const triangles = (geometry: typeof fine) => geometry.getIndex()!.count / 3;

  it('has far fewer triangles at the lowest quality, and its shadow fewer still: there are forty', () => {
    expect(triangles(coarse)).toBeLessThan(triangles(fine) * 0.4);
    expect(triangles(shadow)).toBeLessThan(triangles(coarse) * 0.75);
    expect(Array.from(shadow.getAttribute('part').array)).not.toContain(PART.edge);
  });

  it('is as large, and still bends along its length', () => {
    for (const geometry of [fine, coarse, shadow]) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      expect(max.x - min.x).toBeCloseTo(CARD_W, 5);
      expect(max.y - min.y).toBeCloseTo(CARD_H, 5);
      const rows = new Set(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => geometry.getAttribute('position').getY(i).toFixed(3)));
      expect(rows.size).toBeGreaterThan(7);
    }
  });
});
