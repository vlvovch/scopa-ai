import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isOtherAudioPlaying, onOtherAudio, setOtherAudioPlaying } from './otherAudio';
import { followOtherAudio, type OtherAudioPlugin } from './otherAudioPlugin';

vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({}) }));

/** A phone on which something else plays, or not. */
function phone(playing: boolean) {
  let tell: (heard: { playing: boolean }) => void = () => {};
  const plugin: OtherAudioPlugin = {
    isPlaying: () => Promise.resolve({ playing }),
    addListener: (_, listener) => { tell = listener; return Promise.resolve({ remove: () => Promise.resolve() }); },
  };
  return { plugin, change: (now: boolean) => tell({ playing: now }) };
}

describe('what the player listens to besides the game', () => {
  beforeEach(() => setOtherAudioPlaying(false));

  it('is nothing on the website, and where the plugin fails', async () => {
    expect(isOtherAudioPlaying()).toBe(false);
    await followOtherAudio({ ...phone(true).plugin, isPlaying: () => Promise.reject(new Error('unimplemented')) });
    expect(isOtherAudioPlaying()).toBe(false);
  });

  it('is known from the start, and when it ends or begins', async () => {
    const { plugin, change } = phone(true);
    await followOtherAudio(plugin);
    expect(isOtherAudioPlaying()).toBe(true);
    const told = vi.fn(() => isOtherAudioPlaying());
    const stop = onOtherAudio(told);
    change(false);
    change(false);
    change(true);
    stop();
    change(false);
    expect(told.mock.results.map((r) => r.value)).toEqual([false, true]);
  });
});
