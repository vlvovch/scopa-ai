// What shows only later has to be drawn before it: once in the dark, and once
// more, bit by bit, after a change of the target it is drawn into.

import { BoxGeometry, Group, Light, Mesh, MeshBasicMaterial, MeshStandardMaterial, SpotLight, type Camera, type Object3D, type WebGLRenderTarget } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QualitySetting } from '../contract';
import { SIMPLER } from '../venues/simplerLight';
import { known, meet } from './aptitude';
import { evenness, playOn } from './fakePhone';
import { Picture } from './Picture';
import { Stage, type FrameCallback } from './Stage';

/** A picture of the scene: the names of the meshes in it, and how much of the target it covers. */
interface Drawing {
  names: string[];
  /** Pixels and samples of the target. */
  size: string;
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
    getContext = () => ({ isContextLost: () => false, getExtension: () => null, getParameter: () => 'a chip' });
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
      const { width, height, samples } = this.target!;
      drawings.push({ names, size: `${width}x${height}x${samples}`, lights, onePixel: this.target!.scissorTest && this.target!.scissor.z === 1 });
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
    expect(drawings.slice(1)).toMatchObject([{ names: [], lights: 1, onePixel: false }]);
  });

  it('does so again for a target with other samples, unseen and a few at a time: in one pixel, under the next pictures', async () => {
    for (let i = 0; i < 20; i++) stage.scene.add(Object.assign(mesh(`more ${i}`), { visible: false }));
    await stage.warmUp();
    stage.setFade(1);
    drawings.length = 0;
    stage.choose('low');
    for (let i = 0; i < 10; i++) stage.step(1 / 60);
    const pictures = drawings.filter(({ onePixel }) => !onePixel);
    expect(pictures).toMatchObject(Array(10).fill({ names: [], lights: 1, onePixel: false }));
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
    expect(drawings.filter(({ onePixel }) => !onePixel)).toMatchObject([{ names: [], lights: 1, onePixel: false }]);
  });

  it('lights things as whoever made them says, not as the tier says that is chosen in the middle of a game', async () => {
    const cloth = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const isSimple = () => SIMPLER in cloth.material.defines!;
    stage.choose('low');
    await stage.prepare(cloth);
    expect(isSimple()).toBe(false);
    stage.light = 'least';
    await stage.prepare(cloth);
    expect(isSimple()).toBe(true);
    stage.light = 'full';
    await stage.prepare(cloth);
    expect(isSimple()).toBe(false);
  });

  describe('asks the chip whether it can do medium', () => {
    const phone = { width: 411, height: 725 };
    /** So long the chip takes for a picture; when it is done with all it has been given; and how many that were. */
    let ms: number, done: number, given: number;
    const caughtUp = () => {
      done = Math.max(done, performance.now()) + ms * Math.max(1, drawings.length - given);
      given = drawings.length;
      return new Promise<void>((resolve) => setTimeout(resolve, done - performance.now()));
    };

    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal('devicePixelRatio', 2.625);
      vi.stubGlobal('window', { innerWidth: phone.width, innerHeight: phone.height });
      vi.spyOn(Picture.prototype, 'caughtUp').mockImplementation(caughtUp);
      ['another chip', 'a chip'].forEach(meet);
      ms = 26;
      done = given = 0;
      stage.dispose();
      stage = new Stage({ manual: true, quality: 'low' });
      // As on the start screen: nobody sees it, so it is small
      stage.resize(phone.width / 4, phone.height / 4);
      stage.scene.add(new SpotLight(), coins);
      stage.setFade(0);
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it('with as many pixels and samples as at medium, without the opponent, and leaves everything as it was', async () => {
      await stage.warmUp();
      const [{ size: before }] = drawings;
      const opponent = Object.assign(mesh('opponent'), { frustumCulled: false });
      drawings.length = 0;
      const asked = stage.examine(() => opponent);
      // He is ready only now
      stage.scene.add(opponent);
      await vi.advanceTimersByTimeAsync(1000);
      await asked;
      expect(new Set(drawings.map(({ size }) => size))).toEqual(new Set(['822x1450x2']));
      expect(drawings.flatMap(({ names }) => names)).toEqual([]);
      expect(known()).toMatchObject({ chip: 'a chip', level: 'low' });

      // The same as before, and nothing has to be tried again under it
      drawings.length = 0;
      stage.setFade(1);
      stage.step(1 / 60);
      expect(drawings).toMatchObject([{ names: ['opponent'], size: before, onePixel: false }]);
      expect(stage.quality).toBe('low');
    });

    it('goes on in the same size when a view comes up meanwhile, which has its own afterwards', async () => {
      drawings.length = 0;
      const asked = stage.examine(() => undefined);
      await vi.advanceTimersByTimeAsync(100);
      stage.resize(phone.width, phone.height);
      await vi.advanceTimersByTimeAsync(1000);
      await asked;
      expect(new Set(drawings.map(({ size }) => size))).toEqual(new Set(['822x1450x2']));
      drawings.length = 0;
      stage.render();
      expect(drawings[0].size).toBe('719x1269x2');
    });

    it('and goes by what the table was made for: for medium it is more work already', async () => {
      ms = 7;
      for (const made of ['low', 'medium'] as const) {
        stage.dispose();
        stage = new Stage({ manual: true, quality: made });
        stage.setFade(0);
        const asked = stage.examine(() => undefined);
        await vi.advanceTimersByTimeAsync(1000);
        await asked;
        expect(known()?.level).toBe(made);
      }
    });

    it('says nothing about a device whose page is hidden', async () => {
      const asked = stage.examine(() => undefined);
      await vi.advanceTimersByTimeAsync(60);
      vi.stubGlobal('document', { hidden: true });
      await vi.advanceTimersByTimeAsync(1000);
      await asked;
      expect(known()).toBeNull();
    });
  });

  describe('running', () => {
    let next: (now: number) => void;
    let shadows: string[];
    let hair: string[];
    let targets: number;
    /** So many seconds on a phone that takes `cost` for a picture; what is told of the tiers meanwhile, without repetitions. */
    const play = (setting: QualitySetting, cores: number, screen: number, seconds: number, cost: (stage: Stage) => number, moves: FrameCallback = () => {}) => {
      vi.stubGlobal('navigator', { hardwareConcurrency: cores });
      vi.stubGlobal('devicePixelRatio', 2.625);
      vi.stubGlobal('requestAnimationFrame', (fn: typeof next) => {
        next = fn;
        return 1;
      });
      shadows = [];
      hair = [];
      targets = 0;
      const running = new Stage({ quality: setting });
      running.resize(400, 700);
      running.onQuality((of, on) => {
        if (shadows[shadows.length - 1] !== of) shadows.push(of);
        if (hair[hair.length - 1] !== on) hair.push(on);
      });
      running.onResize(() => targets++);
      running.onFrame(moves);
      running.measure(true);
      running.start();
      const start = performance.now();
      const played = playOn({ screen, cost: () => cost(running) }, seconds, (_, sec) => {
        const before = drawings.length;
        next(start + sec * 1000);
        return drawings.length > before;
      });
      const { savings, rates } = running;
      running.dispose();
      return { ...played, savings, rates };
    };
    const millions = ({ drawnSize: { width, height } }: Stage) => (width * height) / 1e6;

    it('leaves everything as it is on a phone that shows 30 pictures a second to save power', () => {
      play('auto', 6, 30, 120, () => 8);
      expect([shadows, hair, targets]).toEqual([['medium'], ['medium'], 0]);
    });

    it('finds out on a quick device whose start was slow that it can do without saving, by drawing the same picture more than once', () => {
      let seen = 0;
      const over: number[] = [];
      play('auto', 8, 60, 60, (stage) => {
        const drawn = drawings.slice(seen).filter(({ onePixel }) => !onePixel).length;
        seen = drawings.length;
        if (drawn > 1) over.push(stage.time);
        return (stage.time < 6 ? 25 : 5) * drawn;
      });
      expect([shadows, hair]).toEqual([['high', 'low', 'high'], ['high', 'medium', 'high']]);
      // For a moment, half a minute after the start
      expect(over.length).toBeGreaterThan(20);
      expect(Math.min(...over)).toBeGreaterThan(30);
      expect(Math.max(...over)).toBeLessThan(40);
    });

    it('takes the opponent his fur, once, on a device that is slow even with fewer pixels', () => {
      const slow = (stage: Stage) => (stage.savings.extras ? 60 : 75) * millions(stage) * (stage.savings.hair ? 0.8 : 1);
      play('auto', 6, 60, 120, slow);
      expect(hair).toEqual(['medium', 'none']);
      play('auto', 8, 60, 120, slow);
      expect(hair).toEqual(['high', 'medium', 'none']);
    });

    it('does without the glow of medium for good, though that saves no more than a tenth, and at high the same would not count', () => {
      const cost = (stage: Stage) => (stage.savings.extras ? 23 : 25) * millions(stage) / 1.25;
      expect(play('auto', 6, 60, 60, cost).savings.extras).toBe(true);
      expect(play('auto', 8, 60, 60, cost).savings.extras).toBe(false);
    });

    it('keeps what a level chosen by hand shows, and lowers sharpness and rate', () => {
      const { savings, rates, at } = play('medium', 6, 90, 60, (stage) => 20 * millions(stage));
      expect([shadows, hair]).toEqual([['medium'], ['medium']]);
      expect(savings.pixels).toBeGreaterThan(0);
      expect(rates.asked).toBeCloseTo(45, 0);
      expect(evenness(at, 40, 60)).toEqual({ rate: expect.closeTo(45, 0), uneven: 0 });
    });

    it('makes no new target for another rate', () => {
      const { rates } = play('low', 6, 60, 60, () => 23);
      expect(rates.asked).toBeCloseTo(30, 0);
      // One try with fewer pixels would not have been enough
      expect(targets).toBe(0);
    });

    it.each([[60, 8], [90, 20], [60, 28], [90, 40], [60, 45], [60, 62], [60, 90]])('moves everything at its true speed, never by more than a twentieth of a second at once (%i a second, %i ms a picture)', (screen, ms) => {
      let moved = 0, longest = 0;
      const { at } = play('low', 6, screen, 60, () => ms, (dt) => {
        moved += dt;
        longest = Math.max(longest, dt);
      });
      expect(moved).toBeGreaterThan(at[at.length - 1] - 0.1);
      expect(longest).toBeLessThan(0.0506);
    });

    it('goes on from where it was after a pause', () => {
      let moved = 0;
      play('low', 6, 60, 1, () => 8, (dt) => (moved += dt));
      const before = moved;
      expect(before).toBeCloseTo(1, 1);
      moved = 0;
      play('low', 6, 1 / 30, 60, () => 8, (dt) => (moved += dt));
      expect(moved).toBeCloseTo(0.2);
    });
  });
});
