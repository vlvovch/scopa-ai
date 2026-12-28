import { Euler, Group, Matrix4, ShaderChunk, SkinnedMesh, Skeleton, Vector3, type BufferGeometry, type Data3DTexture, type WebGLRenderer } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { bodyBones } from '../rig/body';
import { QUALITY } from '../../stage/quality';
import { RigSkeleton } from '../rig/skeleton';
import { sculpt, type Sculpture } from '../sculpt/sculptor';
import { limb } from '../sculpt/sdf';
import type { Combing } from './coat';
import { hairOf, lengthFor, PLAN } from './furbo';
import { TAIL_BONES, bodyParts } from './body';
import { BROW, EAR, EYE, headParts } from './head';
import { fins, growPelt, hairs, LAYERS, LONGEST, pelt, peltMaterial } from './pelt';

let skeleton: RigSkeleton;
let names: string[];
let figure: Sculpture;
const combs = () => names.map(hairOf);
const row = (geometry: BufferGeometry, name: string, i: number) => {
  const from = geometry.getAttribute(name);
  return Array.from({ length: from.itemSize }, (_, c) => from.getComponent(i, c));
};

beforeAll(async () => {
  skeleton = new RigSkeleton(bodyBones(PLAN, [{ name: 'cap', parent: 'head', at: [0, 4, -1] }, ...TAIL_BONES]));
  names = skeleton.bones.map(({ name }) => name);
  figure = await sculpt([...headParts(PLAN), ...bodyParts(PLAN)], { skeleton, detail: 0.3 });
}, 60_000);

describe('how long the hair is', () => {
  const long = (bone: string, [x, y, z]: readonly number[], felt = 1, open = 1) => lengthFor(names)(x, y, z, names.indexOf(bone), felt, open);
  const head = ([x, y, z]: readonly number[]) => [x + PLAN.head[0], y + PLAN.head[1], z + PLAN.head[2]];

  it('is long on cheeks, chest and tail, and velvet on the muzzle', () => {
    expect(long('head', head([1.2, -0.3, 0]))).toBeGreaterThan(0.08);
    expect(long('neck', [0, 2.5, 0.4])).toBeGreaterThan(0.08);
    expect(long('tail2', [-2.2, 1.4, -1])).toBeGreaterThan(0.08);
    const muzzle = long('head', head([0.2, 0, 1.2]));
    expect(muzzle).toBeGreaterThan(0.015);
    expect(muzzle).toBeLessThan(0.05);
  });

  it('is none on lids, lips, the rims of the eyes, the paws, and where the cap sits', () => {
    // Less than 0: not even points for it
    expect(long('lidUpL', head(EYE.at))).toBeLessThan(0);
    expect(long('head', head([0.1, -0.45, 1.35]), 0.2)).toBe(0);
    expect(long('head', head([EYE.at[0], EYE.at[1] - 0.2, EYE.at[2] + 0.33]))).toBe(0);
    expect(long('handL', [1, 0.6, 1.5])).toBeLessThan(0);
    expect(long(names.find((name) => /^RT/.test(name))!, [-1, 0.6, 1.5])).toBeLessThan(0);
    expect(long('head', head([0, 1, 0]), 1, 0.05)).toBe(0);
  });

  it('is none at the thin end of the brows, and the skin around them has velvet that does not cover them', () => {
    expect(long('browL', head(BROW))).toBeGreaterThan(0.03);
    expect(long('browL', head([BROW[0] + 0.32, BROW[1], BROW[2] - 0.15]))).toBe(0);
    const [least, most] = [0.004, 0.03];
    expect(long('head', head(BROW))).toBeGreaterThan(least);
    expect(long('head', head(BROW))).toBeLessThan(most);
    // Below the eye and at the temple: bare, it looked like clay there
    for (const at of [[EYE.at[0], EYE.at[1] - 0.55, EYE.at[2]], [EYE.at[0] + 0.5, EYE.at[1], EYE.at[2] - 0.3]]) expect(long('head', head(at), 1, 0.1)).toBeGreaterThan(least);
  });

  it('is longer in his ears than on their backs', () => {
    const [x, y, z] = EAR.base, turn = new Euler(...(EAR.turn.map((deg) => (deg * Math.PI) / 180) as [number, number, number]));
    const inEar = (side: number) => new Vector3(0.02, 0.35, 0.08 * side).applyEuler(turn).add(new Vector3(x, y, z)).toArray();
    expect(long('earL', head(inEar(1)))).toBeGreaterThan(0.08);
    expect(long('earL', head(inEar(-1)))).toBeCloseTo(0.05, 3);
    expect(long('earR', head([-inEar(1)[0], inEar(1)[1], inEar(1)[2]]))).toBeGreaterThan(0.08);
  });

  it('leaves the forehead free under the cap', () => {
    expect(long('head', head([0, BROW[1] + 0.05, 0.6]))).toBeLessThan(0.08);
  });
});

describe('the pelt', () => {
  let hair: BufferGeometry;
  beforeAll(async () => void (hair = await pelt(figure.head, combs(), lengthFor(names))));

  it('has far fewer points than the sculpture, and only triangles with hair', () => {
    const index = hair.getIndex()!, points = hair.getAttribute('position').count;
    expect(points).toBeLessThan(figure.head.getAttribute('position').count * 0.7);
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((c) => index.getX(i + c));
      expect(Math.max(...corners)).toBeLessThan(points);
      expect(Math.max(...corners.map((c) => row(hair, 'hair', c)[3]))).toBeGreaterThan(0);
    }
  });

  it('is combed along the skin, and moves with the bones and the face like the sculpture', () => {
    let longest = 0;
    for (let i = 0; i < hair.getAttribute('position').count; i++) {
      const normal = new Vector3(...row(hair, 'normal', i)), [x, y, z, length] = row(hair, 'hair', i);
      expect(normal.length()).toBeCloseTo(1, 4);
      expect(normal.dot(new Vector3(x, y, z))).toBeCloseTo(0, 4);
      expect(Math.hypot(x, y, z)).toBeLessThan(1.001);
      expect(row(hair, 'skinWeight', i).reduce((sum, w) => sum + w)).toBeCloseTo(1, 4);
      longest = Math.max(longest, length);
    }
    expect(longest).toBeGreaterThan(0.12);
    expect(longest).toBeLessThan(LONGEST * 1.35);
    const faces = (of: BufferGeometry) => of.morphAttributes.position!;
    const morphs = (of: BufferGeometry) => faces(of).map(({ name }) => name);
    expect(morphs(hair)).toEqual(morphs(figure.head));
    expect(hair.morphTargetsRelative).toBe(true);
    const reach = (of: BufferGeometry) => faces(of).map(({ array }) => (array as Float32Array).reduce((most, v) => Math.max(most, Math.abs(v)), 0));
    reach(figure.head).forEach((most, i) => expect(reach(hair)[i]).toBeGreaterThan(most * 0.6));
  });

  it('lies on the sculpture and not below it, which would show in patches where that is round and thin', async () => {
    const radius = 0.06;
    const { body: twig } = await sculpt([{ name: 'twig', shape: limb([0, 0, 0], [0, 1, 0], radius, radius), cell: 0.02, bones: 'head' }], { skeleton });
    const around = (await pelt(twig, combs(), () => 0.05)).getAttribute('position');
    const widths = Array.from({ length: around.count }, (_, i) => i).filter((i) => around.getY(i) > 0.1 && around.getY(i) < 0.9).map((i) => Math.hypot(around.getX(i), around.getZ(i)));
    expect(widths.length).toBeGreaterThan(50);
    expect(Math.min(...widths)).toBeGreaterThan(radius * 0.98);
    expect(Math.max(...widths)).toBeLessThan(radius * 1.15);
  });

  it('keeps the brows apart from the skin they lie on', async () => {
    const own: Combing = (x, y, z, out) => hairOf('head')(x, y, z, out);
    const combing = names.map((name) => (name.startsWith('brow') ? own : hairOf(name)));
    const apart = await pelt(figure.head, combing, lengthFor(names));
    const brows = (of: BufferGeometry) => Array.from({ length: of.getAttribute('position').count }, (_, i) => names[of.getAttribute('skinIndex').getX(i)]).filter((name) => name.startsWith('brow')).length;
    expect(apart.getAttribute('position').count).toBeGreaterThan(hair.getAttribute('position').count);
    expect(brows(apart)).toBeGreaterThanOrEqual(brows(hair));
  });

  it('tells each point the longest hair of its triangles, so that no layer is left out that one of them has', () => {
    const index = hair.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((c) => index.getX(i + c));
      const longest = Math.min(1, Math.max(...corners.map((c) => row(hair, 'hair', c)[3])) / LONGEST);
      for (const c of corners) expect(row(hair, 'mark', c)[2]).toBeGreaterThanOrEqual(longest - 1e-6);
    }
  });

  it('has fins on the edges of the long hair, from the roots to the tips', () => {
    const upright = fins(hair), index = upright.getIndex()!, count = upright.getAttribute('position').count / 2;
    expect(index.count).toBeGreaterThan(1000);
    expect(upright.morphAttributes.position).toHaveLength(hair.morphAttributes.position!.length);
    for (let i = 0; i < count; i += 7) {
      expect(row(upright, 'hair', i)[3]).toBeGreaterThan(0.06);
      expect(row(upright, 'root', i)).toEqual(row(upright, 'root', i + count));
      expect([row(upright, 'mark', i)[1], row(upright, 'mark', i + count)[1]]).toEqual([expect.closeTo(0.5, 1), 1]);
    }
    for (let i = 0; i < index.count; i++) expect(index.getX(i)).toBeLessThan(2 * count);
  });
});

describe('the hairs', () => {
  it('get fewer towards the tips, and one can see between them', async () => {
    const { data } = (await hairs()).image as unknown as { data: Uint8Array };
    const share = (height: number) => data.reduce((sum, v, i) => sum + (i % 2 === 0 && v > 255 * height ? 1 : 0), 0) / (data.length / 2);
    const [low, middle, high] = [0.13, 0.45, 0.8].map(share);
    expect(low).toBeGreaterThan(0.8);
    expect(middle).toBeLessThan(0.65);
    expect(middle).toBeGreaterThan(0.2);
    expect(high).toBeLessThan(0.12);
    expect(high).toBeGreaterThan(0.005);
  });
});

describe('its material', () => {
  const shader = () => {
    const made = { vertexShader: '', fragmentShader: '', uniforms: {} as Record<string, unknown> }, material = peltMaterial({});
    material.onBeforeCompile(made as never, {} as WebGLRenderer);
    material.dispose();
    return made;
  };

  it('stays between the corners of a triangle at its edges, or single points light up there', () => {
    const { vertexShader, fragmentShader } = shader();
    for (const name of ['vHair', 'vOther', 'vLit', 'vCover']) {
      for (const text of [vertexShader, fragmentShader]) expect(text).toMatch(new RegExp(`centroid varying (mediump )?vec\\d ${name};`));
    }
  });

  it('names the precision of its texture, for which there is no default', () => {
    const { fragmentShader } = shader();
    expect(fragmentShader).toMatch(/uniform (mediump|highp) sampler3D hairMap;/);
  });

  it('has only loops that three.js can unroll', () => {
    const { vertexShader } = shader();
    // The pattern of three.js (WebGLProgram.js)
    const loop = /#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\w+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;
    expect(vertexShader.match(loop)).toHaveLength(vertexShader.match(/#pragma unroll_loop_start/g)!.length);
  });

  it('takes only parts of three.js that are there', () => {
    const uniforms = { layers: { value: 3 } }, material = peltMaterial(uniforms);
    const shader = { vertexShader: '', fragmentShader: '', uniforms: {} as Record<string, unknown> };
    material.onBeforeCompile(shader as never, {} as WebGLRenderer);
    expect(shader.uniforms.layers).toBe(uniforms.layers);
    const chunks = ShaderChunk as Record<string, string>;
    const used = [...`${shader.vertexShader}${shader.fragmentShader}`.matchAll(/#include <(\w+)>/g)].map(([, name]) => name);
    expect(used.filter((name) => !(name in chunks))).toEqual([]);
    for (const name of ['getPointLightInfo', 'getSpotLightInfo', 'getDirectionalLightInfo', 'getHemisphereLightIrradiance']) expect(chunks.lights_pars_begin).toContain(`${name}(`);
    expect(chunks.common).toContain('transformDirectionByInverseViewMatrix(');
    // Copied from there, as the file is for the other shader
    expect(chunks.shadowmap_pars_fragment).toContain('sampler2DShadow spotShadowMap[');
    material.dispose();
  });
});

describe('on the figure', () => {
  const dressed = async (quality: 'low' | 'medium' | 'high', of = figure) => {
    const parent = new Group();
    const wear = (geometry: BufferGeometry) => {
      const mesh = new SkinnedMesh(geometry);
      mesh.bind(new Skeleton([]), new Matrix4());
      parent.add(mesh);
      return mesh;
    };
    const skins = [wear(of.head), wear(of.body)];
    const growing = growPelt(skeleton, ['head', 'body'].map((mesh, i) => ({ mesh, comb: combs(), bone: 'head', at: PLAN.head, coarser: [1.4, 2][i] })), lengthFor(names), quality);
    // As the sculptor finishes them
    for (const name of ['body', 'head']) growing.skin(name, of[name]);
    const fur = await growing.worn({ head: skins[0], body: skins[1] });
    const hair = parent.children.filter((child) => !skins.includes(child as SkinnedMesh)) as SkinnedMesh[];
    const layers = () => hair.filter(({ name }) => !name.endsWith('fins')).map(({ geometry }) => (geometry as unknown as { instanceCount: number }).instanceCount);
    return { fur, skins, hair, layers };
  };

  it('is thin at low quality: a phone draws all of it in every picture', async () => {
    const { detail, trim } = QUALITY.low;
    const { fur, hair, layers } = await dressed('low', await sculpt([...headParts(PLAN), ...bodyParts(PLAN)], { skeleton, detail, trim }));
    const each = (fin: boolean) => hair.filter(({ name }) => name.endsWith('fins') === fin).map(({ geometry }) => geometry.getIndex()!.count / 3);
    const sum = (all: number[]) => all.reduce((some, one) => some + one, 0);
    expect(sum(each(false).map((one, i) => one * layers()[i])) + sum(each(true))).toBeLessThan(64_000);
    fur.dispose();
  }, 60_000);

  it('takes the shares of the bones in the numbers they come in', async () => {
    // Bytes at low quality: read as whole numbers, the hair flew away
    const weights = figure.head.getAttribute('skinWeight');
    const layers = await pelt(figure.head, combs(), lengthFor(names));
    const mine = layers.getAttribute('skinWeight');
    expect(mine.normalized).toBe(weights.normalized);
    expect(mine.array.constructor).toBe(weights.array.constructor);
    for (let v = 0; v < mine.count; v += 37) expect([0, 1, 2, 3].reduce((sum, c) => sum + mine.getComponent(v, c), 0)).toBeCloseTo(1, 1);
  });

  it('has more layers at a higher quality, and none of it if there shall be none', async () => {
    const { fur, skins, hair, layers } = await dressed('high');
    expect(hair).toHaveLength(4);
    expect(layers()).toEqual([LAYERS.high, LAYERS.high]);
    // What hides most is drawn first
    hair.forEach((mesh) => expect(mesh.renderOrder).toBeLessThan(skins[0].renderOrder));
    fur.setQuality('medium');
    expect(layers()).toEqual([LAYERS.medium, LAYERS.medium]);
    expect(LAYERS.medium).toBeLessThan(LAYERS.high);
    fur.setQuality('low');
    expect(layers()).toEqual([LAYERS.low, LAYERS.low]);
    fur.setQuality('none');
    expect(hair.some(({ visible }) => visible)).toBe(false);
    expect(skins.map(({ renderOrder }) => renderOrder)).toEqual([0, 0]);
    fur.setQuality('high');
    expect(hair.every(({ visible }) => visible)).toBe(true);
    fur.dispose();
  });

  it('shows no quarters of a pixel with the two samples of the lowest quality, and elsewhere as many shades as there are', async () => {
    const { fur, hair } = await dressed('high');
    const uniforms: Record<string, { value: unknown }> = {};
    (hair[0].material as ReturnType<typeof peltMaterial>).onBeforeCompile({ vertexShader: '', fragmentShader: '', uniforms } as never, {} as WebGLRenderer);
    const halves = (['low', 'medium', 'high'] as const).map((level) => {
      fur.setQuality(level);
      return uniforms.halves.value;
    });
    expect(halves).toEqual([true, false, false]);
    fur.dispose();
  });

  it('frees all it has made', async () => {
    const { fur, hair } = await dressed('medium');
    const gone = vi.fn();
    const materials = new Set(hair.map(({ material }) => material as ReturnType<typeof peltMaterial>));
    const uniforms: Record<string, { value: unknown }> = {};
    [...materials][0].onBeforeCompile({ vertexShader: '', fragmentShader: '', uniforms } as never, {} as WebGLRenderer);
    const made = [...hair.map(({ geometry }) => geometry), ...materials, uniforms.hairMap.value as Data3DTexture];
    made.forEach((thing) => (thing as BufferGeometry).addEventListener('dispose', gone));
    fur.dispose();
    expect(gone).toHaveBeenCalledTimes(4 + 2 + 1);
  });

  it('gives a little when he moves, and comes to rest', async () => {
    const { fur, hair } = await dressed('medium');
    const uniforms: Record<string, { value: unknown }> = {};
    (hair[0].material as ReturnType<typeof peltMaterial>).onBeforeCompile({ vertexShader: '', fragmentShader: '', uniforms } as never, {} as WebGLRenderer);
    const give = uniforms.give.value as Vector3, { position } = skeleton.get('head'), rest = position.clone();
    fur.update(1 / 60);
    expect(give.length()).toBe(0);
    position.x += 0.3;
    fur.update(1 / 60);
    expect(give.x).toBeLessThan(-0.1);
    expect(give.length()).toBeLessThan(0.6);
    for (let i = 0; i < 200; i++) fur.update(1 / 60);
    expect(give.length()).toBeLessThan(0.01);
    position.copy(rest);
    fur.dispose();
  });
});
