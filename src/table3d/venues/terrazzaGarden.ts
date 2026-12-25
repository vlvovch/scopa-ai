// What grows on the terrace: lemon branches hanging from the pergola, a
// potted lemon tree, and the bougainvillea on the left pillar.

import { CatmullRomCurve3, Color, Matrix4, TubeGeometry, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { bractGeometry, leafGeometry, lemonGeometry } from './kit/foliage';
import { between, pick } from './kit/random';
import { unitBall } from './kit/setPieces';
import type { Kit } from './terrazzaCoast';
import type { Vec3 } from './terrazzaView';

const LEAF_GREENS = [0x4f7a35, 0x3e6a30, 0x5f8a3c, 0x35602f, 0x7a9a48];
const LEMONS = [0xf6c61c, 0xf4be18, 0xf2cc34, 0xe6c83c];
const HYDRANGEAS = [0x7f9cf0, 0x9a98f0, 0xb8a4ec, 0x6f8ee8, 0xa8c0f8];
const BRACTS = [0xe0368a, 0xcf2a7c, 0xf0569c, 0xc82a92, 0xf47ab0];

export class Garden {
  private readonly leaf: BufferGeometry = leafGeometry({ half: 0.23, droop: 0.22, fold: 0.35, steps: 6 });
  private readonly lemon: BufferGeometry = lemonGeometry(16, 2);
  private readonly bract: BufferGeometry = bractGeometry();
  private readonly glossy: MeshStandardMaterial;
  private readonly rind: MeshStandardMaterial;

  constructor(private readonly kit: Kit) {
    const { materials } = kit;
    this.glossy = materials.matte(0.42);
    this.rind = materials.standard({ roughness: 0.38 });
  }

  dispose(): void {
    this.leaf.dispose();
    this.lemon.dispose();
    this.bract.dispose();
  }

  /** Puts a shape at `at` with its +x along `along` and its +y as far up as that allows. */
  private put(shape: BufferGeometry, material: MeshStandardMaterial, at: Vector3, along: Vector3, scale: number, tint: number, roll = 0): void {
    const x = along.clone().normalize();
    const z = new Vector3().crossVectors(x, new Vector3(0, 1, 0));
    if (z.lengthSq() < 1e-4) z.set(0, 0, 1);
    z.normalize().applyAxisAngle(x, roll);
    const y = new Vector3().crossVectors(z, x);
    this.kit.build.origin.copy(new Matrix4().makeBasis(x, y, z)).setPosition(at);
    this.kit.build.add('near', material, shape, { scale, tint });
    this.kit.build.origin.identity();
  }

  /** A twig through the given points, with leaves all along it and lemons at the given fractions of its length. */
  twig(points: readonly Vec3[], lemons: readonly number[], options: { leaf?: number; spacing?: number; bare?: number } = {}): void {
    const { leaf = 0.115, spacing = 0.026, bare = 0 } = options;
    const { build, random, matte } = this.kit;
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    const length = path.getLength();
    const wood = new TubeGeometry(path, 14, 0.0065, 5);
    build.add('near', matte, wood, { tint: 0x5a4a34 });
    wood.dispose();
    const at = new Vector3();
    const along = new Vector3();
    const out = new Vector3();
    const count = Math.round((length * (1 - bare)) / spacing);
    for (let i = 0; i < count; i++) {
      const t = bare + (1 - bare) * ((i + 0.5) / count);
      path.getPointAt(t, at);
      path.getTangentAt(t, along);
      // leaves stand around the twig a golden angle apart, lean towards its tip and hang a little
      const a = i * 2.39996 + between(random, -0.4, 0.4);
      out.set(Math.cos(a), Math.sin(a) * 0.7, Math.sin(a + 0.8)).addScaledVector(along, 0.75);
      out.y -= 0.3;
      this.put(this.leaf, this.glossy, at, out, leaf * between(random, 0.75, 1.2), pick(random, LEAF_GREENS), between(random, -0.5, 0.5));
    }
    for (const t of lemons) {
      path.getPointAt(t, at);
      at.x += between(random, -0.02, 0.02);
      at.z += 0.035;
      this.fruit(at, between(random, 0.092, 0.108));
      for (let k = 0; k < 4; k++) {
        out.set(Math.cos(k * 1.6 + t * 9), -0.35, Math.sin(k * 1.6 + t * 9));
        this.put(this.leaf, this.glossy, at, out, leaf, pick(random, LEAF_GREENS));
      }
    }
  }

  private fruit(at: Vector3, size: number): void {
    const { build, random } = this.kit;
    build.add('near', this.rind, this.lemon, {
      at: [at.x, at.y - 0.012, at.z],
      turn: [between(random, -0.25, 0.25), between(random, 0, 6), between(random, -0.3, 0.3)],
      scale: size,
      tint: pick(random, LEMONS),
    });
  }

  /** A clipped little tree: leaves on the shell of a slightly squashed ball, fruit among them. */
  crown(centre: Vec3, radius: number, leaves: number, lemons: number): void {
    const { random } = this.kit;
    const at = new Vector3();
    const out = new Vector3();
    for (let i = 0; i < leaves; i++) {
      const y = 1 - ((i + 0.5) / leaves) * 1.9;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996;
      const lump = 1 + 0.13 * Math.sin(a * 3 + y * 5) - (i % 3) * 0.09;
      at.set(Math.cos(a) * r, y * 0.9, Math.sin(a) * r).multiplyScalar(radius * lump);
      out.copy(at).normalize();
      out.y += between(random, -0.75, 0.25);
      out.x += between(random, -0.5, 0.5);
      at.add(new Vector3(...centre));
      this.put(this.leaf, this.glossy, at, out, between(random, 0.1, 0.15), pick(random, LEAF_GREENS), between(random, -0.6, 0.6));
    }
    for (let i = 0; i < lemons; i++) {
      // only where the viewer can see them
      const a = -0.6 + ((i * 0.618 + 0.2) % 1) * 2.6;
      const y = 0.62 - (i / (lemons - 1)) * 1.25;
      const r = Math.sqrt(1 - y * y) * 1.02;
      at.set(centre[0] + Math.cos(a) * r * radius, centre[1] + y * radius, centre[2] + Math.sin(a) * r * radius);
      this.fruit(at, between(random, 0.095, 0.112));
    }
  }

  /** A round bush with big blue and lilac flower heads. */
  hydrangea(centre: Vec3, size: number): void {
    const { random, build, matte } = this.kit;
    build.add('near', matte, unitBall(), { at: centre, scale: [size * 0.85, size * 0.6, size * 0.6], tint: 0x16281e });
    const at = new Vector3();
    const out = new Vector3();
    const head = new Vector3();
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996;
      const y = 1 - (i / 25) * 1.1;
      out.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      at.set(...centre).addScaledVector(out, size * 0.7);
      this.put(this.leaf, this.glossy, at, out, size * between(random, 0.5, 0.75), pick(random, LEAF_GREENS), between(random, -0.6, 0.6));
    }
    for (let k = 0; k < 6; k++) {
      // the heads stand on the side towards the viewer
      const a = 0.25 + (k / 5) * 2.65;
      const y = 0.35 + 0.35 * Math.sin(k * 2.4);
      head.set(Math.cos(a) * 0.85, y, Math.sin(a) * 0.6).multiplyScalar(size).add(at.set(...centre));
      const color = pick(random, HYDRANGEAS);
      for (let i = 0; i < 20; i++) {
        const up = 1 - (i / 19) * 1.5;
        const r = Math.sqrt(Math.max(0, 1 - up * up));
        out.set(Math.cos(i * 2.39996) * r, up, Math.sin(i * 2.39996) * r);
        at.copy(head).addScaledVector(out, size * 0.3);
        this.put(this.bract, matte, at, out, size * 0.3, color, i);
      }
    }
  }

  /** Bougainvillea along a line: a cloud of flowers, thicker where `width` says so, with some green showing through. */
  bougainvillea(points: readonly Vec3[], width: (t: number) => number, count: number): void {
    const { random, build, matte } = this.kit;
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    const vine = new TubeGeometry(path, 24, 0.02, 6);
    build.add('near', matte, vine, { tint: 0x5c4838 });
    vine.dispose();
    const at = new Vector3();
    const out = new Vector3();
    const shade = new Color();
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      path.getPointAt(t, at);
      const spread = width(t);
      // clusters: the same corner of the cloud is picked several times in a row
      const cluster = Math.floor(i / 5);
      const a = cluster * 2.39996;
      const ring = Math.sqrt(((cluster * 0.618) % 1) * 0.9 + 0.1);
      out.set(Math.cos(a) * ring, Math.sin(a) * ring * 0.8, 0.35 + 0.6 * (1 - ring));
      at.addScaledVector(out, spread);
      at.x += between(random, -0.05, 0.05);
      at.y += between(random, -0.05, 0.05);
      out.x += between(random, -0.8, 0.8);
      out.y += between(random, -0.9, 0.4);
      if (i % 4 === 3) {
        this.put(this.leaf, this.glossy, at, out, between(random, 0.07, 0.1), pick(random, LEAF_GREENS), between(random, -1, 1));
      } else {
        // flowers deep in the cloud lie in its shade
        shade.set(pick(random, BRACTS)).multiplyScalar(0.42 + 0.7 * Math.max(0, 1.1 * ring * Math.max(0.35, Math.sin(a) * 0.6 + 0.5)));
        this.put(this.bract, matte, at, out, between(random, 0.07, 0.1), shade.getHex(), between(random, 0, 6));
      }
    }
  }
}
