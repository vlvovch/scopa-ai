import { BufferGeometry, ShaderLib, type MeshStandardMaterial, type Vector3, type Vector4, type WebGLRenderer } from 'three';
import { expect, it } from 'vitest';
import { bodyBones } from '../rig/body';
import { Humanoid } from '../rig/Humanoid';
import { RigSkeleton } from '../rig/skeleton';
import { SPEC as claude } from '../claude/claude';
import { SPEC as gemini } from '../gemini/gemini';
import { SPEC as gpt } from '../gpt/gpt';
import { SPEC as openrouter } from '../openrouter/openrouter';
import type { Player } from './plan';
import { Visor } from './Visor';

// Run the actual poses and speech springs. Only the geometry and GPU are absent.
function seat(id: Player = 'gpt') {
  const player = { gpt, claude, gemini, openrouter }[id];
  const spec = { ...player, temper: { ...player.temper, thinking: player.temper.thinking! }, parts: () => [] };
  const figure = new Humanoid(spec, new RigSkeleton(bodyBones(spec.plan)), { visor: new BufferGeometry() }, { quality: 'low' });
  const visor = new Visor(figure, id, spec.look.shell);
  const uniforms = {} as { sky: { value: Vector3 }; leftEye: { value: Vector4 }; rightEye: { value: Vector4 }; display: { value: Vector3 } };
  const shader = { ...ShaderLib.standard, uniforms };
  const material = figure.meshes.visor.material as MeshStandardMaterial;
  material.onBeforeCompile(shader as never, {} as WebGLRenderer);
  const step = () => {
    figure.update(1 / 60);
    visor.update(1 / 60, figure.clock);
  };
  const dispose = () => { visor.dispose(); figure.dispose(); };
  return { figure, material, step, dispose, sky: uniforms.sky.value, left: uniforms.leftEye.value, right: uniforms.rightEye.value, display: uniforms.display.value };
}

// The whole face is drawn by text put into three.js's shader. Were one of the places renamed by an update, the head
// would stay blank without any error.
it.each(['gpt', 'claude', 'gemini', 'openrouter'] as const)('draws the face of %s into the shader of its material', (id) => {
  const { material, dispose } = seat(id);
  const { vertexShader, fragmentShader } = ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader as never, {} as WebGLRenderer);
  expect(shader.vertexShader).toContain('uniform vec3 centre;');
  expect(shader.vertexShader).toContain('vShell = position - centre;');
  for (const drawn of [`#define ${id.toUpperCase()}\n`, 'glass = inside(edge);', 'roughnessFactor = mix(', 'metalnessFactor = max(', 'totalEmissiveRadiance += shine;', 'reflectedLight.directSpecular *= 1.0 - 0.88 * glass;', 'reflectedLight.indirectSpecular *= 1.0 - 0.4 * glass;']) {
    expect(shader.fragmentShader).toContain(drawn);
  }
  dispose();
});

it.each(['gpt', 'openrouter'] as const)('%s winks in greeting', (id) => {
  const { figure, step, dispose, left, right } = seat(id);
  figure.react('greet');
  let wink = false;
  for (let i = 0; i < 200; i++) {
    step();
    if (right.z < 0.2 && left.z > 0.65) wink = true;
  }
  expect(wink).toBe(true);
  dispose();
});

it('Sol looks down without covering the ribbon and lights up the temple', () => {
  const { figure, step, dispose, left, right, display } = seat();
  figure.setThinking(true);
  let lit = false;
  for (let i = 0; i < 240; i++) {
    step();
    for (const eye of [left, right]) expect(eye.y - (0.033 + 0.155 * eye.z)).toBeGreaterThan(-0.33);
    if (display.z > 2.5) lit = true;
  }
  expect(lit).toBe(true);
  dispose();
});

it('Claude smiles with both eyes when happy', () => {
  const { figure, step, dispose, left, right } = seat('claude');
  figure.setMood('happy');
  for (let i = 0; i < 120; i++) step();
  expect(Math.max(left.z, right.z)).toBeLessThan(0.25);
  expect(left.w).toBe(1);
  expect(right.w).toBe(1);
  dispose();
});

it('Gemini sends a star across the visor when the player arrives', () => {
  const { figure, step, dispose, sky } = seat('gemini');
  figure.react('greet');
  let peak = 0;
  for (let i = 0; i < 240; i++) {
    step();
    peak = Math.max(peak, sky.y);
  }
  expect(peak).toBeGreaterThan(0.8);
  expect(sky.y).toBeLessThan(0.1);
  dispose();
});

it.each(['gpt', 'claude', 'gemini', 'openrouter'] as const)('%s animates the ribbon for speech and releases it even during a celebration', (id) => {
  const { figure, step, dispose, display } = seat(id);
  figure.react('scopa');
  for (let i = 0; i < 45; i++) step();
  if (id === 'gpt') expect(figure.value('jaw')).toBeGreaterThan(0.3);
  expect(display.y).toBe(0);
  let cut = false;
  figure.speak(2, { now: () => cut ? null : { open: 0.85, round: 0 } });
  for (let i = 0; i < 15; i++) step();
  expect(display.y).toBeGreaterThan(0.5);
  cut = true;
  for (let i = 0; i < 12; i++) step();
  expect(display.y).toBe(0);
  dispose();
});
