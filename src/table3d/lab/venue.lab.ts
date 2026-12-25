// A venue with its table, and stand-ins for the opponent and the cards, to
// judge light, exposure and shadows.
//
//   venue=osteria|studio|...  cloth=green|wine|...  accent=ff8844
//   n=<cards on the table>    bust=0  cards=0  glow=1  flash=<seconds>

import {
  BufferGeometry, CanvasTexture, CapsuleGeometry, Color, Euler, ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, Shape,
  SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector3, type Texture,
} from 'three';
import type { LabContext } from './main';
import { VENUE_CLOTH, type ClothId, type VenueId } from '../contract';
import { CARD_CORNER, CARD_H, CARD_T, CARD_W, CHARACTER, OPPONENT_SEAT } from '../space';
import { createTable, createVenue } from '../venues';

const CLOTHS: ClothId[] = ['green', 'wine', 'night', 'redCheck', 'blueCheck', 'lemon'];
const FACES = ['coins-7', 'cups-9', 'swords-4', 'clubs-1', 'coins-10', 'cups-2', 'clubs-6', 'swords-8', 'coins-3', 'swords-1'];

function cardGeometry(): BufferGeometry {
  const w = CARD_W / 2;
  const h = CARD_H / 2;
  const r = CARD_CORNER;
  const shape = new Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  const geometry = new ExtrudeGeometry(shape, { depth: CARD_T, bevelEnabled: false, curveSegments: 6 });
  geometry.translate(0, 0, -CARD_T / 2);
  const uv = geometry.getAttribute('uv');
  const p = geometry.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / CARD_W + 0.5, p.getY(i) / CARD_H + 0.5);
  return geometry;
}

export default async function venueLab({ stage, params, button }: LabContext) {
  const { scene, camera, renderer } = stage;
  const accent = new Color(`#${params.get('accent') ?? 'e07a3a'}`);
  const venueId = (params.get('venue') ?? 'osteria') as VenueId;
  const cloth = (params.get('cloth') ?? VENUE_CLOTH[venueId]) as ClothId;
  const started = performance.now();
  const [venue, table] = await Promise.all([
    createVenue(venueId, { renderer, quality: stage.quality, accent }),
    createTable({ renderer, quality: stage.quality, cloth }),
  ]);
  window.__lab.loadMs = Math.round(performance.now() - started);
  window.__lab.venue = venue;
  window.__lab.table = table;
  scene.add(venue.object, table.object);
  venue.enter(scene);
  const flashAt = params.has('flash') ? Number(params.get('flash')) : Infinity;
  stage.onFrame((dt, time) => {
    if (time >= flashAt && time - dt < flashAt) venue.flash(1);
    venue.update(dt, time);
    table.update(dt);
  });
  if (params.has('glow')) table.setDropGlow(1);
  button('flash', () => venue.flash(1));
  for (const id of CLOTHS) button(id, () => table.setCloth(id));
  button('glow on', () => table.setDropGlow(1));
  button('glow off', () => table.setDropGlow(0));

  if (params.get('bust') !== '0') scene.add(bust(accent));
  if (params.get('cards') === '0') return;

  const loader = new TextureLoader();
  const load = async (name: string): Promise<Texture> => {
    // the artwork is partly transparent: print it on card stock
    const image = (await loader.loadAsync(`/cards/napoletane/${name}.webp`)).image as HTMLImageElement;
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f6f0e2';
    ctx.fillRect(0, 0, 600, 1000);
    ctx.drawImage(image, 0, 0, 600, 1000);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  };
  const geometry = cardGeometry();
  const paper = new MeshStandardMaterial({ color: 0xe8dfcc, roughness: 0.7 });
  const card = async (name: string) => {
    const mesh = new Mesh(geometry, [new MeshStandardMaterial({ map: await load(name), roughness: 0.55 }), paper]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const n = Number(params.get('n') ?? 6);
  const narrow = stage.size.aspect < 0.9;
  const cols = narrow ? 4 : 5;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const mesh = await card(FACES[i % FACES.length]);
    mesh.rotation.set(-Math.PI / 2, 0, (((i * 37) % 7) - 3) * 0.008);
    mesh.position.set(((i % cols) - (inRow - 1) / 2) * 1.36, CARD_T / 2, -0.95 + row * 2.16);
  }
  if (!narrow) {
    for (const [x, z, count] of [[5.1, 0.3, 20], [4.9, -2.4, 7], [-5, 3.2, 10]] as const) {
      const pile = await card('back');
      pile.scale.z = count;
      pile.rotation.x = -Math.PI / 2;
      pile.position.set(x, (CARD_T * count) / 2, z);
    }
  }
  // one card in the air, on its way down
  const flying = await card('cups-7');
  flying.rotation.set(-Math.PI / 2 + 0.35, 0.12, 0.25);
  flying.position.set(narrow ? 1.9 : 3.1, 1.1, 1.6);
  for (let i = -1; i <= 1; i++) {
    const held = await card('back');
    held.position.set(OPPONENT_SEAT.x + CHARACTER.fan.x + i * 0.5, CHARACTER.fan.y + CARD_H / 2, OPPONENT_SEAT.z + CHARACTER.fan.z - i * 0.02);
    held.rotation.set(0, Math.PI, i * 0.2);
    const mine = await card(FACES[(i + 8) % FACES.length]);
    stage.onFrame(() => {
      const d = 9.5;
      const halfH = Math.tan((camera.fov * Math.PI) / 360) * d;
      mine.quaternion.copy(camera.quaternion).multiply(new Quaternion().setFromEuler(new Euler(-0.18, 0, -i * 0.09)));
      mine.position.copy(new Vector3(i * 1.05, -halfH + 0.72 - Math.abs(i) * 0.06, -d + i * 0.02).applyMatrix4(camera.matrixWorld));
    });
  }
}

/** A clay figure of the size characters are built to, with wet eyes and brass buttons. */
function bust(accent: Color): Group {
  const group = new Group();
  const clay = new MeshStandardMaterial({ color: accent, roughness: 0.82 });
  const cloth = new MeshStandardMaterial({ color: 0x36424a, roughness: 0.95 });
  const cream = new MeshStandardMaterial({ color: 0xe9d9bd, roughness: 0.85 });
  const eye = new MeshPhysicalMaterial({ color: 0x120a06, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02 });
  const brass = new MeshStandardMaterial({ color: 0xc9973f, roughness: 0.25, metalness: 1 });
  const add = (geometry: BufferGeometry, material: MeshStandardMaterial, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const { headY, headR } = CHARACTER;
  add(new SphereGeometry(headR, 64, 48), clay, 0, headY, 0).scale.set(1, 0.96, 0.95);
  add(new CapsuleGeometry(1.25, 1.6, 12, 48), cloth, 0, 0.7, 0).scale.x = 1.2;
  add(new SphereGeometry(0.62, 32, 24), cream, 0, headY - 0.42, 1.12).scale.set(1.15, 0.8, 0.9);
  add(new SphereGeometry(0.17, 24, 16), eye, 0, headY - 0.12, 1.66);
  for (const side of [-1, 1]) {
    add(new SphereGeometry(0.24, 32, 24), eye, side * 0.52, headY + 0.25, 1.24);
    add(new SphereGeometry(0.42, 32, 24), clay, side * 1.05, headY + 1.15, -0.1).scale.z = 0.5;
    add(new CapsuleGeometry(0.36, 1.5, 8, 24), cloth, side * 1.5, 0.75, 0.75).rotation.set(-0.9, 0, side * -0.25);
    add(new SphereGeometry(0.4, 32, 24), clay, side * 1.6, 0.42, 1.45);
  }
  for (let i = 0; i < 3; i++) add(new SphereGeometry(0.1, 24, 16), brass, 0, 1.55 - i * 0.5, 1.22 + i * 0.03);
  add(new TorusGeometry(0.95, 0.16, 16, 48), cream, 0, 2.2, 0.25).rotation.x = Math.PI / 2 - 0.35;
  group.position.set(OPPONENT_SEAT.x, OPPONENT_SEAT.y, OPPONENT_SEAT.z);
  return group;
}
