// The Android app's side of bringing over what the first app left in the
// browser (docs/android.md). The native half is PreviousAppPlugin.java.
//
// Only imported from native code paths (see src/platform/native.ts).
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { applyMovedData } from './movedData';
import { previousApp } from './previousApp';
import type { NativeStorage } from './storage';

interface PreviousAppPlugin {
  /** Whether the first app ran here before the update. */
  status(): Promise<{ updated?: boolean }>;
  /** Opens the page on playscopa.net in the browser that ran the first app. */
  open(options: { language: string }): Promise<void>;
  /** What the page sent, once: the data, or that it could not be read. */
  take(): Promise<{ data?: string; failed?: boolean }>;
  addListener(event: 'arrived', listener: () => void): Promise<PluginListenerHandle>;
}

const PreviousApp = registerPlugin<PreviousAppPlugin>('PreviousApp');

/** 'later' (asked, not now) or 'moved'; nothing before the first answer. */
const ANSWER_KEY = 'previous-app';

/** Before the first render, for the games read their storage in it and write it back afterwards. */
export async function startPreviousApp(storage: NativeStorage, plugin: PreviousAppPlugin = PreviousApp, online = navigator.onLine): Promise<void> {
  try {
    const { data, failed } = await plugin.take();
    if (data) {
      // Merging into something that could not be read would lose it
      if (storage.degraded.length) throw new Error('saved data unreadable');
      const moved = applyMovedData(data, storage);
      // Only what is on the disk is there at the next start. Until then nothing says that it
      // is done: brought over once more, the same games count once
      await storage.flush();
      if (storage.unsaved.length) throw new Error(`not saved: ${storage.unsaved.join(', ')}`);
      // Nothing in that browser: the data may be in another one, so the way stays open
      const empty = !moved.scopa && !moved.briscola && !moved.settings && moved.match === 'none';
      storage.set(ANSWER_KEY, empty ? 'later' : 'moved');
      await storage.flush();
      previousApp.set({ available: empty, dialog: 'moved', moved });
    } else {
      const answer = storage.get(ANSWER_KEY);
      const available = answer !== 'moved' && (await plugin.status()).updated === true;
      // The page needs a connection; without one the offer waits for the next start
      previousApp.set({ available, dialog: failed ? 'failed' : available && !answer && online ? 'offer' : null });
    }
  } catch (err) {
    console.error('[native] bringing over the first app\'s data failed:', err instanceof Error ? err.message : err);
    previousApp.set({ available: true, dialog: 'failed' });
  }
  // It arrives while the app is running: begin again with it, at the same
  // address, which may name an invitation still open or the player's room
  plugin.addListener('arrived', () => window.location.reload()).catch(() => {});
}

export function bringOver(language: string): Promise<void> {
  return PreviousApp.open({ language });
}

export async function notNow(): Promise<void> {
  const { storage } = await import('./storage');
  storage.set(ANSWER_KEY, 'later');
}
