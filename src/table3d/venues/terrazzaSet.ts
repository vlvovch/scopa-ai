// The terrace as a stage set: a whitewashed balustrade under a pergola, lemons
// and bougainvillea around it, and behind it the coast in the blue hour.
// Metres; the viewer's eye is at (0, 1.55, 0) and looks along -z.

import {
  CatmullRomCurve3,
  ConeGeometry,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Scene,
  SpotLight,
  TubeGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { SetBuilder, disposeGeometries } from './kit/SetBuilder';
import { SetMaterials } from './kit/setMaterials';
import { baluster, lathe, releaseSetPieces, unitBall, unitBox, unitTube } from './kit/setPieces';
import { between, pick, seeded } from './kit/random';
import type { SetLamp, StageSet } from './kit/set';
import type { Pace } from './kit/pace';
import { cordAt } from './kit/festoon';
import { coast, type Kit, type Layer } from './terrazzaCoast';
import { Garden } from './terrazzaGarden';
import { TERRAZZA_EYE, TERRAZZA_STRINGS, type Vec3 } from './terrazzaView';

/** The balustrade, and the pillars that rise from it. */
const EDGE_Z = -4.6;
const PILLAR_X = 2.36;
const RAIL_Y = 0.98;

const WHITEWASH = 0xf2ece4;
const CHESTNUT = 0x8a6a4e;

export async function terrazzaSet(renderer: WebGLRenderer, pace: Pace): Promise<StageSet> {
  const set = new Scene();
  // haze over the water: it lies between the terrace and the coast
  set.fog = new Fog(0x5a68a8, 22, 150);
  const build = new SetBuilder<Layer>();
  const materials = new SetMaterials(renderer);
  const lamps: SetLamp[] = [];
  const kit: Kit = {
    build,
    random: seeded(1343),
    materials,
    plaster: materials.plaster(),
    matte: materials.matte(0.85),
    light(at, intensity, color = 0xffb870) {
      const point = new PointLight(color, intensity, 0, 2);
      point.position.set(...at);
      set.add(point);
    },
    lamp: ({ at, ...lamp }) => lamps.push({ ...lamp, at: new Vector3(...at) }),
  };
  await pace.turn();
  await coast(kit, renderer, pace);
  await pace.turn();
  terrace(kit);
  await pace.turn();
  const garden = new Garden(kit);
  await plant(kit, garden, pace);
  garden.dispose();
  await pace.turn();

  // -- light -----------------------------------------------------------------

  set.add(new HemisphereLight(0x7496ee, 0x3c4470, 1.25));
  // what is left of the day comes from behind the viewer's left shoulder
  const afterglow = new DirectionalLight(0xff9a74, 0.5);
  afterglow.position.set(-30, 12, 8);
  afterglow.target.position.set(10, 0, -45);
  const moonlight = new DirectionalLight(0xc4d2ff, 0.9);
  moonlight.position.set(-13, 9, -70);
  set.add(afterglow, afterglow.target, moonlight);
  // and once more on the coast alone, or the houses would drown in the dusk
  const onVillage = new SpotLight(0xffc2a8, 700, 0, 0.62, 0.7, 2);
  onVillage.position.set(-4, 9, -26);
  onVillage.target.position.set(20, 1, -52);
  set.add(onVillage, onVillage.target);
  // the lamp by the door of the house, behind the viewer
  const door = new SpotLight(0xffc68e, 13, 0, 0.8, 0.8, 2);
  door.position.set(1.2, 2.9, 1.2);
  door.target.position.set(0, 1.2, EDGE_Z);
  door.castShadow = true;
  door.shadow.mapSize.set(2048, 2048);
  door.shadow.bias = -0.001;
  set.add(door, door.target);
  kit.light([-1.55, 1.9, -3.7], 1.3);
  kit.light([1.5, 1.95, -3.8], 0.8);
  kit.light([1.0, 1.75, -2.2], 0.9, 0xffdca8);

  const layers = [await build.build('far', pace), await build.build('near', pace)];
  releaseSetPieces();
  await pace.turn();
  return {
    scene: set,
    eye: TERRAZZA_EYE,
    layers: layers.map((group) => [group]),
    lamps,
    dispose() {
      layers.forEach(disposeGeometries);
      materials.dispose();
      door.dispose();
    },
  };
}

/** Floor, balustrade, pillars, the poles of the pergola and the cords of the bulbs. */
function terrace(kit: Kit): void {
  const { build, plaster, materials, random } = kit;
  build.add('near', materials.floor(), new PlaneGeometry(16, 6), { at: [0, 0, -2.2], turn: [-Math.PI / 2, 0, 0], tint: 0xffe0d0 });

  build.add('near', plaster, unitBox(), { at: [0, 0.08, EDGE_Z], scale: [14, 0.16, 0.34], tint: WHITEWASH });
  build.add('near', plaster, unitBox(), { at: [0, RAIL_Y - 0.045, EDGE_Z], scale: [14, 0.09, 0.36], tint: WHITEWASH });
  build.add('near', plaster, unitBox(), { at: [0, RAIL_Y - 0.12, EDGE_Z], scale: [14, 0.07, 0.25], tint: WHITEWASH });
  const post = baluster();
  for (let x = -6.6; x <= 6.6; x += 0.235) {
    if (Math.abs(Math.abs(x) - PILLAR_X) < 0.24) continue;
    build.add('near', plaster, post, { at: [x, 0.14, EDGE_Z], scale: [0.6, RAIL_Y - 0.28, 0.6], tint: WHITEWASH });
  }
  for (const side of [-1, 1]) {
    const x = side * PILLAR_X;
    build.add('near', plaster, unitBox(), { at: [x, 1.08, EDGE_Z], scale: [0.34, 2.16, 0.34], tint: WHITEWASH });
    build.add('near', plaster, unitBox(), { at: [x, RAIL_Y - 0.02, EDGE_Z], scale: [0.44, 0.1, 0.44], tint: WHITEWASH });
    build.add('near', plaster, unitBox(), { at: [x, 2.14, EDGE_Z], scale: [0.44, 0.08, 0.44], tint: WHITEWASH });
  }

  // the pergola: rough chestnut poles, one across and the others running back over the viewer
  pole(kit, [-3.4, 2.245, EDGE_Z], [3.4, 2.245, EDGE_Z], 0.05);
  for (let i = 0; i < 9; i++) {
    const x = -2.8 + i * 0.7 + between(random, -0.05, 0.05);
    pole(kit, [x, 2.33, EDGE_Z - 0.25], [x + between(random, -0.05, 0.05), 2.36, -1], 0.036);
  }
  for (const string of TERRAZZA_STRINGS) {
    const steps = 14;
    for (let i = 0; i < steps; i++) pole(kit, cordAt(string, i / steps).toArray(), cordAt(string, (i + 1) / steps).toArray(), 0.005, 0x2a2428);
  }

  // on the wall: geraniums, and the cat of the house
  geranium(kit, [-1.74, RAIL_Y, EDGE_Z], 1);
  geranium(kit, [-1.36, RAIL_Y, EDGE_Z + 0.02], 0.78);
  cat(kit, [1.36, RAIL_Y, EDGE_Z + 0.03]);
}

function pole({ build, matte }: Kit, from: Vec3, to: Vec3, radius: number, tint = CHESTNUT): void {
  const a = new Vector3(...from);
  const along = new Vector3(...to).sub(a);
  const middle = a.addScaledVector(along, 0.5);
  build.origin.compose(middle, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize()), new Vector3(1, 1, 1));
  build.add('near', matte, unitTube(), { scale: [radius, along.length(), radius], tint });
  build.origin.identity();
}

function geranium({ build, random, matte }: Kit, at: Vec3, size: number): void {
  build.add('near', matte, lathe([[0, 0], [0.085, 0], [0.12, 0.15], [0.14, 0.16], [0.14, 0.2], [0.115, 0.2], [0, 0.18]], 20), { at, scale: size, tint: 0xb8684a });
  for (let i = 0; i < 46; i++) {
    const y = 1 - (i / 45) * 1.5;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    const bloom = i % 3 === 0;
    build.add('near', matte, unitBall(), {
      at: [at[0] + Math.cos(a) * r * 0.17 * size, at[1] + (0.27 + y * 0.11) * size, at[2] + Math.sin(a) * r * 0.16 * size],
      scale: between(random, 0.034, 0.048) * size,
      tint: pick(random, bloom ? [0xe8402c, 0xf05a3c, 0xd83028] : [0x47743a, 0x3a6434]),
    });
  }
}

/** A dark cat, sitting on the wall with its tail hanging down, watching the harbour lights. */
function cat({ build, matte }: Kit, at: Vec3): void {
  const fur = 0x16141c;
  build.origin.makeRotationY(0.5).setPosition(new Vector3(...at));
  const part = (y: number, x: number, z: number, scale: Vec3, lean = 0) => build.add('near', matte, unitBall(), { at: [x, y, z], turn: [0, 0, lean], scale, tint: fur });
  part(0.1, 0.02, 0, [0.125, 0.11, 0.1]);
  part(0.21, -0.015, 0, [0.082, 0.15, 0.078], 0.16);
  part(0.355, -0.045, 0, [0.078, 0.064, 0.066]);
  for (const side of [-1, 1]) build.add('near', matte, new ConeGeometry(0.036, 0.13, 4), { at: [-0.045 + side * 0.053, 0.435, 0.01], turn: [0, 0, side * -0.2], tint: fur });
  part(0.09, -0.07, 0.03, [0.026, 0.1, 0.028]);
  const tail = new CatmullRomCurve3([[0.1, 0.05, 0.02], [0.17, 0.02, 0.1], [0.19, -0.1, 0.15], [0.17, -0.24, 0.16], [0.21, -0.32, 0.16]].map(([x, y, z]) => new Vector3(x, y, z)));
  build.add('near', matte, new TubeGeometry(tail, 16, 0.021, 7), { tint: fur });
  build.origin.identity();
}

/** Lemons on the right, bougainvillea on the left; the middle stays open for the sky. */
async function plant(kit: Kit, garden: Garden, pace: Pace): Promise<void> {
  const { build, matte } = kit;
  // hanging from the pergola, nearer to the viewer than the balustrade
  garden.twig([[1.75, 2.3, -3.1], [1.5, 2.14, -3.0], [1.3, 1.98, -2.95], [1.2, 1.8, -2.95]], [0.5, 0.82, 1]);
  garden.twig([[1.35, 2.3, -3.2], [1.12, 2.16, -3.1], [0.9, 2.05, -3.05], [0.74, 1.94, -3.05]], [0.62, 0.95]);
  garden.twig([[0.9, 2.3, -3.3], [0.7, 2.2, -3.2], [0.52, 2.1, -3.2], [0.42, 2.02, -3.2]], [0.8]);
  garden.twig([[2.1, 2.3, -3.2], [1.9, 2.1, -3.1], [1.75, 1.9, -3.05], [1.7, 1.72, -3.0]], [0.55, 0.9]);
  garden.twig([[-0.5, 2.3, -3.3], [-0.62, 2.2, -3.2], [-0.72, 2.12, -3.2], [-0.76, 2.04, -3.2]], [0.75]);
  await pace.turn();
  // Hydrangeas in a trough at the foot of the balustrade. Its plain dark front is what the lower
  // edge of the picture shows, and what the backdrop carries on with beside the table.
  build.add('near', matte, unitBox(), { at: [0, 0.23, -3.8], scale: [14, 0.46, 0.4], tint: 0x3a2c30 });
  for (let i = 0; i < 16; i++) {
    const x = (i < 8 ? -4.5 + i * 0.43 : 1.2 + (i - 8) * 0.46) + between(kit.random, -0.06, 0.06);
    garden.hydrangea([x, between(kit.random, 0.52, 0.58), -3.85], between(kit.random, 0.2, 0.26));
    await pace.turn();
  }
  // the potted tree at the right pillar
  build.add('near', matte, lathe([[0, 0], [0.15, 0], [0.205, 0.29], [0.235, 0.3], [0.235, 0.37], [0.2, 0.37], [0, 0.33]], 24), { at: [1.98, 0.47, -3.7], tint: 0xb07a60 });
  build.add('near', matte, unitTube(), { at: [1.98, 1.0, -3.75], scale: [0.025, 0.6, 0.025], tint: 0x6a5440 });
  build.add('near', matte, unitBall(), { at: [1.98, 1.42, -3.75], scale: [0.27, 0.25, 0.27], tint: 0x1e3a22 });
  garden.crown([1.98, 1.42, -3.75], 0.36, 560, 11);
  await pace.turn();

  garden.bougainvillea([[-2.2, 0.95, -4.4], [-2.3, 1.5, -4.38], [-2.24, 2.0, -4.36], [-1.9, 2.24, -4.3], [-1.3, 2.26, -4.25], [-0.8, 2.27, -4.25]], (t) => 0.13 + 0.17 * Math.sin(Math.PI * Math.min(1, t * 1.25)) , 1100);
}
