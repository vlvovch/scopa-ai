import type { WebGLRenderer } from 'three';

/** The name of the graphics chip, as far as the browser tells: `Mali-G710`, `Apple GPU`. */
export function chipOf(renderer: WebGLRenderer): string {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  // ANGLE wraps it: "ANGLE (ARM, Mali-G715, OpenGL ES 3.2)"
  return /^ANGLE \([^,]*, (?:ANGLE Metal Renderer: )?([^,]*)/.exec(name)?.[1].trim() ?? name;
}
