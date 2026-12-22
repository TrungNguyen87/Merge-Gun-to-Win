/**
 * The 25 weapon bodies. Barrels point along +Z, the grip sits at the origin.
 * Tiers above 25 reuse the bodies in a prestige finish.
 */
import { WEAPONS } from '../game/weapons';
import { Build, Model, Vec3, darken, lighten, mix } from './kit';

export interface GunModel extends Model {
  muzzle: Vec3;
  /** Has a `spin` bone that turns while firing. */
  spins: boolean;
}

interface Paint {
  main: string;
  deep: string;
  pale: string;
  glow: string;
  steel: string;
  bright: string;
  dark: string;
  wood: string;
  trim: string;
}

const HALF = Math.PI / 2;

/** Metal finishes for prestige laps through the weapon list. */
const FINISH = [
  { steel: '#6f7c97', bright: '#c9d3e6', dark: '#363a52', wood: '#b9652e', trim: '#ffc23d' },
  { steel: '#e0a52c', bright: '#ffe08a', dark: '#5c3a1c', wood: '#7a2436', trim: '#fff2bf' },
  { steel: '#3b3550', bright: '#8d82b8', dark: '#1f1a2e', wood: '#4a2a6b', trim: '#ff4fa3' },
  { steel: '#b9d9f2', bright: '#ffffff', dark: '#4c6a9c', wood: '#6fb7d9', trim: '#7dffe0' },
];

function paintFor(tier: number): Paint {
  const def = WEAPONS[(tier - 1) % WEAPONS.length];
  const lap = Math.floor((tier - 1) / WEAPONS.length);
  const f = FINISH[Math.min(lap, FINISH.length - 1)];
  const main = lap === 0 ? def.color : mix(def.color, f.trim, 0.25);
  return { main, deep: darken(main, 0.38), pale: lighten(main, 0.45), glow: def.accent, ...f };
}

/** Side-profile plate: outline given as [forward, up]. */
function plate(b: Build, pts: Array<[number, number]>, width: number, color: string, at: Vec3, g = 0) {
  b.slab(pts, width, color, at, { r: [0, -HALF, 0], g });
}

function grip(b: Build, color: string, at: Vec3 = [0, -0.2, -0.04], tilt = 0.28) {
  b.box([0.15, 0.38, 0.18], color, at, { r: [tilt, 0, 0], round: 0.055 });
}

function guard(b: Build, p: Paint, at: Vec3 = [0, -0.09, 0.16]) {
  b.ring(0.095, 0.026, p.dark, at, { r: [0, HALF, 0], seg: 12 });
}

const muzzle = (z: number, y: number): Vec3 => [0, y, z];

type Maker = (b: Build, p: Paint) => Vec3;

const MAKERS: Maker[] = [
  // 1 Scout Pistol
  (b, p) => {
    b.box([0.2, 0.22, 0.78], p.main, [0, 0.1, 0.22], { g: -1 });
    b.box([0.16, 0.13, 0.62], p.dark, [0, -0.05, 0.2]);
    b.box([0.215, 0.09, 0.24], p.bright, [0, 0.12, 0.36]);
    for (let i = 0; i < 3; i++) b.box([0.225, 0.15, 0.035], p.dark, [0, 0.11, -0.12 + i * 0.075]);
    b.rod(0.055, 0.055, 0.1, p.dark, [0, 0.1, 0.64]);
    b.box([0.05, 0.07, 0.06], '#ff5a4a', [0, 0.24, 0.55]);
    b.box([0.12, 0.06, 0.06], p.dark, [0, 0.235, -0.1]);
    grip(b, p.wood);
    guard(b, p);
    return muzzle(0.7, 0.1);
  },
  // 2 Heavy Sidearm
  (b, p) => {
    b.rod(0.1, 0.11, 0.66, p.bright, [0, 0.14, 0.6], { g: -1 });
    b.box([0.12, 0.1, 0.56], p.steel, [0, 0.02, 0.55]);
    b.box([0.06, 0.05, 0.72], p.main, [0, 0.26, 0.52]);
    b.box([0.05, 0.1, 0.07], '#ff5a4a', [0, 0.3, 0.86]);
    b.rod(0.2, 0.2, 0.32, p.main, [0, 0.08, 0.12], { g: -1, seg: 12 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.rod(0.045, 0.045, 0.34, p.dark, [Math.cos(a) * 0.125, 0.08 + Math.sin(a) * 0.125, 0.12], { seg: 6 });
    }
    b.box([0.14, 0.14, 0.2], p.steel, [0, 0.14, -0.12]);
    b.box([0.07, 0.16, 0.08], p.dark, [0, 0.27, -0.2], { r: [-0.5, 0, 0] });
    b.horn([[0, 0, -0.1], [0, -0.18, -0.14], [0, -0.4, -0.26]], 0.1, 0.13, p.wood);
    b.ball(0.05, p.trim, [0.1, -0.16, -0.15]).ball(0.05, p.trim, [-0.1, -0.16, -0.15]);
    guard(b, p, [0, -0.1, 0.1]);
    return muzzle(0.95, 0.14);
  },
  // 3 Compact SMG
  (b, p) => {
    b.box([0.24, 0.3, 0.7], p.main, [0, 0.1, 0.16], { g: -1 });
    b.box([0.255, 0.08, 0.5], p.deep, [0, 0.03, 0.18]);
    b.box([0.1, 0.07, 0.3], p.dark, [0, 0.28, 0.1]);
    b.rod(0.13, 0.13, 0.5, p.dark, [0, 0.13, 0.74]);
    b.rod(0.075, 0.13, 0.06, p.steel, [0, 0.13, 1.02]);
    b.box([0.13, 0.62, 0.16], p.dark, [0, -0.34, -0.02], { r: [0.05, 0, 0] });
    b.box([0.17, 0.34, 0.2], p.wood, [0, -0.18, -0.02]);
    b.box([0.05, 0.05, 0.42], p.steel, [0.09, 0.2, -0.34]).box([0.05, 0.05, 0.42], p.steel, [-0.09, 0.2, -0.34]);
    b.box([0.24, 0.32, 0.06], p.steel, [0, 0.1, -0.56]);
    guard(b, p, [0, -0.1, 0.17]);
    return muzzle(1.08, 0.13);
  },
  // 4 Tactical Burst
  (b, p) => {
    plate(b, [[-0.72, 0.16], [-0.3, 0.12], [-0.3, -0.02], [-0.68, -0.2], [-0.74, -0.16]], 0.16, p.dark, [0, 0.06, 0]);
    b.box([0.2, 0.26, 0.62], p.main, [0, 0.08, 0.02], { g: -1 });
    b.box([0.24, 0.2, 0.5], p.dark, [0, 0.1, 0.55]);
    for (let i = 0; i < 4; i++) b.box([0.26, 0.07, 0.06], p.main, [0, 0.12, 0.38 + i * 0.12]);
    b.rod(0.05, 0.05, 0.4, p.steel, [0, 0.12, 0.96]);
    b.rod(0.08, 0.08, 0.14, p.dark, [0, 0.12, 1.12]);
    b.box([0.07, 0.05, 0.5], p.dark, [0, 0.35, 0.02]);
    b.box([0.07, 0.14, 0.06], p.dark, [0, 0.27, -0.18]).box([0.07, 0.14, 0.06], p.dark, [0, 0.27, 0.22]);
    b.box([0.12, 0.4, 0.2], p.steel, [0, -0.24, 0.26], { r: [-0.22, 0, 0] });
    b.box([0.13, 0.08, 0.21], p.main, [0, -0.42, 0.3], { r: [-0.22, 0, 0] });
    grip(b, p.dark, [0, -0.18, -0.12]);
    return muzzle(1.2, 0.12);
  },
  // 5 Riot Shotgun
  (b, p) => {
    plate(b, [[-0.8, 0.12], [-0.22, 0.14], [-0.16, -0.04], [-0.74, -0.26], [-0.84, -0.2]], 0.17, p.wood, [0, 0.02, 0]);
    b.box([0.22, 0.28, 0.5], p.main, [0, 0.08, 0.04], { g: -1 });
    b.rod(0.095, 0.095, 0.98, p.steel, [0, 0.16, 0.74], { g: -1 });
    b.rod(0.075, 0.075, 0.82, p.dark, [0, 0.0, 0.66]);
    b.rod(0.14, 0.14, 0.36, p.wood, [0, 0.0, 0.66]);
    for (let i = 0; i < 4; i++) b.rod(0.15, 0.15, 0.03, darken(p.wood, 0.4), [0, 0.0, 0.54 + i * 0.08]);
    b.rod(0.12, 0.12, 0.07, p.main, [0, 0.16, 1.22]);
    b.ball(0.035, p.trim, [0, 0.28, 1.2]);
    for (let i = 0; i < 4; i++) {
      b.cyl(0.04, 0.04, 0.16, '#ff5a4a', [0.14, 0.12, -0.1 + i * 0.09], { seg: 8 });
      b.cyl(0.042, 0.042, 0.05, p.trim, [0.14, 0.03, -0.1 + i * 0.09], { seg: 8 });
    }
    guard(b, p, [0, -0.09, 0.0]);
    return muzzle(1.28, 0.16);
  },
  // 6 Enforcer Carbine
  (b, p) => {
    plate(b, [[-0.78, 0.06], [-0.28, 0.12], [-0.26, -0.03], [-0.72, -0.22]], 0.15, p.wood, [0, 0.05, 0]);
    b.box([0.19, 0.24, 0.64], p.main, [0, 0.08, 0.02], { g: -1 });
    b.box([0.17, 0.08, 0.5], p.deep, [0, 0.22, -0.02]);
    b.box([0.2, 0.18, 0.4], p.wood, [0, 0.05, 0.52]);
    b.rod(0.06, 0.06, 0.38, p.wood, [0, 0.2, 0.52]);
    b.rod(0.048, 0.048, 0.5, p.steel, [0, 0.09, 0.94]);
    b.rod(0.08, 0.06, 0.16, p.dark, [0, 0.09, 1.2]);
    plate(b, [[-0.03, 0], [0.03, 0], [0.05, 0.2], [-0.05, 0.2]], 0.05, p.dark, [0, 0.12, 1.05]);
    for (let i = 0; i < 4; i++) {
      b.box([0.12, 0.17, 0.2], i % 2 ? p.steel : p.dark, [0, -0.14 - i * 0.12, 0.26 + i * i * 0.022], { r: [-0.12 - i * 0.17, 0, 0] });
    }
    grip(b, p.wood, [0, -0.18, -0.12]);
    guard(b, p, [0, -0.08, 0.04]);
    return muzzle(1.28, 0.09);
  },
  // 7 Vector SMG
  (b, p) => {
    plate(b, [[-0.42, 0.24], [0.62, 0.24], [0.74, 0.08], [0.6, -0.06], [0.12, -0.08], [-0.1, 0.02], [-0.46, 0.02]], 0.22, '#eef3fa', [0, 0.04, 0], -1);
    plate(b, [[0.02, 0.0], [0.4, -0.02], [0.52, -0.22], [0.24, -0.3], [0.1, -0.16]], 0.19, p.main, [0, 0.0, 0], -1);
    b.box([0.235, 0.045, 0.86], p.main, [0, 0.17, 0.12]);
    b.box([0.24, 0.03, 0.5], p.glow, [0, 0.09, 0.2], { g: 1 });
    b.box([0.12, 0.44, 0.16], p.dark, [0, -0.42, 0.36], { r: [-0.2, 0, 0] });
    b.rod(0.07, 0.07, 0.24, p.dark, [0, 0.13, 0.82]);
    b.rod(0.045, 0.045, 0.26, p.glow, [0, 0.13, 0.84], { g: 1 });
    b.box([0.09, 0.1, 0.24], p.dark, [0, 0.34, 0.12]).box([0.07, 0.05, 0.02], p.glow, [0, 0.35, 0.25], { g: 1 });
    b.box([0.06, 0.06, 0.36], p.steel, [0, 0.2, -0.56]).box([0.14, 0.3, 0.06], p.dark, [0, 0.1, -0.74]);
    grip(b, p.dark, [0, -0.16, -0.14]);
    return muzzle(0.98, 0.13);
  },
  // 8 Longbow Rifle
  (b, p) => {
    plate(b, [[-0.78, 0.14], [-0.2, 0.14], [-0.14, -0.04], [-0.4, -0.06], [-0.74, -0.26]], 0.16, p.wood, [0, 0.02, 0]);
    b.box([0.18, 0.2, 0.86], p.wood, [0, 0.02, 0.32]);
    b.box([0.12, 0.09, 1.16], p.main, [0, 0.16, 0.48], { g: -1 });
    b.rod(0.045, 0.045, 0.6, p.steel, [0, 0.17, 1.2]);
    b.both((s) => {
      b.horn([[0, 0.1, 0.86], [s * 0.3, 0.12, 0.92], [s * 0.6, 0.12, 0.66], [s * 0.66, 0.12, 0.46]], 0.07, 0.035, p.main);
      b.horn([[s * 0.66, 0.12, 0.46], [s * 0.3, 0.13, 0.22], [0, 0.17, 0.08]], 0.014, 0.014, p.glow, [0, 0, 0], { g: 1 });
      b.ball(0.055, p.trim, [s * 0.66, 0.12, 0.46]);
    });
    b.rod(0.085, 0.085, 0.42, p.dark, [0, 0.36, 0.12]).rod(0.11, 0.08, 0.12, p.dark, [0, 0.36, 0.38]);
    b.rod(0.075, 0.075, 0.02, p.glow, [0, 0.36, 0.45], { g: 1 });
    b.box([0.05, 0.1, 0.06], p.dark, [0, 0.26, 0.04]).box([0.05, 0.1, 0.06], p.dark, [0, 0.26, 0.24]);
    grip(b, p.wood, [0, -0.16, -0.12]);
    return muzzle(1.52, 0.17);
  },
  // 9 Striker Scatter
  (b, p) => {
    b.box([0.26, 0.3, 0.62], p.main, [0, 0.12, 0.02], { g: -1 });
    b.axle(0.27, 0.2, p.dark, [0, -0.18, 0.28], { seg: 18 });
    b.axle(0.17, 0.225, p.main, [0, -0.18, 0.28], { seg: 18 });
    b.axle(0.06, 0.25, p.trim, [0, -0.18, 0.28]);
    for (const [x, y] of [[-0.1, 0.07], [0.1, 0.07], [0, 0.23]] as Array<[number, number]>) {
      b.rod(0.085, 0.085, 0.78, p.steel, [x, y, 0.68], { g: -1 });
      b.rod(0.1, 0.1, 0.09, p.dark, [x, y, 1.04]);
    }
    b.box([0.34, 0.09, 0.08], p.main, [0, 0.13, 0.82]);
    b.box([0.08, 0.06, 0.36], p.dark, [0, 0.36, 0.0]);
    b.box([0.14, 0.2, 0.36], p.dark, [0, 0.1, -0.44]).box([0.17, 0.32, 0.08], p.main, [0, 0.06, -0.64]);
    grip(b, p.dark, [0, -0.16, -0.16]);
    return muzzle(1.1, 0.13);
  },
  // 10 Apex Sniper
  (b, p) => {
    plate(b, [[-0.86, 0.18], [-0.22, 0.18], [-0.2, -0.02], [-0.5, -0.02], [-0.6, -0.22], [-0.86, -0.22]], 0.17, p.main, [0, 0.02, 0], -1);
    b.box([0.19, 0.24, 0.72], p.main, [0, 0.1, 0.08], { g: -1 });
    b.box([0.21, 0.07, 0.6], p.trim, [0, 0.02, 0.1]);
    b.rod(0.055, 0.075, 1.16, p.steel, [0, 0.14, 0.98], { g: -1 });
    b.box([0.24, 0.13, 0.2], p.dark, [0, 0.14, 1.54]);
    b.box([0.26, 0.05, 0.05], p.trim, [0, 0.14, 1.5]);
    b.rod(0.09, 0.09, 0.44, p.dark, [0, 0.4, 0.08]);
    b.rod(0.15, 0.09, 0.2, p.dark, [0, 0.4, 0.38]).rod(0.12, 0.12, 0.03, p.glow, [0, 0.4, 0.49], { g: 1 });
    b.rod(0.09, 0.12, 0.12, p.dark, [0, 0.4, -0.2]);
    b.cyl(0.05, 0.05, 0.1, p.trim, [0, 0.51, 0.08]);
    b.both((s) => b.box([0.045, 0.46, 0.045], p.dark, [s * 0.13, -0.12, 0.92], { r: [0, 0, s * 0.34] }));
    b.box([0.13, 0.22, 0.24], p.dark, [0, -0.1, 0.24]);
    grip(b, p.dark, [0, -0.16, -0.16]);
    return muzzle(1.66, 0.14);
  },
  // 11 Viper Dual-Burst
  (b, p) => {
    b.box([0.34, 0.26, 0.6], p.dark, [0, 0.08, 0]);
    b.box([0.2, 0.08, 0.5], p.main, [0, 0.24, -0.02], { g: -1 });
    b.both((s) => {
      const x = s * 0.17;
      b.rod(0.12, 0.14, 0.7, p.main, [x, 0.08, 0.52], { g: -1 });
      for (let i = 0; i < 3; i++) b.rod(0.146, 0.146, 0.04, p.deep, [x, 0.08, 0.32 + i * 0.16]);
      // snake head muzzle
      b.box([0.27, 0.13, 0.34], p.main, [x, 0.17, 1.0], { round: 0.06, g: -1 });
      b.box([0.23, 0.08, 0.28], p.deep, [x, 0.0, 0.98], { round: 0.035, r: [0.22, 0, 0] });
      b.both((e) => {
        b.ball(0.045, '#ffe14a', [x + e * 0.1, 0.25, 1.02], { g: 1 });
        b.cone(0.03, 0.12, '#ffffff', [x + e * 0.07, 0.07, 1.13], { r: [Math.PI, 0, 0], seg: 6 });
      });
    });
    b.box([0.12, 0.4, 0.18], p.steel, [0, -0.22, 0.2], { r: [-0.15, 0, 0] });
    b.horn([[0, 0.06, -0.28], [0, 0.1, -0.52], [0, -0.06, -0.72], [0, 0.08, -0.88]], 0.08, 0.03, p.main);
    grip(b, p.wood, [0, -0.17, -0.14]);
    return muzzle(1.2, 0.09);
  },
  // 12 Shredder Minigun
  (b, p) => {
    b.rod(0.26, 0.26, 0.46, p.main, [0, 0.04, 0.02], { g: -1, seg: 18 });
    b.rod(0.28, 0.28, 0.08, p.dark, [0, 0.04, 0.24], { seg: 18 }).rod(0.2, 0.26, 0.16, p.dark, [0, 0.04, -0.28], { seg: 18 });
    b.box([0.09, 0.09, 0.44], p.dark, [0, 0.44, 0.02]);
    b.box([0.08, 0.18, 0.07], p.dark, [0, 0.34, -0.14]).box([0.08, 0.18, 0.07], p.dark, [0, 0.34, 0.18]);
    b.box([0.24, 0.34, 0.36], p.steel, [0.32, -0.18, -0.02]).box([0.26, 0.06, 0.38], p.trim, [0.32, -0.04, -0.02]);
    for (let i = 0; i < 4; i++) b.box([0.05, 0.05, 0.16], p.trim, [0.3 - i * 0.03, 0.02 + i * 0.05, 0.06], { r: [0, 0, 0.6] });
    grip(b, p.dark, [0, -0.28, -0.18]);
    b.bone('spin', 'root', [0, 0.04, 0.3]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.rod(0.055, 0.055, 0.96, i % 2 ? p.bright : p.steel, [Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.48], { seg: 8 });
    }
    b.rod(0.225, 0.225, 0.06, p.dark, [0, 0, 0.4], { seg: 14 }).rod(0.235, 0.235, 0.09, p.main, [0, 0, 0.86], { seg: 14 });
    b.rod(0.05, 0.05, 0.9, p.dark, [0, 0, 0.44]);
    return muzzle(1.28, 0.04);
  },
  // 13 Ion Repeater
  (b, p) => {
    plate(b, [[-0.66, 0.22], [0.34, 0.28], [0.5, 0.12], [0.42, -0.06], [-0.18, -0.06], [-0.3, 0.02], [-0.66, -0.12]], 0.24, '#f2f6fb', [0, 0, 0], -1);
    b.box([0.255, 0.06, 0.6], p.main, [0, 0.15, -0.06]);
    b.rod(0.075, 0.075, 0.92, p.glow, [0, 0.12, 0.74], { g: 1 });
    b.rod(0.11, 0.13, 0.12, p.dark, [0, 0.12, 0.46]).rod(0.1, 0.1, 0.1, p.dark, [0, 0.12, 1.2]);
    b.box([0.05, 0.05, 0.78], p.dark, [0, 0.31, 0.78]).box([0.05, 0.05, 0.78], p.dark, [0, -0.07, 0.78]);
    b.box([0.14, 0.26, 0.24], p.main, [0, -0.16, 0.24], { g: -1 }).box([0.15, 0.06, 0.16], p.glow, [0, -0.12, 0.24], { g: 1 });
    grip(b, p.dark, [0, -0.2, -0.14]);
    b.bone('spin', 'root', [0, 0.12, 0.6]);
    for (let i = 0; i < 3; i++) {
      b.ring(0.21 - i * 0.02, 0.042, p.main, [0, 0, i * 0.22], { g: -1, seg: 18 });
      b.ball(0.05, p.glow, [0, 0.21 - i * 0.02, i * 0.22], { g: 1 });
    }
    return muzzle(1.28, 0.12);
  },
  // 14 Arc Shotgun
  (b, p) => {
    b.box([0.34, 0.3, 0.58], '#4b3f8f', [0, 0.08, 0], { g: -1 });
    b.box([0.36, 0.08, 0.4], p.main, [0, 0.16, 0]);
    b.rod(0.18, 0.2, 0.2, p.dark, [0, 0.1, 0.38], { seg: 14 });
    b.ball(0.17, p.glow, [0, 0.1, 0.6], { g: 1 });
    b.both((s) => {
      b.horn([[s * 0.16, 0.1, 0.34], [s * 0.36, 0.1, 0.6], [s * 0.34, 0.1, 0.94]], 0.075, 0.06, p.steel);
      for (let i = 0; i < 4; i++) b.ring(0.095, 0.03, p.main, [s * (0.355 - i * 0.004), 0.1, 0.62 + i * 0.085], { seg: 12 });
      b.ball(0.11, p.glow, [s * 0.34, 0.1, 1.02], { g: 1 });
    });
    b.rod(0.07, 0.07, 0.34, p.main, [0, 0.36, -0.02]).ball(0.08, p.glow, [0, 0.36, 0.18], { g: 1 });
    b.box([0.14, 0.2, 0.34], p.dark, [0, 0.06, -0.42]).box([0.18, 0.32, 0.08], '#4b3f8f', [0, 0.02, -0.62]);
    grip(b, p.dark, [0, -0.2, -0.12]);
    return muzzle(1.05, 0.1);
  },
  // 15 Magnet Railgun
  (b, p) => {
    b.box([0.28, 0.32, 0.7], p.dark, [0, 0.08, -0.04]);
    for (let i = 0; i < 4; i++) b.rod(0.21, 0.21, 0.06, i % 2 ? '#e0813a' : '#ffb26b', [0, 0.1, 0.36 + i * 0.07], { seg: 16 });
    b.both((s) => {
      const tone = s < 0 ? p.main : '#3c7bff';
      b.horn([[0, 0.1, 0.62], [s * 0.2, 0.1, 0.66], [s * 0.24, 0.1, 0.86]], 0.13, 0.13, tone);
      b.box([0.24, 0.24, 0.66], tone, [s * 0.24, 0.1, 1.06], { g: -1 });
      b.box([0.25, 0.25, 0.2], p.bright, [s * 0.24, 0.1, 1.44], { g: -1 });
      b.box([0.03, 0.05, 0.86], p.glow, [s * 0.105, 0.1, 1.12], { g: 1 });
    });
    b.box([0.3, 0.09, 0.4], p.main, [0, 0.27, -0.06], { g: -1 });
    b.box([0.15, 0.2, 0.3], p.steel, [0, 0.06, -0.48]).box([0.2, 0.34, 0.08], p.dark, [0, 0.02, -0.66]);
    grip(b, p.dark, [0, -0.2, -0.16]);
    return muzzle(1.5, 0.1);
  },
  // 16 Helios Lance
  (b, p) => {
    b.rod(0.12, 0.15, 0.8, p.main, [0, 0.1, 0.06], { g: -1 });
    b.rod(0.16, 0.16, 0.06, p.trim, [0, 0.1, -0.2]).rod(0.16, 0.16, 0.06, p.trim, [0, 0.1, 0.16]);
    b.rod(0.03, 0.13, 0.98, '#fff4d6', [0, 0.1, 0.96], { g: -1 });
    b.rod(0.045, 0.05, 1.04, p.glow, [0, 0.21, 0.86], { g: 1, r: [0.06, 0, 0] });
    b.ball(0.09, p.glow, [0, 0.1, 1.46], { g: 1 });
    b.ball(0.13, p.trim, [0, 0.1, -0.44]);
    grip(b, '#a8322a', [0, -0.18, -0.1]);
    b.bone('spin', 'root', [0, 0.1, 0.46]);
    b.star(0.44, 0.27, 12, 0.07, p.main, [0, 0, 0], { g: -1 });
    b.ring(0.27, 0.05, p.trim, [0, 0, 0.02], { seg: 26, g: -1 });
    b.rod(0.2, 0.2, 0.05, p.glow, [0, 0, 0.05], { g: 1, seg: 18 });
    return muzzle(1.54, 0.1);
  },
  // 17 Tempest Vulcan
  (b, p) => {
    b.rod(0.25, 0.3, 0.5, p.main, [0, 0.06, -0.04], { g: -1, seg: 18 });
    b.rod(0.31, 0.31, 0.07, p.trim, [0, 0.06, 0.2], { seg: 18 });
    b.rod(0.29, 0.2, 0.18, p.dark, [0, 0.06, -0.36], { seg: 18 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.box([0.05, 0.2, 0.16], p.glow, [Math.cos(a) * 0.17, 0.06 + Math.sin(a) * 0.17, -0.44], { r: [0, 0, a - HALF], g: 1 });
    }
    b.both((s) => plate(b, [[-0.3, 0], [0.12, 0], [-0.02, 0.14], [0.2, 0.14], [-0.2, 0.42], [-0.08, 0.2], [-0.26, 0.2]], 0.05, p.trim, [s * 0.3, 0.02, 0]));
    b.box([0.1, 0.1, 0.4], p.dark, [0, 0.46, 0]).box([0.08, 0.14, 0.08], p.dark, [0, 0.38, 0]);
    grip(b, p.dark, [0, -0.32, -0.14]);
    b.bone('spin', 'root', [0, 0.06, 0.26]);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + HALF;
      const at: Vec3 = [Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.48];
      b.rod(0.1, 0.11, 0.96, p.bright, at, { g: -1 });
      b.rod(0.115, 0.115, 0.1, p.dark, [at[0], at[1], 0.94]);
      b.rod(0.065, 0.065, 0.04, p.glow, [at[0], at[1], 0.99], { g: 1 });
    }
    b.rod(0.29, 0.29, 0.09, p.main, [0, 0, 0.62], { seg: 18, g: -1 });
    return muzzle(1.3, 0.06);
  },
  // 18 Nova Scattergun
  (b, p) => {
    b.box([0.28, 0.3, 0.6], p.main, [0, 0.08, -0.02], { g: -1 });
    b.box([0.3, 0.09, 0.44], '#fff0dc', [0, 0.16, -0.02]);
    b.rod(0.17, 0.14, 0.44, p.dark, [0, 0.1, 0.48]);
    for (let i = 0; i < 3; i++) b.rod(0.19, 0.19, 0.04, p.main, [0, 0.1, 0.36 + i * 0.12], { seg: 14 });
    b.ball(0.15, p.glow, [0, 0.1, 0.82], { g: 1 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      b.horn([[c * 0.12, 0.1 + s * 0.12, 0.66], [c * 0.32, 0.1 + s * 0.32, 0.84], [c * 0.4, 0.1 + s * 0.4, 1.08]], 0.09, 0.05, i % 2 ? '#ff4f7a' : p.main);
    }
    b.box([0.13, 0.32, 0.18], p.dark, [0, -0.2, 0.2], { r: [-0.15, 0, 0] });
    plate(b, [[-0.72, 0.14], [-0.2, 0.12], [-0.2, -0.02], [-0.66, -0.2]], 0.16, p.dark, [0, 0.04, 0]);
    grip(b, p.dark, [0, -0.18, -0.14]);
    return muzzle(1.1, 0.1);
  },
  // 19 Void Disruptor
  (b, p) => {
    b.box([0.28, 0.3, 0.56], '#2d1f4a', [0, 0.06, -0.06], { g: -1 });
    b.box([0.3, 0.05, 0.42], p.glow, [0, 0.12, -0.06], { g: 1 });
    b.rod(0.2, 0.17, 0.2, '#443066', [0, 0.08, 0.3], { seg: 14 });
    b.ball(0.23, p.main, [0, 0.08, 0.84], { g: 1 });
    b.ball(0.1, '#ffffff', [-0.07, 0.17, 1.0], { g: 1 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const c = Math.cos(a);
      const s = Math.sin(a);
      b.horn([[c * 0.14, 0.08 + s * 0.14, 0.34], [c * 0.42, 0.08 + s * 0.42, 0.68], [c * 0.34, 0.08 + s * 0.34, 1.06], [c * 0.16, 0.08 + s * 0.16, 1.24]], 0.085, 0.025, '#5b3f8c');
    }
    b.horn([[0, 0.14, -0.3], [0, 0.26, -0.5], [0, 0.12, -0.74]], 0.1, 0.04, '#443066');
    grip(b, '#2d1f4a', [0, -0.18, -0.12]);
    return muzzle(1.28, 0.08);
  },
  // 20 Starlight Rail
  (b, p) => {
    plate(b, [[-0.74, 0.2], [0.3, 0.26], [0.44, 0.1], [0.3, -0.06], [-0.2, -0.04], [-0.4, 0.04], [-0.7, -0.14]], 0.2, '#f5f7ff', [0, 0, 0], -1);
    b.both((s) => {
      b.box([0.06, 0.18, 1.3], p.main, [s * 0.13, 0.1, 0.94], { g: -1 });
      b.box([0.07, 0.06, 1.2], p.trim, [s * 0.135, 0.18, 0.92]);
      b.star(0.17, 0.075, 5, 0.06, p.trim, [s * 0.14, 0.12, 0.02], { r: [0, HALF, 0], g: -1 });
      plate(b, [[0, 0], [0.34, 0], [0.02, 0.3]], 0.05, p.trim, [s * 0.13, 0.18, 0.28]);
    });
    b.box([0.09, 0.07, 1.26], p.glow, [0, 0.1, 0.94], { g: 1 });
    b.star(0.2, 0.085, 5, 0.09, p.glow, [0, 0.12, 0.5], { g: 1 });
    grip(b, p.main, [0, -0.18, -0.12]);
    return muzzle(1.62, 0.1);
  },
  // 21 Photon Breaker
  (b, p) => {
    b.box([0.26, 0.28, 0.5], '#5a4a86', [0, 0.06, -0.08], { g: -1 });
    b.rod(0.24, 0.2, 0.16, p.trim, [0, 0.1, 0.26], { seg: 14, g: -1 });
    b.gemstone(0.26, p.main, [0, 0.1, 0.86], { s: [0.95, 0.95, 2.6], g: 0.55 });
    b.gemstone(0.12, p.glow, [0, 0.1, 0.94], { s: [0.8, 0.8, 4.2], g: 1 });
    const shards: Array<[number, number, number]> = [[0.26, 0.24, 0.5], [-0.27, 0.2, 0.46], [0.2, -0.14, 0.48], [-0.2, -0.12, 0.52], [0, 0.4, 0.42]];
    for (const [x, y, z] of shards) b.gemstone(0.12, p.pale, [x, y, z], { s: [0.8, 0.8, 2], r: [y - 0.1, x, 0], g: 0.4 });
    b.box([0.28, 0.06, 0.36], p.trim, [0, 0.17, -0.08]);
    plate(b, [[-0.72, 0.16], [-0.26, 0.12], [-0.26, -0.02], [-0.66, -0.18]], 0.15, '#5a4a86', [0, 0.03, 0]);
    grip(b, '#5a4a86', [0, -0.18, -0.14]);
    return muzzle(1.5, 0.1);
  },
  // 22 Quantum Cannon
  (b, p) => {
    b.rod(0.25, 0.25, 0.7, '#2b3a78', [0, 0.12, 0.68], { seg: 18, g: -1 });
    b.rod(0.31, 0.27, 0.16, p.bright, [0, 0.12, 1.08], { seg: 18, g: -1 });
    b.rod(0.2, 0.2, 0.05, p.glow, [0, 0.12, 1.16], { seg: 16, g: 1 });
    for (let i = 0; i < 3; i++) b.box([0.54, 0.05, 0.08], p.main, [0, 0.12, 0.46 + i * 0.18]);
    b.ball(0.2, p.glow, [0, 0.14, 0.06], { g: 1 });
    b.rod(0.24, 0.2, 0.12, '#2b3a78', [0, 0.12, 0.3], { seg: 16 }).rod(0.18, 0.24, 0.3, '#2b3a78', [0, 0.12, -0.36], { seg: 16, g: -1 });
    b.both((s) => b.box([0.05, 0.07, 0.6], p.bright, [s * 0.2, -0.04, -0.02]));
    grip(b, p.dark, [0, -0.24, -0.02]);
    b.box([0.12, 0.26, 0.14], p.dark, [0, -0.22, 0.6]);
    b.bone('spin', 'root', [0, 0.14, 0.06]);
    b.ring(0.32, 0.036, p.trim, [0, 0, 0], { r: [0.5, 0.3, 0], g: -1 });
    b.ring(0.32, 0.036, p.main, [0, 0, 0], { r: [-0.6, 1.2, 0], g: -1 });
    return muzzle(1.22, 0.12);
  },
  // 23 Hyperion Swarm
  (b, p) => {
    b.box([0.62, 0.62, 0.86], p.main, [0, 0.26, 0.36], { g: -1, round: 0.08 });
    b.box([0.66, 0.66, 0.1], p.dark, [0, 0.26, 0.76], { round: 0.05 }).box([0.66, 0.66, 0.1], p.dark, [0, 0.26, -0.04], { round: 0.05 });
    for (let i = 0; i < 9; i++) {
      const x = ((i % 3) - 1) * 0.185;
      const y = 0.26 + (Math.floor(i / 3) - 1) * 0.185;
      b.rod(0.078, 0.078, 0.1, '#241d33', [x, y, 0.8], { seg: 10 });
      b.rod(0.02, 0.062, 0.2, i % 2 ? '#ff4040' : '#fff4e0', [x, y, 0.92], { seg: 10 });
    }
    b.both((s) => {
      b.star(0.17, 0.075, 5, 0.04, '#fff4e0', [s * 0.325, 0.3, 0.34], { r: [0, HALF, 0] });
      b.box([0.04, 0.09, 0.6], p.trim, [s * 0.325, 0.04, 0.36]);
    });
    b.box([0.13, 0.14, 0.4], p.dark, [0, 0.66, 0.24]).rod(0.05, 0.05, 0.03, '#ff4040', [0, 0.67, 0.45], { g: 1 });
    b.box([0.2, 0.18, 0.32], p.dark, [0, 0.12, -0.24]);
    grip(b, p.dark, [0, -0.2, 0.06]);
    return muzzle(1.06, 0.26);
  },
  // 24 Titan Accelerator
  (b, p) => {
    b.ring(0.46, 0.11, p.main, [0, 0.16, 0.3], { seg: 28, g: -1 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.box([0.16, 0.28, 0.28], i % 2 ? p.dark : p.bright, [Math.cos(a) * 0.46, 0.16 + Math.sin(a) * 0.46, 0.3], { r: [0, 0, a + HALF] });
    }
    b.both((s) => b.box([0.36, 0.08, 0.1], p.dark, [s * 0.26, 0.16, 0.3]));
    b.rod(0.15, 0.17, 1.5, p.steel, [0, 0.16, 0.66], { g: -1 });
    b.rod(0.22, 0.17, 0.2, p.main, [0, 0.16, 1.44], { g: -1 }).rod(0.13, 0.13, 0.04, p.glow, [0, 0.16, 1.55], { g: 1 });
    for (let i = 0; i < 3; i++) b.rod(0.19, 0.19, 0.07, i % 2 ? p.dark : p.main, [0, 0.16, 0.8 + i * 0.18]);
    b.box([0.3, 0.32, 0.42], p.dark, [0, 0.14, -0.26]).box([0.32, 0.06, 0.32], p.glow, [0, 0.2, -0.26], { g: 1 });
    grip(b, p.dark, [0, -0.2, -0.12]);
    b.box([0.13, 0.26, 0.15], p.dark, [0, -0.1, 0.8]);
    return muzzle(1.6, 0.16);
  },
  // 25 Omega Singularity
  (b, p) => {
    b.box([0.28, 0.32, 0.5], '#241b38', [0, 0.1, -0.16], { g: -1 });
    b.box([0.3, 0.07, 0.4], p.main, [0, 0.2, -0.16], { g: -1 });
    b.rod(0.26, 0.2, 0.2, p.main, [0, 0.16, 0.18], { seg: 18, g: -1 });
    b.ball(0.29, '#0d0716', [0, 0.18, 0.76], { g: 0.6 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const c = Math.cos(a);
      const s = Math.sin(a);
      b.horn([[c * 0.18, 0.18 + s * 0.18, 0.24], [c * 0.5, 0.18 + s * 0.5, 0.56], [c * 0.46, 0.18 + s * 0.46, 1.0], [c * 0.2, 0.18 + s * 0.2, 1.3]], 0.095, 0.03, p.main);
      b.ball(0.07, '#ff4f7a', [c * 0.52, 0.18 + s * 0.52, 0.62], { g: 1 });
    }
    b.horn([[0, 0.2, -0.36], [0, 0.36, -0.6], [0, 0.22, -0.86]], 0.12, 0.04, p.main);
    b.both((s) => b.cone(0.07, 0.26, p.main, [s * 0.12, 0.42, -0.2], { r: [-0.3, 0, -s * 0.3] }));
    grip(b, '#241b38', [0, -0.18, -0.16]);
    b.bone('spin', 'root', [0, 0.18, 0.76]);
    b.ring(0.42, 0.05, p.glow, [0, 0, 0], { r: [1.25, 0, 0], g: 1, seg: 30 });
    b.ring(0.35, 0.03, '#ff7ac8', [0, 0, 0], { r: [1.25, 0.2, 0], g: 1, seg: 30 });
    return muzzle(1.3, 0.18);
  },
];

const cache = new Map<number, GunModel>();

export function gunModel(tier: number): GunModel {
  const t = Math.max(1, Math.floor(tier)) - 1;
  const lap = Math.min(Math.floor(t / WEAPONS.length), FINISH.length - 1);
  const key = lap * WEAPONS.length + (t % WEAPONS.length) + 1;
  const hit = cache.get(key);
  if (hit) return hit;
  const b = new Build();
  const muzzleAt = MAKERS[t % MAKERS.length](b, paintFor(key));
  const spins = b.bones.some((x) => x.name === 'spin');
  const model: GunModel = { ...b.done(), muzzle: muzzleAt, spins };
  cache.set(key, model);
  return model;
}
