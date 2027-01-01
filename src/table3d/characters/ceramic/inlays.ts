// Analytic enamel and metal inlays. Using the chest's rest coordinates keeps
// the edges flush through every pose, without separate geometry or textures.
import type { Player } from './plan';

// A trefoil repeats every 120 degrees. Sample one arch once, then reflect
// it for the crossing strand. The other two sectors use the same points.
const STEPS = 18;
const arch = Array.from({ length: STEPS + 1 }, (_, i) => {
  const t = (Math.PI * i) / (3 * STEPS);
  const x = 0.317 * Math.sin(t) + 0.598 * Math.sin(2 * t);
  const y = -0.317 * Math.cos(t) + 0.598 * Math.cos(2 * t);
  return `vec2(${x.toFixed(7)}, ${y.toFixed(7)})`;
});

const marks: Record<Player, string> = {
  // Sol: one mint ribbon passing over and under itself three times.
  gpt: /* glsl */ `
    const vec2 arc[${arch.length}] = vec2[${arch.length}](${arch.join(', ')});
    const float h = 0.8660254; // sin(120 degrees)
    vec2 v = p + vec2(0.0, 0.074);
    // Rotate into the sector clockwise from twelve to four o'clock.
    if (v.y < -0.5773503 * abs(v.x)) {
      v = mat2(-0.5, h, -h, -0.5) * v;
    } else if (v.x < 0.0) {
      v = mat2(-0.5, -h, h, -0.5) * v;
    }
    vec2 reflected = mat2(0.5, h, h, -0.5) * v;
    // Each pair holds the front and back strands, respectively.
    vec2 best = vec2(16.0), along = vec2(0.0);
    for (int i = 0; i < ${STEPS}; ++i) {
      vec2 segment = arc[i + 1] - arc[i];
      vec2 a = v - arc[i], b = reflected - arc[i];
      vec2 t = clamp(vec2(dot(a, segment), dot(b, segment)) / dot(segment, segment), 0.0, 1.0);
      a -= t.x * segment;
      b -= t.y * segment;
      vec2 dist2 = vec2(dot(a, a), dot(b, b));
      along = mix(along, float(i) + t, lessThan(dist2, best));
      best = min(best, dist2);
    }
    vec2 edgeDist = sqrt(best) - 0.119;
    // Leave room for the metal rim where the lower strand disappears.
    if (edgeDist.x < 0.081) edgeDist.y = max(edgeDist.y, 0.072 - edgeDist.x);
    d = min(edgeDist.x, edgeDist.y);
    float phase = (edgeDist.x <= edgeDist.y ? along.x : -along.y) * (PI / ${STEPS}.0);
    float lift = sin(phase);
    enamel = mix(vec3(0.003, 0.232, 0.171), vec3(0.027, 0.884, 0.627), smoothstep(-1.0, 1.0, lift));
    enamel += vec3(0.021, 0.075, 0.065) * smoothstep(0.2, 1.0, cos(phase));
    pulse = 0.88 + 0.12 * cos(2.0 * lightTime + lift);
  `,
  // Claude: seven coral rays above a rising sun and its reflection.
  claude: /* glsl */ `
    vec2 v = p + vec2(0.0, 0.19);
    float fan = 5.0;
    for (int i = 0; i < 7; ++i) {
      float angle = (float(i) - 3.0) * 0.427;
      vec2 ray = vec2(sin(angle), cos(angle));
      float along = dot(v, ray);
      float across = dot(v, vec2(ray.y, -ray.x));
      float tip = 1.02 - 0.105 * mod(float(i + 1), 2.0) + 0.028 * sin(float(i) * 3.43);
      vec2 q = vec2(abs(across) - (0.032 + 0.064 * along), max(0.43 - along, along - tip + across * 0.31));
      fan = min(fan, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.029);
    }
    float r = length(v);
    float sun = max(r - 0.333, -0.02 - v.y);
    float horizon = length(vec2(max(abs(p.x) - 0.783, 0.0), p.y + 0.32)) - 0.077;
    float reflection = length(vec2(max(abs(p.x) - 0.462, 0.0), p.y + 0.593)) - 0.068;
    d = min(min(fan, sun), min(horizon, reflection));
    enamel = mix(vec3(1.0, 0.295, 0.037), vec3(1.0, 0.115, 0.028), smoothstep(0.46, 1.12, r));
    if (d == sun) enamel = vec3(1.0, 0.47, 0.056);
    if (d == horizon || d == reflection) enamel = mix(vec3(0.78, 0.073, 0.018), vec3(1.0, 0.182, 0.045), p.x + 0.5);
    pulse = 1.0 - 0.24 * smoothstep(0.2, 0.8, r);
  `,
  // Gemini: two faceted stars in the colours of the eyes.
  gemini: /* glsl */ `
    vec2 a = (p - vec2(-0.414, -0.143)) / vec2(0.522, 0.824);
    vec2 b = (p - vec2(0.450, 0.189)) / vec2(0.478, 0.746);
    vec2 q = abs(a), s = abs(b);
    float left = (q.x + q.y + 0.88 * q.x * q.y - 1.0) * 0.39;
    float right = (s.x + s.y + 0.88 * s.x * s.y - 1.0) * 0.35;
    d = min(left, right) - 0.018;
    vec2 facet = left < right ? a : b;
    vec3 inner = left < right ? vec3(0.17, 0.91, 1.0) : vec3(0.87, 0.43, 1.0);
    vec3 outer = left < right ? vec3(0.021, 0.19, 0.9) : vec3(0.212, 0.028, 0.951);
    float shade = clamp(0.39 + 0.22 * facet.y - 0.23 * facet.x + 0.33 * sign(facet.x * facet.y), 0.02, 0.94);
    enamel = mix(outer, inner, shade);
    enamel += vec3(0.36, 0.36, 0.59) * exp(-9.0 * dot(facet, facet));
    pulse = 0.9 + 0.1 * sin(3.0 * lightTime + facet.y);
  `,
  // Relay: three paths meet at a copper switch. The lit path follows the
  // active cable. Fold the two outer paths together to draw their curves.
  openrouter: /* glsl */ `
    vec2 v = vec2(p.x + 0.225, abs(p.y));
    float t = clamp(v.x / 0.78, 0.0, 1.0);
    float arc = 0.61 * smoothstep(0.0, 1.0, t);
    float slope = 4.69 * t * (1.0 - t);
    float curve = (v.y - arc) * inversesqrt(1.0 + slope * slope);
    float spur = max(abs(curve) - 0.09, max(-v.x, v.x - 1.0));
    float line = length(vec2(p.x - clamp(p.x, -0.89, 0.78), p.y)) - 0.09;
    float tip = abs(v.y - 0.61);
    float arrow = max(0.608 - p.x, p.x - 1.01 + 1.55 * min(tip, v.y));
    float hub = length(vec2(v.x, p.y));
    float path = min(min(spur, line), arrow - 0.018);
    d = min(hub - 0.257, path);
    float branch = spur < line || (arrow < 0.09 && tip < v.y) ? sign(p.y) : 0.0;
    vec3 teal = vec3(0.002, 0.22, 0.24);
    float slopeLight = smoothstep(-0.03, 0.055, (spur < line ? curve * sign(p.y) : p.y));
    enamel = mix(teal, vec3(0.036, 0.90, 0.85), 0.28 + 0.34 * t + 0.32 * slopeLight);
    float chosen = 1.0 - step(0.5, abs(mod(route.x, 3.0) - 1.0 - branch));
    float arrival = smoothstep(0.49, 0.95, route.y);
    float delta = v.x - 1.25 * (1.0 - arrival);
    float flash = route.z * smoothstep(0.44, 0.56, route.y) * exp(-11.0 * delta * delta);
    enamel += vec3(0.52, 0.75, 0.65) * chosen * flash * step(0.0, v.x);
    float bezel = 1.0 - smoothstep(0.256 - aa, 0.256 + aa, hub);
    float lens = 1.0 - smoothstep(0.161 - aa, 0.161 + aa, hub);
    enamel = mix(enamel, vec3(0.22, 0.069, 0.021), bezel);
    enamel = mix(enamel, vec3(1.0, 0.41, 0.058) + vec3(0.6, 0.5, 0.2) * flash, lens);
    pulse = 0.82 + 0.40 * flash;
  `,
};

export function inlay(id: Player): string {
  return /* glsl */ `
    vec2 p = (vRestPosition.xy - heartAt.xy) / 0.338;
    float aa = clamp(length(fwidth(p)) * 0.4, 0.008, 0.22);
    if (vRestPosition.z > 0.15 && max(abs(p.x), abs(p.y)) < 1.33) {
      float d, pulse = 1.0;
      vec3 enamel;
      ${marks[id]}
      float rim = 1.0 - smoothstep(0.037 - aa, 0.037 + aa, d);
      float fill = 1.0 - smoothstep(-aa, aa, d);
      float edge = smoothstep(-0.074 - aa, -0.018 + aa, d);
      vec3 metal = mix(vec3(0.024, 0.012, 0.008), trimColor, 0.35 + 0.25 * sin(p.y * 7.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, metal, rim);
      diffuseColor.rgb = mix(diffuseColor.rgb, enamel * (0.62 - 0.38 * edge), fill);
      matterA.x = mix(matterA.x, 0.21, rim);
      matterB.y = mix(matterB.y, 0.74 - 0.53 * fill, rim);
      totalEmissiveRadiance += enamel * fill * (0.40 + lightLevel * 0.85 * pulse) * (1.0 - 0.58 * edge);
    }`;
}
