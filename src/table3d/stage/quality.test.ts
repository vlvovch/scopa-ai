import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameRateGovernor } from './quality';

describe('FrameRateGovernor', () => {
  let apply: ReturnType<typeof vi.fn>;
  let governor: FrameRateGovernor;
  const run = (fps: number, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / fps) governor.sample(1 / fps);
  };

  beforeEach(() => {
    apply = vi.fn();
    governor = new FrameRateGovernor('high', apply);
  });

  it('leaves a smooth picture alone', () => {
    run(60, 20);
    expect(apply).not.toHaveBeenCalled();
  });

  it('draws fewer pixels first, then drops a tier', () => {
    run(20, 11);
    expect(apply.mock.calls.slice(0, 3)).toEqual([['high', 0.85], ['high', 0.7], ['medium', 0.9]]);
  });

  it('stays with fewer pixels if they help', () => {
    run(35, 4);
    run(55, 20);
    expect(apply.mock.calls).toEqual([['high', 0.85]]);
  });

  it('gives the pixels back when 30 is the most the device shows', () => {
    run(30, 40);
    expect(apply.mock.calls).toEqual([['high', 0.85], ['high', 0.7], ['high', 1]]);
    // ... but still helps a device that is too slow even for that
    run(18, 5);
    expect(apply.mock.calls[3]).toEqual(['high', 0.85]);
  });

  it('does not take a device for capped that was slower before', () => {
    run(20, 7);
    expect(apply).toHaveBeenLastCalledWith('high', 0.7);
    run(30, 3.5);
    expect(apply).toHaveBeenLastCalledWith('medium', 0.9);
  });

  it('helps a device that needs longer than a quarter of a second for every frame', () => {
    run(2, 40);
    expect(apply.mock.calls.slice(0, 3)).toEqual([['high', 0.85], ['high', 0.7], ['medium', 0.9]]);
  });

  it('takes a few long gaps for returns from the background', () => {
    for (let i = 0; i < 20; i++) {
      governor.sample(30);
      governor.sample(1);
      run(60, 1);
    }
    expect(apply).not.toHaveBeenCalled();
  });

  it('forgets what it measured when another scene is up', () => {
    run(20, 3.4);
    governor.restart();
    run(20, 1.4);
    run(60, 10);
    expect(apply).not.toHaveBeenCalled();
  });
});
