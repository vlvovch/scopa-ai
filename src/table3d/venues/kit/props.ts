// Things on the table, in focus. World units (1 is about 7 cm at the table).

import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  CustomBlending,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  PointLight,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector2,
  Vector3,
  type ColorRepresentation,
  type Material,
  type Object3D,
  type Side,
} from 'three';
import { between, seeded } from './random';
import type { Prop } from './VenueScene';

type Vec3 = readonly [number, number, number];

/** A smooth lathe through the given points (radius, height), from the bottom up along the outside. */
export function turned(points: readonly (readonly [number, number])[], segments = 40, smooth = 4): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
  const outline = curve.getPoints((points.length - 1) * smooth).map((p) => new Vector2(Math.max(0, p.x), p.y));
  return new LatheGeometry(outline, segments);
}

/**
 * Clear glass without a second render of the scene: nearly invisible where
 * one looks straight through it, darker and full of reflections towards the
 * edges. Needs the scene's environment map.
 */
export function glassMaterial(side: Side, tint: ColorRepresentation = 0xffffff, body = 0.05): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: tint,
    roughness: 0.04,
    envMapIntensity: 2.4,
    side,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  // the thickness is written into the shader: a rim must not share a pane's program
  material.customProgramCacheKey = () => `glass-${body}`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float facing = saturate( abs( dot( normal, normalize( vViewPosition ) ) ) );
      float edge = pow( 1.0 - facing, 2.5 );
      vec3 mirrored = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      float cover = mix( ${body.toFixed(3)}, 0.5, edge );
      // the outline lights are far brighter than a lamp seen in a glass should be
      mirrored = min( mirrored, vec3( 1.4 ) );
      gl_FragColor = vec4( mirrored + diffuse * cover * 0.12, cover );`,
    );
  };
  return material;
}

/** A drink in a glass: `deep` where one looks into it, `thin` at the edges, where light gets through. */
export function drinkMaterial(deep: ColorRepresentation, thin: ColorRepresentation): MeshStandardMaterial {
  const bright = new Color(thin);
  const material = new MeshStandardMaterial({ color: deep, roughness: 0.06, envMapIntensity: 1.1 });
  // the colour is written into the shader: two drinks must not share a program
  material.customProgramCacheKey = () => `drink-${bright.getHexString()}`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float thin = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 1.6 );
      outgoingLight += vec3( ${bright.toArray().map((v) => v.toFixed(4)).join(', ')} ) * thin;
      #include <opaque_fragment>`,
    );
  };
  return material;
}

/** A soft patch of coloured light on the cloth, thrown by glass. */
export function lightPatch(color: ColorRepresentation, strength: number, width: number, length: number): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms: { color: { value: new Color(color).multiplyScalar(strength) } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying vec2 vAt;
      void main() {
        // a bright crescent inside a soft oval, as a round glass focuses the lamp
        float r = length(vAt);
        float crescent = smoothstep(0.34, 0.0, abs(length(vAt - vec2(0.0, -0.25)) - 0.42)) * smoothstep(0.9, 0.2, r);
        gl_FragColor = vec4(color * (0.35 * pow(max(0.0, 1.0 - r), 1.5) + 0.65 * crescent), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new Mesh(new PlaneGeometry(width, length), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  return mesh;
}

export function disposeTree(root: Group): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    (node.material as Material).dispose();
    if (node instanceof InstancedMesh) node.dispose();
  });
  root.removeFromParent();
}

export interface GlassOptions {
  scale?: number;
  /** Colour of the drink, in depth and at the edges, and of the light it throws. */
  deep?: ColorRepresentation;
  thin?: ColorRepresentation;
}

/**
 * A stemmed glass, a third full (red wine unless told otherwise). `lampFrom`:
 * direction to the key light on the table plane, for the light it throws.
 */
export function wineGlass(at: Vec3, lampFrom: readonly [number, number], options: GlassOptions = {}): Prop {
  const { scale = 1, deep = 0x1c0205, thin = 0x74121b } = options;
  const object = new Group();
  object.position.set(...at);
  object.scale.setScalar(scale);
  const outside = turned(
    [[0, 0.02], [0.3, 0.02], [0.5, 0.025], [0.52, 0.045], [0.3, 0.075], [0.1, 0.13], [0.05, 0.25], [0.045, 0.7], [0.06, 1.0], [0.16, 1.1], [0.42, 1.27], [0.585, 1.55], [0.6, 1.85], [0.53, 2.25], [0.47, 2.55]],
    44,
  );
  const inside = turned([[0.455, 2.55], [0.515, 2.25], [0.585, 1.85], [0.57, 1.56], [0.4, 1.3], [0.15, 1.15], [0, 1.13]], 44);
  const back = new Mesh(outside, glassMaterial(BackSide));
  const front = new Mesh(outside.clone(), glassMaterial(FrontSide));
  const inner = new Mesh(inside, glassMaterial(FrontSide));
  const level = 1.72;
  const wine = new Mesh(
    turned([[0, 1.15], [0.14, 1.16], [0.39, 1.315], [0.555, 1.57], [0.572, level - 0.02], [0.576, level + 0.012]], 44),
    drinkMaterial(deep, thin),
  );
  // the surface climbs a little at the glass
  const surface = new Mesh(turned([[0.576, level + 0.012], [0.555, level - 0.002], [0.5, level - 0.008], [0, level - 0.008]], 44, 3), drinkMaterial(deep, thin));
  const rim = new Mesh(new LatheGeometry(circle(0.4625, 2.55, 0.0085, 8), 44), glassMaterial(FrontSide, 0xffffff, 0.25));
  wine.castShadow = true;
  [back, inner, wine, surface, front, rim].forEach((mesh, i) => {
    mesh.renderOrder = i;
    object.add(mesh);
  });
  // pale drinks let more light through than the cloth should show: same strength for all of them
  const thrown = new Color(thin);
  const patch = lightPatch(thrown.multiplyScalar(0.44 / (thrown.r + 2 * thrown.g + thrown.b)), 1, 0.85, 1.25);
  const [lx, lz] = lampFrom;
  const length = Math.hypot(lx, lz);
  patch.position.x = (-lx / length) * 0.75;
  patch.position.z = (-lz / length) * 0.75;
  patch.rotation.z = Math.atan2(-lx, lz) + Math.PI;
  object.add(patch);
  return { object, dispose: () => disposeTree(object) };
}

/** A ring's cross-section for a lathe: rims and lips of glasses. */
export function circle(cx: number, cy: number, radius: number, steps: number): Vector2[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return new Vector2(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
  });
}

/** For flames and halos: a quad that turns around the vertical axis towards the viewer. */
export const FLAME_VERTEX = /* glsl */ `
  varying vec2 vAt;
  void main() {
    vAt = position.xy;
    // turns around the vertical axis towards the viewer
    vec4 view = modelViewMatrix * vec4(0.0, position.y, 0.0, 1.0);
    view.x += position.x * length(modelMatrix[0].xyz);
    gl_Position = projectionMatrix * view;
  }`;

/** A candle flame with its halo and its light. The origin is where the wick leaves the wax. */
export class Flame {
  readonly parts: Object3D[];
  /** 0.8..1.2, and more during a flash: for whatever the flame shines through. */
  readonly glow = { value: 1 };
  private readonly time = { value: 0 };
  private readonly lamp: PointLight;

  constructor(private readonly light: number, private readonly seed: number, reach = 7) {
    const uniforms = { time: this.time, level: this.glow };
    const flame = new Mesh(
      new PlaneGeometry(0.34, 0.62).translate(0, 0.27, 0),
      new ShaderMaterial({
        uniforms,
        vertexShader: FLAME_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float time, level;
          varying vec2 vAt;
          void main() {
            float h = vAt.y / 0.44;
            float sway = (sin(time * 5.3 + h * 2.0) * 0.012 + sin(time * 8.9 - h * 3.0) * 0.008) * h * h;
            float x = (vAt.x - sway) / 0.135;
            // a drop: round below, drawn out to a point above
            float half_ = sqrt(max(0.0, h + 0.05)) * pow(max(0.0, 1.0 - h / (0.95 + 0.08 * level)), 0.75) * 1.45;
            // soft at the edge, and nothing at all above the point
            float body = smoothstep(half_ * 1.3 + 0.02, half_ * 0.45, abs(x)) * smoothstep(0.0, 0.2, half_);
            float core = smoothstep(half_ * 0.75, 0.0, abs(x)) * smoothstep(0.02, 0.3, h) * smoothstep(1.0, 0.55, h);
            vec3 c = mix(vec3(1.9, 0.62, 0.1), vec3(5.0, 3.3, 1.35), core);
            c = mix(vec3(0.12, 0.25, 0.9), c, smoothstep(0.0, 0.22, h));
            gl_FragColor = vec4(c * body * (0.85 + 0.25 * level), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    );
    flame.position.y = 0.08;
    const halo = new Mesh(
      new PlaneGeometry(3.2, 3.2),
      new ShaderMaterial({
        uniforms,
        vertexShader: FLAME_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float level;
          varying vec2 vAt;
          void main() {
            float r = length(vAt) / 1.6;
            gl_FragColor = vec4(vec3(1.0, 0.5, 0.17) * (0.16 * pow(max(0.0, 1.0 - r), 3.0) + 0.3 * exp(-r * r * 60.0)) * level, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    halo.position.y = 0.28;
    const wick = new Mesh(new CylinderGeometry(0.012, 0.014, 0.12, 6), new MeshStandardMaterial({ color: 0x1a120c, roughness: 1 }));
    wick.position.y = 0.04;
    this.lamp = new PointLight(0xffa04d, light, reach, 2);
    this.lamp.position.y = 0.65;
    this.parts = [wick, flame, halo, this.lamp];
  }

  update(time: number, flash: number): void {
    const t = time + this.seed * 17;
    // slow drift, quick flutter, and now and then a draught
    const draught = Math.pow(0.5 + 0.5 * Math.sin(t * 0.41), 10);
    this.time.value = t;
    this.glow.value =
      0.92 + 0.07 * Math.sin(t * 2.3) * Math.sin(t * 1.1) + (0.05 + 0.13 * draught) * Math.sin(t * 11.7) * Math.sin(t * 7.3) + flash * 0.5;
    this.lamp.intensity = this.light * this.glow.value;
    this.lamp.position.x = Math.sin(t * 5.3) * 0.025;
  }

  dispose(): void {
    this.lamp.dispose();
  }
}

/** Candle wax: lit up from within around the flame, which burns at `flameY`. */
export function waxMaterial(flame: Flame, flameY: number): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: 0xe6cfa0, roughness: 0.55 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.flameGlow = flame.glow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWax;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWax = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWax;\nuniform float flameGlow;')
      .replace(
        '#include <emissivemap_fragment>',
        `float fromFlame = length( vWax - vec3( 0.0, ${flameY.toFixed(3)}, 0.0 ) );
        totalEmissiveRadiance += vec3( 1.0, 0.42, 0.11 ) * flameGlow * 0.8 * exp( -fromFlame * 5.2 );`,
      );
  };
  return material;
}

/** A candle in a glass; its flame flickers and lights the cloth around it. */
export function candle(at: Vec3, options: { glass?: ColorRepresentation; light?: number; scale?: number; seed?: number } = {}): Prop {
  const { glass = 0xffffff, light = 5, scale = 1, seed = 1 } = options;
  const object = new Group();
  object.position.set(...at);
  object.scale.setScalar(scale);
  const flame = new Flame(light, seed);
  const wall: [number, number][] = [[0, 0.015], [0.36, 0.015], [0.42, 0.06], [0.44, 0.3], [0.445, 0.7], [0.45, 0.98]];
  const back = new Mesh(turned(wall), glassMaterial(BackSide, glass));
  const front = new Mesh(turned(wall), glassMaterial(FrontSide, glass));
  const lip = new Mesh(new LatheGeometry(circle(0.437, 0.98, 0.014, 8), 40), glassMaterial(FrontSide, glass, 0.25));
  const wax = new Mesh(turned([[0, 0.09], [0.39, 0.1], [0.4, 0.45], [0.395, 0.53], [0.36, 0.545], [0.2, 0.5], [0.09, 0.485], [0, 0.5]]), waxMaterial(flame, 0.62));
  wax.castShadow = true;
  const fire = new Group();
  fire.position.y = 0.5;
  fire.add(...flame.parts);
  object.add(back, wax, fire, front, lip);
  back.renderOrder = -1;
  front.renderOrder = lip.renderOrder = 1;
  return {
    object,
    update: (time, flash) => flame.update(time, flash),
    dispose: () => {
      flame.dispose();
      disposeTree(object);
    },
  };
}

/** A tall candle in a brass chamberstick with a ring handle. */
export function chamberstick(at: Vec3, options: { light?: number; turn?: number; seed?: number } = {}): Prop {
  const { light = 5, turn = 0, seed = 1 } = options;
  const object = new Group();
  object.position.set(...at);
  object.rotation.y = turn;
  const flame = new Flame(light, seed);
  const brass = new MeshStandardMaterial({ color: 0xc8933a, roughness: 0.24, metalness: 1 });
  const dish = new Mesh(
    turned([[0, 0], [0.4, 0.0], [0.56, 0.03], [0.64, 0.13], [0.655, 0.16], [0.63, 0.15], [0.55, 0.06], [0.4, 0.02], [0, 0.02]], 48),
    brass,
  );
  const socket = new Mesh(turned([[0.2, 0.025], [0.1, 0.06], [0.08, 0.14], [0.13, 0.2], [0.14, 0.34], [0.17, 0.36], [0.17, 0.375], [0.1, 0.37]], 32), brass);
  const handle = new Mesh(new TorusGeometry(0.16, 0.026, 10, 28), brass);
  handle.position.set(0.79, 0.16, 0);
  // the candle has burnt down unevenly and run on one side
  const wax = new Mesh(turned([[0.12, 0.36], [0.115, 0.6], [0.118, 1.1], [0.112, 1.19], [0.09, 1.205], [0.05, 1.17], [0, 1.18]], 24), waxMaterial(flame, 1.3));
  const drip = new Mesh(turned([[0.0, 0.68], [0.04, 0.72], [0.026, 0.8], [0.034, 0.98], [0.03, 1.15], [0.0, 1.17]], 10), wax.material);
  drip.position.set(0.1, 0, 0.045);
  for (const mesh of [dish, socket, handle, wax]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  const fire = new Group();
  fire.position.y = 1.18;
  fire.add(...flame.parts);
  object.add(dish, socket, handle, wax, drip, fire);
  return {
    object,
    update: (time, flash) => flame.update(time, flash),
    dispose: () => {
      flame.dispose();
      disposeTree(object);
    },
  };
}

/** Old leather volumes, one on top of the other. */
export function books(at: Vec3, turn: number, tints: readonly ColorRepresentation[], scale = 1): Prop {
  const object = new Group();
  object.position.set(...at);
  object.scale.setScalar(scale);
  const random = seeded(31);
  const pages = new MeshStandardMaterial({ color: 0xcdb98e, roughness: 0.9 });
  const gold = new MeshStandardMaterial({ color: 0xc8933a, roughness: 0.35, metalness: 0.7 });
  let y = 0;
  tints.forEach((tint, i) => {
    const book = new Group();
    const w = between(random, 1.25, 1.5) * (1 - i * 0.07);
    const d = w * 1.36;
    const h = between(random, 0.24, 0.34);
    const leather = new MeshStandardMaterial({ color: tint, roughness: 0.48 });
    const cover = (cy: number) => {
      const mesh = new Mesh(new BoxGeometry(w, 0.035, d), leather);
      mesh.position.y = cy;
      return mesh;
    };
    const block = new Mesh(new BoxGeometry(w - 0.07, h - 0.06, d - 0.08), pages);
    block.position.set(0.02, h / 2, 0);
    // the rounded spine, with raised bands
    const spine = new Mesh(new CylinderGeometry(h / 2, h / 2, d, 20, 1, false, Math.PI, Math.PI), leather);
    spine.rotation.x = Math.PI / 2;
    spine.scale.x = 0.42;
    spine.position.set(-w / 2, h / 2, 0);
    book.add(cover(0.0175), cover(h - 0.0175), block, spine);
    for (const z of [-0.38, -0.3, 0.3, 0.38]) {
      const band = new Mesh(new CylinderGeometry(h / 2 + 0.008, h / 2 + 0.008, 0.02, 20, 1, false, Math.PI, Math.PI), gold);
      band.rotation.x = Math.PI / 2;
      band.scale.x = 0.43;
      band.position.set(-w / 2, h / 2, z * d);
      book.add(band);
    }
    book.position.y = y;
    book.rotation.y = turn + between(random, -0.35, 0.35) * i;
    y += h;
    object.add(book);
  });
  object.traverse((node) => {
    node.castShadow = true;
    node.receiveShadow = true;
  });
  return { object, dispose: () => disposeTree(object) };
}

/** An inkwell of dark glass with a brass collar, and a goose quill in it. */
export function inkwell(at: Vec3, turn: number): Prop {
  const object = new Group();
  object.position.set(...at);
  object.rotation.y = turn;
  const glass = new MeshStandardMaterial({ color: 0x0b1522, roughness: 0.08 });
  const well = new Mesh(turned([[0, 0.01], [0.36, 0.01], [0.41, 0.06], [0.4, 0.26], [0.3, 0.4], [0.17, 0.46], [0.15, 0.5]], 40), glass);
  const collar = new Mesh(turned([[0.15, 0.47], [0.19, 0.48], [0.19, 0.56], [0.16, 0.57], [0.12, 0.56], [0.11, 0.48], [0, 0.47]], 28), new MeshStandardMaterial({ color: 0xc8933a, roughness: 0.24, metalness: 1 }));
  const quill = new Mesh(quillGeometry(), new MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.75, side: DoubleSide }));
  quill.position.y = 0.42;
  quill.rotation.set(0.12, 0.6, -0.42);
  for (const mesh of [well, collar, quill]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
  }
  return { object, dispose: () => disposeTree(object) };
}

/** A feather, standing along +y: a bowed shaft with a vane on either side, split here and there. */
function quillGeometry(): BufferGeometry {
  const steps = 60;
  const length = 2.5;
  const position: number[] = [];
  const index: number[] = [];
  const random = seeded(12);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = t * length;
    const bow = 0.32 * t * t;
    const start = Math.max(0, (t - 0.24) / 0.76);
    const vane = Math.pow(start, 0.35) * Math.pow(1 - t, 0.45);
    const split = random() < 0.12 ? 0.75 : 1;
    const left = 0.014 + 0.2 * vane * split;
    const right = 0.014 + 0.12 * vane;
    // the vanes sweep up and lift a little on both sides of the shaft
    position.push(bow - left, y + left * 0.5, left * 0.35, bow, y, 0, bow + right, y + right * 0.5, right * 0.35);
    if (i > 0) {
      const p = i * 3;
      index.push(p - 3, p - 2, p, p, p - 2, p + 1, p - 2, p - 1, p + 1, p + 1, p - 1, p + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Espresso in a small white cup with a gold line, on its saucer, with a spoon. */
export function espresso(at: Vec3, turn: number, scale = 1): Prop {
  const object = new Group();
  object.position.set(...at);
  object.scale.setScalar(scale);
  object.rotation.y = turn;
  const porcelain = new MeshStandardMaterial({ color: 0xfaf4e8, roughness: 0.18 });
  // the line of gold runs around at a given radius and height
  porcelain.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vClay;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClay = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vClay;')
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        float gold = max( smoothstep( 0.012, 0.006, abs( vClay.y - 0.6 ) ), smoothstep( 0.02, 0.012, abs( length( vClay.xz ) - 0.86 ) ) );
        metalnessFactor = mix( metalnessFactor, 0.35, gold );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.7, 0.4, 0.1 ), gold );`,
      );
  };
  const saucer = new Mesh(
    turned([[0, 0.01], [0.4, 0.012], [0.7, 0.06], [0.93, 0.15], [0.945, 0.175], [0.92, 0.17], [0.7, 0.1], [0.4, 0.05], [0.34, 0.03], [0, 0.03]], 56),
    porcelain,
  );
  const cup = new Mesh(
    turned([[0, 0.075], [0.22, 0.075], [0.26, 0.1], [0.38, 0.24], [0.45, 0.45], [0.475, 0.66], [0.462, 0.672], [0.448, 0.66], [0.42, 0.44], [0.34, 0.24], [0.2, 0.16], [0, 0.15]], 44),
    porcelain,
  );
  const handle = new Mesh(
    new TubeGeometry(new CatmullRomCurve3([[0.42, 0.55], [0.6, 0.6], [0.69, 0.48], [0.6, 0.34], [0.37, 0.28]].map(([x, y]) => new Vector3(x, y, 0))), 24, 0.035, 8),
    porcelain,
  );
  const coffee = new Mesh(new LatheGeometry([new Vector2(0.437, 0.545), new Vector2(0.42, 0.535), new Vector2(0, 0.535)], 40), coffeeMaterial());
  const steel = new MeshStandardMaterial({ color: 0xcfc8bc, roughness: 0.2, metalness: 1 });
  const spoon = new Group();
  const bowl = new Mesh(new SphereGeometry(0.13, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), steel);
  bowl.scale.set(1.35, 0.45, 0.85);
  steel.side = DoubleSide;
  const stem = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(0.15, 0, 0), new Vector3(0.45, 0.055, 0), new Vector3(0.95, 0.03, 0)]), 16, 0.022, 6), steel);
  spoon.add(bowl, stem);
  spoon.position.set(-0.45, 0.17, 0.6);
  spoon.rotation.y = 0.25;
  for (const mesh of [saucer, cup, handle, bowl, stem]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  object.add(saucer, cup, handle, coffee, spoon);
  return { object, dispose: () => disposeTree(object) };
}

/** Coffee under its crema: hazel foam, darker towards the middle. */
function coffeeMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCup;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCup = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCup;')
      .replace(
        '#include <map_fragment>',
        `float ring = length( vCup ) / 0.43 + 0.08 * sin( atan( vCup.y, vCup.x ) * 3.0 + vCup.x * 14.0 );
        diffuseColor.rgb = mix( vec3( 0.13, 0.05, 0.02 ), vec3( 0.42, 0.2, 0.075 ), smoothstep( 0.25, 0.95, ring ) );`,
      );
  };
  return material;
}

/** Green and black olives in a glazed terracotta dish. */
export function olives(at: Vec3, scale = 1): Prop {
  const random = seeded(23);
  const object = new Group();
  object.position.set(...at);
  object.scale.setScalar(scale);
  const clay = new MeshStandardMaterial({ color: 0xa8502c, roughness: 0.32 });
  const dish = new Mesh(turned([[0, 0.01], [0.45, 0.03], [0.66, 0.16], [0.76, 0.35], [0.735, 0.375], [0.7, 0.36], [0.58, 0.2], [0.35, 0.1], [0, 0.09]], 44), clay);
  const count = 17;
  const fruit = new InstancedMesh(new SphereGeometry(0.13, 18, 14), new MeshStandardMaterial({ roughness: 0.16 }), count);
  const matrix = new Matrix4();
  const spin = new Quaternion();
  const axis = new Vector3();
  const colors = [0x6f7a22, 0x5c6a1c, 0x848a35, 0x2a1822, 0x3a2028];
  for (let i = 0; i < count; i++) {
    // a sunflower spiral, heaped in the middle
    const r = 0.5 * Math.sqrt((i + 0.4) / count);
    const a = i * 2.39996;
    axis.set(between(random, -1, 1), between(random, -0.4, 0.4), between(random, -1, 1)).normalize();
    spin.setFromAxisAngle(axis, between(random, 0, 3));
    matrix.compose(new Vector3(Math.cos(a) * r, 0.36 - r * 0.22 + between(random, 0, 0.03), Math.sin(a) * r), spin, new Vector3(1, 1.32, 1));
    fruit.setMatrixAt(i, matrix);
    fruit.setColorAt(i, new Color(colors[Math.floor(random() * colors.length)]));
  }
  for (const mesh of [dish, fruit]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
  }
  return { object, dispose: () => disposeTree(object) };
}
