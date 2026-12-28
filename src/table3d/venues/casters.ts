// The lamp's shadow map is drawn anew with every picture, with all that casts a
// shadow. On an upright phone most of what stands on the table is beside the
// picture, and so are the shadows it throws: that need not be drawn.
//
// It is asked only when the window changes, so it has to be right for all that
// the camera does in between.

import { Frustum, Matrix4, Mesh, Sphere, Vector3, type Camera, type Object3D } from 'three';

/** World units around a thing in which the camera may move and the thing itself sway without its shadow being missed. */
const ROOM = 1.6;
/** As deep as a shadow can fall and be seen: the cloth hangs down over the edge of the table. */
const LOWEST = -2;
/** Balls along the way from the thing to the end of its shadow. */
const STEPS = 6;

const frustum = new Frustum();
const matrix = new Matrix4();
const ball = new Sphere();
const at = new Vector3();
const away = new Vector3();

/** Has what stands in `root` cast shadows only where they can be seen in `camera`, a camera at rest, for a lamp at `lamp`. */
export function castInView(root: Object3D, lamp: Vector3, camera: Camera): void {
  camera.updateMatrixWorld();
  root.updateMatrixWorld(true);
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const casts: boolean = (node.userData.casts ??= node.castShadow);
    if (casts) node.castShadow = shows(node, lamp);
  });
}

function shows(mesh: Mesh, lamp: Vector3): boolean {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  ball.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
  at.copy(ball.center);
  away.copy(at).sub(lamp);
  // Straight above or behind the lamp: no saying where that goes
  if (away.y > -0.1) return true;
  const way = Math.max(0, (LOWEST - at.y) / away.y);
  ball.radius = ball.radius * (1 + way) + ROOM;
  for (let i = 0; i <= STEPS; i++) {
    ball.center.copy(at).addScaledVector(away, (way * i) / STEPS);
    if (frustum.intersectsSphere(ball)) return true;
  }
  return false;
}
