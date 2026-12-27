import { describe, expect, it } from 'vitest';
import { bodyBones } from '../rig/body';
import { Humanoid, type HumanoidSpec } from '../rig/Humanoid';
import { RigSkeleton } from '../rig/skeleton';
import { asList } from '../rig/Repertoire';
import type { ChannelValues, Clip } from '../rig/pose';
import { IDLES, MOODS, PONDER } from './clips';
import { PLAN } from './body';
import { LivelyEyes } from './eyes';
import { ACTS } from './feelings';

/** From here on there is white above her iris. */
const FREE = 0.82;
/** What her usual face adds to a mood (scimmietta.ts). */
const RESTING = 0.05;

const widest = ({ lidL = 0, lidR = 0 }: ChannelValues) => Math.max(lidL, lidR);

/** Seconds for which a lid is wider open than `limit` without a break. */
function staring({ keys, length }: Clip, limit: number): number {
  let lids: ChannelValues = {}, since: number | null = null, longest = 0;
  for (const key of keys) {
    lids = { lidL: key.lidL ?? lids.lidL, lidR: key.lidR ?? lids.lidR };
    if (widest(lids) > limit) since ??= key.at;
    else if (since !== null) {
      longest = Math.max(longest, key.at - since);
      since = null;
    }
  }
  return since === null ? longest : Math.max(longest, length - since);
}

describe('Scimmietta’s eyes', () => {
  it('have their upper lids on the iris in every mood', () => {
    for (const [mood, values] of Object.entries(MOODS)) expect(widest(values) + RESTING, mood).toBeLessThan(FREE);
  });

  it('do not open wider than a little beyond it while she thinks or has nothing to do', () => {
    for (const clip of [...PONDER, ...IDLES]) expect(staring(clip, 0.93)).toBe(0);
  });

  it('are wide open in surprise only for a moment', () => {
    for (const [act, takes] of Object.entries(ACTS)) {
      for (const clip of asList(takes)) expect(staring(clip, 1), act).toBeLessThan(1.3);
    }
  });

  it('are shut altogether in the middle of a blink', () => {
    const spec = { id: 'scimmietta', plan: PLAN, parts: () => [], resting: { lidL: 0.05, lidR: 0.05, lidLow: 0.1 }, temper: {
      energy: 1, bounce: 0.5, tempo: 1, curiosity: 1, blinkEvery: 2, headShare: 0.8, restless: 1, thinking: 'chin',
    } } as unknown as HumanoidSpec;
    const figure = new Humanoid(spec, new RigSkeleton(bodyBones(PLAN)), {} as never, { quality: 'low' });
    Object.assign(figure, { eyes: { setPupil: () => {}, setLid: () => {}, turn: () => {} } });
    const eyes = new LivelyEyes(figure);
    const lid = (name: string) => figure.skeleton.get(name).bone.quaternion;
    let shut = 0, open = 0;
    for (let i = 0; i < 20 * 60; i++) {
      figure.update(1 / 60);
      eyes.update(1 / 60);
      const gap = lid('lidUpL').angleTo(lid('lidLowL'));
      if (figure.gaze.blink === 1) {
        shut += 1;
        expect(gap).toBeLessThan(1e-3);
      } else if (figure.gaze.blink === 0) {
        open += 1;
        expect(gap).toBeGreaterThan(1);
      }
    }
    expect(shut).toBeGreaterThan(5);
    expect(open).toBeGreaterThan(500);
  });
});
