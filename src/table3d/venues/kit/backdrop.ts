// The place behind the opponent, "photographed" with a fast lens.
//
// A set is a real 3D scene (in metres, seen from a camera at eye height that
// looks along -z). At load it is rendered many times from points spread over
// the lens, all sheared to stay sharp at the opponent's distance, and
// averaged: exactly what a wide-open lens does, so lamps turn into bokeh
// discs and near things blur over far ones. The result is a few pictures on
// planes behind the table (one per depth layer, for parallax), which cost
// next to nothing per frame.

import {
  AddEquation,
  ClampToEdgeWrapping,
  Color,
  CustomBlending,
  Group,
  HalfFloatType,
  Light,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type LightShadow,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { QualityLevel } from '../../contract';
import { framingFor } from '../../stage/framing';
import { prepare, rehearse } from '../../stage/programs';
import { gpuCaughtUp, nextTask } from './pace';
import { texturesDrawn } from './shaderTexture';

/** The game camera in a wide window: where the picture has the right perspective. */
const VIEW = new Vector3(...framingFor(16 / 9).position);
/** Plane on which the picture is laid out (world z), and the part of it that can come into view. */
const PLANE_Z = -18;
const REACH = VIEW.z - PLANE_Z;
const WINDOW = { halfW: 25, bottom: -11, top: 7 } as const;
const HALF_TAN = WINDOW.halfW / REACH;
/** World height, on that plane, of the set camera's eye level. */
const EYE_LINE = -1.5;

/** World position of a point of the set (metres), on the plane at `z`. */
export function projectToWorld(point: Vector3, eye: number, z: number, out = new Vector3()): Vector3 {
  const reach = (VIEW.z - z) / REACH;
  const x = (point.x / -point.z) * REACH;
  const y = EYE_LINE + ((point.y - eye) / -point.z) * REACH;
  return out.set(x * reach, VIEW.y + (y - VIEW.y) * reach, z);
}

/** World units per radian-ish of the set, on the plane at `z`: size of a thing at `distance` metres. */
export const worldScale = (distance: number, z: number): number => (VIEW.z - z) / distance;

/** Draw order of the layers, far to near, with room for their lights in between. */
export const layerOrder = (index: number): number => -20 + index * 2;

export interface BackdropLayer {
  objects: Object3D[];
  /** World z of the plane the layer is shown on. */
  z: number;
}

export interface BackdropSpec {
  renderer: WebGLRenderer;
  quality: QualityLevel;
  /** Holds the lights and the environment; the layers' objects are added and removed here. */
  set: Scene;
  /** Eye height of the set camera, metres. */
  eye: number;
  /** Far to near. The first fills the picture, the others leave gaps. */
  layers: BackdropLayer[];
  /** Radius of a far light's bokeh disc, as a fraction of the distance (0.012 = soft, 0.02 = dreamy). */
  blur: number;
  /** Distance of the sharp plane, metres. */
  focus?: number;
}

const TIER: Record<QualityLevel, { width: number; samples: number }> = {
  low: { width: 1024, samples: 72 },
  medium: { width: 1280, samples: 112 },
  high: { width: 1536, samples: 180 },
};

const QUAD_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Backdrop {
  readonly object = new Group();
  private readonly gain = { value: 1 };
  private readonly pictures: WebGLRenderTarget[];

  /** Brightness of the whole place (1 = as photographed). */
  setGain(value: number): void {
    this.gain.value = value;
  }

  /** The screens are there at once, with nothing on them. */
  constructor(private readonly spec: BackdropSpec) {
    this.pictures = spec.layers.map(() => film(spec.quality));
    this.pictures.forEach((picture, i) => this.object.add(this.screen(picture, spec.layers[i].z, i)));
  }

  /** Takes the pictures: this needs the set. */
  async bake(): Promise<void> {
    const { set, layers } = this.spec;
    const camera = new Camera(this.spec);
    await camera.ready;
    for (const [index, { objects }] of layers.entries()) {
      objects.forEach((object) => set.add(object));
      await camera.photograph(this.pictures[index], index === 0);
      objects.forEach((object) => set.remove(object));
    }
    camera.dispose();
  }

  private screen(target: WebGLRenderTarget, z: number, index: number): Mesh {
    const reach = (VIEW.z - z) / REACH;
    const width = 2 * WINDOW.halfW;
    const height = WINDOW.top - WINDOW.bottom;
    // The picture carries on beyond its lower and side edges, darker and darker: the
    // floor beside the table, and the ends of the room in very wide windows.
    const below = 1.8;
    const beside = 0.3;
    const geometry = new PlaneGeometry(width * (1 + 2 * beside) * reach, height * (1 + below) * reach);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (1 + 2 * beside) - beside, uv.getY(i) * (1 + below) - below);
    const material = new ShaderMaterial({
      uniforms: { picture: { value: target.texture }, gain: this.gain },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D picture;
        uniform float gain;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(picture, clamp(vUv, 0.004, 0.996));
          c.rgb *= gain * smoothstep(-0.7, 0.2, vUv.y) * smoothstep(-0.28, 0.06, vUv.x) * smoothstep(1.28, 0.94, vUv.x);
          gl_FragColor = c;
        }`,
      transparent: index > 0,
      depthWrite: false,
    });
    if (index > 0) {
      material.blending = CustomBlending;
      material.blendEquation = AddEquation;
      material.blendSrc = OneFactor;
      material.blendDst = OneMinusSrcAlphaFactor;
    }
    const mesh = new Mesh(geometry, material);
    const middle = (WINDOW.top + WINDOW.bottom - height * below) / 2;
    mesh.position.set(0, VIEW.y + (middle - VIEW.y) * reach, z);
    mesh.renderOrder = layerOrder(index);
    return mesh;
  }

  dispose(): void {
    this.pictures.forEach((picture) => picture.dispose());
    this.object.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose();
        (node.material as ShaderMaterial).dispose();
      }
    });
    this.object.removeFromParent();
  }
}

function film(quality: QualityLevel, depthBuffer = false): WebGLRenderTarget {
  const { width } = TIER[quality];
  return new WebGLRenderTarget(width, Math.round((width * (WINDOW.top - WINDOW.bottom)) / (2 * WINDOW.halfW)), {
    type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, depthBuffer,
  });
}

/** The camera with its fast lens, and the darkroom behind it. */
class Camera {
  /** The programs for all layers can be used, and what the set is painted with is there. */
  readonly ready: Promise<void>;
  /** Width of a pixel at a distance of 1. */
  private readonly pixel: number;
  private readonly view = new PerspectiveCamera();
  private readonly shot: WebGLRenderTarget;
  private readonly sum: WebGLRenderTarget;
  /** Adds one picture to the sum. */
  private readonly add: FullScreenQuad;
  /** The lens points are a finite pattern: a small blur, as wide as the gaps between them, closes it. */
  private readonly finish: FullScreenQuad;

  constructor(private readonly spec: BackdropSpec) {
    const { renderer, set, blur } = spec;
    const { samples } = TIER[spec.quality];
    this.shot = film(spec.quality, true);
    this.sum = film(spec.quality);
    const { width, height } = this.sum;
    this.pixel = (2 * HALF_TAN) / width;
    this.add = new FullScreenQuad(
      new ShaderMaterial({
        uniforms: { tDiffuse: { value: this.shot.texture }, weight: { value: 1 / samples } },
        vertexShader: QUAD_VERTEX,
        fragmentShader: 'uniform sampler2D tDiffuse; uniform float weight; varying vec2 vUv; void main() { gl_FragColor = min(texture2D(tDiffuse, vUv), vec4(400.0)) * weight; }',
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        depthTest: false,
        depthWrite: false,
      }),
    );
    const gap = (blur / this.pixel) * Math.sqrt(Math.PI / samples);
    this.finish = new FullScreenQuad(
      new ShaderMaterial({
        uniforms: { tDiffuse: { value: this.sum.texture }, step: { value: new Vector2(gap / width, gap / height) } },
        vertexShader: QUAD_VERTEX,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDiffuse; uniform vec2 step; varying vec2 vUv;
          void main() {
            vec4 c = vec4(0.0);
            for (int i = 0; i < 32; i++) {
              float r = sqrt((float(i) + 0.5) / 32.0), a = float(i) * 2.399963;
              c += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * step * 1.25);
            }
            gl_FragColor = c / 32.0;
          }`,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.ready = Promise.all([
      texturesDrawn(renderer),
      ...spec.layers.map(({ objects }) => {
        objects.forEach((object) => set.add(object));
        const prepared = prepare(renderer, set, this.view, set);
        objects.forEach((object) => set.remove(object));
        return prepared;
      }),
      rehearse(renderer, () => {
        this.into(this.sum, this.add);
        this.into(this.sum, this.finish);
      }),
    ]).then(() => {});
  }

  private into(target: WebGLRenderTarget, quad: FullScreenQuad): void {
    const { renderer } = this.spec;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    quad.render(renderer);
    renderer.setRenderTarget(before);
  }

  /** Renders what is in the set now, averaged over the lens. Premultiplied alpha, linear light. */
  async photograph(picture: WebGLRenderTarget, opaque: boolean): Promise<void> {
    const { shot, sum, add, view, pixel } = this;
    const { renderer, set, eye, blur, focus = 1.6 } = this.spec;
    const { samples } = TIER[this.spec.quality];
    const near = 0.5;
    const topTan = (WINDOW.top - EYE_LINE) / REACH;
    const bottomTan = (WINDOW.bottom - EYE_LINE) / REACH;
    // blur(d) = lens * (1/focus - 1/d); the far limit is what the recipe asks for
    const lens = blur * focus;

    // Shadows are drawn once per layer, not once per lens point.
    set.traverse((node) => {
      const shadow = node instanceof Light && node.castShadow ? (node as Light & { shadow?: LightShadow }).shadow : undefined;
      if (!shadow) return;
      shadow.autoUpdate = false;
      shadow.needsUpdate = true;
    });

    const clearColor = new Color();
    const golden = Math.PI * (3 - Math.sqrt(5));
    let first = true;
    let sliceBefore = Promise.resolve();
    for (let i = 0; i < samples; ) {
      // The page may be drawing the table in between: leave the renderer as it was.
      const target = renderer.getRenderTarget();
      const autoClear = renderer.autoClear;
      const clearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColor);
      renderer.setClearColor(0x000000, opaque ? 1 : 0);
      const started = performance.now();
      do {
        const radius = lens * Math.sqrt((i + 0.5) / samples);
        const x = Math.cos(i * golden) * radius;
        const y = Math.sin(i * golden) * radius;
        const shiftX = x / focus + pixel * (((i * 0.618034) % 1) - 0.5);
        const shiftY = y / focus + pixel * (((i * 0.754878) % 1) - 0.5);
        view.position.set(x, eye + y, 0);
        view.projectionMatrix.makePerspective(
          (-HALF_TAN - shiftX) * near,
          (HALF_TAN - shiftX) * near,
          (topTan - shiftY) * near,
          (bottomTan - shiftY) * near,
          near,
          80,
        );
        view.projectionMatrixInverse.copy(view.projectionMatrix).invert();
        renderer.autoClear = true;
        renderer.setRenderTarget(shot);
        renderer.render(set, view);
        renderer.autoClear = false;
        renderer.setRenderTarget(sum);
        if (first) renderer.clear();
        first = false;
        add.render(renderer);
        i++;
      } while (i < samples && performance.now() - started < 10);
      renderer.setRenderTarget(target);
      renderer.autoClear = autoClear;
      renderer.setClearColor(clearColor, clearAlpha);
      // Far ahead of the GPU the page would be held up in the middle of a drawing call. In a hidden page
      // that harms nobody, and asking takes long there.
      const slice = document.hidden ? Promise.resolve() : gpuCaughtUp(renderer, sum);
      // Nobody waits for the last one
      slice.catch(() => {});
      await Promise.all([sliceBefore, nextTask()]);
      sliceBefore = slice;
    }
    this.into(picture, this.finish);
  }

  dispose(): void {
    for (const quad of [this.add, this.finish]) {
      (quad.material as ShaderMaterial).dispose();
      quad.dispose();
    }
    this.shot.dispose();
    this.sum.dispose();
  }
}
