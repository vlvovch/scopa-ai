// What the opponent makes of the moves: the real director, cards and figure
// play through a few scripted turns, as in the game.
//
//   scene=robbed|snatched|suspense|respect|scopa|offered|givenup|briscola|hair|trump|trumped
//   who=furbo|...   venue=osteria|... (default: where the figure is at home)
//   n=3 (robbed: how many times in a row)   then=spared|scopa|taken (suspense: how it ends)
//   by=human (scopa, trump: whose)   deck=0 (trump: in the last tricks)   wait=3 (seconds the player thinks)   take=0 (which performance; default: as they come)
//   nerves=1 cheek=0 gallant=1 memory=1 talkative=1 (the figure's temper)   won=6 (cards the player has taken, of 12)   speed=1   lang=it   seed=1

import { Color } from 'three';
import { CardTable } from '../cards/CardTable';
import { createCharacter } from '../characters';
import { seededRandom } from '../characters/sculpt/noise';
import type { CardValue, PersonaId, Seat, Suit, TableCard, TableEvent, TableSnapshot, VenueId } from '../contract';
import { otherSeat } from '../contract';
import { Director, type SpeechLine } from '../director/Director';
import { diffSnapshots } from '../director/events';
import { PERSONAS } from '../director/personas';
import { Effects } from '../effects/Effects';
import { OPPONENT_SEAT } from '../space';
import { moveMs, playsIn, TURN_MS_3D } from '../timing';
import { createTable, createVenue } from '../venues';
import type { LabContext } from './main';

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const cards = (ids: string) => ids.split(' ').filter(Boolean).map(card);
const without = (list: readonly TableCard[], gone: readonly TableCard[]) => list.filter(({ id }) => !gone.some((g) => g.id === id));

type Cue = { at: number; change: (state: TableSnapshot) => Partial<TableSnapshot> };

/** Writes down turns the way the games' own timers show them. */
class Turns {
  readonly cues: Cue[] = [];
  now = 0.6;

  constructor(private readonly s: number) {}

  wait(sec: number): this {
    this.now += sec * this.s;
    return this;
  }

  private cue(change: Cue['change'], sec = 0): void {
    this.cues.push({ at: this.now, change });
    this.now += sec * this.s;
  }

  /** Scopa: `seat` plays `id` and takes the cards named, if any. */
  play(seat: Seat, id: string, takes = ''): this {
    const played = card(id);
    const captured = cards(takes);
    const play = { seat, card: played, captured };
    if (seat === 'cpu') {
      playsIn('lay', takes !== '');
      this.cue(() => ({ thinking: 'cpu' }), 1.2);
      this.cue(() => ({ thinking: null, play: { ...play, phase: 'reveal' } }), TURN_MS_3D.reveal / 1000);
    }
    if (seat === 'cpu' || takes) this.cue(() => ({ canAct: false, play: { ...play, phase: 'moving' } }), (seat === 'cpu' ? moveMs() : TURN_MS_3D.playerMove) / 1000);
    const hand = (s: TableSnapshot) => ({ ...s.hands, [seat]: without(s.hands[seat], [played]) });
    if (takes) {
      this.cue((s) => {
        const table = without(s.table, captured);
        const pile = s.piles[seat];
        return {
          play: { ...play, phase: 'capturing' }, hands: hand(s), table,
          piles: { ...s.piles, [seat]: { cards: [...pile.cards, ...captured, played], scopaCards: table.length ? pile.scopaCards : [...pile.scopaCards, played] } },
        };
      }, TURN_MS_3D.capture / 1000);
      this.cue(() => ({ play: null, turn: otherSeat(seat), canAct: seat === 'cpu' }));
    } else {
      this.cue((s) => ({ play: null, hands: hand(s), table: [...s.table, played], turn: otherSeat(seat), canAct: seat === 'cpu' }));
    }
    return this;
  }

  /** Briscola: one trick, `lead` against `follow`. */
  trick(leader: Seat, lead: string, follow: string, winner: Seat, wait: number): this {
    const [first, second] = [card(lead), card(follow)];
    const [a, b] = [{ seat: leader, card: first }, { seat: otherSeat(leader), card: second }];
    const lay = (seat: Seat, played: TableCard) => {
      if (seat !== 'cpu') return;
      this.cue(() => ({ play: { seat, card: played, captured: [], phase: 'reveal' }, canAct: false }), TURN_MS_3D.reveal / 1000);
      this.cue(() => ({ play: { seat, card: played, captured: [], phase: 'moving' } }), moveMs() / 1000);
    };
    lay(leader, first);
    this.cue((s) => ({
      play: null, hands: { ...s.hands, [leader]: without(s.hands[leader], [first]) }, table: [first],
      trick: { lead: a, follow: null, winner: null }, turn: b.seat, canAct: b.seat === 'human',
    }), wait);
    lay(b.seat, second);
    this.cue((s) => ({
      play: null, hands: { ...s.hands, [b.seat]: without(s.hands[b.seat], [second]) }, table: [first, second],
      trick: { lead: a, follow: b, winner }, turn: null, canAct: false,
    }), (TURN_MS_3D.playerMove + TURN_MS_3D.trickVisible) / 1000);
    this.cue((s) => ({
      table: [], trick: { lead: null, follow: null, winner: null }, turn: winner,
      piles: { ...s.piles, [winner]: { ...s.piles[winner], cards: [...s.piles[winner].cards, first, second] } },
    }), 1);
    return this;
  }
}

const SCENES: Record<string, { table: string; human: string; cpu: string; play: (t: Turns, p: URLSearchParams) => Turns }> = {
  robbed: {
    table: 'cups-10 swords-9', human: 'clubs-6 coins-5 swords-4', cpu: 'cups-6 swords-5 cups-4',
    play: (t, p) => {
      const n = Number(p.get('n') ?? 1);
      [['cups-6', 'clubs-6'], ['swords-5', 'coins-5'], ['cups-4', 'swords-4']].slice(0, n).forEach(([mine, yours]) => {
        t.play('cpu', mine).wait(1.4).play('human', yours, mine).wait(0.9);
      });
      return t;
    },
  },
  snatched: {
    table: 'cups-10 swords-9', human: 'clubs-6 coins-5 swords-4', cpu: 'cups-6 swords-5 cups-4',
    play: (t) => t.play('human', 'clubs-6').wait(0.4).play('cpu', 'cups-6', 'clubs-6').wait(2.4).play('human', 'coins-5').wait(0.4).play('cpu', 'swords-5', 'coins-5'),
  },
  suspense: {
    table: 'cups-5', human: 'clubs-7 coins-5 swords-10', cpu: 'cups-2 swords-3 cups-4',
    play: (t, p) => {
      t.play('cpu', 'cups-2').wait(Number(p.get('wait') ?? 3.4));
      const then = p.get('then') ?? 'spared';
      if (then === 'scopa') return t.play('human', 'clubs-7', 'cups-5 cups-2');
      return then === 'taken' ? t.play('human', 'coins-5', 'cups-5') : t.play('human', 'swords-10');
    },
  },
  respect: {
    table: 'clubs-7 coins-2 coins-1 swords-9 cups-8', human: 'clubs-10 coins-5 swords-4', cpu: 'cups-6 swords-5 cups-4',
    play: (t) => t.wait(0.5).play('human', 'clubs-10', 'clubs-7 coins-2 coins-1'),
  },
  scopa: {
    table: 'cups-5 cups-2', human: 'clubs-7 coins-5 swords-4', cpu: 'swords-7 swords-5 cups-4',
    play: (t, p) => (p.get('by') === 'human' ? t.play('human', 'clubs-7', 'cups-5 cups-2') : t.play('cpu', 'swords-7', 'cups-5 cups-2')),
  },
  // The sette bello is laid down for the other side to take
  offered: {
    table: 'cups-10 swords-9', human: 'coins-7 clubs-2 swords-4', cpu: 'cups-7 swords-5 cups-4',
    play: (t) => t.play('human', 'coins-7').wait(1).play('cpu', 'cups-7', 'coins-7'),
  },
  givenup: {
    table: 'cups-10 swords-9', human: 'clubs-7 clubs-2 swords-4', cpu: 'coins-7 swords-5 cups-4',
    play: (t, p) => t.play('cpu', 'coins-7').wait(Number(p.get('wait') ?? 3)).play('human', 'clubs-7', 'coins-7'),
  },
  briscola: {
    table: '', human: 'cups-2 coins-5 swords-4', cpu: 'coins-1 swords-5 clubs-4',
    play: (t, p) => t.trick('cpu', 'coins-1', 'cups-2', 'human', Number(p.get('wait') ?? 3)),
  },
  hair: {
    table: '', human: 'coins-1 coins-5 swords-4', cpu: 'coins-3 swords-5 clubs-4',
    play: (t) => t.trick('cpu', 'coins-3', 'coins-1', 'human', 1.6),
  },
  // An ace taken with it: that hurts
  trumped: {
    table: '', human: 'cups-3 coins-5 swords-4', cpu: 'coins-1 swords-5 clubs-4',
    play: (t) => t.trick('cpu', 'coins-1', 'cups-3', 'human', 1.6),
  },
  trump: {
    table: '', human: 'cups-3 coins-5 swords-4', cpu: 'cups-1 swords-5 clubs-4',
    play: (t, p) => (p.get('by') === 'human' ? t.trick('human', 'cups-3', 'swords-5', 'human', 1.8) : t.trick('cpu', 'cups-1', 'swords-4', 'cpu', Number(p.get('wait') ?? 3))),
  },
};

export default async function feel({ stage, params, button }: LabContext) {
  const { scene, renderer } = stage;
  const who = (params.get('who') ?? 'furbo') as PersonaId;
  const speed = Number(params.get('speed') ?? 1);
  Math.random = seededRandom(Number(params.get('seed') ?? 1));
  const persona = PERSONAS[who];
  for (const key of ['nerves', 'cheek', 'gallant', 'memory'] as const) if (params.has(key)) persona.temper[key] = Number(params.get(key));
  if (params.has('talkative')) persona.talkative = Number(params.get('talkative'));

  const accent = new Color(persona.accent);
  const [venue, top, figure] = await Promise.all([
    createVenue((params.get('venue') ?? persona.venue) as VenueId, { renderer, quality: stage.quality, accent }),
    createTable({ renderer, quality: stage.quality, cloth: 'green' }),
    createCharacter(who, { quality: stage.quality, speed: 1 / Math.max(0.2, speed) }),
  ]);
  venue.enter(scene);
  figure.object.position.set(OPPONENT_SEAT.x, OPPONENT_SEAT.y, OPPONENT_SEAT.z);
  const effects = new Effects();
  await effects.ready;
  const cardTable = new CardTable({ stage, deck: 'napoletane' });
  cardTable.setSpeed(speed);
  scene.add(venue.object, top.object, figure.object, effects.object, cardTable.object);

  const bubble = document.createElement('p');
  bubble.style.cssText = 'position:fixed;top:12px;left:12px;margin:0;font:18px sans-serif;color:#fff';
  document.body.appendChild(bubble);
  /** What happened when, for the console and the films. */
  const log: string[] = [];
  const note = (text: string) => log.push(`${stage.time.toFixed(2)} ${text}`);
  const say = (line: SpeechLine | null) => {
    bubble.textContent = line?.text ?? '';
    if (line) note(`"${line.text}"`);
  };
  const director = new Director({ stage, effects, say });
  director.sound = false;
  director.duration = speed;
  director.language = params.get('lang') === 'it' ? 'it' : 'en';
  director.table = cardTable;
  const react = figure.react.bind(figure);
  const setMood = figure.setMood.bind(figure);
  const take = params.has('take') ? Number(params.get('take')) : undefined;
  let mood = '';
  figure.react = (act) => {
    note(act);
    react(act, take);
  };
  figure.setMood = (next, strength) => {
    const text = `mood ${next} ${(strength ?? 1).toFixed(2)}`;
    if (text !== mood) note((mood = text));
    setMood(next, strength);
  };
  cardTable.setOpponent(figure);
  director.setCast(who, figure, venue);
  Object.assign(window.__lab, { log, director, figure, table: cardTable });
  await cardTable.ready;

  const name = params.get('scene') ?? 'robbed';
  const setting = SCENES[name];
  const briscola = ['briscola', 'hair', 'trump', 'trumped'].includes(name);
  const used = cards([setting.table, setting.human, setting.cpu, 'cups-7'].join(' '));
  const rest = (['clubs', 'swords', 'cups', 'coins'] as const).flatMap((suit) => Array.from({ length: 10 }, (_, i) => card(`${suit}-${i + 1}`)))
    .filter(({ id }) => !used.some((c) => c.id === id));
  const won = Number(params.get('won') ?? 6);
  let state: TableSnapshot = {
    game: briscola ? 'briscola' : 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'human', turn: ['snatched', 'respect', 'offered'].includes(name) || params.get('by') === 'human' ? 'human' : 'cpu',
    deckCount: Number(params.get('deck') ?? 24), trump: briscola && params.get('deck') !== '0' ? card('cups-7') : null, trumpSuit: briscola ? 'cups' : undefined,
    hands: { human: cards(setting.human), cpu: cards(setting.cpu) }, handFaceUp: { human: true, cpu: false }, table: cards(setting.table),
    trick: briscola ? { lead: null, follow: null, winner: null } : null,
    piles: { human: { cards: rest.slice(0, won), scopaCards: [] }, cpu: { cards: rest.slice(won, 12), scopaCards: [] } }, play: null,
    selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: false, thinking: null,
    scores: { human: 3, cpu: 3 }, targetScore: 11, roundResult: null,
  };
  const show = (next: TableSnapshot, events: TableEvent[]) => {
    state = next;
    cardTable.update(next);
    director.observe(next, events);
  };
  show(state, []);
  const { cues } = setting.play(new Turns(speed), params);
  let clock = 0;
  stage.onFrame((dt, time) => {
    clock += dt;
    while (cues[0] && cues[0].at <= clock) {
      const next = { ...state, ...cues.shift()!.change(state) };
      show(next, diffSnapshots(state, next));
    }
    director.tick(dt);
    venue.update(dt, time);
    top.update(dt);
    figure.update(dt, time);
    cardTable.tick(dt, time);
    effects.tick(dt);
  });
  for (const key of Object.keys(SCENES)) {
    button(key, () => {
      params.set('scene', key);
      location.search = params.toString();
    });
  }
}
