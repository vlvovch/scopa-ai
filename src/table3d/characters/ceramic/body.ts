import type { AndroidLook } from '../android/bodyLook';
import type { InnerLightLook, SeamLook } from '../android/light';
import { WAIST_BONES } from '../android/pelvis';
import type { BodyPlan } from '../rig/body';
import type { SculptPart } from '../sculpt/sculptor';
import { box, loft, tube } from '../sculpt/sdf';
import { inlay } from './inlays';
import type { Player } from './plan';

// Porcelain, joints, metal edging, light and width of the wrap.
const finishes = {
  gpt:    { shell: 0xe1d6c1, joint: 0x17383c, trim: 0xe1a34a, light: 0x62f1c7, breadth: 1.08 },
  claude: { shell: 0xecd2b7, joint: 0x49271f, trim: 0xce7544, light: 0xff8834, breadth: 1.11 },
  gemini: { shell: 0xddd9e6, joint: 0x222544, trim: 0xb7b9d0, light: 0x7e9fff, breadth: 1.04 },
  openrouter: { shell: 0xeadec8, joint: 0x103940, trim: 0xd58156, light: 0x58dfe1, breadth: 1.07 },
};

// A ribbed sleeve covers the neck mechanism. The lower panel slides under
// the chest when the player leans over to take a card.
export function wrap({ neck, skull }: BodyPlan, id: Player, look: AndroidLook): SculptPart[] {
  const collar = tube([
    [0, neck[1] - 0.08, neck[2], 0.375],
    [0, 2.08, -0.18, 0.37], [0, 2.22, -0.15, 0.347], [0, 2.36, -0.14, 0.355],
    [0, skull[1], skull[2], 0.376],
  ], 4).ribs({ amount: 0.015, size: 0.18, along: [0, 1, 0] });
  const w = finishes[id].breadth;
  const waist = loft(0.99, [
    [-0.72, 0.72 * w, 0.203, -0.53, -0.2],
    [-0.46, 0.764 * w, 0.265, -0.61, -0.2],
    [-0.23, 0.746 * w, 0.263, -0.61, -0.2],
    [0.03, 0.738 * w, 0.248, -0.61, -0.19],
    [0.26, 0.763 * w, 0.247, -0.61, -0.19],
    [0.5, 0.806 * w, 0.234, -0.58, -0.19],
    [0.7, 0.757 * w, 0.203, -0.55, -0.19],
  ], 2.55).at(0, 0.15, 0);
  return [
    { name: 'collar', shape: collar.skin(look.joint), cell: 0.035, bones: ['neck', 'head'], sharpness: 2 },
    { name: 'wrap', shape: waist.skin({ ...look.shell, glow: 0.02 }), cell: 0.049, ...WAIST_BONES, occlusionReach: 0.22, shadedBy: ['chest'] },
  ];
}

const all = box(3, 3, 3);

export function body(id: Player): AndroidLook {
  const { shell, joint, trim, breadth } = finishes[id];
  const dark = { color: joint, roughness: 0.39, metal: 0.29 };
  return {
    shell: { color: shell, roughness: 0.31 },
    joint: dark,
    trim: { color: trim, roughness: 0.26, metal: 0.77 },
    pad: { color: joint, roughness: 0.58 },
    cables: [dark, dark],
    // Slimmer than the collar, or its cables and pistons stick out
    neck: 0.26,
    grain: 1.16,
    girth: 1.10,
    trunk: { fullness: 0.36, depth: 1.04, breadth, waist: 0.46, plates: [], arch: { top: 0.48, sides: 0.56 } },
    core: { y: 1.39, size: [0.30, 0.30], hot: 0xfff5de, inlaid: true },
    shape: (piece, shape) => {
      // Mark the wrap for the finish below. Clear the standard seams on the sleeves.
      if (piece === 'chest') return shape.paint(all, { fleck: 0, glow: 0.02 }, 0.01);
      if (piece === 'fore' || piece === 'upper') return shape.paint(all, { fleck: 0, glow: 0 }, 0.01);
      return shape;
    },
  };
}

export function seams(id: Player): SeamLook {
  return { color: finishes[id].joint, roughness: 0.46, width: 0.006 };
}

// Signed distances in seat space, with the same metal edge on both panels.
const patterns: Record<Player, string> = {
  gpt: /* glsl */ `
    const vec3 trimColor = vec3(0.76, 0.365, 0.073);
    const vec3 bandColor = vec3(0.009, 0.045, 0.053);
    float boundary = 0.508 + 0.136 * y + 0.077 * y * y - abs(x);
    float v = y - 0.967 - 0.46 * abs(x);
    float seam = min(abs(v), abs(v + 0.53 + 0.14 * abs(x)));
    diffuseColor.rgb *= 1.0 - 0.52 * exp(-seam * 49.0);
  `,
  claude: /* glsl */ `
    const vec3 trimColor = vec3(0.67, 0.205, 0.057);
    const vec3 bandColor = vec3(0.48, 0.056, 0.022);
    float sash = 0.72 * x + 0.18 * x * x * x;
    float shoulder = 0.954 - 0.62 * x + 0.18 * x * x;
    float border = y - 0.672 - sash;
    float boundary = max(y - shoulder, 0.212 - abs(border));
  `,
  gemini: /* glsl */ `
    const vec3 trimColor = vec3(0.51, 0.52, 0.69);
    const vec3 bandColor = vec3(0.036, 0.071, 0.445);
    float sash = abs(y - 0.696 - 0.598 * x - 0.57 * x * x * x) - 0.178;
    float boundary = min(sash, 0.58 + 0.177 * y - abs(x));
  `,
  // Two overlapping lapels. The copper piping branches around the inlay.
  openrouter: /* glsl */ `
    const vec3 trimColor = vec3(0.78, 0.26, 0.115);
    const vec3 bandColor = vec3(0.004, 0.132, 0.143);
    float lapel = y - 0.84 + 0.24 * x - 0.89 * x * x;
    float boundary = min(lapel, abs(y - 0.51 - 0.58 * x) - 0.15);
    boundary = max(boundary, 0.27 - y - 0.54 * x);
  `,
};

export function light(id: Player): InnerLightLook {
  return {
    color: finishes[id].light,
    declare: id === 'openrouter' ? 'uniform vec3 route;' : undefined,
    surfaceGlsl: /* glsl */ `
      if (matterB.w > 0.004 && matterB.w < 0.1) {
        float x = vRestPosition.x, y = vRestPosition.y;
        float upward = smoothstep(0.35, 0.9, normalize(vRestNormal).y);
        diffuseColor.rgb *= 1.0 - 0.35 * upward;
        matterA.x += 0.14 * upward;
        ${patterns[id]}
        float w = max(fwidth(boundary) * 0.58, 0.001);
        float band = 1.0 - smoothstep(-w, w, boundary);
        float trim = 1.0 - smoothstep(0.026 - w, 0.026 + w, abs(boundary));
        diffuseColor.rgb = mix(diffuseColor.rgb, bandColor, band);
        diffuseColor.rgb = mix(diffuseColor.rgb, trimColor, trim);
        matterB.y = mix(matterB.y, 0.7, trim);
        totalEmissiveRadiance += trim * trimColor * (0.25 + 0.16 * sin(11.0 * y + x));
        matterA.x = mix(matterA.x, 0.23, trim);
        ${inlay(id)}
      }`,
  };
}
