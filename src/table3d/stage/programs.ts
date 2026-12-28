// Shader programs, started ahead and side by side. The browser links them on
// threads of its own, but whoever draws with a program that is not ready waits
// for it, and the page waits along. A scene that is simply drawn does that some
// fifty times, one after the other.
//
// three.js picks a program by everything that goes into it, among others the
// number of lights and whether the picture goes to the screen or into a
// texture. One that was started for other circumstances is never used.

import {
  Light,
  Line,
  Mesh,
  MeshDepthMaterial,
  Points,
  Sprite,
  WebGLRenderTarget,
  type Camera,
  type InstancedMesh,
  type LightShadow,
  type Material,
  type Object3D,
  type Scene,
  type SkinnedMesh,
  type WebGLRenderer,
} from 'three';
import { Pace } from '../venues/kit/pace';

/** What the types of three.js leave out. */
interface Program {
  program: unknown;
  /** How many materials have it. */
  usedTimes: number;
  isReady(): boolean;
  getUniforms(): unknown;
  getAttributes(): unknown;
}

const programsOf = (renderer: WebGLRenderer) => (renderer.info.programs ?? []) as unknown as Program[];

/** How often to ask whether they are ready, ms: the browser does not tell by itself. */
const ASK_MS = 4;

/** Resolves when these programs can be used without waiting. */
async function ready(renderer: WebGLRenderer, programs: Program[]): Promise<void> {
  const context = renderer.getContext();
  for (const program of programs) {
    // One that has been freed meanwhile has no program any more. Timers are slow in a hidden page, where waiting harms nobody.
    while (program.program && !context.isContextLost() && !document.hidden && !program.isReady()) {
      await new Promise((resolve) => setTimeout(resolve, ASK_MS));
    }
  }
  // Asking for the names of the uniforms waits for everything drawn so far: not in the middle of a picture
  const pace = new Pace();
  for (const program of programs) {
    if (!program.program || context.isContextLost()) continue;
    program.getUniforms();
    program.getAttributes();
    await pace.turn();
  }
}

/** Resolves when all programs that have been started so far can be used. */
export const programsReady = (renderer: WebGLRenderer): Promise<void> => ready(renderer, [...programsOf(renderer)]);

/** Resolves when the programs of the materials that `start` has gone through for the first time can be used. */
async function started(renderer: WebGLRenderer, start: () => void): Promise<void> {
  const context = renderer.getContext();
  if (context.isContextLost()) return;
  const uses = new Map(programsOf(renderer).map((program) => [program, program.usedTimes]));
  try {
    start();
  } catch (error) {
    // Lost on the way: the engine goes, and with it all that this was for
    if (context.isContextLost()) return;
    throw error;
  }
  await ready(renderer, programsOf(renderer).filter((program) => program.usedTimes !== uses.get(program)));
}

/** Goes through `draw` without drawing: only the programs that it will need are started. */
export function rehearse(renderer: WebGLRenderer, draw: () => void): Promise<void> {
  return started(renderer, () => {
    const { render } = renderer;
    renderer.render = (scene, camera) => void renderer.compile(scene, camera);
    try {
      draw();
    } finally {
      renderer.render = render;
    }
  });
}

/**
 * Starts the programs with which `root` will be drawn into a texture, and its
 * shadows. `lit` has the lights and the environment it will be seen in; `root`
 * need not be in there yet.
 */
export function prepare(renderer: WebGLRenderer, root: Object3D, camera: Camera, lit: Scene): Promise<void> {
  return started(renderer, () => {
    const current = renderer.getRenderTarget();
    const texture = new WebGLRenderTarget(1, 1);
    renderer.setRenderTarget(texture);
    renderer.compile(root, camera, lit);
    prepareShadows(renderer, root, camera, lit);
    renderer.setRenderTarget(current);
    texture.dispose();
  });
}

/**
 * Goes through `draw` with everything in `scene` to be seen, wherever it is; or
 * only `some` of it, in the same light. A program that is linked is only half
 * of it: buffers, textures and what the driver makes of the program for the
 * target come with the first drawing, and for a burst of coins that would be
 * the very moment of the burst.
 */
export function unveiled(scene: Scene, camera: Camera, draw: () => void, some?: readonly Object3D[]): void {
  const undo: Array<() => void> = [];
  const shown = (node: Object3D): void => {
    if (!node.visible) {
      // Lights stay as they are: their number is part of every program
      if (holdsLight(node)) return;
      node.visible = true;
      undo.push(() => (node.visible = false));
    }
    if (node.frustumCulled) {
      node.frustumCulled = false;
      undo.push(() => (node.frustumCulled = true));
    }
    if (some && node instanceof Light) {
      single(node);
      if (node.castShadow) only((node as Light & { shadow: LightShadow }).shadow.camera);
    }
    node.children.forEach(shown);
  };
  const single = (node: Object3D): void => {
    node.layers.enable(SPARE_LAYER);
    undo.push(() => node.layers.disable(SPARE_LAYER));
  };
  const only = (eye: Object3D): void => {
    const { mask } = eye.layers;
    eye.layers.set(SPARE_LAYER);
    undo.push(() => (eye.layers.mask = mask));
  };
  shown(scene);
  if (some) {
    some.forEach(single);
    only(camera);
  }
  try {
    draw();
  } finally {
    undo.forEach((fn) => fn());
  }
}

/** Nothing is in it. */
const SPARE_LAYER = 31;

/** Everything in `root` that can be drawn, whether it shows or not. */
export function drawables(root: Object3D): Object3D[] {
  const found: Object3D[] = [];
  root.traverse((node) => {
    if (node instanceof Mesh || node instanceof Points || node instanceof Line || node instanceof Sprite) found.push(node);
  });
  return found;
}

function holdsLight(root: Object3D): boolean {
  let found = false;
  root.traverse((node) => (found ||= node instanceof Light));
  return found;
}

/** The materials with which shadows are drawn: one for each kind of mesh. */
const shadowKinds = new WeakMap<WebGLRenderer, Map<string, MeshDepthMaterial>>();

/**
 * Three.js has a single material for the shadows of all meshes and picks its
 * program again whenever the next mesh is of another kind, in every frame; by
 * then nobody can say ahead which programs that makes. With a material for each
 * kind there is one program for each, and it can be started here.
 */
function prepareShadows(renderer: WebGLRenderer, root: Object3D, camera: Camera, lit: Scene): void {
  const kinds = shadowKinds.get(renderer) ?? new Map<string, MeshDepthMaterial>();
  shadowKinds.set(renderer, kinds);
  const start = (mesh: Mesh, depth: Material) => {
    const { material } = mesh;
    mesh.material = depth;
    renderer.compile(mesh, camera, lit);
    mesh.material = material;
    // With every mesh the material takes on its side and its picture, which make no difference to a shadow. But
    // at its first use three.js would pick a program by them, and make another one.
    (renderer.properties.get(depth) as { __version?: number }).__version = depth.version;
  };
  let shadows = false;
  lit.traverseVisible((node) => (shadows ||= node instanceof Light && node.castShadow));
  if (!shadows) return;
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !node.castShadow) return;
    if (node.customDepthMaterial) {
      if (![...kinds.values()].includes(node.customDepthMaterial as MeshDepthMaterial)) start(node, node.customDepthMaterial);
      return;
    }
    const kind = shadowKind(node);
    if (kind === null) return;
    let depth = kinds.get(kind);
    if (!depth) {
      depth = new MeshDepthMaterial();
      // Only the depth counts: without colours the chip need not shade at all
      depth.colorWrite = false;
      if (cutOut(node)) depth.alphaTest = 0.5;
      kinds.set(kind, depth);
      start(node, depth);
    }
    node.customDepthMaterial = depth;
  });
}

const materialsOf = ({ material }: Mesh): Material[] => (Array.isArray(material) ? material : [material]);

/** three.js gives these an alpha test in the shadow too. */
const cutOut = (mesh: Mesh): boolean => materialsOf(mesh).some(({ alphaToCoverage, alphaTest }) => alphaToCoverage || alphaTest > 0);

/** Everything that makes a difference to the program of a mesh's shadow; null: leave it to three.js. */
function shadowKind(mesh: Mesh): string | null {
  const special = materialsOf(mesh).some((material) => {
    const { alphaMap, displacementMap, map, alphaTest, clippingPlanes } = material as Material & Partial<Record<'alphaMap' | 'displacementMap' | 'map', unknown>>;
    return alphaMap || displacementMap || clippingPlanes || (map && alphaTest > 0);
  });
  if (special) return null;
  const { position, normal, color } = mesh.geometry.morphAttributes;
  const { isInstancedMesh, instanceColor, morphTexture } = mesh as unknown as InstancedMesh;
  return [
    cutOut(mesh), !!isInstancedMesh, !!instanceColor, !!morphTexture, !!(mesh as unknown as SkinnedMesh).isSkinnedMesh,
    !!position, !!normal, !!color, (position ?? normal ?? color)?.length ?? 0,
  ].join();
}
