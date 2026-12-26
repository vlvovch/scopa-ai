// The osteria as a stage set: a brick arch into a vaulted inner room with
// candle-lit tables, shelves of wine, and a window onto the blue hour.
// Metres; the viewer's eye is at (0, 1.55, 0) and looks along -z.

import {
  CanvasTexture,
  CylinderGeometry,
  HemisphereLight,
  PlaneGeometry,
  PointLight,
  Scene,
  SpotLight,
  SRGBColorSpace,
  Vector3,
  type Group,
  type MeshStandardMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { SetBuilder, disposeGeometries } from './kit/SetBuilder';
import { SetMaterials } from './kit/setMaterials';
import {
  archStones, barrelVault, bottle, chilli, copperPan, flaskBasket, garlic, ham, pendantShade, provolone, releaseSetPieces,
  ringShape, unitBall, unitBox, unitTube, wallWithOpenings, wineGlassFar, type BottleShape, type Opening,
} from './kit/setPieces';
import { between, pick, seeded, type Random } from './kit/random';
import type { SetLamp, StageSet } from './kit/set';
import type { Pace } from './kit/pace';

const EYE = 1.55;
const WALL_Z = -5;
const WALL_DEPTH = 0.42;
const BACK_Z = -10.5;

const ARCH: Opening = { x: 0, y: 0, halfW: 0.98, spring: 1.24 };
const WINDOW: Opening = { x: 2.32, y: 0.98, halfW: 0.46, spring: 1.72 };
const DOOR: Opening = { x: 1.3, y: 0, halfW: 0.36, spring: 1.72 };

const LAMPLIGHT = 0xffbd7c;
const CANDLELIGHT = 0xffa65a;

type Layer = 'far' | 'near';

export async function osteriaSet(renderer: WebGLRenderer, pace: Pace): Promise<StageSet> {
  const random = seeded(1861);
  const set = new Scene();
  const build = new SetBuilder<Layer>();
  const materials = new SetMaterials(renderer);
  const lamps: SetLamp[] = [];

  const brick = materials.brick(0.55);
  await pace.turn();
  const plaster = materials.plaster();
  await pace.turn();
  const wood = materials.wood(0.45);
  await pace.turn();
  const floor = materials.floor();
  const glass = materials.glass();
  const metal = materials.metal(0.26);
  const matte = materials.matte();
  const bulb = materials.glow(0xffc684, 16);
  const smallBulb = materials.glow(0xffbe74, 22);
  const flame = materials.glow(0xffb468, 34);
  await pace.turn();

  const lamp = (layer: Layer, at: [number, number, number], intensity: number, color = LAMPLIGHT) => {
    const light = new PointLight(color, intensity, 0, 2);
    light.position.set(...at);
    set.add(light);
    lamps.push({ at: new Vector3(...at), layer: layer === 'far' ? 0 : 1, color, size: 1, live: color === CANDLELIGHT ? 'candle' : 'lamp' });
  };

  // -- the inner room, seen through the arch ---------------------------------

  const roomL = -2.3;
  const roomR = 1.72;
  const roomMid = (roomL + roomR) / 2;
  const roomHalf = (roomR - roomL) / 2;
  const length = WALL_Z - WALL_DEPTH - BACK_Z;
  build.add('far', plaster, wallWithOpenings(roomL, roomR, -0.1, 4.6, 0.3, [DOOR]), { at: [0, 0, BACK_Z], tint: 0x9c9474 });
  for (const [x, side] of [[roomL, 1], [roomR, -1]] as const) {
    build.add('far', plaster, new PlaneGeometry(length, 2.2), { at: [x, 1.1, BACK_Z + length / 2], turn: [0, (side * Math.PI) / 2, 0], tint: 0x8c8464 });
  }
  build.add('far', brick, barrelVault(roomHalf, length), { at: [roomMid, 2.15, BACK_Z + length / 2], tint: 0xb0a090 });
  build.add('far', floor, new PlaneGeometry(14, 16), { at: [0, 0, -9], turn: [-Math.PI / 2, 0, 0] });
  build.add('far', wood, unitBox(), { at: [roomMid, 0.45, BACK_Z + 0.03], scale: [roomHalf * 2 - 1.6, 0.9, 0.06], tint: 0x8a6a50 });

  await pace.turn();
  // a lit corridor behind the door
  build.add('far', materials.glow(0xffc27a, 1.15), new PlaneGeometry(1.4, 2.4), { at: [DOOR.x, 1.2, BACK_Z - 1.4] });
  glazedDoor(build, wood);

  barrels(build, wood, metal);
  await pace.turn();
  rackOfBottles(build, wood, glass, random);
  await pace.turn();
  for (const [x, z] of [[-0.9, -7.7], [0.72, -8.6], [-0.35, -9.6]] as const) {
    diningTable(build, 'far', { wood, matte, glass, flame }, x, z, random);
    lamp('far', [x, 0.98, z], 0.55, CANDLELIGHT);
    await pace.turn();
  }
  for (const [x, y, z] of [[-0.8, 2.0, -7.3], [0.78, 2.1, -8.4]] as const) {
    pendant(build, 'far', { metal, matte, bulb }, x, y, z);
    lamp('far', [x, y - 0.06, z], 2.6);
  }
  // a string of small bulbs under the vault
  for (let i = 0; i <= 10; i++) {
    const t = i / 5 - 1;
    const at: [number, number, number] = [t * 1.05, 2.02 + 0.3 * t * t, -6.2];
    build.add('far', smallBulb, unitBall(), { at, scale: 0.02 });
    lamps.push({ at: new Vector3(...at), layer: 0, color: LAMPLIGHT, size: 1, live: 'glint' });
  }
  await pace.turn();

  // -- the street outside ----------------------------------------------------

  build.add('far', materials.glow(0xffffff, 1.5, skyPicture()), new PlaneGeometry(26, 12), { at: [14, 3, -26] });
  build.add('far', matte, new PlaneGeometry(20, 20), { at: [12, -0.3, -16], turn: [-Math.PI / 2, 0, 0], tint: 0x35302e });
  // House fronts in the last daylight: flat, bluish, darker the nearer they are.
  const facade = (x: number, z: number, w: number, h: number, color: number, strength: number) =>
    build.add('far', materials.glow(color, strength), unitBox(), { at: [x, h / 2 - 0.4, z], scale: [w, h, 1.5] });
  facade(4.7, -14, 2.0, 2.3, 0x4a5a86, 0.42);
  facade(7.3, -16, 2.6, 2.9, 0x5a6fa4, 0.5);
  facade(10.4, -15, 3.2, 2.2, 0x4a5a86, 0.45);
  const litWindow = materials.glow(0xff9c40, 2.4);
  for (const [x, y, z] of [[4.3, 1.3, -13.2], [5.2, 1.3, -13.2], [6.9, 1.9, -15.2], [7.8, 1.2, -15.2], [9.8, 1.3, -14.2]] as const) {
    build.add('far', litWindow, unitBox(), { at: [x, y, z], scale: [0.3, 0.46, 0.04] });
  }
  streetLamp(build, metal, bulb, 4.55, 2.35, -10.6);
  lamp('far', [4.55, 2.35, -10.5], 7, 0xffb35c);

  // -- the wall with the arch ------------------------------------------------

  build.add('near', brick, wallWithOpenings(-6, 6, -0.1, 4.2, WALL_DEPTH, [ARCH, WINDOW]), { at: [0, 0, WALL_Z] });
  for (const stone of [...archStones(ARCH, 27, 0.23), ...archStones(WINDOW, 15, 0.17)]) {
    const large = Math.abs(stone.x) < 1.3;
    build.add('near', brick, unitBox(), {
      at: [stone.x, stone.y, WALL_Z - WALL_DEPTH / 2 + 0.03],
      turn: [0, 0, stone.angle],
      scale: [large ? 0.23 : 0.17, large ? 0.1 : 0.085, WALL_DEPTH + 0.02],
      tint: pick(random, [0xffe0c0, 0xd8a888, 0xb98468, 0xffc8a0]),
    });
  }
  await pace.turn();
  // wainscot and its rail
  for (const [x0, x1] of [[-6, -1.2], [1.2, 6]] as const) {
    const w = x1 - x0;
    build.add('near', wood, unitBox(), { at: [x0 + w / 2, 0.42, WALL_Z + 0.03], scale: [w, 0.84, 0.05], tint: 0x5c7048 });
    build.add('near', wood, unitBox(), { at: [x0 + w / 2, 0.86, WALL_Z + 0.05], scale: [w, 0.05, 0.1], tint: 0x7a8a5a });
  }
  windowFrame(build, wood);
  await pace.turn();
  wineShelves(build, { wood, glass, matte, metal }, random);
  await pace.turn();

  sconce(build, { metal, bulb }, -1.5, 1.86);
  sconce(build, { metal, bulb }, 1.52, 1.98);
  lamp('near', [-1.5, 1.9, WALL_Z + 0.22], 1.5);
  lamp('near', [1.52, 2.02, WALL_Z + 0.22], 1.3);
  build.add('near', materials.glow(0xffffff, 0.55, menuBoard()), new PlaneGeometry(0.4, 0.54), { at: [1.52, 1.45, WALL_Z + 0.035] });
  build.add('near', wood, unitBox(), { at: [1.52, 1.45, WALL_Z + 0.012], scale: [0.46, 0.6, 0.03] });
  await pace.turn();
  strings(build, matte, random);
  diningTable(build, 'near', { wood, matte, glass, flame }, 2.0, -4.2, random);
  lamp('near', [2.0, 0.98, -4.2], 0.5, CANDLELIGHT);
  larder(build, { matte, wood }, random);

  // -- light -----------------------------------------------------------------

  set.add(new HemisphereLight(0x9a7a60, 0x4a2a18, 0.22));
  const shelfLight = new SpotLight(0xffcf98, 24, 0, 0.9, 0.9, 2);
  shelfLight.position.set(-1.9, 2.7, -3.4);
  shelfLight.target.position.set(-2.6, 1.3, WALL_Z);
  shelfLight.castShadow = true;
  shelfLight.shadow.mapSize.set(1024, 1024);
  const dusk = new SpotLight(0xa8bce6, 9, 0, 0.6, 0.8, 2);
  dusk.position.set(3.6, 3.0, -8.4);
  dusk.target.position.set(1.9, 0.6, -4);
  const door = new SpotLight(0xffb060, 9, 0, 0.7, 0.7, 2);
  door.position.set(DOOR.x, 1.9, BACK_Z - 1.2);
  door.target.position.set(0.4, 0, -7);
  set.add(shelfLight, shelfLight.target, dusk, dusk.target, door, door.target);

  const layers: Group[] = [await build.build('far', pace), await build.build('near', pace)];
  releaseSetPieces();
  await pace.turn();
  return {
    scene: set,
    eye: EYE,
    layers: layers.map((group) => [group]),
    lamps,
    dispose() {
      layers.forEach(disposeGeometries);
      materials.dispose();
      shelfLight.dispose();
    },
  };
}

type Builder = SetBuilder<Layer>;

function pendant(build: Builder, layer: Layer, m: Record<'metal' | 'matte' | 'bulb', Parameters<Builder['add']>[1]>, x: number, y: number, z: number): void {
  build.add(layer, m.matte, pendantShade(), { at: [x, y, z], tint: 0x1f4a38 });
  build.add(layer, m.bulb, unitBall(), { at: [x, y - 0.015, z], scale: 0.05 });
  build.add(layer, m.metal, unitTube(), { at: [x, y + 0.9, z], scale: [0.004, 1.5, 0.004], tint: 0x302820 });
}

function sconce(build: Builder, m: Record<'metal' | 'bulb', Parameters<Builder['add']>[1]>, x: number, y: number): void {
  build.add('near', m.metal, unitTube(), { at: [x, y - 0.12, WALL_Z + 0.02], turn: [Math.PI / 2, 0, 0], scale: [0.045, 0.03, 0.045], tint: 0xc08a3a });
  build.add('near', m.metal, unitTube(), { at: [x, y - 0.12, WALL_Z + 0.1], turn: [Math.PI / 2, 0, 0], scale: [0.01, 0.17, 0.01], tint: 0xc08a3a });
  build.add('near', m.metal, unitTube(), { at: [x, y - 0.08, WALL_Z + 0.18], scale: [0.03, 0.06, 0.03], tint: 0xc08a3a });
  build.add('near', m.bulb, unitBall(), { at: [x, y, WALL_Z + 0.18], scale: 0.055 });
}

/** The door to the corridor: glazed, so the light behind it falls apart into panes. */
function glazedDoor(build: Builder, wood: MeshStandardMaterial): void {
  for (const side of [-1, 1]) {
    build.add('far', wood, unitBox(), { at: [DOOR.x + side * (DOOR.halfW + 0.05), 0.86, BACK_Z + 0.03], scale: [0.1, 1.75, 0.08] });
  }
  for (const stone of archStones(DOOR, 11, 0.1)) {
    build.add('far', wood, unitBox(), { at: [stone.x, stone.y, BACK_Z + 0.03], turn: [0, 0, stone.angle], scale: [0.1, 0.13, 0.08] });
  }
  const bar = (x: number, y: number, w: number, h: number) =>
    build.add('far', wood, unitBox(), { at: [DOOR.x + x, y, BACK_Z - 0.1], scale: [w, h, 0.04], tint: 0x6a5440 });
  bar(0, 1.0, 0.09, 2.1);
  bar(0, 0.4, DOOR.halfW * 2, 0.8);
  for (const y of [1.12, 1.44, 1.76]) bar(0, y, DOOR.halfW * 2, 0.05);
}

function windowFrame(build: Builder, wood: MeshStandardMaterial): void {
  const z = WALL_Z - 0.16;
  const { x, y, halfW, spring } = WINDOW;
  const bar = (cx: number, cy: number, w: number, h: number) =>
    build.add('near', wood, unitBox(), { at: [cx, cy, z], scale: [w, h, 0.05], tint: 0x9a7a60 });
  bar(x, (y + spring + halfW) / 2, 0.035, spring + halfW - y);
  bar(x, spring, halfW * 2, 0.04);
  bar(x, (y + spring) / 2, halfW * 2, 0.025);
  bar(x - halfW + 0.02, (y + spring) / 2, 0.05, spring - y);
  bar(x + halfW - 0.02, (y + spring) / 2, 0.05, spring - y);
  build.add('near', wood, unitBox(), { at: [x, y - 0.02, WALL_Z + 0.04], scale: [halfW * 2 + 0.2, 0.05, 0.26], tint: 0xc09870 });
}

function wineShelves(build: Builder, m: Record<'wood' | 'glass' | 'matte' | 'metal', MeshStandardMaterial>, random: Random): void {
  const x0 = -3.5;
  const x1 = -1.72;
  const kinds: BottleShape[] = ['bordeaux', 'bordeaux', 'burgundy', 'fiasco', 'grappa', 'squat'];
  const colours = [0x16261a, 0x1c1210, 0x2a1408, 0x0f2418, 0x3a2008];
  const clear = [0xb8a070, 0xc87828, 0x9fb0a0, 0xa03018];
  for (const y of [1.26, 1.66, 2.06]) {
    build.add('near', m.wood, unitBox(), { at: [(x0 + x1) / 2, y - 0.02, WALL_Z + 0.13], scale: [x1 - x0, 0.04, 0.26], tint: 0xb48a62 });
    for (let x = x0 + 0.1; x < x1 - 0.06; x += between(random, 0.1, 0.14)) {
      if (random() < 0.08) continue;
      const kind = pick(random, kinds);
      const at: [number, number, number] = [x, y, WALL_Z + between(random, 0.1, 0.17)];
      const tint = kind === 'grappa' || kind === 'squat' ? pick(random, clear) : pick(random, colours);
      build.add('near', m.glass, bottle(kind), { at, tint, scale: between(random, 0.94, 1.06) });
      if (kind === 'fiasco') build.add('near', m.matte, flaskBasket(), { at, tint: 0xc79a55 });
      else {
        // a paper label, and foil on the neck
        const paper = pick(random, [0xd8c49a, 0xe6dcc0, 0xc8b088]);
        build.add('near', m.matte, new CylinderGeometry(0.041, 0.041, 0.07, 10, 1, true, -1, 2), { at: [at[0], y + 0.08, at[2]], tint: paper, scale: kind === 'squat' ? [1.3, 0.8, 1.3] : 1 });
        build.add('near', m.metal, unitTube(), { at: [at[0], y + (kind === 'squat' ? 0.215 : 0.29), at[2]], scale: [0.018, 0.045, 0.018], tint: pick(random, [0x7a1414, 0xb08a3a, 0x222222]) });
      }
    }
  }
  for (const x of [x0 + 0.02, -2.6, x1 - 0.02]) {
    build.add('near', m.wood, unitBox(), { at: [x, 1.68, WALL_Z + 0.12], scale: [0.045, 0.95, 0.24], tint: 0x9a7455 });
  }
  // copper under the lowest shelf
  build.add('near', m.metal, unitTube(), { at: [(x0 + x1) / 2, 1.17, WALL_Z + 0.2], turn: [0, 0, Math.PI / 2], scale: [0.012, x1 - x0, 0.012], tint: 0x6a5030 });
  for (const [i, x] of [-3.2, -2.88, -2.54, -2.24, -1.95].entries()) {
    const scale = [1.05, 0.8, 1.15, 0.9, 0.72][i];
    build.add('near', m.metal, copperPan(), { at: [x, 0.98 - 0.02 * i, WALL_Z + 0.19], turn: [Math.PI / 2 + 0.12, 0, 0], scale, tint: 0xe0713a });
    build.add('near', m.metal, unitBox(), { at: [x, 0.98 + 0.13 * scale, WALL_Z + 0.2], scale: [0.018, 0.13, 0.01], tint: 0xa06a3a });
  }
}

function rackOfBottles(build: Builder, wood: MeshStandardMaterial, glass: MeshStandardMaterial, random: Random): void {
  // bottles lying in a rack against the left wall of the back room, seen end on
  const z = BACK_Z + 0.35;
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 12; col++) {
      const x = -2.18 + col * 0.125 + (row % 2) * 0.06;
      if (random() < 0.12) continue;
      build.add('far', glass, bottle('bordeaux'), { at: [x, 0.98 + row * 0.115, z - 0.2], turn: [Math.PI / 2, 0, 0], scale: 1.2, tint: pick(random, [0x203a26, 0x3a1c10, 0x182a1c, 0x4a2a10]) });
    }
    build.add('far', wood, unitBox(), { at: [-1.46, 0.925 + row * 0.115, z - 0.06], scale: [1.6, 0.012, 0.36] });
  }
}

function barrels(build: Builder, wood: MeshStandardMaterial, metal: MeshStandardMaterial): void {
  for (const [x, y, z] of [[-1.55, 0.36, -9.2], [-1.95, 0.36, -8.3], [-1.75, 1.0, -8.75]] as const) {
    const length = 0.78;
    build.add('far', wood, new CylinderGeometry(0.3, 0.3, length, 24, 1), { at: [x, y, z], turn: [Math.PI / 2, 0, 0], tint: 0xe0b080 });
    build.add('far', wood, new CylinderGeometry(0.345, 0.345, length * 0.42, 24, 1), { at: [x, y, z], turn: [Math.PI / 2, 0, 0], tint: 0xe0b080 });
    for (const d of [-0.36, -0.2, 0.2, 0.36]) {
      build.add('far', metal, ringShape(Math.abs(d) > 0.3 ? 0.305 : 0.35, 0.012), { at: [x, y, z + d], tint: 0x5a4a3a });
    }
  }
}

function diningTable(
  build: Builder,
  layer: Layer,
  m: Record<'wood' | 'matte' | 'glass', MeshStandardMaterial> & { flame: Parameters<Builder['add']>[1] },
  x: number,
  z: number,
  random: Random,
): void {
  const top = 0.76;
  build.add(layer, m.matte, unitTube(), { at: [x, top - 0.02, z], scale: [0.36, 0.03, 0.36], tint: 0xb03a28 });
  build.add(layer, m.matte, new CylinderGeometry(0.36, 0.43, 0.26, 24, 1, true), { at: [x, top - 0.15, z], tint: 0x9a3022 });
  // a candle in a flask, two glasses
  build.add(layer, m.glass, bottle('fiasco'), { at: [x, top, z], scale: 0.62, tint: 0x24361e });
  build.add(layer, m.matte, flaskBasket(), { at: [x, top, z], scale: 0.62, tint: 0xc79a55 });
  build.add(layer, m.matte, unitTube(), { at: [x, top + 0.2, z], scale: [0.012, 0.09, 0.012], tint: 0xf0e0c0 });
  build.add(layer, m.flame, unitBall(), { at: [x, top + 0.265, z], scale: [0.013, 0.026, 0.013] });
  for (const side of [-1, 1]) {
    build.add(layer, m.glass, wineGlassFar(), { at: [x + side * 0.17, top, z + between(random, -0.08, 0.12)], tint: 0x9a8a78 });
    // chair: two posts and three slats
    const cx = x + side * 0.52;
    for (const dz of [-0.17, 0.17]) build.add(layer, m.wood, unitBox(), { at: [cx, 0.48, z + dz], scale: [0.035, 0.96, 0.035] });
    for (const y of [0.45, 0.68, 0.8, 0.92]) build.add(layer, m.wood, unitBox(), { at: [cx, y, z], scale: [0.03, 0.05, 0.36] });
  }
}

function strings(build: Builder, matte: MeshStandardMaterial, random: Random): void {
  for (let i = 0; i < 26; i++) {
    build.add('near', matte, garlic(), {
      at: [-1.27 + between(random, -0.035, 0.035), 1.28 + i * 0.024, WALL_Z + between(random, 0.05, 0.1)],
      turn: [between(random, -1, 1), between(random, 0, 6), between(random, -1.2, 1.2)],
      scale: between(random, 0.9, 1.25),
      tint: pick(random, [0xe8dcc8, 0xd8c8b0, 0xe0c8c0]),
    });
  }
  for (let i = 0; i < 46; i++) {
    build.add('near', matte, chilli(), {
      at: [1.24 + between(random, -0.03, 0.03), 1.3 + i * 0.013, WALL_Z + between(random, 0.05, 0.1)],
      turn: [Math.PI + between(random, -0.7, 0.7), between(random, 0, 6), between(random, -0.8, 0.8)],
      tint: pick(random, [0xc01c10, 0xa01208, 0xd83018]),
    });
  }
}

/** Hams and cheeses hanging from a beam over the shelves. */
function larder(build: Builder, m: Record<'matte' | 'wood', MeshStandardMaterial>, random: Random): void {
  build.add('near', m.wood, unitBox(), { at: [-2.9, 2.62, -4.45], scale: [3.4, 0.14, 0.14], tint: 0x8a6a50 });
  for (const [i, x] of [-3.55, -3.1, -2.35, -1.85].entries()) {
    const cured = i % 2 === 0;
    build.add('near', m.matte, cured ? ham() : provolone(), {
      at: [x, 2.52, -4.45],
      turn: [0, between(random, 0, 6), between(random, -0.05, 0.05)],
      tint: cured ? 0x8a4028 : 0xd8a850,
    });
  }
}

function streetLamp(build: Builder, metal: MeshStandardMaterial, bulb: Parameters<Builder['add']>[1], x: number, y: number, z: number): void {
  build.add('far', metal, unitTube(), { at: [x, y / 2 - 0.2, z], scale: [0.035, y, 0.035], tint: 0x20242a });
  build.add('far', bulb, unitBall(), { at: [x, y, z], scale: [0.1, 0.14, 0.1] });
  build.add('far', metal, unitTube(), { at: [x, y + 0.17, z], scale: [0.14, 0.04, 0.14], tint: 0x20242a });
}

/** The sky at the blue hour, light at the horizon. */
function skyPicture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#16305f');
  gradient.addColorStop(0.45, '#2f5a9c');
  gradient.addColorStop(0.62, '#6f8fc0');
  gradient.addColorStop(0.72, '#c9a58f');
  gradient.addColorStop(1, '#3a3440');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 8, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The day's menu in chalk; nobody will read it out of focus, but it must look written. */
function menuBoard(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b211e';
  ctx.fillRect(0, 0, 192, 256);
  ctx.fillStyle = '#f0ead8';
  ctx.textAlign = 'center';
  ctx.font = 'italic bold 34px Georgia, serif';
  ctx.fillText('Osteria', 96, 46);
  ctx.font = '22px Georgia, serif';
  ['ribollita', 'pici al ragù', 'baccalà', 'cantucci', 'vino rosso'].forEach((line, i) => ctx.fillText(line, 96, 92 + i * 34));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
