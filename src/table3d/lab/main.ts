// Dev-only workbench: /lab3d.html?lab=<name>&... loads ./<name>.lab.ts.
//
// By default a lab animates in real time. With ?t=<seconds> nothing moves on
// its own: the lab fast-forwards to that moment and draws one frame, so a
// screenshot is repeatable. window.__lab.seek(t) goes further from there
// (forward only), window.__lab.ready turns true once the first frame is up.

import { Stage } from '../stage/Stage';
import type { QualitySetting } from '../contract';

export interface LabContext {
  stage: Stage;
  params: URLSearchParams;
  container: HTMLElement;
  /** Add a button (or anything else) to the panel in the corner. */
  button(label: string, onClick: () => void): void;
}

export interface LabHandle {
  ready: boolean;
  time: number;
  stage: Stage;
  /** Fast-forward to `time` in small steps and draw. */
  seek(time: number): void;
  /** Labs put their objects here, for use from the console and screenshots. */
  [key: string]: unknown;
}

declare global {
  interface Window {
    __lab: LabHandle;
  }
}

const labs = import.meta.glob<{ default: (ctx: LabContext) => void | Promise<void> }>('./*.lab.ts');

async function main() {
  const params = new URLSearchParams(location.search);
  const container = document.getElementById('lab')!;
  const panel = document.getElementById('panel')!;
  const name = params.get('lab');
  const load = name ? labs[`./${name}.lab.ts`] : undefined;
  if (!load) {
    container.innerHTML = Object.keys(labs)
      .map((path) => path.slice(2, -7))
      .map((lab) => `<p><a style="color:#8cf" href="?lab=${lab}">${lab}</a></p>`)
      .join('');
    return;
  }
  if (params.has('nopanel')) document.body.classList.add('hide-panel');
  const fixedTime = params.has('t') ? Number(params.get('t')) : null;
  const stage = new Stage({
    manual: fixedTime !== null,
    quality: (params.get('quality') as QualitySetting | null) ?? 'high',
  });
  container.appendChild(stage.canvas);
  const resize = () => stage.resize(container.clientWidth, container.clientHeight);
  resize();
  window.addEventListener('resize', resize);
  const handle: LabHandle = {
    ready: false,
    time: 0,
    stage,
    seek(time) {
      while (stage.time < time - 1e-6) stage.advance(Math.min(1 / 60, time - stage.time));
      stage.render();
      handle.time = stage.time;
    },
  };
  window.__lab = handle;
  await (await load()).default({
    stage,
    params,
    container,
    button(label, onClick) {
      const el = document.createElement('button');
      el.textContent = label;
      el.onclick = onClick;
      panel.appendChild(el);
    },
  });
  if (fixedTime !== null) handle.seek(fixedTime);
  else stage.start();
  handle.ready = true;
}

void main();
