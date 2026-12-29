// How often the chip has to fill a picture: the scene once, and then as few
// passes over all of it as the tier needs.

import { HalfFloatType, PerspectiveCamera, RGBAFormat, Scene, UnsignedInt101111Type, type ShaderMaterial, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { QualityLevel } from '../contract';
import { Picture } from './Picture';
import { QUALITY } from './quality';

/** A chip that knows what it is told; `keeps`: a picture is still there after its samples have been forgotten. */
function renderer({ keeps = true, packs = [4, 2, 1], name = 'Mali-G710' } = {}) {
  let clear = [0, 0, 0, 1], drawn: number[] = clear, target: WebGLRenderTarget | null = null;
  const passes: { what: string; target: WebGLRenderTarget | null; size: string; shader: string }[] = [], forgotten: number[][] = [];
  const known: Record<string, unknown> = {
    isContextLost: () => false,
    getExtension: () => ({}),
    getParameter: () => name,
    getInternalformatParameter: () => Int32Array.from(packs),
    clearColor: (...color: number[]) => (clear = color),
    clear: () => (drawn = clear),
    readPixels: (...args: unknown[]) => (args[6] as Uint8Array).set(keeps ? drawn.map((c) => c * 255) : [0, 0, 0, 0]),
    invalidateFramebuffer: (_: number, attachments: number[]) => forgotten.push(attachments),
    COLOR_ATTACHMENT0: 1, DEPTH_ATTACHMENT: 2,
  };
  const gl = new Proxy(known, { get: (all, name: string) => all[name] ?? (/^[A-Z]/.test(name) ? 0 : () => ({})) });
  return {
    passes, forgotten,
    renderer: {
      getContext: () => gl, resetState: vi.fn(), shadowMap: {}, domElement: { width: 1000, height: 2000 }, autoClear: true,
      setRenderTarget: (to: WebGLRenderTarget | null) => (target = to), getRenderTarget: () => target,
      render: (root: object) => passes.push({
        what: root instanceof Scene ? 'scene' : 'screen', target, size: `${target?.width}x${target?.height}`,
        shader: ((root as { material?: ShaderMaterial }).material?.fragmentShader ?? ''),
      }),
    } as unknown as WebGLRenderer,
  };
}

function pictureAt(level: QualityLevel, chip = renderer(), share = 0.7) {
  const picture = new Picture(chip.renderer, new Scene(), new PerspectiveCamera());
  chip.forgotten.length = 0;
  picture.configure(QUALITY[level]);
  picture.setSize({ width: 1000 * share, height: 2000 * share }, { width: 1000, height: 2000 });
  picture.settle();
  picture.render(0);
  return { picture, ...chip };
}

/** What the shader of the glow's first layer does, in one of the two directions, which are alike: a pixel of the layer at `here`, `pixel` wide, of the light at the corners it reads. */
function firstLayer(shader: string) {
  const math = (glsl: string) => glsl.replace('vec2(x, y)', 'x').replace('dot(away, away)', 'away * away').replace(/pixel\.y/g, 'pixel').replace(/\b(floor|max|exp)\(/g, 'Math.$1(');
  const found = (rx: RegExp) => math(rx.exec(shader)![1]);
  const reads = Number(found(/x <= (\d)/));
  return new Function('here', 'pixel', 'light', `
    const apart = ${found(/ apart = (.*);/)};
    let sum = 0, all = 0;
    for (let x = -${reads}; x <= ${reads}; x++) {
      const at = ${found(/ at = (.*);/)}, away = ${found(/ away = (.*);/)}, weight = ${found(/ \* (exp\(.*\));/)};
      sum += light(at) * weight;
      all += weight;
    }
    return sum / all;`) as (here: number, pixel: number, light: (corner: number) => number) => number;
}

describe('a picture', () => {
  it('is drawn once and takes two passes at low quality, a few more with the glow', () => {
    expect(pictureAt('low').passes.map(({ what }) => what)).toEqual(['scene', 'screen', 'screen']);
    // Nothing to enlarge
    expect(pictureAt('low', renderer(), 1).passes).toHaveLength(2);
    for (const level of ['medium', 'high'] as const) {
      const { passes } = pictureAt(level);
      expect(passes.filter(({ what }) => what === 'scene')).toHaveLength(1);
      expect(passes.length).toBeLessThanOrEqual(12);
    }
  });

  it('has light in four bytes at low and medium quality, and only where the chip can', () => {
    const type = (level: QualityLevel, packs?: number[]) => pictureAt(level, renderer({ packs })).passes[0].target!.texture.type;
    expect(type('low')).toBe(UnsignedInt101111Type);
    expect(type('low', [])).toBe(HalfFloatType);
    expect(type('medium')).toBe(UnsignedInt101111Type);
    expect(type('high')).toBe(HalfFloatType);
  });

  it('can be waited for where the light itself cannot be read back', async () => {
    const chip = renderer(), read = vi.fn<(from: WebGLRenderTarget) => Promise<void>>(() => Promise.resolve());
    Object.assign(chip.renderer, { readRenderTargetPixelsAsync: read });
    await pictureAt('medium', chip).picture.caughtUp();
    const { texture } = read.mock.calls[0][0];
    expect([texture.type, texture.format]).toEqual([HalfFloatType, RGBAFormat]);
  });

  it('glows alike at every quality', () => {
    const [medium, high] = (['medium', 'high'] as const).map((level) => pictureAt(level).passes.slice(1, 6));
    expect(medium.map(({ size }) => size)).toEqual(['90x180', '90x180', '45x90', '23x45', '11x23']);
    expect(high.map(({ size, shader }) => [size, shader])).toEqual(medium.map(({ size, shader }) => [size, shader]));
  });

  it('glows evenly round a small light that moves, instead of losing it between two readings', () => {
    const readings = firstLayer(pictureAt('medium').passes[1].shader);
    for (const rows of [900, 1450, 1800]) {
      const pixel = rows / 180, sums: number[] = [];
      // A light a little wider than a pixel goes through four pixels of the layer, and lights those around it
      for (let at = 40 * pixel; at < 44 * pixel; at += pixel / 100) {
        const covers = (i: number) => Math.max(0, Math.min(i + 1, at + 0.6) - Math.max(i, at - 0.6));
        let sum = 0;
        for (let i = 30; i < 56; i++) sum += readings((i + 0.5) * pixel, pixel, (corner) => (covers(corner - 1) + covers(corner)) / 2);
        sums.push(sum);
      }
      const mean = sums.reduce((sum, x) => sum + x, 0) / sums.length;
      expect(Math.min(...sums) / mean, `${rows} rows`).toBeGreaterThan(0.75);
      expect(Math.max(...sums) / mean, `${rows} rows`).toBeLessThan(1.3);
    }
  });

  it('forgets its samples once they are made into pixels, unless the browser would lose the picture', () => {
    expect(pictureAt('low').forgotten).toEqual([[1, 2]]);
    expect(pictureAt('low', renderer({ keeps: false })).forgotten).toEqual([]);
    // There it would take longer
    for (const name of ['Apple GPU', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)']) {
      expect(pictureAt('medium', renderer({ name })).forgotten).toEqual([[2]]);
    }
  });

  it('is drawn otherwise only until it is put back', () => {
    const { picture, passes } = pictureAt('low');
    const { target } = passes[0];
    const how = () => {
      passes.length = 0;
      picture.render(0);
      return [passes.length, target!.samples, target!.width, target!.height, target!.texture.type];
    };
    const before = how();
    for (const [spec, samples, width] of [[{ samples: 0 }, 0, 700], [{ pixels: 0.5 }, 2, 495]] as const) {
      const putBack = picture.drawOtherwise(spec);
      expect(how().slice(1, 3)).toEqual([samples, width]);
      putBack();
      expect(how()).toEqual(before);
    }
  });
});
