// Profiles in head coordinates. The front glass follows the loft itself,
// so no separate face mesh can intersect the porcelain when quality changes.
import type { AndroidLook } from '../android/bodyLook';
import type { BodyPlan } from '../rig/body';
import type { SculptPart } from '../sculpt/sculptor';
import { cylinder, loft } from '../sculpt/sdf';
import type { Player } from './plan';

const sol = loft(1.015, [
  [-0.96, 0.41, 0.47, -0.28, 0.08],
  [-0.82, 0.62, 0.70, -0.53, 0.06],
  [-0.55, 0.79, 0.84, -0.73, 0.04],
  [-0.12, 0.93, 0.90, -0.89, 0],
  [0.34, 0.965, 0.89, -0.89, -0.01],
  [0.65, 0.89, 0.79, -0.77, 0],
  [0.86, 0.69, 0.58, -0.55, 0.01],
  [0.98, 0.39, 0.33, -0.32, 0.01],
], 3.2);

// A low pebble, with the broadest part just above eye level.
const pebble = loft(0.875, [
  [-0.83, 0.40, 0.32, -0.33, 0.02],
  [-0.70, 0.76, 0.55, -0.58, 0.01],
  [-0.47, 1.00, 0.77, -0.78, 0],
  [-0.14, 1.125, 0.875, -0.849, 0],
  [0.15, 1.132, 0.88, -0.85, 0],
  [0.45, 1.028, 0.78, -0.776, 0],
  [0.695, 0.77, 0.57, -0.56, 0],
  [0.83, 0.415, 0.33, -0.32, 0],
], 2.6);

// Gemini's glass continues over the crown and narrows into a pearly chin.
const drop = loft(1.095, [
  [-1.055, 0.175, 0.35, -0.08, 0.15],
  [-0.952, 0.33, 0.50, -0.28, 0.1],
  [-0.615, 0.6, 0.71, -0.54, 0.053],
  [-0.25, 0.805, 0.846, -0.734, 0.03],
  [0.125, 0.927, 0.905, -0.876, 0],
  [0.42, 0.89, 0.85, -0.83, 0],
  [0.74, 0.714, 0.697, -0.697, 0],
  [0.96, 0.452, 0.438, -0.45, 0],
  [1.06, 0.23, 0.22, -0.226, 0],
], 2.32);

// Relay's broad temples leave room for the cable sockets over the glass.
export const relay = loft(0.937, [
  [-0.90, 0.32, 0.44, -0.33, 0.06],
  [-0.78, 0.55, 0.64, -0.57, 0.04],
  [-0.55, 0.77, 0.80, -0.75, 0.01],
  [-0.16, 0.97, 0.886, -0.863, 0],
  [0.162, 1.00, 0.882, -0.86, -0.018],
  [0.44, 0.932, 0.828, -0.795, -0.03],
  [0.68, 0.766, 0.665, -0.615, -0.03],
  [0.87, 0.435, 0.387, -0.35, -0.015],
], 2.88);

const profiles = {
  claude: { shell: pebble, x: 1.125, y: -0.035 },
  gemini: { shell: drop, x: 0.915, y: 0.112 },
  gpt: { shell: sol, x: 0.965, y: -0.035 },
  openrouter: { shell: relay, x: 0.998, y: 0.026 },
};

export function head(plan: BodyPlan, id: Player, look: AndroidLook): SculptPart[] {
  const part = { mesh: 'head', origin: plan.head, bones: 'head' };
  const { shell, x, y } = profiles[id];
  const disc = (r: number, depth: number, offset: number) =>
    cylinder(r, depth, 0.024).rotate(0, 0, 90).at(x + offset, y, -0.056).mirrored();
  return [
    { ...part, name: 'porcelain', mesh: 'visor', drawn: true, shape: shell.skin(look.shell), cell: 0.041 },
    { ...part, name: 'sockets', shape: disc(0.253, 0.095, -0.088).skin(look.joint), cell: 0.036 },
    { ...part, name: 'earpieces', shape: disc(0.218, 0.05, -0.009).skin(look.trim), cell: 0.03 },
    { ...part, name: 'earCaps', shape: disc(0.169, 0.036, 0.018).skin(look.shell), cell: 0.03 },
  ];
}
