// Final colour grade, applied after tone mapping (display-referred sRGB):
// a gentle S-curve, warm highlights / cool shadows, vignette and fine grain
// (the grain also hides banding in the dark parts of the picture).

export const GradeShader = {
  name: 'TableGrade',
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    vignette: { value: 0.32 },
    contrast: { value: 0.1 },
    warmth: { value: 0.02 },
    grain: { value: 0.012 },
    fade: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time, vignette, contrast, warmth, grain, fade;
    varying vec2 vUv;
    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 s = c * c * (3.0 - 2.0 * c);
      c = mix(c, s, contrast);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c += warmth * mix(vec3(-0.6, -0.1, 0.9), vec3(0.9, 0.25, -0.9), smoothstep(0.05, 0.75, l)) * l;
      vec2 d = (vUv - vec2(0.5, 0.47)) * vec2(1.0, 0.9);
      c *= 1.0 - vignette * smoothstep(0.25, 0.85, length(d) * 1.25);
      c *= fade;
      c += (hash(gl_FragCoord.xy + time * 61.7) - 0.5) * grain;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
