// Less work for the light at the lower tiers: what is left out of the shaders, for
// which materials, and what casts no shadow because nobody could see it.

import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, ShaderChunk, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { framingFor } from '../stage/framing';
import { QUALITY } from '../stage/quality';
import { castInView } from './casters';
import { ClothMaterial } from './cloth';
import { FEW_READS, installSimplerLight, lightWith, NO_RIMS, outlined, SIMPLER } from './simplerLight';
import { installSoftShadows } from './softShadows';

/** What the preprocessor makes of a shader with these names defined, and nothing else decided. */
function chosen(source: string, defined: string[]): string {
  const out: string[] = [], open: boolean[] = [];
  for (const line of source.split('\n')) {
    const [, word, rest = ''] = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b\s*(.*)$/.exec(line) ?? [];
    const known = /^\w+$/.test(rest.trim()) && /SIMPLER|RIM|READS/.test(rest);
    if (word === 'ifdef' && known) open.push(defined.includes(rest.trim()));
    else if (word === 'if' || word === 'ifdef' || word === 'ifndef') open.push(rest.includes(SIMPLER) ? defined.includes(SIMPLER) : true);
    else if (word === 'else') open.push(!open.pop()!);
    else if (word === 'endif') open.pop();
    else if (open.every(Boolean)) out.push(line);
  }
  expect(open).toEqual([]);
  return out.join('\n');
}

const count = (text: string, part: string) => text.split(part).length - 1;

describe('the shaders of the tiers with less light', () => {
  const before = { ...ShaderChunk };
  beforeAll(() => {
    installSimplerLight();
    installSoftShadows();
    const once = { ...ShaderChunk };
    // Twice would put it in twice
    installSimplerLight();
    installSoftShadows();
    expect(ShaderChunk).toEqual(once);
  });

  it('have found their places in this version of three.js', () => {
    for (const [chunk, name] of [
      ['lights_physical_pars_fragment', SIMPLER], ['lights_fragment_begin', SIMPLER], ['lights_fragment_begin', NO_RIMS], ['shadowmap_pars_fragment', FEW_READS],
    ] as const) {
      expect(ShaderChunk[chunk]).not.toBe(before[chunk]);
      expect(ShaderChunk[chunk]).toContain(name);
    }
  });

  it('leave the lamps behind the opponent out where they are not wanted, with either formula', () => {
    const lamps = ShaderChunk.lights_fragment_begin;
    const all = 'i < NUM_SPOT_LIGHTS;', first = 'i < NUM_SPOT_LIGHT_SHADOWS;';
    for (const formula of [[], [SIMPLER]]) {
      expect(count(chosen(lamps, formula), all)).toBe(1);
      expect(count(chosen(lamps, formula), first)).toBe(0);
      expect(count(chosen(lamps, [...formula, NO_RIMS]), all)).toBe(0);
      expect(count(chosen(lamps, [...formula, NO_RIMS]), first)).toBe(1);
    }
  });

  it('light with the short formula only for the least light', () => {
    const formula = ShaderChunk.lights_physical_pars_fragment;
    expect(chosen(formula, [SIMPLER, FEW_READS, NO_RIMS])).toContain('return;');
    expect(chosen(formula, [FEW_READS, NO_RIMS])).toBe(chosen(formula, []));
  });

  it('read the shadow map nine times at most', () => {
    const [, short] = ShaderChunk.shadowmap_pars_fragment.split(`#ifdef ${FEW_READS}`);
    const filter = short.slice(0, short.indexOf('#else'));
    // Four in a loop, and where those do not agree five more
    expect(filter).toContain('i < 4;');
    expect(count(filter, 'for (')).toBe(1);
    expect(count(filter, 'texture( shadowMap,')).toBe(6);
  });

  it('are those of three.js for the full light', () => {
    const plain = (text: string) => text.replace(/IF_LIT /g, '').replace(/\s+/g, ' ').trim();
    expect(plain(chosen(ShaderChunk.lights_physical_pars_fragment, []))).toBe(plain(chosen(before.lights_physical_pars_fragment, [])));
    expect(plain(chosen(ShaderChunk.lights_fragment_begin, [])).replace(/#define IF_LIT ?/, '').trim()).toBe(plain(chosen(before.lights_fragment_begin, [])));
  });
});

describe('lightWith', () => {
  const lit = () => new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  const defines = (mesh: Mesh) => Object.keys((mesh.material as MeshStandardMaterial).defines ?? {}).filter((name) => name !== 'STANDARD');

  it.each([['full', []], ['less', [FEW_READS]], ['least', [SIMPLER, FEW_READS]]] as const)(
    'is for everything that is lit; the lamps behind him go on outlining the opponent, and with less light nobody else (%s)', (light, names) => {
      const cards = lit(), nose = lit(), hat = lit(), sky = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
      const opponent = new Group().add(nose);
      nose.add(hat);
      outlined(opponent);
      lightWith(light, new Group().add(cards, opponent, sky));
      expect(defines(cards)).toEqual(light === 'full' ? [] : [...names, NO_RIMS]);
      expect(defines(nose)).toEqual(names);
      expect(defines(hat)).toEqual(names);
      expect(defines(sky)).toEqual([]);
      // By himself, as he comes to a table that stands already
      const late = new Group().add(lit());
      outlined(late);
      lightWith(light, late);
      expect(defines(late.children[0] as Mesh)).toEqual(names);
    });

  it('changes from each to each, with a new program only for what is lit in another way', () => {
    const kinds = ['full', 'less', 'least'] as const;
    for (const from of kinds) for (const to of kinds) {
      const card = lit(), fresh = lit();
      lightWith(from, card);
      const { version } = card.material as MeshStandardMaterial;
      lightWith(to, card);
      lightWith(to, fresh);
      expect(defines(card)).toEqual(defines(fresh));
      expect((card.material as MeshStandardMaterial).defines).toHaveProperty('STANDARD');
      expect((card.material as MeshStandardMaterial).version - version).toBe(from === to ? 0 : 1);
    }
  });

  it('leaves the cloth its sheen with the full light only', () => {
    const look = { map: new Texture(), normalMap: new Texture(), shape: new Texture(), normalScale: 1, roughness: 1, sheen: new Color(1, 0, 0) };
    for (const level of ['low', 'medium', 'high'] as const) {
      expect(new ClothMaterial(look, level, { value: 0 }).sheen).toBe(QUALITY[level].light === 'full' ? 1 : 0);
    }
  });
});

describe('castInView', () => {
  const lamp = new Vector3(-2.5, 11, 3);
  const view = (width: number, height: number) => {
    const { fov, position, target } = framingFor(width / height);
    const camera = new PerspectiveCamera(fov, width / height, 0.3, 120);
    camera.position.fromArray(position);
    camera.lookAt(new Vector3().fromArray(target));
    return camera;
  };
  const thing = (x: number, z: number, casts = true) => {
    const mesh = new Mesh(new BoxGeometry(0.5, 1, 0.5), new MeshBasicMaterial());
    mesh.position.set(x, 0.5, z);
    mesh.castShadow = casts;
    return mesh;
  };

  it('spares the shadows of what stands beside a phone\'s picture, and gives them back to a wide window', () => {
    const middle = thing(0, 0), beside = thing(12, 0), never = thing(0, 0, false);
    const root = new Group().add(middle, beside, never);
    const casting = () => [middle, beside, never].map(({ castShadow }) => castShadow);
    castInView(root, lamp, view(411, 725));
    expect(casting()).toEqual([true, false, false]);
    castInView(root, lamp, view(2400, 725));
    expect(casting()).toEqual([true, true, false]);
    castInView(root, lamp, view(411, 725));
    expect(casting()).toEqual([true, false, false]);
  });

  it('keeps the shadow that falls into the picture from outside', () => {
    const camera = view(411, 725);
    // Just beyond the edge, on the side from which the light comes
    const edge = [...Array(200).keys()].map((i) => -i * 0.05).find((x) => Math.abs(new Vector3(x, 0.5, 0).project(camera).x) > 1.1)!;
    const near = thing(edge, 0);
    castInView(new Group().add(near), lamp, camera);
    expect(near.castShadow).toBe(true);
  });
});
