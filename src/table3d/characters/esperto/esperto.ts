// Esperto, the old snake: borsalino, gold-rimmed glasses, burgundy bow tie.
//
//   plan.ts        measurements and bones
//   head.ts        the sculpted head       wear.ts    hat, glasses, tie, card holder
//   tubes.ts       body, coil and tail     scales.ts  their skin
//   Snake.ts       the rig                 SnakeSpine.ts, Tail.ts  its moving parts
//   moves.ts       moods and performances

import type { CharacterFactory } from '../Character';
import { createSnake } from './Snake';

export const create: CharacterFactory = (options) => createSnake(options);
