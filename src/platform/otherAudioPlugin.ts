// The apps' own OtherAudio plugin (ios/App/App/OtherAudioPlugin.swift,
// android/.../OtherAudioPlugin.java). Only imported from native code paths
// (src/platform/bootstrap.ts).
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { setOtherAudioPlaying } from './otherAudio';

interface Heard {
  playing: boolean;
}

export interface OtherAudioPlugin {
  isPlaying(): Promise<Heard>;
  addListener(event: 'change', listener: (heard: Heard) => void): Promise<PluginListenerHandle>;
}

const OtherAudio = registerPlugin<OtherAudioPlugin>('OtherAudio');

/** Before the first render: Android can only tell the others' sound from ours while there is none of ours. */
export async function followOtherAudio(plugin: OtherAudioPlugin = OtherAudio): Promise<void> {
  try {
    setOtherAudioPlaying((await plugin.isPlaying()).playing);
    await plugin.addListener('change', ({ playing }) => setOtherAudioPlaying(playing));
  } catch {
    // Then the music plays, as it does on the website
  }
}
