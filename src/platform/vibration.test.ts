import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Feeling } from './vibration';
import type { VibrationPlugin } from './vibrationPlugin';

vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({}) }));

describe('what is felt in the hand', () => {
  let felt: Feeling[];
  const motor = { feel: ({ what }: { what: Feeling }) => { felt.push(what); return Promise.resolve(); } };
  const load = () => { vi.resetModules(); return import('./vibration'); };

  beforeEach(() => { felt = []; vi.useFakeTimers({ toFake: ['performance'] }); });
  afterEach(() => void vi.useRealTimers());

  it('is nothing without a motor: the website, an iPad', async () => {
    const { feel, hasMotor, wantFeelings } = await load();
    wantFeelings(true);
    feel('card');
    expect([hasMotor(), felt]).toEqual([false, []]);
  });

  it('follows the setting, but for the sample that turning it on gives', async () => {
    const { feel, setMotor, tryFeeling, wantFeelings } = await load();
    setMotor(motor);
    feel('card');
    expect(felt).toEqual([]);
    tryFeeling('strong');
    vi.advanceTimersByTime(1000);
    wantFeelings(true);
    feel('card');
    wantFeelings(false);
    feel('win');
    expect(felt).toEqual(['strong', 'card']);
  });

  it('is one and not two for a scopa with the sette bello in it', async () => {
    const { feel, setMotor, wantFeelings } = await load();
    setMotor(motor);
    wantFeelings(true);
    feel('card');
    feel('strong');
    vi.advanceTimersByTime(300);
    feel('strong');
    expect(felt).toEqual(['card', 'strong']);
    vi.advanceTimersByTime(3000);
    feel('strong');
    expect(felt).toEqual(['card', 'strong', 'strong']);
  });

  it('is not cut short by a card that lands late', async () => {
    const { feel, setMotor, wantFeelings } = await load();
    setMotor(motor);
    wantFeelings(true);
    feel('strong');
    vi.advanceTimersByTime(100);
    feel('card');
    expect(felt).toEqual(['strong']);
    vi.advanceTimersByTime(1000);
    feel('card');
    expect(felt).toEqual(['strong', 'card']);
  });

  it('does not stop the game when the plugin fails', async () => {
    const { setMotor, tryFeeling } = await load();
    setMotor({ feel: () => Promise.reject(new Error('gone')) });
    tryFeeling('card');
    await Promise.resolve();
  });

  it.each([
    ['there is one', () => Promise.resolve({ available: true }), true],
    ['there is none', () => Promise.resolve({ available: false }), false],
    ['the app has no such plugin', () => Promise.reject(new Error('not implemented')), false],
  ])('finds the motor where %s', async (_, isAvailable, found) => {
    const { findMotor } = await import('./vibrationPlugin');
    const plugin: VibrationPlugin = { isAvailable, feel: motor.feel };
    const one = await findMotor(plugin);
    expect(one !== null).toBe(found);
    await one?.feel({ what: 'win' });
    expect(felt).toEqual(found ? ['win'] : []);
  });
});
