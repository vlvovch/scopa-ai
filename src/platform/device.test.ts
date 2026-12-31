import { describe, expect, it } from 'vitest';
import { isAndroidDevice, isAppleTouchDevice, isPhone } from './device';

const agent = (userAgent: string, maxTouchPoints: number) => ({ userAgent, maxTouchPoints });

describe('isAppleTouchDevice', () => {
  it('knows iPhones, and iPads that call themselves a Mac', () => {
    expect(isAppleTouchDevice(agent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15', 5))).toBe(true);
    expect(isAppleTouchDevice(agent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5))).toBe(true);
  });

  it('takes no Mac, Android phone or touch laptop for one', () => {
    expect(isAppleTouchDevice(agent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 0))).toBe(false);
    expect(isAppleTouchDevice(agent('Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36', 5))).toBe(false);
    expect(isAppleTouchDevice(agent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 10))).toBe(false);
    expect(isAppleTouchDevice(undefined)).toBe(false);
  });
});

describe('isAndroidDevice', () => {
  it('knows phones and tablets, and those that show the desktop site and call themselves a Linux computer', () => {
    expect(isAndroidDevice(agent('Mozilla/5.0 (Linux; Android 16; Pixel 7) AppleWebKit/537.36', 5))).toBe(true);
    expect(isAndroidDevice(agent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36', 5))).toBe(true);
  });

  it('takes no computer, Chromebook, iPhone or iPad for one', () => {
    expect(isAndroidDevice(agent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36', 0))).toBe(false);
    expect(isAndroidDevice(agent('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36', 10))).toBe(false);
    expect(isAndroidDevice(agent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 10))).toBe(false);
    expect(isAndroidDevice(agent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5))).toBe(false);
    expect(isAndroidDevice(agent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15', 5))).toBe(false);
    expect(isAndroidDevice(undefined)).toBe(false);
  });
});

describe('isPhone', () => {
  it('is one upright and sideways', () => {
    expect(isPhone(true, { width: 440, height: 956 })).toBe(true);
    expect(isPhone(true, { width: 956, height: 440 })).toBe(true);
  });

  it('is not a tablet, a small window on a computer, or where there is no screen', () => {
    expect(isPhone(true, { width: 744, height: 1133 })).toBe(false);
    expect(isPhone(false, { width: 440, height: 956 })).toBe(false);
    expect(isPhone(true, undefined)).toBe(false);
  });
});
