import type { AndroidSpec } from '../android/android';
import { Habit } from '../rig/Habit';
import type { Clip } from '../rig/pose';
import { body, light, seams, wrap } from './body';
import { head } from './head';
import { PLANS, type Player } from './plan';
import { Visor } from './Visor';

type Performance = Pick<AndroidSpec, 'temper' | 'resting' | 'restingHands' | 'clips' | 'moods' | 'heart'>;

export function ceramic(id: Player, performance: Performance, habit?: { clips: readonly Clip[]; every: number; seed: number }): AndroidSpec {
  const look = body(id);
  return {
    ...performance,
    id,
    plan: PLANS[id],
    look,
    light: light(id),
    seams: seams(id),
    head: (plan) => [...head(plan, id, look), ...wrap(plan, id, look)],
    face: ({ figure }) => new Visor(figure, id, look.shell),
    works: habit && (({ figure }) => {
      const idle = new Habit(figure, habit.clips, habit.every, habit.seed);
      return { update: (dt) => idle.update(dt), dispose: () => {} };
    }),
  };
}
