// What stands on the table has its shadow for as long as it is in the picture,
// wherever the camera was when that was decided: with the real things of every
// place, and the real camera.

import { Frustum, Matrix4, Mesh, Sphere, Vector3, type Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAMERA } from '../director/Director';
import { Stage } from '../stage/Stage';
import { castInView } from './casters';
import type { VenueRecipe } from './kit/VenueScene';
import createOsteria from './osteria';
import createPiazza from './piazza';
import createStudio from './studio';
import createTerrazza from './terrazza';
import type { VenueFactory, VenueOptions } from './Venue';

// Only the recipe is wanted, and of it only what stands on the table; that is not painted
vi.mock('./kit/VenueScene', () => ({ buildVenue: (recipe: VenueRecipe) => recipe }));
vi.mock('./kit/shaderTexture', () => ({ shaderTexture: () => null }));
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    domElement = { style: {}, remove: () => {}, getBoundingClientRect: () => ({ width: 0, height: 0 }) };
    shadowMap = {};
    debug = {};
    setDrawingBufferSize = () => {};
    getContext = () => ({ getExtension: () => null, getParameter: () => 'a chip' });
    dispose = () => {};
    forceContextLoss = () => {};
  },
}));

const VENUES: Record<string, VenueFactory> = { osteria: createOsteria, piazza: createPiazza, studio: createStudio, terrazza: createTerrazza };
const WINDOWS = [[411, 725], [768, 1024], [1000, 1000], [844, 390], [1024, 768], [1280, 720], [1440, 800], [1920, 1080], [2560, 1080]] as const;

describe.each(Object.entries(VENUES))('the shadows of the things on the table (%s)', (_, create) => {
  let stage: Stage;
  let things: Object3D[];
  let casting: Mesh[];
  let lamp: Vector3;

  beforeEach(async () => {
    vi.stubGlobal('cancelAnimationFrame', () => {});
    stage = new Stage({ manual: true, quality: 'high' });
    const options = { renderer: { capabilities: { getMaxAnisotropy: () => 1 } }, quality: 'low' } as unknown as VenueOptions;
    const recipe = (await create(options)) as unknown as VenueRecipe;
    lamp = new Vector3(...recipe.lighting.key.position);
    things = recipe.props(options).map(({ object }) => object);
    casting = [];
    for (const thing of things) thing.traverse((node) => void (node instanceof Mesh && node.castShadow && casting.push(node)));
    expect(casting.length).toBeGreaterThan(4);
    // As the engine and the place do it
    stage.onResize(() => things.forEach((thing) => castInView(thing, lamp, stage.viewAtRest())));
  });
  afterEach(() => {
    stage.dispose();
    vi.unstubAllGlobals();
  });

  const run = (sec: number, look = () => {}) => {
    for (let t = 0; t < sec; t += 0.1) {
      stage.advance(0.1);
      look();
    }
  };
  /** How many are in the picture, or have their shadow on the table there, and cast none. */
  const bare = () => {
    const { camera } = stage, ball = new Sphere();
    const picture = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return casting.filter((mesh) => {
      if (mesh.castShadow) return false;
      ball.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
      if (picture.intersectsSphere(ball)) return true;
      const away = ball.center.clone().sub(lamp);
      ball.center.addScaledVector(away, -ball.center.y / away.y);
      return picture.intersectsSphere(ball);
    }).length;
  };

  it.each(WINDOWS)('are all there, before and after a summary (%i x %i)', (width, height) => {
    stage.resize(width, height);
    run(1);
    expect(bare()).toBe(0);
    const atFirst = casting.map(({ castShadow }) => castShadow);

    // The end of a match: the picture moves aside, and the camera in
    let most = 0;
    const watch = () => void (most = Math.max(most, bare()));
    const { position, target, rate } = CAMERA.farewell;
    stage.nudgeCamera(position, target, rate);
    stage.moveAside(true);
    run(6, watch);
    expect(most).toBe(0);

    // The next one begins from there: the view that comes up asks for its size
    stage.resize(width, height);
    stage.nudgeCamera([0, 0, 0]);
    stage.moveAside(false);
    run(8, watch);
    expect(most).toBe(0);
    expect(casting.map(({ castShadow }) => castShadow)).toEqual(atFirst);
  });
});
