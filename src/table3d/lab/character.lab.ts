// An opponent at a bare table under neutral light.
//
//   persona=furbo   reaction=scopa (or robbed, ...)   take=0 (which performance)   mood=smug   thinking   speak=2
//   cards=3 (cards in hand)   play=1 (plays the middle card)   manner=lay|slide|toss|snap|show   seed=0.4   collect=1
//   player (it looks at the player)   at=0.5 (when the reaction or the play starts)   speed=1
//   cam=game|close|face|side|hands   turn=<degrees>   x=<target x of the played card> z=<..>
//   venue=osteria|... (that place's light and table instead of the neutral ones)

import {
  BoxGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Euler, Group, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, PMREMGenerator, SRGBColorSpace,
  TextureLoader, Vector3, type Object3D,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Gather } from '../cards/gather';
import { fanPose } from '../cards/layout';
import { Pose } from '../cards/motion';
import { createCharacter } from '../characters';
import type { PlayManner } from '../characters/Character';
import type { Act, Mood, PersonaId, VenueId } from '../contract';
import { CARD_H, CARD_W, OPPONENT_SEAT, TABLE } from '../space';
import type { Stage } from '../stage/Stage';
import { moveMs, playsIn, TURN_MS_3D } from '../timing';
import type { LabContext } from './main';

const ACTS: Act[] = [
  'greet', 'pickUpCards', 'yourTurn', 'capture', 'bigCapture', 'scopa', 'setteBello', 'noCapture', 'oppCapture', 'oppBigCapture', 'oppScopa',
  'oppSetteBello', 'impatient', 'poked', 'winRound', 'loseRound', 'tieRound', 'winMatch', 'loseMatch',
  'robbed', 'robbedAgain', 'robbedDespair', 'resigned', 'snatched', 'nervous', 'relieved', 'gloat', 'respect', 'byAHair',
];
const MOODS: Mood[] = ['neutral', 'happy', 'smug', 'worried', 'sad', 'angry', 'focused'];

/** Camera positions and targets relative to the seat, and the field of view. */
const CAMERAS: Record<string, [number[], number[], number]> = {
  close: [[0, 5.2, 12.5], [0, 2.7, 0], 30],
  face: [[0, 5.2, 9], [0, 3.7, 0.3], 24],
  hands: [[0, 5.5, 11], [0.3, 1.3, 1.4], 24],
};

export default async function character({ stage, params, button }: LabContext) {
  const { scene, camera } = stage;
  const venueId = params.get('venue') as VenueId | null;
  if (venueId) await enterVenue(stage, venueId);
  else neutralStudio(stage);

  const start = performance.now();
  const figure = await createCharacter((params.get('persona') ?? 'furbo') as PersonaId, {
    quality: stage.quality, speed: Number(params.get('speed') ?? 1),
  });
  console.warn(`character built in ${Math.round(performance.now() - start)} ms`);
  figure.object.position.set(OPPONENT_SEAT.x, OPPONENT_SEAT.y, OPPONENT_SEAT.z);
  scene.add(figure.object);
  window.__lab.figure = figure;

  // Cards: simple planes with real artwork
  const [back, front] = await Promise.all(['back', 'coins-7'].map(printed));
  const plane = new PlaneGeometry(CARD_W, CARD_H);
  const makeCard = (): Object3D => {
    const card = new Group();
    const face = new Mesh(plane, new MeshStandardMaterial({ map: front, roughness: 0.6 }));
    const rear = new Mesh(plane, new MeshStandardMaterial({ map: back, roughness: 0.6, side: DoubleSide }));
    rear.position.z = -0.012;
    rear.rotation.y = Math.PI;
    card.add(face, rear);
    card.traverse((o) => {
      o.castShadow = o.receiveShadow = true;
    });
    return card;
  };
  let hand: Object3D[] = [];
  const deal = (count: number) => {
    hand.forEach((card) => card.removeFromParent());
    hand = Array.from({ length: count }, (_, slot) => {
      const card = makeCard();
      const pose = fanPose(slot, count);
      card.position.set(pose.x, pose.y, pose.z);
      card.rotation.set(0, Math.PI, 0);
      card.rotation.order = 'ZYX';
      card.rotation.z = pose.roll;
      figure.fanAnchor.add(card);
      return card;
    });
    figure.setHandCount(count);
  };
  deal(Number(params.get('cards') ?? 3));

  let played: Object3D | null = null;
  const target = new Vector3(Number(params.get('x') ?? 0.7), 0.02, Number(params.get('z') ?? -0.95));
  const manner = (params.get('manner') ?? 'lay') as PlayManner;
  playsIn(manner);
  const play = () => {
    const slot = Math.floor((hand.length - 1) / 2);
    if (slot < 0) return;
    played = hand[slot];
    scene.attach(played);
    figure.playCard({ target, yaw: 0.06, slot, manner, seed: Number(params.get('seed') ?? 0.4), sec: TURN_MS_3D.reveal / 1000 + moveMs() / 1000, taking: false });
    figure.setHandCount(hand.length - 1);
    hand = hand.filter((card) => card !== played);
  };
  const act = () => {
    const reaction = params.get('reaction') as Act | null;
    if (reaction) figure.react(reaction, params.has('take') ? Number(params.get('take')) : undefined);
    if (params.has('play')) play();
    if (params.has('speak')) figure.speak(Number(params.get('speak')) || 2);
    if (params.has('collect')) {
      const lying = (x: number, z: number, turn = 0) => {
        const pose = new Pose();
        pose.position.set(x, 0.02, z);
        pose.quaternion.setFromEuler(new Euler(-Math.PI / 2, turn, 0));
        return pose;
      };
      const gather = new Gather({
        seat: 'cpu', cards: [-1.4, 0, 1.4].map((x) => lying(x, -0.95)), rest: [0, 1, 2].map(() => lying(4.9, -2.4, Math.PI)),
        others: [], reach: 0.35, sec: 1, relish: 0.3, seed: Number(params.get('seed') ?? 0.4),
      });
      figure.collect({ gather, pace: 1 });
    }
  };
  figure.setMood((params.get('mood') ?? 'neutral') as Mood);
  if (params.has('thinking')) figure.setThinking(true);
  if (params.has('player')) figure.lookAt(new Vector3(0, 8.6, 12.4));
  const at = Number(params.get('at') ?? 0.5);
  let acted = false;

  ACTS.forEach((r) => button(r, () => figure.react(r)));
  MOODS.forEach((m) => button(`mood: ${m}`, () => figure.setMood(m)));
  let thinking = params.has('thinking');
  button('think', () => figure.setThinking((thinking = !thinking)));
  button('speak', () => figure.speak(2));
  button('play', play);
  button('deal', () => deal(3));
  button('no cards', () => deal(0));

  const view = CAMERAS[params.get('cam') ?? 'game'];
  const turn = (Number(params.get('turn') ?? (params.get('cam') === 'side' ? 80 : 0)) * Math.PI) / 180;
  const [from, to, fov] = view ?? CAMERAS.close;
  stage.onFrame((dt, time) => {
    if (!acted && time >= at) {
      acted = true;
      act();
    }
    figure.update(dt, time);
    if (played) {
      figure.pinchAnchor.getWorldPosition(played.position);
      figure.pinchAnchor.getWorldQuaternion(played.quaternion);
    }
    if (!view && !turn) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    const x = from[0] * Math.cos(turn) + from[2] * Math.sin(turn);
    const z = from[2] * Math.cos(turn) - from[0] * Math.sin(turn);
    camera.position.set(x + OPPONENT_SEAT.x, from[1], z + OPPONENT_SEAT.z);
    camera.lookAt(to[0] + OPPONENT_SEAT.x, to[1], to[2] + OPPONENT_SEAT.z);
    camera.updateMatrixWorld();
  });
}

/** The artwork is partly transparent: print it on card stock. */
async function printed(name: string): Promise<CanvasTexture> {
  const { image } = await new TextureLoader().loadAsync(`/cards/napoletane/${name}.webp`);
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 1000;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6f0e2';
  ctx.fillRect(0, 0, 600, 1000);
  ctx.drawImage(image as HTMLImageElement, 0, 0, 600, 1000);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function neutralStudio({ scene, renderer }: Stage): void {
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.36;
  scene.add(new HemisphereLight(0xffe6cc, 0x3a3f55, 0.55));
  const key = new DirectionalLight(0xffedd2, 1.9);
  key.position.set(-5, 11, 7);
  key.target.position.set(0, 1.5, -3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  const rim = new DirectionalLight(0x9db8ff, 1.8);
  rim.position.set(6, 6, -14);
  rim.target.position.set(0, 2, -4);
  scene.add(key, key.target, rim, rim.target);

  const table = new Mesh(
    new BoxGeometry(TABLE.halfW * 2, TABLE.thickness, TABLE.halfD * 2),
    new MeshStandardMaterial({ color: 0x5b3a24, roughness: 0.7 }),
  );
  table.position.set(0, -TABLE.thickness / 2, TABLE.centerZ);
  table.receiveShadow = true;
  scene.add(table);
}

async function enterVenue(stage: Stage, id: VenueId): Promise<void> {
  const { createTable, createVenue } = await import('../venues');
  const venue = await createVenue(id, { renderer: stage.renderer, quality: stage.quality, accent: new Color(0xe0792f) });
  const table = await createTable({ renderer: stage.renderer, quality: stage.quality, cloth: 'green' });
  stage.scene.add(venue.object, table.object);
  venue.enter(stage.scene);
  stage.onFrame((dt, time) => venue.update(dt, time));
}
