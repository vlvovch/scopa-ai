// The samples of a multisampled picture are needed until they have been made
// into pixels, and not a moment longer. The chip of a phone draws them in a
// small memory of its own and copies them out unless it is told not to: four
// for every pixel, colour and depth, and that is most of what goes over the
// wires for a picture at the lowest quality. three.js tells it only in one
// browser; here it is told everywhere, once a trial has shown that the picture
// survives it.

import type { WebGLRenderer } from 'three';
import { chipOf } from './chip';

type Context = WebGL2RenderingContext;

/**
 * Those that may be told, and whether of the colours too. Not on Apple's chips:
 * a picture takes an M4 5 % longer at medium and high quality if it has to
 * forget its colours. The depth costs nothing.
 */
const trusted = new WeakMap<WebGLRenderer, { colors: boolean }>();

/** Before the first picture: finds out whether this browser may be told. */
export function tryForgetting(renderer: WebGLRenderer): void {
  const gl = renderer.getContext() as Context;
  if (!gl.invalidateFramebuffer || gl.isContextLost()) return;
  if (survives(gl)) trusted.set(renderer, { colors: !/apple/i.test(chipOf(renderer)) });
  renderer.resetState();
}

/** Whether light can be kept in four bytes for a pixel instead of eight, with so many samples. */
export function canPack(renderer: WebGLRenderer, samples: number): boolean {
  const gl = renderer.getContext() as Context;
  if (!gl.getInternalformatParameter || !gl.getExtension('EXT_color_buffer_float')) return false;
  const counts = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES) as Int32Array | null;
  return !!counts && Math.max(0, ...counts) >= samples;
}

/** To be called right after the scene was drawn into a target: its depth, and its samples if it has any, are not read any more. */
export function forgetSamples(renderer: WebGLRenderer, samples: number): void {
  const told = trusted.get(renderer);
  if (!told) return;
  const gl = renderer.getContext() as Context;
  // three.js leaves the framebuffer with the samples in place
  gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, samples > 0 && told.colors ? [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT] : [gl.DEPTH_ATTACHMENT]);
}

/** Draws a small red and then a green picture with samples, forgets them, and looks whether the picture is still there. */
function survives(gl: Context): boolean {
  const size = 32;
  const samples = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), pixels = gl.createTexture();
  const drawn = gl.createFramebuffer(), kept = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
  gl.bindRenderbuffer(gl.RENDERBUFFER, samples);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 2, gl.RGBA8, size, size);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, samples);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 2, gl.DEPTH_COMPONENT24, size, size);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.bindFramebuffer(gl.FRAMEBUFFER, kept);
  gl.bindTexture(gl.TEXTURE_2D, pixels);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, size, size);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pixels, 0);
  const seen = new Uint8Array(4);
  // Twice: the second picture must not find the holes of the first
  let good = true;
  for (const [red, green] of [[1, 0], [0, 1]]) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
    gl.disable(gl.SCISSOR_TEST);
    gl.colorMask(true, true, true, true);
    gl.depthMask(true);
    gl.clearColor(red, green, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, kept);
    gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawn);
    gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, kept);
    gl.readPixels(size / 2, size / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, seen);
    good &&= seen[0] === red * 255 && seen[1] === green * 255;
  }
  gl.deleteFramebuffer(drawn);
  gl.deleteFramebuffer(kept);
  gl.deleteRenderbuffer(samples);
  gl.deleteRenderbuffer(depth);
  gl.deleteTexture(pixels);
  return good;
}

/**
 * The lamp's shadow map is a picture too, with colours that nobody reads:
 * three.js makes them for every kind of shadow. They are forgotten as well.
 */
export function forgetShadowColors(renderer: WebGLRenderer): void {
  const { shadowMap } = renderer as unknown as { shadowMap: { render?(lights: Lamp[], ...rest: unknown[]): void } };
  const draw = shadowMap.render;
  if (!draw) return;
  shadowMap.render = (lights, ...rest) => {
    draw.call(shadowMap, lights, ...rest);
    const map = lights[0]?.shadow?.map;
    const framebuffer = map && (renderer.properties.get(map) as { __webglFramebuffer?: WebGLFramebuffer }).__webglFramebuffer;
    if (!framebuffer || !trusted.has(renderer)) return;
    const gl = renderer.getContext() as Context;
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(map as never);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    renderer.setRenderTarget(target);
  };
}

interface Lamp {
  shadow?: { map: object | null };
}
