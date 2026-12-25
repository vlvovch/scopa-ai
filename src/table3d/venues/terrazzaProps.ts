// On the table of the terrace, in focus: a brass lantern, a maiolica bowl of
// lemons, limoncello on a painted tile, a scallop shell. World units.

import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FrontSide,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  DoubleSide,
  Euler,
  Matrix4,
  Quaternion,
  type Material,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Flame, circle, disposeTree, drinkMaterial, glassMaterial, lightPatch, turned, waxMaterial } from './kit/props';
import { leafGeometry, lemonGeometry } from './kit/foliage';
import { shaderTexture } from './kit/shaderTexture';
import { between, seeded } from './kit/random';
import type { Prop } from './kit/VenueScene';

type Vec3 = readonly [number, number, number];

/** Casts and catches shadows, and joins `parent`. */
function solid(parent: Group, geometry: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** A copy of `geometry` moved to its place, so that the parts of one material can be merged into one mesh. */
function placed(geometry: BufferGeometry, at: Vec3, turn: Vec3 = [0, 0, 0], scale = 1): BufferGeometry {
  const rotation = new Quaternion().setFromEuler(new Euler(...turn, 'YXZ'));
  return geometry.clone().applyMatrix4(new Matrix4().compose(new Vector3(...at), rotation, new Vector3(scale, scale, scale)));
}

// ---------------------------------------------------------------------------
// Maiolica
// ---------------------------------------------------------------------------

/** Brushwork for painted pottery: every shape is a distance (negative inside), and paint pools at the edges. */
const BRUSH = /* glsl */ `
  const vec3 GLAZE = vec3(0.93, 0.87, 0.74), COBALT = vec3(0.012, 0.055, 0.34), SKYBLUE = vec3(0.09, 0.3, 0.62);
  const vec3 LEMON = vec3(0.92, 0.55, 0.02), OCHRE = vec3(0.62, 0.25, 0.012), LEAF = vec3(0.05, 0.24, 0.07);
  mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
  /** Pointed oval along x, from -len to len. */
  float oval(vec2 p, float len, float half_) {
    p = abs(p);
    float k = (len * len - half_ * half_) / (2.0 * half_);
    return length(p + vec2(0.0, k)) - (half_ + k);
  }
  void paint(inout vec3 c, float d, vec3 color, float body) {
    float inside = smoothstep(0.004, -0.004, d);
    float pool = smoothstep(-0.03, 0.0, d);
    c = mix(c, color, inside * mix(body, 1.0, pool));
  }
  void line(inout vec3 c, float d, float width, vec3 color) {
    c = mix(c, color, smoothstep(width + 0.004, width - 0.004, abs(d)) * 0.92);
  }
  void leafAt(inout vec3 c, vec2 p, float len) {
    float d = oval(p, len, len * 0.36);
    paint(c, d, LEAF, 0.72);
    line(c, d, 0.006, COBALT * 0.7);
    if (abs(p.x) < len * 0.8) line(c, p.y, 0.004, vec3(0.35, 0.5, 0.1));
  }
  void lemonAt(inout vec3 c, vec2 p, float size) {
    vec2 q = p / size;
    // an ellipse with a nipple at either end
    float d = (length(q * vec2(0.78, 1.12)) - 1.0) * size;
    d = min(d, oval(p, size * 1.62, size * 0.52));
    paint(c, d, LEMON, 0.9);
    // the shaded side, in ochre
    float shade = smoothstep(0.1, 0.95, dot(q, normalize(vec2(0.45, -1.0)))) * smoothstep(0.004, -0.004, d);
    c = mix(c, OCHRE, shade * 0.62);
    line(c, d, 0.007, OCHRE * 0.55);
  }`;

const BOWL: readonly (readonly [number, number])[] = [
  [0, 0.1], [0.24, 0.105], [0.45, 0.18], [0.63, 0.34], [0.71, 0.47], [0.735, 0.49], [0.765, 0.47], [0.71, 0.32], [0.58, 0.15], [0.42, 0.06], [0.41, 0.0], [0.36, 0.0], [0, 0.02],
];

/**
 * A bowl, from the middle of its inside over the rim to the foot. v runs evenly along the outline (1 in the
 * middle of the inside), so that it can be painted; also gives the outline's length.
 */
function pottery(outline: readonly (readonly [number, number])[], segments: number, steps: number): { geometry: BufferGeometry; length: number } {
  const curve = new CatmullRomCurve3(outline.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
  curve.arcLengthDivisions = 400;
  const points = curve.getSpacedPoints(steps).map((p) => new Vector2(Math.max(0, p.x), p.y));
  // a lathe's faces look outwards when its outline runs upwards on the outside: start at the foot
  return { geometry: new LatheGeometry(points.reverse(), segments), length: curve.getLength() };
}

function bowlPaint(renderer: WebGLRenderer, length: number): Texture {
  return shaderTexture(renderer, {
    width: 2048,
    height: 1024,
    glsl: /* glsl */ `${BRUSH}
      vec4 texel(vec2 uv) {
        // s: distance along the outline from the middle of the inside; the rim is at RIM
        const float LENGTH = ${length.toFixed(4)}, RIM = 0.985;
        float s = (1.0 - uv.y) * LENGTH;
        float wobble = 0.012 * (fbm(vec2(uv.x * 9.0, s * 4.0), vec2(9.0, 64.0), 3) - 0.5);
        vec3 c = GLAZE * (0.93 + 0.1 * fbm(uv * vec2(12.0, 6.0), vec2(12.0, 6.0), 3));
        float t = s + wobble;
        if (s < RIM) {
          // inside: a scalloped blue border, a line of yellow, a wreath
          float a = uv.x * 18.0;
          float arch = abs(fract(a) - 0.5) * 2.0;
          float edge = RIM - 0.2 + 0.075 * arch * arch;
          float d = edge - t;
          c = mix(c, mix(SKYBLUE, COBALT, smoothstep(0.02, 0.15, t - edge)), smoothstep(0.004, -0.004, d) * 0.9);
          line(c, d, 0.007, COBALT);
          line(c, t - (RIM - 0.26), 0.014, LEMON);
          line(c, t - (RIM - 0.3), 0.005, COBALT);
          vec2 p = vec2((fract(uv.x * 14.0) - 0.5) * 0.24, t - 0.56);
          leafAt(c, turn(0.7) * p, 0.1);
        } else {
          // outside: lemons among leaves between bands of cobalt and yellow
          line(c, t - (RIM + 0.075), 0.034, COBALT);
          line(c, t - (RIM + 0.145), 0.012, LEMON);
          float n = 7.0;
          vec2 p = vec2((fract(uv.x * n) - 0.5) * 0.58, t - (RIM + 0.3));
          leafAt(c, turn(0.45) * (p - vec2(-0.16, 0.035)), 0.115);
          leafAt(c, turn(-0.55) * (p - vec2(0.17, 0.03)), 0.115);
          lemonAt(c, turn(0.25) * p, 0.088);
          vec2 q = vec2((fract(uv.x * n + 0.5) - 0.5) * 0.58, p.y);
          for (int i = -1; i <= 1; i++) paint(c, length(q - vec2(float(i) * 0.045, abs(float(i)) * -0.03 - 0.055)) - 0.017, COBALT, 0.9);
          line(c, t - (RIM + 0.47), 0.012, LEMON);
          line(c, t - (RIM + 0.53), 0.026, COBALT);
        }
        // the rim itself is brushed with blue
        c = mix(c, COBALT, smoothstep(0.035, 0.02, abs(t - RIM)) * 0.9);
        return vec4(c, 1.0);
      }`,
  });
}

/** Waxy, dimpled peel, greener towards the ends. */
function rindMaterial(renderer: WebGLRenderer): MeshStandardMaterial {
  const map = shaderTexture(renderer, {
    width: 512,
    height: 512,
    glsl: /* glsl */ `
      vec4 texel(vec2 uv) {
        float blotch = fbm(uv * 5.0, vec2(5.0), 4), pore = noise(uv * vec2(70.0, 90.0), vec2(70.0, 90.0));
        vec3 c = mix(vec3(0.86, 0.5, 0.012), vec3(0.95, 0.68, 0.045), blotch);
        c = mix(c, vec3(0.42, 0.45, 0.03), smoothstep(0.17, 0.0, min(uv.y, (1.0 - uv.y) * 1.3)) * 0.6);
        return vec4(c * (0.88 + 0.16 * smoothstep(0.1, 0.5, pore)), 1.0);
      }`,
  });
  const normalMap = shaderTexture(renderer, {
    width: 512,
    height: 512,
    kind: 'normal',
    strength: 1.3,
    glsl: 'float height(vec2 uv) { return 0.55 * smoothstep(0.15, 0.6, noise(uv * vec2(70.0, 90.0), vec2(70.0, 90.0))) + 1.4 * fbm(uv * 9.0, vec2(9.0), 2); }',
  });
  return new MeshStandardMaterial({ map, normalMap, roughness: 0.4 });
}

/** A painted bowl heaped with lemons; the one on top still has its twig. */
export function lemonBowl(renderer: WebGLRenderer, at: Vec3, turnY: number): Prop {
  const random = seeded(4);
  const object = new Group();
  object.position.set(...at);
  object.rotation.y = turnY;
  const { geometry, length } = pottery(BOWL, 64, 72);
  const paint = bowlPaint(renderer, length);
  solid(object, geometry, new MeshStandardMaterial({ map: paint, roughness: 0.17 }));

  const shape = lemonGeometry(28, 3);
  shape.translate(0, 0.65, 0);
  // where each lemon lies, which way it points, how it leans
  const heap: readonly (readonly [number, number, number, number, number])[] = [
    [-0.33, 0.35, 0.12, 0.5, 0.1], [0.3, 0.35, 0.2, 2.1, -0.12], [0.02, 0.35, -0.36, 1.45, 0.08], [-0.04, 0.37, 0.4, 1.7, 0.1], [0.05, 0.64, 0.02, 0.75, 0.16],
  ];
  const lemons = heap.map(([x, y, z, yaw, lean]) => placed(shape, [x, y, z], [0, yaw, Math.PI / 2 + lean], between(random, 0.47, 0.52)));
  solid(object, mergeGeometries(lemons), rindMaterial(renderer));

  const green = new MeshStandardMaterial({ color: 0x3f7030, roughness: 0.38, vertexColors: true, side: DoubleSide });
  const leaf = leafGeometry({ half: 0.24, droop: 0.28, fold: 0.3, steps: 14, rows: 3, wave: 0.12 });
  const blades = ([[-0.5, 0.25, 0.62], [0.75, 0.1, 0.52], [2.3, 0.3, 0.44]] as const).map(([yaw, lift, size]) => placed(leaf, [0.29, 0.78, -0.18], [0, yaw, lift], size));
  solid(object, mergeGeometries(blades), green);
  solid(object, new TubeGeometry(new CatmullRomCurve3([new Vector3(0.24, 0.7, -0.14), new Vector3(0.3, 0.79, -0.19), new Vector3(0.36, 0.92, -0.22)]), 8, 0.02, 7), new MeshStandardMaterial({ color: 0x5c5a2c, roughness: 0.8 }));
  return { object, dispose: () => disposeWithMaps(object) };
}

/** The painted tiles of this coast: a star of leaves, quarter flowers in the corners that complete each other tile by tile. */
function tilePaint(renderer: WebGLRenderer): Texture {
  return shaderTexture(renderer, {
    width: 512,
    height: 512,
    repeat: false,
    glsl: /* glsl */ `${BRUSH}
      vec4 texel(vec2 uv) {
        vec2 p = (uv - 0.5) * (1.0 + 0.012 * (fbm(uv * 6.0, vec2(6.0), 2) - 0.5));
        vec3 c = GLAZE * (0.93 + 0.1 * fbm(uv * 6.0, vec2(6.0), 3));
        // a double line around the edge, then the corners: a quarter ring of cobalt around a quarter sun
        vec2 k = 0.5 - abs(p);
        float rim = min(k.x, k.y);
        line(c, rim - 0.03, 0.014, COBALT);
        line(c, rim - 0.058, 0.005, LEMON * 0.9);
        float corner = length(k), around = atan(k.y, k.x);
        paint(c, corner - 0.2, SKYBLUE, 0.75);
        line(c, corner - 0.205, 0.014, COBALT);
        paint(c, corner - 0.1 - 0.025 * cos(around * 12.0), LEMON, 0.9);
        line(c, corner - 0.1 - 0.025 * cos(around * 12.0), 0.007, OCHRE);
        // the middle: eight petals, blue on the axes and green between them, around a yellow heart
        float a = atan(p.y, p.x), eighth = 0.785398;
        float slot = floor(a / eighth + 0.5);
        vec2 q = turn(-slot * eighth) * p;
        bool axis = mod(slot, 2.0) < 0.5;
        float d = oval(q - vec2(axis ? 0.265 : 0.23, 0.0), axis ? 0.175 : 0.15, axis ? 0.075 : 0.055);
        paint(c, d, axis ? COBALT : LEAF, 0.72);
        line(c, d, 0.006, COBALT * 0.6);
        if (axis) line(c, q.y, 0.006, GLAZE);
        // three dots between the petals
        vec2 s = turn(-(floor(a / eighth) + 0.5) * eighth) * p;
        for (int i = 0; i < 3; i++) paint(c, length(s - vec2(0.3 + 0.045 * float(i), 0.0)) - 0.013, i == 1 ? LEMON : COBALT, 0.9);
        paint(c, length(p) - 0.075, LEMON, 0.92);
        line(c, length(p) - 0.075, 0.009, OCHRE);
        return vec4(c, 1.0);
      }`,
  });
}

// ---------------------------------------------------------------------------
// Limoncello
// ---------------------------------------------------------------------------

/** A slice of lemon: pith and segments, standing on the rim of a glass. */
function sliceMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSlice;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlice = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSlice;')
      .replace(
        '#include <map_fragment>',
        `float r = length( vSlice ) / 0.24;
        float wedge = abs( fract( atan( vSlice.y, vSlice.x ) / 6.28318 * 9.0 ) - 0.5 ) * 2.0;
        float pulp = smoothstep( 0.8, 0.76, r ) * smoothstep( 0.05, 0.12, r ) * smoothstep( 1.0, 0.86, wedge + 0.03 / max( r, 0.05 ) );
        vec3 flesh = mix( vec3( 0.98, 0.78, 0.12 ), vec3( 0.95, 0.6, 0.02 ), smoothstep( 0.2, 0.8, r ) * ( 0.6 + 0.4 * wedge ) );
        diffuseColor.rgb = mix( vec3( 0.97, 0.92, 0.7 ), flesh, pulp );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.95, 0.62, 0.01 ), smoothstep( 0.92, 0.95, r ) );
        // light falls through it
        totalEmissiveRadiance += diffuseColor.rgb * 0.3;`,
      );
  };
  return material;
}

/** The glass comes from the freezer: a white bloom on its lower part, thinning out towards the rim. */
function frosted(wall: BufferGeometry): BufferGeometry {
  const geometry = wall.clone();
  const position = geometry.getAttribute('position');
  const color = new Float32Array(position.count * 4).fill(1);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    color[i * 4 + 3] = 0.03 + 0.13 * MathUtils.smoothstep(y, 0, 0.12) * (1 - MathUtils.smoothstep(y, 0.35, 0.8));
  }
  geometry.setAttribute('color', new Float32BufferAttribute(color, 4));
  return geometry;
}

/** A small glass of limoncello with a slice of lemon on its rim, on a painted tile. `lampFrom` as for wineGlass. */
export function limoncello(renderer: WebGLRenderer, at: Vec3, turnY: number, lampFrom: readonly [number, number]): Prop {
  const object = new Group();
  object.position.set(...at);

  const half = 0.52;
  const thick = 0.075;
  const outline = new Shape();
  const r = 0.035;
  outline.moveTo(-half + r, -half).lineTo(half - r, -half);
  outline.quadraticCurveTo(half, -half, half, -half + r).lineTo(half, half - r);
  outline.quadraticCurveTo(half, half, half - r, half).lineTo(-half + r, half);
  outline.quadraticCurveTo(-half, half, -half, half - r).lineTo(-half, -half + r);
  outline.quadraticCurveTo(-half, -half, -half + r, -half);
  const slab = new ExtrudeGeometry(outline, { depth: thick - 0.02, bevelThickness: 0.01, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 3, curveSegments: 4 });
  const uv = slab.getAttribute('uv');
  const position = slab.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / (2 * half) + 0.5, position.getY(i) / (2 * half) + 0.5);
  slab.rotateX(-Math.PI / 2).translate(0, 0.01, 0);
  // the painted face, then the bare clay of the sides
  const tile = new Mesh(slab, [new MeshStandardMaterial({ map: tilePaint(renderer), roughness: 0.2 }), new MeshStandardMaterial({ color: 0xc98a5c, roughness: 0.8 })]);
  tile.castShadow = true;
  tile.receiveShadow = true;
  tile.rotation.y = turnY;
  object.add(tile);

  const glass = new Group();
  glass.position.set(-0.06, thick, -0.05);
  object.add(glass);
  const outside = turned([[0, 0.005], [0.17, 0.005], [0.2, 0.03], [0.205, 0.1], [0.245, 0.3], [0.272, 0.52], [0.285, 0.7], [0.31, 0.86]], 44);
  const inside = turned([[0.296, 0.86], [0.27, 0.7], [0.256, 0.52], [0.228, 0.3], [0.185, 0.125], [0, 0.11]], 44);
  const level = 0.61;
  const drink = turned([[0, 0.112], [0.18, 0.125], [0.226, 0.3], [0.254, 0.52], [0.262, level]], 44);
  const juice = drinkMaterial(0xe8b810, 0x4a3c04);
  const parts: [BufferGeometry, Material][] = [
    [outside, glassMaterial(BackSide, 0xffffff, 0.14)],
    [inside, glassMaterial(FrontSide)],
    [drink, juice],
    // the surface climbs a little at the glass
    [turned([[0.262, level], [0.248, level - 0.012], [0.21, level - 0.016], [0, level - 0.016]], 44, 3), juice],
    [outside.clone(), glassMaterial(FrontSide, 0xffffff, 0.08)],
    [frosted(outside), new MeshStandardMaterial({ color: 0xf6f8ff, roughness: 0.5, vertexColors: true, transparent: true, depthWrite: false })],
    [new LatheGeometry(circle(0.303, 0.86, 0.009, 8), 44), glassMaterial(FrontSide, 0xffffff, 0.35)],
  ];
  parts.forEach(([geometry, material], i) => {
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = i;
    mesh.castShadow = geometry === drink;
    glass.add(mesh);
  });
  const slice = solid(glass, new CylinderGeometry(0.24, 0.24, 0.04, 36), sliceMaterial());
  slice.position.set(0.17, 0.95, 0.24);
  slice.rotation.set(Math.PI / 2 - 0.3, 0.5, 0, 'YXZ');

  const [lx, lz] = lampFrom;
  const away = Math.hypot(lx, lz);
  const patch = lightPatch(0xffb818, 0.3, 0.6, 0.8);
  patch.position.set((-lx / away) * 0.4, thick + 0.004, (-lz / away) * 0.4);
  patch.rotation.z = Math.atan2(-lx, lz) + Math.PI;
  object.add(patch);
  return { object, dispose: () => disposeWithMaps(object) };
}

// ---------------------------------------------------------------------------
// Lantern
// ---------------------------------------------------------------------------

/** A square brass lantern with a candle in it. */
export function lantern(at: Vec3, options: { turn?: number; light?: number; seed?: number } = {}): Prop {
  const { turn = 0, light = 6, seed = 1 } = options;
  const object = new Group();
  object.position.set(...at);
  object.rotation.y = turn;
  const flame = new Flame(light, seed);
  // rough enough that its flat sides do not mirror the lamp over the table all at once
  const brass = new MeshStandardMaterial({ color: 0x9c6f34, roughness: 0.5, metalness: 1 });
  const half = 0.43;
  const floor = 0.14;
  const top = 1.5;

  /** A square moulding: a lathe with four sides, turned to stand parallel to the panes. `r` is half its width. */
  const square = (outline: readonly (readonly [number, number])[]) => {
    const geometry = new LatheGeometry(outline.map(([x, y]) => new Vector2(x * Math.SQRT2, y)), 4, Math.PI / 4).toNonIndexed();
    geometry.computeVertexNormals();
    // merging wants an index on every part
    return geometry.setIndex(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i));
  };
  const metal: BufferGeometry[] = [];
  metal.push(square([[0, 0.05], [half + 0.1, 0.05], [half + 0.12, 0.07], [half + 0.12, 0.1], [half + 0.05, 0.125], [half + 0.04, floor], [0, floor]]));
  metal.push(square([[half - 0.05, top - 0.02], [half + 0.04, top - 0.02], [half + 0.06, top + 0.02], [half + 0.15, top + 0.05], [half + 0.15, top + 0.075], [half - 0.02, top + 0.16], [half - 0.16, top + 0.29], [0.17, top + 0.36], [0.16, top + 0.4]]));
  // the chimney and its cap, round, with the ring to carry it by
  metal.push(turned([[0.14, top + 0.34], [0.14, top + 0.47], [0.21, top + 0.49], [0.215, top + 0.505], [0.12, top + 0.57], [0.04, top + 0.61], [0.035, top + 0.65], [0, top + 0.66]], 28));
  metal.push(placed(new TorusGeometry(0.2, 0.021, 10, 36), [0, top + 0.82, 0], [0.32, 0.5, 0]));
  const pane = new PlaneGeometry(2 * half - 0.05, top - floor);
  const panes: BufferGeometry[] = [];
  const posts = new BoxGeometry(0.055, top - floor, 0.055);
  const bars = new BoxGeometry(2 * half, 0.022, 0.03);
  const foot = new SphereGeometry(0.06, 16, 12);
  for (const [i, [sx, sz]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) {
    const a = (i * Math.PI) / 2;
    metal.push(placed(posts, [sx * half, (floor + top) / 2, sz * half]), placed(foot, [sx * half, 0.045, sz * half]));
    for (const y of [floor + 0.2, top - 0.2]) metal.push(placed(bars, [Math.sin(a) * half, y, Math.cos(a) * half], [0, a, 0]));
    panes.push(placed(pane, [Math.sin(a) * half, (floor + top) / 2, Math.cos(a) * half], [0, a, 0]));
  }
  solid(object, mergeGeometries(metal), brass);
  const windows = new Mesh(mergeGeometries(panes), glassMaterial(DoubleSide, 0xfff2d8, 0.04));
  windows.renderOrder = 2;
  object.add(windows);
  const wax = solid(object, turned([[0.205, floor], [0.195, 0.4], [0.2, 0.62], [0.185, 0.665], [0.12, 0.65], [0.05, 0.61], [0, 0.62]], 32), waxMaterial(flame, 0.8));
  wax.receiveShadow = false;
  const fire = new Group();
  fire.position.y = 0.62;
  fire.add(...flame.parts);
  object.add(fire);
  return {
    object,
    update: (time, flash) => flame.update(time, flash),
    dispose: () => {
      flame.dispose();
      disposeTree(object);
    },
  };
}

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

/** A scallop shell lying on its flat side: a ribbed fan, banded in rose and cream. */
export function scallop(at: Vec3, turnY: number, size: number): Prop {
  const across = 96;
  const along = 22;
  const ribs = 11;
  const spread = 1.28;
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= across; i++) {
    const f = (i / across) * 2 - 1;
    const a = f * spread;
    for (let j = 0; j <= along; j++) {
      const t = j / along;
      const rib = Math.cos(f * ribs * Math.PI);
      const reach = (0.78 + 0.2 * Math.cos(a * 1.1)) * (1 + 0.022 * rib * t);
      const r = t * reach;
      // domed across and along, with ribs that grow out of the hinge
      const dome = 0.36 * Math.pow(Math.max(0, 1 - f * f), 0.55) * Math.sin(Math.PI * Math.pow(t, 0.62) * 0.96 + 0.04);
      position.push(Math.sin(a) * r, 0.012 + dome + 0.021 * rib * Math.min(1, t * 2.2), -Math.cos(a) * r);
      const band = 0.5 + 0.5 * Math.sin(t * 21 + 0.4 * rib);
      const rose = 0.25 + 0.55 * band * t + 0.12 * (1 - rib);
      color.push(1 - 0.08 * rose, 0.86 - 0.42 * rose, 0.72 - 0.42 * rose);
      if (i > 0 && j > 0) {
        const p = i * (along + 1) + j;
        const left = p - along - 1;
        index.push(left - 1, left, p - 1, p - 1, left, p);
      }
    }
  }
  const fan = new BufferGeometry();
  fan.setAttribute('position', new Float32BufferAttribute(position, 3));
  fan.setAttribute('color', new Float32BufferAttribute(color, 3));
  fan.setIndex(index);
  fan.computeVertexNormals();
  const object = new Group();
  object.position.set(...at);
  object.rotation.y = turnY;
  object.scale.setScalar(size);
  const nacre = new MeshStandardMaterial({ color: 0xfff4ea, vertexColors: true, roughness: 0.4, side: DoubleSide });
  solid(object, fan, nacre);
  // the two ears at the hinge
  const ears = new Shape();
  ears.moveTo(-0.3, 0.1).lineTo(-0.2, -0.03).lineTo(0.2, -0.03).lineTo(0.3, 0.1).lineTo(0, 0.2).closePath();
  const hinge = new ExtrudeGeometry(ears, { depth: 0.035, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
  hinge.rotateX(-Math.PI / 2).translate(0, 0.012, 0);
  solid(object, hinge, new MeshStandardMaterial({ color: 0xf2cdb4, roughness: 0.45 }));
  return { object, dispose: () => disposeTree(object) };
}

/** As disposeTree, and the painted textures too. */
function disposeWithMaps(root: Group): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (const material of [node.material].flat()) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      material.map?.dispose();
      material.normalMap?.dispose();
      material.dispose();
    }
  });
  root.traverse((node) => {
    if (node instanceof Mesh) node.geometry.dispose();
  });
  root.removeFromParent();
}
