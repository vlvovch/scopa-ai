// The fireworks: a broom that sweeps the table on a scopa ("scopa" is a
// broom), a burst of gold coins for the seven of coins, confetti at the end
// of a match, and a pinch of gold dust. Everything is pooled, and nothing is
// drawn or computed while nothing is going on.

import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry,
  DoubleSide, DynamicDrawUsage, Group, InstancedMesh, MathUtils, Matrix4, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Points, Quaternion, ShaderMaterial,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityLevel, Seat } from '../contract';
import type { CardTable, Stack } from '../cards/CardTable';
import type { TableSounds } from '../sound/CardSounds';
import { CARD_H, CARD_T, CARD_W, TABLE } from '../space';
import { Pace } from '../venues/kit/pace';
import { Coin, COIN } from './Coin';

/** Of the broom. */
const STRAWS = { all: 230, few: 90 } as const;
const COINS = 26;
const CONFETTI = 150;
const DUST = 260;
/** Grains of dust: that the broom raises in a second, that a burst of coins throws up; and the share of them on a device for which that is too much. */
const RAISED = { broom: 240, coins: 40, sparse: 0.5 };
/** The coins lie on the cloth or on a single card: too thin to make a difference. */
const TABLE_TOP = CARD_T + 0.004;
/** So many coins of a burst are heard, no closer than this (seconds): each rings, and clatters on. */
const RINGING = 6;
const RINGS_APART = 0.055;
/**
 * The straw meets the cloth at this share of the broom's time, and is swung
 * across to this share of the table's half. With that rate the sound is loudest
 * where the stroke is fastest.
 */
const SWEEP = { from: 0.14, across: 0.8, rate: 0.9 } as const;
/** Where no coins fly two of them have to do, at the moment (seconds after the burst) at which the first ones strike. */
const UNSEEN_COINS = [{ in: 0.6, loud: 0.8 }, { in: 0.78, loud: 0.45 }] as const;
/** Shares of the two radii: coins that overlap less than this lie side by side. */
const OVERLAP = 0.86;
/** The brightest a coin may shine, times its own colour: the key light mirrored in it would bloom into a white ball. */
const GLEAM = 2.1;
const CONFETTI_COLOURS = ['#c8372d', '#d9ccae', '#2f7d4f', '#e0a83a', '#2f5fa8', '#e07a3f'];

/** Small seeded generator: effects look natural but screenshots repeat. */
function randomFrom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Flying {
  position: Vector3;
  velocity: Vector3;
  axis: Vector3;
  angle: number;
  spin: number;
  delay: number;
  life: number;
  size: number;
  rest: boolean;
}

const newFlying = (): Flying => ({
  position: new Vector3(), velocity: new Vector3(), axis: new Vector3(0, 1, 0),
  angle: 0, spin: 0, delay: 0, life: 0, size: 1, rest: false,
});

/** Straw broom, bristle tips at the origin, handle up the +y axis. It takes a while to bind: the straw comes last. */
function buildBroom(random: () => number): { group: Group; bristles: Mesh; ready: Promise<void>; dispose: () => void } {
  const group = new Group();
  // Bundled sorghum: strands leave the binding and flare towards the tips
  const strands = Array.from({ length: STRAWS.all }, () => {
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(random());
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r * 0.42;
    const tip = 0.02 + random() * 0.22;
    const path = new CatmullRomCurve3([
      new Vector3(x * 0.2, 2.35, z * 0.3),
      new Vector3(x * 0.42, 1.55, z * 0.55),
      new Vector3(x * 0.8 + (random() - 0.5) * 0.08, 0.7, z * 0.85),
      new Vector3(x * 1.0 + (random() - 0.5) * 0.16, tip, z * 1.1 + (random() - 0.5) * 0.1),
    ]);
    const shade = 0.72 + random() * 0.4;
    const colour = new Color('#c9973f').multiplyScalar(shade).lerp(new Color('#8a5a24'), random() * 0.35);
    return { path, colour };
  });
  const strawMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const bristles = new Mesh(new BufferGeometry(), strawMaterial);
  const bind = async () => {
    const pace = new Pace();
    const straw: BufferGeometry[] = [];
    for (const { path, colour } of strands) {
      const strand = new TubeGeometry(path, 7, 0.022, 4, false);
      const colours = new Float32Array(strand.getAttribute('position').count * 3);
      for (let v = 0; v < colours.length; v += 3) colour.toArray(colours, v);
      strand.setAttribute('color', new BufferAttribute(colours, 3));
      straw.push(strand);
      await pace.turn();
    }
    bristles.geometry = mergeGeometries(straw)!;
    group.add(bristles);
  };

  // Three rounds of red twine, and the stitching across the flare
  const twine: BufferGeometry[] = [2.18, 2.08, 1.98].map((y) => new TorusGeometry(0.235, 0.035, 8, 24).rotateX(Math.PI / 2).scale(1, 1, 0.75).translate(0, y, 0));
  twine.push(new TorusGeometry(0.5, 0.026, 8, 32).rotateX(Math.PI / 2).scale(1, 1, 0.56).translate(0, 1.36, 0));
  twine.push(new TorusGeometry(0.61, 0.026, 8, 32).rotateX(Math.PI / 2).scale(1, 1, 0.52).translate(0, 1.16, 0));
  const twineGeometry = mergeGeometries(twine)!;
  twine.forEach((g) => g.dispose());
  const twineMaterial = new MeshStandardMaterial({ color: '#a32a20', roughness: 0.7 });

  const handleGeometry = new CylinderGeometry(0.075, 0.095, 4.4, 14).translate(0, 4.3, 0);
  const handleMaterial = new MeshPhysicalMaterial({ color: '#8a4f25', roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.35 });
  group.add(new Mesh(twineGeometry, twineMaterial), new Mesh(handleGeometry, handleMaterial));
  [group, bristles, ...group.children].forEach((o) => { o.castShadow = true; });
  return {
    group,
    bristles,
    ready: bind(),
    dispose: () => {
      [bristles.geometry, twineGeometry, handleGeometry].forEach((g) => g.dispose());
      [strawMaterial, twineMaterial, handleMaterial].forEach((m) => m.dispose());
    },
  };
}

/** Face of a denari coin, engraved: rings, petals, a dotted rim. */
function coinTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#e2b04a';
  c.fillRect(0, 0, 128, 128);
  c.translate(64, 64);
  c.strokeStyle = '#8f6014';
  c.lineWidth = 3;
  for (const r of [57, 40, 14]) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = '#a9761c';
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    c.beginPath();
    c.arc(Math.cos(a) * 49, Math.sin(a) * 49, 2.4, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i / 8) * Math.PI * 2);
    c.beginPath();
    c.ellipse(0, -26, 5.5, 11, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const halfWidth = ({ scale, across }: Stack) => ((across ? CARD_H : CARD_W) * scale) / 2;
const halfHeight = ({ scale, across }: Stack) => ((across ? CARD_W : CARD_H) * scale) / 2;

export class Effects {
  readonly object = new Group();
  /** The broom is bound. */
  readonly ready: Promise<void>;
  private readonly random = randomFrom(20);
  private readonly dispose_: Array<() => void> = [];

  private readonly broom: Group;
  private readonly bristles: Mesh;
  private fewStraws = false;
  private broomTime = -1;
  private broomSeat: Seat = 'human';
  private readonly broomSec = 1.35;

  private readonly coins: InstancedMesh;
  private readonly coinState = Array.from({ length: COINS }, () => ({ coin: new Coin(), delay: 0, life: 0 }));
  private coinsLeft = 0;
  /** In the order in which they came down: the later ones lie on the earlier ones. */
  private readonly settled: Coin[] = [];
  /** Coins also land on the deck and on the piles. */
  cards: Pick<CardTable, 'getStacks'> | null = null;
  /** Whoever makes the sounds; without, it all happens in silence. */
  sounds: Pick<TableSounds, 'ahead' | 'play'> | null = null;
  private sweeps = false;
  private rings = { left: 0, wait: 0 };

  private readonly confettiMesh: InstancedMesh;
  private readonly confettiState = Array.from({ length: CONFETTI }, newFlying);
  private confettiLeft = 0;

  private readonly dust: Points;
  private readonly dustState = Array.from({ length: DUST }, newFlying);
  private readonly dustMaterial: ShaderMaterial;
  /** Half of the dust will do (stage/Governor.ts). */
  sparse = false;
  private raised = 0;
  private dustNext = 0;
  private dustLeft = 0;

  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly scale = new Vector3();
  private readonly spot = new Vector3();

  constructor() {
    const { group, bristles, ready, dispose } = buildBroom(this.random);
    this.broom = group;
    this.bristles = bristles;
    this.ready = ready.then(() => this.countStraws());
    this.dispose_.push(dispose);

    const coinGeometry = new CylinderGeometry(COIN.radius, COIN.radius, COIN.thickness, 28);
    const face = coinTexture();
    // Not all metal, and with a little light of their own: most of what a coin
    // could reflect above the table is dark, and pure gold turns to chocolate
    const coinFace = new MeshPhysicalMaterial({
      map: face, metalness: 0.7, roughness: 0.3, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: 0.28,
    });
    const coinEdge = new MeshPhysicalMaterial({ color: '#d9a43c', metalness: 0.8, roughness: 0.32, emissive: '#d9a43c', emissiveIntensity: 0.25 });
    for (const material of [coinFace, coinEdge]) {
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `outgoingLight = min(outgoingLight, diffuseColor.rgb * ${GLEAM.toFixed(2)});\n#include <opaque_fragment>`,
        );
      };
    }
    this.coins = new InstancedMesh(coinGeometry, [coinEdge, coinFace, coinFace], COINS);
    this.coins.castShadow = true;
    this.dispose_.push(() => { coinGeometry.dispose(); face.dispose(); coinFace.dispose(); coinEdge.dispose(); this.coins.dispose(); });

    const paper = new PlaneGeometry(0.17, 0.26);
    const paperMaterial = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.7 });
    this.confettiMesh = new InstancedMesh(paper, paperMaterial, CONFETTI);
    CONFETTI_COLOURS.forEach((_, i) => {
      for (let k = i; k < CONFETTI; k += CONFETTI_COLOURS.length) this.confettiMesh.setColorAt(k, new Color(CONFETTI_COLOURS[i]));
    });
    this.dispose_.push(() => { paper.dispose(); paperMaterial.dispose(); this.confettiMesh.dispose(); });

    const dustGeometry = new BufferGeometry();
    dustGeometry.setAttribute('position', new BufferAttribute(new Float32Array(DUST * 3), 3).setUsage(DynamicDrawUsage));
    dustGeometry.setAttribute('glow', new BufferAttribute(new Float32Array(DUST), 1).setUsage(DynamicDrawUsage));
    this.dustMaterial = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { size: { value: 60 } },
      vertexShader: /* glsl */ `
        attribute float glow;
        uniform float size;
        varying float vGlow;
        void main() {
          vGlow = glow;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          // One that has burnt out covers nothing
          gl_PointSize = glow > 0.0 ? size * (0.35 + glow) / -p.z : 0.0;
        }`,
      fragmentShader: /* glsl */ `
        varying float vGlow;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-r * r * 5.0) + 0.6 * exp(-r * r * 40.0);
          gl_FragColor = vec4(vec3(1.0, 0.72, 0.28) * a * vGlow * 1.6, 1.0);
        }`,
    });
    this.dust = new Points(dustGeometry, this.dustMaterial);
    this.dispose_.push(() => { dustGeometry.dispose(); this.dustMaterial.dispose(); });

    for (const part of [this.broom, this.coins, this.confettiMesh, this.dust] as Object3D[]) {
      part.visible = false;
      part.frustumCulled = false;
      this.object.add(part);
    }
  }

  /** At the lowest quality the broom has fewer straws, the first of the bundle: they are as good as any. */
  setQuality(quality: QualityLevel): void {
    this.fewStraws = quality === 'low';
    this.countStraws();
  }

  private countStraws(): void {
    const { geometry } = this.bristles;
    if (geometry.index) geometry.setDrawRange(0, this.fewStraws ? STRAWS.few * (geometry.index.count / STRAWS.all) : Infinity);
  }

  /** Height of the drawing buffer in pixels: dust keeps its size on any screen. */
  setViewHeight(pixels: number): void {
    this.dustMaterial.uniforms.size.value = pixels * 0.42;
  }

  /** The table is swept to the pile of the seat that cleared it. */
  scopa(seat: Seat): void {
    this.broomTime = 0;
    this.broomSeat = seat;
    this.sweeps = false;
    this.broom.visible = true;
  }

  /** Gold coins jump out of the spot and bounce on the cloth. */
  coinBurst(at: Vector3, count = COINS): void {
    this.coinsLeft = Math.min(count, COINS);
    this.coins.count = this.coinsLeft;
    this.coins.visible = true;
    this.settled.length = 0;
    this.rings = { left: RINGING, wait: 0 };
    for (let i = 0; i < this.coinsLeft; i++) {
      const c = this.coinState[i];
      c.coin.toss(at, this.random);
      c.delay = this.random() * 0.22;
      c.life = 2.5 + this.random() * 0.3;
    }
    for (let i = this.share(RAISED.coins); i >= 1; i--) this.glint(at, 1.8);
  }

  /** For a viewer who prefers less motion: nothing flies about, but it is heard. */
  hearScopa(seat: Seat): void {
    this.sweep(seat, SWEEP.from * this.broomSec);
  }

  hearCoins(at: Vector3): void {
    for (const touch of UNSEEN_COINS) this.sounds?.play('coin', at, touch);
  }

  /** Paper flutters down on the table from above. */
  confetti(): void {
    this.confettiLeft = CONFETTI;
    this.confettiMesh.visible = true;
    for (const c of this.confettiState) {
      c.position.set((this.random() - 0.5) * 15, 8.5 + this.random() * 5, -6.5 + this.random() * 9);
      c.velocity.set((this.random() - 0.5) * 1.4, -1.5 - this.random(), (this.random() - 0.5) * 1.2);
      c.axis.set(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).normalize();
      c.angle = this.random() * 6;
      c.spin = 3 + this.random() * 7;
      c.delay = this.random() * 1.6;
      c.life = 7 + this.random() * 2;
      c.size = 0.8 + this.random() * 0.6;
      c.rest = false;
    }
  }

  private share(count: number): number {
    return count * (this.sparse ? RAISED.sparse : 1);
  }

  private glint(at: Vector3, speed: number): void {
    const d = this.dustState[this.dustNext];
    this.dustNext = (this.dustNext + 1) % DUST;
    const a = this.random() * Math.PI * 2;
    const v = speed * (0.3 + this.random());
    d.position.copy(at);
    d.velocity.set(Math.cos(a) * v, 0.5 + this.random() * v * 1.3, Math.sin(a) * v);
    d.life = d.size = 0.7 + this.random() * 1.1;
    this.dustLeft = Math.max(this.dustLeft, d.life);
    this.dust.visible = true;
  }

  /** Something flies, falls or sweeps. */
  get isBusy(): boolean {
    return this.broomTime >= 0 || this.coinsLeft > 0 || this.confettiLeft > 0 || this.dustLeft > 0;
  }

  tick(dt: number): void {
    if (this.broomTime >= 0) this.moveBroom(dt);
    if (this.coinsLeft) this.moveCoins(dt);
    if (this.confettiLeft) this.moveConfetti(dt);
    if (this.dustLeft > 0) this.moveDust(dt);
  }

  private moveBroom(dt: number): void {
    this.broomTime += dt;
    this.soundBroom();
    const p = this.broomTime / this.broomSec;
    if (p >= 1) {
      this.broomTime = -1;
      this.broom.visible = false;
      return;
    }
    // In with a swing, one long stroke after the cards, a flick up and away.
    // The player's pile is on the left and in front, the opponent's on the right and at the back
    const stroke = MathUtils.smootherstep(p, 0.12, 0.8);
    const side = this.broomSeat === 'human' ? -1 : 1;
    const x = MathUtils.lerp(-6.6, 6.2, stroke) * side;
    const lift = 1.6 * (1 - MathUtils.smoothstep(p, 0, 0.16)) + 2.2 * MathUtils.smoothstep(p, 0.8, 1);
    this.broom.position.set(x, 0.02 + lift, 0.1 + MathUtils.lerp(0.7, -0.7, stroke) * side);
    // The handle leads the stroke, the straw drags behind and overshoots
    const drag = Math.sin(stroke * Math.PI);
    this.broom.rotation.set(-0.42, -0.25 * side, (0.95 * stroke - 0.5 - drag * 0.42) * side, 'ZXY');
    const size = MathUtils.smoothstep(p, 0, 0.12) * (1 - MathUtils.smoothstep(p, 0.88, 1));
    this.broom.scale.setScalar(Math.max(0.001, size));
    if (p > 0.12 && p < 0.85) {
      for (this.raised += this.share(RAISED.broom) * dt; this.raised >= 1; this.raised--) {
        this.spot.set(x - (0.3 + this.random() * 0.8) * side, 0.12, this.broom.position.z + (this.random() - 0.5) * 1.6);
        this.glint(this.spot, 1.1);
      }
    }
  }

  private soundBroom(): void {
    const left = SWEEP.from * this.broomSec - this.broomTime;
    if (!this.sounds || this.sweeps || left > this.sounds.ahead) return;
    this.sweeps = true;
    this.sweep(this.broomSeat, left);
  }

  /** The stroke is heard in so many seconds, from the side that `seat` has swept the table from. */
  private sweep(seat: Seat, left: number): void {
    const x = seat === 'human' ? -6 : 6;
    this.sounds?.play('broom', { x, z: 0 }, { in: left, toX: -x * SWEEP.across, rate: SWEEP.rate });
  }

  private onTable(p: Vector3): boolean {
    return Math.abs(p.x) < TABLE.halfW && Math.abs(p.z - TABLE.centerZ) < TABLE.halfD;
  }

  private moveCoins(dt: number): void {
    const stacks = this.cards?.getStacks() ?? [];
    let alive = 0;
    this.rings.wait -= dt;
    for (let i = 0; i < this.coinsLeft; i++) {
      const c = this.coinState[i];
      const { coin } = c;
      if (c.delay > 0) c.delay -= dt;
      else c.life -= dt;
      const shown = c.delay <= 0 && c.life > 0;
      if (shown || c.delay > 0) alive += 1;
      if (shown) {
        coin.move(dt, this.onTable(coin.position) ? this.heightBelow(coin, stacks) : null);
        if (coin.blow > 0) this.ring(coin);
        if (coin.settled && !this.settled.includes(coin)) this.settled.push(coin);
        for (const stack of stacks) this.keepBeside(coin, stack, dt);
      }
      const fade = shown ? Math.min(1, c.life * 3) : 0;
      this.matrix.compose(coin.position, coin.turn, this.scale.setScalar(Math.max(0.0001, coin.size * fade)));
      this.coins.setMatrixAt(i, this.matrix);
    }
    this.coins.instanceMatrix.needsUpdate = true;
    if (!alive) {
      this.coinsLeft = 0;
      this.coins.visible = false;
    }
  }

  /** A coin strikes the table. A few of them are enough: all together they would be a crash. */
  private ring({ position, blow, size }: Coin): void {
    const { rings, sounds } = this;
    if (!sounds || rings.left === 0 || rings.wait > 0) return;
    // The first ones tell; the smaller a coin, the higher
    const loud = Math.min(1, blow / 7) * (0.45 + (0.55 * rings.left) / RINGING);
    rings.left -= 1;
    rings.wait = RINGS_APART;
    sounds.play('coin', position, { loud, rate: 1 + 0.5 * (1 - size) });
  }

  /** The top of what a coin comes down on: the table, a stack of cards, other coins. */
  private heightBelow(coin: Coin, stacks: readonly Stack[]): number {
    const { x, z } = coin.position;
    let height = TABLE_TOP;
    for (const stack of stacks) {
      const { top } = stack;
      if (Math.abs(x - top.x) < halfWidth(stack) && Math.abs(z - top.z) < halfHeight(stack)) height = Math.max(height, top.y);
    }
    for (const other of this.settled) {
      if (other === coin) break;
      const touches = (coin.size + other.size) * COIN.radius * OVERLAP;
      if (Math.hypot(x - other.position.x, z - other.position.z) < touches) height = Math.max(height, other.top);
    }
    return height;
  }

  /** A coin that comes down beside a stack slides off it, instead of into it. */
  private keepBeside({ position, size }: Coin, stack: Stack, dt: number): void {
    const { top } = stack;
    if (position.y > top.y) return;
    const x = position.x - top.x;
    const z = position.z - top.z;
    const depthX = halfWidth(stack) + COIN.radius * size - Math.abs(x);
    const depthZ = halfHeight(stack) + COIN.radius * size - Math.abs(z);
    if (depthX <= 0 || depthZ <= 0) return;
    if (depthX < depthZ) position.x += Math.sign(x) * Math.min(depthX, 6 * dt);
    else position.z += Math.sign(z) * Math.min(depthZ, 6 * dt);
  }

  private moveConfetti(dt: number): void {
    let alive = 0;
    this.confettiState.forEach((c, i) => {
      if (c.delay > 0) c.delay -= dt;
      else c.life -= dt;
      const shown = c.delay <= 0 && c.life > 0 && c.position.y > -3;
      if (shown || c.delay > 0) alive += 1;
      if (shown && !c.rest) {
        // Paper drifts sideways as it tumbles
        c.angle += c.spin * dt;
        c.position.x += (c.velocity.x + Math.sin(c.angle * 0.7) * 0.9) * dt;
        c.position.y += (c.velocity.y + Math.cos(c.angle * 1.3) * 0.5) * dt;
        c.position.z += (c.velocity.z + Math.cos(c.angle * 0.6) * 0.5) * dt;
        if (c.position.y < 0.03 && this.onTable(c.position)) {
          c.position.y = 0.03 + (i % 7) * 0.002;
          c.rest = true;
          c.axis.set(1, 0, 0);
          c.angle = -Math.PI / 2;
        }
      }
      const fade = shown ? Math.min(1, c.life * 1.5) : 0;
      this.turn.setFromAxisAngle(c.axis, c.angle);
      this.matrix.compose(c.position, this.turn, this.scale.setScalar(Math.max(0.0001, c.size * fade)));
      this.confettiMesh.setMatrixAt(i, this.matrix);
    });
    this.confettiMesh.instanceMatrix.needsUpdate = true;
    if (!alive) {
      this.confettiLeft = 0;
      this.confettiMesh.visible = false;
    }
  }

  private moveDust(dt: number): void {
    this.dustLeft -= dt;
    const position = this.dust.geometry.getAttribute('position') as BufferAttribute;
    const glow = this.dust.geometry.getAttribute('glow') as BufferAttribute;
    const drag = Math.exp(-2.2 * dt);
    this.dustState.forEach((d, i) => {
      d.life = Math.max(0, d.life - dt);
      if (d.life > 0) {
        d.velocity.multiplyScalar(drag);
        d.velocity.y += 0.35 * dt;
        d.position.addScaledVector(d.velocity, dt);
        position.setXYZ(i, d.position.x, Math.max(0.04, d.position.y), d.position.z);
      }
      const age = d.size > 0 ? d.life / d.size : 0;
      glow.setX(i, age * (0.65 + 0.35 * Math.sin(d.life * 23 + i)));
    });
    position.needsUpdate = true;
    glow.needsUpdate = true;
    if (this.dustLeft <= 0) this.dust.visible = false;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.dispose_.forEach((fn) => fn());
  }
}
