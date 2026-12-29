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

  it('takes the first layer of the glow from more of the picture at high quality, and all others alike', () => {
    const glow = (level: QualityLevel) => pictureAt(level).passes.slice(1, 6);
    const [medium, high] = [glow('medium'), glow('high')];
    expect(medium.map(({ size }) => size)).toEqual(['90x180', '90x180', '45x90', '23x45', '11x23']);
    expect(high.map(({ size }) => size)).toEqual(['180x360', '90x180', '45x90', '23x45', '11x23']);
    expect(medium[0].shader).toContain('x = -2; x <= 2;');
    expect(high[0].shader).toContain('x = -3; x <= 3;');
    expect(medium.slice(1).map(({ shader }) => shader)).toEqual(high.slice(1).map(({ shader }) => shader));
  });

  it('keeps its glow as it is while that goes', () => {
    const { picture, passes } = pictureAt('high');
    picture.configure({ ...QUALITY.high, bloom: null });
    picture.setSize({ width: 700, height: 1400 }, { width: 1000, height: 2000 });
    passes.length = 0;
    picture.settle(0.1);
    picture.render(0);
    expect(passes[1].size).toBe('180x360');
    picture.settle();
    passes.length = 0;
    picture.render(0);
    expect(passes.map(({ what }) => what)).toEqual(['scene', 'screen', 'screen']);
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
