import { describe, expect, it } from 'vitest';
import { INWARD, SHY_CLIPS, SHY_HABITS } from '../apple/clips';
import { CLAUDE_CLIPS, PONDER } from '../claude/clips';
import { GEMINI_CLIPS, GEMINI_HABITS, GEMINI_THINKING } from '../gemini/clips';
import { GPT_CLIPS, GPT_HABITS, GPT_THINKING } from '../gpt/clips';
import { ASIDES as OPENROUTER_ASIDES, CLIPS as OPENROUTER_CLIPS, COMPLAINTS as OPENROUTER_COMPLAINTS, THINKING as OPENROUTER_THINKING } from '../openrouter/clips';
import { HANDS, type Clip, type HandPose } from '../rig/pose';
import { asList } from '../rig/Repertoire';
import { ANDROID_CLIPS, ANDROID_THINKING } from './clips';

const all: [string, Clip][] = [
  ...Object.entries(ANDROID_CLIPS), ...Object.entries(ANDROID_THINKING),
  ...Object.entries(CLAUDE_CLIPS).map(([name, clip]): [string, Clip] => [`claude ${name}`, clip]),
  ...PONDER.map((clip, i): [string, Clip] => [`claude ponders ${i}`, clip]),
  ...Object.entries(GPT_CLIPS).flatMap(([name, takes]) => asList(takes).map((clip, i): [string, Clip] => [`gpt ${name} ${i}`, clip])),
  ...[...GPT_THINKING, ...GPT_HABITS].map((clip, i): [string, Clip] => [`gpt loop ${i}`, clip]),
  ...Object.entries(OPENROUTER_CLIPS).flatMap(([name, takes]) => asList(takes).map((clip, i): [string, Clip] => [`openrouter ${name} ${i}`, clip])),
  ...[...OPENROUTER_THINKING, ...OPENROUTER_ASIDES, ...OPENROUTER_COMPLAINTS].map((clip, i): [string, Clip] => [`openrouter loop ${i}`, clip]),
  ...Object.entries(SHY_CLIPS).flatMap(([name, takes]) => asList(takes).map((clip, i): [string, Clip] => [`apple ${name} ${i}`, clip])),
  ...[...INWARD, ...SHY_HABITS].map((clip, i): [string, Clip] => [`apple loop ${i}`, clip]),
  ...Object.entries(GEMINI_CLIPS).flatMap(([name, takes]) => asList(takes).map((clip, i): [string, Clip] => [`gemini ${name} ${i}`, clip])),
  ...[...GEMINI_THINKING, ...GEMINI_HABITS].map((clip, i): [string, Clip] => [`gemini loop ${i}`, clip]),
];

/** Shared poses that touch the head or the chest: right for other figures only. */
const FOREIGN: HandPose[] = [HANDS.kiss, HANDS.temples, HANDS.face, HANDS.chin, HANDS.cheek, HANDS.heart, HANDS.clap];

describe('performances of the androids', () => {
  it.each(all)('%s is written in order and ends in time', (_, clip) => {
    const times = clip.keys.map((key) => key.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[times.length - 1]).toBeLessThan(clip.length);
  });

  it.each(all)('%s does not grin with a closed mouth', (_, clip) => {
    let jaw = 0, smile = 0;
    for (const key of clip.keys) {
      jaw = key.jaw ?? jaw;
      smile = Math.max(key.smileL ?? smile, key.smileR ?? smile);
      if (jaw < 0.15) expect(smile, `at ${key.at}`).toBeLessThanOrEqual(0.7);
    }
  });

  it.each(all)('%s moves its hands to places on this body', (_, clip) => {
    for (const key of clip.keys) {
      // `both` is applied last and would silently win
      if (key.both !== undefined) expect([key.free, key.hold]).toEqual([undefined, undefined]);
      for (const pose of [key.free, key.hold, key.both]) if (pose) expect(FOREIGN).not.toContain(pose);
    }
  });
});
