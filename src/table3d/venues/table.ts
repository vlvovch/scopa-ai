// The table: an old walnut top with a moulded edge, dressed in embroidered
// felt or in a cloth that hangs down over it.

import { Group } from 'three';
import type { ClothId } from '../contract';
import { BLUE_CHECK, RED_CHECK, checkedDress } from './checkedCloth';
import type { Dress, DressMaker, TableOptions } from './cloth';
import { ClothChange, Crossing } from './clothChange';
import { GREEN_FELT, NIGHT_FELT, WINE_FELT, feltDress } from './felt';
import { Pace } from './kit/pace';
import { texturesDrawn } from './kit/shaderTexture';
import { lemonDress } from './lemonCloth';
import type { TableObject } from './Venue';

const CLOTHS: Record<ClothId, DressMaker> = {
  green: feltDress(GREEN_FELT),
  wine: feltDress(WINE_FELT),
  night: feltDress(NIGHT_FELT),
  redCheck: checkedDress(RED_CHECK),
  blueCheck: checkedDress(BLUE_CHECK),
  lemon: lemonDress,
};

export async function createTable(options: TableOptions): Promise<TableObject> {
  const table = new Table(options);
  await table.ready;
  return table;
}

class Table implements TableObject {
  readonly object = new Group();
  /** The first cloth lies on the table. */
  readonly ready: Promise<void>;
  private dress: Dress | null = null;
  private crossing: Crossing | null = null;
  private readonly change: ClothChange;
  private readonly glow = { value: 0 };
  private wantedGlow = 0;
  private time = 0;

  constructor(options: TableOptions) {
    this.change = new ClothChange(
      async (cloth) => {
        const dress = await CLOTHS[cloth](options, this.glow, new Pace(options.renderer));
        await Promise.all([texturesDrawn(options.renderer), options.prepare?.(dress.object)]);
        return dress;
      },
      (dress) => this.lay(dress),
    );
    this.ready = this.change.ask(options.cloth);
  }

  setCloth(cloth: ClothId): Promise<void> {
    return this.change.ask(cloth);
  }

  private lay(dress: Dress): void {
    this.endCrossing();
    this.crossing = this.dress && new Crossing(this.dress, dress);
    this.dress = dress;
    this.object.add(dress.object);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.endCrossing();
  }

  private endCrossing(): void {
    this.crossing?.end();
    this.crossing = null;
  }

  setDropGlow(amount: number): void {
    this.wantedGlow = Math.min(1, Math.max(0, amount));
  }

  update(dt: number): void {
    if (this.crossing && !this.crossing.update(dt)) this.crossing = null;
    this.time += dt;
    const { glow } = this;
    const breath = 0.92 + 0.08 * Math.sin(this.time * 3.2);
    glow.value += (this.wantedGlow * breath - glow.value) * (1 - Math.exp(-9 * dt));
    if (this.wantedGlow === 0 && glow.value < 0.002) glow.value = 0;
  }

  dispose(): void {
    this.change.close();
    this.endCrossing();
    this.dress?.dispose();
    this.object.removeFromParent();
  }
}
