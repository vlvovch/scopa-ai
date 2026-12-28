// The cards on their own: every choreography, driven by hand-written
// snapshots, on a felt slab under a lamp.
//
//   scene=deal|round|play|capture|cpu|scopa|sweep|briscola|trump|many|select|end
//   n=<cards taken, or lying on the table>   seat=human|cpu (who plays, or wins the trick)   dealer=human|cpu
//   lying=8 at=5 (scene=capture: so many cards on the table, taken from the sixth on)
//   held=1 open (scene=cpu: so many cards in the opponent's hand; for everybody to see, as in watch mode)
//   deck=napoletane|...  speed=1   hands=0 (nobody across the table)
//   who=furbo|... (a real opponent instead of the ball)
//   manner=lay|slide|toss|snap|show   seed=0.4 (how the opponent plays the card; every seed is a little different)
//   venue=osteria (the real room instead of the slab)   cloth=green|wine|...

import {
  Color, Euler, Group, HemisphereLight, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, SphereGeometry, SpotLight, Vector3,
} from 'three';
import type { LabContext } from './main';
import type { CardValue, ClothId, DeckType, PersonaId, Seat, Suit, TableCard, TableSnapshot, VenueId } from '../contract';
import { otherSeat, VENUE_CLOTH } from '../contract';
import { CardTable, type OpponentHands } from '../cards/CardTable';
import { gatherHand } from '../cards/gather';
import { fanPose } from '../cards/layout';
import { clamp01, smooth } from '../cards/motion';
import type { CollectPlan, PlayCardPlan, PlayManner } from '../characters/Character';
import { CHARACTER, OPPONENT_SEAT } from '../space';
import { moveMs, playsIn, TURN_MS_3D } from '../timing';

const SUITS: Suit[] = ['coins', 'cups', 'swords', 'clubs'];

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const cards = (ids: string) => ids.split(' ').filter(Boolean).map(card);

/** The other cards of the deck, in an order that looks shuffled. */
const others = (used: TableCard[]) => {
  const all = Array.from({ length: 40 }, (_, i) => (i * 23 + 7) % 40).map((i) => card(`${SUITS[Math.floor(i / 10)]}-${(i % 10) + 1}`));
  return all.filter(({ id }) => !used.some((c) => c.id === id));
};

/** A hand that is only a ball: takes the card out of the fan, shows it, lays it down, and rolls the taken cards to the pile. */
class FakeHands implements OpponentHands {
  readonly object = new Group();
  readonly fanAnchor = new Object3D();
  readonly pinchAnchor = new Object3D();
  private readonly ball = new Mesh(new SphereGeometry(0.3, 24, 16), new MeshStandardMaterial({ color: 0xb5653a, roughness: 0.9 }));
  private plan: PlayCardPlan | null = null;
  private taking: CollectPlan | null = null;
  private readonly touching = gatherHand();
  private clock = 0;
  private count = 0;

  constructor() {
    const { fan } = CHARACTER;
    this.fanAnchor.position.set(OPPONENT_SEAT.x + fan.x, OPPONENT_SEAT.y + fan.y, OPPONENT_SEAT.z + fan.z);
    this.ball.castShadow = true;
    this.object.add(this.fanAnchor, this.pinchAnchor, this.ball);
    this.pinchAnchor.position.set(-1.4, 0.4, -3.2);
  }

  setHandCount(count: number) {
    this.count = count;
  }

  playCard(plan: PlayCardPlan) {
    this.plan = plan;
    this.taking = null;
    this.clock = 0;
  }

  collect(plan: CollectPlan) {
    this.plan = null;
    this.taking = plan;
    this.clock = 0;
  }

  update(dt: number, time: number) {
    this.fanAnchor.rotation.set(-0.2 + 0.03 * Math.sin(time * 0.9), 0.02 * Math.sin(time * 0.7), 0.03 * Math.sin(time * 1.1));
    this.fanAnchor.updateMatrixWorld(true);
    const at = new Vector3(-1.4, 0.35, -3.1);
    const q = new Quaternion();
    const { plan, taking } = this;
    if (taking) {
      this.clock += dt / taking.pace;
      const { gather, waits } = taking;
      const { card, touch, holds } = gather.hand(waits ? Math.min(this.clock, gather.start) : this.clock, this.touching);
      if (!holds) this.taking = null;
      this.ball.position.set(0, touch, 0.3).applyQuaternion(card.quaternion).add(card.position);
      return;
    }
    if (plan) {
      this.clock += dt;
      const slot = fanPose(plan.slot, this.count + 1);
      const inFan = new Vector3(slot.x, slot.y, slot.z).applyMatrix4(this.fanAnchor.matrixWorld);
      const fanTurn = this.fanAnchor.quaternion.clone().multiply(new Quaternion().setFromEuler(new Euler(0, 0, slot.roll))).multiply(new Quaternion().setFromEuler(new Euler(0, Math.PI, 0)));
      const shown = new Vector3(0.4, 2.1, -2.0);
      const showTurn = new Quaternion().setFromEuler(new Euler(-0.3, -0.1, 0.05));
      const down = plan.target.clone();
      const downTurn = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, plan.yaw ?? 0, 0, 'YXZ'));
      const reach = smooth(this.clock / (plan.sec * 0.15));
      const pull = smooth((this.clock - plan.sec * 0.16) / (plan.sec * 0.25));
      const lay = smooth(clamp01((this.clock - plan.sec * 0.5) / (plan.sec * 0.45)) ** 0.8);
      const back = smooth((this.clock - plan.sec - 0.05) / 0.4);
      const rest = at.clone();
      at.lerp(inFan, reach).lerp(shown, pull).lerp(down, lay);
      at.y += Math.sin(Math.PI * lay) * 0.5;
      q.copy(fanTurn).slerp(showTurn, pull).slerp(downTurn, lay);
      at.lerp(rest, back);
      if (back >= 1) this.plan = null;
    }
    this.pinchAnchor.position.copy(at);
    this.pinchAnchor.quaternion.copy(q);
    this.ball.position.set(0, 0.75, -0.25).applyQuaternion(q).add(at);
  }
}

function base(game: TableSnapshot['game'], dealer: Seat): TableSnapshot {
  return {
    game, roundKey: 'r1', phase: 'playing', dealStage: null, dealer, turn: 'human', deckCount: 40, trump: null,
    hands: { human: [], cpu: [] }, handFaceUp: { human: true, cpu: false }, table: [], trick: null,
    piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
    selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: false, thinking: null,
    scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
  };
}

/** Plays snapshots at given moments (seconds). */
class Script {
  private readonly cues: Array<{ at: number; run: () => void }> = [];
  private clock = 0;
  length = 0;

  constructor(public state: TableSnapshot, private readonly table: CardTable) {
    this.cues.push({ at: 0, run: () => table.update(this.state) });
  }

  at(time: number, change: (state: TableSnapshot) => Partial<TableSnapshot>): this {
    this.cues.push({
      at: time,
      run: () => {
        this.state = { ...this.state, ...change(this.state) };
        this.table.update(this.state);
      },
    });
    this.length = time;
    return this;
  }

  tick(dt: number) {
    this.clock += dt;
    while (this.cues[0] && this.cues[0].at <= this.clock) this.cues.shift()!.run();
  }
}

export default async function cardsLab({ stage, params, button }: LabContext) {
  const { scene, renderer } = stage;
  const venueId = params.get('venue') as VenueId | null;
  if (venueId) {
    const { createTable, createVenue } = await import('../venues');
    const venue = await createVenue(venueId, { renderer, quality: stage.quality, accent: new Color(0xe07a3a) });
    const top = await createTable({ renderer, quality: stage.quality, cloth: (params.get('cloth') ?? VENUE_CLOTH[venueId]) as ClothId });
    venue.enter(scene);
    scene.add(venue.object, top.object);
    stage.onFrame((dt, time) => {
      venue.update(dt, time);
      top.update(dt);
      top.setDropGlow(table.dropGlow);
    });
  } else {
    const slab = new Mesh(new PlaneGeometry(14.4, 9.4), new MeshStandardMaterial({ color: 0x24613c, roughness: 0.95 }));
    slab.rotation.x = -Math.PI / 2;
    slab.position.z = 0.9;
    slab.receiveShadow = true;
    const lamp = new SpotLight(0xffdcb0, 640, 0, 0.66, 0.75);
    lamp.position.set(-2.4, 13.2, 5.2);
    lamp.target.position.set(0, 0.6, -0.6);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(4096, 4096);
    lamp.shadow.camera.near = 4;
    lamp.shadow.camera.far = 32;
    lamp.shadow.bias = -0.00012;
    lamp.shadow.normalBias = 0.012;
    lamp.shadow.radius = 3;
    scene.add(slab, lamp, lamp.target, new HemisphereLight(0xffe2c8, 0x445566, 0.9));
  }

  const manner = (params.get('manner') ?? 'lay') as PlayManner;
  // The same gesture every time, for pictures that can be compared
  const seed = Number(params.get('seed') ?? 0.4);
  const table = new CardTable({
    stage,
    manner: () => manner,
    seed: () => seed,
    deck: (params.get('deck') ?? 'napoletane') as DeckType,
  });
  window.__lab.table = table;
  scene.add(table.object);
  const speed = Number(params.get('speed') ?? 1);
  table.setSpeed(speed);
  let script: Script | null = null;
  // As in the game, things happen between two frames: hands and cards hear of them at once
  stage.onFrame((dt) => script?.tick(dt));
  const who = params.get('who') as PersonaId | null;
  if (who) {
    const { createCharacter } = await import('../characters');
    const figure = await createCharacter(who, { quality: stage.quality, speed: 1 / Math.max(0.2, speed) });
    figure.object.position.set(OPPONENT_SEAT.x, OPPONENT_SEAT.y, OPPONENT_SEAT.z);
    scene.add(figure.object);
    window.__lab.figure = figure;
    table.setOpponent(figure);
    stage.onFrame((dt, time) => figure.update(dt, time));
  } else if (params.get('hands') !== '0') {
    const hands = new FakeHands();
    scene.add(hands.object);
    table.setOpponent(hands);
    stage.onFrame((dt, time) => hands.update(dt, time));
  }

  const dealer = (params.get('dealer') ?? 'cpu') as Seat;
  const seat = (params.get('seat') ?? 'human') as Seat;
  const n = Number(params.get('n') ?? 1);
  const name = params.get('scene') ?? 'deal';
  const start = () => {
    playsIn(manner, seat === 'cpu' && (name === 'take' || name === 'scopa'));
    script = scenarios[name]({
      table, dealer, seat, n, speed, lying: Number(params.get('lying') ?? Math.max(5, n)), at: Number(params.get('at') ?? 1),
      held: Number(params.get('held') ?? 3), open: params.has('open'),
    });
    window.__lab.script = script;
  };
  const log: string[] = [];
  window.__lab.log = log;
  table.setActions({
    onHandCardClick: (id) => {
      log.push(`click ${id}`);
      if (!script) return;
      const { handCardId } = script.state.selection;
      script.state = { ...script.state, selection: { handCardId: handCardId === id ? null : id, targetIds: [], chosenIds: [] } };
      table.update(script.state);
    },
    onHandCardDoubleClick: (id) => log.push(`double ${id}`),
    onHandCardDragStart: (id) => log.push(`drag ${id}`),
    onHandCardDrop: (id, over) => {
      log.push(`drop ${id} ${over}`);
      if (!over || !script) return;
      const { hands, table: lying } = script.state;
      const played = hands.human.find((c) => c.id === id)!;
      script.state = { ...script.state, hands: { ...hands, human: hands.human.filter((c) => c !== played) }, table: [...lying, played] };
      table.update(script.state);
    },
    onTableCardClick: (id) => log.push(`table ${id}`),
    onPileClick: (pile) => log.push(`pile ${pile}`),
  });
  await table.ready;
  start();
  stage.onFrame((dt, time) => table.tick(dt, time));
  for (const key of Object.keys(scenarios)) {
    button(key, () => {
      params.set('scene', key);
      location.search = params.toString();
    });
  }
}

interface Setting {
  table: CardTable;
  dealer: Seat;
  seat: Seat;
  n: number;
  speed: number;
  lying: number;
  at: number;
  held: number;
  open: boolean;
}

const HUMAN = 'coins-7 cups-10 clubs-3';
const CPU = 'swords-6 coins-4 cups-1';
const TABLE = 'cups-3 swords-5 coins-2 clubs-9 swords-1 cups-6 coins-9 clubs-7 swords-8 cups-2 clubs-1 swords-10 coins-6 clubs-4';

/** In the middle of a round: `lying` cards on the table, some won already. */
function midGame(dealer: Seat, lying: number, won = 8): TableSnapshot {
  const state = base('scopa', dealer);
  state.hands = { human: cards(HUMAN), cpu: cards(CPU) };
  state.table = cards(TABLE).slice(0, lying);
  const rest = others([...state.hands.human, ...state.hands.cpu, ...cards(TABLE)]);
  state.piles = {
    human: { cards: rest.slice(0, won), scopaCards: [] },
    cpu: { cards: rest.slice(won, won * 2 - 2), scopaCards: [] },
  };
  state.deckCount = 40 - 6 - lying - won * 2 + 2;
  state.canAct = true;
  return state;
}

const without = (list: TableCard[], gone: TableCard[]) => list.filter((c) => !gone.some((g) => g.id === c.id));

const scenarios: Record<string, (setting: Setting) => Script> = {
  deal: ({ table, dealer, speed }) => {
    const { dealTable, dealPause, dealHands } = TURN_MS_3D;
    const s = speed / 1000;
    return new Script({ ...base('scopa', dealer), phase: 'dealing', dealStage: 'pause' }, table)
      .at(0.3, () => ({ dealStage: 'table', deckCount: 36, table: cards(TABLE).slice(0, 4) }))
      .at(0.3 + dealTable * s, () => ({ dealStage: 'pause' }))
      .at(0.3 + (dealTable + dealPause) * s, () => ({ dealStage: 'hands', deckCount: 30, hands: { human: cards(HUMAN), cpu: cards(CPU) } }))
      .at(0.3 + (dealTable + dealPause + dealHands) * s, () => ({ dealStage: null, phase: 'playing', canAct: true }));
  },
  round: ({ table, dealer, speed }) => {
    const { dealTable, dealPause, dealHands } = TURN_MS_3D;
    const s = speed / 1000;
    const end = { ...base('scopa', dealer), deckCount: 0, phase: 'roundEnd' as const };
    const all = others([]);
    end.piles = { human: { cards: all.slice(0, 22), scopaCards: [all[5], all[14]] }, cpu: { cards: all.slice(22), scopaCards: [all[30]] } };
    return new Script(end, table)
      .at(0.4, () => ({
        ...base('scopa', otherSeat(dealer)), roundKey: 'r2', phase: 'dealing', dealStage: 'table', deckCount: 36, table: cards(TABLE).slice(0, 4),
      }))
      .at(0.4 + dealTable * s, () => ({ dealStage: 'pause' }))
      .at(0.4 + (dealTable + dealPause) * s, () => ({ dealStage: 'hands', deckCount: 30, hands: { human: cards(HUMAN), cpu: cards(CPU) } }))
      .at(0.4 + (dealTable + dealPause + dealHands) * s, () => ({ dealStage: null, phase: 'playing', canAct: true }));
  },
  play: ({ table, dealer, n }) => new Script(midGame(dealer, Math.max(3, n)), table)
    .at(0.5, (s) => ({ hands: { ...s.hands, human: s.hands.human.slice(1) }, table: [...s.table, s.hands.human[0]], canAct: false })),
  capture: (setting) => takeScene(setting, false),
  scopa: (setting) => takeScene(setting, true),
  cpu: ({ table, dealer, n, speed, held, open }) => {
    const s = speed / 1000;
    const state = midGame(dealer, n > 1 ? n : 5);
    state.hands.cpu = state.hands.cpu.slice(0, held);
    state.handFaceUp = { ...state.handFaceUp, cpu: open };
    const played = state.hands.cpu[Math.min(1, held - 1)];
    return new Script({ ...state, canAct: false, turn: 'cpu' }, table)
      .at(0.4, () => ({ play: { seat: 'cpu', card: played, captured: [], phase: 'reveal' } }))
      .at(0.4 + TURN_MS_3D.reveal * s, () => ({ play: { seat: 'cpu', card: played, captured: [], phase: 'moving' } }))
      .at(0.4 + (TURN_MS_3D.reveal + moveMs()) * s, (now) => ({
        play: null, hands: { ...now.hands, cpu: without(now.hands.cpu, [played]) }, table: [...now.table, played], canAct: true, turn: 'human',
      }));
  },
  sweep: ({ table, dealer, seat, n }) => {
    const state = midGame(dealer, Math.max(2, n), 14);
    return new Script({ ...state, hands: { human: [], cpu: [] }, deckCount: 0, canAct: false, phase: 'roundEnd' }, table)
      .at(0.4, (s) => ({ table: [], piles: { ...s.piles, [seat]: { ...s.piles[seat], cards: [...s.piles[seat].cards, ...s.table] } } }));
  },
  briscola: ({ table, dealer, seat, speed }) => {
    const s = speed / 1000;
    const state = base('briscola', dealer);
    const trump = card('cups-7');
    const [human, cpu] = [cards(HUMAN), cards(CPU)];
    const lead = cpu[0];
    const answer = human[2];
    const played = 0.3 + (TURN_MS_3D.dealHands + 700) * s;
    const landed = played + (TURN_MS_3D.reveal + moveMs()) * s;
    const done = landed + 1 + (TURN_MS_3D.playerMove + TURN_MS_3D.trickVisible) * s;
    const empty = { lead: null, follow: null, winner: null };
    return new Script({ ...state, phase: 'dealing', dealStage: 'pause', trick: empty }, table)
      .at(0.3, () => ({ dealStage: 'hands', deckCount: 34, trump, hands: { human, cpu } }))
      .at(played, () => ({ dealStage: null, phase: 'playing', turn: 'cpu', play: { seat: 'cpu', card: lead, captured: [], phase: 'reveal' } }))
      .at(played + TURN_MS_3D.reveal * s, () => ({ play: { seat: 'cpu', card: lead, captured: [], phase: 'moving' } }))
      .at(landed, () => ({
        play: null, hands: { human, cpu: without(cpu, [lead]) }, table: [lead], trick: { ...empty, lead: { seat: 'cpu', card: lead } }, canAct: true, turn: 'human',
      }))
      .at(landed + 1, () => ({
        hands: { human: without(human, [answer]), cpu: without(cpu, [lead]) }, table: [lead, answer], canAct: false, turn: null,
        trick: { lead: { seat: 'cpu', card: lead }, follow: { seat: 'human', card: answer }, winner: seat },
      }))
      .at(done, (now) => ({ trick: empty, table: [], piles: { ...now.piles, [seat]: { cards: [lead, answer], scopaCards: [] } } }))
      .at(done + TURN_MS_3D.draw * s, (now) => ({
        deckCount: 32, hands: { human: [...now.hands.human, card('clubs-10')], cpu: [...now.hands.cpu, card('coins-3')] }, canAct: true, turn: 'human',
      }));
  },
  trump: ({ table, dealer }) => {
    const state = base('briscola', dealer);
    const trump = card('cups-7');
    const empty = { lead: null, follow: null, winner: null };
    const rest = others([...cards(HUMAN), ...cards(CPU), trump, card('coins-3')]);
    Object.assign(state, {
      deckCount: 2, trump, trick: empty, canAct: false, hands: { human: cards(HUMAN).slice(0, 2), cpu: cards(CPU).slice(0, 2) },
      piles: { human: { cards: rest.slice(0, 16), scopaCards: [] }, cpu: { cards: rest.slice(16, 34), scopaCards: [] } },
    });
    return new Script(state, table).at(0.5, (s) => ({
      deckCount: 0, trump: null, canAct: true, hands: { human: [...s.hands.human, card('coins-3')], cpu: [...s.hands.cpu, trump] },
    }));
  },
  many: ({ table, dealer, n }) => new Script(midGame(dealer, n, 4), table),
  select: ({ table, dealer, n }) => new Script(midGame(dealer, Math.max(4, n)), table)
    .at(0.4, (s) => ({ selection: { handCardId: s.hands.human[1].id, targetIds: s.table.slice(1, 4).map((c) => c.id), chosenIds: [] } }))
    .at(1.4, (s) => ({ selection: { ...s.selection, chosenIds: [s.table[2].id] } })),
  end: ({ table, dealer }) => {
    const all = others([]);
    const state = { ...base('scopa', dealer), deckCount: 0, phase: 'roundEnd' as const };
    state.piles = { human: { cards: all.slice(0, 22), scopaCards: [all[5], all[14], all[20]] }, cpu: { cards: all.slice(22), scopaCards: [all[30], all[36]] } };
    return new Script(state, table);
  },
};

/** A capture of n cards by `seat`, as the game's timers show it. */
function takeScene({ table, dealer, seat, n, speed, lying, at }: Setting, scopa: boolean): Script {
  const s = speed / 1000;
  const state = midGame(dealer, scopa ? n : lying);
  const played = state.hands[seat][scopa ? 1 : 0];
  const captured = scopa ? state.table : state.table.slice(at, at + n);
  const moving = 0.4 + (seat === 'cpu' ? TURN_MS_3D.reveal * s : 0);
  const taking = moving + (seat === 'cpu' ? moveMs() : TURN_MS_3D.playerMove) * s;
  const script = new Script({ ...state, canAct: seat === 'human', turn: seat }, table);
  const play = { seat, card: played, captured };
  if (seat === 'cpu') script.at(0.4, () => ({ play: { ...play, phase: 'reveal' }, canAct: false }));
  return script
    .at(moving, () => ({ play: { ...play, phase: 'moving' }, canAct: false }))
    .at(taking, (now) => ({
      play: { ...play, phase: 'capturing' },
      table: without(now.table, captured),
      hands: { ...now.hands, [seat]: without(now.hands[seat], [played]) },
      piles: {
        ...now.piles,
        [seat]: {
          cards: [...now.piles[seat].cards, played, ...captured],
          scopaCards: scopa ? [played] : [],
        },
      },
    }))
    .at(taking + TURN_MS_3D.capture * s, () => ({ play: null, canAct: seat === 'cpu', turn: otherSeat(seat) }));
}
