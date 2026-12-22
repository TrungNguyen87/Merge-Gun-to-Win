/**
 * Street-level villains. A villain = a body class (silhouette, prop, way of moving) wearing the
 * outfit of its sector (headgear, face, colours). Models face +Z, towards the player.
 */
import type { BiomeDef, VillainClass } from '../game/types';
import { Build, Model, Rig, clamp, damp, darken, lift, mix } from './kit';
import * as THREE from 'three';
import { reach } from './heroes';

const DARK = '#231b33';
const HALF = Math.PI / 2;

export interface Outfit {
  skin: string;
  coat: string;
  coat2: string;
  pants: string;
  boots: string;
  glove: string;
  accent: string;
  head: (b: Build, o: Outfit, stern: boolean) => void;
  chest: (b: Build, o: Outfit, w: number) => void;
}

// ---------------------------------------------------------------- faces

/** Goons and runners pull cartoon faces. These mean business. */
const SERIOUS: VillainClass[] = ['brute', 'shield', 'gunner', 'captain', 'sniper'];

interface FaceLook {
  brow?: string;
  eye?: string;
  iris?: string;
  grin?: boolean;
  mouthless?: boolean;
  /** eyelid colour; its presence turns the scowl into a cold, level stare */
  lid?: string;
}

/** Two expression sets live on their own bones; only one is scaled in at a time. */
function faces(b: Build, y: number, z: number, o: FaceLook = {}) {
  const eye = { seg: 12, g: o.eye ? 0.9 : 0 };
  b.bone('faceA', 'head', [0, 0, 0]);
  b.both((s) => {
    if (o.lid) {
      b.ball(0.108, o.eye ?? '#ffffff', [s * 0.147, y - 0.014, z], { ...eye, s: [1.06, 0.86, 0.5] });
      b.ball(0.047, o.iris ?? DARK, [s * 0.132, y - 0.03, z + 0.05], { s: [1, 1.05, 0.5], seg: 8 });
      b.box([0.235, 0.11, 0.105], o.lid, [s * 0.148, y + 0.062, z + 0.012], { r: [0, s * 0.22, s * 0.13], round: 0.036 });
      b.box([0.27, 0.09, 0.115], o.brow ?? DARK, [s * 0.154, y + 0.13, z + 0.02], { r: [0, s * 0.26, s * 0.25], round: 0.03 });
      return;
    }
    b.ball(0.105, o.eye ?? '#ffffff', [s * 0.145, y, z], { ...eye, s: [1, 1.05, 0.5] });
    b.ball(0.044, o.iris ?? DARK, [s * 0.12, y - 0.015, z + 0.05], { s: [1, 1.2, 0.5], seg: 8 });
    b.box([0.25, 0.085, 0.09], o.brow ?? DARK, [s * 0.15, y + 0.1, z + 0.02], { r: [0, 0, s * 0.42], round: 0.03 });
  });
  if (!o.mouthless) {
    if (o.lid) {
      b.box([0.2, 0.048, 0.05], DARK, [0, y - 0.215, z], { round: 0.018 });
      b.both((s) => b.box([0.07, 0.044, 0.05], DARK, [s * 0.115, y - 0.232, z - 0.006], { r: [0, 0, -s * 0.6], round: 0.016 }));
    } else if (o.grin) {
      b.box([0.34, 0.13, 0.06], DARK, [0, y - 0.22, z - 0.005], { round: 0.05 });
      for (let i = 0; i < 4; i++) b.box([0.066, 0.075, 0.05], '#fff7e2', [(i - 1.5) * 0.076, y - 0.22, z + 0.018], { round: 0.014 });
    } else {
      b.box([0.24, 0.055, 0.05], DARK, [0.03, y - 0.21, z], { r: [0, 0, 0.18], round: 0.02 });
      b.box([0.055, 0.06, 0.04], '#fff7e2', [0.09, y - 0.18, z + 0.012], { round: 0.012 });
    }
  }
  b.bone('faceB', 'head', [0, 0, 0]);
  b.both((s) => {
    b.box([0.2, 0.055, 0.06], DARK, [s * 0.15, y, z + 0.03], { r: [0, 0, 0.78], round: 0.02 });
    b.box([0.2, 0.055, 0.06], DARK, [s * 0.15, y, z + 0.03], { r: [0, 0, -0.78], round: 0.02 });
  });
  if (!o.mouthless) b.ball(0.085, DARK, [0, y - 0.21, z], { s: [0.9, 1.15, 0.5], seg: 10 });
}

/** Glowing slit used by masked sectors; flips to a jagged "ouch" line on hit. */
function visorFaces(b: Build, y: number, z: number, color: string, stern: boolean) {
  b.bone('faceA', 'head', [0, 0, 0]);
  if (stern) {
    b.both((s) => {
      b.box([0.21, 0.06, 0.07], color, [s * 0.125, y - 0.02, z], { r: [0, s * 0.16, s * 0.05], round: 0.02, g: 1 });
      b.box([0.29, 0.075, 0.11], '#3b3458', [s * 0.13, y + 0.062, z + 0.012], { r: [0, s * 0.16, s * 0.13], round: 0.025, g: -1 });
    });
  } else b.both((s) => b.box([0.24, 0.095, 0.07], color, [s * 0.1175, y, z], { r: [0, -s * 0.16, s * 0.24], round: 0.03, g: 1 }));
  b.bone('faceB', 'head', [0, 0, 0]);
  b.both((s) => {
    b.box([0.17, 0.05, 0.06], color, [s * 0.14, y, z + 0.01], { r: [0, 0, 0.78], round: 0.02, g: 1 });
    b.box([0.17, 0.05, 0.06], color, [s * 0.14, y, z + 0.01], { r: [0, 0, -0.78], round: 0.02, g: 1 });
  });
}

// ---------------------------------------------------------------- sector outfits

type OutfitMaker = (d: BiomeDef) => Outfit;

const lapels = (b: Build, o: Outfit, w: number) => {
  b.both((s) => b.box([0.15, 0.44, 0.07], o.coat2, [s * 0.1 * w, 0.36, 0.2], { r: [0, 0, s * 0.3], round: 0.025 }));
  b.box([0.16, 0.36, 0.04], '#fff4e0', [0, 0.38, 0.185], { round: 0.015 });
  b.box([0.085, 0.32, 0.05], o.accent, [0, 0.36, 0.21], { round: 0.02 });
};

export const OUTFITS: Record<BiomeDef['headgear'], OutfitMaker> = {
  fedora: (d) => ({
    skin: '#f0b08a', coat: d.villainPrimary, coat2: d.villainSecondary, pants: darken(d.villainPrimary, 0.35), boots: '#3a2a2e', glove: '#fff4e0', accent: d.villainVisor,
    chest: lapels,
    head: (b, o, stern) => {
      b.ball(0.34, o.skin, [0, 0.27, 0], { s: [1, 0.98, 0.94] });
      b.box([0.36, 0.18, 0.12], darken(o.skin, 0.2), [0, 0.1, 0.23], { round: 0.06 });
      b.ball(0.07, darken(o.skin, 0.12), [0, 0.24, 0.34]);
      b.lathe([[0.001, 0.02], [0.3, 0.02], [0.58, 0.07], [0.6, 0.03], [0.3, -0.03], [0.001, -0.03]], o.coat, [0, 0.45, 0.02], { r: [0.12, 0, 0], s: [1, 1, 0.94] });
      b.cyl(0.25, 0.345, 0.32, o.coat, [0, 0.62, -0.01], { r: [0.06, 0, 0] });
      b.box([0.1, 0.06, 0.4], darken(o.coat, 0.35), [0, 0.775, 0], { round: 0.03 });
      b.cyl(0.342, 0.352, 0.1, o.accent, [0, 0.52, 0], { r: [0.06, 0, 0] });
      faces(b, 0.29, 0.3, { lid: stern ? darken(o.skin, 0.18) : undefined });
    },
  }),
  visorHelmet: (d) => ({
    skin: '#d99b77', coat: '#f7f1e3', coat2: DARK, pants: d.villainSecondary, boots: '#2f2a44', glove: DARK, accent: d.villainVisor,
    chest: (b, o, w) => {
      // jailbird stripes
      for (let i = 0; i < 3; i++) b.box([0.655 * w, 0.085, 0.45], o.coat2, [0, 0.14 + i * 0.17, 0], { round: 0.03 });
    },
    head: (b, o, stern) => {
      b.ball(0.33, o.skin, [0, 0.25, 0]);
      b.box([0.34, 0.15, 0.12], darken(o.skin, 0.25), [0, 0.09, 0.22], { round: 0.05 });
      b.dome(0.4, d.villainPrimary, [0, 0.31, -0.01], 1.5, { g: -1 });
      b.cyl(0.41, 0.41, 0.08, darken(d.villainPrimary, 0.35), [0, 0.35, -0.01], { seg: 22 });
      b.box([0.56, 0.2, 0.14], DARK, [0, 0.31, 0.29], { round: 0.06 });
      b.box([0.1, 0.2, 0.42], o.accent, [0, 0.68, 0.0], { round: 0.04, g: 0.6 });
      visorFaces(b, 0.31, 0.365, o.accent, stern);
      b.use('head').box([0.18, 0.04, 0.04], DARK, [0.03, 0.09, 0.285], { r: [0, 0, 0.2], round: 0.015 });
    },
  }),
  gasMask: (d) => ({
    skin: '#a5d86e', coat: d.villainPrimary, coat2: d.villainSecondary, pants: darken(d.villainPrimary, 0.28), boots: '#2d3a2f', glove: '#2d3a2f', accent: d.villainVisor,
    chest: (b, o, w) => {
      b.box([0.1, 0.56, 0.05], DARK, [0, 0.32, 0.2], { round: 0.02 });
      b.both((s) => b.box([0.16, 0.12, 0.06], darken(o.coat, 0.3), [s * 0.17 * w, 0.2, 0.2], { round: 0.03 }));
      b.box([0.67 * w, 0.07, 0.46], DARK, [0, 0.08, 0], { round: 0.03 });
    },
    head: (b, o, stern) => {
      b.ball(0.37, o.coat, [0, 0.29, -0.02], { s: [1, 1.04, 0.98] });
      b.ball(0.31, '#3b3a4a', [0, 0.25, 0.1], { s: [1, 1, 0.86], g: -1 });
      b.cyl(0.13, 0.155, 0.18, '#55546a', [0, 0.09, 0.36], { r: [HALF - 0.25, 0, 0], seg: 14, g: -1 });
      b.cyl(0.09, 0.09, 0.03, DARK, [0, 0.07, 0.46], { r: [HALF - 0.25, 0, 0], seg: 14 });
      b.both((s) => {
        b.rod(0.13, 0.14, 0.1, '#55546a', [s * 0.155, 0.31, 0.33], { seg: 16, r: [0, s * 0.22, 0] });
        b.horn([[s * 0.12, 0.05, 0.38], [s * 0.34, 0.0, 0.26], [s * 0.36, -0.06, -0.12]], 0.05, 0.05, '#55546a');
      });
      b.bone('faceA', 'head', [0, 0, 0]);
      b.both((s) => {
        b.rod(0.1, 0.1, 0.05, o.accent, [s * 0.165, 0.31, 0.375], { seg: 16, r: [0, s * 0.22, 0], g: 1 });
        if (stern) b.box([0.27, 0.15, 0.08], '#3b3a4a', [s * 0.165, 0.395, 0.38], { r: [0, s * 0.2, s * 0.12], round: 0.025 });
        else b.box([0.24, 0.08, 0.08], '#3b3a4a', [s * 0.17, 0.41, 0.36], { r: [0, 0, s * 0.42], round: 0.025 });
      });
      b.bone('faceB', 'head', [0, 0, 0]);
      b.both((s) => {
        b.rod(0.1, 0.1, 0.05, '#f6ffdf', [s * 0.165, 0.31, 0.375], { seg: 16, r: [0, s * 0.22, 0], g: 1 });
        b.box([0.15, 0.04, 0.05], DARK, [s * 0.17, 0.31, 0.405], { r: [0, 0, 0.78], round: 0.015 }).box([0.15, 0.04, 0.05], DARK, [s * 0.17, 0.31, 0.405], { r: [0, 0, -0.78], round: 0.015 });
      });
    },
  }),
  ninjaHood: (d) => ({
    skin: '#ecc3a0', coat: d.villainPrimary, coat2: d.villainSecondary, pants: darken(d.villainPrimary, 0.25), boots: '#1f1a36', glove: d.villainVisor, accent: d.villainVisor,
    chest: (b, o, w) => {
      b.box([0.1, 0.72, 0.05], o.accent, [0.02, 0.3, 0.2], { r: [0, 0, 0.62], round: 0.02, g: 0.8 });
      b.box([0.67 * w, 0.1, 0.46], o.accent, [0, 0.06, 0], { round: 0.04 });
      b.box([0.06, 0.95, 0.08], '#cdd8f0', [-0.16, 0.5, -0.27], { r: [0, 0, -0.7], round: 0.02 });
      b.box([0.08, 0.3, 0.1], o.accent, [0.24, 0.98, -0.27], { r: [0, 0, -0.7], round: 0.02 });
    },
    head: (b, o, stern) => {
      b.ball(0.37, o.coat, [0, 0.29, 0], { s: [1, 1, 0.98] });
      b.box([0.54, 0.19, 0.14], o.skin, [0, 0.3, 0.27], { round: 0.07 });
      b.cyl(0.378, 0.378, 0.1, o.accent, [0, 0.45, 0], { seg: 22, g: 0.35 });
      b.box([0.26, 0.11, 0.05], '#cdd8f0', [0, 0.46, 0.35], { round: 0.02, g: -1 });
      b.bone('faceA', 'head', [0, 0, 0]);
      b.both((s) => {
        b.ball(0.085, '#ffffff', [s * 0.14, 0.3, 0.33], { s: [1.15, 0.8, 0.5], seg: 12 });
        b.ball(0.042, DARK, [s * 0.12, 0.29, 0.372], { s: [1, 1.1, 0.5], seg: 8 });
        b.box([0.27, stern ? 0.13 : 0.08, 0.08], stern ? darken(o.coat, 0.25) : o.coat, [s * 0.15, stern ? 0.385 : 0.375, 0.345], { r: [0, 0, s * (stern ? 0.17 : 0.36)], round: 0.03 });
      });
      b.bone('faceB', 'head', [0, 0, 0]);
      b.both((s) => {
        b.box([0.17, 0.05, 0.05], DARK, [s * 0.14, 0.3, 0.355], { r: [0, 0, 0.78], round: 0.02 }).box([0.17, 0.05, 0.05], DARK, [s * 0.14, 0.3, 0.355], { r: [0, 0, -0.78], round: 0.02 });
      });
      b.bone('tail', 'head', [0.16, 0.44, -0.33]);
      b.horn([[0, 0, 0], [0.12, 0.02, -0.2], [0.26, -0.1, -0.36], [0.3, -0.04, -0.6]], 0.055, 0.035, o.accent);
      b.horn([[0, -0.02, 0], [0.05, -0.12, -0.18], [0.16, -0.28, -0.3]], 0.05, 0.03, o.accent);
    },
  }),
  magmaHorns: (d) => ({
    skin: '#8a5f62', coat: '#74505a', coat2: d.villainSecondary, pants: '#5a4252', boots: '#3a2c3c', glove: '#8a5f62', accent: d.villainVisor,
    chest: (b, o, w) => {
      const zig = [[-0.2, 0.52, 0.5], [-0.05, 0.42, -0.6], [0.08, 0.3, 0.7], [-0.02, 0.16, -0.5]];
      for (const [x, y, r] of zig) b.box([0.24, 0.06, 0.05], o.accent, [x * w, y, 0.205], { r: [0, 0, r], round: 0.02, g: 1 });
      b.both((s) => b.rock(0.2, o.skin, [s * 0.38 * w, 0.58, 0], { r: [0.3, s, 0.2] }));
    },
    head: (b, o, stern) => {
      b.box([0.6, 0.56, 0.54], o.skin, [0, 0.26, 0], { round: 0.17 });
      b.box([0.5, 0.2, 0.16], darken(o.skin, 0.15), [0, 0.06, 0.2], { round: 0.06 });
      b.both((s) => {
        b.horn([[s * 0.24, 0.42, 0.04], [s * 0.48, 0.5, 0.06], [s * 0.54, 0.78, 0.16]], 0.13, 0.025, '#ffe2b0');
        b.horn([[s * 0.24, 0.42, 0.04], [s * 0.35, 0.44, 0.05]], 0.145, 0.14, o.accent);
      });
      for (let i = 0; i < 3; i++) b.cone(0.1, 0.3 - i * 0.04, i % 2 ? '#ffd23c' : o.accent, [(i - 1) * 0.14, 0.62 + (i === 1 ? 0.06 : 0), -0.02], { g: 1, seg: 8 });
      faces(b, 0.29, 0.255, { eye: '#ffe14a', brow: '#3a2430', grin: true, lid: stern ? darken(o.skin, 0.2) : undefined });
    },
  }),
  iceCrown: (d) => ({
    skin: '#a9d4f5', coat: d.villainPrimary, coat2: d.villainSecondary, pants: d.villainSecondary, boots: '#2c4a78', glove: '#2c4a78', accent: d.villainVisor,
    chest: (b, o, w) => {
      b.box([0.68 * w, 0.14, 0.48], '#ffffff', [0, 0.05, 0], { round: 0.06 });
      b.cyl(0.3, 0.34, 0.16, '#ffffff', [0, 0.6, 0], { seg: 16 });
      b.box([0.1, 0.44, 0.05], o.coat2, [0, 0.32, 0.2], { round: 0.02 });
      for (let i = 0; i < 2; i++) b.ball(0.035, '#ffd23c', [0.1, 0.24 + i * 0.16, 0.22], { seg: 8 });
    },
    head: (b, o, stern) => {
      b.ball(0.35, o.skin, [0, 0.28, 0]);
      b.cone(0.16, 0.34, '#eaf7ff', [0, -0.02, 0.24], { r: [Math.PI - 0.15, 0, 0], seg: 7 });
      b.both((s) => b.cone(0.11, 0.26, '#eaf7ff', [s * 0.15, 0.04, 0.23], { r: [Math.PI - 0.1, 0, s * 0.25], seg: 6 }));
      b.dome(0.385, o.coat2, [0, 0.31, -0.02], 1.25, { r: [-0.3, 0, 0], g: -1 });
      const shards: Array<[number, number, number]> = [[0, 0.52, 0], [0.18, 0.4, -0.34], [-0.18, 0.4, 0.34], [0.32, 0.27, -0.6], [-0.32, 0.27, 0.6]];
      for (const [x, h, r] of shards) b.gemstone(0.11, '#9cf0ff', [x, 0.62 + h * 0.18 - Math.abs(x) * 0.35, 0.04], { s: [0.85, h * 4.2, 0.85], r: [0, 0, r], g: 0.35 });
      faces(b, 0.29, 0.29, { brow: '#eaf7ff', mouthless: true, lid: stern ? darken(o.skin, 0.18) : undefined });
      b.use('faceA').box([0.18, 0.045, 0.04], DARK, [0, 0.1, 0.345], { round: 0.015 });
      b.use('faceB').ball(0.07, DARK, [0, 0.1, 0.335], { s: [0.9, 1.1, 0.5], seg: 8 });
    },
  }),
  pirateTricorn: (d) => ({
    skin: '#e8a07a', coat: d.villainPrimary, coat2: d.villainSecondary, pants: '#f3ead7', boots: '#3a2a2e', glove: '#c98058', accent: d.villainVisor,
    chest: (b, o, w) => {
      b.box([0.3, 0.5, 0.05], '#f7f1e3', [0, 0.34, 0.2], { round: 0.02 });
      for (let i = 0; i < 3; i++) b.box([0.31, 0.06, 0.06], '#3c62c9', [0, 0.2 + i * 0.14, 0.2], { round: 0.02 });
      b.both((s) => {
        b.box([0.14, 0.58, 0.08], o.accent, [s * 0.2 * w, 0.32, 0.2], { round: 0.03 });
        b.box([0.24, 0.07, 0.3], o.accent, [s * 0.36 * w, 0.62, 0], { round: 0.03 });
      });
      b.box([0.67 * w, 0.12, 0.47], '#6b3a22', [0, 0.06, 0], { round: 0.04 }).box([0.16, 0.16, 0.05], o.accent, [0, 0.06, 0.24], { round: 0.03, g: -1 });
    },
    head: (b, o, stern) => {
      b.ball(0.34, o.skin, [0, 0.27, 0]);
      b.box([0.42, 0.26, 0.16], '#6b3a22', [0, 0.05, 0.2], { round: 0.08 });
      b.ball(0.08, darken(o.skin, 0.14), [0, 0.22, 0.34]);
      const hat = o.coat2;
      b.dome(0.34, hat, [0, 0.46, 0], 1.45);
      b.slab([[-0.62, -0.05], [-0.4, 0.2], [0, 0.32], [0.4, 0.2], [0.62, -0.05], [0, 0.02]], 0.1, hat, [0, 0.46, 0.26], { r: [-0.28, 0, 0] });
      b.slab([[-0.6, -0.04], [-0.38, 0.17], [0, 0.26], [0.38, 0.17], [0.6, -0.04], [0, 0.04]], 0.1, hat, [0, 0.46, -0.24], { r: [0.3, 0, 0] });
      b.slab([[-0.62, -0.03], [0, 0.06], [0.62, -0.03], [0.6, -0.08], [0, 0.0], [-0.6, -0.08]], 0.13, o.accent, [0, 0.45, 0.27], { r: [-0.28, 0, 0] });
      b.ball(0.09, '#fff7e2', [0, 0.6, 0.27], { s: [1, 0.95, 0.5] });
      b.both((s) => b.ball(0.024, DARK, [s * 0.035, 0.61, 0.315], { seg: 6 }));
      b.box([0.5, 0.04, 0.06], DARK, [0.02, 0.36, 0.28], { r: [0, 0, 0.36], round: 0.015 });
      faces(b, 0.28, 0.29, { brow: '#4a2618', mouthless: true, lid: stern ? darken(o.skin, 0.18) : undefined });
      b.use('head').box([0.21, 0.19, 0.06], DARK, [0.145, 0.27, 0.34], { round: 0.05 });
      b.box([0.2, stern ? 0.032 : 0.05, 0.04], stern ? DARK : '#fff7e2', [0, 0.08, 0.285], { round: 0.012 });
    },
  }),
  desertCrown: (d) => ({
    skin: '#c98a5a', coat: '#f0dfb8', coat2: d.villainSecondary, pants: '#e2cd9f', boots: d.villainPrimary, glove: '#f0dfb8', accent: d.villainVisor,
    chest: (b, o, w) => {
      for (let i = 0; i < 4; i++) b.box([0.66 * w, 0.055, 0.45], darken('#f0dfb8', 0.22), [0, 0.1 + i * 0.13, 0], { r: [0, 0, i % 2 ? 0.14 : -0.12], round: 0.02 });
      b.ring(0.27, 0.085, d.villainPrimary, [0, 0.57, 0.02], { r: [HALF, 0, 0], s: [1.1, 0.9, 1], seg: 20 });
      b.ring(0.28, 0.035, o.accent, [0, 0.52, 0.04], { r: [HALF, 0, 0], s: [1.15, 0.95, 1], seg: 20 });
    },
    head: (b, o, stern) => {
      b.ball(0.33, o.skin, [0, 0.27, 0.02]);
      const cloth = d.villainPrimary;
      const gold = o.accent;
      b.dome(0.4, cloth, [0, 0.32, -0.03], 1.5, { r: [-0.25, 0, 0] });
      b.both((s) => {
        b.box([0.2, 0.62, 0.2], cloth, [s * 0.36, 0.08, 0.06], { r: [0, 0, s * 0.18], round: 0.06 });
        for (let i = 0; i < 4; i++) b.box([0.215, 0.06, 0.215], gold, [s * (0.33 + i * 0.022), 0.27 - i * 0.135, 0.06], { r: [0, 0, s * 0.18], round: 0.02 });
      });
      for (let i = 0; i < 3; i++) b.ring(0.39 - i * 0.05, 0.03, gold, [0, 0.42 + i * 0.12, -0.05], { r: [HALF - 0.25, 0, 0], seg: 20 });
      b.cone(0.08, 0.26, gold, [0, 0.62, 0.3], { r: [0.25, 0, 0], seg: 8 }).ball(0.05, '#e8362c', [0, 0.52, 0.36], { seg: 8, g: 0.5 });
      b.cone(0.07, 0.26, '#4a2a1c', [0, -0.06, 0.29], { r: [Math.PI - 0.1, 0, 0], seg: 8 });
      faces(b, 0.27, 0.28, { brow: '#4a2a1c', lid: stern ? darken(o.skin, 0.18) : undefined });
    },
  }),
  voidHood: (d) => ({
    skin: '#8d6bd6', coat: d.villainPrimary, coat2: d.villainSecondary, pants: darken(d.villainPrimary, 0.2), boots: '#241a45', glove: '#b79cf0', accent: d.villainVisor,
    chest: (b, o, w) => {
      b.box([0.42 * w, 0.32, 0.08], '#d9d2f2', [0, 0.38, 0.19], { round: 0.05, g: -1 });
      b.ball(0.085, o.accent, [0, 0.38, 0.23], { g: 1, seg: 12 });
      b.both((s) => b.box([0.28, 0.1, 0.36], '#d9d2f2', [s * 0.38 * w, 0.62, 0], { r: [0, 0, -s * 0.3], round: 0.04, g: -1 }));
    },
    head: (b, o, stern) => {
      // one-eyed alien trooper
      b.ball(0.37, o.skin, [0, 0.3, 0], { s: [1.06, 0.98, 0.94] });
      b.dome(0.41, o.coat, [0, 0.33, -0.02], 1.3, { r: [-0.42, 0, 0] });
      b.both((s) => {
        b.horn([[s * 0.2, 0.56, -0.04], [s * 0.34, 0.8, -0.06], [s * 0.28, 1.0, 0.04]], 0.055, 0.035, o.skin);
        b.ball(0.085, o.accent, [s * 0.27, 1.03, 0.05], { g: 1, seg: 12 });
      });
      b.bone('faceA', 'head', [0, 0, 0]);
      b.ball(0.2, '#ffffff', [0, 0.3, 0.25], { s: [1.1, 0.95, 0.6], seg: 16 });
      b.ball(0.105, o.accent, [0, 0.29, 0.35], { s: [1, 1, 0.45], seg: 14, g: 0.8 });
      b.ball(0.052, DARK, [0, 0.29, 0.392], { s: [0.7, 1.3, 0.4], seg: 10 });
      if (stern) b.box([0.5, 0.17, 0.2], darken(o.skin, 0.3), [0, 0.43, 0.29], { round: 0.06 });
      else b.both((s) => b.box([0.3, 0.1, 0.12], darken(o.skin, 0.3), [s * 0.12, 0.44, 0.31], { r: [0, 0, s * 0.34], round: 0.04 }));
      b.box([0.2, 0.05, 0.05], DARK, [0.02, 0.06, 0.29], { r: [0, 0, 0.12], round: 0.018 });
      b.bone('faceB', 'head', [0, 0, 0]);
      b.box([0.36, 0.08, 0.08], DARK, [0, 0.3, 0.34], { r: [0, 0, 0.78], round: 0.03 }).box([0.36, 0.08, 0.08], DARK, [0, 0.3, 0.34], { r: [0, 0, -0.78], round: 0.03 });
      b.ball(0.07, DARK, [0, 0.06, 0.28], { s: [1, 1.1, 0.5], seg: 8 });
    },
  }),
  omegaHalo: (d) => ({
    skin: '#e9e4f2', coat: d.villainPrimary, coat2: d.villainSecondary, pants: '#2f2a3d', boots: '#8f1f36', glove: '#8f1f36', accent: d.villainVisor,
    chest: (b, o, w) => {
      b.box([0.5 * w, 0.4, 0.1], o.accent, [0, 0.38, 0.18], { round: 0.07, g: -1 });
      b.slab([[-0.13, 0.1], [0.13, 0.1], [0, -0.14]], 0.05, '#ff3d5a', [0, 0.38, 0.25], { g: 1 });
      b.both((s) => {
        b.ball(0.2, o.accent, [s * 0.4 * w, 0.58, 0], { s: [1, 0.8, 1.05], g: -1, seg: 12 });
        b.cone(0.07, 0.26, '#fff4d0', [s * 0.46 * w, 0.78, 0], { r: [0, 0, -s * 0.4], seg: 8 });
      });
    },
    head: (b, o, stern) => {
      // skull trooper with golden horns
      b.ball(0.34, o.skin, [0, 0.3, 0], { s: [1, 0.98, 0.96] });
      b.box([0.36, 0.22, 0.22], o.skin, [0, 0.06, 0.15], { round: 0.07 });
      for (let i = 0; i < 4; i++) b.box([0.022, 0.13, 0.03], DARK, [(i - 1.5) * 0.08, 0.03, 0.262], { round: 0.008 });
      b.dome(0.375, o.coat, [0, 0.34, -0.03], 1.3, { r: [-0.4, 0, 0], g: -1 });
      b.both((s) => {
        b.horn([[s * 0.26, 0.5, 0], [s * 0.52, 0.56, 0.02], [s * 0.56, 0.92, 0.1]], 0.1, 0.02, o.accent);
        b.ball(0.12, DARK, [s * 0.145, 0.27, 0.265], { s: [1, 1.05, 0.5], seg: 12 });
      });
      b.ring(0.32, 0.04, o.accent, [0, 0.98, -0.02], { r: [HALF - 0.2, 0, 0], g: 0.8, seg: 22 });
      b.bone('faceA', 'head', [0, 0, 0]);
      b.both((s) => {
        b.ball(0.055, '#ff3d5a', [s * 0.135, 0.265, 0.325], { g: 1, seg: 10 });
        b.box([0.26, stern ? 0.11 : 0.075, 0.1], o.coat, [s * 0.15, stern ? 0.365 : 0.385, 0.29], { r: [0, 0, s * (stern ? 0.18 : 0.42)], round: 0.03 });
      });
      b.bone('faceB', 'head', [0, 0, 0]);
      b.both((s) => {
        b.box([0.18, 0.05, 0.05], '#ffffff', [s * 0.145, 0.27, 0.33], { r: [0, 0, 0.78], round: 0.02 }).box([0.18, 0.05, 0.05], '#ffffff', [s * 0.145, 0.27, 0.33], { r: [0, 0, -0.78], round: 0.02 });
      });
    },
  }),
};

// ---------------------------------------------------------------- bodies

interface Shape {
  /** torso width / height multiplier, limb thickness, overall scale */
  w: number;
  h: number;
  limb: number;
  scale: number;
  head: number;
  arm: number;
}

export const SHAPES: Record<VillainClass, Shape> = {
  grunt: { w: 1, h: 1, limb: 1, scale: 1, head: 1, arm: 1 },
  runner: { w: 0.82, h: 0.92, limb: 0.82, scale: 0.88, head: 1.04, arm: 1.02 },
  brute: { w: 1.72, h: 1.34, limb: 1.6, scale: 1.26, head: 0.86, arm: 1.28 },
  shield: { w: 1.12, h: 1, limb: 1.1, scale: 1.05, head: 0.96, arm: 1 },
  bomber: { w: 0.96, h: 0.92, limb: 0.92, scale: 0.94, head: 1, arm: 1 },
  flyer: { w: 0.9, h: 0.92, limb: 0.86, scale: 0.92, head: 1, arm: 0.96 },
  medic: { w: 1, h: 1.06, limb: 0.94, scale: 1, head: 1, arm: 1 },
  gunner: { w: 1.14, h: 1.02, limb: 1.05, scale: 1.05, head: 0.98, arm: 1 },
  captain: { w: 1.1, h: 1.16, limb: 1.04, scale: 1.14, head: 0.96, arm: 1.04 },
  sniper: { w: 0.94, h: 1, limb: 0.9, scale: 1, head: 1, arm: 1 },
};

function body(b: Build, o: Outfit, s: Shape) {
  const hipY = 0.5 * (0.8 + 0.2 * s.limb);
  b.bone('hips', 'root', [0, hipY, 0]);
  b.box([0.42 * s.w, 0.24, 0.34 * Math.sqrt(s.w)], o.pants, [0, 0.02, 0], { round: 0.1 });
  b.bone('torso', 'hips', [0, 0.08, 0]);
  b.group([0, 0, 0], () => {
    b.box([0.62, 0.62, 0.4], o.coat, [0, 0.32, 0], { round: 0.17, s: [s.w, 1, 1] });
    o.chest(b, o, s.w);
  }, [0, 0, 0], [1, s.h, Math.sqrt(s.w)]);

  b.bone('head', 'torso', [0, 0.62 * s.h, 0.02 * s.w]);
  for (const [name, side] of [['armL', 1], ['armR', -1]] as Array<[string, number]>) {
    b.bone(name, 'torso', [side * 0.36 * s.w, 0.5 * s.h, 0]);
    b.ball(0.15 * s.limb, o.coat, [0, 0, 0], { seg: 12 });
    b.pill(0.108 * s.limb, 0.24 * s.arm, o.coat, [0, -0.19 * s.arm, 0]);
    b.cyl(0.125 * s.limb, 0.13 * s.limb, 0.09, darken(o.coat, 0.35), [0, -0.38 * s.arm, 0], { seg: 12 });
    b.ball(0.138 * s.limb, o.glove, [0, -0.5 * s.arm, 0], { seg: 12 });
  }
  for (const [name, side] of [['legL', 1], ['legR', -1]] as Array<[string, number]>) {
    b.bone(name, 'hips', [side * 0.15 * s.w, -0.02, 0]);
    b.pill(0.115 * s.limb, 0.14, o.pants, [0, -0.14, 0]);
    b.box([0.23 * s.limb, 0.2, 0.33 * Math.sqrt(s.limb)], o.boots, [0, -hipY + 0.13, 0.04], { round: 0.08, g: -1 });
  }
}

// ---------------------------------------------------------------- props per class

function props(b: Build, cls: VillainClass, o: Outfit, d: BiomeDef) {
  const theme = d.accentColor;
  switch (cls) {
    case 'grunt': {
      // spiked bat
      b.bone('prop', 'armR', [0, -0.5, 0]);
      b.rod(0.11, 0.05, 0.78, '#c98a4a', [0, 0, 0.34]);
      b.rod(0.055, 0.055, 0.2, '#e8362c', [0, 0, 0.0]);
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4;
        b.cone(0.03, 0.12, '#dfe6f5', [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.44 + i * 0.055], { r: [0, 0, a - HALF], seg: 6 });
      }
      break;
    }
    case 'runner': {
      b.use('legL').box([0.25, 0.09, 0.4], theme, [0, -0.42, 0.05], { round: 0.04 });
      b.use('legR').box([0.25, 0.09, 0.4], theme, [0, -0.42, 0.05], { round: 0.04 });
      b.bone('prop', 'torso', [0, 0.34, -0.2]);
      b.horn([[0.05, 0.16, 0], [0.12, 0.16, -0.3], [0.05, 0.05, -0.55], [0.12, 0.1, -0.8]], 0.075, 0.05, theme);
      b.horn([[-0.05, 0.14, 0], [-0.08, 0.06, -0.26], [-0.02, -0.06, -0.48]], 0.065, 0.04, darken(theme, 0.2));
      break;
    }
    case 'brute': {
      b.use('torso');
      b.both((s) => {
        b.ball(0.27, darken(theme, 0.15), [s * 0.62, 0.74, 0], { s: [1, 0.78, 1.05], g: -1, seg: 14 });
        for (let i = 0; i < 3; i++) b.cone(0.07, 0.22, '#f3f0ff', [s * (0.5 + i * 0.14), 0.95 - i * 0.07, 0], { r: [0, 0, -s * i * 0.35], seg: 8 });
      });
      b.box([1.1, 0.13, 0.66], DARK, [0, 0.12, 0], { round: 0.05 }).ball(0.13, '#ffd23c', [0, 0.12, 0.33], { s: [1, 1, 0.5], g: -1, seg: 14 });
      b.bone('prop', 'armR', [0, -0.68, 0]);
      b.rod(0.06, 0.06, 1.15, '#7a4a2c', [0, 0, 0.3]);
      b.box([0.42, 0.62, 0.42], '#8791ad', [0, 0, 0.86], { round: 0.07, g: -1 });
      b.box([0.46, 0.16, 0.46], theme, [0, 0, 0.86], { round: 0.04 });
      break;
    }
    case 'shield': {
      b.bone('prop', 'torso', [0.06, 0.12, 0.52]);
      const plate = mix(theme, '#ffffff', 0.12);
      b.slab([[-0.46, 0.56], [0.46, 0.56], [0.5, 0.1], [0.42, -0.42], [0, -0.68], [-0.42, -0.42], [-0.5, 0.1]], 0.12, '#dfe6f5', [0, 0.06, 0], { g: -1, bevel: 0.03 });
      b.slab([[-0.37, 0.46], [0.37, 0.46], [0.4, 0.08], [0.33, -0.35], [0, -0.56], [-0.33, -0.35], [-0.4, 0.08]], 0.14, plate, [0, 0.06, 0.015], { bevel: 0.02 });
      b.ball(0.14, '#fff7e2', [0, 0.14, 0.09], { s: [1, 0.95, 0.6], seg: 14 }).box([0.14, 0.11, 0.07], '#fff7e2', [0, 0.02, 0.1], { round: 0.03 });
      b.both((s) => b.ball(0.042, DARK, [s * 0.055, 0.14, 0.165], { seg: 8 }));
      b.both((s) => b.box([0.42, 0.07, 0.05], '#fff7e2', [0, -0.16, 0.09], { r: [0, 0, s * 0.5], round: 0.025 }));
      break;
    }
    case 'bomber': {
      b.bone('prop', 'torso', [0, 0.16, 0.5]);
      b.ball(0.4, '#2d2838', [0, 0, 0], { g: -1, seg: 20 });
      b.cyl(0.12, 0.14, 0.14, '#6d7694', [0.1, 0.38, 0.04], { r: [0, 0, -0.25], seg: 12 });
      b.horn([[0.12, 0.44, 0.04], [0.2, 0.56, 0.04], [0.32, 0.58, 0.08]], 0.032, 0.028, '#e8d3a8');
      b.ball(0.13, '#fff7e2', [0, 0.02, 0.36], { s: [1, 0.95, 0.5], seg: 12 });
      b.both((s) => b.ball(0.036, DARK, [s * 0.05, 0.03, 0.43], { seg: 6 }));
      b.bone('spark', 'prop', [0.34, 0.6, 0.09]);
      b.star(0.17, 0.07, 6, 0.05, '#ffd23c', [0, 0, 0], { g: 1 });
      b.star(0.1, 0.045, 6, 0.08, '#ffffff', [0, 0, 0], { g: 1, r: [0, 0, 0.4] });
      break;
    }
    case 'flyer': {
      b.use('torso');
      b.both((s) => {
        b.cyl(0.13, 0.15, 0.5, theme, [s * 0.17, 0.36, -0.32], { g: -1, seg: 14 });
        b.dome(0.13, '#fff7e2', [s * 0.17, 0.61, -0.32], HALF, { seg: 14 });
        b.cyl(0.1, 0.15, 0.12, '#55607e', [s * 0.17, 0.08, -0.32], { seg: 14 });
        b.slab([[0, 0], [0.44, -0.18], [0.5, -0.02], [0.42, 0.16], [0, 0.24]], 0.06, '#dfe6f5', [s * 0.26, 0.36, -0.3], { r: [0, s < 0 ? Math.PI : 0, 0], g: -1 });
      });
      b.bone('flame', 'torso', [0, 0.0, -0.32]);
      b.both((s) => {
        b.cone(0.13, 0.5, '#ff8a2a', [s * 0.17, -0.24, 0], { r: [Math.PI, 0, 0], g: 1, seg: 10 });
        b.cone(0.075, 0.32, '#fff3a8', [s * 0.17, -0.15, 0.05], { r: [Math.PI, 0, 0], g: 1, seg: 10 });
      });
      b.bone('prop', 'armR', [0, -0.5, 0]);
      b.box([0.13, 0.17, 0.4], '#55607e', [0, 0.02, 0.16], { round: 0.04 }).rod(0.05, 0.05, 0.14, theme, [0, 0.04, 0.4]);
      break;
    }
    case 'medic': {
      b.use('torso');
      b.box([0.5, 0.56, 0.24], '#ffffff', [0, 0.34, -0.32], { round: 0.07, g: -1 });
      b.box([0.34, 0.12, 0.05], '#2fd66a', [0, 0.78, -0.3], { round: 0.03, g: 0.6 });
      b.box([0.12, 0.34, 0.05], '#2fd66a', [0, 0.78, -0.3], { round: 0.03, g: 0.6 });
      b.bone('prop', 'armR', [0, -0.5, 0]);
      b.cyl(0.04, 0.04, 1.25, '#f3f0ff', [0, 0.2, 0.05], { seg: 8 });
      b.box([0.42, 0.14, 0.12], '#2fd66a', [0, 0.92, 0.05], { round: 0.04, g: 0.8 });
      b.box([0.14, 0.42, 0.12], '#2fd66a', [0, 0.92, 0.05], { round: 0.04, g: 0.8 });
      break;
    }
    case 'gunner': {
      b.bone('prop', 'torso', [-0.12, 0.2, 0.36]);
      b.box([0.2, 0.22, 0.56], '#55607e', [0, 0.02, 0.1], { round: 0.06, g: -1 });
      b.rod(0.12, 0.14, 0.4, theme, [0, 0.05, 0.52], { g: -1 });
      b.rod(0.17, 0.13, 0.12, '#dfe6f5', [0, 0.05, 0.74]).rod(0.09, 0.09, 0.03, DARK, [0, 0.05, 0.81]);
      b.axle(0.17, 0.14, '#ffd23c', [0, -0.15, 0.2], { seg: 16, g: -1 });
      b.use('torso').box([0.4, 0.42, 0.2], '#7a4a2c', [0, 0.36, -0.3], { round: 0.06 });
      for (let i = 0; i < 3; i++) b.cone(0.07, 0.26, '#ff5a4a', [(i - 1) * 0.12, 0.66, -0.3], { seg: 8 });
      break;
    }
    case 'captain': {
      const gold = '#ffcf3a';
      const coat = darken(o.coat, 0.28);
      // long coat, open at the front
      b.use('hips');
      b.box([0.6, 0.5, 0.1], coat, [0, -0.14, -0.22], { r: [0.14, 0, 0], round: 0.04 });
      b.both((s) => {
        b.box([0.1, 0.5, 0.44], coat, [s * 0.32, -0.14, -0.02], { r: [0, 0, s * 0.12], round: 0.04 });
        b.box([0.17, 0.48, 0.08], coat, [s * 0.24, -0.14, 0.21], { r: [-0.1, 0, s * 0.14], round: 0.035 });
      });
      b.use('torso');
      b.both((s) => {
        b.cyl(0.2, 0.22, 0.08, gold, [s * 0.4, 0.72, 0], { seg: 16, g: -1 });
        for (let i = 0; i < 5; i++) {
          const a = (i - 2) * 0.62;
          b.cyl(0.026, 0.026, 0.13, darken(gold, 0.16), [s * (0.4 + Math.cos(a) * 0.185), 0.65, Math.sin(a) * 0.185], { seg: 6 });
        }
      });
      b.box([0.13, 0.86, 0.06], theme, [0.02, 0.37, 0.215], { r: [0, 0, 0.72], round: 0.02 });
      b.star(0.1, 0.045, 5, 0.05, gold, [-0.2, 0.5, 0.25], { g: -1 });
      b.box([0.7, 0.1, 0.48], DARK, [0, 0.05, 0], { round: 0.04 }).box([0.15, 0.13, 0.05], gold, [0, 0.05, 0.24], { round: 0.02, g: -1 });
      // colours on the back, so everybody knows who gives the orders
      b.bone('flag', 'torso', [0.3, 0.3, -0.3]);
      b.cyl(0.036, 0.036, 1.75, '#8a5a34', [0, 0.72, 0], { seg: 8 });
      b.gemstone(0.1, gold, [0, 1.68, 0], { s: [0.8, 1.5, 0.8], g: -1 });
      const cut = (w: number, h: number): [number, number][] => [[0, 0], [w, 0], [w - 0.19, -h / 2], [w, -h], [0, -h]];
      b.slab(cut(0.92, 0.6), 0.045, theme, [0.02, 1.56, 0], { bevel: 0.012 });
      b.slab(cut(0.8, 0.48), 0.055, darken(theme, 0.42), [0.05, 1.5, 0], { bevel: 0.01 });
      b.ball(0.13, '#fff7e2', [0.34, 1.3, 0.03], { s: [1, 0.92, 0.42], seg: 14 }).box([0.13, 0.1, 0.07], '#fff7e2', [0.34, 1.18, 0.03], { round: 0.025 });
      b.both((s) => b.ball(0.036, DARK, [0.34 + s * 0.05, 1.29, 0.085], { seg: 8 }));
      // sabre
      b.bone('prop', 'armR', [0, -0.52, 0]);
      b.rod(0.045, 0.045, 0.24, '#5a3524', [0, 0, 0]);
      b.box([0.26, 0.07, 0.07], gold, [0, 0, 0.14], { round: 0.03, g: -1 }).ball(0.065, gold, [0, 0, -0.14], { g: -1, seg: 10 });
      b.horn([[0, 0, 0.16], [0, 0.03, 0.62], [0, 0.17, 1.1]], 0.062, 0.012, '#eef3ff');
      break;
    }
    case 'sniper': {
      const cape = mix(darken(o.coat, 0.36), '#46523f', 0.35);
      b.use('torso');
      b.lathe([[0.15, 0.72], [0.31, 0.66], [0.45, 0.42], [0.53, 0.14], [0.47, 0.13], [0.36, 0.4], [0.14, 0.64]], cape, [0, 0, -0.02], { s: [1, 1, 0.82], seg: 18 });
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2 + 0.3;
        const tone = i % 3 === 0 ? theme : i % 3 === 1 ? cape : darken(cape, 0.25);
        b.cone(0.1, 0.3 + (i % 2) * 0.1, tone, [Math.sin(a) * 0.48, 0.05 - (i % 2) * 0.03, Math.cos(a) * 0.4 - 0.02], { r: [Math.PI, 0, 0], seg: 5 });
        if (i % 2) b.cone(0.085, 0.24, tone, [Math.sin(a) * 0.36, 0.38, Math.cos(a) * 0.3 - 0.02], { r: [Math.PI, 0, 0], seg: 5 });
      }
      // aiming glass over one eye
      b.use('head').rod(0.1, 0.085, 0.12, DARK, [-0.15, 0.285, 0.37], { seg: 14 }).rod(0.07, 0.07, 0.03, '#ff3b2e', [-0.15, 0.285, 0.44], { seg: 14, g: 1 });
      b.box([0.1, 0.05, 0.42], DARK, [-0.31, 0.3, 0.16], { r: [0, 0.5, 0], round: 0.02 });
      // a rifle longer than its owner
      b.bone('prop', 'torso', [-0.12, 0.4, 0.34]);
      b.box([0.13, 0.17, 0.62], '#4a5470', [0, 0, 0.06], { round: 0.04, g: -1 });
      b.box([0.11, 0.21, 0.36], theme, [0, -0.06, -0.36], { round: 0.05 });
      b.rod(0.042, 0.05, 1.2, '#8c97b5', [0, 0.03, 0.92], { g: -1 });
      b.rod(0.085, 0.085, 0.2, DARK, [0, 0.03, 1.56]).rod(0.09, 0.09, 0.05, theme, [0, 0.03, 1.42]);
      b.rod(0.085, 0.085, 0.42, DARK, [0, 0.2, 0.1], { seg: 14 }).rod(0.095, 0.095, 0.04, '#ff3b2e', [0, 0.2, 0.33], { seg: 14, g: 1 });
      b.box([0.05, 0.09, 0.08], DARK, [0, 0.11, 0.1]);
      b.box([0.09, 0.22, 0.12], DARK, [0, -0.17, 0.16], { r: [0.2, 0, 0], round: 0.03 });
      break;
    }
  }
}

const cache = new Map<string, Model>();

export function villainModel(d: BiomeDef, cls: VillainClass): Model {
  const key = `${d.stageStart}:${cls}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const o = OUTFITS[d.headgear]({ ...d, villainPrimary: lift(d.villainPrimary, 0.3), villainSecondary: lift(d.villainSecondary, 0.2) });
  const s = SHAPES[cls];
  const b = new Build();
  body(b, o, s);
  b.use('head');
  b.group([0, 0, 0], () => o.head(b, o, SERIOUS.includes(cls)), [0, 0, 0], s.head);
  props(b, cls, o, d);
  const m = b.done();
  cache.set(key, m);
  return m;
}

/** Lets go of models from sectors that are no longer on screen. */
export function forgetVillains(keepStageStart: number) {
  for (const [key, m] of cache) {
    if (!key.startsWith(`${keepStageStart}:`)) {
      m.geo.dispose();
      cache.delete(key);
    }
  }
}

// ---------------------------------------------------------------- animation

export interface VillainPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** distance walked, drives the step cycle */
  stride: number;
  speed: number;
  /** 0..1 */
  flash: number;
  squash: number;
  /** 0..1 progress of a swing at the barricade, 0 when idle */
  strike: number;
  frozen: boolean;
  spawn: number;
  shieldUp: boolean;
  scale: number;
}

const tv = new THREE.Vector3();
const frozenTint = new THREE.Color('#bfeaff');

export function poseVillain(rig: Rig, cls: VillainClass, p: VillainPose, time: number, seed: number, dt: number) {
  const shape = SHAPES[cls];
  const hips = rig.get('hips')!;
  const torso = rig.get('torso')!;
  const head = rig.get('head')!;
  const armL = rig.get('armL')!;
  const armR = rig.get('armR')!;
  const legL = rig.get('legL')!;
  const legR = rig.get('legR')!;
  const prop = rig.get('prop');
  const tail = rig.get('tail');
  const t = p.frozen ? 0 : time + seed;
  const hipY = 0.5 * (0.8 + 0.2 * shape.limb);

  const ph = p.stride * (cls === 'runner' ? 2.7 : cls === 'brute' ? 2.0 : 3.1) + seed;
  const gait = clamp(p.speed / 1.1, 0, 1);
  const s = Math.sin(ph) * gait;
  const c = Math.cos(ph);

  const sq = p.squash;
  const size = p.scale * shape.scale * (0.2 + 0.8 * p.spawn);
  rig.root.position.set(p.x, p.y, p.z);
  rig.root.rotation.set(0, p.yaw, 0);
  rig.root.scale.set(size * (1 + sq * 0.16), size * (1 - sq * 0.2), size * (1 + sq * 0.16));

  let lean = 0.1;
  let bob = Math.abs(c) * 0.09 * gait;
  let twist = s * 0.2;
  let roll = s * 0.06;
  legL.rotation.set(s * 0.85, 0, 0.05);
  legR.rotation.set(-s * 0.85, 0, -0.05);
  armL.scale.set(1, 1, 1);
  armR.scale.set(1, 1, 1);

  switch (cls) {
    case 'grunt':
      armL.rotation.set(-s * 0.9, 0, 0.25);
      armR.rotation.set(-0.95 + s * 0.35, 0, -0.35);
      if (prop) prop.rotation.set(-0.95, 0, 0.2);
      roll = s * 0.1;
      break;
    case 'runner':
      // head down, arms streaming behind
      lean = 0.62;
      bob = Math.abs(c) * 0.16 * gait;
      legL.rotation.x = s * 1.35;
      legR.rotation.x = -s * 1.35;
      armL.rotation.set(1.05 + s * 0.18, 0, 0.42);
      armR.rotation.set(1.05 - s * 0.18, 0, -0.42);
      if (prop) prop.rotation.set(0.35 + Math.sin(t * 9) * 0.14, Math.sin(t * 7) * 0.2, 0);
      break;
    case 'brute':
      lean = 0.16;
      bob = Math.abs(c) * 0.13 * gait;
      roll = s * 0.13;
      twist = s * 0.28;
      armL.rotation.set(-s * 0.7, 0, 0.42);
      armR.rotation.set(-0.55 + s * 0.3, 0, -0.5);
      if (prop) prop.rotation.set(-0.75, 0, 0.25);
      break;
    case 'shield':
      lean = 0.2;
      if (p.shieldUp) {
        reach(armL, tv.set(0.24, 0.2, 0.3), 0.5);
        reach(armR, tv.set(-0.14, 0.2, 0.3), 0.5);
      } else {
        armL.rotation.set(-s * 0.9, 0, 0.25);
        armR.rotation.set(s * 0.9, 0, -0.25);
      }
      if (prop) {
        prop.scale.setScalar(p.shieldUp ? 1 : 0.0001);
        prop.rotation.set(-lean, 0, s * 0.05);
      }
      break;
    case 'bomber': {
      lean = -0.12;
      bob = Math.abs(c) * 0.12 * gait;
      if (prop) {
        prop.rotation.set(0, 0, s * 0.12);
        reach(armL, tv.set(0.3, 0.06, 0.48), 0.5);
        reach(armR, tv.set(-0.3, 0.06, 0.48), 0.5);
      }
      const spark = rig.get('spark');
      if (spark) {
        spark.rotation.z = t * 11;
        spark.scale.setScalar(0.85 + Math.sin(t * 31) * 0.35);
      }
      break;
    }
    case 'flyer': {
      lean = 0.42;
      bob = Math.sin(t * 3.2) * 0.14;
      legL.rotation.set(0.75 + Math.sin(t * 4) * 0.14, 0, 0.06);
      legR.rotation.set(0.95 - Math.sin(t * 4) * 0.14, 0, -0.06);
      armL.rotation.set(0.25, 0, 0.75);
      armR.rotation.set(-1.15, 0, -0.15);
      const flame = rig.get('flame');
      if (flame) flame.scale.set(1, 0.85 + Math.sin(t * 38) * 0.25, 1);
      roll = Math.sin(t * 2.1) * 0.14;
      break;
    }
    case 'medic':
      armL.rotation.set(-0.8 + Math.sin(t * 5) * 0.25, 0, 0.7);
      armR.rotation.set(-0.7, 0, -0.35);
      if (prop) prop.rotation.set(0.7, 0, 0.3);
      break;
    case 'gunner':
      lean = 0.04;
      if (prop) {
        reach(armR, tv.set(-0.12, 0.1, 0.3), 0.5);
        reach(armL, tv.set(-0.06, 0.14, 0.62), 0.5);
        prop.position.z = 0.36 - p.strike * 0.14;
      }
      break;
    case 'captain': {
      // chin up, one hand on the hip, sabre at the shoulder
      lean = -0.04;
      bob *= 0.6;
      twist = s * 0.1;
      roll = s * 0.03;
      reach(armL, tv.set(0.3, 0.06, 0.16), 0.52);
      armR.rotation.set(-0.75 + s * 0.12, 0, -0.42);
      if (prop) prop.rotation.set(-0.85, -0.8, 0);
      const flag = rig.get('flag');
      if (flag) flag.rotation.set(-0.12, Math.sin(t * 2.6) * 0.16, -0.06 + Math.sin(t * 1.9) * 0.035);
      break;
    }
    case 'sniper': {
      // walks with the muzzle down, drops to one knee to shoot
      const store = rig.root.userData as { kneel?: number };
      const k = (store.kneel = (store.kneel ?? 0) + ((p.speed > 0.05 ? 0 : 1) - (store.kneel ?? 0)) * damp(9, dt));
      lean = 0.16 - k * 0.06;
      bob = bob * (1 - k) - k * 0.2;
      legL.rotation.set(s * 0.85 * (1 - k) - 1.15 * k, 0, 0.05 + k * 0.12);
      legR.rotation.set(-s * 0.85 * (1 - k) + 1.2 * k, 0, -0.05);
      if (prop) {
        reach(armR, tv.set(-0.14, 0.3, 0.26), 0.5);
        reach(armL, tv.set(-0.04, 0.36, 0.62), 0.5);
        prop.position.y = 0.4 + k * 0.06;
        prop.rotation.set(0.5 * (1 - k) - lean * k + Math.sin(t * 1.3) * 0.012, 0, 0);
        twist *= 1 - k;
      }
      break;
    }
  }

  // Swing at the barricade: wind up, then slam down.
  if (p.strike > 0 && cls !== 'gunner' && cls !== 'sniper') {
    const k = p.strike;
    const up = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
    const slam = k < 0.55 ? 0 : Math.sin(((k - 0.55) / 0.45) * Math.PI);
    if (cls === 'shield' && p.shieldUp) {
      if (prop) prop.position.z = 0.52 + slam * 0.35;
    } else if (cls !== 'bomber') {
      armR.rotation.x = -0.6 - up * 2.3 + slam * 0.6;
      if (cls === 'runner' || cls === 'medic' || cls === 'flyer') armL.rotation.x = armR.rotation.x;
      if (cls === 'captain' && prop) prop.rotation.set(-0.85 + up * 0.4 + slam * 0.75, -0.8 * (1 - Math.max(up, slam)), 0);
    }
    lean += slam * 0.45 - up * 0.18;
  }

  hips.position.y = hipY + bob;
  hips.rotation.set(0, twist * 0.5, roll);
  torso.rotation.set(lean, -twist, -roll * 0.5);
  head.rotation.set(-lean * 0.75, twist * 0.5, -roll + Math.sin(t * 2.3) * 0.05);
  if (tail) tail.rotation.set(0.1 + Math.sin(t * 6) * 0.12, Math.sin(t * 4.4) * 0.3, 0);

  const hit = p.flash > 0;
  rig.get('faceA')?.scale.setScalar(hit ? 0.0001 : 1);
  rig.get('faceB')?.scale.setScalar(hit ? 1 : 0.0001);

  rig.look.uFlash.value = p.flash > 0.62 ? 0.75 : 0;
  rig.look.uMono.value += ((p.frozen ? 1 : 0) - rig.look.uMono.value) * damp(16, dt);
  rig.look.uTint.value.copy(frozenTint);
  rig.sync();
}
