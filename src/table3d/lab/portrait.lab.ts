// The opponents' portraits for the start screen (table3d/ui/portraits/),
// taken from the figures of the game: all in the same light, on nothing.
// scripts/portraits/make.ts opens this page and writes the files, and with
// each portrait the tiny soft one that stands in until it has come.
//
//   who=furbo,esperto   only these; default all
//   save                sends the pictures to the script
//   wait                takes none by itself, to try things out from the console
//
// A figure that has changed needs nothing here but another run. To change how
// one looks at the player, change SITTINGS: mood, performance and moment (as
// in lab=character), where it looks, and what the picture shows.

import {
  Color, DirectionalLight, HalfFloatType, HemisphereLight, Mesh, NoBlending, PerspectiveCamera, PMREMGenerator, Scene, ShaderMaterial,
  UnsignedByteType, Vector3, WebGLRenderTarget, type Material, type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { createCharacter } from '../characters';
import type { Character } from '../characters/Character';
import type { Act, Mood } from '../contract';
import { FULL_WINDOW } from '../stage/grade';
import { PORTRAIT_SIZE, PORTRAITS, type SitterId } from '../ui/portraits';
import type { LabContext } from './main';

interface Sitting {
  mood: Mood;
  /** How much of the mood shows, 0..1. */
  strength?: number;
  act?: Act;
  take?: number;
  /** Seconds after the act (or the mood) at which the picture is taken. */
  at: number;
  /** Where it looks, from its own seat; the camera is at about [0, 5, 20]. */
  look: [number, number, number];
  /** Degrees by which the camera stands to its left, and above it. */
  turn: number;
  above: number;
  /** Middle and height of what the picture shows, from its own seat. */
  middle: [number, number];
  height: number;
}

const PLAYER: Sitting['look'] = [0, 5, 20];

const SITTINGS: Record<SitterId, Sitting> = {
  // Glad that somebody sits down. Not in the middle of a great joy: her pupils are so wide then that little is left of the brown
  scimmietta: { mood: 'happy', at: 2, look: PLAYER, turn: 14, above: 4, middle: [0, 3.5], height: 3.5 },
  // One brow up, and a look from the side: he has seen your cards
  furbo: { mood: 'smug', at: 3.1, look: [-9, 5, 14], turn: -16, above: 3, middle: [0.18, 3.68], height: 3.6 },
  // Over his glasses
  esperto: { mood: 'smug', act: 'gloat', at: 0.7, look: PLAYER, turn: 14, above: 3, middle: [0.35, 3.66], height: 3.5 },
  claude: { mood: 'happy', at: 2, look: PLAYER, turn: -14, above: 4, middle: [0.12, 3.4], height: 2.8 },
  // Somewhere else
  gemini: { mood: 'neutral', at: 2.5, look: [-7, 8, 14], turn: 16, above: 4, middle: [0, 3.55], height: 2.9 },
  gpt: { mood: 'neutral', at: 2, look: PLAYER, turn: -14, above: 4, middle: [0, 3.3], height: 2.8 },
  openrouter: { mood: 'happy', at: 2, look: PLAYER, turn: 14, above: 4, middle: [0.3, 3.65], height: 3.1 },
  apple: { mood: 'happy', at: 2.6, look: PLAYER, turn: -14, above: 4, middle: [0.2, 3], height: 2.7 },
};

/** Drawn so many times larger, and then made smaller: whiskers and seams need it. */
const FINER = 4;
/** A long lens, as for any portrait. */
const LENS = 14;

export default async function portrait({ stage, params, container, button }: LabContext) {
  const { renderer } = stage;
  const studio = lightedStudio(renderer);
  const film = new Film(renderer, PORTRAIT_SIZE.width, PORTRAIT_SIZE.height);
  const wall = document.createElement('div');
  wall.style.cssText = 'position:absolute;inset:0;overflow:auto;background:#1a3227;padding:16px;display:flex;flex-wrap:wrap;gap:12px;align-content:flex-start';
  container.appendChild(wall);

  const figures = new Map<SitterId, Character>();
  const clocks = new Map<SitterId, number>();
  const take = async (id: SitterId, sitting: Sitting = SITTINGS[id]): Promise<Blob> => {
    let figure = figures.get(id);
    if (!figure) {
      figure = await createCharacter(id, { quality: 'high' });
      figure.setHandCount(0);
      figures.set(id, figure);
    }
    studio.add(figure.object);
    figure.setMood(sitting.mood, sitting.strength);
    figure.lookAt(new Vector3(...sitting.look));
    let time = clocks.get(id) ?? 0;
    const wait = (sec: number) => {
      for (const end = time + sec; time < end; time += 1 / 60) figure.update(1 / 60, time);
    };
    if (sitting.act) {
      wait(1.5);
      figure.react(sitting.act, sitting.take ?? 0);
    }
    wait(sitting.at);
    clocks.set(id, time);
    const picture = await film.expose(studio, cameraFor(sitting));
    figure.object.removeFromParent();
    return picture;
  };
  window.__lab.take = take;
  window.__lab.sittings = SITTINGS;

  const show = (id: SitterId, picture: Blob, soft: Blob) => {
    const url = URL.createObjectURL(picture);
    const card = document.createElement('div');
    card.style.cssText = 'font-size:12px';
    card.innerHTML = `<img src="${url}" style="display:block;height:288px"><img src="${url}" style="height:72px">
      <img src="${URL.createObjectURL(soft)}" style="height:72px;filter:blur(1.6px)"> ${id}, ${(picture.size / 1000).toFixed(1)} kB, ${soft.size} bytes`;
    wall.appendChild(card);
  };
  const run = async (who: SitterId[]) => {
    wall.replaceChildren();
    for (const id of who) {
      const picture = await take(id);
      const soft = await soften(picture);
      show(id, picture, soft);
      if (!params.has('save')) continue;
      await fetch(`/portrait/${id}.soft`, { method: 'POST', body: soft });
      await fetch(`/portrait/${id}`, { method: 'POST', body: picture });
    }
  };
  const who = (params.get('who')?.split(',') ?? Object.keys(PORTRAITS)) as SitterId[];
  button('again', () => void run(who));
  // From the console: await __lab.take('furbo', { ...__lab.sittings.furbo, act: 'gloat', at: 1 })
  if (params.has('wait')) return;
  await run(who).catch(async (error: unknown) => {
    if (params.has('save')) await fetch('/portrait/failed', { method: 'POST', body: String((error as Error).stack ?? error) });
    throw error;
  });
}

/** The soft one is so many times smaller: enough to know who it is, little enough for a place in the games' scripts. */
const SOFTER = 8;

/** From the finished file: whoever sees the one after the other shall not see them move. */
async function soften(picture: Blob): Promise<Blob> {
  const [width, height] = [PORTRAIT_SIZE.width / SOFTER, PORTRAIT_SIZE.height / SOFTER];
  const small = await createImageBitmap(await createImageBitmap(picture), { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d')!;
  context.drawImage(small, 0, 0);
  // Transparency is stored without loss, and would be half of the bytes: four steps of it do
  const pixels = context.getImageData(0, 0, width, height);
  for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = Math.round(pixels.data[i] / 85) * 85;
  context.putImageData(pixels, 0, 0);
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.2 });
}

function cameraFor({ turn, above, middle, height }: Sitting): PerspectiveCamera {
  const camera = new PerspectiveCamera(LENS, PORTRAIT_SIZE.width / PORTRAIT_SIZE.height, 1, 100);
  const away = height / 2 / Math.tan((LENS * Math.PI) / 360);
  const [round, up] = [turn, above].map((deg) => (deg * Math.PI) / 180);
  // The middle lies in the plane that the camera sees straight on
  const target = new Vector3(middle[0] * Math.cos(round), middle[1], -middle[0] * Math.sin(round));
  camera.position.set(Math.sin(round) * Math.cos(up), Math.sin(up), Math.cos(round) * Math.cos(up)).multiplyScalar(away).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

/** Warm from above, cool from behind: the light of the table (docs/table3d.md, Art direction), without a place. */
function lightedStudio(renderer: WebGLRenderer): Scene {
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  const key = new DirectionalLight(0xffe6c4, 2.3);
  key.position.set(-6, 12, 10);
  key.target.position.set(0, 3, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
  const rim = new DirectionalLight(0xa9c2ff, 2.6);
  rim.position.set(7, 7, -9);
  rim.target.position.set(0, 3.5, 0);
  scene.add(new HemisphereLight(0xffe9d2, 0x35504a, 0.7), key, key.target, rim, rim.target);
  return scene;
}

/** Light to picture as in stage/grade.ts, but with nothing behind the figure, and none of what belongs to a whole window. */
class Film {
  private readonly light: WebGLRenderTarget;
  /** The same on white, for hair (expose). */
  private readonly onWhite: WebGLRenderTarget;
  private readonly print: WebGLRenderTarget;
  private readonly quad: FullScreenQuad;

  constructor(private readonly renderer: WebGLRenderer, private readonly width: number, private readonly height: number) {
    const size = [width * FINER, height * FINER] as const;
    this.light = new WebGLRenderTarget(...size, { type: HalfFloatType, samples: 4 });
    this.onWhite = this.light.clone();
    this.print = new WebGLRenderTarget(...size, { type: UnsignedByteType, depthBuffer: false });
    this.quad = new FullScreenQuad(new ShaderMaterial({
      uniforms: { light: { value: this.light.texture }, onWhite: { value: this.onWhite.texture }, hairy: { value: false }, toneMappingExposure: { value: 1 } },
      vertexShader: FULL_WINDOW,
      fragmentShader: /* glsl */ `
        uniform sampler2D light, onWhite;
        uniform bool hairy;
        varying vec2 vUv;
        #include <tonemapping_pars_fragment>
        void main() {
          vec4 seen = texture2D(light, vUv);
          if (hairy) {
            vec3 through = texture2D(onWhite, vUv).rgb - seen.rgb;
            seen.a = clamp(1.0 - (through.r + through.g + through.b) / 3.0, 0.0, 1.0);
          }
          vec3 c = sRGBTransferOETF(vec4(NeutralToneMapping(seen.rgb / max(seen.a, 1e-3)), 1.0)).rgb;
          c = clamp(c, 0.0, 1.0);
          gl_FragColor = vec4(mix(c, c * c * (3.0 - 2.0 * c), 0.12), clamp(seen.a, 0.0, 1.0));
        }`,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: NoBlending,
    }));
  }

  /**
   * How much of a point is covered is in alpha, but not with hair (nor with GPT's black glass): that writes there
   * how much of itself is to be drawn, and would come out half transparent and too bright in the middle of the
   * figure. What shows through it tells a second picture, on white.
   */
  async expose(scene: Scene, camera: PerspectiveCamera): Promise<Blob> {
    const { renderer, light, onWhite, print, quad } = this;
    let hairy = false;
    scene.traverse((node) => (hairy ||= node instanceof Mesh && (node.material as Material).alphaToCoverage));
    (quad.material as ShaderMaterial).uniforms.hairy.value = hairy;
    const [before, alpha] = [renderer.getClearColor(new Color()), renderer.getClearAlpha()];
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(light);
    renderer.clear();
    renderer.render(scene, camera);
    if (hairy) {
      renderer.setClearColor(0xffffff, 1);
      renderer.setRenderTarget(onWhite);
      renderer.clear();
      renderer.render(scene, camera);
    }
    renderer.setRenderTarget(print);
    quad.render(renderer);
    const { width, height } = print;
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(print, 0, 0, width, height, pixels);
    renderer.setRenderTarget(null);
    renderer.setClearColor(before, alpha);

    // The first row is the lowest one
    const image = new ImageData(width, height);
    for (let y = 0; y < height; y++) image.data.set(pixels.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
    // By way of a canvas, which stores colours times alpha: otherwise the edges would get a dark fringe
    const large = new OffscreenCanvas(width, height);
    large.getContext('2d')!.putImageData(image, 0, 0);
    const small = await createImageBitmap(large, { resizeWidth: this.width, resizeHeight: this.height, resizeQuality: 'high' });
    const canvas = new OffscreenCanvas(this.width, this.height);
    canvas.getContext('2d')!.drawImage(small, 0, 0);
    return canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
  }
}
