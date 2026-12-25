// Grey-box scene: proportions of table, cards and opponent under the real camera.

import {
  BoxGeometry, CapsuleGeometry, DirectionalLight, Euler, HemisphereLight, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three';
import type { LabContext } from './main';
import { CARD_H, CARD_T, CARD_W, CHARACTER, OPPONENT_SEAT, TABLE } from '../space';

export default function blockout({ stage, params }: LabContext) {
  const { scene, camera } = stage;
  scene.add(new HemisphereLight(0xffe2c0, 0x334466, 1.2));
  const sun = new DirectionalLight(0xffffff, 2.5);
  sun.position.set(-4, 12, 5);
  scene.add(sun);
  const add = (geometry: BoxGeometry | SphereGeometry | CapsuleGeometry, color: number, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.8 }));
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  add(new BoxGeometry(TABLE.halfW * 2, TABLE.thickness, TABLE.halfD * 2), 0x2d6b45, 0, -TABLE.thickness / 2, TABLE.centerZ);
  const seat = OPPONENT_SEAT;
  add(new SphereGeometry(CHARACTER.headR, 32, 16), 0xd97f45, seat.x, CHARACTER.headY, seat.z);
  add(new CapsuleGeometry(1.25, 1.6, 8, 24), 0x445577, seat.x, 0.7, seat.z).scale.x = 1.2;
  const n = Number(params.get('n') ?? 6);
  const cols = stage.size.aspect < 0.9 ? 4 : 5;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    add(new BoxGeometry(CARD_W, CARD_T, CARD_H), 0xf4ecd8, ((i % cols) - (inRow - 1) / 2) * 1.36, 0.02, -0.95 + row * 2.16);
  }
  if (stage.size.aspect > 0.9) {
    add(new BoxGeometry(CARD_W, 0.5, CARD_H), 0x883333, 5.1, 0.25, 0.3);
    add(new BoxGeometry(CARD_W, 0.3, CARD_H), 0x883333, 4.9, 0.15, -2.4);
    add(new BoxGeometry(CARD_W, 0.3, CARD_H), 0x883333, -5.0, 0.15, 3.2);
  }
  for (let i = -1; i <= 1; i++) {
    const card = add(new BoxGeometry(CARD_W, CARD_H, CARD_T), 0x884433, seat.x + CHARACTER.fan.x + i * 0.5, CHARACTER.fan.y + CARD_H / 2, seat.z + CHARACTER.fan.z);
    card.rotation.z = -i * 0.2;
    // the player's own cards, held in camera space
    const mine = add(new BoxGeometry(CARD_W, CARD_H, CARD_T), 0xf4ecd8, 0, 0, 0);
    stage.onFrame(() => {
      const d = 9.5;
      const halfH = Math.tan((camera.fov * Math.PI) / 360) * d;
      mine.quaternion.copy(camera.quaternion).multiply(new Quaternion().setFromEuler(new Euler(-0.18, 0, -i * 0.09)));
      mine.position.copy(new Vector3(i * 1.05, -halfH + 0.72 - Math.abs(i) * 0.06, -d + i * 0.02).applyMatrix4(camera.matrixWorld));
    });
  }
}
