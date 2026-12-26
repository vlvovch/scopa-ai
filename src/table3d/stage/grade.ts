// From light to picture: the glow of bright spots, tone mapping, and the
// final colour grade (display-referred sRGB): a gentle S-curve, warm
// highlights / cool shadows, a vignette. All in one pass: on a phone every
// further pass over the whole window costs as much as a good part of the scene.

import { ShaderMaterial, Vector2, type Texture } from 'three';

export const FULL_WINDOW = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

/**
 * For the pass that writes to the canvas: fine grain, which also hides
 * banding in the dark parts of the picture. It belongs to the screen's own
 * pixels; enlarged with the picture it would look like dirt.
 */
export const GRAIN = /* glsl */ `
  uniform float time;
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  vec3 grain() { return vec3((hash(gl_FragCoord.xy + time * 61.7) - 0.5) * 0.012); }`;

/** How much of each layer of the glow is added, from the narrowest to the widest. */
const GLOW = [0.4224, 0.4992, 0.576, 0.6528, 0.7296];

const FRAGMENT = /* glsl */ `
  uniform sampler2D light;
  uniform float fade;
  varying vec2 vUv;
  ${GRAIN}
  #ifdef GLOWS
    uniform sampler2D glow[${GLOW.length}];
    uniform float glowing;
  #endif
  #include <tonemapping_pars_fragment>

  const float VIGNETTE = 0.32, CONTRAST = 0.1, WARMTH = 0.02;

  void main() {
    vec3 c = texture2D(light, vUv).rgb;
    #ifdef GLOWS
      c += glowing * (${GLOW.map((share, i) => `${share} * texture2D(glow[${i}], vUv).rgb`).join(' + ')});
    #endif
    c = sRGBTransferOETF(vec4(NeutralToneMapping(c), 1.0)).rgb;
    c = clamp(c, 0.0, 1.0);
    c = mix(c, c * c * (3.0 - 2.0 * c), CONTRAST);
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c += WARMTH * mix(vec3(-0.6, -0.1, 0.9), vec3(0.9, 0.25, -0.9), smoothstep(0.05, 0.75, l)) * l;
    vec2 d = (vUv - vec2(0.5, 0.47)) * vec2(1.0, 0.9);
    c *= 1.0 - VIGNETTE * smoothstep(0.25, 0.85, length(d) * 1.25);
    c *= fade;
    #ifdef LAST
      c += grain();
    #endif
    gl_FragColor = vec4(c, 1.0);
  }`;

/** `last`: it writes to the canvas itself; otherwise the picture is still going to be enlarged. */
export function gradeMaterial(glow: Texture[] | null, last: boolean): ShaderMaterial {
  return new ShaderMaterial({
    name: 'TableGrade',
    defines: { ...(glow && { GLOWS: '' }), ...(last && { LAST: '' }) },
    uniforms: {
      light: { value: null },
      glow: { value: glow },
      glowing: { value: 1 },
      toneMappingExposure: { value: 1 },
      fade: { value: 1 },
      time: { value: 0 },
    },
    vertexShader: FULL_WINDOW,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

/** What stays the same for every pass of the glow. */
export const passMaterial = (name: string, fragmentShader: string, defines: Record<string, string | number> = {}): ShaderMaterial =>
  new ShaderMaterial({
    name,
    defines,
    uniforms: { source: { value: null }, texel: { value: new Vector2() } },
    vertexShader: FULL_WINDOW,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
