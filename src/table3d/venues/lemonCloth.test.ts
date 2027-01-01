// The lemons and the tiles on the opponent's side stay in sight, however many
// rows of cards lie on the table.
import { expect, it } from 'vitest';
import { layoutFor, tablePose } from '../cards/layout';
import { CARD_H, CARD_W } from '../space';
import { FAR_BORDER } from './lemonCloth';

const WINDOWS = [[360, 640], [390, 844], [430, 932], [768, 1024], [820, 1180], [900, 1000], [640, 360], [844, 390], [1024, 768], [1280, 720], [1440, 900], [2560, 1080]] as const;

it.each(WINDOWS)('no row of cards lies on the far border of the lemon cloth, %i x %i', (width, height) => {
  for (const grid of layoutFor(width / height, 'scopa').grids) {
    for (let i = 0; i < grid.rows * grid.cols; i++) {
      for (const id of ['cups-1', 'swords-7', 'coins-10']) {
        const { z, yaw, scale } = tablePose(grid, { row: Math.floor(i / grid.cols), col: i % grid.cols }, id);
        const reach = ((Math.abs(Math.cos(yaw)) * CARD_H + Math.abs(Math.sin(yaw)) * CARD_W) * scale) / 2;
        expect(z - reach, `${grid.rows} x ${grid.cols}, place ${i + 1}`).toBeGreaterThan(FAR_BORDER);
      }
    }
  }
});
