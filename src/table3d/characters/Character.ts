// What every opponent can do, whatever it is made of (fur, scales, clay or
// brass). The card table and the director only know this interface.

import type { Object3D, Vector3 } from 'three';
import type { Stack } from '../cards/CardTable';
import type { Gather } from '../cards/gather';
import type { Act, Mood, PersonaId, QualityLevel } from '../contract';
import type { HairLevel } from '../stage/quality';

export interface CharacterOptions {
  quality: QualityLevel;
  /** 1 = normal, 2 = twice as fast. Follows the game's animation speed. */
  speed?: number;
}

/** How a card is brought to the table. */
export type PlayManner =
  /** Out of the fan and down, without any fuss: the usual one. */
  | 'lay'
  /** Put down on the near side and pushed into place. */
  | 'slide'
  /** Let go early: it sails the last stretch. */
  | 'toss'
  /** Smacked down: sure of it, or cross. */
  | 'snap'
  /** Held up for the player to see first. */
  | 'show';

export interface PlayCardPlan {
  /** Where the card comes to rest on the table: its centre, world space. */
  target: Vector3;
  /** The card's turn around the vertical axis on the table, radians. */
  yaw?: number;
  /** How large it lies there, 1 = as in the fan; it grows on its way. */
  scale?: number;
  /** Which card of the fan is taken, counted from the viewer's left. */
  slot: number;
  manner: PlayManner;
  /** 'slide': where it is put down before it is pushed to its place, world space. */
  from?: Vector3;
  /** Any number, another one for every card: no two gestures are quite the same. */
  seed: number;
  /** Seconds until the card has to lie there. */
  sec: number;
  /** It takes other cards, which are gathered at once: no lingering over it. */
  taking: boolean;
}

export interface CollectPlan {
  /** The one movement of the cards and of the hand on them, in world space. */
  gather: Gather;
  /** Seconds that one of its seconds takes. */
  pace: number;
  /** Only put the hand on the first card, and leave it there until the next plan. */
  waits?: boolean;
  /** The deck and the piles, for a hand that lies on the table all along. */
  stacks?: readonly Stack[];
}

/** The mouth of a recorded voice, in time with what is heard. */
export interface Lips {
  /** Mouth right now: open 0..1, round 0..1 (o, u); null when the voice is over or was cut off. */
  now(): { open: number; round: number } | null;
}

export interface Character {
  readonly id: PersonaId;
  /**
   * Added to the scene at OPPONENT_SEAT (space.ts). Modelled around its own
   * origin: table top at y = 0, looking along +z at the player. Whatever is
   * below the table top and behind the table edge is never seen.
   */
  readonly object: Object3D;
  /**
   * Bottom centre of the card fan the character holds. Local +y runs up
   * along the cards, local +z points at the player, who sees the backs.
   * It follows the hand (or paw, or tail) that holds the cards.
   */
  readonly fanAnchor: Object3D;
  /**
   * A card held between the fingers: the card's own frame, origin at its
   * centre, +x across, +y towards its top, +z out of its FACE. During
   * playCard() the card sticks to it from the pick until it is let go.
   */
  readonly pinchAnchor: Object3D;
  /** It holds its cards in a hand: the one it plays is drawn out from between the others, which make room (CardTable.ts). */
  readonly holdsFan?: boolean;
  /** Just above the head: where speech bubbles point. */
  readonly headAnchor: Object3D;

  /** Every frame, with real seconds (the character applies its own speed). */
  update(dt: number, time: number): void;
  setSpeed(speed: number): void;
  /** For what is only drawn on a quick device; the sculpture keeps the detail it was made with. */
  setQuality?(level: HairLevel): void;
  /** Cards in the fan. With none, the hands rest on the table. */
  setHandCount(count: number): void;
  /** `strength` 0..1: how much of the mood shows; default all of it. */
  setMood(mood: Mood, strength?: number): void;
  /** Choosing a move: the character's own way of pondering, until switched off. */
  setThinking(on: boolean): void;
  /** Look at a world position; null returns to idle glances (own cards, table, player). */
  lookAt(target: Vector3 | null): void;
  /** `take`: which of several performances for the same act (the lab); left out, it varies them by itself. */
  react(act: Act, take?: number): void;
  /** Take a card from the fan and bring it to the table, in the manner asked for. */
  playCard(plan: PlayCardPlan): void;
  /** Draw the taken cards to the pile, the hand on them all the way. */
  collect(plan: CollectPlan): void;
  /**
   * Speaks for about this long, with a speech bubble: the mouth follows `lips`
   * and stops with them. Without them the figure moves it by itself.
   * `laughing`: the whole body shakes with it.
   */
  speak(sec: number, lips?: Lips, laughing?: boolean): void;
  dispose(): void;
}

/** Characters build their meshes in small steps so the page stays responsive. */
export type CharacterFactory = (options: CharacterOptions) => Promise<Character>;
