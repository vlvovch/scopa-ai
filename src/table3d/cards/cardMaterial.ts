// Card stock as a material: the printed faces, the pale core at the edge, a
// gentle bend, a satin sheen, and light that never lets the print go dark or
// burn out, whatever lamps a venue brings along.

import {
  type IUniform, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, type Texture,
} from 'three';
import { CARD_CORNER, CARD_H, CARD_W } from '../space';
import { FACE_COLS, FACE_ROWS } from './cardTextures';

const glsl = (value: number) => value.toFixed(5);

/** Per card: `aFace` its cell in the face texture (-1: shows the back on both sides), `aState` = bend, held, dim, glow, `aMark` how much of the glow is copper. */
const VERTEX_HEAD = /* glsl */ `
attribute float part;
attribute float aFace;
attribute vec4 aState;
attribute float aMark;
varying vec2 vCard;
varying vec4 vState;
flat varying float vMark;
flat varying float vPart;
flat varying float vFace;
`;

const BEND = /* glsl */ `
  float along = position.y / ${glsl(CARD_H / 2)};
  transformed.z += aState.x * (along * along - 0.33);
`;

const BEND_NORMAL = /* glsl */ `
  float slope = aState.x * 2.0 * position.y / ${glsl((CARD_H / 2) ** 2)};
  objectNormal = normalize(objectNormal - vec3(0.0, slope * objectNormal.z, 0.0));
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uFaces;
uniform sampler2D uBack;
varying vec2 vCard;
varying vec4 vState;
flat varying float vMark;
flat varying float vPart;
flat varying float vFace;

const vec2 CARD = vec2(${glsl(CARD_W)}, ${glsl(CARD_H)});

/** Distance to the card's outline, in card units; positive inside. */
float inset(vec2 uv) {
  vec2 q = abs(uv - 0.5) * CARD - (CARD * 0.5 - ${glsl(CARD_CORNER)});
  return ${glsl(CARD_CORNER)} - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
}

/** The colour of the card itself; shading comes later. */
vec3 printed(vec2 uv, vec2 dx, vec2 dy) {
  if (vPart > 1.5) return vec3(0.89, 0.83, 0.71);
  bool front = vPart < 0.5;
  vec2 p = front ? uv : vec2(1.0 - uv.x, uv.y);
  vec2 sx = front ? dx : vec2(-dx.x, dx.y);
  vec2 sy = front ? dy : vec2(-dy.x, dy.y);
  vec3 color;
  if (front && vFace > -0.5) {
    vec2 grid = vec2(${glsl(FACE_COLS)}, ${glsl(FACE_ROWS)});
    vec2 cell = vec2(mod(vFace, grid.x), floor(vFace / grid.x));
    vec2 at = (vec2(cell.x, grid.y - 1.0 - cell.y) + clamp(p, 0.004, 0.996)) / grid;
    // Slightly sharper than the mip level calls for: cards are read, not admired
    color = textureGrad(uFaces, at, sx * 0.72 / grid, sy * 0.72 / grid).rgb;
  } else {
    color = textureGrad(uBack, clamp(p, 0.004, 0.996), sx * 0.72, sy * 0.72).rgb;
  }
  // The cut edge catches a little dirt; it also keeps white cards apart
  return color * mix(0.7, 1.0, smoothstep(0.0, 0.022, inset(uv)));
}
`;

/** Light on white card: soft shoulder, never quite dark, most of the lamp's colour taken out. */
const SHADE = /* glsl */ `
  vec3 light = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float level = dot(light, vec3(0.2126, 0.7152, 0.0722));
  vec3 tone = mix(light / max(level, 1e-4), vec3(1.0), 0.6);
  vec3 lying = tone * (0.13 + 0.85 * (1.0 - exp(-1.55 * level)));

  // Cards in the player's hand are close to the eye, out of the lamp's
  // reach: they get a light of their own, from the upper left.
  vec3 n = normalize(vNormal);
  vec3 toEye = normalize(vViewPosition);
  float facing = dot(n, normalize(vec3(-0.35, 0.75, 0.9)));
  vec3 inHand = vec3(1.0, 0.975, 0.93) * (0.55 + 0.48 * smoothstep(0.0, 0.95, facing));
  float held = vState.y;
  vec3 white = mix(lying, inHand, held);

  float shine = pow(max(dot(reflect(-toEye, n), normalize(vec3(-0.5, 0.85, 0.55))), 0.0), 14.0);
  // Only a sheen: a card that is turned over must not flash like a mirror
  vec3 gloss = min(totalSpecular, vec3(0.16)) * (1.0 - held) + vec3(1.0, 0.94, 0.84) * shine * 0.16 * held;

  vec2 dx = dFdx(vCard);
  vec2 dy = dFdy(vCard);
  vec3 outgoingLight = (printed(vCard, dx, dy) * white + gloss) * vState.z;

  // A lit rim for cards that ask for attention
  float d = max(inset(vCard), 0.0);
  float rim = (vPart > 1.5 ? 1.0 : exp(-d / 0.022) + 0.1 * exp(-d / 0.12)) * vState.w;
  outgoingLight = mix(outgoingLight, mix(vec3(1.15, 0.74, 0.27), vec3(1.0, 0.31, 0.12), vMark), min(rim, 1.0) * 0.85);
`;

export interface CardUniforms {
  uFaces: IUniform<Texture | null>;
  uBack: IUniform<Texture | null>;
  [name: string]: IUniform;
}

export function createCardMaterial(uniforms: CardUniforms): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.46, metalness: 0, envMapIntensity: 0.8 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${BEND_NORMAL}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${BEND}\n  vCard = uv;\n  vPart = part;\n  vFace = aFace;\n  vState = aState;\n  vMark = aMark;`,
      );
    const [before] = shader.fragmentShader.split('vec3 outgoingLight = totalDiffuse');
    const after = shader.fragmentShader.slice(shader.fragmentShader.indexOf('#include <opaque_fragment>'));
    shader.fragmentShader = `${before.replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)}${SHADE}\n${after}`;
  };
  material.customProgramCacheKey = () => 'table3d-card';
  return material;
}

/**
 * Shadows must bend with the card, or it would shade itself. Cards in the
 * player's hand cast none: they float before the eye, not under the lamp.
 */
export function createCardDepthMaterial(): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, colorWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aState;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}\n  if (aState.y > 0.85) transformed *= 0.0;`);
  };
  material.customProgramCacheKey = () => 'table3d-card-depth';
  return material;
}
