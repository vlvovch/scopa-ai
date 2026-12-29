// Draws all cards in three calls: the cards themselves, the soft contact
// shadows on the table below them, and the glow behind cards that ask for
// attention. Every card is one instance of each.

import {
  BackSide, CustomBlending, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, type MeshDepthMaterial, type MeshStandardMaterial,
  OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, type Quaternion, ShaderMaterial, Vector3,
} from 'three';
import type { DeckType } from '../contract';
import { CARD_CORNER, CARD_H, CARD_W, SHADOW_ONLY } from '../space';
import { COARSE, createCardGeometry } from './cardGeometry';
import { type CardUniforms, createCardDepthMaterial, createCardMaterial } from './cardMaterial';
import { type DeckTextures, loadDeckTextures } from './cardTextures';
import { clamp01, overhang, type Pose } from './motion';

/** What a card shows besides its pose. */
export interface CardLook {
  /** Cell in the face texture, or -1 for a card whose face nobody may see. */
  face: number;
  /** 1 = normal, lower = further from the action. */
  dim: number;
  /** Golden rim, 0..1: something for the player to do, or done well. */
  glow: number;
  /** Copper rim, 0..1: the other side is taking this card, or takes with it. */
  mark: number;
  /** Strength of the contact shadow: 0 for cards that lie on other cards. */
  shade: number;
  visible: boolean;
}

/** Margin around a card for the glow, and around its shadow. */
const GLOW_REACH = 0.42;
const SHADOW_REACH = 0.75;

const ROUNDED_BOX = /* glsl */ `
float outside(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}`;

/** How far behind a card's middle a flat plane must stay clear of its bend. */
const behind = (bend: number) => 0.004 + (bend > 0 ? 0.36 * bend : -0.7 * bend);
const BEHIND = 'float behind(float bend) { return 0.004 + (bend > 0.0 ? 0.36 * bend : -0.7 * bend); }';

function shadowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aShadow;
      varying vec2 vAt;
      varying vec4 vShadow;
      void main() {
        vShadow = aShadow;
        vAt = position.xy * (aShadow.xy + ${SHADOW_REACH.toFixed(2)});
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying vec4 vShadow;
      ${ROUNDED_BOX}
      void main() {
        float soft = vShadow.z;
        float d = outside(vAt, vShadow.xy, ${CARD_CORNER.toFixed(3)} + soft * 0.5);
        float a = 1.0 - smoothstep(-soft, soft, d);
        gl_FragColor = vec4(0.03, 0.018, 0.012, a * vShadow.w);
      }`,
  });
}

function glowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // Light on the dark cloth, but a tint of gold on white cards
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec4 aState;
      attribute float aMark;
      varying vec2 vAt;
      varying float vGlow;
      varying float vMark;
      varying float vNear;
      ${BEHIND}
      void main() {
        vGlow = aState.w;
        vMark = aMark;
        vNear = aState.y;
        vAt = position.xy * vec2(${(CARD_W / 2 + GLOW_REACH).toFixed(3)}, ${(CARD_H / 2 + GLOW_REACH).toFixed(3)});
        vec4 local = vec4(vAt, -behind(aState.x), 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * local;
        if (vGlow < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying float vGlow;
      varying float vMark;
      varying float vNear;
      ${ROUNDED_BOX}
      void main() {
        float d = max(outside(vAt, vec2(${(CARD_W / 2).toFixed(3)}, ${(CARD_H / 2).toFixed(3)}), ${CARD_CORNER.toFixed(3)}), 0.0);
        float fade = 1.0 - smoothstep(${(GLOW_REACH * 0.55).toFixed(3)}, ${GLOW_REACH.toFixed(3)}, d);
        // Cards in the hand are close to the eye: a narrower halo looks the same size
        float halo = (0.6 * exp(-d / 0.04) + mix(0.4, 0.24, vNear) * exp(-d / mix(0.15, 0.09, vNear))) * fade * vGlow;
        gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.18), vec3(1.0, 0.33, 0.12), vMark) * halo, halo * 0.75);
      }`,
  });
}

const matrix = new Matrix4();
const size = new Vector3();
const alongY = new Vector3();
const alongX = new Vector3();
const ground = new Vector3();
const UP = new Vector3(0, 1, 0);

export class CardMeshes {
  readonly object = new Group();
  private readonly cards: InstancedMesh;
  private readonly caster: InstancedMesh | null = null;
  private readonly shadows: InstancedMesh;
  private readonly glows: InstancedMesh;
  private readonly material: MeshStandardMaterial;
  private readonly face: InstancedBufferAttribute;
  private readonly state: InstancedBufferAttribute;
  /** How much of the glow is copper, 0..1. */
  private readonly mark: InstancedBufferAttribute;
  private readonly shadow: InstancedBufferAttribute;
  private readonly uniforms: CardUniforms;
  private textures: DeckTextures | null = null;
  private wantedDeck: DeckType | null = null;
  private printing: Promise<void> = Promise.resolve();
  private disposed = false;

  /** `fine`: the pictures of the cards; `coarse`: their form. */
  constructor(readonly capacity: number, private readonly fine: boolean, private readonly anisotropy: number, coarse = false) {
    this.uniforms = {
      uFaces: { value: null },
      uBack: { value: null },
    };
    const dynamic = (itemSize: number) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(capacity * itemSize), itemSize);
      attribute.setUsage(DynamicDrawUsage);
      return attribute;
    };
    this.face = dynamic(1);
    this.state = dynamic(4);
    this.mark = dynamic(1);
    this.shadow = dynamic(4);

    const geometry = createCardGeometry(coarse ? COARSE : undefined);
    geometry.setAttribute('aFace', this.face);
    geometry.setAttribute('aState', this.state);
    geometry.setAttribute('aMark', this.mark);
    this.material = createCardMaterial(this.uniforms);
    this.cards = new InstancedMesh(geometry, this.material, capacity);
    this.cards.receiveShadow = true;
    const depth = createCardDepthMaterial();
    if (coarse) this.caster = this.makeCaster(depth);
    const caster = this.caster ?? this.cards;
    caster.customDepthMaterial = depth;
    caster.castShadow = true;

    const shadowPlane = new PlaneGeometry(2, 2);
    shadowPlane.setAttribute('aShadow', this.shadow);
    this.shadows = new InstancedMesh(shadowPlane, shadowMaterial(), capacity);
    this.shadows.renderOrder = 1;

    const glowPlane = new PlaneGeometry(2, 2);
    glowPlane.setAttribute('aState', this.state);
    glowPlane.setAttribute('aMark', this.mark);
    this.glows = new InstancedMesh(glowPlane, glowMaterial(), capacity);
    // The glow sits right behind its card
    this.glows.instanceMatrix = this.cards.instanceMatrix;
    this.glows.renderOrder = 2;

    for (const mesh of [this.cards, this.shadows, this.glows]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.object.add(mesh);
    }
    this.object.name = 'cards';
  }

  /** What casts the cards' shadows without being seen: the same cards without their edges. */
  private makeCaster(material: MeshDepthMaterial): InstancedMesh {
    const geometry = createCardGeometry(COARSE, false);
    geometry.setAttribute('aState', this.state);
    // Unless it is told, three.js turns the side of a mesh's own depth material round with every picture, and the shadow flickers
    material.shadowSide = BackSide;
    const caster = new InstancedMesh(geometry, material, this.capacity);
    caster.instanceMatrix = this.cards.instanceMatrix;
    caster.frustumCulled = false;
    caster.layers.set(SHADOW_ONLY);
    this.object.add(caster);
    return caster;
  }

  /** Shows another deck; the old one stays until the new one is printed. Resolves when it is. */
  setDeck(deck: DeckType): Promise<void> {
    if (this.wantedDeck !== deck) {
      this.wantedDeck = deck;
      this.printing = this.print(deck);
    }
    return this.printing;
  }

  private async print(deck: DeckType): Promise<void> {
    const textures = await loadDeckTextures(deck, { fine: this.fine, anisotropy: this.anisotropy });
    if (this.disposed || this.wantedDeck !== deck) {
      textures.dispose();
      return;
    }
    this.textures?.dispose();
    this.textures = textures;
    this.uniforms.uFaces.value = textures.faces;
    this.uniforms.uBack.value = textures.back;
  }

  write(index: number, pose: Pose, look: CardLook): void {
    size.setScalar(look.visible ? pose.scale : 0);
    this.cards.setMatrixAt(index, matrix.compose(pose.position, pose.quaternion, size));
    this.face.setX(index, look.face);
    const { glow, mark } = look;
    this.state.setXYZW(index, pose.bend, pose.held, look.dim, Math.max(glow, mark));
    this.mark.setX(index, mark > 0 ? mark / (glow + mark) : 0);
    if (pose.held > 0.9) this.writeShadowBehind(index, pose, look.visible ? 1 : 0);
    else this.writeShadow(index, pose.position, pose.quaternion, look.visible ? look.shade : 0, pose.scale);
  }

  /** Cards in the player's hand darken whatever is right behind them: the next card, the table. */
  private writeShadowBehind(index: number, pose: Pose, strength: number): void {
    const { position, quaternion, scale } = pose;
    alongX.set(1, 0, 0).applyQuaternion(quaternion);
    alongY.set(0, 1, 0).applyQuaternion(quaternion);
    ground.set(0.03, -0.035, -behind(pose.bend) - 0.004).multiplyScalar(scale).applyQuaternion(quaternion).add(position);
    const halfX = CARD_W / 2;
    const halfY = CARD_H / 2;
    alongX.multiplyScalar((halfX + SHADOW_REACH) * scale);
    alongY.multiplyScalar((halfY + SHADOW_REACH) * scale);
    if (strength === 0) alongX.set(0, 0, 0);
    this.shadows.setMatrixAt(index, matrix.makeBasis(alongX, alongY, UP).setPosition(ground));
    this.shadow.setXYZW(index, halfX, halfY, 0.11, 0.42 * strength);
  }

  private writeShadow(index: number, position: Vector3, quaternion: Quaternion, strength: number, scale: number): void {
    alongX.set(1, 0, 0).applyQuaternion(quaternion).setY(0);
    alongY.set(0, 1, 0).applyQuaternion(quaternion).setY(0);
    const halfX = (alongX.length() * CARD_W * scale) / 2;
    const halfY = (alongY.length() * CARD_H * scale) / 2;
    const height = Math.max(0, position.y - overhang(quaternion, scale));
    const alpha = strength * 0.62 * Math.exp(-height * 1.5) * clamp01((3 - height) / 2);
    // The longer of the two gives the direction; a card on edge has only one
    if (halfY > halfX) alongX.crossVectors(alongY, UP);
    else alongY.crossVectors(UP, alongX);
    alongX.normalize().multiplyScalar(halfX + SHADOW_REACH);
    alongY.normalize().multiplyScalar(halfY + SHADOW_REACH);
    if (alpha < 0.004) alongX.set(0, 0, 0);
    matrix.makeBasis(alongX, alongY, UP).setPosition(ground.set(position.x, 0.004, position.z));
    this.shadows.setMatrixAt(index, matrix);
    this.shadow.setXYZW(index, halfX, halfY, 0.05 + height * 0.5, alpha);
  }

  /** Uploads what write() changed. */
  flush(): void {
    this.cards.instanceMatrix.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.face.needsUpdate = true;
    this.state.needsUpdate = true;
    this.mark.needsUpdate = true;
    this.shadow.needsUpdate = true;
  }

  dispose(): void {
    this.disposed = true;
    this.textures?.dispose();
    this.material.dispose();
    (this.caster ?? this.cards).customDepthMaterial?.dispose();
    for (const mesh of [this.cards, this.shadows, this.glows, ...(this.caster ? [this.caster] : [])]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    (this.shadows.material as ShaderMaterial).dispose();
    (this.glows.material as ShaderMaterial).dispose();
    this.object.removeFromParent();
  }
}
