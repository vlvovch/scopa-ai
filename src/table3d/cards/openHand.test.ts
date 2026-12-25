import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { openTurn, turnOf } from './openHand';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
/** As a card is held while it is played (rig/CardPlay.ts). */
const held = (turn: number, pitch: number) =>
  new Quaternion().setFromAxisAngle(Y, turn).multiply(new Quaternion().setFromAxisAngle(X, -pitch));

describe('openTurn', () => {
  it('reads the turn of a card, upright or flat', () => {
    for (const pitch of [-0.3, 0, 0.8, Math.PI / 2]) for (const turn of [0.2, 1.5, 3, 4]) expect(turnOf(held(turn, pitch))).toBeCloseTo(turn, 6);
  });

  it('keeps the face towards the player all the way', () => {
    const from = 3.3, yaw = 0.05, steps = 40;
    const before = new Quaternion();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      // The hand turns the card late and quickly
      const hand = held(from + (yaw - from) * Math.min(1, Math.max(0, 2 * u - 0.7)), (Math.PI / 2) * u);
      const card = hand.clone().multiply(new Quaternion().setFromAxisAngle(Y, openTurn(hand, from, yaw, u)));
      const face = new Vector3(0, 0, 1).applyQuaternion(card);
      expect(face.y + face.z).toBeGreaterThan(0.2);
      if (i > 0) expect(card.angleTo(before)).toBeLessThan(0.35);
      before.copy(card);
    }
    // At rest as if nothing had been different
    expect(before.angleTo(held(yaw, Math.PI / 2))).toBeLessThan(1e-6);
  });
});
