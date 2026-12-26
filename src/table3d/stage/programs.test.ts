// Programs started ahead, with a stand-in for the renderer that has them
// ready when the test says so.

import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshDepthMaterial, PerspectiveCamera, Scene, SpotLight, type Material, type Object3D, type WebGLRenderer } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prepare, programsReady, rehearse } from './programs';

/** One program for each material. */
class FakeProgram {
  program: object | undefined = {};
  usedTimes = 1;
  linked = false;
  isReady = () => this.linked;
  getUniforms = vi.fn();
  getAttributes = vi.fn();
}

function fakeRenderer() {
  const programs: FakeProgram[] = [];
  const known = new Map<Material, FakeProgram>();
  const context = { lost: false, isContextLost: () => context.lost };
  const properties = new Map<unknown, object>();
  let target: unknown = null;
  const renderer = {
    info: { programs },
    getContext: () => context,
    getRenderTarget: () => target,
    setRenderTarget: (next: unknown) => (target = next),
    properties: { get: (key: unknown) => properties.get(key) ?? properties.set(key, {}).get(key) },
    render: vi.fn(),
    /** What it was compiled with: material and whether for a texture. */
    compiled: [] as { material: Material; intoTexture: boolean }[],
    compile(root: Object3D) {
      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const material = node.material as Material;
        renderer.compiled.push({ material, intoTexture: target !== null });
        if (known.has(material)) return;
        const program = new FakeProgram();
        known.set(material, program);
        programs.push(program);
      });
    },
  };
  return { renderer, programs, context, gl: renderer as unknown as WebGLRenderer };
}

const box = () => new Mesh(new BoxGeometry(), new MeshBasicMaterial());
const camera = new PerspectiveCamera();

function underLamp(): Scene {
  const scene = new Scene();
  const lamp = new SpotLight();
  lamp.castShadow = true;
  scene.add(lamp);
  return scene;
}

/** Settled or not, after all timers that are due have run. */
async function isDone(promise: Promise<unknown>): Promise<boolean> {
  let done = false;
  void promise.then(() => (done = true));
  await vi.advanceTimersByTimeAsync(20);
  return done;
}

describe('programs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { hidden: false });
  });

  it('goes through a drawing without drawing, and waits for its programs only', async () => {
    const { renderer, programs, gl } = fakeRenderer();
    const draw = renderer.render;
    renderer.compile(box());
    const [slow] = programs;
    const rehearsed = rehearse(gl, () => gl.render(box(), camera));
    expect(draw).not.toHaveBeenCalled();
    expect(gl.render).toBe(draw);
    expect(await isDone(rehearsed)).toBe(false);
    programs[1].linked = true;
    expect(await isDone(rehearsed)).toBe(true);
    // Asked for now, not in the middle of the first picture
    expect(programs[1].getUniforms).toHaveBeenCalled();
    expect(slow.getUniforms).not.toHaveBeenCalled();
    expect(await isDone(programsReady(gl))).toBe(false);
  });

  it('does not wait for a program that was freed, nor for a lost context', async () => {
    const { renderer, programs, context, gl } = fakeRenderer();
    renderer.compile(box());
    const ready = programsReady(gl);
    expect(await isDone(ready)).toBe(false);
    programs[0].program = undefined;
    expect(await isDone(ready)).toBe(true);

    const next = rehearse(gl, () => gl.render(box(), camera));
    context.lost = true;
    expect(await isDone(next)).toBe(true);
    expect(programs[1].getUniforms).not.toHaveBeenCalled();
    await rehearse(gl, () => gl.render(box(), camera));
    expect(programs).toHaveLength(2);
  });

  it('starts everything for a texture, and one program for each kind of shadow', () => {
    const { renderer, gl } = fakeRenderer();
    const root = new Group();
    const boxes = [box(), box(), box()];
    const many = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2);
    const own = box();
    own.customDepthMaterial = new MeshDepthMaterial();
    root.add(...boxes, many, own);
    for (const mesh of [boxes[0], boxes[1], many, own]) mesh.castShadow = true;
    const materials = root.children.map((mesh) => (mesh as Mesh).material);

    void prepare(gl, root, camera, underLamp());
    expect(renderer.compiled.every(({ intoTexture }) => intoTexture)).toBe(true);
    expect(gl.getRenderTarget()).toBe(null);
    expect(root.children.map((mesh) => (mesh as Mesh).material)).toEqual(materials);
    expect(boxes[0].customDepthMaterial).toBeInstanceOf(MeshDepthMaterial);
    expect(boxes[1].customDepthMaterial).toBe(boxes[0].customDepthMaterial);
    expect(boxes[2].customDepthMaterial).toBeUndefined();
    expect(many.customDepthMaterial).not.toBe(boxes[0].customDepthMaterial);
    const depths = new Set(renderer.compiled.map(({ material }) => material).filter((material) => material instanceof MeshDepthMaterial));
    expect(depths).toEqual(new Set([boxes[0].customDepthMaterial, many.customDepthMaterial, own.customDepthMaterial]));
  });

  it('makes no shadows where no lamp casts any', () => {
    const { gl } = fakeRenderer();
    const mesh = box();
    mesh.castShadow = true;
    void prepare(gl, mesh, camera, new Scene());
    expect(mesh.customDepthMaterial).toBeUndefined();
  });
});
