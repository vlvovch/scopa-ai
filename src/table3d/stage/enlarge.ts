// The last pass when fewer pixels were drawn than the screen has. The browser
// would enlarge the picture by mixing neighbours, which smears every edge.
// This reads sixteen pixels around the spot and gives the outer ones a
// negative share (cubic interpolation), so that an edge stays as steep as it
// was drawn, or a little steeper.

import { ShaderMaterial, Vector2 } from 'three';
import { FULL_WINDOW, GRAIN } from './grade';

/** The negative share: -0.5 keeps edges as they were drawn (Catmull-Rom), below that they get crisper. */
const CRISP = -0.72;
/** How much of what overshoots beside an edge may stay: none looks flat, all of it draws outlines. */
const OVERSHOOT = 0.3;
/**
 * Pixels that differ by less than this (0..1) have no edge between them: the
 * blurred place behind the table, the white of a card. There the mean of them
 * is as good, and more than half of the reading is saved.
 */
const EVEN = 4.5 / 255;

const FRAGMENT = /* glsl */ `
  uniform sampler2D picture;
  uniform vec2 size;
  varying vec2 vUv;
  ${GRAIN}

  /** Shares of the four pixels in a row; f is the way from the second to the third. */
  void shares(vec2 f, out vec2 before, out vec2 inner, out vec2 after, out vec2 lean) {
    const float A = ${CRISP.toFixed(3)};
    vec2 g = 1.0 - f;
    before = A * f * g * g;
    after = A * g * f * f;
    vec2 near = ((A + 2.0) * f - (A + 3.0)) * f * f + 1.0;
    // The two in the middle are read at once, between them
    inner = 1.0 - before - after;
    lean = (inner - near) / inner;
  }

  vec3 look(vec2 at) { return textureLod(picture, at / size, 0.0).rgb; }

  void main() {
    vec2 at = vUv * size - 0.5;
    vec2 first = floor(at), way = at - first;
    ivec2 last = ivec2(size) - 1, cell = ivec2(first);
    vec3 a = texelFetch(picture, clamp(cell, ivec2(0), last), 0).rgb;
    vec3 b = texelFetch(picture, clamp(cell + ivec2(1, 0), ivec2(0), last), 0).rgb;
    vec3 c = texelFetch(picture, clamp(cell + ivec2(0, 1), ivec2(0), last), 0).rgb;
    vec3 d = texelFetch(picture, clamp(cell + 1, ivec2(0), last), 0).rgb;
    vec3 low = min(min(a, b), min(c, d)), high = max(max(a, b), max(c, d)), apart = high - low;
    vec3 seen;
    if (max(apart.r, max(apart.g, apart.b)) < ${EVEN.toFixed(4)}) seen = mix(mix(a, b, way.x), mix(c, d, way.x), way.y);
    else {
      vec2 before, inner, after, lean;
      shares(way, before, inner, after, lean);
      vec2 middle = first + 0.5 + lean;
      // The four corners count for next to nothing and are left out
      vec3 sum = look(middle) * inner.x * inner.y
        + look(vec2(first.x - 0.5, middle.y)) * before.x * inner.y
        + look(vec2(first.x + 2.5, middle.y)) * after.x * inner.y
        + look(vec2(middle.x, first.y - 0.5)) * inner.x * before.y
        + look(vec2(middle.x, first.y + 2.5)) * inner.x * after.y;
      sum /= inner.x * inner.y + (before.x + after.x) * inner.y + inner.x * (before.y + after.y);
      // Nothing much brighter or darker than what was drawn right here
      seen = mix(clamp(sum, low, high), sum, ${OVERSHOOT.toFixed(2)});
    }
    gl_FragColor = vec4(seen + grain(), 1.0);
  }`;

export function enlargeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'TableEnlarge',
    uniforms: { picture: { value: null }, size: { value: new Vector2(1, 1) }, time: { value: 0 } },
    vertexShader: FULL_WINDOW,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}
