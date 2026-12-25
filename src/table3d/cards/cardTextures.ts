// The printed sides of the cards: the deck's images on card stock, collected
// in one texture (a card is a cell of it), and the back.

import {
  CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, type Texture,
} from 'three';
import { assetUrl } from '../../assetUrl';
import type { DeckType, Suit, TableCard } from '../contract';

const SUITS: readonly Suit[] = ['coins', 'cups', 'swords', 'clubs'];
export const FACE_COLS = 10;
export const FACE_ROWS = SUITS.length;

/** Card stock: printed whites take on this tone. */
const PAPER = '#fcf5e8';
/** Width of a card in the texture; the artwork is about 210 pixels wide at most. */
const CELL_W = { fine: 384, coarse: 256 };
const CELL_ASPECT = 5 / 3;

/** The card's place in the face texture. */
export const faceIndex = (card: Pick<TableCard, 'suit' | 'value'>): number =>
  SUITS.indexOf(card.suit) * FACE_COLS + card.value - 1;

export interface DeckTextures {
  faces: Texture;
  back: Texture;
  dispose(): void;
}

/** Lets the page breathe between two chunks of work. */
function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

async function loadImage(url: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

function canvas2d(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

/** Tint what was printed on pure white with the tone of the paper. */
function age(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = PAPER;
  ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = 'source-over';
}

const SUIT_INK: Record<Suit, string> = { coins: '#b8860b', cups: '#b3261e', swords: '#1f4e79', clubs: '#2e6b34' };

/** A plain but readable face for artwork that did not load. */
function drawFallbackFace(ctx: CanvasRenderingContext2D, suit: Suit, value: number, w: number, h: number): void {
  const ink = SUIT_INK[suit];
  ctx.strokeStyle = ink;
  ctx.lineWidth = w * 0.012;
  ctx.strokeRect(w * 0.07, h * 0.045, w * 0.86, h * 0.91);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${w * 0.62}px Georgia, serif`;
  ctx.fillText(String(value), w / 2, h * 0.4);
  drawSuit(ctx, suit, w / 2, h * 0.74, w * 0.15);
}

function drawSuit(ctx: CanvasRenderingContext2D, suit: Suit, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = r * 0.28;
  ctx.lineCap = 'round';
  ctx.beginPath();
  switch (suit) {
    case 'coins':
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.moveTo(r * 0.45, 0);
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      break;
    case 'cups':
      ctx.moveTo(-r * 0.8, -r);
      ctx.quadraticCurveTo(-r * 0.7, r * 0.3, 0, r * 0.3);
      ctx.quadraticCurveTo(r * 0.7, r * 0.3, r * 0.8, -r);
      ctx.closePath();
      ctx.moveTo(0, r * 0.3);
      ctx.lineTo(0, r);
      ctx.moveTo(-r * 0.6, r);
      ctx.lineTo(r * 0.6, r);
      break;
    case 'swords':
      ctx.moveTo(0, -r * 1.1);
      ctx.lineTo(0, r * 1.1);
      ctx.moveTo(-r * 0.6, r * 0.45);
      ctx.lineTo(r * 0.6, r * 0.45);
      break;
    case 'clubs':
      ctx.moveTo(-r * 0.5, r);
      ctx.lineTo(r * 0.25, -r * 0.5);
      ctx.moveTo(r * 0.55, -r * 0.75);
      ctx.arc(r * 0.35, -r * 0.75, r * 0.2, 0, Math.PI * 2);
      break;
  }
  ctx.stroke();
  ctx.restore();
}

function drawFallbackBack(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#23405f';
  ctx.fillRect(w * 0.05, h * 0.03, w * 0.9, h * 0.94);
  ctx.strokeStyle = '#d9c9a3';
  ctx.lineWidth = w * 0.01;
  for (let i = -h; i < w; i += w * 0.09) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.moveTo(i + h, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
  }
}

function finish(texture: CanvasTexture, anisotropy: number): CanvasTexture {
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Loads a deck's 41 images and prints them; never fails, missing images get a plain face. */
export async function loadDeckTextures(deck: DeckType, options: { fine: boolean; anisotropy: number }): Promise<DeckTextures> {
  const w = options.fine ? CELL_W.fine : CELL_W.coarse;
  const h = Math.round(w * CELL_ASPECT);
  const cards = SUITS.flatMap((suit) => Array.from({ length: FACE_COLS }, (_, i) => ({ suit, value: i + 1 })));
  const backLoading = loadImage(assetUrl(`/cards/${deck}/back.webp`));
  const loading = cards.map(({ suit, value }) => loadImage(assetUrl(`/cards/${deck}/${suit}-${value}.webp`)));

  const faces = canvas2d(w * FACE_COLS, h * FACE_ROWS);
  faces.fillStyle = '#fff';
  faces.fillRect(0, 0, faces.canvas.width, faces.canvas.height);
  let started = performance.now();
  for (let i = 0; i < cards.length; i++) {
    const image = await loading[i];
    if (performance.now() - started > 12) {
      await breathe();
      started = performance.now();
    }
    faces.save();
    faces.translate((i % FACE_COLS) * w, Math.floor(i / FACE_COLS) * h);
    if (image) faces.drawImage(image, 0, 0, w, h);
    else drawFallbackFace(faces, cards[i].suit, cards[i].value, w, h);
    faces.restore();
  }
  age(faces, 0, 0, faces.canvas.width, faces.canvas.height);
  await breathe();

  const back = canvas2d(w, h);
  back.fillStyle = '#fff';
  back.fillRect(0, 0, w, h);
  const backImage = await backLoading;
  if (backImage) back.drawImage(backImage, 0, 0, w, h);
  else drawFallbackBack(back, w, h);
  age(back, 0, 0, w, h);

  const textures = [faces, back].map((ctx) => finish(new CanvasTexture(ctx.canvas), options.anisotropy));
  return {
    faces: textures[0],
    back: textures[1],
    dispose() {
      textures.forEach((texture) => texture.dispose());
    },
  };
}
