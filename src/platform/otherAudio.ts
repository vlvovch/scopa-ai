// Whether the player is listening to something of their own, a podcast or
// music from another app. Then the music of the 3D table is not played, while
// cards and voices are heard as always. Only the packaged apps can know it
// (otherAudioPlugin.ts); on the website the answer is always no.

let playing = false;
const listeners = new Set<() => void>();

export const isOtherAudioPlaying = (): boolean => playing;

export function setOtherAudioPlaying(now: boolean): void {
  if (now === playing) return;
  playing = now;
  listeners.forEach((listener) => listener());
}

export function onOtherAudio(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
