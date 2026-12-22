/** What every member of the squad is built from: a body, and a face with one of two tempers. */
import { Build, darken } from './kit';

export const DARK = '#2b2440';

export interface Outfit {
  skin: string;
  top: string;
  top2: string;
  pants: string;
  boots: string;
  glove: string;
  sleeve?: string;
  wide?: number;
}

export function humanoid(b: Build, o: Outfit) {
  const w = o.wide ?? 1;
  b.bone('hips', 'root', [0, 0.6, 0]);
  b.box([0.46 * w, 0.26, 0.34], o.pants, [0, 0.02, 0], { round: 0.1 });
  b.box([0.5 * w, 0.1, 0.38], darken(o.pants, 0.45), [0, 0.13, 0], { round: 0.04 });
  b.box([0.13, 0.12, 0.04], '#ffc93c', [0, 0.13, 0.19], { g: -1 });

  b.bone('torso', 'hips', [0, 0.1, 0]);
  b.box([0.62 * w, 0.6, 0.42], o.top, [0, 0.32, 0], { round: 0.17 });

  b.bone('head', 'torso', [0, 0.64, 0]);
  b.cyl(0.11, 0.12, 0.14, darken(o.skin, 0.12), [0, 0.0, 0]);

  for (const [name, side] of [['armL', 1], ['armR', -1]] as Array<[string, number]>) {
    b.bone(name, 'torso', [side * 0.36 * w, 0.5, 0]);
    b.ball(0.16, o.sleeve ?? o.top, [0, 0, 0], { seg: 12 });
    b.pill(0.115, 0.14, o.sleeve ?? o.top, [0, -0.14, 0]);
    b.pill(0.092, 0.16, o.skin, [0, -0.32, 0]);
    b.cyl(0.115, 0.125, 0.1, darken(o.glove, 0.18), [0, -0.42, 0]);
    b.ball(0.135, o.glove, [0, -0.53, 0], { seg: 12 });
  }
  for (const [name, side] of [['legL', 1], ['legR', -1]] as Array<[string, number]>) {
    b.bone(name, 'hips', [side * 0.15 * w, -0.04, 0]);
    b.pill(0.13, 0.2, o.pants, [0, -0.16, 0]);
    b.box([0.25, 0.24, 0.32], o.boots, [0, -0.41, 0.03], { round: 0.08, g: -1 });
    b.box([0.27, 0.08, 0.4], darken(o.boots, 0.5), [0, -0.52, 0.05], { round: 0.03 });
  }
}

/** Confident comic face: big whites, thick brows, half smile. */
export function face(b: Build, y: number, z: number, brow: string, iris: string, opts: { lash?: boolean; smirk?: boolean } = {}) {
  b.both((s) => {
    b.ball(0.095, '#ffffff', [s * 0.14, y, z], { s: [0.86, 1.18, 0.5], seg: 12 });
    b.ball(0.05, iris, [s * 0.125, y - 0.005, z + 0.042], { s: [0.95, 1.25, 0.5], seg: 10 });
    b.ball(0.027, DARK, [s * 0.12, y, z + 0.062], { s: [1, 1.3, 0.5], seg: 8 });
    b.box([0.2, 0.055, 0.07], brow, [s * 0.15, y + 0.14, z + 0.01], { r: [0, 0, s * 0.22], round: 0.02 });
    if (opts.lash) b.box([0.07, 0.03, 0.03], DARK, [s * 0.235, y + 0.06, z - 0.01], { r: [0, 0, s * 0.6] });
  });
  b.box([0.15, 0.045, 0.04], '#7a2b33', [opts.smirk ? 0.04 : 0, y - 0.19, z - 0.005], { r: [0, 0, opts.smirk ? 0.22 : 0], round: 0.018 });
}

export interface SternLook {
  brow: string;
  iris: string;
  /** skin of the eyelids, a touch darker than the face */
  lid: string;
  lash?: boolean;
  /** draw one eye only: -1 or 1 */
  only?: -1 | 1;
  mouth?: 'level' | 'none';
  /** 0 = watchful, 1 = eyes nearly shut */
  squint?: number;
}

/** Serious face: eyes narrowed under heavy lids, brows pressed down on them, a level mouth. */
export function stern(b: Build, y: number, z: number, o: SternLook) {
  const cover = 0.052 + (1 - (o.squint ?? 0.4)) * 0.03;
  const crease = darken(o.lid, 0.34);
  b.both((s) => {
    if (o.only && o.only !== s) return;
    b.ball(0.094, '#ffffff', [s * 0.142, y - 0.012, z], { s: [1.04, 0.92, 0.5], seg: 12 });
    b.ball(0.049, o.iris, [s * 0.13, y - 0.022, z + 0.043], { s: [0.95, 1.05, 0.5], seg: 10 });
    b.ball(0.027, DARK, [s * 0.128, y - 0.022, z + 0.063], { s: [1, 1.15, 0.5], seg: 8 });
    // Lids and brows bend back around the head at their outer ends.
    b.box([0.215, 0.1, 0.105], o.lid, [s * 0.143, y + cover, z + 0.01], { r: [0, s * 0.26, s * 0.17], round: 0.034 });
    b.box([0.235, 0.068, 0.11], o.brow, [s * 0.146, y + cover + 0.062, z + 0.016], { r: [0, s * 0.3, s * 0.25], round: 0.022 });
    b.box([0.14, 0.022, 0.03], crease, [s * 0.152, y - 0.108, z + 0.004], { r: [0, s * 0.26, -s * 0.16], round: 0.01 });
    if (o.lash) b.box([0.085, 0.034, 0.03], DARK, [s * 0.25, y + 0.012, z - 0.004], { r: [0, 0, s * 0.42], round: 0.012 });
  });
  if (o.mouth === 'none') return;
  b.box([0.17, 0.038, 0.04], '#5e2530', [0, y - 0.2, z - 0.006], { round: 0.015 });
  b.both((s) => b.box([0.06, 0.034, 0.04], '#5e2530', [s * 0.1, y - 0.213, z - 0.014], { r: [0, 0, -s * 0.55], round: 0.013 }));
}
