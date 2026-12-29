// One playing card as a mesh: rounded corners, two faces and the white core
// between them, with enough rows and columns to bend in the vertex shader.

import { BufferAttribute, BufferGeometry } from 'three';
import { CARD_CORNER, CARD_H, CARD_T, CARD_W } from '../space';

/** Values of the `part` attribute. */
export const PART = { front: 0, back: 1, edge: 2 } as const;

export interface CardSteps {
  corner: number;
  length: number;
  width: number;
}

const FINE: CardSteps = { corner: 6, length: 8, width: 4 };
/** Where triangles are saved (`trim` in stage/quality.ts). It bends along its length only. */
export const COARSE: CardSteps = { corner: 4, length: 6, width: 1 };

/** `rim`: with the edge between the two faces; its shadow does without. */
export function createCardGeometry(steps = FINE, rim = true): BufferGeometry {
  const { corner: CORNER_STEPS, length: LENGTH_STEPS, width: WIDTH_STEPS } = steps;
  const halfW = CARD_W / 2;
  const halfH = CARD_H / 2;
  const halfT = CARD_T / 2;
  const straight = halfH - CARD_CORNER;

  // From bottom to top: the height of each row and half its width
  const rows: Array<{ y: number; half: number }> = [];
  for (let i = 0; i <= CORNER_STEPS; i++) {
    const a = ((1 - i / CORNER_STEPS) * Math.PI) / 2;
    rows.push({ y: -straight - Math.sin(a) * CARD_CORNER, half: halfW - CARD_CORNER + Math.cos(a) * CARD_CORNER });
  }
  for (let i = 1; i < LENGTH_STEPS; i++) rows.push({ y: -straight + (i / LENGTH_STEPS) * 2 * straight, half: halfW });
  for (let i = CORNER_STEPS; i >= 0; i--) rows.push({ y: -rows[i].y, half: rows[i].half });

  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const part: number[] = [];
  const index: number[] = [];
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, p: number) => {
    position.push(x, y, z);
    normal.push(nx, ny, nz);
    uv.push(x / CARD_W + 0.5, y / CARD_H + 0.5);
    part.push(p);
    return part.length - 1;
  };

  for (const side of [1, -1]) {
    const start = part.length;
    const across = WIDTH_STEPS + 1;
    for (const { y, half } of rows) {
      for (let c = 0; c < across; c++) {
        vertex(((c / WIDTH_STEPS) * 2 - 1) * half, y, side * halfT, 0, 0, side, side > 0 ? PART.front : PART.back);
      }
    }
    for (let r = 0; r < rows.length - 1; r++) {
      for (let c = 0; c < WIDTH_STEPS; c++) {
        const a = start + r * across + c;
        const b = a + across;
        if (side > 0) index.push(a, a + 1, b + 1, a, b + 1, b);
        else index.push(a, b + 1, a + 1, a, b, b + 1);
      }
    }
  }

  // The rim, counterclockwise as seen from the front
  const outline = [
    ...rows.map(({ y, half }) => ({ x: half, y })),
    ...[...rows].reverse().map(({ y, half }) => ({ x: -half, y })),
  ];
  const start = part.length;
  if (rim) outline.forEach(({ x, y }, i) => {
    const before = outline[(i + outline.length - 1) % outline.length];
    const after = outline[(i + 1) % outline.length];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy);
    vertex(x, y, halfT, dy / length, -dx / length, 0, PART.edge);
    vertex(x, y, -halfT, dy / length, -dx / length, 0, PART.edge);
  });
  for (let i = 0; rim && i < outline.length; i++) {
    const a = start + i * 2;
    const b = start + ((i + 1) % outline.length) * 2;
    index.push(a, a + 1, b + 1, a, b + 1, b);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('part', new BufferAttribute(new Float32Array(part), 1));
  geometry.setIndex(index);
  return geometry;
}
