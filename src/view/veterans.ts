/**
 * The serious half of the squad. None of them smiles, and all are readable from behind:
 *   SARGE  maroon beret + radio pack       RAVEN  waist-long ponytail + crossed blades
 *   DOC    white coat with a teal cross    WYATT  wide hat + long duster coat
 *   KANE   half steel, two exhaust stacks
 */
import { Build, Vec3, darken, lighten } from './kit';
import { DARK, humanoid, stern } from './people';

const HALF = Math.PI / 2;

/** Two coat tails that hang from the belt and part over the legs. */
function coatTails(b: Build, color: string, length: number, w = 1) {
  b.use('hips');
  b.both((s) => b.box([0.3 * w, length, 0.3], color, [s * 0.15 * w, 0.1 - length / 2, -0.1], { r: [0.13, 0, s * 0.1], round: 0.07 }));
}

const SARGE = (b: Build) => {
  const skin = '#d79a6c';
  const olive = '#7c8640';
  const web = '#474d28';
  const grey = '#b4b8c4';
  humanoid(b, { skin, top: olive, top2: web, pants: '#5a623a', boots: '#3a2c2a', glove: '#4b3a30', sleeve: olive, wide: 1.16 });
  b.use('torso');
  b.box([0.75, 0.13, 0.47], web, [0, 0.09, 0], { round: 0.05 });
  b.both((s) => {
    b.box([0.1, 0.58, 0.46], web, [s * 0.2, 0.34, 0], { round: 0.03 });
    b.box([0.18, 0.18, 0.1], '#a39a4c', [s * 0.21, 0.2, 0.23], { round: 0.03 });
    b.box([0.28, 0.07, 0.3], web, [s * 0.37, 0.63, 0], { round: 0.03 });
  });
  // medal ribbons
  ['#e8362c', '#ffd23c', '#3f8cff'].forEach((c, i) => b.box([0.07, 0.075, 0.04], c, [0.14 + i * 0.07, 0.47, 0.235], { round: 0.012 }));
  // radio
  b.box([0.52, 0.54, 0.24], '#5f6834', [0, 0.35, -0.32], { round: 0.06 });
  b.box([0.42, 0.2, 0.06], web, [0, 0.21, -0.45], { round: 0.03 });
  b.box([0.2, 0.12, 0.05], '#b7f07a', [-0.1, 0.46, -0.445], { round: 0.02, g: 0.7 });
  b.rod(0.05, 0.05, 0.05, '#ffd23c', [0.13, 0.46, -0.45]);
  // stripes on both sleeves
  for (const [arm, s] of [['armL', 1], ['armR', -1]] as Array<[string, number]>) {
    b.use(arm);
    for (let i = 0; i < 2; i++) b.slab([[-0.08, 0], [0, -0.055], [0.08, 0], [0.08, 0.035], [0, -0.02], [-0.08, 0.035]], 0.03, '#ffd23c', [s * 0.118, -0.1 - i * 0.06, 0], { r: [0, HALF, 0], bevel: 0.006 });
  }
  b.use('head');
  b.box([0.58, 0.62, 0.55], skin, [0, 0.28, 0], { round: 0.19 });
  b.box([0.48, 0.2, 0.2], darken(skin, 0.1), [0, 0.04, 0.18], { round: 0.08 });
  b.box([0.6, 0.27, 0.48], grey, [0, 0.41, -0.07], { round: 0.13 });
  b.both((s) => {
    b.ball(0.075, skin, [s * 0.31, 0.25, 0.02]);
    b.box([0.05, 0.16, 0.14], grey, [s * 0.285, 0.27, 0.12], { round: 0.02 });
  });
  stern(b, 0.3, 0.262, { brow: '#8e929f', iris: '#4f7fa8', lid: darken(skin, 0.1), mouth: 'none' });
  b.box([0.1, 0.15, 0.1], darken(skin, 0.14), [0, 0.21, 0.3], { round: 0.04 });
  // horseshoe moustache
  b.box([0.32, 0.085, 0.09], grey, [0, 0.12, 0.29], { round: 0.035 });
  b.both((s) => b.box([0.078, 0.2, 0.08], grey, [s * 0.15, 0.045, 0.275], { r: [0, 0, s * 0.08], round: 0.03 }));
  b.box([0.036, 0.15, 0.03], lighten(skin, 0.6), [0.19, 0.16, 0.266], { r: [0, 0.2, 0.35], round: 0.012 });
  // beret, pulled to one side
  b.cyl(0.325, 0.33, 0.1, '#64162a', [0, 0.49, 0], { s: [1, 1, 0.94], seg: 22 });
  b.ball(0.37, '#b22a45', [-0.07, 0.585, -0.02], { s: [1.12, 0.46, 1.05], r: [0, 0, 0.2] });
  b.star(0.085, 0.036, 5, 0.04, '#ffd23c', [0.13, 0.57, 0.33], { r: [-0.2, 0.3, 0] });
  b.bone('tail', 'torso', [0.2, 0.6, -0.36]);
  b.cyl(0.014, 0.024, 0.95, DARK, [0, 0.47, 0], { seg: 7 });
  b.ball(0.05, '#ffd23c', [0, 0.96, 0], { seg: 8 });
};

const RAVEN = (b: Build) => {
  const skin = '#f0cfba';
  const coat = '#4a4170';
  const trim = '#a87bff';
  const hair = '#2a2440';
  const steel = '#dfe6f5';
  humanoid(b, { skin, top: coat, top2: trim, pants: '#332d50', boots: '#241f3a', glove: '#241f3a', sleeve: coat, wide: 0.94 });
  coatTails(b, coat, 0.6, 0.95);
  b.use('hips').box([0.56, 0.1, 0.42], trim, [0, 0.13, 0], { round: 0.035 });
  b.use('torso');
  b.box([0.2, 0.5, 0.05], '#332d50', [0, 0.3, 0.2], { round: 0.02 });
  b.both((s) => {
    b.box([0.055, 0.56, 0.06], trim, [s * 0.12, 0.32, 0.2], { r: [0, 0, s * 0.12], round: 0.02 });
    // stand-up collar, open at the front
    b.box([0.1, 0.24, 0.34], coat, [s * 0.23, 0.66, -0.02], { r: [0, 0, -s * 0.24], round: 0.04 });
    // crossed blades
    b.group([0, 0.36, -0.27], () => {
      b.box([0.075, 0.74, 0.05], steel, [0, -0.1, 0], { round: 0.015, g: -1 });
      b.box([0.2, 0.05, 0.09], '#ffd23c', [0, 0.29, 0], { round: 0.02 });
      b.box([0.075, 0.26, 0.075], trim, [0, 0.44, 0], { round: 0.025 });
    }, [0, 0, s * 0.72]);
  });
  b.box([0.42, 0.22, 0.09], coat, [0, 0.66, -0.2], { round: 0.04 });
  b.use('head');
  b.ball(0.335, skin, [0, 0.29, 0], { s: [0.96, 1, 0.94] });
  b.cone(0.17, 0.2, skin, [0, 0.03, 0.1], { r: [Math.PI, 0, 0], seg: 12 });
  stern(b, 0.28, 0.28, { brow: hair, iris: '#8a4dff', lid: darken(skin, 0.1), lash: true, squint: 0.55 });
  b.ball(0.036, darken(skin, 0.12), [0, 0.19, 0.325]);
  b.dome(0.385, hair, [0, 0.33, -0.03], 1.5, { r: [-0.36, 0, 0] });
  // hair parted on one side and swept across the brow
  const locks: Array<[Vec3, Vec3, Vec3, string]> = [
    [[-0.13, 0.66, 0.16], [0.08, 0.56, 0.33], [0.33, 0.3, 0.24], hair],
    [[-0.13, 0.64, 0.18], [0.03, 0.5, 0.355], [0.22, 0.37, 0.34], trim],
    [[-0.12, 0.66, 0.16], [-0.24, 0.53, 0.26], [-0.34, 0.3, 0.17], hair],
  ];
  for (const [p0, p1, p2, c] of locks) b.horn([p0, p1, p2], c === trim ? 0.05 : 0.105, c === trim ? 0.025 : 0.055, c);
  b.both((s) => b.horn([[s * 0.31, 0.36, 0.12], [s * 0.35, 0.12, 0.12], [s * 0.3, -0.12, 0.15]], 0.09, 0.03, hair));
  b.bone('tail', 'head', [0, 0.56, -0.33]);
  b.ring(0.095, 0.045, trim, [0, 0.03, -0.05], { r: [0.7, 0, 0], seg: 14 });
  b.horn([[0, 0, 0], [0, 0.1, -0.17], [0, -0.24, -0.33], [0.02, -0.72, -0.26], [0, -1.08, -0.3]], 0.13, 0.05, hair);
};

const DOC = (b: Build) => {
  const skin = '#8f5a3a';
  const coat = '#f6f3ec';
  // Not red: a red cross on white, or the reverse, is a protected emblem.
  const teal = '#0fa5b8';
  const hair = '#cfd4df';
  humanoid(b, { skin, top: coat, top2: teal, pants: '#3f5f80', boots: '#2f2a44', glove: '#7fd3ea', sleeve: coat, wide: 1 });
  coatTails(b, coat, 0.58);
  // field kit on the hip
  b.box([0.2, 0.28, 0.34], teal, [-0.37, -0.08, 0.02], { round: 0.05 });
  b.box([0.03, 0.17, 0.06], '#ffffff', [-0.475, -0.08, 0.02], { round: 0.01 }).box([0.03, 0.06, 0.17], '#ffffff', [-0.475, -0.08, 0.02], { round: 0.01 });
  b.use('torso');
  b.box([0.22, 0.54, 0.05], '#3fb6c9', [0, 0.34, 0.195], { round: 0.02 });
  b.both((s) => b.box([0.13, 0.5, 0.07], darken(coat, 0.1), [s * 0.14, 0.36, 0.2], { r: [0, 0, s * 0.2], round: 0.025 }));
  b.box([0.4, 0.14, 0.06], teal, [0, 0.36, -0.235], { round: 0.03 }).box([0.14, 0.4, 0.06], teal, [0, 0.36, -0.235], { round: 0.03 });
  b.ring(0.2, 0.026, DARK, [0, 0.6, 0.05], { r: [HALF - 0.45, 0, 0], seg: 18 });
  b.horn([[0.12, 0.5, 0.2], [0.16, 0.36, 0.25], [0.13, 0.26, 0.24]], 0.022, 0.022, DARK).ball(0.055, '#cdd8f0', [0.13, 0.23, 0.245], { s: [1, 1, 0.6], g: -1 });
  b.use('head');
  b.ball(0.335, skin, [0, 0.29, 0], { s: [0.98, 1, 0.94] });
  b.box([0.34, 0.17, 0.2], skin, [0, 0.07, 0.15], { round: 0.08 });
  stern(b, 0.29, 0.285, { brow: '#aab0bf', iris: '#5a3418', lid: darken(skin, 0.14), lash: true, squint: 0.5 });
  b.box([0.075, 0.12, 0.08], darken(skin, 0.16), [0, 0.2, 0.325], { round: 0.035 });
  // reading glasses, looked over rather than through
  b.both((s) => {
    b.ring(0.1, 0.02, DARK, [s * 0.135, 0.205, 0.345], { s: [1.12, 0.72, 1], seg: 18 });
    b.box([0.14, 0.022, 0.22], DARK, [s * 0.29, 0.25, 0.22], { r: [0, -s * 0.85, 0], round: 0.008 });
    b.box([0.022, 0.12, 0.03], darken(skin, 0.36), [s * 0.165, 0.09, 0.285], { r: [0, 0, s * 0.35], round: 0.01 });
  });
  b.box([0.07, 0.022, 0.03], DARK, [0, 0.215, 0.36], { round: 0.008 });
  // silver hair pulled tight
  b.dome(0.375, hair, [0, 0.32, -0.025], 1.5, { r: [-0.3, 0, 0] });
  b.both((s) => b.box([0.05, 0.2, 0.16], hair, [s * 0.325, 0.27, 0.05], { r: [0.2, 0, 0], round: 0.022 }));
  b.ball(0.18, hair, [0, 0.62, -0.27], { seg: 14 });
  b.ring(0.13, 0.035, teal, [0, 0.55, -0.22], { r: [0.75, 0, 0], seg: 14 });
  b.box([0.5, 0.035, 0.035], '#ffd23c', [0, 0.66, -0.29], { r: [0, 0.2, 0.32], round: 0.012 });
};

const WYATT = (b: Build) => {
  const skin = '#cf9168';
  const duster = '#9a6638';
  const hat = '#5f3d28';
  const hair = '#3a2418';
  humanoid(b, { skin, top: '#e2d2ac', top2: duster, pants: '#4a5578', boots: '#6b3a22', glove: '#6b3a22', sleeve: duster, wide: 1.06 });
  coatTails(b, duster, 0.68, 1.05);
  b.use('hips').box([0.58, 0.1, 0.42], '#4a2a1c', [0, 0.1, 0], { r: [0, 0, 0.08], round: 0.035 });
  b.use('torso');
  b.box([0.7, 0.6, 0.36], duster, [0, 0.32, -0.06], { round: 0.14 });
  b.both((s) => {
    b.box([0.15, 0.6, 0.12], duster, [s * 0.25, 0.32, 0.17], { r: [0, 0, s * 0.08], round: 0.04 });
    b.box([0.14, 0.48, 0.06], '#4a3345', [s * 0.12, 0.3, 0.195], { round: 0.025 });
  });
  // shoulder cape
  b.box([0.84, 0.17, 0.54], darken(duster, 0.16), [0, 0.55, -0.03], { round: 0.075 });
  b.star(0.11, 0.05, 5, 0.05, '#ffd23c', [0.2, 0.4, 0.245], { g: -1 });
  // bandana
  b.ring(0.2, 0.065, '#c9302c', [0, 0.65, 0.01], { r: [HALF, 0, 0], seg: 18 });
  b.slab([[-0.15, 0.05], [0.15, 0.05], [0, -0.17]], 0.05, '#c9302c', [0, 0.56, 0.235], { r: [0.1, 0, 0] });
  b.use('head');
  b.box([0.54, 0.6, 0.52], skin, [0, 0.28, 0], { round: 0.19 });
  // three-day beard
  b.box([0.49, 0.22, 0.24], darken(skin, 0.3), [0, 0.05, 0.145], { round: 0.09 });
  b.box([0.58, 0.36, 0.32], hair, [0, 0.3, -0.13], { round: 0.1 });
  b.both((s) => b.ball(0.07, skin, [s * 0.29, 0.25, 0.04]));
  stern(b, 0.27, 0.25, { brow: hair, iris: '#4f8a6a', lid: darken(skin, 0.14), mouth: 'none', squint: 0.75 });
  b.box([0.1, 0.16, 0.12], darken(skin, 0.12), [0, 0.19, 0.29], { r: [0.12, 0, 0], round: 0.04 });
  b.both((s) => b.horn([[0, 0.1, 0.3], [s * 0.1, 0.09, 0.305], [s * 0.19, 0.025, 0.265], [s * 0.255, 0.05, 0.22]], 0.055, 0.02, hair));
  b.box([0.12, 0.03, 0.03], '#5e2530', [0, 0.025, 0.268], { round: 0.012 });
  // the hat
  b.lathe([[0.001, 0.03], [0.32, 0.03], [0.5, 0.04], [0.62, 0.09], [0.645, 0.055], [0.5, -0.02], [0.32, -0.035], [0.001, -0.035]], hat, [0, 0.47, 0.03], { r: [0.12, 0, 0], s: [1, 1, 0.94], seg: 26 });
  b.both((s) => b.horn([[s * 0.5, 0.52, 0.34], [s * 0.6, 0.6, 0.04], [s * 0.5, 0.58, -0.28]], 0.035, 0.035, darken(hat, 0.2)));
  b.cyl(0.25, 0.335, 0.36, hat, [0, 0.66, -0.01], { r: [0.05, 0, 0], s: [1, 1, 0.94], seg: 20 });
  b.box([0.1, 0.07, 0.42], darken(hat, 0.4), [0, 0.835, 0], { round: 0.03 });
  b.cyl(0.33, 0.34, 0.09, '#ffd23c', [0, 0.535, 0], { r: [0.05, 0, 0], s: [1, 1, 0.95], seg: 20 });
  b.bone('tail', 'torso', [0, 0.6, -0.24]);
  b.slab([[-0.17, 0.04], [0.17, 0.04], [0, -0.26]], 0.05, '#c9302c', [0, 0, -0.05]);
};

const KANE = (b: Build) => {
  const skin = '#c2937a';
  const steel = '#a9b4cf';
  const plate = '#5d678c';
  const dark = '#3a3f5c';
  const red = '#ff3d4a';
  humanoid(b, { skin, top: dark, top2: steel, pants: '#454b6b', boots: '#262840', glove: steel, sleeve: skin, wide: 1.36 });
  b.use('torso');
  b.box([0.9, 0.4, 0.54], plate, [0, 0.38, 0], { round: 0.12, g: -1 });
  b.box([0.66, 0.2, 0.48], steel, [0, 0.1, 0], { round: 0.06, g: -1 });
  b.rod(0.13, 0.13, 0.08, DARK, [0, 0.38, 0.27]).ball(0.095, red, [0, 0.38, 0.3], { g: 1, s: [1, 1, 0.5], seg: 14 });
  // power unit with two stacks
  b.box([0.56, 0.44, 0.24], '#4a5274', [0, 0.36, -0.36], { round: 0.06, g: -1 });
  for (let i = 0; i < 3; i++) b.box([0.36, 0.05, 0.05], red, [0, 0.26 + i * 0.1, -0.485], { g: 1, round: 0.02 });
  b.both((s) => {
    b.cyl(0.085, 0.085, 0.56, steel, [s * 0.2, 0.68, -0.38], { g: -1, seg: 12 });
    b.cyl(0.1, 0.1, 0.09, DARK, [s * 0.2, 0.95, -0.38], { seg: 12 });
    b.cyl(0.066, 0.066, 0.03, '#ff8a2a', [s * 0.2, 0.995, -0.38], { seg: 12, g: 1 });
  });
  // one shoulder flesh, the other a machine
  b.ball(0.29, steel, [-0.53, 0.58, 0], { s: [1, 0.86, 1.05], g: -1, seg: 14 });
  b.cone(0.075, 0.24, '#eef2ff', [-0.62, 0.82, 0], { r: [0, 0, 0.35], seg: 8 }).cone(0.075, 0.24, '#eef2ff', [-0.46, 0.86, 0], { seg: 8 });
  b.box([0.2, 0.12, 0.5], dark, [0.44, 0.62, 0], { r: [0, 0, -0.25], round: 0.045 });
  b.use('armL').pill(0.138, 0.18, skin, [0, -0.18, 0]);
  b.use('armR').pill(0.14, 0.16, steel, [0, -0.17, 0], { g: -1 }).pill(0.132, 0.16, plate, [0, -0.34, 0], { g: -1 });
  b.cyl(0.15, 0.15, 0.05, red, [0, -0.25, 0], { g: 1, seg: 14 });
  b.use('head');
  b.box([0.56, 0.62, 0.54], skin, [0, 0.29, 0], { round: 0.2 });
  b.dome(0.315, darken(skin, 0.42), [0, 0.34, -0.03], 1.25, { r: [-0.4, 0, 0], s: [0.98, 0.93, 0.96] });
  b.both((s) => b.ball(0.07, s < 0 ? steel : skin, [s * 0.3, 0.27, 0], { g: s < 0 ? -1 : 0 }));
  stern(b, 0.31, 0.258, { brow: '#4a2f28', iris: '#6a7f96', lid: darken(skin, 0.13), only: 1, mouth: 'none', squint: 0.5 });
  b.box([0.09, 0.15, 0.1], darken(skin, 0.14), [0.01, 0.22, 0.29], { round: 0.035 });
  // steel half of the face, with a lens for an eye
  b.box([0.3, 0.44, 0.46], steel, [-0.155, 0.36, 0.065], { round: 0.1, g: -1 });
  b.rod(0.115, 0.12, 0.07, DARK, [-0.14, 0.31, 0.29], { seg: 16 });
  b.ball(0.062, red, [-0.14, 0.31, 0.32], { g: 1, seg: 12 });
  b.box([0.26, 0.07, 0.12], plate, [-0.15, 0.425, 0.285], { r: [0, 0, -0.24], round: 0.025, g: -1 });
  for (const [x, y] of [[-0.05, 0.5], [-0.25, 0.5], [-0.26, 0.2]]) b.ball(0.022, DARK, [x, y, 0.3], { seg: 6 });
  // jaw guard
  b.box([0.5, 0.22, 0.3], plate, [0, 0.05, 0.12], { round: 0.07, g: -1 });
  for (let i = 0; i < 4; i++) b.box([0.03, 0.12, 0.03], DARK, [(i - 1.5) * 0.09, 0.055, 0.272], { round: 0.01 });
  b.box([0.022, 0.24, 0.03], lighten(skin, 0.5), [0.2, 0.42, 0.262], { r: [0, 0, -0.3], round: 0.01 });
  b.bone('tail', 'head', [0, 0.14, -0.26]);
  const cables: Array<[number, string]> = [[-0.12, red], [0, DARK], [0.12, '#ffd23c']];
  for (const [x, c] of cables) b.horn([[x, 0, 0], [x * 1.3, -0.04, -0.14], [x * 1.2, -0.22, -0.16]] as Vec3[], 0.035, 0.03, c);
};

/** Same order as the roster in game/squad.ts, after the first five. */
export const VETERANS: Array<(b: Build) => void> = [SARGE, RAVEN, DOC, WYATT, KANE];
