import { describe, expect, it } from 'vitest';
import { Pose } from './ClipPlayer';
import { CHANNEL_COUNT, channelIndex } from './pose';
import { SpringBank } from './spring';
import { MOUTH_LAG, MOUTH_SPRING, Talk } from './Talk';

const { jaw } = channelIndex;
const FRAME = 1 / 60;

/** A figure's mouth: whatever a reaction wants of the jaw, then the talking, then the springs. */
function mouth(reaction: number, laughter = 0) {
  const talk = new Talk(), pose = new Pose(), springs = new SpringBank(CHANNEL_COUNT);
  springs.frequency[jaw] = MOUTH_SPRING.frequency;
  springs.damping[jaw] = MOUTH_SPRING.damping;
  springs.target[jaw] = reaction;
  springs.settle();
  const base = new Float64Array(CHANNEL_COUNT);
  const frame = () => {
    talk.update(FRAME);
    pose.reset(base);
    pose.channels[jaw] = reaction;
    pose.swingAmount[jaw] = laughter;
    if (talk.fade > 0) talk.lead(pose, 0.75, 0.75);
    talk.rest(pose);
    springs.target.set(pose.channels);
    springs.step(FRAME);
    return springs.value[jaw];
  };
  return { talk, pose, frame };
}

/** Three syllables a second, for so long; cut off with `end`. */
function voice(sec: number) {
  let time = -MOUTH_LAG, over = false;
  const lips = { now: () => (over || time > sec ? null : { open: time > 0 && (time * 3) % 1 < 0.5 ? 1 : 0, round: 0 }) };
  return { lips, pass: () => { time += FRAME; }, end: () => { over = true; } };
}

describe('Talk', () => {
  it('shuts the mouth between the syllables, although a reaction wants it open, without a jump', () => {
    const { talk, pose, frame } = mouth(0.8, 0.3);
    const { lips, pass } = voice(2);
    talk.begin(2, lips);
    const jaws: number[] = [];
    let swing = 1;
    for (let t = 0; t < 3; t += FRAME) {
      pass();
      jaws.push(frame());
      if (t > 0.5 && t < 1.5) swing = Math.min(swing, pose.swingAmount[jaw]);
    }
    const speaking = jaws.slice(30, 110);
    expect(Math.min(...speaking)).toBeLessThan(0.1);
    expect(Math.max(...speaking)).toBeGreaterThan(0.7);
    expect(swing).toBe(0);
    jaws.forEach((x, i) => expect(Math.abs(x - (jaws[i - 1] ?? 0.8))).toBeLessThan(0.3));
    // Then the reaction has it back
    expect(jaws[jaws.length - 1]).toBeCloseTo(0.8, 2);
    expect(talk.active).toBe(false);
    expect(talk.voiced).toBe(false);
  });

  it('laughs before a line, but not on without a sound after it, until the next act', () => {
    const { talk, pose, frame } = mouth(0.4, 0.3);
    const { lips, pass } = voice(1);
    frame();
    expect(pose.swingAmount[jaw]).toBe(0.3);
    talk.begin(1, lips);
    for (let t = 0; t < 2; t += FRAME) {
      pass();
      frame();
    }
    expect([talk.fade, pose.swingAmount[jaw]]).toEqual([0, 0]);
    talk.turn();
    frame();
    expect(pose.swingAmount[jaw]).toBe(0.3);
  });

  it('ends with the voice, however long that was meant to be', () => {
    const { talk, frame } = mouth(0);
    const { lips, pass, end } = voice(5);
    talk.begin(5, lips);
    for (let i = 0; i < 30; i++) {
      pass();
      frame();
    }
    expect(talk.active).toBe(true);
    end();
    frame();
    expect(talk.active).toBe(false);
    for (let i = 0; i < 10; i++) frame();
    expect(talk.fade).toBe(0);
  });

  it('does not hang on lips that never end, and keeps the time without any', () => {
    const { talk, frame } = mouth(0);
    talk.begin(1, { now: () => ({ open: 1, round: 0 }) });
    for (let t = 0; t < 3; t += FRAME) frame();
    expect(talk.active).toBe(false);
    talk.begin(1);
    talk.update(0.5);
    expect([talk.active, talk.voiced, talk.fade]).toEqual([true, false, 1]);
    // The newest line counts, not the longest
    talk.begin(0.1);
    talk.update(0.2);
    expect(talk.active).toBe(false);
  });

  it('lets the whole body laugh in time with the voice, and only then', () => {
    const rises = (laughing: boolean) => {
      const { talk, pose, frame } = mouth(0.2);
      const { lips, pass } = voice(2);
      talk.begin(2, lips, laughing);
      return Array.from({ length: 180 }, () => {
        pass();
        frame();
        const swung = new Float64Array(CHANNEL_COUNT);
        talk.shake(swung);
        return { rise: swung[channelIndex.rise], smile: pose.channels[channelIndex.smileL] };
      });
    };
    const body = rises(true), up = body.map(({ rise }) => rise > 0.05);
    // Three times a second, for two seconds
    expect(up.filter((high, i) => high && !up[i - 1])).toHaveLength(6);
    expect(Math.min(...body.slice(20, 110).map(({ rise }) => rise))).toBeLessThan(0.015);
    expect(body[60].smile).toBeGreaterThan(0.8);
    expect(body[179].rise).toBeLessThan(0.002);
    expect(rises(false).every(({ rise, smile }) => rise === 0 && smile === 0)).toBe(true);
  });

  it('knows how far the jaw is behind', () => {
    const springs = new SpringBank(1);
    springs.frequency.fill(MOUTH_SPRING.frequency);
    springs.damping.fill(MOUTH_SPRING.damping);
    // Following something that moves evenly, it is late by just that
    let t = 0;
    for (; t < 2; t += 1 / 240) {
      springs.target[0] = t;
      springs.step(1 / 240);
    }
    expect(springs.target[0] - springs.value[0]).toBeCloseTo(MOUTH_LAG, 2);
  });
});
