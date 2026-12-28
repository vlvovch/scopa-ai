// For testers: with ?stats=2 in the address the 3D table has a small button in
// the corner. A tap on it takes the table apart for about 25 seconds: what a
// picture costs, and what it costs without the shadows, without the opponent
// and so on, in turns, so that a chip that gets warm meanwhile does the same to
// all of them. The table that comes out of it is meant for a screenshot; it
// covers the player's cards, so there is a wide button above it to put it away.
//
// The screen shows no more pictures than it can, so many are drawn at once, and
// one pixel of the last is asked for: that is there when all of them are done.
// If the browser lets us, the chip's own clock is read as well. While the chip
// has no rest it runs at its highest speed: in a game the same picture takes
// longer. Numbers for developers, so nothing here is translated.
//
// Loaded by itself, and only if it is asked for (asksToMeasure in ui/load.ts).

import type { Mesh, Object3D, SpotLight } from 'three';
import type { Effects } from '../effects/Effects';
import type { Stage } from './Stage';

export interface Subject {
  stage: Pick<Stage, 'canvas' | 'renderer' | 'scene' | 'quality' | 'drawnSize' | 'render' | 'start' | 'stop' | 'drawOtherwise'>;
  effects: Pick<Effects, 'scopa' | 'sounds' | 'tick'>;
  /** What there is at the moment. */
  parts(): Partial<Record<'figure' | 'place' | 'table' | 'cards', Object3D>>;
}

/** Seconds that a run takes, and at least so many rounds of it. */
const RUN = { sec: 24, rounds: 3 };
/** Milliseconds of drawing without a pause: long enough for the clock, too short to be taken for a hang. */
const BATCH_MS = 90;
/** Pictures that are drawn before the clock starts: targets are made anew, and programs. */
const BEFORE = 2;

type Undo = () => void;
interface Trial {
  name: string;
  change(): Undo;
}
interface Taken {
  /** Milliseconds for one picture: until it was done, and what the page needed to ask for it. */
  done: number;
  asked: number;
  /** On the chip's own clock, if it can be read; asked for when all is over. */
  chip(): number | null;
}
export interface Row {
  name: string;
  /** The median of the milliseconds, and of the change against the whole picture in per cent. */
  done: number;
  change: number;
  chipChange: number | null;
}
export interface Report {
  whole: { done: number; asked: number; chip: number | null };
  rows: Row[];
  rounds: number;
}

const pause = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** All that can be seen of an object. Not its lamps: without one of them everything would need other programs. */
function drawables(object: Object3D | undefined): Mesh[] {
  const found: Mesh[] = [];
  object?.traverse((node) => {
    if ('isMesh' in node || 'isPoints' in node || 'isLine' in node) found.push(node as Mesh);
  });
  return found;
}

/** Sets a property of all of them, and gives each its own value back. */
function change<T extends object, K extends keyof T>(items: T[], key: K, value: T[K]): Undo {
  const were = items.map((item) => item[key]);
  items.forEach((item) => (item[key] = value));
  return () => items.forEach((item, i) => (item[key] = were[i]));
}

const both = (...undos: Undo[]): Undo => () => undos.forEach((undo) => undo());

/** Effects run on until nothing flies any more, unheard. */
function celebrate(effects: Subject['effects']): Undo {
  const { sounds } = effects;
  const pass = (sec: number, step: number) => {
    for (let left = sec; left > 0; left -= step) effects.tick(step);
  };
  effects.sounds = null;
  pass(12, 1 / 20);
  effects.scopa('cpu');
  // The broom is in the middle of the table, with its gold dust around it
  pass(0.8, 1 / 60);
  return () => {
    pass(12, 1 / 20);
    effects.sounds = sounds;
  };
}

/** One after another: what the picture is drawn without. A part that is not there is left out. */
export function trials({ stage, effects, parts }: Subject): Trial[] {
  const { figure, place, table, cards } = parts();
  const lamps: SpotLight[] = [];
  stage.scene.traverse((node) => {
    if ('isLight' in node && node.castShadow) lamps.push(node as SpotLight);
  });
  const all = drawables(stage.scene), hair = drawables(figure).filter((mesh) => mesh.name.includes('pelt'));
  const without = (name: string, meshes: Mesh[]): Trial[] =>
    (meshes.length > 0 ? [{ name: `without ${name}`, change: () => change(meshes, 'visible', false) }] : []);
  return [
    {
      name: 'without shadows',
      change: () => both(change(lamps.map((lamp) => lamp.shadow), 'autoUpdate', false), change(all, 'receiveShadow', false)),
    },
    ...without('opponent', drawables(figure)),
    ...without('his hair', hair),
    ...without('place', drawables(place)),
    ...without('table', drawables(table)),
    ...without('cards', drawables(cards)),
    { name: 'half the pixels', change: () => stage.drawOtherwise({ pixels: 0.5 }) },
    { name: 'no multisampling', change: () => stage.drawOtherwise({ samples: 0 }) },
    { name: 'with broom, sparks', change: () => celebrate(effects) },
  ];
}

/** The chip's own clock. Few browsers let a page read it. */
class ChipClock {
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  /** The returned function stops it, and gives another that reads it. */
  start(): () => () => number | null {
    const { gl, ext } = this;
    const query = ext && gl.createQuery();
    if (!ext || !query) return () => () => null;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    return () => {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      return () => {
        const there = gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(ext.GPU_DISJOINT_EXT);
        const ms = there ? Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1e6 : 0;
        gl.deleteQuery(query);
        // One that is switched off counts nothing
        return ms > 0 ? ms : null;
      };
    };
  }
}

/** Draws `count` pictures of the scene as it is and waits until they are done. */
function take({ stage }: Subject, clock: ChipClock, count: number): Taken {
  const gl = stage.renderer.getContext(), pixel = new Uint8Array(4);
  const finish = () => {
    stage.renderer.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  };
  for (let i = 0; i < BEFORE; i++) stage.render();
  finish();
  const start = performance.now(), stop = clock.start();
  for (let i = 0; i < count; i++) stage.render();
  const asked = performance.now() - start, read = stop();
  finish();
  const done = performance.now() - start;
  return {
    done: done / count,
    asked: asked / count,
    chip: () => {
      const ms = read();
      return ms === null ? null : ms / count;
    },
  };
}

/** The table's own loop has to stand still meanwhile. `null` if nobody looks any more: `gone`. */
export async function measure(subject: Subject, tell: (share: number) => void, gone: () => boolean, run = RUN): Promise<Report | null> {
  const clock = new ChipClock(subject.stage.renderer.getContext() as WebGL2RenderingContext);
  const list = trials(subject);
  const otherwise = async (trial: Trial, count: number) => {
    const undo = trial.change();
    try {
      return take(subject, clock, count);
    } finally {
      undo();
      // The page has to live
      await pause();
    }
  };
  // Once without looking at the clock: then all programs are there
  for (const trial of list) {
    if (gone()) return null;
    await otherwise(trial, 1);
  }
  take(subject, clock, 4);
  const count = Math.min(60, Math.max(2, Math.round(BATCH_MS / take(subject, clock, 4).done)));

  const taken = list.map(() => [] as { whole: Taken; other: Taken }[]);
  const start = performance.now();
  let rounds = 0;
  for (let share = 0; share < 1 || rounds < run.rounds; rounds++) {
    for (const [i, trial] of list.entries()) {
      if (gone()) return null;
      const before = rounds % 2 ? null : take(subject, clock, count);
      const other = await otherwise(trial, count);
      taken[i].push({ whole: before ?? take(subject, clock, count), other });
      share = (performance.now() - start) / 1000 / run.sec;
      tell(Math.min(1, share));
      await pause();
    }
  }
  // The chip's clock tells only when all is done
  await pause(300);
  const read = taken.map((pairs) => pairs.map(({ whole, other }) => ({ whole, other, wholeChip: whole.chip(), otherChip: other.chip() })));
  const every = read.flat(), chips = every.flatMap(({ wholeChip }) => wholeChip ?? []);
  const percent = (other: number, whole: number) => (other / whole - 1) * 100;
  return {
    rounds,
    whole: {
      done: median(every.map(({ whole }) => whole.done)),
      asked: median(every.map(({ whole }) => whole.asked)),
      chip: chips.length > 0 ? median(chips) : null,
    },
    rows: read.map((pairs, i) => {
      const chipChanges = pairs.flatMap(({ wholeChip, otherChip }) => (wholeChip && otherChip ? percent(otherChip, wholeChip) : []));
      return {
        name: list[i].name,
        done: median(pairs.map(({ other }) => other.done)),
        change: median(pairs.map(({ whole, other }) => percent(other.done, whole.done))),
        chipChange: chipChanges.length > 0 ? median(chipChanges) : null,
      };
    }),
  };
}

const signed = (percent: number) => `${percent > 0 ? '+' : ''}${Math.round(percent)} %`.padStart(6);

export function describeReport({ whole, rows, rounds }: Report, heading: string): string {
  const chip = whole.chip !== null;
  return [
    heading,
    `whole picture       ${whole.done.toFixed(2).padStart(6)} ms${chip ? `   chip ${whole.chip!.toFixed(2)} ms` : ''}`,
    ...rows.map((row) => `${row.name.padEnd(20)}${row.done.toFixed(2).padStart(6)} ${signed(row.change)}`
      + (row.chipChange === null ? '' : `   chip ${signed(row.chipChange)}`)),
    `the page asks for   ${whole.asked.toFixed(2).padStart(6)} ms`,
    `${rounds} rounds${chip ? '' : ', the chip\'s clock cannot be read'}`,
  ].join('\n');
}

const CORNER = 'position:absolute;left:0;bottom:22px;z-index:30;font:11px/1.45 ui-monospace,Menlo,monospace;touch-action:manipulation';
const BOX = 'display:block;box-sizing:border-box;margin:0;padding:8px 10px;border:0;font:inherit;color:#fff;background:rgba(0,0,0,.88)';
/** Wide enough for all of a line, and high enough for a thumb. Not where the other button was: whoever taps once more would never see the numbers. */
const CLOSE = `${BOX};width:100%;min-height:48px;font-size:15px;border-radius:0 8px 0 0;border-bottom:1px solid rgba(255,255,255,.35)`;

export class Measuring {
  /** In the corner: either the button that starts a run, or what came out of the last one and the button that puts it away. */
  private readonly corner = document.createElement('div');
  private readonly button = document.createElement('button');
  private readonly close = document.createElement('button');
  private readonly numbers = document.createElement('div');
  private readonly stopWatching: () => void;
  private running = false;
  private left = false;

  constructor(private readonly subject: Subject & { stage: Pick<Stage, 'onFrame'> }, private readonly length = RUN) {
    const { corner, button, close, numbers } = this;
    corner.style.cssText = CORNER;
    corner.dataset.testid = 'table3d-measure';
    button.type = close.type = 'button';
    button.style.cssText = `${BOX};border-radius:0 8px 8px 0`;
    button.addEventListener('click', () => void this.run());
    close.style.cssText = CLOSE;
    close.textContent = 'close';
    close.addEventListener('click', () => this.offer());
    numbers.style.cssText = `${BOX};white-space:pre;border-radius:0 0 8px 0`;
    this.offer();
    // The canvas moves from view to view. Beside the view, not in it: to a screen reader that is one image, with nothing in it to press
    this.stopWatching = subject.stage.onFrame(() => {
      const view = subject.stage.canvas.parentElement;
      if (view && corner.previousElementSibling !== view) view.after(corner);
    });
    document.addEventListener('visibilitychange', this.onLeave);
  }

  private readonly onLeave = () => (this.left = true);

  private offer(): void {
    this.button.textContent = 'measure';
    this.corner.replaceChildren(this.button);
  }

  /** Until it is put away. */
  private show(text: string): void {
    this.numbers.textContent = text;
    this.corner.replaceChildren(this.close, this.numbers);
  }

  private async run(): Promise<void> {
    if (this.running) return;
    const { button, subject } = this, { stage } = subject, { canvas, drawnSize } = stage;
    this.running = true;
    this.left = false;
    stage.stop();
    try {
      const heading = `${stage.quality}  ${drawnSize.width}x${drawnSize.height} of ${canvas.width}x${canvas.height}`;
      button.textContent = 'measuring';
      await pause(50);
      const report = await measure(
        subject, (share) => (button.textContent = `measuring ${Math.round(share * 100)} %`), () => this.left || !canvas.isConnected, this.length,
      );
      if (report) this.show(describeReport(report, heading));
      else this.offer();
    } catch (error) {
      this.show(String(error));
    } finally {
      this.running = false;
      if (canvas.isConnected && !document.hidden) stage.start();
    }
  }

  /** The view goes, and does not take along what stands beside it. */
  hide(): void {
    this.corner.remove();
  }

  dispose(): void {
    this.left = true;
    this.stopWatching();
    document.removeEventListener('visibilitychange', this.onLeave);
    this.hide();
  }
}
