import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClothId } from '../contract';
import type { Dress } from './cloth';
import { ClothChange, Crossing } from './clothChange';

const settle = () => new Promise((resolve) => setTimeout(resolve));

/** Cloths that are done when the test says so. */
class Weaver {
  readonly asked: ClothId[] = [];
  readonly freed: ClothId[] = [];
  readonly laid: ClothId[] = [];
  private readonly names = new Map<Dress, ClothId>();
  private finish: Array<{ done: () => void; fail: () => void }> = [];

  readonly change = new ClothChange(
    (cloth) =>
      new Promise<Dress>((resolve, reject) => {
        this.asked.push(cloth);
        const dress = { object: new Group(), dispose: () => void this.freed.push(cloth) };
        this.names.set(dress, cloth);
        this.finish.push({ done: () => resolve(dress), fail: () => reject(new Error(cloth)) });
      }),
    (dress) => this.laid.push(this.names.get(dress)!),
  );

  get underWay(): number {
    return this.finish.length;
  }

  async done(): Promise<void> {
    this.finish.shift()!.done();
    await settle();
  }

  async fail(): Promise<void> {
    this.finish.shift()!.fail();
    await settle();
  }
}

describe('ClothChange', () => {
  let weaver: Weaver;
  beforeEach(async () => {
    weaver = new Weaver();
    void weaver.change.ask('green');
    await weaver.done();
  });

  it('lays a cloth down once it is made, and makes none that lies there already', async () => {
    void weaver.change.ask('green');
    void weaver.change.ask('wine');
    expect(weaver.laid).toEqual(['green']);
    await weaver.done();
    expect(weaver.asked).toEqual(['green', 'wine']);
    expect(weaver.laid).toEqual(['green', 'wine']);
    expect(weaver.freed).toEqual([]);
  });

  it('ends on the last of several quick changes, and makes only one at a time', async () => {
    for (const cloth of ['wine', 'green', 'lemon', 'night'] as const) void weaver.change.ask(cloth);
    expect(weaver.underWay).toBe(1);
    await weaver.done();
    expect(weaver.freed).toEqual(['wine']);
    await weaver.done();
    expect(weaver.asked).toEqual(['green', 'wine', 'night']);
    expect(weaver.laid).toEqual(['green', 'night']);
    expect(weaver.underWay).toBe(0);
  });

  it('keeps the old cloth when the player goes back to it meanwhile', async () => {
    void weaver.change.ask('wine');
    void weaver.change.ask('green');
    await weaver.done();
    expect(weaver.laid).toEqual(['green']);
    expect(weaver.freed).toEqual(['wine']);
    expect(weaver.underWay).toBe(0);
  });

  it('uses the cloth under way when it is asked for again', async () => {
    for (const cloth of ['wine', 'night', 'wine'] as const) void weaver.change.ask(cloth);
    await weaver.done();
    expect(weaver.asked).toEqual(['green', 'wine']);
    expect(weaver.laid).toEqual(['green', 'wine']);
  });

  it('frees what is still being made when the table goes', async () => {
    void weaver.change.ask('wine');
    void weaver.change.ask('night');
    weaver.change.close();
    await weaver.done();
    expect(weaver.freed).toEqual(['wine']);
    expect(weaver.laid).toEqual(['green']);
    expect(weaver.underWay).toBe(0);
  });

  it('goes on with the cloth that waits when the one before it fails', async () => {
    const asked = weaver.change.ask('wine');
    void weaver.change.ask('night');
    await weaver.fail();
    await weaver.done();
    await asked;
    expect(weaver.laid).toEqual(['green', 'night']);
  });

  it('can try again after a failure', async () => {
    const failed = weaver.change.ask('wine');
    const reported = expect(failed).rejects.toThrow('wine');
    await weaver.fail();
    await reported;
    void weaver.change.ask('wine');
    await weaver.done();
    expect(weaver.laid).toEqual(['green', 'wine']);
  });
});

describe('Crossing', () => {
  const dress = () => {
    const wool = new MeshStandardMaterial();
    const thread = new MeshStandardMaterial({ transparent: true });
    const object = new Group();
    object.add(new Mesh(new BoxGeometry(), wool), new Mesh(new BoxGeometry(), thread));
    return { object, wool, thread, dispose: vi.fn() };
  };

  it('fades the old cloth out and the new thread in, then frees the old one', () => {
    const [before, next, table] = [dress(), dress(), new Group()];
    table.add(before.object, next.object);
    const crossing = new Crossing(before, next);
    expect([before.wool.blendAlpha, before.thread.opacity, next.thread.opacity]).toEqual([1, 1, 0]);
    let steps = 0;
    while (crossing.update(1 / 60)) {
      steps++;
      expect(before.dispose).not.toHaveBeenCalled();
      expect(before.wool.blendAlpha + next.thread.opacity).toBeCloseTo(1);
    }
    expect(steps).toBeLessThan(40);
    expect(before.dispose).toHaveBeenCalledOnce();
    expect(table.children).toEqual([next.object]);
    expect(next.thread.opacity).toBe(1);
  });
});
