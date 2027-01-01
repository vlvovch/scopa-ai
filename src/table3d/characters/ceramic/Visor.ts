// The enamel, metal and curved display share a single surface. Drawing the
// eyes beneath its reflections keeps the same silhouette in every pose.

import { MathUtils, MeshStandardMaterial, Vector3, Vector4 } from 'three';
import type { AndroidLook } from '../android/bodyLook';
import { HOLD_BACK } from '../android/light';
import type { Humanoid } from '../rig/Humanoid';
import type { Player } from './plan';

const DECLARE = /* glsl */ `
varying vec3 vShell;
uniform vec4 leftEye, rightEye; // centre, openness, curvature
uniform vec3 display; // time, speech level, light travelling across the temple
#ifdef CLAUDE
  const vec3 metal = vec3(0.68, 0.197, 0.053), glassTint = vec3(0.019, 0.007, 0.005);
  const vec3 ink = vec3(1.85, 0.63, 0.105), accent = vec3(1.0, 0.86, 0.21);
#elif defined(GEMINI)
  uniform vec3 sky;
  const vec3 metal = vec3(0.51, 0.52, 0.69), glassTint = vec3(0.009, 0.007, 0.069);
  const vec3 ink = vec3(0.078, 0.99, 1.63), accent = vec3(1.15, 0.23, 1.6);
#elif defined(OPENROUTER)
  const vec3 metal = vec3(0.78, 0.26, 0.115), glassTint = vec3(0.004, 0.017, 0.025);
  const vec3 ink = vec3(1.95, 0.70, 0.12), accent = vec3(0.76, 0.25, 1.88);
#else
  const vec3 metal = vec3(0.74, 0.36, 0.086), glassTint = vec3(0.005, 0.009, 0.018);
  const vec3 ink = vec3(0.225, 1.0, 0.65), accent = vec3(0.13, 0.57, 1.0);
#endif
float glass = 0.0, trim = 0.0;
vec3 shine = vec3(0.0);

float inside(float distanceToEdge) {
  float w = clamp(0.58 * fwidth(distanceToEdge), 0.001, 0.045);
  return 1.0 - smoothstep(-w, w, distanceToEdge);
}

float roundedBox(vec2 p, vec2 size, float r) {
  vec2 q = abs(p) - size + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// The bend ends with the eye: the glow would follow it as an arc right across the glass.
float bend(float x, float halfWidth) {
  float within = min(abs(x), halfWidth);
  return within * within;
}

// A capsule turns into a shallow crescent when it closes.
float eye(vec2 uv, vec4 state) {
  vec2 p = uv - state.xy;
  float open = state.z;
  float shut = 1.0 - smoothstep(0.0, 0.66, open);
  vec2 size = vec2(0.094 + 0.083 * shut, 0.033 + 0.155 * open);
  #ifdef CLAUDE
    size.x += 0.018 + 0.05 * shut;
    p.y += state.w * shut * (bend(p.x, size.x) - 0.018) * 2.46;
    size.y *= 1.0 + shut * (0.36 - 0.8 * smoothstep(0.04, size.x, abs(p.x)));
    float d = roundedBox(p, size, min(size.x, size.y));
  #elif defined(OPENROUTER)
    // Curved slits with a slight outward cant, softening into arcs on a blink.
    p.x -= sign(state.x) * p.y * 0.13 * (1.0 - shut);
    p.y += state.w * shut * (min(p.x * p.x, 0.04) - 0.012) * 2.05;
    size.x += 0.014;
    float d = roundedBox(p, size, min(size.x * 0.82, size.y));
  #elif defined(GEMINI)
    vec2 oval = size * vec2(1.22, 1.08);
    p.y += state.w * shut * (bend(p.x, oval.x) - 0.008) * 1.9;
    float d = (length(p / oval) - 1.0) * min(size.x, size.y);
  #else
    p.y += state.w * shut * (bend(p.x, size.x) - 0.008) * 1.7;
    float d = roundedBox(p, size, min(size.x, size.y));
  #endif
  #ifdef GEMINI
    // Beside a closed eye the oval's distance grows far too slowly for the glow
    float away = roundedBox(p, oval, min(size.x, size.y));
  #else
    float away = d;
  #endif
  return (0.995 - 0.10 * smoothstep(-0.05, 0.0, d)) * inside(d) + 0.105 * exp(-max(away, 0.0) * 16.0);
}

// Three fine threads with a common envelope, just visible at rest.
vec3 ribbon(vec2 p) {
  float amp = display.y, x = p.x;
  float envelope = 1.0 - smoothstep(0.1, 0.71, abs(x));
  float phase = display.x * 4.0;
  float y = p.y + 0.425 - 0.066 * x * x;
  float height = (0.018 + 0.06 * amp) * envelope * envelope;
  vec3 d = abs(y - height * sin(x * vec3(7.0, 8.0, 5.0) + phase * vec3(1.0, -0.7, 0.55)));
  float width = max(0.009, fwidth(y) * 0.56);
  vec3 line = exp(-d / width) * (0.009 / width);
  #ifdef GPT
    float base = 0.070;
  #else
    float base = 0.0;
  #endif
  return envelope * (base + 0.76 * amp) *
    (line.x * ink + line.y * accent + line.z * mix(ink, vec3(1.0), 0.4));
}

#ifdef GEMINI
// The little constellation stays high on the glass, above even a startled look.
float star(vec2 p, float r) {
  vec2 q = abs(p);
  return inside(max(q.x, q.y) + 3.0 * min(q.x, q.y) - r);
}
vec3 constellation(vec2 p) {
  p.x += 0.065 * sin(display.x * 0.58);
  float s = star(p - vec2(-0.61, 0.43), 0.026) + star(p - vec2(0.26, 0.48), 0.028)
          + star(p - vec2(-0.27, 0.55), 0.024) + star(p - vec2(0.49, 0.69), 0.021)
          + star(p - vec2(0.02, 0.77), 0.055) + star(p - vec2(-0.82, 0.64), 0.02);
  float glow = 0.78 + 0.32 * sin(14.0 * p.x + display.x * 2.2 + display.z);
  float comet = star(p - mix(vec2(0.86, 0.86), vec2(-0.76, 0.38), sky.y), 0.056);
  vec3 stars = vec3(0.84, 1.05, 2.1) * (s * glow * (1.2 + sky.x) + comet * sin(3.14159 * sky.y));
  return stars + mix(ink, accent, 0.5 + 0.5 * sky.z) * (0.018 + 0.053 * abs(sky.z)) * smoothstep(0.1, 0.94, p.y);
}
#endif

// A tapered tile of the card fan, measured along and across its centre line.
float tile(vec2 p, vec2 axis) {
  vec2 q = vec2(dot(p, vec2(axis.y, -axis.x)), dot(p, axis));
  return roundedBox(q - vec2(0.0, 0.35), vec2(0.006 + 0.154 * q.y, 0.145), 0.035);
}
`;

const FINISH = /* glsl */ `
#include <color_fragment>
{
  vec3 p = vShell;
  // Azimuth follows the curve round to the temples. Keep the seam at the back.
  vec2 uv = vec2(atan(p.x, p.z + 0.03), p.y);
  if (p.z > -0.18) {
    #ifdef CLAUDE
      vec2 q = abs(vec2(uv.x / 1.116, (uv.y + 0.028) / 0.652));
      float edge = (pow(pow(q.x, 2.38) + pow(q.y, 2.38), 1.0 / 2.38) - 1.0) * 0.77;
    #elif defined(OPENROUTER)
      // The high corner under the cable parting gives the visor a raised brow.
      float arch = uv.y + 0.051 - 0.078 * uv.x - 0.064 * uv.x * uv.x;
      vec2 lens = vec2(uv.x - 0.035 + 0.06 * arch, arch);
      float edge = roundedBox(lens, vec2(0.978 + 0.13 * arch, 0.575),
                              mix(0.43, 0.225, smoothstep(-0.3, 0.38, lens.x + arch)));
      float enamel = inside(edge - 0.109 - 0.054 * uv.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.003, 0.11, 0.126), enamel);
    #elif defined(GEMINI)
      // Let the glass sweep up the temples. Round it off just short of the crown.
      float side = abs(uv.x) - 1.062 - uv.y * 0.445;
      float crown = 0.128 - p.z;
      float corner = max(0.0, 0.29 - abs(side - crown));
      float edge = max(max(side, crown) + corner * corner / 1.16, -0.971 - uv.y + 0.41 * uv.x * uv.x);
    #else
      float edge = roundedBox(vec2(uv.x, uv.y + 0.077 - 0.048 * uv.x * uv.x),
                            vec2(0.917 + 0.084 * uv.y, 0.59), mix(0.40, 0.244, smoothstep(-0.25, 0.1, uv.y)));
    #endif
    glass = inside(edge);
    trim = inside(abs(edge - 0.008) - 0.017);
    if (edge < 0.04) {
      #ifdef GEMINI
        shine = glass * (accent * eye(uv, leftEye) + ink * eye(uv, rightEye) + ribbon(uv) + constellation(uv));
      #elif defined(OPENROUTER)
        shine = glass * (ink * eye(uv, leftEye) + accent * eye(uv, rightEye) + ribbon(uv));
      #else
        shine = glass * (ink * (eye(uv, leftEye) + eye(uv, rightEye)) + ribbon(uv));
      #endif
    }
    #ifdef GPT
    if (uv.x > 0.55 && uv.y > 0.2 && uv.y < 0.92) {
      vec2 fan = uv - vec2(0.96, 0.363);
      vec3 tiles = vec3(tile(fan, vec2(-0.26, 0.966)), tile(fan, vec2(0.335, 0.942)), tile(fan, vec2(0.812, 0.584)));
      float d = min(min(tiles.x, tiles.y), tiles.z);
      trim = max(trim, inside(abs(d) - 0.015));
      float glaze = inside(d);
      float which = d == tiles.x ? 0.0 : (d == tiles.y ? 1.0 : 2.0);
      float lit = smoothstep(0.0, 0.5, display.z - which);
      shine += glaze * ink * (0.045 + lit * 0.83);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.004, 0.23, 0.205), glaze);
    }
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, glassTint, glass);
    diffuseColor.rgb = mix(diffuseColor.rgb, metal, trim);
    shine += vec3(0.004, 0.008, 0.015) * glass;
    shine += vec3(0.15, 0.097, 0.055) * (1.0 - glass) * smoothstep(0.4, 0.78, -p.y);
  }
}`;

export class Visor {
  private readonly material: MeshStandardMaterial;
  private readonly sky = new Vector3();
  private readonly left = new Vector4();
  private readonly right = new Vector4();
  private readonly display = new Vector3();
  private progress = 0;

  constructor(private readonly figure: Humanoid, private readonly id: Player, shell: AndroidLook['shell']) {
    this.material = new MeshStandardMaterial({ color: shell.color, roughness: shell.roughness, envMapIntensity: 0.62 });
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        centre: { value: new Vector3(...figure.spec.plan.head) },
        sky: { value: this.sky },
        leftEye: { value: this.left }, rightEye: { value: this.right }, display: { value: this.display },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec3 centre; varying vec3 vShell;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShell = position - centre;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `#define ${id.toUpperCase()}\n${DECLARE}\nvoid main() {`)
        .replace('#include <color_fragment>', FINISH)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.18, max(glass, trim));')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(glass * 0.7, trim * 0.78);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += shine;')
        .replace('vec3 totalDiffuse =', `reflectedLight.directSpecular *= 1.0 - 0.88 * glass;\nreflectedLight.indirectSpecular *= 1.0 - 0.4 * glass;\n${HOLD_BACK}`);
    };
    this.material.customProgramCacheKey = () => `table3d-${id}-visor`;
    figure.meshes.visor.material = this.material;
  }

  update(dt: number, time: number): void {
    const f = this.figure;
    const gaze = f.gaze;
    const x = (gaze.left.y + gaze.right.y) * 0.25;
    // Keep a strip of glass clear below the eyes, even looking down at a full fan.
    const y = -0.025 + gaze.pitch * 0.15;
    const squint = f.value('squint');
    const lift = f.value('browTilt') < -0.4 && f.value('frown') > 0.1 ? -1 : 1;
    const open = 1 - gaze.blink;
    const claude = this.id === 'claude';
    const smile = claude ? Math.max(0, f.value('smileL') + f.value('smileR') - 0.8) : 0;
    const pinch = 1.25 * squint + 0.48 * f.value('frown') + 1.43 * smile;
    const spacing = claude ? 0.445 : this.id === 'openrouter' ? 0.397 : 0.377;
    this.left.set(x + spacing, Math.max(-0.1, y + f.value('browL') * 0.058),
      open * MathUtils.clamp(f.value('lidL') * 1.38 - pinch, 0, 1.25), lift);
    this.right.set(x - spacing, Math.max(-0.1, y + f.value('browR') * 0.058),
      open * MathUtils.clamp(f.value('lidR') * 1.38 - pinch, 0, 1.25), lift);
    if (this.id === 'gemini') this.sky.set(f.value('wag'), MathUtils.clamp(f.value('prop2'), 0, 1), f.value('prop3'));
    const thinking = MathUtils.clamp(f.value('prop'), 0, 1);
    this.progress = thinking < 0.1 ? 0 : (this.progress + dt * 2.8) % 4;
    this.display.set(time, MathUtils.clamp(f.speechBlend * f.value('jaw') * 1.9, 0, 1), this.progress * thinking);
  }

  dispose(): void {
    this.material.dispose();
  }
}
