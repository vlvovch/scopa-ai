// The measuring run takes the table apart in a match that goes on: afterwards
// everything has to be as it was, also if the player leaves in the middle.

import { Group, Mesh, Object3D, Points, Scene, SpotLight } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeReport, measure, Measuring, median, trials, type Subject } from './Measuring';

const RUN = { sec: 0, rounds: 1 };
const named = <T extends Object3D>(object: T, name: string): T => Object.assign(object, { name, receiveShadow: true });

function table() {
  const figure = new Group().add(named(new Mesh(), 'body'), named(new Mesh(), 'body-pelt'), named(new Mesh(), 'body-pelt-fins'));
  const lamp = Object.assign(new SpotLight(), { castShadow: true });
  const place = new Group().add(named(new Mesh(), 'wall'), Object.assign(named(new Points(), 'dust'), { visible: false }), lamp, new SpotLight());
  const cards = new Group().add(named(new Mesh(), 'cards'));
  const scene = new Scene().add(figure, place, cards);
  const drawn: { visible: string[]; lamps: number; shadows: boolean; how: object; flying: boolean }[] = [];
  let how: object = {}, flying = 0;
  const effects = {
    sounds: { play: vi.fn() } as never,
    scopa: vi.fn(() => {
      expect(effects.sounds).toBeNull();
      flying = 2;
    }),
    tick: (dt: number) => void (flying = Math.max(0, flying - dt)),
  };
  const gl = { getExtension: () => null, readPixels: vi.fn() };
  const stage = {
    canvas: {}, renderer: { getContext: () => gl, setRenderTarget: vi.fn() }, scene, quality: 'low', drawnSize: { width: 700, height: 1200 },
    start: vi.fn(), stop: vi.fn(),
    render: () => {
      const visible: string[] = [];
      let lamps = 0;
      scene.traverseVisible((node) => {
        if (node instanceof SpotLight) lamps++;
        else if (node.name) visible.push(node.name);
      });
      drawn.push({ visible, lamps, shadows: lamp.shadow.autoUpdate && scene.getObjectByName('wall')!.receiveShadow, how, flying: flying > 0 });
    },
    drawOtherwise: (spec: object) => {
      how = spec;
      return () => void (how = {});
    },
  };
  const subject = { stage, effects, parts: () => ({ figure, place, cards }) } as unknown as Subject;
  const state = () => {
    drawn.length = 0;
    stage.render();
    return { ...drawn[0], sounds: effects.sounds };
  };
  return { subject, drawn, state, effects };
}

describe('the measuring run', () => {
  let its: ReturnType<typeof table>;
  beforeEach(() => void (its = table()));

  it('leaves out one part after another, without another number of lamps', async () => {
    const { subject, drawn } = its;
    const report = await measure(subject, () => {}, () => false, RUN);
    // There is no table here
    expect(report!.rows.map(({ name }) => name)).toEqual([
      'without shadows', 'without opponent', 'without his hair', 'without place', 'without cards', 'half the pixels', 'no multisampling', 'with broom, sparks',
    ]);
    expect(new Set(drawn.map(({ lamps }) => lamps))).toEqual(new Set([2]));
    const kinds = new Set(drawn.map((picture) => JSON.stringify(picture)));
    expect(kinds.size).toBe(1 + report!.rows.length);
    const without = (name: string) => drawn.some(({ visible }) => !visible.includes(name) && visible.length > 0);
    for (const name of ['body', 'body-pelt', 'wall', 'cards']) expect(without(name)).toBe(true);
    expect(drawn.some(({ visible }) => visible.includes('dust'))).toBe(false);
    expect(drawn.some(({ shadows }) => !shadows)).toBe(true);
    expect(drawn.some(({ flying }) => flying)).toBe(true);
  });

  it('puts everything back, also when the player leaves in the middle', async () => {
    const { subject, state } = its;
    const before = state();
    await measure(subject, () => {}, () => false, RUN);
    expect(state()).toEqual(before);
    for (let after = 0; after < 20; after++) {
      let asked = 0;
      expect(await measure(subject, () => {}, () => asked++ >= after, { sec: 1000, rounds: 1 })).toBeNull();
      expect(state()).toEqual(before);
    }
  });

  it('puts everything back when drawing fails', async () => {
    const { subject, state } = its;
    const before = state(), { render } = subject.stage;
    for (let i = 0; i < trials(subject).length; i++) {
      let left = 1 + i * 3;
      subject.stage.render = () => {
        if (left-- === 0) throw new Error('lost');
        render();
      };
      await expect(measure(subject, () => {}, () => false, RUN)).rejects.toThrow('lost');
      expect(state()).toEqual(before);
    }
    subject.stage.render = render;
  });

  it('says it in lines that fit on a phone', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    const text = describeReport({
      whole: { done: 12.34, asked: 1.2, chip: 11 }, rounds: 9,
      rows: [{ name: 'without shadows', done: 9.8, change: -20.6, chipChange: null }, { name: 'with broom, sparks', done: 13, change: 5.3, chipChange: 4 }],
    }, 'low  719x1269 of 1079x1903');
    expect(text.split('\n')).toEqual([
      'low  719x1269 of 1079x1903',
      'whole picture        12.34 ms   chip 11.00 ms',
      'without shadows       9.80  -21 %',
      'with broom, sparks   13.00   +5 %   chip   +4 %',
      'the page asks for     1.20 ms',
      '9 rounds',
    ]);
    for (const line of text.split('\n')) expect(line.length).toBeLessThan(56);
  });
});

/** As much of an element of the page as is needed here. */
class Box {
  style = { cssText: '' };
  dataset = {};
  textContent = '';
  inside: Box[] = [];
  parentElement: Box | null = null;
  private readonly listeners: (() => void)[] = [];

  addEventListener(_: string, listener: () => void): void {
    this.listeners.push(listener);
  }
  /** As a finger does it: whatever is around it hears of it too. */
  tap(): void {
    const { parentElement: around } = this;
    this.listeners.forEach((listener) => listener());
    around?.tap();
  }
  /** It and all that is in it. */
  all(): Box[] {
    return [this, ...this.inside.flatMap((box) => box.all())];
  }

  get previousElementSibling(): Box | null {
    const { parentElement: around } = this;
    return around?.inside[around.inside.indexOf(this) - 1] ?? null;
  }
  put(...boxes: Box[]): this {
    boxes.forEach((box) => box.moveTo(this, this.inside.length));
    return this;
  }
  replaceChildren(...boxes: Box[]): void {
    [...this.inside].forEach((box) => box.remove());
    this.put(...boxes);
  }
  after(box: Box): void {
    box.remove();
    box.moveTo(this.parentElement!, this.parentElement!.inside.indexOf(this) + 1);
  }
  remove(): void {
    if (this.parentElement) this.parentElement.inside = this.parentElement.inside.filter((box) => box !== this);
    this.parentElement = null;
  }
  private moveTo(around: Box, at: number): void {
    this.remove();
    around.inside.splice(at, 0, this);
    this.parentElement = around;
  }
}

describe('the button for it', () => {
  beforeEach(() => vi.stubGlobal('document', { hidden: false, createElement: () => new Box(), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  afterEach(() => vi.unstubAllGlobals());

  it('stands beside the picture, which is an image to a screen reader, and goes with the view', () => {
    const canvas = new Box();
    let frame = () => {};
    const measuring = new Measuring({ stage: { canvas, onFrame: (fn: () => void) => ((frame = fn), vi.fn()) } } as never);
    // There is no view yet
    frame();
    for (let i = 0; i < 2; i++) {
      const picture = new Box().put(canvas), overlay = new Box(), page = new Box().put(picture, overlay);
      frame();
      frame();
      expect(page.inside).toHaveLength(3);
      expect(page.inside[0]).toBe(picture);
      expect(page.inside[1].all().map(({ textContent }) => textContent).join('')).toBe('measure');
      expect(page.inside[2]).toBe(overlay);
      expect(picture.inside).toEqual([canvas]);
      canvas.remove();
      measuring.hide();
      expect(page.inside).toEqual([picture, overlay]);
    }
    measuring.dispose();
  });

  /** A view with the button in it; `fails`: the picture cannot be drawn. */
  function offered(fails = false) {
    const { subject } = table(), canvas = Object.assign(new Box(), { isConnected: true, width: 1079, height: 1903 });
    let frame = () => {};
    const stage = Object.assign(subject.stage, { canvas, onFrame: (fn: () => void) => ((frame = fn), vi.fn()) });
    if (fails) stage.render = () => {
      throw new Error('lost');
    };
    const page = new Box().put(new Box().put(canvas));
    const measuring = new Measuring(subject as never, RUN);
    frame();
    const here = (text: string) => page.all().filter(({ textContent }) => textContent.includes(text));
    const runs = () => vi.mocked(stage.stop).mock.calls.length;
    return { measuring, stage, here, runs, words: () => page.all().map(({ textContent }) => textContent).filter(Boolean) };
  }

  it.each([['the numbers', false, 'without shadows'], ['what went wrong', true, 'lost']])('shows %s until they are put away, and only the button starts another run', async (_, fails, text) => {
    const { measuring, stage, here, runs, words } = offered(fails);
    for (let run = 1; run <= 2; run++) {
      expect(words()).toEqual(['measure']);
      here('measure')[0].tap();
      expect(runs()).toBe(run);
      await vi.waitFor(() => expect(here(text)).toHaveLength(1), 5000);
      expect(stage.start).toHaveBeenCalledTimes(run);
      // A tap on them, by somebody who wants the card below
      here(text)[0].tap();
      expect(runs()).toBe(run);
      expect(here(text)).toHaveLength(1);

      const [close, ...others] = here('close');
      expect(others).toHaveLength(0);
      // As wide as they are, above them and not over them, and high enough for a thumb
      expect(close.parentElement!.inside).toEqual([close, here(text)[0]]);
      expect(Number(/min-height:(\d+)px/.exec(close.style.cssText)?.[1])).toBeGreaterThanOrEqual(44);
      expect(close.style.cssText).toContain('width:100%');
      expect(close.style.cssText).not.toContain('position');
      close.tap();
      expect(runs()).toBe(run);
    }
    expect(words()).toEqual(['measure']);
    measuring.dispose();
    expect(words()).toEqual([]);
  });
});
