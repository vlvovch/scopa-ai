import { expect, it } from 'vitest';
import { ANDROID_CLIPS } from '../android/clips';
import { SPEC as claude } from '../claude/claude';
import { GEMINI_HABITS } from '../gemini/clips';
import { SPEC as gemini } from '../gemini/gemini';
import { GPT_HABITS } from '../gpt/clips';
import { SPEC as gpt } from '../gpt/gpt';
import { SPEC as openrouter } from '../openrouter/openrouter';
import type { Clip } from '../rig/pose';
import { asList } from '../rig/Repertoire';
import { compile } from '../sculpt/field';

// The kit's gestures are made for a narrower head (android/poses.ts). On these three a finger that should rest on
// the cheek went deep into the glass, for as long as the model was thinking.
it.each([[claude, []], [gemini, GEMINI_HABITS], [gpt, GPT_HABITS], [openrouter, []]] as const)('%# touches its head without reaching into it', (spec, habits) => {
  const head = spec.head(spec.plan as never).filter((part) => part.bones === 'head').map((part) => compile(part.shape.node));
  const clips: Record<string, readonly Clip[]> = { thinking: asList(spec.temper.thinking!), habits };
  for (const [act, takes] of Object.entries({ ...ANDROID_CLIPS, ...spec.clips })) clips[act] = asList(takes!);
  const inside: string[] = [];
  let touches = 0;
  for (const [act, takes] of Object.entries(clips)) for (const { keys } of takes) for (const key of keys) {
    for (const pose of [key.free, key.hold, key.both]) {
      if (pose?.frame !== 'head') continue;
      touches++;
      const gap = Math.min(...head.map((part) => part.at(pose.at[0], pose.at[1], pose.at[2])));
      // A finger tip lies on the surface; the middle of a palm has half a hand between itself and the head
      if (gap < (pose.touch === 'tip' ? -0.03 : 0.1)) inside.push(`${act}: ${pose.shape} at ${pose.at.join(', ')} is ${gap.toFixed(3)} away`);
    }
  }
  expect(touches).toBeGreaterThan(1);
  expect(inside).toEqual([]);
});
