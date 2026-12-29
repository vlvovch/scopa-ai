// The shadow of the cards as three.js draws it, picture after picture.

import { type Material, type Mesh, OrthographicCamera, PerspectiveCamera, Scene, SpotLight, type WebGLRenderer } from 'three';
import { WebGLShadowMap } from 'three/src/renderers/webgl/WebGLShadowMap.js';
import { describe, expect, it, vi } from 'vitest';
import { SHADOW_ONLY } from '../space';
import { CardMeshes } from './cardMeshes';

/** Which side of the cards each picture has drawn into the shadow map. */
function sidesIn(pictures: number, coarse: boolean): number[] {
  const scene = new Scene(), lamp = new SpotLight(), sides: number[] = [];
  scene.add(new CardMeshes(40, false, 1, coarse).object);
  lamp.castShadow = true;
  lamp.shadow.camera.layers.enable(SHADOW_ONLY);
  const nothing = () => {};
  const renderer = {
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget: nothing, clear: nothing,
    state: { setBlending: nothing, setScissorTest: nothing, viewport: nothing, buffers: { depth: { getReversed: () => false, setTest: nothing }, color: { setClear: nothing } } },
    // As three.js does with it at once: later the material may say something else
    renderBufferDirect: vi.fn((...[, , , material]: [unknown, unknown, unknown, Material, Mesh]) => sides.push(material.side)),
  };
  const map = new WebGLShadowMap(renderer as unknown as WebGLRenderer, { update: ({ geometry }: Mesh) => geometry } as never, { maxTextureSize: 4096 } as never);
  map.enabled = true;
  for (let i = 0; i < pictures; i++) map.render([lamp], scene, new PerspectiveCamera() as PerspectiveCamera & OrthographicCamera);
  return sides;
}

describe('the shadow of the cards', () => {
  it('is that of the same side in every picture, of coarse cards as of fine ones: else it flickers', () => {
    const fine = sidesIn(4, false);
    expect(fine).toHaveLength(4);
    expect(new Set(fine).size).toBe(1);
    expect(sidesIn(4, true)).toEqual(fine);
  });
});
