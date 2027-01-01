// The apps' own Vibration plugin (ios/App/App/VibrationPlugin.swift,
// android/.../VibrationPlugin.java). Only imported from native code paths
// (src/platform/bootstrap.ts).
import { registerPlugin } from '@capacitor/core';
import type { Motor } from './vibration';

export interface VibrationPlugin extends Motor {
  isAvailable(): Promise<{ available: boolean }>;
}

const Vibration = registerPlugin<VibrationPlugin>('Vibration');

/** Null where there is nothing that could vibrate. */
export async function findMotor(plugin: VibrationPlugin = Vibration): Promise<Motor | null> {
  const { available } = await plugin.isAvailable().catch(() => ({ available: false }));
  return available ? { feel: (options) => plugin.feel(options) } : null;
}
