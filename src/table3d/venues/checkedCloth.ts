// The checked cloth of a trattoria: woven cotton, white and one colour.

import { Color } from 'three';
import { ClothMaterial, hangingDress, type DressMaker } from './cloth';
import { CHECK_TILE, checkedTextures, clothShape } from './tableTextures';

export interface CheckColors {
  /** Linear colour of the dyed threads, and of the undyed ones. */
  dyed: string;
  plain: string;
  /** The playing area fades towards this colour, about the mean of the pattern. */
  faded: { color: Color; amount: number };
  sheen: Color;
}

export const RED_CHECK: CheckColors = {
  dyed: 'vec3(0.3, 0.016, 0.014)',
  plain: 'vec3(0.46, 0.38, 0.27)',
  faded: { color: new Color(0.21, 0.092, 0.066), amount: 0.45 },
  sheen: new Color(0.1, 0.08, 0.07),
};

export const BLUE_CHECK: CheckColors = {
  dyed: 'vec3(0.008, 0.075, 0.3)',
  plain: 'vec3(0.38, 0.43, 0.46)',
  // Bluer than the mean, and more of it: grey squares would come too close to the card backs
  faded: { color: new Color(0.02, 0.105, 0.29), amount: 0.7 },
  sheen: new Color(0.06, 0.08, 0.11),
};

export const checkedDress =
  (colors: CheckColors): DressMaker =>
  async ({ renderer, quality }, glow, pace) => {
    const cotton = checkedTextures(renderer, colors);
    await pace.turn();
    const shape = clothShape(renderer, true);
    await pace.turn();
    const cloth = new ClothMaterial(
      { ...cotton, shape, normalScale: 0.8, roughness: 0.9, sheen: colors.sheen, faded: colors.faded },
      quality,
      glow,
    );
    return hangingDress(cloth, CHECK_TILE, [cotton.map, cotton.normalMap, shape]);
  };
