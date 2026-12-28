import { Bone, BufferAttribute, BufferGeometry, Layers, Skeleton, type Material } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SHADOW_ONLY } from '../../space';
import { FigureMesh } from './FigureMesh';

const form = () => new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3));

function figure(simpler?: BufferGeometry): FigureMesh {
  const geometry = form();
  if (simpler) geometry.userData.shadowForm = simpler;
  const mesh = new FigureMesh(geometry);
  mesh.bind(new Skeleton([new Bone()]));
  mesh.shade();
  return mesh;
}

describe('the shadow of a figure', () => {
  it('is cast by himself, or by a simpler form that only the lamp sees', () => {
    expect(figure().castShadow).toBe(true);
    expect(figure().children).toHaveLength(0);
    const simpler = form(), mesh = figure(simpler);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.receiveShadow).toBe(true);
    const [caster] = mesh.children as FigureMesh[];
    expect(caster.geometry).toBe(simpler);
    expect(caster.castShadow).toBe(true);
    // It moves with the same bones, and the player's eye is on another layer
    expect(caster.skeleton).toBe(mesh.skeleton);
    expect(caster.layers.test(new Layers())).toBe(false);
    const lamp = new Layers();
    lamp.enable(SHADOW_ONLY);
    expect(caster.layers.test(lamp)).toBe(true);
  });

  it('is freed with him', () => {
    const simpler = form(), mesh = figure(simpler), gone = vi.fn();
    mesh.geometry.addEventListener('dispose', gone);
    simpler.addEventListener('dispose', gone);
    mesh.dispose();
    expect(gone).toHaveBeenCalledTimes(2);
  });

  it('keeps no renderer that has drawn it: its material goes with him, and is nobody else\'s', () => {
    const [one, another] = [figure(form()), figure(form())];
    const [unseen, others] = [one, another].map(({ children: [caster] }) => (caster as FigureMesh).material as Material);
    expect(unseen).not.toBe(others);
    const gone = vi.fn();
    unseen.addEventListener('dispose', gone);
    one.dispose();
    expect(gone).toHaveBeenCalledOnce();
  });
});
