// What stands on the table in the piazza: a spritz, a paper lantern, peanuts
// in a striped bag, a cup of gelato, a carnival mask, a little confetti.
// World units (1 is about 7 cm at the table).

import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FrontSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type ColorRepresentation,
  type IUniform,
  type MeshStandardMaterialParameters,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLAME_VERTEX, circle, disposeTree, drinkMaterial, glassMaterial, lightPatch, turned } from './kit/props';
import { between, pick, seeded, type Random } from './kit/random';
import type { Prop } from './kit/VenueScene';

type Vec3 = readonly [number, number, number];

const PARTY = [0xe2483c, 0xf4b63c, 0x36a896, 0x4a84d8, 0xf080a0, 0xa06ad0];

/** GLSL vec3 of a colour, in the renderer's linear space. */
const glsl = (color: ColorRepresentation): string => `vec3(${new Color(color).toArray().map((v) => v.toFixed(4)).join(', ')})`;

/**
 * A material painted by a few lines of GLSL: they change `paint` (the colour)
 * and may add to `glow`, knowing `at` (position in the part) and `st` (its uv).
 */
function painted(code: string, parameters: MeshStandardMaterialParameters, uniforms: Record<string, IUniform> = {}): MeshStandardMaterial {
  const material = new MeshStandardMaterial(parameters);
  const declared = Object.keys(uniforms).map((name) => `uniform float ${name};`).join(' ');
  material.customProgramCacheKey = () => code;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec2 vPrint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vPrint = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSpot; varying vec2 vPrint; ${declared}\nvec3 paintGlow;`)
      .replace(
        '#include <map_fragment>',
        `vec3 at = vSpot; vec2 st = vPrint; vec3 paint = diffuseColor.rgb; vec3 glow = vec3( 0.0 );
        ${code}
        diffuseColor.rgb = paint; paintGlow = glow;`,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += paintGlow;');
  };
  return material;
}

function group(at: Vec3, turn = 0, scale = 1): Group {
  const object = new Group();
  object.position.set(...at);
  object.rotation.y = turn;
  object.scale.setScalar(scale);
  return object;
}

/** Several parts of one material as a single geometry. */
function joined(parts: BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

function solid(object: Group, ...meshes: Mesh[]): void {
  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
  }
}

/** Smooth bumps, about -1..1, for things that no machine has made. */
const lumps = (x: number, y: number, z: number): number =>
  (Math.sin(x * 1.7 + 1.3 * Math.sin(y * 1.1 + z)) + Math.sin(y * 2.1 + 1.1 * Math.sin(z * 1.4 + x * 0.7)) + Math.sin(z * 1.9 + 1.2 * Math.sin(x * 1.3 + y))) / 3;

// ---------------------------------------------------------------------------

/** A spritz: orange, cold, with ice, a wheel of orange and a paper straw. */
export function spritz(at: Vec3, lampFrom: readonly [number, number]): Prop {
  const object = group(at);
  const outside = turned(
    [[0, 0.02], [0.3, 0.02], [0.46, 0.025], [0.48, 0.045], [0.3, 0.075], [0.1, 0.12], [0.055, 0.22], [0.05, 0.52], [0.075, 0.7], [0.2, 0.8], [0.48, 0.98], [0.65, 1.3], [0.67, 1.6], [0.62, 1.95], [0.565, 2.2]],
    44,
  );
  const inside = turned([[0.55, 2.2], [0.605, 1.95], [0.655, 1.6], [0.635, 1.31], [0.46, 1.01], [0.18, 0.85], [0, 0.83]], 44);
  const back = new Mesh(outside, glassMaterial(BackSide));
  const front = new Mesh(outside.clone(), glassMaterial(FrontSide));
  const inner = new Mesh(inside, glassMaterial(FrontSide));
  const rim = new Mesh(new LatheGeometry(circle(0.5575, 2.2, 0.0085, 8), 44), glassMaterial(FrontSide, 0xffffff, 0.25));
  const level = 1.78;
  const liquid = drinkMaterial(0xd2430a, 0xff8a1e);
  liquid.emissive.set(0x8a2602);
  liquid.emissiveIntensity = 0.35;
  const drink = new Mesh(turned([[0, 0.85], [0.17, 0.865], [0.45, 1.025], [0.622, 1.32], [0.642, 1.6], [0.63, level]], 44), liquid);
  const surface = new Mesh(turned([[0.63, level], [0.61, level - 0.012], [0.5, level - 0.018], [0, level - 0.018]], 44, 3), liquid);
  drink.castShadow = true;

  const ice = new MeshStandardMaterial({ color: 0xffd2a0, roughness: 0.08, transparent: true, opacity: 0.72, envMapIntensity: 1.6 });
  const cubes = new Mesh(
    joined([[-0.2, 0.02, 0.18, 0.4], [0.22, 0.05, 0.12, 1.2], [-0.02, 0, -0.26, 2.2]].map(([x, y, z, turn]) => {
      const cube = new RoundedBoxGeometry(0.4, 0.4, 0.4, 3, 0.07);
      cube.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0.35 * Math.sin(turn * 3), turn, 0.3 * Math.cos(turn * 5))));
      return cube.translate(x, level + y - 0.06, z);
    })),
    ice,
  );

  // the orange: peel, pith, and nine segments with their membranes
  const wheel = new Mesh(
    new CylinderGeometry(0.4, 0.4, 0.075, 48).rotateX(Math.PI / 2),
    painted(
      /* glsl */ `
      float r = length(at.xy) / 0.4, a = atan(at.y, at.x) / 6.2832 * 9.0;
      float membrane = smoothstep(0.03, 0.09, abs(fract(a) - 0.5) * r * 0.9);
      float flesh = smoothstep(0.86, 0.8, r) * smoothstep(0.05, 0.12, r) * smoothstep(0.02, 0.07, (0.5 - abs(fract(a) - 0.5)) * r);
      vec3 pulp = mix(${glsl(0xf57a10)}, ${glsl(0xffa838)}, 0.5 + 0.5 * sin(r * 34.0 + a * 9.0) * membrane);
      paint = mix(${glsl(0xffe6b8)}, pulp, flesh);
      paint = mix(paint, ${glsl(0xf07808)}, smoothstep(0.92, 0.95, r));
      glow = paint * 0.1;`,
      { roughness: 0.32 },
    ),
  );
  wheel.position.set(0.52, 2.3, 0.2);
  wheel.rotation.set(-0.12, 0.42, 0.25);
  const straw = new Mesh(
    new CylinderGeometry(0.042, 0.042, 2.1, 14, 1, true),
    painted(`paint = mix(${glsl(0xf6ecd8)}, ${glsl(0xd03a30)}, smoothstep(0.47, 0.5, abs(fract(st.y * 9.0 + st.x) - 0.5) * 2.0));`, { roughness: 0.7, side: DoubleSide }),
  );
  straw.position.set(-0.3, 1.98, -0.1);
  straw.rotation.set(-0.1, 0, 0.32);
  wheel.castShadow = straw.castShadow = true;

  [back, inner, drink, surface, straw, cubes, front, rim, wheel].forEach((mesh, i) => {
    mesh.renderOrder = i;
    object.add(mesh);
  });
  const patch = lightPatch(0xff7a1a, 0.26, 0.95, 1.3);
  const [lx, lz] = lampFrom;
  const length = Math.hypot(lx, lz);
  patch.position.x = (-lx / length) * 0.72;
  patch.position.z = (-lz / length) * 0.72;
  patch.rotation.z = Math.atan2(-lx, lz) + Math.PI;
  object.add(patch);
  return { object, dispose: () => disposeTree(object) };
}

/** A paper lantern with a tealight in it, red and cream like the awnings. */
export function paperLantern(at: Vec3, options: { light?: number; scale?: number } = {}): Prop {
  const { light = 5, scale = 1 } = options;
  const object = group(at, 0, scale);
  const radius = 0.62;
  const ribs = 9;
  const bottom = 0.1;
  const height = 1.05;
  const profile: Vector2[] = [];
  const steps = ribs * 6;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const belly = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 2.4)));
    // the paper is drawn in between the hoops
    const hoop = Math.abs(Math.sin(t * ribs * Math.PI));
    profile.push(new Vector2((0.3 + (radius - 0.3) * belly) * (1 + 0.035 * hoop), bottom + t * height));
  }
  const level = { value: 1 };
  const shell = new Mesh(
    new LatheGeometry(profile, 56),
    painted(
      /* glsl */ `
      float gore = fract(st.x * 8.0);
      paint = mix(${glsl(0xd8362a)}, ${glsl(0xf8e2ba)}, smoothstep(0.48, 0.52, abs(gore - 0.5) * 2.0));
      float inside = exp(-2.6 * pow(length(at - vec3(0.0, 0.42, 0.0)) - 0.3, 2.0) * 3.0);
      float hoop = 0.72 + 0.28 * abs(sin((at.y - ${bottom.toFixed(2)}) / ${height.toFixed(2)} * ${ribs}.0 * 3.14159));
      glow = paint * vec3(1.0, 0.62, 0.3) * hoop * (0.25 + 1.05 * inside) * level;`,
      { roughness: 0.85, side: DoubleSide },
      { level },
    ),
  );
  const wood = new MeshStandardMaterial({ color: 0x4a2a1a, roughness: 0.5 });
  const foot = new Mesh(turned([[0, 0.12], [0.3, 0.12], [0.33, 0.1], [0.34, 0.03], [0.32, 0], [0, 0]], 36), wood);
  const top = new Mesh(new LatheGeometry(circle(0.305, bottom + height, 0.032, 10), 40), wood);
  const handle = new Mesh(
    new TubeGeometry(new CatmullRomCurve3([[-0.3, 1.16], [-0.27, 1.5], [0, 1.66], [0.27, 1.5], [0.3, 1.16]].map(([x, y]) => new Vector3(x, y, 0))), 28, 0.016, 8),
    new MeshStandardMaterial({ color: 0xc8933a, roughness: 0.3, metalness: 1 }),
  );
  handle.rotation.y = 0.5;
  solid(object, foot, top, handle, shell);
  // the light comes out of the paper, not from a point behind it: no shadow of its own on the cloth
  shell.castShadow = false;
  const halo = new Mesh(
    new PlaneGeometry(3.4, 3.4),
    new ShaderMaterial({
      uniforms: { level },
      vertexShader: FLAME_VERTEX,
      fragmentShader: /* glsl */ `
        uniform float level;
        varying vec2 vAt;
        void main() {
          float r = length(vAt) / 1.7;
          gl_FragColor = vec4(vec3(1.0, 0.42, 0.16) * 0.15 * pow(max(0.0, 1.0 - r), 2.4) * level, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  halo.position.y = 0.62;
  const lamp = new PointLight(0xff9a55, light, 7, 2);
  lamp.position.y = 0.75;
  object.add(halo, lamp);
  return {
    object,
    update(time, flash) {
      level.value = 0.94 + 0.05 * Math.sin(time * 2.1) * Math.sin(time * 0.9) + 0.04 * Math.sin(time * 9.7) * Math.sin(time * 6.1) + flash * 0.5;
      lamp.intensity = light * level.value;
    },
    dispose() {
      lamp.dispose();
      disposeTree(object);
    },
  };
}

/** Roasted peanuts in a paper bag, a few of them already out on the table. */
export function peanuts(at: Vec3, turn: number, scale = 1): Prop {
  const random = seeded(47);
  const object = group(at, turn, scale);
  const bag = new Mesh(
    bagGeometry(random),
    painted(
      `paint = mix(${glsl(0xf6ead2)}, ${glsl(0xd8382e)}, smoothstep(0.46, 0.5, abs(fract(st.x * 14.0) - 0.5) * 2.0)) * (0.9 + 0.1 * st.y);`,
      { roughness: 0.82, side: DoubleSide },
    ),
  );
  const shell = painted(
    /* glsl */ `
    // the net of veins on the shell
    float a = atan(at.z, at.x);
    float side = smoothstep(0.24, 0.14, abs(at.y));
    float net = smoothstep(0.55, 1.0, abs(cos(a * 5.0 + sin(at.y * 30.0) * 0.4))) + 0.7 * smoothstep(0.6, 1.0, abs(cos(at.y * 46.0 + a)));
    paint = mix(${glsl(0xc08444)}, ${glsl(0xecc084)}, mix(0.6, clamp(net, 0.0, 1.0), side));`,
    { roughness: 0.78 },
  );
  const nut = turned([[0, -0.25], [0.07, -0.232], [0.118, -0.16], [0.12, -0.09], [0.094, 0], [0.11, 0.085], [0.108, 0.15], [0.064, 0.218], [0, 0.236]], 14, 2);
  const heaped = 17;
  const spilled = [[0.6, 0.32, 0.5], [0.38, 0.66, 2.3], [-0.12, 0.62, 0.2]] as const;
  const nuts = new InstancedMesh(nut, shell, heaped + spilled.length);
  const matrix = new Matrix4();
  const spin = new Quaternion();
  const size = new Vector3();
  const up = new Vector3(0, 1, 0);
  const along = new Vector3();
  /** Lies along the direction `a` in the table's plane, `rise` steep. */
  const lay = (i: number, position: Vector3, a: number, rise: number) =>
    nuts.setMatrixAt(i, matrix.compose(position, spin.setFromUnitVectors(up, along.set(Math.cos(a), rise, -Math.sin(a)).normalize()), size.setScalar(between(random, 0.94, 1.12))));
  for (let i = 0; i < heaped; i++) {
    // a heap, higher in the middle, with most nuts lying across the view
    const r = Math.sqrt((i + 0.5) / heaped);
    const a = i * 2.39996;
    lay(i, new Vector3(Math.cos(a) * r * 0.31, 1.1 - r * r * 0.17 + between(random, -0.03, 0.04), Math.sin(a) * r * 0.19), between(random, -0.8, 0.8), between(random, -0.35, 0.5));
  }
  spilled.forEach(([x, z, a], i) => lay(heaped + i, new Vector3(x, 0.118, z), a, 0));
  solid(object, bag, nuts);
  return { object, dispose: () => disposeTree(object) };
}

/** A small paper bag, creased, with a pinked edge. */
function bagGeometry(random: Random): BufferGeometry {
  const around = 112;
  const rows = 12;
  const height = 1.02;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const shift = random() * 10;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i <= around; i++) {
      const s = (i % around) / around;
      const a = s * Math.PI * 2;
      // a rounded rectangle at the bottom that opens up towards the top
      const c = Math.cos(a);
      const d = Math.sin(a);
      const square = Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(d), 5), -0.2);
      const round = square + (1 - square) * t * 0.75;
      const crease = 0.02 * lumps(c * 4 + shift, t * 7, d * 4) + 0.012 * lumps(c * 11, t * 16 + shift, d * 11);
      const wide = 1 + 0.1 * t + crease * (0.3 + t);
      const tooth = j === rows ? (i % 2 ? 0.035 : -0.02) : 0;
      position.push(c * round * 0.46 * wide, t * height + tooth + (j === rows ? 0.03 * lumps(c * 3, 1, d * 3) : 0), d * round * 0.33 * wide);
      uv.push(i / around, t);
      if (i < around && j < rows) {
        const p = j * (around + 1) + i;
        index.push(p, p + around + 1, p + 1, p + 1, p + around + 1, p + around + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Three scoops of gelato in a paper cup, with sprinkles, a wafer and a small spoon. */
export function gelato(at: Vec3, turn: number, scale = 1): Prop {
  const random = seeded(8);
  const object = group(at, turn, scale);
  const cup = new Mesh(
    turned([[0, 0.02], [0.34, 0.02], [0.37, 0.05], [0.44, 0.3], [0.52, 0.6], [0.555, 0.615], [0.555, 0.655], [0.52, 0.66], [0.495, 0.6], [0.42, 0.32]], 64),
    painted(
      /* glsl */ `
      // coral scallops on cream
      float a = atan(at.z, at.x) / 6.2832 * 14.0;
      float edge = 0.33 + 0.1 * sqrt(max(0.0, 1.0 - pow(fract(a) * 2.0 - 1.0, 2.0)));
      paint = mix(${glsl(0xf2705c)}, ${glsl(0xfaf0dc)}, smoothstep(edge - 0.006, edge + 0.006, at.y));
      paint = mix(paint, ${glsl(0x3fa08e)}, smoothstep(0.012, 0.006, abs(at.y - 0.52)));`,
      { roughness: 0.55, side: DoubleSide },
    ),
  );
  solid(object, cup);
  const flavours: { at: Vec3; size: number; color: ColorRepresentation }[] = [
    { at: [-0.2, 0.76, 0.14], size: 0.34, color: 0xb8d484 },
    { at: [0.21, 0.77, 0.12], size: 0.335, color: 0xf890a4 },
    { at: [0.0, 0.84, -0.2], size: 0.35, color: 0xfff2d2 },
  ];
  const scoops = joined(flavours.map(({ at: [x, y, z], size, color }, i) => {
    const scoop = scoopGeometry(i * 7 + 2).scale(size, size, size).translate(x, y, z);
    const paint = new Float32Array(scoop.getAttribute('position').count * 3);
    const tone = new Color(color);
    for (let k = 0; k < paint.length; k += 3) tone.toArray(paint, k);
    return scoop.setAttribute('color', new Float32BufferAttribute(paint, 3));
  }));
  solid(object, new Mesh(scoops, new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 })));

  const sprinkle = new InstancedMesh(new CapsuleGeometry(0.0105, 0.045, 2, 5), new MeshStandardMaterial({ roughness: 0.35 }), 44);
  const matrix = new Matrix4();
  const spin = new Quaternion();
  const outward = new Vector3();
  const side = new Vector3();
  for (let i = 0; i < sprinkle.count; i++) {
    const { at: spot, size } = flavours[i % 4 === 0 ? 1 : 2];
    const tilt = Math.sqrt(random()) * 1.0;
    const a = random() * Math.PI * 2;
    outward.set(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
    side.set(between(random, -1, 1), between(random, -1, 1), between(random, -1, 1)).cross(outward).normalize();
    spin.setFromUnitVectors(new Vector3(0, 1, 0), side);
    matrix.compose(outward.multiplyScalar(size * 1.015).add(new Vector3(...spot)), spin, new Vector3(1, 1, 1));
    sprinkle.setMatrixAt(i, matrix);
    sprinkle.setColorAt(i, new Color(pick(random, [0xe2483c, 0xf4b63c, 0x2f9a8a, 0x4a78c8, 0xf080a0])));
  }
  object.add(sprinkle);

  // a fan of wafer, baked in a waffle iron
  const fan = new Shape();
  fan.moveTo(0, 0);
  fan.lineTo(0.78 * Math.sin(0.42), 0.78 * Math.cos(0.42));
  fan.absarc(0, 0, 0.78, Math.PI / 2 - 0.42, Math.PI / 2 + 0.42, false);
  fan.closePath();
  const wafer = new Mesh(
    new ExtrudeGeometry(fan, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 20 }),
    painted(
      /* glsl */ `
      vec2 grid = abs(fract(vec2(atan(at.x, at.y) * 9.0, length(at.xy) * 10.0)) - 0.5) * 2.0;
      float ridge = smoothstep(0.62, 0.86, max(grid.x, grid.y));
      paint = mix(${glsl(0xb06a28)}, ${glsl(0xe8b062)}, ridge) * mix(0.8, 1.0, smoothstep(0.8, 0.6, length(at.xy)));`,
      { roughness: 0.7 },
    ),
  );
  wafer.position.set(0.2, 0.72, -0.3);
  wafer.rotation.set(-0.16, 0.35, -0.42);
  const paddle = new Shape();
  paddle.moveTo(-0.035, 0);
  paddle.lineTo(-0.035, 0.6);
  paddle.bezierCurveTo(-0.1, 0.68, -0.1, 0.92, 0, 0.92);
  paddle.bezierCurveTo(0.1, 0.92, 0.1, 0.68, 0.035, 0.6);
  paddle.lineTo(0.035, 0);
  const spoon = new Mesh(
    new ExtrudeGeometry(paddle, { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 12 }),
    new MeshStandardMaterial({ color: 0x38b0a0, roughness: 0.25 }),
  );
  // its bowl is in the ice cream, its handle sticks out
  spoon.position.set(-0.72, 1.2, -0.06);
  spoon.rotation.set(0, 0.5, Math.PI + 0.86);
  solid(object, wafer, spoon);
  return { object, dispose: () => disposeTree(object) };
}

/** A scoop of radius 1: rough where the spade went through, with a torn skirt below. */
function scoopGeometry(seed: number): BufferGeometry {
  const geometry = new SphereGeometry(1, 44, 30);
  const position = geometry.getAttribute('position');
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const rough = 0.03 * lumps(p.x * 4 + seed, p.y * 9, p.z * 4) + 0.022 * lumps(p.x * 13, p.y * 26 + seed, p.z * 13);
    const skirt = Math.exp(-Math.pow((p.y + 0.42) / 0.16, 2)) * (0.1 + 0.07 * lumps(p.x * 7 + seed, 1, p.z * 7));
    p.multiplyScalar(1 + rough);
    p.x *= 1 + skirt;
    p.z *= 1 + skirt;
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// ---------------------------------------------------------------------------

/** Outline of one half of the mask, from the middle of the forehead round the temple to the tip of the nose. */
const MASK_EDGE: readonly (readonly [number, number])[] = [
  [0, 0.3], [0.16, 0.36], [0.38, 0.4], [0.62, 0.46], [0.86, 0.56], [0.93, 0.5], [0.84, 0.3], [0.8, 0.1], [0.7, -0.14], [0.5, -0.3], [0.32, -0.27], [0.2, -0.22], [0.1, -0.4], [0, -0.46],
];
const MASK_EYE = { x: 0.42, y: 0.06, halfW: 0.2, halfH: 0.105 } as const;

/** Height of the mask's surface over the table: a face's curve, with a nose and a brow. */
function maskSurface(x: number, y: number): number {
  const nose = 0.24 * Math.exp(-Math.pow(x / 0.13, 2)) * (1 - MathUtils.smoothstep(y, -0.36, 0.32));
  const brow = 0.05 * Math.exp(-Math.pow((y - 0.24) / 0.09, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.42) / 0.3, 2));
  return 0.42 - 0.46 * x * x + nose + brow;
}

/** Points of the smoothed outline and of the almond-shaped eye hole, for the right half. */
function maskContours(): { edge: Vector2[]; eye(angle: number): Vector2 } {
  const curve = new CatmullRomCurve3(MASK_EDGE.map(([x, y]) => new Vector3(x, y, 0)), false, 'centripetal');
  const edge = curve.getPoints(96).map((p) => new Vector2(Math.max(0, p.x), p.y));
  const { x, y, halfW, halfH } = MASK_EYE;
  return {
    edge,
    eye: (angle) => {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      // the outer corner is drawn up, as if it smiled
      return new Vector2(x + c * halfW, y + s * Math.abs(s) ** 0.4 * halfH + 0.05 * c);
    },
  };
}

/** Both halves of the shell: rings between the eye hole and the outline. */
function maskGeometry(): BufferGeometry {
  const { edge, eye } = maskContours();
  // the outline closed along the middle of the face
  const outline = [...edge];
  const [top, tip] = [edge[0], edge[edge.length - 1]];
  for (let i = 1; i < 24; i++) outline.push(tip.clone().lerp(top, i / 24));
  const around = outline.length;
  const rings = 9;
  const position: number[] = [];
  const index: number[] = [];
  for (const side of [1, -1]) {
    const base = position.length / 3;
    for (const point of outline) {
      const from = eye(Math.atan2((point.y - MASK_EYE.y) / MASK_EYE.halfH, (point.x - MASK_EYE.x) / MASK_EYE.halfW));
      for (let j = 0; j <= rings; j++) {
        const x = MathUtils.lerp(from.x, point.x, j / rings);
        const y = MathUtils.lerp(from.y, point.y, j / rings);
        position.push(side * x, y, maskSurface(x, y));
      }
    }
    for (let i = 0; i < around; i++) {
      for (let j = 0; j < rings; j++) {
        const a = base + i * (rings + 1) + j;
        const b = base + ((i + 1) % around) * (rings + 1) + j;
        if (side > 0) index.push(a, b, a + 1, a + 1, b, b + 1);
        else index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A colombina, the half mask of the carnival: harlequin diamonds, gold braid, a red ribbon. */
export function carnivalMask(at: Vec3, turn: number, scale = 1): Prop {
  const object = group(at, turn, scale);
  const face = new Group();
  // lying on its back, a little raised at the forehead
  face.rotation.x = -Math.PI / 2 + 0.2;
  face.position.y = 0.06;
  const shell = new Mesh(
    maskGeometry(),
    painted(
      /* glsl */ `
      vec2 d = vec2(abs(at.x) / 0.2, at.y / 0.3);
      float check = mod(floor(d.x + d.y) + floor(d.x - d.y), 2.0);
      paint = mix(${glsl(0xf8efdc)}, ${glsl(0xd02c34)}, check);
      vec2 seam = abs(fract(vec2(d.x + d.y, d.x - d.y)) - 0.5);
      paint = mix(paint, ${glsl(0xd89a34)}, smoothstep(0.44, 0.47, max(seam.x, seam.y)));`,
      { roughness: 0.3, side: DoubleSide },
    ),
  );
  const gold = new MeshStandardMaterial({ color: 0xd9a03c, roughness: 0.28, metalness: 1 });
  const braid = (points: Vector2[], closed: boolean, thick: number, side: number) => {
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(side * p.x, p.y, maskSurface(p.x, p.y))), closed);
    return new TubeGeometry(path, points.length * 2, thick, 6, closed);
  };
  const { edge, eye } = maskContours();
  const rim = Array.from({ length: 40 }, (_, i) => eye((i / 40) * Math.PI * 2));
  const trims = joined([1, -1].flatMap((side) => [braid(edge.filter((_, i) => i % 3 === 0), false, 0.024, side), braid(rim, true, 0.018, side)]));
  const gem = new Mesh(new SphereGeometry(0.07, 20, 14), new MeshStandardMaterial({ color: 0x1f8a78, roughness: 0.08 }));
  gem.position.set(0, 0.2, maskSurface(0, 0.2) + 0.01);
  gem.scale.set(0.8, 1.15, 0.5);
  const silk = new MeshStandardMaterial({ color: 0xb8202c, roughness: 0.45, side: DoubleSide });
  const ribbons = joined([
    ribbon([[0.86, 0.02, -0.3], [1.02, 0.1, -0.05], [0.98, 0.03, 0.28], [1.14, 0.09, 0.52], [1.08, 0.02, 0.82]], 0.1),
    ribbon([[-0.86, 0.02, -0.3], [-1.06, 0.12, -0.12], [-1.12, 0.03, 0.2], [-0.96, 0.09, 0.44], [-1.04, 0.02, 0.7]], 0.1),
  ]);
  solid(face, shell);
  face.add(new Mesh(trims, gold), gem);
  object.add(face);
  solid(object, new Mesh(ribbons, silk));
  return { object, dispose: () => disposeTree(object) };
}

/** A flat band along a line of points (x, y, z), `width` wide in the horizontal plane. */
function ribbon(points: readonly (readonly number[])[], width: number): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  const steps = 40;
  const position: number[] = [];
  const index: number[] = [];
  const half = new Vector3();
  for (let i = 0; i <= steps; i++) {
    const p = curve.getPoint(i / steps);
    const tangent = curve.getTangent(i / steps);
    half.set(-tangent.z, 0.25, tangent.x).setLength(width / 2);
    position.push(p.x - half.x, p.y - half.y, p.z - half.z, p.x + half.x, p.y + half.y, p.z + half.z);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Discs of coloured paper on the cloth, inside the given rectangles (x0, z0, x1, z1). */
export function confetti(areas: readonly (readonly [number, number, number, number])[], each: number): Prop {
  const random = seeded(19);
  const object = new Group();
  const paper = new InstancedMesh(new CircleGeometry(0.062, 14).rotateX(-Math.PI / 2), new MeshStandardMaterial({ roughness: 0.8 }), areas.length * each);
  const matrix = new Matrix4();
  const spin = new Quaternion();
  const tilt = new Euler();
  let i = 0;
  for (const [x0, z0, x1, z1] of areas) {
    for (let k = 0; k < each; k++, i++) {
      // curled a little, so each lies at an angle of its own
      spin.setFromEuler(tilt.set(between(random, -0.16, 0.16), 0, between(random, -0.16, 0.16)));
      matrix.compose(new Vector3(between(random, x0, x1), 0.014, between(random, z0, z1)), spin, new Vector3(1, 1, 1));
      paper.setMatrixAt(i, matrix);
      paper.setColorAt(i, new Color(pick(random, PARTY)));
    }
  }
  paper.receiveShadow = true;
  object.add(paper);
  return { object, dispose: () => disposeTree(object) };
}
