// What shows only later has to be drawn before it: once in the dark, and once
// more, bit by bit, after a change of the target it is drawn into.

import { BoxGeometry, Group, Light, Mesh, MeshBasicMaterial, SpotLight, type Camera, type Object3D, type WebGLRenderTarget } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from './Stage';

/** A picture of the scene: the names of the meshes in it, and how much of the target it covers. */
interface Drawing {
  names: string[];
  lights: number;
  onePixel: boolean;
}

const drawings = vi.hoisted(() => [] as Drawing[]);

vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    domElement = { style: {}, remove: () => {}, getBoundingClientRect: () => ({ width: 400, height: 700 }) };
    info = { programs: [] };
    shadowMap = {};
    debug = {};
    properties = { get: () => ({}) };
    target: WebGLRenderTarget | null = null;
    getContext = () => ({ isContextLost: () => false });
    getRenderTarget = () => this.target;
    setRenderTarget = (target: WebGLRenderTarget | null) => (this.target = target);
    setDrawingBufferSize = () => {};
    compile = () => {};
    dispose = () => {};
    forceContextLoss = () => {};
    render(root: Object3D, camera: Camera) {
      if (root.type !== 'Scene') return;
      const names: string[] = [];
      let lights = 0;
      root.traverseVisible((node) => {
        if (!node.layers.test(camera.layers)) return;
        if (node instanceof Light) lights++;
        if (node instanceof Mesh && !node.frustumCulled) names.push(node.name);
      });
      drawings.push({ names, lights, onePixel: this.target!.scissorTest && this.target!.scissor.z === 1 });
    }
  },
}));

const mesh = (name: string) => Object.assign(new Mesh(new BoxGeometry(), new MeshBasicMaterial()), { name });

describe('Stage', () => {
  let stage: Stage;
  let coins: Mesh;
  let far: Mesh;
  let unlit: Group;
  const all = ['coins', 'far', 'edge'];

  beforeEach(() => {
    vi.stubGlobal('document', { hidden: false });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    drawings.length = 0;
    stage = new Stage({ manual: true, quality: 'high' });
    stage.resize(400, 700);
    coins = mesh('coins');
    coins.add(mesh('edge'));
    coins.visible = false;
    far = mesh('far');
    // Another number of lights would be another program for everything
    unlit = new Group().add(new SpotLight(), mesh('lamp'));
    unlit.visible = false;
    stage.scene.add(new SpotLight(), coins, far, unlit);
    stage.setFade(0);
  });
  afterEach(() => {
    stage.dispose();
    vi.unstubAllGlobals();
  });

  it('draws everything once while the picture is black, and hides it again', async () => {
    await stage.warmUp();
    expect(drawings).toHaveLength(1);
    expect(drawings[0].names.sort()).toEqual([...all].sort());
    expect(coins.visible).toBe(false);
    expect(unlit.visible).toBe(false);
    expect(far.frustumCulled).toBe(true);

    stage.setFade(1);
    stage.step(1 / 60);
    expect(drawings.slice(1)).toEqual([{ names: [], lights: 1, onePixel: false }]);
  });

  it('does so again for a target with other samples, unseen and a few at a time: in one pixel, under the next pictures', async () => {
    for (let i = 0; i < 20; i++) stage.scene.add(Object.assign(mesh(`more ${i}`), { visible: false }));
    await stage.warmUp();
    stage.setFade(1);
    drawings.length = 0;
    stage.choose('low');
    for (let i = 0; i < 10; i++) stage.step(1 / 60);
    const pictures = drawings.filter(({ onePixel }) => !onePixel);
    expect(pictures).toEqual(Array(10).fill({ names: [], lights: 1, onePixel: false }));
    const ahead = drawings.filter(({ onePixel }) => onePixel);
    expect(Math.max(...ahead.map(({ names }) => names.length))).toBeLessThanOrEqual(4);
    // Each of them once, in the light of the picture. The lamp is off, and all that belongs to it
    expect(ahead.flatMap(({ names }) => names).sort()).toEqual([...all, ...Array.from({ length: 20 }, (_, i) => `more ${i}`)].sort());
    expect(ahead.every(({ lights }) => lights === 1)).toBe(true);
    expect(drawings[drawings.length - 1].onePixel).toBe(false);
    expect(coins.visible).toBe(false);
    expect(stage.camera.layers.mask).toBe(1);
    expect(coins.layers.mask).toBe(1);
  });

  it('shows nothing of it at a table that is not dark when it is warmed', async () => {
    stage.setFade(0.5);
    await stage.warmUp();
    expect(drawings.filter(({ onePixel }) => !onePixel)).toEqual([{ names: [], lights: 1, onePixel: false }]);
  });
});
