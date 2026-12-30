import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPack } from '../../src/table3d/speech/pack';
import { reencodePack } from './nativeVoices';

const PACK = new Uint8Array(readFileSync(resolve(__dirname, '../../src/table3d/speech/packs/esperto.it.voice')));
const ogg = (clip: Uint8Array) => Uint8Array.of(0x4f, 0x67, 0x67, 0x53, clip.length % 251, ...clip.subarray(0, clip.length % 7));

describe('the voices for the app', () => {
  it('keep whose they are, every line, its length and its own sound', async () => {
    // The clips are not done in the order they were begun
    const made = await reencodePack(PACK, async (clip) => {
      await new Promise((done) => setTimeout(done, clip.length % 5));
      return ogg(clip);
    });
    const [before, after] = [PACK, made].map((bytes) => readPack(new Uint8Array(bytes).buffer));
    expect([after.persona, after.language, after.made]).toEqual([before.persona, before.language, before.made]);
    expect(after.texts).toEqual(before.texts);
    for (const text of before.texts) {
      expect(after.clip(text)).toEqual({ bytes: ogg(before.clip(text)!.bytes), seconds: before.clip(text)!.seconds });
    }
  });

  it('are not built with a clip that stayed an MP3', async () => {
    await expect(reencodePack(PACK, async (clip) => clip)).rejects.toThrow('did not become Opus');
  });

  it('are made in the Android build only', () => {
    const format = (file: string) => /^VITE_NATIVE_VOICE_FORMAT=(.*)$/m.exec(readFileSync(resolve(__dirname, '../..', file), 'utf8'))?.[1];
    expect(['.env.android', '.env.ios', '.env.scopa', '.env.briscola', '.env.3d'].map(format)).toEqual(['opus', undefined, undefined, undefined, undefined]);
  });
});
