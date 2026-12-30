import { describe, expect, it } from 'vitest';
import { precachedAssets } from './precache';

const APP = ['BriscolaApp-CxyA12.js', 'framer-motion-Bq.js', 'index-B1.css', 'index-C2.js', 'winOdds.worker-DA.js'];

describe('precachedAssets', () => {
  it('leaves the 3D table to those who sit down at it', () => {
    const table = [
      'TableView-Ab.css', 'cards-CfX_4WAM.pack', 'furbo-Dq1.music', 'furbo.it-Zz.voice', 'gpt.en-Dv.voice', 'table3d-TableView-Qq.js', 'table3d-sculpt.worker-CQ.js', 'table3d-three-Rr.js',
    ];
    expect(precachedAssets([...APP, ...table].sort())).toEqual(APP);
  });

  it('leaves out the source maps of a build that is made to be looked into', () => {
    expect(precachedAssets(['BriscolaApp-CxyA12.js.map', ...APP, 'index-C2.js.map', 'table3d-three-Rr.js.map'])).toEqual(APP);
  });

  it('asks about every new kind of file', () => {
    expect(() => precachedAssets([...APP, 'cloth-Aa.webp'])).toThrow(/cloth-Aa\.webp/);
  });
});
