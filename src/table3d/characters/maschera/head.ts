// Rialto wears a teal Venetian half-mask. All positions are relative to the head.

import { SurfaceProbe } from '../sculpt/place';
import { blend, ellipsoid, halfSpace, join, loft, slab, sphere, tube, torus, type Shape } from '../sculpt/sdf';
import type { Morph } from '../sculpt/morph';
import type { SculptPart } from '../sculpt/sculptor';
import type { BodyPlan, EyePlan } from '../rig/body';
import { ENAMEL, GILT, HAIR, RUBY, SKIN } from './materials';

export const EYE: EyePlan = { at: [0.335, 0.087, 0.54], radius: 0.257 };

type Stroke = readonly (readonly [number, number, number])[];

/** Lay gold wire or the line of the lips onto a curved surface, as seen from the front. */
function trace(probe: SurfaceProbe, points: Stroke, offset = 0, steps = 4): Shape {
  return tube(
    points.map(([x, y, r]) => {
      const { at } = probe.hit([x, y, 3], [0, 0, -1]);
      return [x, y, at[2] + offset, r] as const;
    }),
    steps,
  );
}

const EYE_HOLE = [
  [-0.185, -0.015],
  [-0.139, 0.074],
  [-0.058, 0.111],
  [0.046, 0.098],
  [0.139, 0.066],
  [0.205, 0.019],
  [0.146, -0.038],
  [0.052, -0.068],
  [-0.054, -0.074],
  [-0.142, -0.049],
] as const;
const opening = (grow: number): Shape => slab(EYE_HOLE, 0.68, 0.014, 5).grow(grow).at(EYE.at[0], EYE.at[1], 1.08).mirrored();

/** The mask follows the same cheekbones and nose as the face underneath it. */
function face() {
  const bone = loft(
    0.99,
    [
      [-0.96, 0.163, 0.65, 0.25, 0.49],
      [-0.91, 0.272, 0.71, -0.04, 0.361],
      [-0.75, 0.49, 0.765, -0.335, 0.17],
      [-0.556, 0.609, 0.801, -0.567, 0.128],
      [-0.29, 0.718, 0.818, -0.752, 0.086],
      [-0.114, 0.773, 0.833, -0.85, 0.04],
      [0.111, 0.759, 0.808, -0.91, -0.025],
      [0.39, 0.774, 0.84, -0.889, -0.008],
      [0.66, 0.698, 0.71, -0.76, -0.027],
      [0.9, 0.421, 0.413, -0.451, -0.023],
    ],
    2.32,
  );
  const cheeks = ellipsoid(0.247, 0.216, 0.18).rotate(0, 12, 0).at(0.388, -0.195, 0.589).mirrored();
  const nose = blend(
    0.049,
    tube([[0, 0.206, 0.793, 0.08], [0, -0.016, 0.872, 0.089], [0, -0.205, 0.972, 0.081]], 5),
    ellipsoid(0.107, 0.083, 0.087).at(0, -0.205, 0.979),
    ellipsoid(0.057, 0.042, 0.078).at(0.108, -0.241, 0.894).mirrored(),
  ).cut(0.024, ellipsoid(0.041, 0.028, 0.058).rotate(-26, 0, 12).at(0.084, -0.3, 0.953).mirrored());
  const solid = blend(0.08, blend(0.165, bone, cheeks, ellipsoid(0.255, 0.13, 0.119).at(0, -0.782, 0.62)), nose);
  const p = new SurfaceProbe(solid);
  const smile: Stroke = [
    [-0.279, -0.412, 0.011],
    [-0.211, -0.448, 0.016],
    [-0.106, -0.485, 0.018],
    [0, -0.496, 0.02],
    [0.111, -0.483, 0.02],
    [0.219, -0.445, 0.015],
    [0.281, -0.398, 0.01],
  ];
  const lower = trace(
    p,
    [
      [-0.196, -0.489, 0.013],
      [-0.082, -0.541, 0.034],
      [0.026, -0.547, 0.034],
      [0.137, -0.514, 0.034],
      [0.214, -0.464, 0.01],
    ],
    -0.024,
    6,
  );
  const upper = trace(
    p,
    [
      [-0.237, -0.438, 0.012],
      [-0.123, -0.469, 0.023],
      [-0.049, -0.463, 0.031],
      [0, -0.477, 0.03],
      [0.053, -0.463, 0.03],
      [0.145, -0.453, 0.022],
      [0.24, -0.42, 0.011],
    ],
    -0.015,
    5,
  );
  const shape = blend(0.05, solid, lower, upper)
    .skin(SKIN)
    .paint(ellipsoid(0.234, 0.138, 0.12).at(0.497, -0.244, 0.689).mirrored(), { color: 0xd36a59 }, 0.155, 0.36)
    .paint(lower, { color: 0xbe5957 }, 0.051, 0.64)
    .paint(upper, { color: 0xb0483b }, 0.042, 0.74)
    .paint(ellipsoid(0.056, 0.034, 0.07).at(0.09, -0.285, 0.954).mirrored(), { color: 0x7f392c }, 0.025, 0.67)
    .cut(0.025, opening(0.002).skin({ ...SKIN, color: 0x853925 }));
  const mouth = trace(new SurfaceProbe(shape), smile, -0.007, 6).skin({ ...SKIN, color: 0x692921 });
  const ears = ellipsoid(0.149, 0.251, 0.118)
    .rotate(2, 15, -14)
    .at(0.756, -0.116, 0.033)
    .skin(SKIN)
    .cut(
      0.041,
      ellipsoid(0.088, 0.168, 0.1)
        .rotate(2, 17, -14)
        .at(0.808, -0.093, 0.13)
        .skin({ ...SKIN, color: 0xb65e44 }),
    )
    .mirrored();
  const hoop = join(torus(0.088, 0.021).rotate(91, -16, 0).at(0.81, -0.401, 0.095), sphere(0.037).at(0.777, -0.312, 0.116)).skin(GILT);
  return { solid, skin: join(shape, ears), mouth, hoop };
}

/** The enamel shell curves around the temples and floats above the bridge. */
function mask(core: Shape) {
  const frame = [
    [0, 0.304],
    [0.154, 0.385],
    [0.31, 0.394],
    [0.507, 0.353],
    [0.673, 0.359],
    [0.805, 0.451],
    [0.808, 0.335],
    [0.765, 0.164],
    [0.671, 0.01],
    [0.545, -0.102],
    [0.38, -0.152],
    [0.236, -0.129],
    [0.125, -0.082],
    [0.055, -0.104],
    [0, -0.145],
  ] as const;
  const other = frame.slice(1, -1).reverse().map(([x, y]) => [-x, y] as const);
  const silhouette = slab([...frame, ...other], 0.698, 0.013, 5).at(0, 0, 1.013);
  const form = blend(0.094, core.grow(0.057), ellipsoid(0.92, 0.646, 0.736).at(0, 0.231, 0.203));
  const shell = form
    .keep(0.014, silhouette)
    .cut(0.016, core.grow(-0.006), opening(0.05))
    .skin(ENAMEL)
    .paint(ellipsoid(0.67, 0.36, 0.69).at(0.34, -0.22, 0.65).mirrored(), { color: 0x0a3652 }, 0.18, 0.9);
  const p = new SurfaceProbe(form);
  const edge = trace(p, frame.map(([x, y]) => [x, y, 0.016] as const), 0, 6);
  const hole = [...EYE_HOLE, EYE_HOLE[0]].map(([x, y]) => [EYE.at[0] + x * 1.31, EYE.at[1] + y * 1.559, 0.014] as const);
  const rim = trace(p, hole, 0.003, 6);
  const leaf = trace(p, [[0.535, 0.208, 0.01], [0.639, 0.173, 0.018], [0.71, 0.24, 0.016], [0.671, 0.294, 0.013], [0.624, 0.267, 0.011], [0.638, 0.24, 0.012]], 0.003);
  const fan = trace(p, [[0.098, 0.23, 0.009], [0.205, 0.324, 0.017], [0.357, 0.334, 0.012], [0.537, 0.297, 0.008]], 0.004);
  const drop = trace(p, [[0.263, -0.081, 0.007], [0.388, -0.102, 0.014], [0.517, -0.061, 0.009]], 0.003);
  const temple = trace(p, [[0.539, 0.041, 0.01], [0.672, 0.106, 0.015], [0.756, 0.276, 0.011], [0.776, 0.379, 0.008]], 0.004);
  const diamond = p.attach(
    join(
      slab([[0, 0.112], [0.064, 0], [0, -0.095], [-0.064, 0]], 0.022, 0.008),
      ellipsoid(0.036, 0.065, 0.023).at(0, 0, 0.025).skin(RUBY),
    ),
    [0, 0.254, 3],
    [0, 0, -1],
    0.014,
  );
  const band = tube([[0.7, 0.105, 0.489, 0.052], [0.758, 0.1, 0.29, 0.052], [0.773, 0.13, 0.003, 0.048]], 4)
    .mirrored()
    .skin(ENAMEL);
  return { shell: join(shell, band), gold: join(join(edge, rim, leaf, fan, drop, temple).mirrored(), diamond).skin(GILT) };
}

/** S-shaped locks, swept off the face and curling under the brim. */
function hair(): Shape {
  const cap = ellipsoid(0.86, 0.938, 0.842)
    .at(0, 0.174, -0.134)
    .cut(0.086, ellipsoid(0.777, 0.875, 0.825).at(0, -0.135, 0.374));
  const back = ellipsoid(0.737, 0.705, 0.506).at(0, -0.03, -0.499);
  const locks = [
    tube([[0.51, 0.761, 0.313, 0.164], [0.765, 0.553, 0.232, 0.157], [0.838, 0.365, 0.112, 0.117], [0.784, 0.212, 0.124, 0.073], [0.876, 0.155, 0.135, 0.016]], 6),
    tube([[0.704, 0.633, -0.006, 0.184], [0.814, 0.366, -0.162, 0.152], [0.889, 0.091, -0.207, 0.141], [0.938, -0.103, -0.152, 0.074], [1.039, -0.148, -0.133, 0.018]], 6),
    tube([[0.769, 0.131, -0.204, 0.141], [0.793, -0.122, -0.201, 0.138], [0.874, -0.337, -0.266, 0.105], [0.762, -0.537, -0.257, 0.088], [0.652, -0.524, -0.181, 0.016]], 6),
    tube([[0.704, -0.088, -0.337, 0.159], [0.743, -0.363, -0.308, 0.178], [0.828, -0.636, -0.311, 0.133], [0.954, -0.713, -0.242, 0.068], [1.011, -0.64, -0.224, 0.013]], 5),
    tube([[0.38, -0.173, -0.538, 0.246], [0.53, -0.502, -0.52, 0.218], [0.678, -0.724, -0.374, 0.135], [0.575, -0.91, -0.336, 0.029]], 6),
    tube([[0.164, -0.28, -0.695, 0.252], [0.295, -0.676, -0.58, 0.19], [0.438, -0.866, -0.499, 0.118], [0.332, -1.054, -0.467, 0.025]], 5),
  ];
  const waves = join(...locks).mirrored();
  const bangs = join(
    tube([[-0.522, 0.79, 0.511, 0.17], [-0.235, 0.731, 0.611, 0.164], [0.027, 0.595, 0.698, 0.13], [0.304, 0.599, 0.708, 0.087], [0.528, 0.727, 0.561, 0.029]], 7),
    tube([[-0.371, 0.7, 0.582, 0.112], [-0.229, 0.547, 0.704, 0.099], [-0.019, 0.459, 0.784, 0.069], [0.169, 0.512, 0.823, 0.006]], 6),
    tube([[-0.371, 0.762, 0.487, 0.126], [-0.528, 0.591, 0.512, 0.156], [-0.631, 0.375, 0.459, 0.084], [-0.637, 0.304, 0.435, 0.022]], 4),
    tube([[0.44, 0.69, 0.485, 0.134], [0.615, 0.574, 0.465, 0.133], [0.697, 0.391, 0.365, 0.068], [0.768, 0.339, 0.287, 0.02]], 4),
    tube([[0.021, 0.84, 0.5, 0.136], [0.244, 0.727, 0.601, 0.157], [0.486, 0.683, 0.511, 0.107], [0.676, 0.55, 0.426, 0.049]], 6),
  );
  const sweep = join(
    tube([[-0.343, 0.779, 0.636, 0.069], [-0.117, 0.615, 0.739, 0.053], [0.087, 0.546, 0.815, 0.038], [0.259, 0.625, 0.779, 0.009]], 6),
    tube([[-0.505, 0.782, 0.526, 0.065], [-0.338, 0.546, 0.69, 0.058], [-0.187, 0.426, 0.795, 0.032], [-0.067, 0.394, 0.87, 0.011]], 6),
    tube([[0.52, 0.733, 0.565, 0.08], [0.662, 0.579, 0.482, 0.071], [0.673, 0.338, 0.461, 0.028], [0.735, 0.258, 0.441, 0.008]], 6),
    tube([[0.27, 0.692, 0.691, 0.07], [0.413, 0.598, 0.672, 0.057], [0.559, 0.427, 0.57, 0.022], [0.536, 0.364, 0.563, 0.009]], 6),
    tube([[-0.506, 0.696, 0.571, 0.073], [-0.559, 0.514, 0.587, 0.043], [-0.671, 0.422, 0.526, 0.015], [-0.677, 0.3, 0.506, 0.008]], 6),
    tube([[0.68, 0.659, 0.356, 0.073], [0.804, 0.527, 0.379, 0.044], [0.896, 0.328, 0.197, 0.023], [0.864, 0.207, 0.17, 0.01]], 5).mirrored(),
    tube([[0.721, -0.153, -0.27, 0.12], [0.755, -0.429, -0.155, 0.086], [0.834, -0.591, -0.143, 0.056], [0.954, -0.61, -0.119, 0.021], [0.958, -0.48, -0.138, 0.009]], 6).mirrored(),
    tube([[0.53, -0.287, -0.191, 0.172], [0.608, -0.51, -0.11, 0.132], [0.621, -0.694, -0.146, 0.095], [0.487, -0.858, -0.09, 0.049], [0.482, -0.933, -0.094, 0.009]], 6).mirrored(),
  );
  return blend(0.023, cap, back, waves, bangs, sweep)
    .noise({ amount: 0.006, size: 0.102, seed: 3 })
    .skin(HAIR)
    .paint(ellipsoid(0.67, 0.291, 0.35).at(0.123, 0.6, 0.884), { color: 0x75341d }, 0.219, 0.71)
    .paint(sweep, { color: 0x873f26 }, 0.025, 0.47);
}

const lid = (side: 1 | -1): Shape =>
  sphere(EYE.radius + 0.012)
    .keep(0.012, halfSpace([0, -side, 0]), halfSpace([0, 0, -1], [0, 0, -0.1]))
    .skin({ ...SKIN, color: side > 0 ? 0x9c5643 : 0xac5e42 })
    .at(...EYE.at)
    .mirrored();

export function maskParts(plan: BodyPlan): SculptPart[] {
  const head = face();
  const domino = mask(head.solid);
  // The corners of the mouth follow the cheeks. The metalwork stays rigid.
  const expression = [1, -1].map(
    (s): Morph => ({
      name: s === 1 ? 'smileL' : 'smileR',
      brushes: [
        { at: [s * 0.286, -0.437, 0.75], size: [0.264, 0.24, 0.31], move: [s * 0.018, 0.043, -0.01] },
        { at: [s * 0.434, -0.306, 0.63], size: 0.205, move: [0, 0.034, 0.029] },
      ],
    }),
  );
  const shared = { mesh: 'head', origin: plan.head, bones: 'head' };
  return [
    { ...shared, name: 'face', morphs: expression, shape: head.skin, cell: 0.034, shadedBy: ['domino', 'locks'], occlusionReach: 0.115 },
    { ...shared, name: 'smile', morphs: expression, shape: head.mouth, cell: 0.016, occlusionReach: 0.06 },
    { ...shared, name: 'earring', shape: head.hoop, cell: 0.017, occlusionReach: 0.06 },
    { ...shared, name: 'locks', shape: hair(), cell: 0.049, occlusionReach: 0.21 },
    { ...shared, name: 'domino', shape: domino.shell, cell: 0.027, occlusionReach: 0.095 },
    { ...shared, name: 'filigree', shape: domino.gold, cell: 0.014, occlusionReach: 0.079 },
    { ...shared, name: 'lidsUp', shape: lid(1), cell: 0.034, bones: ['lidUpL', 'lidUpR'], sharpness: 24 },
    { ...shared, name: 'lidsLow', shape: lid(-1), cell: 0.034, bones: ['lidLowL', 'lidLowR'], sharpness: 24 },
  ];
}
