// The light over the table: one recipe per venue, one rig for all.

import {
  BackSide,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  type ColorRepresentation,
  type Texture,
  type Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { QualityLevel } from '../contract';
import { SHADOW_ONLY } from '../space';
import { rehearse } from '../stage/programs';
import { QUALITY } from '../stage/quality';
import { installSimplerLight } from './simplerLight';
import { SHADOW_FAR, SHADOW_NEAR, installSoftShadows } from './softShadows';

type Vec3 = readonly [number, number, number];

/** A glowing panel of the environment map, seen from the table in direction `at`. */
export interface EnvironmentCard {
  at: Vec3;
  size: readonly [number, number];
  color: ColorRepresentation;
  intensity: number;
}

export interface EnvironmentRecipe {
  /** Colours of the surroundings: overhead, at eye level, below. */
  zenith: ColorRepresentation;
  horizon: ColorRepresentation;
  floor: ColorRepresentation;
  cards: EnvironmentCard[];
  intensity: number;
}

export interface BeamRecipe {
  color: ColorRepresentation;
  intensity: number;
  position: Vec3;
  target: Vec3;
  /** Half angle of the cone, degrees. */
  angle: number;
  penumbra: number;
  /** How much the opponent's accent colours this light (0..1). */
  accent?: number;
}

export interface LightingRecipe {
  /** The lamp over the table: the only light that casts shadows. */
  key: BeamRecipe & { /** Radius of the wide shadow filter, world units. */ softness: number };
  /** Even light from the player's side, for the opponent's face and the player's own cards. */
  fill: { color: ColorRepresentation; intensity: number; position: Vec3 };
  /** Light from behind that outlines the opponent. */
  rims: BeamRecipe[];
  ambient: { sky: ColorRepresentation; ground: ColorRepresentation; intensity: number };
  environment: EnvironmentRecipe;
}

/** Renders a few glowing panels in a coloured room into a filtered environment map. */
async function buildEnvironment(renderer: WebGLRenderer, recipe: EnvironmentRecipe): Promise<WebGLRenderTarget> {
  const scene = new Scene();
  const room = new Mesh(
    new SphereGeometry(20, 32, 24),
    new ShaderMaterial({
      side: BackSide,
      uniforms: {
        zenith: { value: new Color(recipe.zenith) },
        horizon: { value: new Color(recipe.horizon) },
        ground: { value: new Color(recipe.floor) },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 zenith, horizon, ground; varying vec3 vDir;
        void main() {
          float y = normalize(vDir).y;
          vec3 c = mix(horizon, y > 0.0 ? zenith : ground, smoothstep(0.0, 0.7, abs(y)));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  scene.add(room);
  for (const card of recipe.cards) {
    const panel = new Mesh(
      new PlaneGeometry(card.size[0], card.size[1]),
      new MeshBasicMaterial({ color: new Color(card.color).multiplyScalar(card.intensity) }),
    );
    panel.position.fromArray(card.at);
    panel.lookAt(0, 0, 0);
    scene.add(panel);
  }
  const generator = new PMREMGenerator(renderer);
  const draw = () => generator.fromScene(scene, 0.015, 0.1, 100);
  await rehearse(renderer, () => draw().dispose());
  const target = draw();
  generator.dispose();
  scene.traverse((node) => {
    if (node instanceof Mesh) {
      node.geometry.dispose();
      (node.material as MeshBasicMaterial).dispose();
    }
  });
  return target;
}

/** Half angle of the shadow camera, degrees: the table and the opponent, but not the edges of the light. */
const SHADOW_ANGLE = 34;

/** The swell after a big moment: up in a tenth of a second, gone after about a second and a half. */
const FLASH_ATTACK = 16;
const FLASH_FADE = 2.1;

export class LightingRig {
  readonly object = new Group();
  readonly environment: Texture;
  readonly environmentIntensity: number;
  /** 0..1, fades by itself; venues let their own lamps follow it. */
  flashLevel = 0;
  private flashTarget = 0;

  private readonly key: SpotLight;
  private readonly rims: { light: SpotLight; base: Color; accent: number; intensity: number }[];

  static async make(renderer: WebGLRenderer, quality: QualityLevel, recipe: LightingRecipe, accent: Color): Promise<LightingRig> {
    installSoftShadows();
    installSimplerLight();
    return new LightingRig(await buildEnvironment(renderer, recipe.environment), quality, recipe, accent);
  }

  private constructor(private readonly environmentTarget: WebGLRenderTarget, quality: QualityLevel, private readonly recipe: LightingRecipe, accent: Color) {
    this.key = beam(recipe.key);
    const { shadow } = this.key;
    this.key.castShadow = true;
    shadow.camera.near = SHADOW_NEAR;
    shadow.camera.far = SHADOW_FAR;
    shadow.bias = -0.00012;
    shadow.normalBias = 0.012;
    shadow.focus = SHADOW_ANGLE / recipe.key.angle;
    shadow.camera.layers.enable(SHADOW_ONLY);
    this.setQuality(quality);
    const fill = new DirectionalLight(recipe.fill.color, recipe.fill.intensity);
    fill.position.fromArray(recipe.fill.position);
    const ambient = new HemisphereLight(recipe.ambient.sky, recipe.ambient.ground, recipe.ambient.intensity);
    this.object.add(this.key, this.key.target, fill, ambient);
    this.rims = recipe.rims.map((rim) => {
      const light = beam(rim);
      this.object.add(light, light.target);
      return { light, base: new Color(rim.color), accent: rim.accent ?? 0, intensity: rim.intensity };
    });
    this.environment = environmentTarget.texture;
    this.environmentIntensity = recipe.environment.intensity;
    this.setAccent(accent);
  }

  /** Three.js fits the shadow map itself to the new size with the next frame. */
  setQuality(quality: QualityLevel): void {
    const { key } = this.recipe;
    const size = QUALITY[quality].shadowMapSize;
    // The filter radius is given in texels; keep the same width at every resolution.
    const covered = 2 * Math.tan((SHADOW_ANGLE * Math.PI) / 180) * Math.hypot(...key.position);
    this.key.shadow.mapSize.set(size, size);
    this.key.shadow.radius = (key.softness / covered) * size;
  }

  setAccent(accent: Color): void {
    for (const rim of this.rims) rim.light.color.copy(rim.base).lerp(accent, rim.accent);
  }

  flash(strength: number): void {
    this.flashTarget = Math.max(this.flashTarget, Math.min(1, strength));
  }

  update(dt: number): void {
    if (this.flashTarget === 0 && this.flashLevel === 0) return;
    this.flashTarget *= Math.exp(-dt * FLASH_FADE);
    this.flashLevel += (this.flashTarget - this.flashLevel) * (1 - Math.exp(-dt * FLASH_ATTACK));
    if (this.flashTarget < 0.004) this.flashTarget = this.flashLevel = 0;
    this.key.intensity = this.recipe.key.intensity * (1 + this.flashLevel * 0.13);
    for (const rim of this.rims) rim.light.intensity = rim.intensity * (1 + this.flashLevel * 1.2);
  }

  /** Where the light over the table comes from. */
  get lamp(): Vector3 {
    return this.key.position;
  }

  /** Installs the environment map; returns the function that takes it away again. */
  enter(scene: Scene): () => void {
    const previous = scene.environment;
    const previousIntensity = scene.environmentIntensity;
    scene.environment = this.environment;
    scene.environmentIntensity = this.environmentIntensity;
    return () => {
      scene.environment = previous;
      scene.environmentIntensity = previousIntensity;
    };
  }

  dispose(): void {
    this.key.dispose();
    for (const rim of this.rims) rim.light.dispose();
    this.environmentTarget.dispose();
  }
}

function beam(recipe: BeamRecipe): SpotLight {
  const light = new SpotLight(recipe.color, recipe.intensity, 0, (recipe.angle * Math.PI) / 180, recipe.penumbra, 2);
  light.position.fromArray(recipe.position);
  light.target.position.fromArray(recipe.target);
  return light;
}
