// The coppola at the lowest quality. Its seams once were cuts through the
// cloth, and in a coarse mesh they came out as holes: one looked into the cap,
// at the back of its other side.

import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { QUALITY } from '../../stage/quality';
import { compile } from '../sculpt/field';
import { runJob } from '../sculpt/job';
import { toJob } from '../sculpt/sculptor';
import { runAtOnce } from '../sculpt/slices';
import { PLAN } from './furbo';
import { headParts } from './head';

const { detail, trim } = QUALITY.low;
const parts = headParts(PLAN);

function made(name: string, how = { detail, trim }): Mesh {
  const { positions, indices } = runAtOnce(runJob(toJob(parts.find((part) => part.name === name)!, parts, how)));
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)).setIndex(new BufferAttribute(indices, 1));
  return new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
}

describe('the cap at low quality', () => {
  const cap = made('cap'), field = compile(parts.find(({ name }) => name === 'cap')!.shape.node);

  it('has no hole, wherever one looks at it from', () => {
    const middle = new Vector3(0, 1.05, -0.05), from = new Vector3(), at = new Vector3(), ray = new Raycaster();
    let looks = 0;
    for (let turn = 0; turn < 360; turn += 5) for (const [height, side] of [[0.35, 0.9], [0.7, 0.6], [1, 0.3]]) for (const spread of [-0.5, -0.25, 0, 0.25, 0.5]) {
      const angle = (turn * Math.PI) / 180;
      from.set(Math.sin(angle) * side, height, Math.cos(angle) * side).multiplyScalar(5).add(middle);
      at.set(middle.x + spread * Math.cos(angle), middle.y, middle.z - spread * Math.sin(angle));
      ray.set(from, at.sub(from).normalize());
      // Where the look meets the true form
      let way = 0;
      for (let step = 0; step < 200 && way < 8; step++) {
        const gap = field.at(ray.ray.origin.x + ray.ray.direction.x * way, ray.ray.origin.y + ray.ray.direction.y * way, ray.ray.origin.z + ray.ray.direction.z * way);
        if (gap < 0.002) break;
        way += gap * 0.7;
      }
      // Past its rim, or along it
      const { x, y, z } = ray.ray.at(way + 0.12, new Vector3());
      if (way >= 8 || field.at(x, y, z) > -0.02) continue;
      looks++;
      const [hit] = ray.intersectObject(cap);
      expect(hit, `turn ${turn}, height ${height}, spread ${spread}`).toBeDefined();
      expect(Math.abs(hit.distance - way)).toBeLessThan(0.06);
    }
    expect(looks).toBeGreaterThan(500);
  });

  it('leaves the ears free', () => {
    const at = new Vector3();
    for (const name of ['ears', 'earHair']) {
      const points = made(name).geometry.getAttribute('position');
      let nearest = Infinity;
      for (let i = 0; i < points.count; i++) {
        at.fromBufferAttribute(points, i);
        nearest = Math.min(nearest, field.at(at.x, at.y, at.z));
      }
      expect(nearest, name).toBeGreaterThan(0);
    }
  });

  it('has a peak with a smooth rim', () => {
    // As wide as the fine one, all along its edge
    const spans = [made('peak'), made('peak', { detail: 1, trim: null } as never)].map((peak) => {
      const box = new BufferGeometry().copy(peak.geometry);
      box.computeBoundingBox();
      return box.boundingBox!.getSize(new Vector3());
    });
    expect(spans[0].distanceTo(spans[1])).toBeLessThan(0.02);
  });
});
