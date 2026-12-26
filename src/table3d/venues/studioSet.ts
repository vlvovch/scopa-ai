// The study as a stage set: a scholar's library at night. A tall window with
// the moon behind the opponent, bookcases on both sides, a banker's lamp, a
// globe and candles. Metres; the eye is at (0, 1.55, 0) and looks along -z.

import {
  CanvasTexture,
  ConeGeometry,
  HemisphereLight,
  PlaneGeometry,
  PointLight,
  Scene,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type Material,
  type MeshStandardMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { SetBuilder, disposeGeometries } from './kit/SetBuilder';
import { SetMaterials } from './kit/setMaterials';
import { archStones, baluster, curtain, deskShade, releaseSetPieces, unitBall, unitBox, unitTube, wallWithOpenings, type Opening } from './kit/setPieces';
import { between, pick, seeded, type Random } from './kit/random';
import type { SetLamp, StageSet } from './kit/set';
import type { Pace } from './kit/pace';

const EYE = 1.55;
const WALL_Z = -5;
const WINDOW: Opening = { x: 0, y: 0.55, halfW: 0.98, spring: 1.42 };

const LAMPLIGHT = 0xffc182;
const CANDLELIGHT = 0xffa65a;

type Layer = 'far' | 'near';
type Builder = SetBuilder<Layer>;

export async function studioSet(renderer: WebGLRenderer, pace: Pace): Promise<StageSet> {
  const random = seeded(1564);
  const set = new Scene();
  const build: Builder = new SetBuilder<Layer>();
  const materials = new SetMaterials(renderer);
  const lamps: SetLamp[] = [];

  const plaster = materials.plaster();
  await pace.turn();
  const wood = materials.wood(0.35);
  await pace.turn();
  const metal = materials.metal(0.24);
  const matte = materials.matte(0.8);
  const leather = materials.standard({ roughness: 0.42 });
  const flame = materials.glow(0xffb468, 34);
  await pace.turn();

  const lamp = (at: [number, number, number], intensity: number, color: number, live: SetLamp['live'], size = 1) => {
    const light = new PointLight(color, intensity, 0, 2);
    light.position.set(...at);
    set.add(light);
    lamps.push({ at: new Vector3(...at), layer: 1, color, size, live });
  };

  // -- the night outside -----------------------------------------------------

  build.add('far', materials.glow(0xffffff, 1.1, nightSky()), new PlaneGeometry(40, 20), { at: [0, 6, -40] });
  const moon: [number, number, number] = [3.05, 4.55, -38];
  build.add('far', materials.glow(0xf2f0dc, 5), unitBall(), { at: moon, scale: 0.62 });
  lamps.push({ at: new Vector3(...moon), layer: 0, color: 0xa8bce8, size: 1.7, live: 'lamp' });
  const dark = materials.glow(0x0c1626, 1);
  const hill = materials.glow(0x182a48, 1);
  build.add('far', hill, new SphereGeometry(16, 24, 12), { at: [-9, -14.4, -36], scale: [1.5, 1, 0.3] });
  build.add('far', hill, new SphereGeometry(16, 24, 12), { at: [14, -14.9, -34], scale: [1.4, 1, 0.3] });
  for (const [x, z, h] of [[-2.1, -13, 2.6], [-1.72, -14, 2.2], [1.95, -13.5, 2.0], [2.6, -15, 2.9], [-3.1, -15, 2.5]] as const) {
    build.add('far', dark, new ConeGeometry(0.24, h, 10), { at: [x, h / 2 + 0.05, z] });
  }
  const farLight = materials.glow(0xffbc68, 34);
  for (let i = 0; i < 9; i++) {
    const at: [number, number, number] = [between(random, -7, 7), between(random, 0.7, 1.5), -31];
    build.add('far', farLight, unitBall(), { at, scale: 0.075 });
    lamps.push({ at: new Vector3(...at), layer: 0, color: 0xffb870, size: 1, live: 'glint' });
  }

  await pace.turn();

  // -- wall, window, curtains ------------------------------------------------

  build.add('near', plaster, wallWithOpenings(-6, 6, -0.1, 4.2, 0.35, [WINDOW]), { at: [0, 0, WALL_Z], tint: 0x255745 });
  windowFrame(build, wood);
  // candles on the sill, burnt down unequally: the warm spot in the cold window
  for (const [x, z, h] of [[-0.8, 0.1, 0.2], [-0.69, 0.14, 0.13], [-0.74, 0.02, 0.27]] as const) {
    build.add('near', matte, unitTube(), { at: [x, WINDOW.y + h / 2, WALL_Z + z], scale: [0.028, h, 0.028], tint: 0xf4e6c8 });
    build.add('near', flame, unitBall(), { at: [x, WINDOW.y + h + 0.035, WALL_Z + z], scale: [0.011, 0.026, 0.011] });
  }
  lamp([-0.74, WINDOW.y + 0.27, WALL_Z + 0.22], 0.3, CANDLELIGHT, 'candle', 0.75);
  for (const side of [-1, 1]) {
    build.add('near', matte, curtain(5, 0.045), { at: [side * 1.2, 1.25, WALL_Z + 0.2], scale: [0.5, 2.9, 1], tint: 0x8a2a28 });
    // tied back with a gold cord
    build.add('near', metal, unitTube(), { at: [side * 1.2, 0.98, WALL_Z + 0.2], scale: [0.2, 0.03, 0.1], tint: 0xc8963c });
  }
  build.add('near', metal, unitTube(), { at: [0, 2.62, WALL_Z + 0.2], turn: [0, 0, Math.PI / 2], scale: [0.02, 3.1, 0.02], tint: 0xb8873a });

  await pace.turn();
  // a strip of green wall between curtain and books, with a sconce and a small picture on each side
  for (const side of [-1, 1]) {
    const x = side * 1.72;
    build.add('near', metal, unitTube(), { at: [x, 1.98, WALL_Z + 0.06], scale: [0.035, 0.16, 0.05], tint: 0xe0ac50 });
    build.add('near', metal, unitTube(), { at: [x, 1.97, WALL_Z + 0.13], scale: [0.03, 0.05, 0.03], tint: 0xe0ac50 });
    build.add('near', flame, unitBall(), { at: [x, 2.1, WALL_Z + 0.13], scale: [0.02, 0.045, 0.02] });
    lamp([x, 2.1, WALL_Z + 0.3], 0.62, CANDLELIGHT, 'candle', 1.05);
    build.add('near', wood, unitBox(), { at: [x, 1.52, WALL_Z + 0.02], scale: [0.29, 0.38, 0.04], tint: 0xe0a850 });
    build.add('near', matte, unitBox(), { at: [x, 1.52, WALL_Z + 0.035], scale: [0.21, 0.3, 0.03], tint: side < 0 ? 0x6a5a40 : 0x4a5a58 });
  }

  // -- bookcases -------------------------------------------------------------

  for (const [x0, x1] of [[-4.75, -1.98], [1.98, 4.75]] as const) {
    bookcase(build, { wood, leather, metal }, x0, x1, random);
    await pace.turn();
  }
  ladder(build, wood, -3.05);

  // -- in front of the books -------------------------------------------------

  desk(build, wood, -2.05);
  bankersLamp(build, { metal, shade: materials.glow(0xffffff, 1, lampShade()), bulb: materials.glow(0xffd9a0, 5) }, -1.78, 1.02, -3.95);
  lamp([-1.78, 1.24, -3.95], 0.9, 0xffd29a, 'lamp', 0.9);
  papers(build, matte, leather, random);

  await pace.turn();
  desk(build, wood, 2.05);
  globe(build, { metal, matte, wood }, 1.56, 1.02, -4.0);
  candelabra(build, { metal, matte, flame }, 2.0, 1.02, -4.0);
  lamp([2.0, 1.48, -3.9], 1.3, CANDLELIGHT, 'candle', 1.1);

  const onGlobe = new PointLight(LAMPLIGHT, 0.7, 2, 2);
  onGlobe.position.set(1.25, 1.75, -3.45);
  set.add(onGlobe);

  await pace.turn();
  // picture lamps wash the upper shelves
  for (const [x, strength] of [[-2.35, 24], [2.5, 22]] as const) {
    const wash = new SpotLight(LAMPLIGHT, strength, 0, 0.85, 0.9, 2);
    wash.position.set(x, 2.95, -4.0);
    wash.target.position.set(x, 1.2, WALL_Z);
    set.add(wash, wash.target);
  }

  // -- light -----------------------------------------------------------------

  set.add(new HemisphereLight(0x51688c, 0x3a2a1c, 0.2));
  const moonlight = new SpotLight(0x8fb0ff, 160, 0, 0.35, 0.6, 2);
  moonlight.position.set(3.4, 5.4, -13);
  moonlight.target.position.set(-0.9, 0.5, -3.6);
  moonlight.castShadow = true;
  moonlight.shadow.mapSize.set(1024, 1024);
  set.add(moonlight, moonlight.target);

  const layers = [await build.build('far', pace), await build.build('near', pace)];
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
      moonlight.dispose();
    },
  };
}

function windowFrame(build: Builder, wood: MeshStandardMaterial): void {
  const { y, halfW, spring } = WINDOW;
  const z = WALL_Z - 0.12;
  const bar = (cx: number, cy: number, w: number, h: number) =>
    build.add('near', wood, unitBox(), { at: [cx, cy, z], scale: [w, h, 0.06], tint: 0x6a5440 });
  for (const t of [-0.5, 0, 0.5]) {
    const top = spring + Math.sqrt(halfW ** 2 - (t * halfW) ** 2);
    bar(t * halfW, (y + top) / 2, t === 0 ? 0.075 : 0.045, top - y);
  }
  for (const level of [0.98, spring, 1.86]) bar(0, level, 2 * Math.sqrt(halfW ** 2 - Math.max(0, level - spring) ** 2), level === spring ? 0.065 : 0.04);
  for (const stone of archStones(WINDOW, 24, 0.12)) {
    build.add('near', wood, unitBox(), { at: [stone.x, stone.y, WALL_Z + 0.02], turn: [0, 0, stone.angle], scale: [0.12, 0.17, 0.08], tint: 0xa07a58 });
  }
  for (const side of [-1, 1]) build.add('near', wood, unitBox(), { at: [side * (halfW + 0.06), 0.9, WALL_Z + 0.02], scale: [0.12, 1.1, 0.08], tint: 0xa07a58 });
  build.add('near', wood, unitBox(), { at: [0, y - 0.03, WALL_Z + 0.06], scale: [halfW * 2 + 0.4, 0.06, 0.3], tint: 0xb08a64 });
}

const SPINES = [0x5a1a18, 0x6e2a1a, 0x3a2414, 0x28402e, 0x1e3040, 0x7a5a2a, 0x4a1c28, 0x8a7a58, 0x2a2a30, 0x5c3a1c];

function bookcase(build: Builder, m: Record<'wood' | 'leather' | 'metal', MeshStandardMaterial>, x0: number, x1: number, random: Random): void {
  const middle = (x0 + x1) / 2;
  const width = x1 - x0;
  build.add('near', m.wood, unitBox(), { at: [middle, 1.35, WALL_Z + 0.02], scale: [width, 2.9, 0.03], tint: 0x5a4030 });
  for (let i = 0; i <= 3; i++) {
    build.add('near', m.wood, unitBox(), { at: [x0 + (width * i) / 3, 1.35, WALL_Z + 0.16], scale: [0.06, 2.9, 0.32], tint: 0xa87850 });
  }
  for (let shelf = 0; shelf < 7; shelf++) {
    const y = 0.42 + shelf * 0.345;
    build.add('near', m.wood, unitBox(), { at: [middle, y - 0.018, WALL_Z + 0.16], scale: [width, 0.036, 0.32], tint: 0xa87850 });
    let x = x0 + 0.06;
    let tint = pick(random, SPINES);
    while (x < x1 - 0.09) {
      // books come in sets of the same colour, with gaps and leaning ones between them
      if (random() < 0.22) tint = pick(random, SPINES);
      if (random() < 0.05) {
        x += between(random, 0.05, 0.14);
        continue;
      }
      const w = between(random, 0.026, 0.058);
      const h = between(random, 0.2, 0.285);
      const lean = random() < 0.06 ? between(random, 0.1, 0.2) : 0;
      const at: [number, number, number] = [x + w / 2 + lean * 0.12, y + h / 2, WALL_Z + between(random, 0.17, 0.2)];
      build.add('near', m.leather, unitBox(), { at, turn: [0, 0, -lean], scale: [w, h, 0.22], tint });
      if (random() < 0.7) {
        for (const band of random() < 0.5 ? [0.3, -0.32] : [0.34]) {
          build.add('near', m.metal, unitBox(), { at: [at[0] + band * h * lean, at[1] + band * h, at[2]], turn: [0, 0, -lean], scale: [w * 1.02, 0.016, 0.224], tint: 0xd8a548 });
        }
      }
      x += w + 0.003 + lean * 0.25;
    }
  }
}

function ladder(build: Builder, wood: MeshStandardMaterial, x: number): void {
  for (const side of [-1, 1]) {
    build.add('near', wood, unitBox(), { at: [x + side * 0.2, 1.35, WALL_Z + 0.62], turn: [-0.2, 0, 0], scale: [0.045, 3.2, 0.06], tint: 0xc89868 });
  }
  for (let i = 0; i < 9; i++) {
    const y = 0.3 + i * 0.28;
    build.add('near', wood, unitBox(), { at: [x, y, WALL_Z + 0.62 - (y - 1.35) * 0.2], scale: [0.4, 0.04, 0.05], tint: 0xc89868 });
  }
}

function desk(build: Builder, wood: MeshStandardMaterial, x: number): void {
  build.add('near', wood, unitBox(), { at: [x, 0.99, -4.05], scale: [1.35, 0.05, 0.62], tint: 0xb07c50 });
  build.add('near', wood, unitBox(), { at: [x, 0.88, -4.05], scale: [1.25, 0.17, 0.54], tint: 0x7a5538 });
  for (const dx of [-0.58, 0.58]) build.add('near', wood, baluster(), { at: [x + dx, 0, -3.82], scale: [0.45, 0.8, 0.45], tint: 0x9a6c46 });
}

function bankersLamp(build: Builder, m: { metal: MeshStandardMaterial; shade: Material; bulb: Material }, x: number, y: number, z: number): void {
  build.add('near', m.metal, unitTube(), { at: [x, y + 0.012, z], scale: [0.09, 0.024, 0.07], tint: 0xd8a040 });
  build.add('near', m.metal, unitTube(), { at: [x, y + 0.15, z], scale: [0.012, 0.28, 0.012], tint: 0xd8a040 });
  build.add('near', m.shade, deskShade(), { at: [x, y + 0.26, z], turn: [0.35, 0, 0], scale: [0.38, 0.14, 0.17] });
  for (const side of [-1, 1]) build.add('near', m.metal, unitBall(), { at: [x + side * 0.19, y + 0.27, z], scale: [0.012, 0.05, 0.06], tint: 0xd8a040 });
  build.add('near', m.bulb, unitTube(), { at: [x, y + 0.245, z + 0.02], turn: [0, 0, Math.PI / 2], scale: [0.018, 0.3, 0.018] });
}

function papers(build: Builder, matte: MeshStandardMaterial, leather: MeshStandardMaterial, random: Random): void {
  for (let i = 0; i < 4; i++) {
    build.add('near', matte, unitBox(), { at: [-1.62 + between(random, -0.1, 0.1), 1.018 + i * 0.002, -3.85], turn: [0, between(random, -0.4, 0.4), 0], scale: [0.2, 0.002, 0.28], tint: 0xe8dcc0 });
  }
  for (const [i, tint] of [0x6e2a1a, 0x28402e, 0x7a5a2a].entries()) {
    build.add('near', leather, unitBox(), { at: [-2.28, 1.04 + i * 0.05, -4.0], turn: [0, 0.2 - i * 0.25, 0], scale: [0.27, 0.046, 0.2], tint });
  }
}

function globe(build: Builder, m: Record<'metal' | 'matte' | 'wood', MeshStandardMaterial>, x: number, y: number, z: number): void {
  const centre = y + 0.34;
  build.add('near', m.matte, new SphereGeometry(0.18, 32, 24), { at: [x, centre, z], tint: 0xc9b27a });
  // rough continents: flat blobs that stand out of the sphere
  for (const [a, b, s] of [[0.2, 0.3, 0.1], [0.7, 0.05, 0.08], [-0.6, 0.35, 0.09], [-0.4, -0.35, 0.07], [0.35, -0.3, 0.08], [1.2, 0.4, 0.09]] as const) {
    build.add('near', m.matte, unitBall(), {
      at: [x + Math.sin(a) * Math.cos(b) * 0.115, centre + Math.sin(b) * 0.115, z + Math.cos(a) * Math.cos(b) * 0.115],
      scale: s * 0.95,
      tint: 0x7a5226,
    });
  }
  build.add('near', m.metal, new TorusGeometry(0.205, 0.009, 8, 40), { at: [x, centre, z], turn: [0, 0.35, 0.4], tint: 0xe0ac50 });
  build.add('near', m.wood, new TorusGeometry(0.23, 0.016, 8, 40), { at: [x, centre - 0.02, z], turn: [Math.PI / 2, 0, 0], tint: 0xc08a5a });
  build.add('near', m.wood, baluster(), { at: [x, y, z], scale: [0.5, 0.16, 0.5], tint: 0xc08a5a });
}

function candelabra(build: Builder, m: { metal: MeshStandardMaterial; matte: MeshStandardMaterial; flame: Material }, x: number, y: number, z: number): void {
  build.add('near', m.metal, baluster(), { at: [x, y, z], scale: [0.5, 0.3, 0.5], tint: 0xe0ac50 });
  for (const [dx, h] of [[-0.14, 0.27], [0, 0.32], [0.14, 0.27]] as const) {
    if (dx !== 0) {
      build.add('near', m.metal, unitTube(), { at: [x + dx / 2, y + 0.22, z], turn: [0, 0, dx > 0 ? -1.25 : 1.25], scale: [0.009, 0.15, 0.009], tint: 0xe0ac50 });
    }
    build.add('near', m.metal, unitTube(), { at: [x + dx, y + h - 0.02, z], scale: [0.024, 0.03, 0.024], tint: 0xe0ac50 });
    build.add('near', m.matte, unitTube(), { at: [x + dx, y + h + 0.05, z], scale: [0.012, 0.12, 0.012], tint: 0xf4e6c8 });
    build.add('near', m.flame, unitBall(), { at: [x + dx, y + h + 0.14, z], scale: [0.012, 0.026, 0.012] });
  }
}

/** The green glass of the desk lamp, lit from below: bright where the bulb is, dark along the back. */
function lampShade(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#06301f';
  ctx.fillRect(0, 0, 64, 64);
  const light = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  light.addColorStop(0, '#8df0b8');
  light.addColorStop(0.4, '#2fa873');
  light.addColorStop(1, 'rgba(10,80,50,0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Deep blue with thin, moonlit cloud and a paler band over the hills. */
function nightSky(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, '#0f2148');
  gradient.addColorStop(0.5, '#27457c');
  gradient.addColorStop(0.72, '#4a6ea6');
  gradient.addColorStop(1, '#2a3f66');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 128);
  const glow = ctx.createRadialGradient(149, 74, 2, 149, 74, 46);
  glow.addColorStop(0, 'rgba(190,210,255,0.6)');
  glow.addColorStop(1, 'rgba(120,160,230,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 128);
  const random = seeded(9);
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = `rgba(170,190,230,${between(random, 0.05, 0.16).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(between(random, 40, 220), between(random, 50, 92), between(random, 12, 36), between(random, 1.5, 4), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
