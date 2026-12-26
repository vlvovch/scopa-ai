// For testers: with ?stats=1 in the address a small line in the corner of the
// 3D table says how it runs, for example
//
//   58 fps  medium -glow  2.25/2.63  4.1 ms  Mali-G715
//
// pictures a second; the tier, and what 'auto' does without (`-glow`: the
// extras, `-px`, `-px2`: pixels); pixels drawn / of the screen for one of the
// page's; what a picture takes on the page's own thread; the graphics chip, if
// the browser tells. Numbers for developers, so nothing here is translated.

import type { WebGLRenderer } from 'three';
import type { QualityLevel } from '../contract';
import { asksForStats } from '../ui/load';
import type { PixelSize } from './Picture';
import type { Saving } from './quality';

/** Seconds between two readings. */
const EVERY = 0.5;

interface Stage {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: WebGLRenderer;
  readonly quality: QualityLevel;
  readonly savings: Saving;
  readonly size: { width: number };
  readonly drawnSize: PixelSize;
}

function chipOf(renderer: WebGLRenderer): string {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  // ANGLE wraps it: "ANGLE (ARM, Mali-G715, OpenGL ES 3.2)"
  return /^ANGLE \([^,]*, (?:ANGLE Metal Renderer: )?([^,]*)/.exec(name)?.[1].trim() ?? name;
}

export class Readout {
  static readonly asked = asksForStats;
  private readonly line = document.createElement('div');
  private readonly chip: string;
  private frames = 0;
  private elapsed = 0;
  private busy = 0;

  constructor(private readonly stage: Stage) {
    this.chip = chipOf(stage.renderer);
    this.line.style.cssText = 'position:absolute;left:0;bottom:0;padding:1px 5px;pointer-events:none;white-space:nowrap;'
      + 'font:10px/1.4 ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,.55);border-radius:0 5px 0 0';
    this.line.setAttribute('aria-hidden', 'true');
    this.line.dataset.testid = 'table3d-stats';
  }

  /** `sec` since the last picture, of which the page worked `ms` for this one. */
  frame(sec: number, ms: number): void {
    this.frames++;
    this.elapsed += sec;
    this.busy += ms;
    if (this.elapsed < EVERY) return;
    const { canvas, quality, savings, size, drawnSize } = this.stage;
    // The canvas moves from view to view
    if (this.line.parentElement !== canvas.parentElement) canvas.after(this.line);
    this.line.textContent = [
      `${Math.round(this.frames / this.elapsed)} fps`,
      quality + (savings.extras ? ' -glow' : '') + ['', ' -px', ' -px2'][savings.pixels],
      `${(drawnSize.width / size.width).toFixed(2)}/${devicePixelRatio.toFixed(2)}`,
      `${(this.busy / this.frames).toFixed(1)} ms`,
      this.chip,
    ].join('  ');
    this.frames = this.elapsed = this.busy = 0;
  }

  dispose(): void {
    this.line.remove();
  }
}
