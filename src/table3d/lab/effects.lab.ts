// ?lab=effects&play=scopa|coins|confetti [&seat=cpu]

import { BoxGeometry, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PMREMGenerator, Vector3 } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Seat } from '../contract';
import { Effects } from '../effects/Effects';
import { TABLE } from '../space';
import type { LabContext } from './main';

export default async function effectsLab({ stage, params, button }: LabContext) {
  const { scene, renderer } = stage;
  scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
  scene.environmentIntensity = 0.5;
  scene.add(new HemisphereLight(0xffe2c0, 0x223355, 0.4));
  const key = new DirectionalLight(0xffe0b0, 2.6);
  key.position.set(-3, 11, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
  scene.add(key);
  const slab = new Mesh(new BoxGeometry(TABLE.halfW * 2, TABLE.thickness, TABLE.halfD * 2), new MeshStandardMaterial({ color: '#1f5b3a', roughness: 0.95 }));
  slab.position.set(0, -TABLE.thickness / 2, TABLE.centerZ);
  slab.receiveShadow = true;
  scene.add(slab);

  const effects = new Effects();
  await effects.ready;
  effects.setViewHeight(stage.drawnSize.height);
  scene.add(effects.object);
  stage.onFrame((dt) => effects.tick(dt));
  const seat = (params.get('seat') as Seat | null) ?? 'human';
  const plays: Record<string, () => void> = {
    scopa: () => effects.scopa(seat),
    coins: () => effects.coinBurst(new Vector3(0, 0, 0)),
    confetti: () => effects.confetti(),
  };
  for (const [name, play] of Object.entries(plays)) button(name, play);
  plays[params.get('play') ?? 'scopa']?.();
}
