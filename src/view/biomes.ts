/**
 * The ten sector sets, each with a second set of clothes for the even worlds. A set is a painted sky,
 * a ground texture, a road texture and a stretch of scenery that repeats while the squad advances.
 */
import * as THREE from 'three';
import type { BiomeDef } from '../game/types';
import { Build, Vec3, darken, lighten, mix } from './kit';
import {
  Ctx,
  alpha,
  bandedSky,
  cloud,
  cracks,
  dashes,
  disc,
  halftone,
  hazard,
  rays,
  ridge,
  skyline,
  splats,
  stars,
  tiles,
} from './paint';

const HALF = Math.PI / 2;
const INK = '#1a1423';
const PAPER = '#fff6e3';

/** Length of one repeating stretch of scenery, in world units. */
export const CHUNK = 28;
/** Road texture density. */
export const ROAD_W = 12.8;
const U = 80;

export type AmbientKind = 'litter' | 'glitter' | 'bubbles' | 'rain' | 'embers' | 'snow' | 'feathers' | 'sand' | 'stars' | 'ash' | 'petals' | 'fireflies';

export interface Palette {
  w2: boolean;
  /** sky bands from zenith to horizon */
  sky: string[];
  fog: string;
  sun: string;
  shade: string;
  shadow: string;
  ground: string[];
  groundY: number;
  road: string[];
  c: string[];
  glow: string;
  ambient: AmbientKind;
  ambientColors: string[];
}

export interface SceneSet {
  palette(w2: boolean): Palette;
  sky(ctx: Ctx, w: number, hz: number, p: Palette): void;
  ground(ctx: Ctx, s: number, p: Palette): void;
  road(ctx: Ctx, w: number, h: number, p: Palette): void;
  /** `b` casts shadows, `n` does not */
  props(b: Build, n: Build, p: Palette, rnd: () => number): void;
}

// ---------------------------------------------------------------- shared builders

/** Runs `fn` in a frame standing at the roadside with +Z facing the road and +X running along it. */
function curb(b: Build, side: number, x: number, z: number, fn: () => void, turn = 0, y = 0) {
  b.group([side * x, y, z], fn, [0, -side * HALF + turn, 0]);
}

function windows(b: Build, w: number, y0: number, rows: number, cols: number, z: number, frame: string, glass: string, lit: string, rnd: () => number, dy = 2.1) {
  const step = w / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + step * (c + 0.5);
      const y = y0 + r * dy;
      const on = rnd() > 0.52;
      b.block([1.16, 1.4, 0.16], frame, [x, y, z]);
      b.block([0.86, 1.1, 0.2], on ? lit : glass, [x, y, z + 0.02], { g: on ? 0.85 : 0 });
      b.block([1.36, 0.16, 0.3], frame, [x, y - 0.76, z + 0.05]);
    }
  }
}

function awning(b: Build, w: number, y: number, z: number, a: string, c: string) {
  const n = Math.max(3, Math.round(w / 0.62));
  const s = w / n;
  for (let i = 0; i < n; i++) b.block([s, 0.1, 1.5], i % 2 ? a : c, [-w / 2 + s * (i + 0.5), y, z + 0.66], { r: [0.42, 0, 0] });
}

function lamp(b: Build, side: number, x: number, z: number, pole: string, light: string, h = 4.4) {
  curb(b, side, x, z, () => {
    b.cyl(0.2, 0.28, 0.4, pole, [0, 0.2, 0], { seg: 8 }).cyl(0.08, 0.1, h, pole, [0, h / 2, 0], { seg: 7 });
    b.block([0.1, 0.1, 1.2], pole, [0, h - 0.05, 0.5]);
    b.box([0.44, 0.26, 0.62], pole, [0, h - 0.12, 1.1], { round: 0.08 }).box([0.32, 0.12, 0.48], light, [0, h - 0.28, 1.1], { round: 0.04, g: 1 });
  });
}

function barrel(b: Build, x: number, z: number, color: string, band: string, h = 1.05, y = 0) {
  b.cyl(0.42, 0.42, h, color, [x, y + h / 2, z], { seg: 12 }).cyl(0.45, 0.45, 0.1, band, [x, y + h * 0.26, z], { seg: 12 }).cyl(0.45, 0.45, 0.1, band, [x, y + h * 0.76, z], { seg: 12 });
}

function crate(b: Build, x: number, z: number, s: number, color: string, trim: string, yaw = 0, y = 0) {
  b.group([x, y + s / 2, z], () => {
    b.block([s, s, s], color, [0, 0, 0]);
    for (const e of [-1, 1]) {
      b.block([s * 1.06, s * 0.16, s * 1.06], trim, [0, e * s * 0.44, 0]);
      b.block([s * 0.16, s, s * 1.06], trim, [e * s * 0.44, 0, 0]).block([s * 1.06, s, s * 0.16], trim, [0, 0, e * s * 0.44]);
    }
  }, [0, yaw, 0]);
}

function crystal(b: Build, x: number, z: number, h: number, color: string, glow = 0.25, tilt = 0, y = 0) {
  b.gemstone(0.5, color, [x, y + h * 0.36, z], { s: [h * 0.3, h * 0.95, h * 0.3], r: [tilt * 0.4, h, tilt], g: glow });
  b.gemstone(0.5, lighten(color, 0.25), [x + h * 0.24, y + h * 0.16, z + h * 0.1], { s: [h * 0.18, h * 0.5, h * 0.18], r: [0, h * 2, tilt - 0.5], g: glow });
}

function palm(b: Build, x: number, z: number, h: number, trunk: string, leaf: string, lean = 0.2) {
  const top: Vec3 = [x + lean * h * 0.45, h, z];
  b.horn([[x, 0, z], [x + lean * h * 0.12, h * 0.5, z], top], 0.24, 0.15, trunk, [0, 0, 0], { seg: 6 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    b.group(top, () => b.slab([[0, -0.1], [0.7, 0.24], [1.6, 0.0], [2.2, -0.62], [1.4, -0.32], [0.7, -0.2]], 0.12, i % 2 ? leaf : lighten(leaf, 0.14), [0, 0, 0], { bevel: 0 }), [0, a, 0]);
  }
  b.ball(0.2, darken(trunk, 0.2), [top[0] + 0.16, top[1] - 0.18, top[2] + 0.12], { seg: 7 });
}

function car(b: Build, side: number, x: number, z: number, body: string, glass: string) {
  curb(b, side, x, z, () => {
    b.box([3.6, 0.72, 1.6], body, [0, 0.66, 0], { round: 0.26, g: -1 }).box([1.9, 0.68, 1.36], body, [-0.12, 1.24, 0], { round: 0.26, g: -1 });
    b.box([1.6, 0.44, 1.42], glass, [-0.12, 1.26, 0], { round: 0.12 }).box([0.14, 0.6, 1.44], body, [-0.12, 1.26, 0], { round: 0.04 });
    for (const sx of [-1.1, 1.12]) for (const sz of [-0.72, 0.72]) b.rod(0.36, 0.36, 0.26, '#2b2436', [sx, 0.36, sz], { seg: 12 }).rod(0.17, 0.17, 0.3, '#e8e4f2', [sx, 0.36, sz], { seg: 10 });
    b.box([0.14, 0.2, 1.2], PAPER, [1.78, 0.72, 0], { round: 0.05, g: 0.6 }).box([0.12, 0.18, 1.3], '#ff4a4a', [-1.78, 0.74, 0], { round: 0.05, g: 0.6 });
  });
}

/** Flat ground with a soft pattern; the default for open sets. */
function plainGround(ctx: Ctx, s: number, p: Palette, seed: number) {
  ctx.fillStyle = p.ground[0];
  ctx.fillRect(0, 0, s, s);
  splats(ctx, s, s, 14, s * 0.075, p.ground[1], seed);
  splats(ctx, s, s, 26, s * 0.018, p.ground[2], seed + 7);
}

function kerbs(ctx: Ctx, w: number, h: number, kerb: string, walk: string, seam: string) {
  const edge = 1.45 * U;
  for (const right of [false, true]) {
    const x0 = right ? w - edge : 0;
    ctx.fillStyle = walk;
    ctx.fillRect(x0, 0, edge, h);
    ctx.fillStyle = seam;
    for (let y = 0; y < h; y += U * 1.4) ctx.fillRect(x0, y, edge, 5);
    ctx.fillStyle = kerb;
    ctx.fillRect(right ? x0 : x0 + edge - 26, 0, 26, h);
    ctx.fillStyle = INK;
    ctx.fillRect(right ? x0 - 5 : x0 + edge, 0, 5, h);
  }
}

// ---------------------------------------------------------------- the ten sets

const alley: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#1f2f6b', '#2c4a93', '#3f74b8', '#67a9d4', '#a5dbe4'], fog: '#8fcbe0', sun: '#e6f2ff', shade: '#7c86d6', shadow: '#7583c4',
          ground: ['#3f7fae', '#4f93c0', '#a5dbe4'], groundY: -1.1, road: ['#c98d5e', '#b97c50', '#8a5a40'],
          c: ['#ef4b5b', '#f6b73c', '#2aa79b', '#4b7be0', '#f3efe0', '#5b6aa8'], glow: '#ffe48a', ambient: 'litter', ambientColors: ['#fff6e3', '#bfe6f2', '#ffe48a'],
        }
      : {
          w2, sky: ['#5a4bc0', '#a05cc8', '#f0709a', '#ff9d6b', '#ffcf7a'], fog: '#ffc987', sun: '#fff0d8', shade: '#8f74c9', shadow: '#8c78c0',
          ground: ['#cfa7c4', '#c197ba', '#e0bcd0'], groundY: 0, road: ['#b3a0d4', '#a592c8', '#fff0c8'],
          c: ['#e2563f', '#2fa89c', '#f3b23f', '#8f6fdc', '#fff0d6', '#46538c'], glow: '#ffe27a', ambient: 'litter', ambientColors: ['#fff6e3', '#ffcf4a', '#ff8f6b'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    if (p.w2) {
      stars(ctx, w, hz * 0.6, 60, 3, '#dff3ff');
      disc(ctx, w * 0.5, hz - 118, 92, '#fff3c4');
      halftone(ctx, w * 0.5 - 60, hz - 80, 130, 46, '#ffd98a', 14, 'up');
      cloud(ctx, w * 0.36, hz - 170, 44, '#7fb4e0', '#5c8fcb', INK);
      skyline(ctx, w, hz + 4, { color: '#3b62ad', min: 30, max: 120, seed: 21, lit: '#ffe48a' });
      // harbour cranes
      ctx.strokeStyle = '#27407f';
      ctx.lineWidth = 9;
      for (const x of [0.3, 0.64, 0.76]) {
        const cx = w * x;
        ctx.beginPath();
        ctx.moveTo(cx - 26, hz);
        ctx.lineTo(cx, hz - 170);
        ctx.lineTo(cx + 26, hz);
        ctx.moveTo(cx - 70, hz - 128);
        ctx.lineTo(cx + 130, hz - 190);
        ctx.moveTo(cx + 120, hz - 186);
        ctx.lineTo(cx + 120, hz - 120);
        ctx.stroke();
      }
    } else {
      rays(ctx, w * 0.5, hz - 26, 900, alpha('#fff0a8', 0.26), 18, 0.1);
      disc(ctx, w * 0.5, hz - 26, 104, '#fff3b8');
      cloud(ctx, w * 0.38, hz - 150, 46, '#ffd9a8', '#ff9d7a', INK);
      cloud(ctx, w * 0.66, hz - 205, 36, '#ffd9a8', '#ff9d7a', INK);
      skyline(ctx, w, hz + 4, { color: '#d96f8e', min: 40, max: 150, seed: 5 });
      skyline(ctx, w, hz + 4, { color: '#8a55a8', min: 24, max: 96, seed: 9, lit: '#ffe27a' });
    }
  },
  ground: (ctx, s, p) => {
    if (p.w2) {
      ctx.fillStyle = p.ground[0];
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = p.ground[1];
      ctx.lineWidth = 9;
      for (let y = 12; y < s; y += 46) {
        ctx.beginPath();
        for (let x = 0; x <= s; x += 8) ctx.lineTo(x, y + Math.sin((x / s) * Math.PI * 8 + y) * 7);
        ctx.stroke();
      }
      splats(ctx, s, s, 24, 8, p.ground[2], 4, 2.4);
    } else plainGround(ctx, s, p, 11);
  },
  road(ctx, w, h, p) {
    if (p.w2) {
      const n = 28;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i % 3 === 0 ? p.road[1] : i % 3 === 1 ? p.road[0] : mix(p.road[0], '#ffd9a8', 0.22);
        ctx.fillRect(0, (i * h) / n, w, h / n);
        ctx.fillStyle = p.road[2];
        ctx.fillRect(0, (i * h) / n, w, 7);
        for (const x of [0.12, 0.5, 0.88]) disc(ctx, w * x, ((i + 0.5) * h) / n, 6, p.road[2]);
      }
      dashes(ctx, w * 0.36, h, 16, 150, 130, alpha(PAPER, 0.85));
      dashes(ctx, w * 0.64, h, 16, 150, 130, alpha(PAPER, 0.85));
      return;
    }
    ctx.fillStyle = p.road[0];
    ctx.fillRect(0, 0, w, h);
    splats(ctx, w, h, 12, 90, p.road[1], 3);
    halftone(ctx, 0, 0, w, h, alpha('#8d7ab8', 0.35), 26, 'even', 0.2);
    cracks(ctx, w, h, 9, alpha('#6d5b96', 0.8), 5, 8);
    dashes(ctx, w * 0.36, h, 18, 170, 110, p.road[2]);
    dashes(ctx, w * 0.64, h, 18, 170, 110, p.road[2]);
    // zebra crossing and manholes
    ctx.fillStyle = PAPER;
    for (let i = 0; i < 9; i++) ctx.fillRect(w * 0.15 + i * w * 0.081, h * 0.72, w * 0.05, 150);
    for (const [x, y] of [[0.3, 0.2], [0.68, 0.45]]) {
      disc(ctx, w * x, h * y, 46, '#8a7ab0', INK, 6);
      for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = INK;
        ctx.fillRect(w * x - 26, h * y + i * 13 - 2, 52, 4);
      }
    }
    kerbs(ctx, w, h, '#fff0d6', '#dcb6cf', '#b98fb4');
  },
  props(b, n, p, rnd) {
    if (p.w2) {
      const boxes = (s: number, z: number, stack: number, off: number) => {
        for (let i = 0; i < stack; i++) {
          const col = p.c[(i + off) % 5];
          curb(b, s, 10.2 + (i % 2) * 0.35, z, () => {
            b.block([7.4, 2.7, 3], col, [0, 1.35 + i * 2.75, 0]);
            for (let k = 0; k < 9; k++) b.block([0.34, 2.36, 0.14], darken(col, 0.2), [-3.2 + k * 0.8, 1.35 + i * 2.75, 1.52]);
            b.block([7.6, 0.2, 3.2], darken(col, 0.3), [0, 2.68 + i * 2.75, 0]).block([0.12, 2.3, 2.6], darken(col, 0.24), [3.74, 1.35 + i * 2.75, 0]).block([0.12, 2.3, 2.6], darken(col, 0.24), [-3.74, 1.35 + i * 2.75, 0]);
          });
        }
      };
      n.block([9.4, 1.2, CHUNK], '#6d6aa8', [-11.2, -0.62, 0]).block([9.4, 1.2, CHUNK], '#6d6aa8', [11.2, -0.62, 0]);
      boxes(-1, -8.6, 3, 0);
      boxes(-1, 0.4, 1, 3);
      boxes(-1, 9.4, 2, 1);
      boxes(1, -9.4, 2, 2);
      boxes(1, -0.4, 3, 4);
      boxes(1, 8.8, 1, 0);
      for (const s of [-1, 1]) {
        lamp(b, s, 6.7, s * 4 - 2, '#33407c', p.glow);
        for (const z of [-11, -3.5, 4, 11.5]) b.cyl(0.3, 0.36, 0.72, '#33407c', [s * 6.15, 0.36, z], { seg: 10 }).cyl(0.42, 0.42, 0.16, '#f6b73c', [s * 6.15, 0.74, z], { seg: 10 });
        crate(b, s * 7.4, s * 6.5, 1.15, '#d99a5c', '#a86b3c', 0.3);
        crate(b, s * 7.5, s * 6.5 + 1.4, 0.9, '#d99a5c', '#a86b3c', -0.2);
        barrel(b, s * 7.2, -s * 7.2, '#ef4b5b', PAPER);
        barrel(b, s * 7.9, -s * 6.4, '#4b7be0', PAPER);
      }
      // buoy rings
      b.ring(0.5, 0.17, '#ef4b5b', [6.3, 0.95, -5.2], { r: [0, HALF, 0], seg: 14 });
      return;
    }
    const house = (s: number, z: number, w: number, h: number, wall: string, trim: string, shop: string, k: number) => {
      curb(b, s, 12.2, z, () => {
        b.block([w, h, 7], wall, [0, h / 2, 0]);
        b.block([w + 0.5, 0.5, 7.5], trim, [0, h - 0.1, 0]).block([w + 0.24, 0.24, 7.3], trim, [0, h - 0.8, 0]).block([w + 0.16, 0.22, 7.2], trim, [0, 3.35, 0]);
        windows(b, w - 1, 4.7, Math.floor((h - 5) / 2.1), Math.max(2, Math.floor(w / 2.4)), 3.5, trim, '#5b7fc4', p.glow, rnd);
        b.block([1.3, 2.4, 0.2], darken(wall, 0.35), [w * 0.3, 1.2, 3.5]).block([w * 0.5, 1.7, 0.2], '#8fdcec', [-w * 0.16, 1.5, 3.52], { g: 0.5 }).block([w * 0.56, 0.3, 0.4], trim, [-w * 0.16, 0.55, 3.55]);
        awning(b, w * 0.6, 2.95, 3.4, shop, PAPER);
        // blade sign, readable from the road
        b.block([0.24, 2.6, 1.7], trim, [-w * 0.42, 5.4, 4.4]).block([0.3, 2.2, 1.3], shop, [-w * 0.42, 5.4, 4.4]);
        if (k === 0) b.group([-w * 0.42 + 0.2, 5.4, 4.4], () => b.star(0.6, 0.27, 5, 0.12, '#ffe27a', [0, 0, 0], { g: 1 }), [0, HALF, 0]);
        if (k === 1) b.ring(0.42, 0.17, '#ffb3d1', [-w * 0.42, 5.4, 4.4], { r: [0, HALF, 0], s: [1, 1, 2.2], g: 0.7, seg: 14 });
        if (k === 2) b.gemstone(0.6, '#8ff2e0', [-w * 0.42, 5.4, 4.4], { s: [0.6, 1.1, 0.8], g: 1 });
      });
    };
    house(-1, -8.4, 10.4, 11.8, p.c[0], '#fff0d6', p.c[1], 0);
    house(-1, 2.6, 9.4, 8.6, p.c[2], '#fff0d6', p.c[0], 1);
    house(-1, 11, 6.6, 13.4, p.c[3], '#e8dcff', p.c[2], 2);
    house(1, -10, 7.4, 9.2, p.c[1], '#fff0d6', p.c[2], 2);
    house(1, -0.6, 10.2, 12.8, p.c[5], '#dfe6ff', p.c[0], 1);
    house(1, 9.6, 8.6, 8.2, p.c[0], '#fff0d6', p.c[3], 0);
    // roof tanks
    for (const [x, y, z] of [[-13, 11.8, -9], [13.4, 12.8, 1]]) {
      for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) b.block([0.16, 1.4, 0.16], '#46538c', [x + dx, y + 0.7, z + dz]);
      b.cyl(1.2, 1.2, 2, '#c9824c', [x, y + 2.4, z], { seg: 12 }).cone(1.45, 1, '#7a4a3c', [x, y + 3.9, z], { seg: 12 });
    }
    car(b, -1, 7.5, -4.2, '#ffcf3c', '#46538c');
    car(b, 1, 7.6, 6.6, '#2fc0d8', '#46538c');
    lamp(b, -1, 6.5, 5.4, '#46538c', p.glow);
    lamp(b, 1, 6.5, -6.2, '#46538c', p.glow);
    // hydrant, dumpster, cones, bins, planters
    b.cyl(0.22, 0.26, 0.7, '#ff5148', [6.3, 0.35, 0.8], { seg: 9 }).dome(0.24, '#ff5148', [6.3, 0.7, 0.8], HALF, { seg: 9 }).axle(0.1, 0.72, '#ffd23c', [6.3, 0.48, 0.8], { seg: 8 });
    curb(b, -1, 7.6, 9.6, () => b.box([2.5, 1.4, 1.4], '#2fa06a', [0, 0.8, 0], { round: 0.12 }).block([2.6, 0.18, 1.5], '#1f7a50', [0, 1.52, 0.06], { r: [0.14, 0, 0] }).block([0.2, 1.1, 1.5], '#1f7a50', [0.7, 0.8, 0]).block([0.2, 1.1, 1.5], '#1f7a50', [-0.7, 0.8, 0]));
    for (const [x, z] of [[-6.2, 0.4], [-6.5, 1.2], [6.4, 10.8]]) b.cone(0.26, 0.72, '#ff7a2f', [x, 0.4, z], { seg: 9 }).block([0.6, 0.08, 0.6], '#ff7a2f', [x, 0.04, z]).cyl(0.13, 0.17, 0.16, PAPER, [x, 0.46, z], { seg: 9 });
    for (const [x, z] of [[7.0, -11.2], [-6.9, -11.6]]) {
      b.box([1.1, 0.7, 1.1], '#e2563f', [x, 0.35, z], { round: 0.08 });
      b.ball(0.95, '#4fc46a', [x, 1.6, z], { seg: 9 }).ball(0.62, '#7fe08a', [x - 0.3, 2.3, z + 0.2], { seg: 8 });
    }
  },
};

const bank: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#241a3a', '#3a2850', '#5a3a5e', '#8a5a58', '#d99a4c'], fog: '#c98a4a', sun: '#fff0cc', shade: '#8a6ab0', shadow: '#7a62a0',
          ground: ['#5a4a72', '#64527e', '#8a6f8e'], groundY: 0, road: ['#1fa88a', '#1a967c', '#ffcf4a'],
          c: ['#4a3d66', '#ffcf4a', '#32284a', '#ffe9a8', '#e0a02c', '#8a6fb0'], glow: '#ffd85c', ambient: 'glitter', ambientColors: ['#ffe27a', '#fff6e3', '#ffc02e'],
        }
      : {
          w2, sky: ['#5fb3c9', '#83cbd6', '#a9dfe0', '#d3efe4', '#fff3d1'], fog: '#e2f3e0', sun: '#fffaf0', shade: '#8f9fd0', shadow: '#93a3cc',
          ground: ['#dcefe4', '#c9e4dc', '#ffffff'], groundY: 0, road: ['#e4465a', '#d43c52', '#ffd45c'],
          c: ['#fff8ea', '#ffc93c', '#7fcdbf', '#5b7fc4', '#e8d9c0', '#3c5a94'], glow: '#ffe27a', ambient: 'glitter', ambientColors: ['#ffd23c', '#ffffff', '#ffe9a0'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    rays(ctx, w * 0.5, hz - 110, 1200, alpha(p.w2 ? '#ffcf4a' : '#ffffff', 0.22), 22, 0.05);
    // the great vault door closes the hall
    const cx = w * 0.5;
    const cy = hz - 104;
    disc(ctx, cx, cy, 168, p.w2 ? '#e0a02c' : '#8fa8d4', INK, 9);
    disc(ctx, cx, cy, 140, p.w2 ? '#ffcf4a' : '#c3d2ee', INK, 6);
    halftone(ctx, cx - 140, cy + 10, 280, 130, alpha(p.w2 ? '#c4811c' : '#7f97cc', 0.8), 15, 'up');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      disc(ctx, cx + Math.cos(a) * 154, cy + Math.sin(a) * 154, 11, p.w2 ? '#7a4a1c' : '#fff3d1', INK, 4);
    }
    disc(ctx, cx, cy, 64, p.w2 ? '#7a4a1c' : '#5b7fc4', INK, 6);
    ctx.strokeStyle = p.w2 ? '#ffe9a8' : '#ffd23c';
    ctx.lineWidth = 15;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * 88, cy - Math.sin(a) * 88);
      ctx.lineTo(cx + Math.cos(a) * 88, cy + Math.sin(a) * 88);
      ctx.stroke();
    }
    disc(ctx, cx, cy, 24, p.w2 ? '#ffe9a8' : '#ffd23c', INK, 5);
    // receding colonnade
    for (let i = 0; i < 7; i++) {
      for (const s of [-1, 1]) {
        const x = cx + s * (210 + i * 96);
        ctx.fillStyle = p.w2 ? (i % 2 ? '#6a4a62' : '#7a566a') : i % 2 ? '#bfe0dc' : '#d8efe6';
        ctx.fillRect(x - 24, hz - 190 - i * 14, 48, 200 + i * 14);
        ctx.fillStyle = p.w2 ? '#ffcf4a' : '#ffdf8a';
        ctx.fillRect(x - 32, hz - 198 - i * 14, 64, 14);
      }
    }
  },
  ground: (ctx, s, p) => {
    tiles(ctx, s, s, 8, 8, p.w2 ? ['#5a4a72', '#4a3d66'] : ['#e4f4ea', '#bfe3da'], p.w2 ? '#2a2140' : '#8fc4bc', 5, false, 5);
    for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) if ((i + k) % 2) halftone(ctx, i * 128 + 12, k * 128 + 60, 104, 60, alpha(p.w2 ? '#2a2140' : '#8fc4bc', 0.4), 14, 'up', 0.4);
  },
  road(ctx, w, h, p) {
    const m = p.w2 ? '#4a3d66' : '#eaf6ee';
    ctx.fillStyle = m;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = p.w2 ? '#2a2140' : '#9fd0c8';
    for (let y = 0; y < h; y += 140) ctx.fillRect(0, y, w, 5);
    // carpet
    const x0 = w * 0.125;
    ctx.fillStyle = INK;
    ctx.fillRect(x0 - 26, 0, w - 2 * x0 + 52, h);
    ctx.fillStyle = p.road[2];
    ctx.fillRect(x0 - 20, 0, w - 2 * x0 + 40, h);
    ctx.fillStyle = p.road[0];
    ctx.fillRect(x0 + 10, 0, w - 2 * x0 - 20, h);
    halftone(ctx, x0 + 30, 0, w - 2 * x0 - 60, h, p.road[1], 34, 'even', 0.34);
    ctx.fillStyle = p.road[2];
    ctx.fillRect(x0 + 40, 0, 8, h);
    ctx.fillRect(w - x0 - 48, 0, 8, h);
    for (let y = 140; y < h; y += 280) {
      for (const [cx, r] of [[0.5, 46], [0.3, 24], [0.7, 24]] as Array<[number, number]>) {
        ctx.beginPath();
        ctx.moveTo(w * cx, y - r * 1.5);
        ctx.lineTo(w * cx + r, y);
        ctx.lineTo(w * cx, y + r * 1.5);
        ctx.lineTo(w * cx - r, y);
        ctx.closePath();
        ctx.fillStyle = p.road[2];
        ctx.fill();
      }
      disc(ctx, w * 0.5, y, 17, p.road[0]);
    }
  },
  props(b, n, p) {
    const gold = p.c[1];
    const col = (s: number, z: number) => {
      const x = s * 8.4;
      const stone = p.c[0];
      b.block([2.5, 0.7, 2.5], p.c[4], [x, 0.35, z]).block([2.1, 0.4, 2.1], gold, [x, 0.9, z]);
      b.cyl(0.78, 0.9, 9, stone, [x, 5.5, z], { seg: 12 });
      for (let i = 0; i < 6; i++) b.cyl(0.1, 0.1, 8.6, darken(stone, 0.14), [x + Math.cos((i / 6) * 6.28) * 0.84, 5.4, z + Math.sin((i / 6) * 6.28) * 0.84], { seg: 5 });
      b.block([2.2, 0.5, 2.2], gold, [x, 10.1, z]).block([2.8, 0.7, 2.8], p.c[4], [x, 10.7, z]);
    };
    for (const s of [-1, 1]) {
      n.block([3, 13, CHUNK], p.w2 ? '#5a4a72' : '#a9d8cf', [s * 15.2, 6.5, 0]).block([3.3, 1.2, CHUNK], gold, [s * 15.1, 11.2, 0]).block([3.4, 1.4, CHUNK], p.c[4], [s * 15.1, 0.7, 0]);
      for (const z of [-9.4, 0, 9.4]) col(s, z);
    }
    // round vault doors set in the walls
    for (const [s, z] of [[-1, -4.7], [1, 4.7]] as Array<[number, number]>) {
      curb(b, s, 13.4, z, () => {
        b.rod(3.3, 3.3, 0.5, p.c[5], [0, 4, 0.2], { seg: 26 }).rod(2.9, 2.9, 0.6, p.w2 ? '#c98f2c' : '#b7c6e6', [0, 4, 0.34], { seg: 26, g: -1 });
        for (let i = 0; i < 8; i++) b.rod(0.24, 0.24, 0.3, gold, [Math.cos((i / 8) * 6.28) * 2.4, 4 + Math.sin((i / 8) * 6.28) * 2.4, 0.7], { seg: 8 });
        b.ring(1.1, 0.16, gold, [0, 4, 0.9], { seg: 18 });
        for (let i = 0; i < 3; i++) b.block([2.2, 0.2, 0.2], gold, [0, 4, 0.9], { r: [0, 0, (i / 3) * Math.PI] });
      });
    }
    // treasure
    const bars = (x: number, z: number, k: number) => {
      for (let r = 0; r < k; r++) for (let i = 0; i < k - r; i++) for (const d of [0, 1]) b.slab([[-0.46, 0], [0.46, 0], [0.34, 0.4], [-0.34, 0.4]], 0.92, r % 2 ? lighten(gold, 0.18) : gold, [x + (i - (k - r - 1) / 2) * 0.98, r * 0.42, z + d * 1.0], { g: -1, bevel: 0 });
    };
    bars(-7.4, 4.4, 3);
    bars(7.5, -4.6, 3);
    bars(7.0, 12.4, 2);
    const bag = (x: number, z: number, k: number) => {
      b.ball(0.62 * k, '#e2b878', [x, 0.52 * k, z], { s: [1, 0.92, 1], seg: 11 }).cone(0.36 * k, 0.6 * k, '#e2b878', [x, 1.24 * k, z], { seg: 9 }).ring(0.2 * k, 0.07 * k, '#e4465a', [x, 1.06 * k, z], { r: [HALF, 0, 0], seg: 9 });
      b.ball(0.24 * k, gold, [x, 0.6 * k, z + 0.52 * k], { s: [1, 1, 0.4], seg: 9, g: -1 });
    };
    bag(-7.2, -12.2, 1.2);
    bag(-6.6, -11.2, 0.8);
    bag(6.8, 1.6, 1);
    bag(-6.9, 11.8, 0.9);
    // velvet rope posts
    for (const s of [-1, 1]) for (const z of [-11.6, -7, -2.4, 2.2, 6.8, 11.4]) b.cyl(0.07, 0.07, 1.1, gold, [s * 6.0, 0.55, z], { seg: 7, g: -1 }).ball(0.15, gold, [s * 6.0, 1.16, z], { seg: 8, g: -1 }).cyl(0.26, 0.3, 0.1, gold, [s * 6.0, 0.05, z], { seg: 10 });
    for (const s of [-1, 1]) for (const z of [-11.6, -7, -2.4, 2.2, 6.8]) b.horn([[s * 6.0, 0.98, z], [s * 6.0, 0.62, z + 2.3], [s * 6.0, 0.98, z + 4.6]], 0.07, 0.07, p.w2 ? '#1fa88a' : '#e4465a', [0, 0, 0], { seg: 5 });
  },
};

const sewers: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#2f7f86', '#58a88a', '#9ccb74', '#d8df70', '#fff0a0'], fog: '#e6e688', sun: '#fffbe0', shade: '#8a86b8', shadow: '#94a07a',
          ground: ['#9dd62f', '#b8ea4a', '#e2ff8a'], groundY: -0.8, road: ['#d9cda0', '#cbbd8c', '#a2935f'],
          c: ['#f5b92e', '#4aa8a0', '#e8e4d0', '#ef6a3a', '#7a86a0', '#3c4a5c'], glow: '#c6ff3a', ambient: 'bubbles', ambientColors: ['#c6ff3a', '#f2ffb8', '#ffffff'],
        }
      : {
          w2, sky: ['#33266b', '#4b3590', '#6b4bb4', '#8f6fd0', '#9ddc8a'], fog: '#8fc98a', sun: '#f4ffe0', shade: '#7f74c4', shadow: '#7d70b4',
          ground: ['#6fdc2f', '#8df04a', '#d4ff8a'], groundY: -0.8, road: ['#b494dc', '#a585d0', '#7d61ac'],
          c: ['#8a63c4', '#6d4aa8', '#ffb52e', '#3fb8a4', '#c9a8f0', '#4a3580'], glow: '#a8ff3a', ambient: 'bubbles', ambientColors: ['#a8ff3a', '#e4ffb0', '#c9a8f0'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    if (p.w2) {
      disc(ctx, w * 0.44, hz - 130, 70, '#fff8c8');
      cloud(ctx, w * 0.62, hz - 210, 50, '#cfe08a', '#9ccb74', INK);
      // cooling towers
      for (const [x, k] of [[0.34, 1], [0.6, 1.25], [0.69, 0.85]] as Array<[number, number]>) {
        const cx = w * x;
        ctx.beginPath();
        ctx.moveTo(cx - 62 * k, hz);
        ctx.quadraticCurveTo(cx - 24 * k, hz - 80 * k, cx - 42 * k, hz - 150 * k);
        ctx.lineTo(cx + 42 * k, hz - 150 * k);
        ctx.quadraticCurveTo(cx + 24 * k, hz - 80 * k, cx + 62 * k, hz);
        ctx.closePath();
        ctx.fillStyle = '#f0e8c4';
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.fillStyle = '#ef6a3a';
        ctx.fillRect(cx - 40 * k, hz - 138 * k, 80 * k, 20 * k);
        cloud(ctx, cx + 20 * k, hz - 178 * k, 30 * k, '#f8f4c0', '#d8df70', INK);
      }
      skyline(ctx, w, hz + 4, { color: '#8fae5c', min: 16, max: 62, seed: 31 });
      return;
    }
    // concentric brick tunnel with a glowing end
    for (let i = 6; i >= 0; i--) {
      const r = 70 + i * 74;
      ctx.beginPath();
      ctx.arc(w * 0.5, hz - 20, r, Math.PI, 0);
      ctx.lineTo(w * 0.5 + r, hz + 10);
      ctx.lineTo(w * 0.5 - r, hz + 10);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? '#e8ff9a' : i % 2 ? mix('#6b4bb4', '#9ddc8a', 0.1 + (6 - i) * 0.1) : mix('#573a9c', '#9ddc8a', 0.06 + (6 - i) * 0.1);
      ctx.fill();
      ctx.lineWidth = i ? 5 : 7;
      ctx.strokeStyle = i ? alpha(INK, 0.5) : INK;
      ctx.stroke();
    }
    rays(ctx, w * 0.5, hz - 20, 420, alpha('#e8ff9a', 0.2), 14, 0.2);
  },
  ground: (ctx, s, p) => {
    ctx.fillStyle = p.ground[0];
    ctx.fillRect(0, 0, s, s);
    splats(ctx, s, s, 16, 70, p.ground[1], 7);
    splats(ctx, s, s, 22, 17, p.ground[2], 17);
    ctx.lineWidth = 6;
    ctx.strokeStyle = darken(p.ground[0], 0.35);
    for (const [x, y, r] of [[200, 260, 34], [640, 520, 46], [420, 840, 28], [880, 160, 30]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
  road(ctx, w, h, p) {
    if (p.w2) {
      ctx.fillStyle = p.road[0];
      ctx.fillRect(0, 0, w, h);
      splats(ctx, w, h, 10, 80, p.road[1], 13);
      ctx.fillStyle = p.road[2];
      for (let y = 0; y < h; y += 373) ctx.fillRect(0, y, w, 6);
      ctx.fillRect(w * 0.5 - 3, 0, 6, h);
      cracks(ctx, w, h, 8, alpha('#8a7a4a', 0.9), 5, 5);
      splats(ctx, w, h, 5, 60, p.ground[0], 23);
      hazard(ctx, w * 0.08, 0, 56, h, '#f5b92e', INK, 80);
      hazard(ctx, w * 0.92 - 56, 0, 56, h, '#f5b92e', INK, 80);
      return;
    }
    tiles(ctx, w, h, 6, 16, [p.road[0], p.road[1], mix(p.road[0], '#ffffff', 0.14)], p.road[2], 9, true, 6);
    splats(ctx, w, h, 6, 60, p.ground[0], 41);
    splats(ctx, w, h, 8, 16, p.ground[2], 42);
    // central grate
    for (let y = 60; y < h; y += 560) {
      ctx.fillStyle = INK;
      ctx.fillRect(w * 0.42, y, w * 0.16, 200);
      ctx.fillStyle = '#7d61ac';
      for (let i = 0; i < 6; i++) ctx.fillRect(w * 0.42 + 10, y + 12 + i * 31, w * 0.16 - 20, 17);
    }
  },
  props(b, n, p) {
    for (const s of [-1, 1]) {
      // walkway edge above the slime
      n.block([0.7, 1.1, CHUNK], p.road[2], [s * 6.35, -0.52, 0]);
      b.block([0.5, 0.34, CHUNK], p.w2 ? '#f5b92e' : p.c[4], [s * 6.2, 0.17, 0]);
    }
    if (p.w2) {
      const tank = (s: number, z: number, h: number, r: number, cap: string) => {
        const x = s * 11.4;
        b.cyl(r + 0.2, r + 0.34, 1, p.c[4], [x, 0, z], { seg: 16 }).cyl(r, r, h, '#d6ff6a', [x, h / 2 + 0.5, z], { seg: 16, g: 0.55 });
        for (let i = 0; i < 4; i++) b.cyl(r + 0.1, r + 0.1, 0.24, p.c[2], [x, 1.2 + (i * (h - 1)) / 3, z], { seg: 16 });
        b.cyl(r + 0.16, r + 0.16, 0.8, cap, [x, h + 0.8, z], { seg: 16 }).dome(r, cap, [x, h + 1.1, z], HALF, { s: [1, 0.55, 1], seg: 16 });
        for (let i = 0; i < 5; i++) b.ball(0.2 + (i % 3) * 0.1, '#f6ffd0', [x - s * (r - 0.12) * Math.cos(i), 1.6 + i * ((h - 1.6) / 5), z + (r - 0.12) * Math.sin(i * 1.7)], { seg: 7, g: 0.7 });
      };
      tank(-1, -9, 8.4, 2, p.c[3]);
      tank(-1, 1.6, 5.6, 2.3, p.c[1]);
      tank(1, -2.6, 9.6, 2.1, p.c[1]);
      tank(1, 8.8, 6.2, 2, p.c[3]);
      for (const [s, z] of [[-1, 9.6], [1, -11.4]] as Array<[number, number]>) {
        b.cyl(0.8, 1.2, 12, p.c[2], [s * 10.6, 6, z], { seg: 12 });
        for (let i = 0; i < 3; i++) b.cyl(1.0 - i * 0.05, 1.05 - i * 0.05, 1.1, p.c[3], [s * 10.6, 4 + i * 3, z], { seg: 12 });
      }
      for (const s of [-1, 1]) {
        n.horn([[s * 11.4, 5, -14], [s * 9.6, 5.6, -7], [s * 9.6, 5.4, 4], [s * 11.4, 5, 14]], 0.34, 0.34, p.c[1], [0, 0, 0], { seg: 12 });
        barrel(b, s * 7.3, s * 5.4, p.c[0], INK, 1.2, -0.4);
        barrel(b, s * 7.9, s * 6.3, p.c[0], INK, 1.2, -0.6);
        lamp(b, s, 6.4, -s * 6.8, p.c[5], '#ffe27a', 4);
      }
      return;
    }
    // brick walls with arches and outfalls
    for (const s of [-1, 1]) {
      n.block([4, 12, CHUNK], p.c[1], [s * 14, 5, 0]).block([4.6, 0.8, CHUNK], p.c[4], [s * 13.8, -0.2, 0]).block([4.4, 0.6, CHUNK], p.c[4], [s * 13.9, 7.4, 0]);
      for (let r = 0; r < 7; r++) for (let i = 0; i < 7; i++) if ((r * 3 + i * 5) % 4 === 0) n.block([0.2, 0.7, 1.7], lighten(p.c[1], 0.14), [s * 11.95, 1.1 + r * 0.92, -12.4 + i * 4 + (r % 2) * 1.6]);
      for (const z of [-10.5, 3.5]) {
        b.block([2.2, 12, 1.6], p.c[0], [s * 11.4, 5, z]).block([2.6, 0.9, 2], p.c[4], [s * 11.3, 0.1, z]).block([2.6, 0.9, 2], p.c[4], [s * 11.3, 7.4, z]);
      }
    }
    const outfall = (s: number, z: number, y: number, r: number) => {
      curb(b, s, 11.6, z, () => {
        b.rod(r + 0.3, r + 0.3, 0.9, p.c[3], [0, y, 0.2], { seg: 16 }).rod(r, r, 0.94, INK, [0, y, 0.24], { seg: 16 });
      });
      curb(n, s, 11.6, z, () => {
        n.horn([[0, y - r * 0.3, 0.4], [0, y - r * 0.4, 1.3], [0, y - 1.7, 1.75], [0, -0.9, 1.85]], r * 0.62, r * 0.8, p.glow, [0, 0, 0], { g: 0.55, seg: 8 });
        for (let i = 0; i < 5; i++) n.ball(0.36 + (i % 2) * 0.16, lighten(p.glow, 0.25), [Math.cos(i * 1.3) * 1.0, -0.72, 1.9 + Math.sin(i * 1.3) * 0.6], { seg: 8, g: 0.5 });
      });
    };
    outfall(-1, -3.6, 4.2, 1.2);
    outfall(1, 9, 3.6, 1.35);
    outfall(1, -4.4, 5, 0.9);
    // pipes along the walls
    n.horn([[-10.6, 6, -14], [-10.6, 6, 0], [-10.6, 6, 14]], 0.42, 0.42, p.c[3], [0, 0, 0], { seg: 4 });
    n.horn([[10.7, 2.1, -14], [10.7, 2.1, 0], [10.7, 2.1, 14]], 0.34, 0.34, p.c[2], [0, 0, 0], { seg: 4 });
    for (const z of [-12, -5, 2, 9]) n.rod(0.54, 0.54, 0.4, darken(p.c[3], 0.25), [-10.6, 6, z], { seg: 10 }).rod(0.44, 0.44, 0.4, darken(p.c[2], 0.25), [10.7, 2.1, z + 2], { seg: 10 });
    // drums bobbing in the slime, mushrooms on the ledge
    for (const [x, z, t] of [[-8.6, 1.4, 0.3], [8.8, -9.6, -0.4], [-9.2, 9.4, -0.2], [8.4, 3.4, 0.5]]) {
      b.group([x, -0.5, z], () => {
        b.cyl(0.56, 0.56, 1.5, p.c[2], [0, 0.4, 0], { seg: 12 }).cyl(0.6, 0.6, 0.14, INK, [0, 0.1, 0], { seg: 12 }).cyl(0.6, 0.6, 0.14, INK, [0, 0.8, 0], { seg: 12 });
        b.ball(0.24, INK, [0, 0.45, 0.5], { s: [1, 1, 0.3], seg: 8 });
      }, [t, x, t * 0.8]);
    }
    for (const [x, z, k] of [[-6.5, -7.6, 1], [-6.2, -6.9, 0.6], [6.4, 7.2, 0.9], [6.2, -1.2, 0.7], [-6.4, 12.2, 0.8]]) {
      b.cyl(0.12 * k, 0.17 * k, 0.7 * k, '#fff3d6', [x, 0.35 + 0.35 * k, z], { seg: 8 }).dome(0.5 * k, '#ff5fa0', [x, 0.34 + 0.62 * k, z], HALF, { s: [1, 0.8, 1], seg: 10 });
      b.ball(0.11 * k, '#fff3d6', [x - 0.16 * k, 0.34 + 0.98 * k, z + 0.14 * k], { seg: 6 }).ball(0.09 * k, '#fff3d6', [x + 0.2 * k, 0.34 + 0.9 * k, z + 0.2 * k], { seg: 6 });
    }
    lamp(b, -1, 6.4, 5.6, p.c[5], '#e8ff9a', 3.8);
    lamp(b, 1, 6.4, -7, p.c[5], '#e8ff9a', 3.8);
  },
};

const rooftops: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#2a1158', '#5a1f8c', '#a82fa0', '#ff5f9e', '#ffb06a'], fog: '#ff9a8c', sun: '#ffe9f4', shade: '#8a5fd0', shadow: '#9a5fc0',
          ground: ['#3a1a78', '#4a2494', '#ff6fd0'], groundY: 0, road: ['#ffb8e4', '#ff9fd8', '#ffffff'],
          c: ['#6a2fc0', '#ff5fc4', '#38e0f0', '#ffd23c', '#3a1a78', '#f3e4ff'], glow: '#40f4ff', ambient: 'rain', ambientColors: ['#40f4ff', '#ff8ae0', '#ffffff'],
        }
      : {
          w2, sky: ['#1c1a5e', '#34289a', '#6a35b8', '#c44ab4', '#ff7fa8'], fog: '#c96ac0', sun: '#ffe6fa', shade: '#7a6ad8', shadow: '#7f74c8',
          ground: ['#251d66', '#30267c', '#ffd23c'], groundY: -15, road: ['#a9b8f0', '#98a8e6', '#6b78c0'],
          c: ['#5a4bc8', '#ff4fa8', '#2fe0e8', '#ffcf3c', '#7f8ad8', '#e8e6ff'], glow: '#2ff0ff', ambient: 'rain', ambientColors: ['#8ff6ff', '#ffa0dc', '#ffffff'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    stars(ctx, w, hz * 0.55, 90, 5);
    if (p.w2) {
      // striped synth sun
      const r = 150;
      const cy = hz - 40;
      ctx.save();
      ctx.beginPath();
      ctx.arc(w * 0.5, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ffe27a';
      ctx.fillRect(0, cy - r, w, r * 2);
      ctx.fillStyle = '#ff7fb0';
      ctx.fillRect(0, cy - 10, w, r);
      halftone(ctx, w * 0.5 - r, cy - 70, r * 2, 64, '#ff7fb0', 16, 'up');
      ctx.fillStyle = '#d8479e';
      for (let i = 0; i < 6; i++) ctx.fillRect(0, cy - 66 + i * 24, w, 3 + i * 2.6);
      ctx.restore();
      ridge(ctx, w, hz + 4, { color: '#5a1f8c', min: 30, max: 130, seed: 8, step: 120, light: '#ff5fc4', ink: '#2a1158' });
      return;
    }
    disc(ctx, w * 0.58, hz - 190, 58, '#ffe6fa');
    disc(ctx, w * 0.592, hz - 200, 46, p.sky[2]);
    skyline(ctx, w, hz + 4, { color: '#7a3fb8', min: 60, max: 210, seed: 14, spires: true });
    skyline(ctx, w, hz + 4, { color: '#4a2f9c', min: 40, max: 150, seed: 77, lit: '#ff8fd0', spires: true });
    skyline(ctx, w, hz + 4, { color: '#2c2272', min: 16, max: 90, seed: 41, lit: '#2ff0ff' });
  },
  ground: (ctx, s, p) => {
    if (p.w2) {
      ctx.fillStyle = p.ground[0];
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = p.ground[2];
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(i * 128, 0, 7, s);
        ctx.fillRect(0, i * 128, s, 7);
      }
      return;
    }
    // streets far below
    ctx.fillStyle = p.ground[0];
    ctx.fillRect(0, 0, s, s);
    splats(ctx, s, s, 9, 90, p.ground[1], 3);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = i % 3 ? p.ground[2] : '#ff7fc0';
      ctx.fillRect((i * 173) % s, (i * 97) % s, 9, 9);
    }
  },
  road(ctx, w, h, p) {
    if (p.w2) {
      ctx.fillStyle = p.road[0];
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = p.road[1];
      for (let y = 0; y < h; y += 320) ctx.fillRect(0, y, w, 160);
      ctx.fillStyle = p.road[2];
      for (let i = 1; i < 8; i++) ctx.fillRect((i * w) / 8 - 3, 0, 6, h);
      for (let y = 0; y < h; y += 160) ctx.fillRect(0, y, w, 6);
      // chevrons
      ctx.fillStyle = '#e04fb8';
      for (let y = 90; y < h; y += 560) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, y);
        ctx.lineTo(w * 0.62, y + 110);
        ctx.lineTo(w * 0.62, y + 160);
        ctx.lineTo(w * 0.5, y + 50);
        ctx.lineTo(w * 0.38, y + 160);
        ctx.lineTo(w * 0.38, y + 110);
        ctx.closePath();
        ctx.fill();
      }
      for (const x of [0, w - 34]) {
        ctx.fillStyle = INK;
        ctx.fillRect(x, 0, 34, h);
        ctx.fillStyle = '#38e0f0';
        ctx.fillRect(x + 8, 0, 18, h);
      }
      return;
    }
    tiles(ctx, w, h, 5, 11, [p.road[0], p.road[1], '#b9c6f6'], p.road[2], 6, false, 6);
    splats(ctx, w, h, 6, 58, '#7fd4f2', 91);
    splats(ctx, w, h, 5, 18, '#ffffff', 95);
    // helipad
    ctx.lineWidth = 26;
    ctx.strokeStyle = '#ffcf3c';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, w * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffcf3c';
    ctx.fillRect(w * 0.41, h * 0.42 - 110, 34, 220);
    ctx.fillRect(w * 0.59 - 34, h * 0.42 - 110, 34, 220);
    ctx.fillRect(w * 0.41, h * 0.42 - 17, w * 0.18, 34);
    for (const x of [0, w - 50]) hazard(ctx, x, 0, 50, h, '#ff4fa8', '#ffd6ee', 90);
  },
  props(b, n, p, rnd) {
    if (p.w2) {
      const shard = (s: number, x: number, z: number, h: number, r: number, c: string, edge: string) => {
        b.cone(r, h, c, [s * x, h / 2, z], { seg: 4, r: [0, 0.6, 0] });
        for (let i = 0; i < 3; i++) b.cyl(r * (0.8 - i * 0.26), r * (0.8 - i * 0.26) + 0.05, 0.16, edge, [s * x, h * (0.2 + i * 0.26), z], { seg: 4, r: [0, 0.6, 0], g: 1 });
        b.gemstone(0.4, edge, [s * x, h + 0.5, z], { g: 1, s: [0.7, 1.2, 0.7] });
      };
      shard(-1, 11.5, -9, 11, 3.2, p.c[0], p.c[2]);
      shard(-1, 9.4, -1, 5.2, 1.9, '#8a3fd0', p.c[1]);
      shard(-1, 12, 7.6, 8.4, 2.8, p.c[0], p.c[3]);
      shard(1, 10.4, -11, 6.4, 2.2, '#8a3fd0', p.c[1]);
      shard(1, 12.4, -2.4, 12.6, 3.4, p.c[0], p.c[2]);
      shard(1, 9.6, 6.6, 5, 1.8, p.c[0], p.c[3]);
      for (const s of [-1, 1]) {
        b.block([0.5, 0.5, CHUNK], p.c[4], [s * 6.25, 0.25, 0]).block([0.54, 0.16, CHUNK], p.c[2], [s * 6.25, 0.56, 0], { g: 1 });
        for (const z of [-10.5, 0, 10.5]) {
          b.block([0.7, 3.6, 0.7], p.c[4], [s * 7.1, 1.8, z]).block([0.2, 3, 0.76], p.c[1], [s * 7.1, 1.9, z], { g: 1 }).ball(0.42, p.c[3], [s * 7.1, 4.1, z], { g: 1, seg: 10 });
        }
        n.ring(1.1, 0.12, p.c[2], [s * 9.2, 5.6 + s, 3 * s], { g: 1, seg: 18 }).ring(0.7, 0.1, p.c[1], [s * 9.2, 5.6 + s, 3 * s], { g: 1, seg: 16 });
      }
      return;
    }
    for (const s of [-1, 1]) {
      n.block([1.3, 9, CHUNK], '#6b78c0', [s * 6.75, -4.7, 0]);
      b.block([0.7, 0.8, CHUNK], p.c[4], [s * 6.6, 0.4, 0]).block([0.9, 0.2, CHUNK], p.c[5], [s * 6.6, 0.88, 0]);
      n.block([0.1, 0.12, CHUNK], p.c[1], [s * 6.2, 0.62, 0], { g: 1 });
    }
    const tower = (s: number, x: number, z: number, w: number, d: number, top: number, wall: string, lit: string) => {
      n.block([d, top + 15, w], wall, [s * x, (top - 15) / 2, z]).block([d + 0.4, 0.5, w + 0.4], lighten(wall, 0.24), [s * x, top, z]);
      for (let r = 0; r < Math.min(6, Math.floor((top + 9) / 1.7)); r++) {
        for (let i = 0; i < Math.floor(w / 1.5); i++) {
          const on = rnd() > 0.45;
          n.block([0.14, 0.95, 0.9], on ? lit : darken(wall, 0.3), [s * (x - d / 2 - 0.04), top - 1.3 - r * 1.7, z - w / 2 + 0.95 + i * 1.5], { g: on ? 1 : 0 });
        }
        for (let i = 0; i < Math.floor(d / 1.6); i++) {
          const on = rnd() > 0.5;
          n.block([0.95, 0.95, 0.14], on ? lit : darken(wall, 0.3), [s * x - d / 2 + 1 + i * 1.6, top - 1.3 - r * 1.7, z + w / 2 + 0.04], { g: on ? 1 : 0 });
        }
      }
    };
    tower(-1, 12.6, -9, 7, 6, 9.4, '#4a3fb0', p.c[3]);
    tower(-1, 11.4, 0.4, 6, 5, 2.6, '#6a4fd0', p.c[2]);
    tower(-1, 13, 9.4, 7.4, 6, 6.6, '#3c3498', p.c[1]);
    tower(1, 11.8, -10.4, 6, 5.4, 4.4, '#6a4fd0', p.c[1]);
    tower(1, 13.2, -1, 7.4, 6.4, 11, '#3c3498', p.c[2]);
    tower(1, 11.6, 8.8, 6.6, 5, 1.4, '#4a3fb0', p.c[3]);
    // neon billboards
    const board = (s: number, z: number, y: number, c1: string, c2: string, k: number) => {
      curb(b, s, 8.7, z, () => {
        b.block([0.24, y, 0.24], p.c[4], [-1.4, y / 2, 0]).block([0.24, y, 0.24], p.c[4], [1.4, y / 2, 0]);
        b.box([4.4, 2.7, 0.4], '#221b5c', [0, y + 1.1, 0], { round: 0.14 });
        for (const e of [-1, 1]) b.block([4.2, 0.12, 0.5], c1, [0, y + 1.1 + e * 1.2, 0], { g: 1 }).block([0.12, 2.5, 0.5], c1, [e * 2.05, y + 1.1, 0], { g: 1 });
        if (k === 0) b.star(0.95, 0.42, 5, 0.16, c2, [-0.9, y + 1.1, 0.26], { g: 1 }).block([1.6, 0.26, 0.16], c1, [1.0, y + 1.5, 0.26], { g: 1 }).block([1.2, 0.26, 0.16], c2, [0.8, y + 0.8, 0.26], { g: 1 });
        else b.ring(0.72, 0.14, c2, [-1, y + 1.1, 0.26], { g: 1, seg: 18 }).gemstone(0.4, c1, [-1, y + 1.1, 0.26], { g: 1 }).block([1.5, 0.24, 0.16], c2, [0.95, y + 1.6, 0.26], { g: 1 }).block([1.7, 0.24, 0.16], c1, [1.05, y + 1.1, 0.26], { g: 1 }).block([1.1, 0.24, 0.16], c2, [0.75, y + 0.6, 0.26], { g: 1 });
      }, s * 0.7);
    };
    board(-1, -3.4, 3, p.c[1], p.c[2], 0);
    board(1, 4.2, 3.4, p.c[2], p.c[3], 1);
    // rooftop clutter
    const ac = (x: number, z: number) => {
      b.box([1.3, 1.0, 1.3], p.c[5], [x, 1.4, z], { round: 0.1 }).cyl(0.46, 0.46, 0.1, INK, [x, 1.93, z], { seg: 12 }).block([0.8, 0.12, 0.14], p.c[4], [x, 1.98, z]).block([0.14, 0.12, 0.8], p.c[4], [x, 1.98, z]);
    };
    ac(-6.6, 4.6);
    ac(6.6, -4.8);
    ac(6.6, 11.4);
    for (const [x, z] of [[-6.7, -9.4], [6.7, 0.2]]) {
      b.cyl(0.05, 0.07, 4.2, p.c[5], [x, 3, z], { seg: 6 }).ball(0.16, '#ff4f5e', [x, 5.2, z], { g: 1, seg: 8 });
      for (let i = 0; i < 3; i++) b.block([1.3 - i * 0.3, 0.08, 0.08], p.c[5], [x, 3.4 + i * 0.6, z]);
    }
    b.cyl(1, 1, 1.7, p.c[1], [-7.2, 3.5, 11], { seg: 12 }).cone(1.2, 0.8, p.c[3], [-7.2, 4.75, 11], { seg: 12 });
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) b.block([0.14, 2, 0.14], p.c[4], [-7.2 + dx, 1.7, 11 + dz]);
  },
};

const foundry: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#3a1030', '#6a1838', '#a8243c', '#e8483c', '#ff9a4c'], fog: '#e2604a', sun: '#ffe4d0', shade: '#8a5a9c', shadow: '#8c5f86',
          ground: ['#ff4a2a', '#ff7a2a', '#ffd23c'], groundY: -0.9, road: ['#c4b0c8', '#b39cb8', '#7f6a8c'],
          c: ['#4a3850', '#6a5270', '#ff5a2f', '#ffc23c', '#2f2438', '#8f7898'], glow: '#ff7a2f', ambient: 'embers', ambientColors: ['#ff7a2f', '#ffd23c', '#ff4a4a'],
        }
      : {
          w2, sky: ['#8a2b52', '#c43a48', '#f0603c', '#ff9340', '#ffd06a'], fog: '#ffb060', sun: '#fff2da', shade: '#a06a9c', shadow: '#a57890',
          ground: ['#ff7a1f', '#ffa52e', '#ffe27a'], groundY: -0.9, road: ['#e8b48c', '#dca47c', '#a8714f'],
          c: ['#8f5a5e', '#b87a68', '#ffb52e', '#5f7f9c', '#5a3a4a', '#e8d0b8'], glow: '#ffb52e', ambient: 'embers', ambientColors: ['#ffb52e', '#ff7a2f', '#fff0a0'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    rays(ctx, w * 0.5, hz - 150, 900, alpha('#ffe27a', 0.16), 16, 0.1);
    ridge(ctx, w, hz + 4, { color: p.w2 ? '#8f2a4c' : '#d8564a', min: 40, max: 130, seed: 3, step: 130, light: p.w2 ? '#b83a50' : '#f07a50' });
    // the volcano
    const cx = w * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx - 300, hz + 6);
    ctx.quadraticCurveTo(cx - 90, hz - 70, cx - 62, hz - 190);
    ctx.lineTo(cx + 62, hz - 190);
    ctx.quadraticCurveTo(cx + 90, hz - 70, cx + 300, hz + 6);
    ctx.closePath();
    ctx.fillStyle = p.w2 ? '#4a1f3c' : '#8f3f56';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = p.ground[2];
    ctx.beginPath();
    ctx.ellipse(cx, hz - 190, 62, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.ground[1];
    for (const [x, l, k] of [[-34, 90, 13], [2, 130, 18], [36, 76, 12]]) {
      ctx.beginPath();
      ctx.moveTo(cx + x - k, hz - 184);
      ctx.quadraticCurveTo(cx + x * 1.4 - k, hz - 130, cx + x * 1.8, hz - 184 + l);
      ctx.quadraticCurveTo(cx + x * 1.6 + k, hz - 130, cx + x + k, hz - 184);
      ctx.fill();
    }
    cloud(ctx, cx - 20, hz - 240, 48, p.w2 ? '#7a3450' : '#e88a70', p.w2 ? '#5a2440' : '#c86060', INK);
    cloud(ctx, cx + 70, hz - 290, 38, p.w2 ? '#7a3450' : '#e88a70', p.w2 ? '#5a2440' : '#c86060', INK);
  },
  ground: (ctx, s, p) => {
    ctx.fillStyle = p.ground[0];
    ctx.fillRect(0, 0, s, s);
    splats(ctx, s, s, 15, 80, p.ground[1], 5);
    splats(ctx, s, s, 14, 36, p.ground[2], 6);
    splats(ctx, s, s, 14, 30, darken(p.ground[0], 0.45), 12);
  },
  road(ctx, w, h, p) {
    tiles(ctx, w, h, 4, 9, [p.road[0], p.road[1], mix(p.road[0], '#ffffff', 0.12)], p.road[2], 21, true, 8);
    // rivets
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) disc(ctx, (c * w) / 8 + 26, (r * h) / 9 + 26, 8, p.road[2]);
    cracks(ctx, w, h, 9, p.ground[0], 13, 14);
    cracks(ctx, w, h, 9, p.ground[2], 5, 14);
    for (const x of [0, w - 46]) hazard(ctx, x, 0, 46, h, p.c[3], INK, 84);
  },
  props(b, n, p, rnd) {
    for (const s of [-1, 1]) {
      n.block([0.9, 1.6, CHUNK], darken(p.road[2], 0.2), [s * 6.5, -0.8, 0]);
      for (let i = 0; i < 9; i++) b.rock(0.5 + rnd() * 0.5, i % 2 ? p.c[0] : p.c[4], [s * (6.9 + rnd() * 0.6), -0.1, -13 + i * 3.1], { r: [i, i * 2, 0] });
    }
    if (p.w2) {
      const spike = (s: number, x: number, z: number, h: number) => {
        b.cone(h * 0.2, h, p.c[0], [s * x, h / 2 - 1, z], { seg: 6, r: [0, h, s * 0.14] }).cone(h * 0.12, h * 0.6, p.c[1], [s * (x - 1.1), h * 0.3 - 1, z + 0.9], { seg: 6, r: [0.1, h, s * 0.34] });
        b.block([0.16, h * 0.42, 0.16], p.glow, [s * (x - h * 0.115), h * 0.42 - 1, z + h * 0.06], { r: [0, 0, s * 0.3], g: 1 });
      };
      for (const [s, x, z, h] of [[-1, 9.6, -11, 9], [-1, 12, -5, 13], [-1, 9.2, 3, 6.6], [-1, 12.4, 10, 11], [1, 11.6, -10, 12.4], [1, 9, -3.6, 6], [1, 12.2, 3.8, 10], [1, 9.4, 10.6, 8]]) spike(s, x, z, h);
      for (const [s, z] of [[-1, -1.4], [1, 7.4]] as Array<[number, number]>) {
        b.box([1.2, 3.6, 1.2], p.c[4], [s * 7.9, 1.2, z], { round: 0.14 }).block([1.5, 0.3, 1.5], p.c[5], [s * 7.9, 3.1, z]);
        b.cone(0.62, 1.7, p.glow, [s * 7.9, 4, z], { g: 1, seg: 8 }).cone(0.36, 1.1, p.ground[2], [s * 7.9, 3.8, z + 0.2], { g: 1, seg: 8 });
      }
      return;
    }
    const crucible = (s: number, z: number, y: number) => {
      const x = s * 10.4;
      b.block([0.7, y + 3, 0.7], p.c[3], [x, (y + 3) / 2 - 0.8, z - 2.3]).block([0.7, y + 3, 0.7], p.c[3], [x, (y + 3) / 2 - 0.8, z + 2.3]).block([0.8, 0.7, 5.8], p.c[3], [x, y + 2.3, z]);
      b.group([x, y, z], () => {
        b.lathe([[0.001, -1.3], [1.1, -1.2], [1.5, 0.2], [1.75, 1.0], [1.45, 1.0], [1.3, 0.5], [0.001, 0.5]], p.c[4], [0, 0, 0], { seg: 16 });
        b.cyl(1.4, 1.4, 0.2, p.ground[2], [0, 0.72, 0], { g: 1, seg: 16 }).ring(1.62, 0.16, p.c[1], [0, 0.95, 0], { r: [HALF, 0, 0], seg: 16 });
      }, [0, 0, s * 0.5]);
      n.horn([[x - s * 1.5, y + 0.2, z], [x - s * 2.0, y - 1.4, z], [x - s * 2.05, -1, z]], 0.32, 0.5, p.ground[2], [0, 0, 0], { g: 1, seg: 6 });
      n.ball(0.9, p.ground[2], [x - s * 2.05, -0.95, z], { g: 1, s: [1.3, 0.5, 1.3], seg: 10 });
    };
    crucible(-1, -5.6, 5);
    crucible(1, 5.4, 5.6);
    const stack = (s: number, x: number, z: number, h: number) => {
      b.cyl(1, 1.5, h, p.c[1], [s * x, h / 2 - 1, z], { seg: 12 }).cyl(1.2, 1.2, 0.6, p.c[4], [s * x, h - 1.2, z], { seg: 12 });
      for (let i = 0; i < 3; i++) b.cyl(1.22 + (3 - i) * 0.08, 1.24 + (3 - i) * 0.08, 0.3, p.c[5], [s * x, 1.2 + (i * h) / 3.6, z], { seg: 12 });
      n.ball(1.1, '#ffd9b8', [s * x + 0.3, h + 0.1, z], { seg: 9 }).ball(1.5, '#ffd9b8', [s * x + 1.1, h + 1.6, z - 0.4], { seg: 9 });
    };
    stack(-1, 13, 3.4, 11);
    stack(-1, 11.6, 11.2, 8);
    stack(1, 12.8, -4.6, 12);
    stack(1, 11.4, -12, 8.4);
    // giant gears and glowing ingots
    const gear = (x: number, y: number, z: number, r: number, c: string) => {
      b.axle(r, 0.6, c, [x, y, z], { seg: 16 }).axle(r * 0.36, 0.7, p.c[4], [x, y, z], { seg: 12 });
      for (let i = 0; i < 9; i++) b.block([0.6, r * 0.34, r * 0.34], c, [x, y + Math.cos((i / 9) * 6.28) * r * 1.08, z + Math.sin((i / 9) * 6.28) * r * 1.08], { r: [(i / 9) * 6.28, 0, 0] });
    };
    gear(-8.4, 1.1, 8, 1.7, p.c[2]);
    gear(8.6, 1.4, -8, 2, p.c[2]);
    gear(8.3, 0.4, -5, 1.0, p.c[3]);
    for (const [x, z, k] of [[-7.6, 0.6, 1], [7.5, 0.4, 1], [7.6, 12, 1]]) {
      b.block([1.6, 0.6, 1.8], p.c[4], [x, 0.3, z]);
      for (let i = 0; i < 3; i++) b.slab([[-0.24, 0], [0.24, 0], [0.18, 0.3], [-0.18, 0.3]], 1.4, i === 1 ? '#ffe27a' : '#ff9340', [x + (i - 1) * 0.5 * k, 0.6, z], { g: 0.8, bevel: 0 });
    }
  },
};

const iceLab: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#0f3a5c', '#17637f', '#2494a0', '#5cc8bc', '#c4f4dc'], fog: '#a8ead8', sun: '#eafff8', shade: '#6f8fd0', shadow: '#6fa4c4',
          ground: ['#c9f4ee', '#a6e6e2', '#ffffff'], groundY: 0, road: ['#58b8cc', '#4aa8c0', '#e4fffb'],
          c: ['#2f8fae', '#e8fffb', '#1f5f86', '#ff8f5c', '#8fe4e8', '#ffd23c'], glow: '#7fffe4', ambient: 'snow', ambientColors: ['#ffffff', '#c4fff4', '#e4fffb'],
        }
      : {
          w2, sky: ['#3a4fc0', '#4a7fe0', '#62b4f4', '#9adcfb', '#e4f8ff'], fog: '#d4f0ff', sun: '#fbfeff', shade: '#8398e0', shadow: '#8fb0e4',
          ground: ['#f2fbff', '#d3ecfb', '#ffffff'], groundY: 0, road: ['#86bff0', '#74b0e8', '#f4fcff'],
          c: ['#5f8fe0', '#ffffff', '#3f5fb0', '#ff6f91', '#8fe4ff', '#ffcf3c'], glow: '#8ff0ff', ambient: 'snow', ambientColors: ['#ffffff', '#e4f6ff', '#c9ecff'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    if (p.w2) stars(ctx, w, hz * 0.5, 50, 9);
    // aurora ribbons
    const bands: Array<[string, number, number]> = p.w2 ? [['#7fffc4', 0.2, 60], ['#c48fff', 0.34, 46], ['#7fffe4', 0.5, 40]] : [['#b8ffe4', 0.22, 50], ['#ffc4f4', 0.38, 40]];
    for (const [c, t, amp] of bands) {
      const y0 = hz * t + 60;
      ctx.fillStyle = alpha(c, 0.55);
      ctx.beginPath();
      for (let x = 0; x <= w; x += 20) ctx.lineTo(x, y0 + Math.sin(x * 0.006 + t * 20) * amp);
      for (let x = w; x >= 0; x -= 20) ctx.lineTo(x, y0 + 52 + Math.sin(x * 0.006 + t * 20 + 0.4) * amp);
      ctx.fill();
    }
    ridge(ctx, w, hz + 4, { color: p.w2 ? '#3fa8b0' : '#7fb8f0', min: 60, max: 190, seed: 6, step: 150, light: '#f4fcff' });
    ridge(ctx, w, hz + 4, { color: p.w2 ? '#2f8fa0' : '#5f98e4', min: 26, max: 100, seed: 16, step: 100, light: '#e4f8ff', ink: INK });
  },
  ground: (ctx, s, p) => {
    plainGround(ctx, s, p, 31);
    halftone(ctx, 0, 0, s, s, alpha(p.w2 ? '#7fd0d4' : '#a8d0f0', 0.5), 40, 'even', 0.14);
  },
  road(ctx, w, h, p) {
    tiles(ctx, w, h, 4, 9, [p.road[0], p.road[1], mix(p.road[0], '#ffffff', 0.14)], p.w2 ? '#2f86a0' : '#5a90d0', 44, false, 7);
    cracks(ctx, w, h, 10, p.road[2], 7, 4);
    splats(ctx, w, h, 7, 74, p.road[2], 51);
    dashes(ctx, w * 0.36, h, 16, 160, 120, alpha('#ffffff', 0.85));
    dashes(ctx, w * 0.64, h, 16, 160, 120, alpha('#ffffff', 0.85));
    // drifts eating into the road edge
    ctx.fillStyle = p.ground[0];
    for (const right of [false, true]) {
      ctx.beginPath();
      ctx.moveTo(right ? w : 0, 0);
      for (let y = 0; y <= h; y += 35) {
        const d = 70 + Math.sin((y / h) * Math.PI * 6) * 26 + Math.sin((y / h) * Math.PI * 14) * 14;
        ctx.lineTo(right ? w - d : d, y);
      }
      ctx.lineTo(right ? w : 0, h);
      ctx.fill();
    }
  },
  props(b, n, p) {
    const pine = (x: number, z: number, k: number) => {
      b.cyl(0.2 * k, 0.26 * k, 1 * k, '#8a5a4a', [x, 0.5 * k, z], { seg: 7 });
      for (let i = 0; i < 3; i++) {
        b.cone((1.5 - i * 0.36) * k, 1.7 * k, p.w2 ? '#1f8f86' : '#2f8fa0', [x, (1.6 + i * 1.05) * k, z], { seg: 8 });
        b.cone((1.0 - i * 0.26) * k, 0.95 * k, '#ffffff', [x, (2.02 + i * 1.05) * k, z], { seg: 8 });
      }
    };
    const pod = (s: number, z: number, body: string) => {
      const x = s * 9;
      b.cyl(1.5, 1.7, 0.8, p.c[2], [x, 0.4, z], { seg: 16 }).cyl(1.24, 1.24, 4, p.c[4], [x, 2.8, z], { seg: 16, g: 0.45 });
      b.cyl(1.5, 1.5, 0.7, p.c[2], [x, 5, z], { seg: 16 }).dome(1.4, p.c[0], [x, 5.3, z], HALF, { s: [1, 0.5, 1], seg: 16 });
      for (let i = 0; i < 4; i++) b.block([0.16, 4, 0.16], p.c[1], [x + Math.cos(i * 1.57 + 0.78) * 1.32, 2.8, z + Math.sin(i * 1.57 + 0.78) * 1.32]);
      // frozen silhouette
      b.ball(0.42, body, [x - s * 0.96, 3.5, z + 0.5], { seg: 9 }).pill(0.42, 0.8, body, [x - s * 0.94, 2.5, z + 0.5], { seg: 9 });
      b.ball(0.1, '#ffffff', [x - s * 1.34, 3.55, z + 0.4], { seg: 6, g: 1 }).ball(0.1, '#ffffff', [x - s * 1.24, 3.55, z + 0.74], { seg: 6, g: 1 });
      b.box([0.5, 0.4, 1], p.c[3], [x - s * 1.6, 0.62, z], { round: 0.08, g: 0.4 });
    };
    pod(-1, -6.4, '#4f7fd0');
    pod(1, 3.6, '#c46fa8');
    const dome = (s: number, z: number) => {
      const x = s * 13;
      b.dome(3.6, p.c[1], [x, 0, z], HALF, { seg: 18 }).cyl(3.7, 3.8, 0.7, p.c[0], [x, 0.35, z], { seg: 18 });
      b.cyl(0.9, 1.2, 1, p.c[0], [x, 3.7, z], { seg: 12 }).ball(0.4, p.glow, [x, 4.5, z], { g: 1, seg: 10 });
      curb(b, s, 9.5, z, () => b.box([1.7, 2.3, 1.2], p.c[0], [0, 1.1, -0.2], { round: 0.2 }).box([1.1, 1.8, 0.2], p.glow, [0, 1, 0.42], { round: 0.1, g: 0.8 }));
    };
    dome(-1, 5);
    dome(1, -6.6);
    for (const [x, z, k] of [[-8.6, 12.2, 1.1], [-11.8, -12, 1.5], [-10.8, -1.2, 1.2], [8.2, 11.6, 1.3], [11.8, 9.4, 1.6], [8.8, -12, 1], [13.6, 0.6, 1.5]]) pine(x, z, k);
    for (const [x, z, h, t] of [[-7, -11.4, 2.4, 0.3], [-7.2, 1.2, 1.7, -0.25], [7.3, -2, 2.1, -0.3], [7.2, 8, 1.6, 0.3], [-7.4, 8.6, 1.4, 0.2]]) crystal(b, x, z, h, p.c[4], 0.35, t);
    // snowman
    b.ball(0.75, '#ffffff', [7.4, 0.62, -9.2], { seg: 12 }).ball(0.52, '#ffffff', [7.4, 1.6, -9.2], { seg: 12 }).ball(0.38, '#ffffff', [7.4, 2.3, -9.2], { seg: 12 });
    b.cone(0.09, 0.42, '#ff8f3c', [7.3, 2.3, -8.72], { r: [HALF, 0, 0], seg: 7 }).cyl(0.28, 0.28, 0.4, p.c[2], [7.4, 2.8, -9.2], { seg: 10 }).cyl(0.46, 0.46, 0.08, p.c[2], [7.4, 2.6, -9.2], { seg: 12 }).ring(0.36, 0.1, p.c[3], [7.4, 1.98, -9.2], { r: [HALF, 0, 0], seg: 12 });
    b.ball(0.05, INK, [7.24, 2.42, -8.86], { seg: 6 }).ball(0.05, INK, [7.52, 2.42, -8.86], { seg: 6 });
    for (const s of [-1, 1]) for (const z of [-9, -1, 7]) n.ball(1.3, p.ground[0], [s * 7.2, -0.7, z + s], { s: [1.2, 1, 2.6], seg: 10 });
  },
};

const skyFort: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#2b2468', '#43389a', '#6b5cc4', '#a08ae0', '#ffd0a0'], fog: '#c9a8e0', sun: '#fff2e0', shade: '#7f78cc', shadow: '#7f7cb8',
          ground: ['#8f84d8', '#a89ee8', '#d8d0ff'], groundY: -12, road: ['#b9c0de', '#a8b0d2', '#6f78a8'],
          c: ['#3f5fd0', '#ffc23c', '#e8e4f8', '#c4435c', '#5f689c', '#8f98c8'], glow: '#ffe27a', ambient: 'rain', ambientColors: ['#d8d0ff', '#ffffff', '#ffe27a'],
        }
      : {
          w2, sky: ['#2f86e4', '#47a4f4', '#6cc0fa', '#9ddafc', '#d8f4ff'], fog: '#bfe8fd', sun: '#fffdf2', shade: '#9a8fd0', shadow: '#a58a9c',
          ground: ['#8fd4fa', '#ffffff', '#ffffff'], groundY: -12, road: ['#e8b070', '#dba062', '#a56c40'],
          c: ['#e8465a', '#ffc93c', '#fff6e3', '#2f7fd8', '#8a5a3c', '#c98a50'], glow: '#ffe27a', ambient: 'feathers', ambientColors: ['#ffffff', '#e4f6ff', '#fff6e3'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    if (!p.w2) rays(ctx, w * 0.42, hz - 180, 900, alpha('#ffffff', 0.18), 16);
    disc(ctx, w * 0.42, hz - 180, 52, p.w2 ? '#fff0c8' : '#fff3b0');
    const lit = p.w2 ? '#b4a4ea' : '#ffffff';
    const belly = p.w2 ? '#7f6cc8' : '#a8d8f4';
    for (const [x, y, s] of [[0.3, 150, 60], [0.68, 190, 54], [0.56, 96, 40], [0.12, 210, 70], [0.88, 130, 76], [0.44, 54, 34]]) cloud(ctx, w * x, hz - y, s, lit, belly, INK);
    // escort airship
    const ship = (x: number, y: number, k: number, c: string) => {
      ctx.lineWidth = 6;
      ctx.strokeStyle = INK;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x, y, 92 * k, 32 * k, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.c[1];
      ctx.fillRect(x - 14 * k, y - 31 * k, 28 * k, 62 * k);
      ctx.fillStyle = '#8a5a3c';
      ctx.fillRect(x - 32 * k, y + 38 * k, 64 * k, 17 * k);
      ctx.strokeRect(x - 32 * k, y + 38 * k, 64 * k, 17 * k);
    };
    ship(w * 0.4, hz - 92, 0.8, p.c[0]);
    ship(w * 0.61, hz - 138, 1.05, p.w2 ? '#3f5fd0' : '#2fb8a0');
    for (let i = 0; i < 24; i++) cloud(ctx, (i / 23) * w, hz + 18, 30 + ((i * 37) % 22), lit, belly);
    if (p.w2) {
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 8;
      ctx.lineJoin = 'miter';
      for (const [x, y] of [[0.25, 160], [0.76, 210]]) {
        ctx.beginPath();
        ctx.moveTo(w * x, hz - y);
        ctx.lineTo(w * x - 26, hz - y + 54);
        ctx.lineTo(w * x + 10, hz - y + 58);
        ctx.lineTo(w * x - 24, hz - y + 124);
        ctx.stroke();
      }
    }
  },
  ground: (ctx, s, p) => {
    ctx.fillStyle = p.ground[0];
    ctx.fillRect(0, 0, s, s);
    for (const [x, y, k] of [[260, 260, 74], [760, 520, 92], [300, 800, 82], [860, 120, 50]]) cloud(ctx, x, y, k, p.ground[1], p.w2 ? '#8f84d8' : '#c9ecfd');
  },
  road(ctx, w, h, p) {
    if (p.w2) {
      tiles(ctx, w, h, 4, 8, [p.road[0], p.road[1]], p.road[2], 61, true, 8);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) disc(ctx, (c * w) / 8 + 24, (r * h) / 8 + 24, 8, p.road[2]);
      dashes(ctx, w * 0.36, h, 18, 150, 130, p.c[1]);
      dashes(ctx, w * 0.64, h, 18, 150, 130, p.c[1]);
      return;
    }
    const planks = 12;
    const pw = w / planks;
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = i % 3 === 0 ? p.road[1] : i % 3 === 1 ? p.road[0] : '#f0c084';
      ctx.fillRect(i * pw, 0, pw, h);
      ctx.fillStyle = alpha('#ffffff', 0.24);
      ctx.fillRect(i * pw + 7, 0, 5, h);
      ctx.fillStyle = p.road[2];
      ctx.fillRect(i * pw, 0, 6, h);
      for (let k = 0; k < 4; k++) {
        const y = ((k + (i % 4) * 0.25) * h) / 4;
        ctx.fillRect(i * pw, y, pw, 6);
        disc(ctx, i * pw + 22, y + 26, 5, p.road[2]);
        disc(ctx, i * pw + pw - 16, y + 26, 5, p.road[2]);
      }
    }
    // compass rose
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = p.c[0];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 ? 90 : 170;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(a + 0.4) * 40, cy + Math.sin(a + 0.4) * 40);
      ctx.lineTo(cx + Math.cos(a - 0.4) * 40, cy + Math.sin(a - 0.4) * 40);
      ctx.closePath();
      ctx.fill();
    }
    ctx.lineWidth = 10;
    ctx.strokeStyle = p.c[0];
    ctx.beginPath();
    ctx.arc(cx, cy, 116, 0, Math.PI * 2);
    ctx.stroke();
    disc(ctx, cx, cy, 26, p.c[1], INK, 5);
  },
  props(b, n, p) {
    const hull = p.w2 ? p.c[4] : p.c[4];
    for (const s of [-1, 1]) {
      n.block([1.4, 3.4, CHUNK], hull, [s * 6.9, -1.72, 0]).block([1.6, 0.5, CHUNK], p.c[1], [s * 6.9, -2.2, 0]);
      b.block([0.42, 0.26, CHUNK], p.w2 ? p.c[2] : p.c[5], [s * 7, 1.3, 0]);
      for (let i = 0; i < 12; i++) b.cyl(0.11, 0.16, 1.2, p.c[2], [s * 7, 0.6, -12.8 + i * 2.33], { seg: 7 });
      for (const z of [-9.3, 0, 9.3]) b.box([0.72, 1.8, 0.72], p.w2 ? p.c[0] : p.c[0], [s * 7, 0.9, z], { round: 0.1 }).ball(0.34, p.c[1], [s * 7, 1.96, z], { g: -1, seg: 10 });
    }
    // balloons on masts
    const balloon = (s: number, x: number, z: number, y: number, c1: string, c2: string) => {
      const cx = s * x;
      for (let i = 0; i < 8; i++) {
        n.add(sphereWedge(2.5, i, 8), i % 2 ? c1 : c2, [cx, y, z], { s: [1, 1.12, 1] });
      }
      n.cone(0.7, 1, c1, [cx, y - 2.9, z], { r: [Math.PI, 0, 0], seg: 10 }).box([1.4, 1, 1.4], p.c[4], [cx, y - 5, z], { round: 0.16 });
      for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) n.block([0.07, 1.8, 0.07], INK, [cx + dx * 0.9, y - 3.8, z + dz * 0.9]);
    };
    balloon(-1, 12.6, -7.4, 7, p.c[0], p.c[2]);
    balloon(1, 13.4, 5.6, 8.6, p.w2 ? p.c[1] : '#2fb8a0', p.c[2]);
    balloon(1, 12, -11, 3.6, p.c[3], p.c[1]);
    // sails
    const sail = (s: number, z: number, c: string) => {
      b.cyl(0.22, 0.3, 11, p.c[4], [s * 8.4, 5.4, z], { seg: 9 }).ball(0.4, p.c[1], [s * 8.4, 11.1, z], { seg: 10, g: -1 });
      for (let k = 0; k < 2; k++) {
        const w = 4.4 - k * 1.1;
        const y = 4.4 + k * 3.8;
        b.group([s * 8.4, y, z], () => {
          b.axle(0.13, w + 0.5, p.c[4], [0, 1.6, 0], { seg: 7 });
          b.slab([[-w / 2, 1.5], [w / 2, 1.5], [w / 2 + 0.2, -1.4], [0, -1.05], [-w / 2 - 0.2, -1.4]], 0.18, k ? c : p.c[2], [0, 0, 0.24], { bevel: 0 });
          if (!k) b.star(0.8, 0.36, 5, 0.12, c, [0, 0.2, 0.42]);
        }, [0, -s * 0.34, 0]);
      }
    };
    sail(-1, 4.4, p.c[0]);
    sail(1, -3, p.c[3]);
    // deck cannons, kegs and ammo
    const cannon = (s: number, z: number) => {
      curb(b, s, 6.0, z, () => {
        b.box([0.9, 0.5, 1.3], p.c[4], [0, 0.45, 0], { round: 0.08 });
        for (const e of [-1, 1]) b.axle(0.3, 0.14, p.c[1], [e * 0.52, 0.3, 0.4], { seg: 10 }).axle(0.3, 0.14, p.c[1], [e * 0.52, 0.3, -0.4], { seg: 10 });
        b.rod(0.3, 0.4, 1.9, '#46506e', [0, 0.95, -0.3], { r: [0, Math.PI, 0], seg: 12, g: -1 }).rod(0.38, 0.38, 0.2, p.c[1], [0, 0.95, -1.2], { seg: 12 });
      });
    };
    cannon(-1, -3.4);
    cannon(1, 8.4);
    barrel(b, -6.2, 8.4, p.c[5], p.c[1]);
    barrel(b, -5.9, 9.4, p.c[5], p.c[1], 0.9);
    crate(b, 6.1, 1.6, 0.95, p.c[5], p.c[4], 0.3);
    for (const [x, z] of [[6.1, -7.6], [-6.1, -9.8]]) for (const [dx, dy, dz] of [[0, 0, 0], [0.5, 0, 0.1], [0.24, 0, 0.45], [0.25, 0.4, 0.2]]) b.ball(0.27, '#39415c', [x + dx, 0.27 + dy, z + dz], { seg: 9, g: -1 });
    // clouds drifting past below the rail
    for (const [x, y, z, k] of [[-14, -4, 1, 2], [-17, 0.5, 10, 2.4], [15, -3, -6, 2.2], [18, 1, 12, 2.6]]) {
      const c = p.w2 ? '#b4a4ea' : '#ffffff';
      n.ball(k, c, [x, y, z], { seg: 10 }).ball(k * 0.8, c, [x + k, y - 0.3, z + 0.6], { seg: 10 }).ball(k * 0.7, c, [x - k * 1.05, y - 0.4, z + 0.3], { seg: 10 });
    }
  },
};

const desert: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#5a1f5c', '#96305c', '#d8484c', '#ff7a45', '#ffc061'], fog: '#ff9e62', sun: '#ffeed8', shade: '#a05f9c', shadow: '#ab6a7c',
          ground: ['#e8694a', '#d8563f', '#ff9a68'], groundY: 0, road: ['#f7d08a', '#eec079', '#b8743f'],
          c: ['#c43f46', '#ffc93c', '#fbe3b4', '#2f9c9c', '#8a3444', '#e89a5c'], glow: '#ffe27a', ambient: 'sand', ambientColors: ['#ffc061', '#ff9a68', '#fbe3b4'],
        }
      : {
          w2, sky: ['#1fa3b8', '#3fbcc4', '#7ad4c4', '#c4ecc0', '#fff0b0'], fog: '#fbeaae', sun: '#fffbe8', shade: '#a68cc4', shadow: '#c09a94',
          ground: ['#ffd98a', '#f8ca72', '#ffeab8'], groundY: 0, road: ['#f0a86a', '#e59a5b', '#b26a3c'],
          c: ['#2f8fd0', '#ffc22e', '#f7e2b0', '#e4603c', '#a8663c', '#e8b878'], glow: '#ffe27a', ambient: 'sand', ambientColors: ['#ffe9b0', '#f8ca72', '#ffffff'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    const r = p.w2 ? 170 : 70;
    const sy = p.w2 ? hz - 70 : hz - 210;
    rays(ctx, w * 0.5, sy, 1100, alpha('#fff3b8', 0.22), 20, 0.12);
    disc(ctx, w * 0.5, sy, r, p.w2 ? '#ffe08a' : '#fff6c0');
    if (p.w2) halftone(ctx, w * 0.5 - r, sy, r * 2, r, '#ffb45c', 18, 'up');
    ridge(ctx, w, hz + 4, { color: p.w2 ? '#e8694a' : '#f3cf80', min: 20, max: 70, seed: 12, step: 190, smooth: true });
    // pyramids: a lit and a shaded face
    for (const [x, k] of [[0.36, 1.1], [0.62, 1.35], [0.71, 0.7], [0.27, 0.7]]) {
      const cx = w * x;
      const bh = 128 * k;
      ctx.beginPath();
      ctx.moveTo(cx, hz - bh);
      ctx.lineTo(cx - 120 * k, hz + 6);
      ctx.lineTo(cx + 120 * k, hz + 6);
      ctx.closePath();
      ctx.fillStyle = p.w2 ? '#ffb86a' : '#ffd070';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, hz - bh);
      ctx.lineTo(cx + 34 * k, hz + 6);
      ctx.lineTo(cx + 120 * k, hz + 6);
      ctx.closePath();
      ctx.fillStyle = p.w2 ? '#c4503f' : '#e09a48';
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.moveTo(cx, hz - bh);
      ctx.lineTo(cx - 18 * k, hz - bh + 20 * k);
      ctx.lineTo(cx + 18 * k, hz - bh + 20 * k);
      ctx.fill();
    }
    ridge(ctx, w, hz + 4, { color: p.w2 ? '#d8563f' : '#ffd98a', min: 8, max: 38, seed: 19, step: 150, smooth: true });
  },
  ground: (ctx, s, p) => {
    ctx.fillStyle = p.ground[0];
    ctx.fillRect(0, 0, s, s);
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = i % 3 ? p.ground[1] : p.ground[2];
      ctx.lineWidth = i % 3 ? 12 : 7;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 16) ctx.lineTo(x, 32 + i * 64 + Math.sin((x / s) * Math.PI * 4 + i * 1.7) * 18);
      ctx.stroke();
    }
  },
  road(ctx, w, h, p) {
    tiles(ctx, w, h, 5, 14, [p.road[0], p.road[1], mix(p.road[0], '#fff6e3', 0.2)], p.road[2], 71, true, 6);
    cracks(ctx, w, h, 9, alpha(p.road[2], 0.9), 5, 15);
    // glazed borders with triangles
    for (const right of [false, true]) {
      const x = right ? w * 0.875 : w * 0.125 - 64;
      ctx.fillStyle = INK;
      ctx.fillRect(x - 5, 0, 74, h);
      ctx.fillStyle = p.c[0];
      ctx.fillRect(x, 0, 64, h);
      ctx.fillStyle = p.c[1];
      for (let y = 0; y < h; y += 80) {
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 8);
        ctx.lineTo(x + 56, y + 40);
        ctx.lineTo(x + 8, y + 72);
        ctx.fill();
      }
    }
    // sun eye medallion
    disc(ctx, w * 0.5, h * 0.3, 120, p.c[1], INK, 7);
    disc(ctx, w * 0.5, h * 0.3, 88, p.c[0], INK, 6);
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.3, 66, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    disc(ctx, w * 0.5, h * 0.3, 24, INK);
    splats(ctx, w, h, 7, 60, p.ground[0], 63);
  },
  props(b, n, p) {
    const stone = p.c[2];
    const obelisk = (x: number, z: number, h: number) => {
      b.block([2, 0.7, 2], p.c[5], [x, 0.35, z]).cyl(0.62, 0.98, h, stone, [x, h / 2 + 0.7, z], { seg: 4, r: [0, 0.785, 0] }).cone(0.62, 1.1, p.c[1], [x, h + 1.25, z], { seg: 4, r: [0, 0.785, 0], g: -1 });
      for (let i = 0; i < 4; i++) b.block([0.5, 0.5, 1.35 - i * 0.12], [p.c[0], p.c[3], p.c[1], p.c[0]][i], [x, 1.9 + i * (h / 4.6), z], { s: [2.1 - i * 0.16, 0.36, 1] });
    };
    obelisk(-8.2, -8.8, 7);
    obelisk(8.2, 3.8, 7.6);
    const cat = (s: number, z: number) => {
      curb(b, s, 9.2, z, () => {
        b.box([4.6, 1.3, 2.4], p.c[5], [0, 0.65, 0], { round: 0.1 }).box([3.4, 1.5, 1.7], stone, [-0.3, 2, 0], { round: 0.4 });
        for (const e of [-1, 1]) b.box([1.9, 0.6, 0.6], stone, [1.4, 1.6, e * 0.55], { round: 0.18 });
        b.box([1.3, 1.5, 1.4], stone, [1.2, 3.5, 0], { round: 0.36 }).box([1.0, 1.9, 1.9], p.c[0], [0.84, 3.4, 0], { round: 0.2 });
        for (const e of [-1, 1]) b.cone(0.26, 0.6, stone, [1.2, 4.4, e * 0.4], { seg: 5 }).ball(0.13, INK, [1.84, 3.7, e * 0.3], { seg: 7 });
        for (let i = 0; i < 3; i++) b.block([1.06, 0.18, 1.96], p.c[1], [0.84, 2.9 + i * 0.5, 0]);
        b.ball(0.12, p.c[3], [1.88, 3.42, 0], { seg: 6 });
      }, s * 0.5);
    };
    cat(-1, 2.4);
    cat(1, -7.4);
    if (p.w2) {
      // ribs of something enormous
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.horn([[s * 13.4, 0, -13 + i * 1.9], [s * 14.6, 3 + i * 0.4, -13 + i * 1.9], [s * 12.4, 6 + i * 0.4, -13 + i * 1.9]], 0.36, 0.1, '#fff0d6', [0, 0, 0], { seg: 6 });
      for (const [x, z, k] of [[-8, 9.8, 1.4], [8.6, 10.8, 1.1], [-12, 12, 2]]) {
        b.ball(0.9 * k, '#fff0d6', [x, 0.8 * k, z], { seg: 12 }).box([0.9 * k, 0.5 * k, 0.6 * k], '#fff0d6', [x, 0.2 * k, z + 0.5 * k], { round: 0.1 });
        for (const e of [-1, 1]) b.ball(0.24 * k, INK, [x + e * 0.34 * k, 0.86 * k, z + 0.78 * k], { seg: 8 });
      }
    } else {
      palm(b, -8.8, 10.4, 5.4, p.c[4], '#3fae5c', -0.24);
      palm(b, -11.6, 7, 6.6, p.c[4], '#3fae5c', 0.2);
      palm(b, 9.2, 10.8, 5.8, p.c[4], '#3fae5c', 0.26);
      palm(b, 11.6, -1.6, 7, p.c[4], '#3fae5c', -0.16);
      palm(b, -11.4, -13, 6, p.c[4], '#3fae5c', 0.2);
    }
    // broken colonnade, cacti, urns
    for (const [x, z, h] of [[-10.6, -3.6, 5], [-13, -6, 7.6], [11.4, 7, 6.6], [13.2, -12, 7]]) {
      b.block([1.9, 0.6, 1.9], p.c[5], [x, 0.3, z]).cyl(0.7, 0.8, h, stone, [x, h / 2 + 0.6, z], { seg: 10 });
      for (let i = 0; i < 3; i++) b.cyl(0.86, 0.86, 0.34, [p.c[0], p.c[3], p.c[1]][i], [x, 1.4 + i * (h / 3.2), z], { seg: 10 });
      b.block([2, 0.6, 2], p.c[5], [x, h + 0.9, z], { r: [0, 0.2, 0.05] });
    }
    for (const [x, z, k] of [[-6.9, 6, 1], [7, -1.6, 1.15], [6.9, 13, 0.8]]) {
      const g = p.w2 ? '#5f8f6a' : '#4fb86a';
      b.pill(0.34 * k, 1.5 * k, g, [x, 1.1 * k, z], { seg: 9 }).horn([[x, 1.0 * k, z], [x + 0.75 * k, 1.05 * k, z], [x + 0.78 * k, 1.75 * k, z]], 0.2 * k, 0.17 * k, g, [0, 0, 0], { seg: 5 }).horn([[x, 1.35 * k, z], [x - 0.66 * k, 1.4 * k, z], [x - 0.68 * k, 2.0 * k, z]], 0.18 * k, 0.15 * k, g, [0, 0, 0], { seg: 5 }).ball(0.17 * k, '#ff6f91', [x, 2.24 * k, z], { seg: 7 });
    }
    for (const [x, z] of [[-6.8, -5.4], [-6.5, -4.5], [6.8, 8]]) b.lathe([[0.001, 0], [0.3, 0], [0.52, 0.5], [0.42, 0.9], [0.22, 1.06], [0.3, 1.2], [0.001, 1.2]], p.c[3], [x, 0, z], { seg: 11 }).cyl(0.5, 0.52, 0.12, p.c[1], [x, 0.56, z], { seg: 11 });
    for (const s of [-1, 1]) n.ball(2.4, p.ground[1], [s * 13, -1.4, 3 * s], { s: [2, 1, 3], seg: 12 });
  },
};

const station: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#1a1250', '#3f1f8c', '#8a2fae', '#e84fae', '#ff9fc0'], fog: '#c45fc0', sun: '#ffeefc', shade: '#7f6ce0', shadow: '#7f78c8',
          ground: ['#2a1a6c', '#ff9fe0', '#ffffff'], groundY: -16, road: ['#9fd8f0', '#8cc8e8', '#5f94c8'],
          c: ['#ff6fc4', '#7f5fe8', '#5fe4e0', '#ffd23c', '#4a3a9c', '#e4dcff'], glow: '#7ffff0', ambient: 'stars', ambientColors: ['#ffffff', '#ff9fe0', '#7ffff0'],
        }
      : {
          w2, sky: ['#120f3c', '#1f1a62', '#352a90', '#5a3fb8', '#9a64dc'], fog: '#6a4cc4', sun: '#f4f0ff', shade: '#7a7ad8', shadow: '#7a84c4',
          ground: ['#15124a', '#8a7af0', '#ffffff'], groundY: -16, road: ['#b4c4e8', '#a2b3dc', '#6478b4'],
          c: ['#e8ecff', '#7a4fe0', '#ffb52e', '#2fc8f0', '#4a5594', '#ff5f91'], glow: '#6ff0ff', ambient: 'stars', ambientColors: ['#ffffff', '#c9b8ff', '#8ff4ff'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    stars(ctx, w, hz + 60, 210, 33);
    stars(ctx, w, hz, 40, 35, p.w2 ? '#ffd0f0' : '#ffe27a');
    if (p.w2) {
      for (const [x, y, r, c] of [[0.36, 130, 120, '#ff7fd0'], [0.44, 170, 90, '#ffb0e4'], [0.62, 110, 130, '#7f5fe8'], [0.7, 170, 80, '#5fe4e0']] as Array<[number, number, number, string]>) {
        ctx.fillStyle = alpha(c, 0.5);
        ctx.beginPath();
        ctx.arc(w * x, hz - y, r, 0, Math.PI * 2);
        ctx.fill();
        halftone(ctx, w * x - r, hz - y, r * 2, r * 0.9, alpha(c, 0.6), 18, 'down', 0.5);
      }
      disc(ctx, w * 0.53, hz - 120, 40, '#fff6e3', INK, 5);
      return;
    }
    // ringed giant
    const cx = w * 0.55;
    const cy = hz - 92;
    const r = 136;
    const ring = (a0: number, a1: number) => {
      ctx.lineWidth = 34;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.75, r * 0.4, -0.26, a0, a1);
      ctx.stroke();
      ctx.lineWidth = 24;
      ctx.strokeStyle = '#ffd98a';
      ctx.stroke();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#ff9f6b';
      ctx.stroke();
    };
    ring(Math.PI, Math.PI * 2);
    disc(ctx, cx, cy, r, '#ff8f7a', INK, 8);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-0.26);
    for (const [y, h, c] of [[-96, 34, '#ffc48a'], [-34, 26, '#ffb07a'], [18, 40, '#ffc48a'], [84, 30, '#e86f7a']] as Array<[number, number, string]>) {
      ctx.fillStyle = c;
      ctx.fillRect(-r * 1.2, y, r * 2.4, h);
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
    ctx.clip();
    halftone(ctx, cx - r, cy - 10, r * 2, r, alpha('#a8408a', 0.75), 17, 'up');
    ctx.restore();
    ring(0, Math.PI);
    disc(ctx, w * 0.34, hz - 210, 34, '#c9d4ff', INK, 5);
    disc(ctx, w * 0.336, hz - 216, 8, '#93a4e0');
    disc(ctx, w * 0.348, hz - 202, 6, '#93a4e0');
  },
  ground: (ctx, s, p) => {
    ctx.fillStyle = p.ground[0];
    ctx.fillRect(0, 0, s, s);
    stars(ctx, s, s, 130, 71, p.ground[2]);
    stars(ctx, s, s, 40, 72, p.ground[1]);
  },
  road(ctx, w, h, p) {
    if (p.w2) {
      ctx.fillStyle = p.road[0];
      ctx.fillRect(0, 0, w, h);
      splats(ctx, w, h, 16, 110, p.road[1], 81);
      cracks(ctx, w, h, 16, p.road[2], 7, 82);
      cracks(ctx, w, h, 9, '#ffffff', 5, 83);
      splats(ctx, w, h, 9, 26, p.c[0], 84);
      return;
    }
    tiles(ctx, w, h, 4, 8, [p.road[0], p.road[1], '#c4d2f0'], p.road[2], 33, false, 7);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 4; c++) {
        const x = (c * w) / 4;
        const y = (r * h) / 8;
        if ((r * 5 + c * 3) % 4 === 0) {
          ctx.fillStyle = p.road[2];
          for (let i = 0; i < 5; i++) ctx.fillRect(x + 50, y + 60 + i * 34, w / 4 - 100, 14);
        }
      }
    }
    ctx.fillStyle = INK;
    ctx.fillRect(w * 0.36 - 15, 0, 30, h);
    ctx.fillRect(w * 0.64 - 15, 0, 30, h);
    dashes(ctx, w * 0.36, h, 16, 90, 50, p.glow);
    dashes(ctx, w * 0.64, h, 16, 90, 50, p.glow);
    for (const x of [0, w - 44]) hazard(ctx, x, 0, 44, h, p.c[2], INK, 86);
  },
  props(b, n, p) {
    if (p.w2) {
      const isle = (x: number, y: number, z: number, k: number) => {
        n.cone(1.9 * k, 3.4 * k, p.c[4], [x, y - 1.7 * k, z], { r: [Math.PI, x, 0], seg: 7 }).cyl(1.9 * k, 1.95 * k, 0.6 * k, p.c[1], [x, y + 0.2 * k, z], { seg: 7, r: [0, x, 0] });
        crystal(n, x - 0.3 * k, z, 2.8 * k, p.c[2], 0.6, 0.2, y + 0.4 * k);
        crystal(n, x + 0.9 * k, z + 0.5 * k, 1.7 * k, p.c[0], 0.6, -0.4, y + 0.4 * k);
      };
      isle(-11, 1.5, -9, 1.3);
      isle(-13.4, 4.4, 2.4, 1.5);
      isle(-10, -0.6, 9.6, 1);
      isle(11.6, 3.4, -4.4, 1.5);
      isle(10.2, -0.4, 5, 1.1);
      isle(14.4, 5.4, 11.6, 1.4);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 9; i++) n.rock(1.0 + (i % 3) * 0.3, i % 2 ? p.c[4] : p.c[1], [s * (6.8 + (i % 2) * 0.4), -0.9, -13 + i * 3.1], { r: [i, i * 1.7, i] });
        for (const [z, h, t] of [[-10.4, 2.6, 0.3], [-2, 1.9, -0.2], [5.6, 2.9, 0.25], [12, 1.7, -0.3]]) crystal(b, s * 6.9, z + s * 1.4, h, z > 0 ? p.c[0] : p.c[2], 0.5, t * s);
      }
      return;
    }
    for (const s of [-1, 1]) {
      n.block([1.2, 1.6, CHUNK], p.c[4], [s * 6.9, -0.82, 0]).block([1.3, 0.24, CHUNK], p.glow, [s * 6.9, -0.7, 0], { g: 1 });
      for (let i = 0; i < 7; i++) {
        b.block([0.34, 1.3, 0.34], p.c[0], [s * 6.8, 0.65, -12 + i * 4]);
        n.block([0.12, 0.5, 3.7], p.c[3], [s * 6.8, 0.86, -10 + i * 4], { g: 0.85 });
      }
    }
    // solar wings
    const wing = (s: number, z: number, y: number) => {
      n.axle(0.26, 9, p.c[0], [s * 12, y, z], { seg: 8 });
      for (let i = 0; i < 3; i++) {
        n.block([2.5, 0.2, 5.4], '#2f4fc4', [s * (9.6 + i * 2.8), y, z], { r: [0.5, 0, 0] });
        for (let k = 0; k < 4; k++) n.block([2.5, 0.26, 0.12], '#8fb4ff', [s * (9.6 + i * 2.8), y + 0.02 - (k - 1.5) * 0.62, z + (k - 1.5) * 1.16], { r: [0.5, 0, 0] });
        n.block([0.14, 0.28, 5.5], p.c[0], [s * (9.6 + i * 2.8 - 1.32), y, z], { r: [0.5, 0, 0] });
      }
    };
    wing(-1, -7, 3.4);
    wing(1, 6.4, 4.2);
    const dish = (s: number, z: number) => {
      const x = s * 9.4;
      b.cyl(0.6, 0.9, 3.4, p.c[4], [x, 1.2, z], { seg: 10 }).box([1.4, 1.1, 1.4], p.c[0], [x, 3.1, z], { round: 0.2 });
      b.group([x, 4.4, z], () => {
        b.lathe([[0.001, 0], [1, 0.24], [1.9, 0.95], [2.0, 0.95], [1, 0.08], [0.001, -0.16]], p.c[0], [0, 0, 0], { seg: 18 }).cyl(0.06, 0.06, 1.7, p.c[4], [0, 0.9, 0], { seg: 6 }).ball(0.22, p.c[5], [0, 1.8, 0], { g: 1, seg: 8 });
      }, [0.5, 0, s * 0.75]);
    };
    dish(-1, 5);
    dish(1, -8.6);
    const module = (s: number, x: number, z: number, y: number, c: string) => {
      n.axle(1.9, 5.6, p.c[0], [s * x, y, z], { seg: 16 });
      n.axle(1.98, 0.8, c, [s * x - 1.6, y, z], { seg: 16 }).axle(1.98, 0.8, c, [s * x + 1.6, y, z], { seg: 16 });
      for (let i = 0; i < 3; i++) n.rod(0.44, 0.44, 0.3, p.glow, [s * x + (i - 1) * 1.1, y + 0.3, z + 1.86], { g: 1, seg: 12 });
    };
    module(-1, 12.4, 11.4, 2.4, p.c[2]);
    module(1, 13, -1.6, 2, p.c[1]);
    // cargo and hologram
    crate(b, -6.0, 9.4, 1, p.c[4], p.glow, 0.2);
    crate(b, 6.0, -3, 1.1, p.c[1], p.c[2], -0.3);
    crate(b, 6.0, -1.8, 0.8, p.c[4], p.glow, 0.4);
    b.cyl(0.7, 0.9, 0.5, p.c[4], [-6.1, 0.25, -2.6], { seg: 14 }).cyl(0.5, 0.5, 0.1, p.glow, [-6.1, 0.54, -2.6], { g: 1, seg: 14 });
    n.ball(0.62, '#7ff4ff', [-6.1, 1.9, -2.6], { g: 0.9, seg: 12 }).ring(0.95, 0.06, '#c8fbff', [-6.1, 1.9, -2.6], { r: [1.2, 0.2, 0], g: 1, seg: 18 });
  },
};

const doomsday: SceneSet = {
  palette: (w2) =>
    w2
      ? {
          w2, sky: ['#0e0a2c', '#1f1450', '#4a2480', '#9a4aa8', '#ffb88a'], fog: '#a45fb8', sun: '#fff6e4', shade: '#8a7ad0', shadow: '#8f84c4',
          ground: ['#1a1248', '#ffcf5c', '#ffffff'], groundY: -16, road: ['#efe8fa', '#ddd4f0', '#a898cc'],
          c: ['#fff6e3', '#ffc93c', '#7a4fd0', '#ff6f91', '#3a2a78', '#c9b8f0'], glow: '#ffdf6a', ambient: 'stars', ambientColors: ['#ffdf6a', '#ffffff', '#ffb88a'],
        }
      : {
          w2, sky: ['#3a1048', '#7a1a50', '#c42c48', '#f4553c', '#ffb04a'], fog: '#f07a48', sun: '#fff0e0', shade: '#8f68b4', shadow: '#8e70a4',
          ground: ['#4a2350', '#5c2c60', '#ff6a3c'], groundY: 0, road: ['#b8a8d0', '#a897c4', '#6f5c94'],
          c: ['#5f4a7c', '#ffc23c', '#ff3f4c', '#e4dcf0', '#3a2748', '#8f78b0'], glow: '#ff5a3c', ambient: 'ash', ambientColors: ['#ff8a5c', '#ffd23c', '#e4dcf0'],
        },
  sky(ctx, w, hz, p) {
    bandedSky(ctx, w, 0, hz, p.sky);
    const cx = w * 0.5;
    if (p.w2) {
      stars(ctx, w, hz + 40, 170, 53);
      // black hole and its disc
      const cy = hz - 116;
      rays(ctx, cx, cy, 1000, alpha('#ffb88a', 0.14), 26);
      const ring = (rx: number, ry: number, c: string, lw: number, a0: number, a1: number) => {
        ctx.lineWidth = lw;
        ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, -0.14, a0, a1);
        ctx.stroke();
      };
      for (const [a0, a1] of [[Math.PI, Math.PI * 2]] as Array<[number, number]>) {
        ring(300, 62, '#ff7f5c', 40, a0, a1);
        ring(260, 50, '#ffcf5c', 24, a0, a1);
      }
      disc(ctx, cx, cy, 116, '#ffdf8a');
      disc(ctx, cx, cy, 100, '#ff9f5c');
      disc(ctx, cx, cy, 88, '#0b0720', INK, 5);
      ring(300, 62, '#ff7f5c', 40, 0, Math.PI);
      ring(260, 50, '#ffcf5c', 24, 0, Math.PI);
      ring(216, 40, '#fff6d8', 10, 0, Math.PI);
      return;
    }
    rays(ctx, cx, hz - 120, 1100, alpha('#ffdf6a', 0.2), 20, 0.1);
    skyline(ctx, w, hz + 4, { color: '#a82a50', min: 50, max: 190, seed: 66, spires: true });
    // the reactor eye on its tower
    ctx.beginPath();
    ctx.moveTo(cx - 116, hz + 6);
    ctx.lineTo(cx - 46, hz - 116);
    ctx.lineTo(cx + 46, hz - 116);
    ctx.lineTo(cx + 116, hz + 6);
    ctx.closePath();
    ctx.fillStyle = '#4a1f4c';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    disc(ctx, cx, hz - 156, 92, '#5a2454', INK, 8);
    disc(ctx, cx, hz - 156, 68, '#ff5a3c', INK, 5);
    disc(ctx, cx, hz - 156, 48, '#ffb52e');
    disc(ctx, cx, hz - 156, 28, '#fff6d0');
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 78, hz - 200);
      ctx.quadraticCurveTo(cx + s * 170, hz - 210, cx + s * 160, hz - 320);
      ctx.quadraticCurveTo(cx + s * 122, hz - 250, cx + s * 48, hz - 236);
      ctx.closePath();
      ctx.fillStyle = '#ffc23c';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    skyline(ctx, w, hz + 4, { color: '#6a1f4c', min: 20, max: 90, seed: 67, lit: '#ffb52e' });
  },
  ground: (ctx, s, p) => {
    if (p.w2) {
      ctx.fillStyle = p.ground[0];
      ctx.fillRect(0, 0, s, s);
      stars(ctx, s, s, 110, 75, p.ground[2]);
      stars(ctx, s, s, 50, 76, p.ground[1]);
      return;
    }
    tiles(ctx, s, s, 6, 6, [p.ground[0], p.ground[1]], '#2c1438', 77, true, 8);
    cracks(ctx, s, s, 14, p.ground[2], 9, 78);
  },
  road(ctx, w, h, p) {
    if (p.w2) {
      tiles(ctx, w, h, 4, 8, [p.road[0], p.road[1], '#ffffff'], p.road[2], 87, false, 6);
      ctx.fillStyle = p.c[1];
      ctx.fillRect(w * 0.125 - 18, 0, 26, h);
      ctx.fillRect(w * 0.875 - 8, 0, 26, h);
      ctx.lineWidth = 22;
      ctx.strokeStyle = p.c[1];
      for (const y of [h * 0.25, h * 0.75]) {
        ctx.beginPath();
        ctx.arc(w * 0.5, y, 190, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w * 0.5, y, 110, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          disc(ctx, w * 0.5 + Math.cos(a) * 150, y + Math.sin(a) * 150, 15, p.c[2]);
        }
      }
      return;
    }
    // hex plating
    ctx.fillStyle = p.road[2];
    ctx.fillRect(0, 0, w, h);
    const r = w / 9.24;
    const dx = r * Math.sqrt(3);
    const rows = Math.round(h / (r * 1.5) / 2) * 2;
    const dy = h / rows;
    for (let j = -1; j <= rows; j++) {
      for (let i = -1; i < 7; i++) {
        const cx = i * dx + (((j % 2) + 2) % 2 ? dx / 2 : 0);
        const cy = j * dy;
        const k = ((j + rows) % rows) * 7 + i * 3;
        ctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const t = Math.PI / 6 + (a * Math.PI) / 3;
          ctx.lineTo(cx + Math.cos(t) * r * 0.93, cy + Math.sin(t) * (dy / 1.5) * 0.93);
        }
        ctx.closePath();
        ctx.fillStyle = k % 11 === 0 ? '#ff7a5c' : k % 3 ? p.road[0] : p.road[1];
        ctx.fill();
      }
    }
    for (const x of [0, w - 46]) hazard(ctx, x, 0, 46, h, p.c[1], INK, 84);
  },
  props(b, n, p) {
    const gold = p.c[1];
    if (p.w2) {
      for (const s of [-1, 1]) {
        n.block([1, 1.4, CHUNK], p.c[4], [s * 6.9, -0.72, 0]);
        b.block([0.7, 0.7, CHUNK], p.c[0], [s * 6.7, 0.35, 0]).block([0.9, 0.2, CHUNK], gold, [s * 6.7, 0.78, 0], { g: -1 });
        for (const z of [-10.5, -3.5, 3.5, 10.5]) {
          b.cyl(0.5, 0.62, 4.6, p.c[0], [s * 7.1, 2.3, z], { seg: 10 }).cyl(0.72, 0.72, 0.4, gold, [s * 7.1, 0.9, z], { seg: 10 }).cyl(0.74, 0.6, 0.6, gold, [s * 7.1, 4.6, z], { seg: 10 });
          n.gemstone(0.56, p.c[3], [s * 7.1, 5.9, z], { g: 0.9, s: [0.8, 1.3, 0.8] }).ring(0.84, 0.07, gold, [s * 7.1, 5.9, z], { r: [1.3, 0.3, 0], g: 0.8, seg: 18 });
        }
      }
      // armillary rings floating beside the bridge
      for (const [x, y, z, r] of [[-13, 4, -5, 3.4], [13.4, 5, 6, 3.8], [12.4, 0.6, -10, 2.2], [-12.4, 0.4, 9, 2.4]]) {
        n.ring(r, 0.2, gold, [x, y, z], { r: [0.4, 0.7, 0], seg: 30, g: -1 }).ring(r * 0.82, 0.16, p.c[0], [x, y, z], { r: [1.5, 0.3, 0], seg: 28 }).ring(r * 0.64, 0.14, gold, [x, y, z], { r: [0.8, -0.8, 0], seg: 26, g: -1 });
        n.ball(r * 0.34, p.c[3], [x, y, z], { g: 0.7, seg: 14 });
      }
      return;
    }
    const reactor = (s: number, z: number) => {
      const x = s * 11.4;
      b.cyl(2.3, 2.7, 1.2, p.c[4], [x, 0.6, z], { seg: 18 }).cyl(1.05, 1.05, 8, p.glow, [x, 5, z], { g: 1, seg: 14 }).cyl(0.6, 0.6, 8.2, '#ffe27a', [x - s * 0.55, 5, z + 0.35], { g: 1, seg: 10 });
      for (let i = 0; i < 5; i++) b.ring(1.75, 0.3, i % 2 ? gold : p.c[5], [x, 1.8 + i * 1.6, z], { r: [HALF, 0, 0], seg: 20 });
      for (let i = 0; i < 4; i++) b.block([0.34, 9, 0.34], p.c[0], [x + Math.cos(i * 1.57 + 0.78) * 2.1, 4.9, z + Math.sin(i * 1.57 + 0.78) * 2.1]);
      b.cyl(2.5, 2.2, 1, p.c[4], [x, 9.6, z], { seg: 18 }).ball(0.4, p.c[2], [x, 10.6, z], { g: 1, seg: 10 });
    };
    reactor(-1, -8);
    reactor(1, 6.4);
    const missile = (x: number, z: number, h: number) => {
      b.cyl(1.5, 1.7, 0.7, p.c[4], [x, 0.35, z], { seg: 14 }).cyl(0.78, 0.78, h, p.c[3], [x, h / 2 + 1, z], { seg: 14 }).cone(0.78, 2, p.c[2], [x, h + 2, z], { seg: 14 });
      b.cyl(0.8, 0.8, 0.5, p.c[2], [x, 2, z], { seg: 14 }).cyl(0.8, 0.8, 0.24, INK, [x, h * 0.7, z], { seg: 14 });
      for (let i = 0; i < 4; i++) b.group([x, 1.3, z], () => b.slab([[0.6, 0], [1.6, -0.4], [1.6, 0.6], [0.7, 1.7]], 0.14, p.c[2], [0, 0, 0], { bevel: 0 }), [0, i * HALF + 0.4, 0]);
      b.ball(0.24, p.glow, [x - Math.sign(x) * 0.7, h * 0.56, z + 0.3], { g: 1, seg: 8 });
    };
    missile(-9.4, 2.2, 6);
    missile(-12.6, 8.6, 8);
    missile(9.4, -3.8, 6.4);
    missile(12.4, -10.8, 8.4);
    for (const s of [-1, 1]) {
      b.block([0.6, 0.8, CHUNK], p.c[4], [s * 6.7, 0.4, 0]).block([0.2, 0.2, CHUNK], p.c[2], [s * 6.42, 0.56, 0], { g: 1 });
      for (const z of [-11, -3.4, 4.2, 11.8]) {
        b.horn([[s * 7.1, 0.4, z], [s * 7.7, 2, z], [s * 6.9, 3.4, z]], 0.36, 0.05, p.c[0], [0, 0, 0], { seg: 6 }).horn([[s * 7.0, 0.4, z + 0.8], [s * 7.3, 1.2, z + 0.8], [s * 6.8, 2.0, z + 0.8]], 0.24, 0.04, gold, [0, 0, 0], { seg: 5 });
      }
      lamp(b, s, 7.5, s * 8.4, p.c[4], p.c[2], 4.6);
    }
    // consoles
    for (const [s, z] of [[-1, 12], [1, 0.6]] as Array<[number, number]>) curb(b, s, 8.4, z, () => {
      b.box([2.2, 1.3, 1], p.c[0], [0, 0.65, 0], { round: 0.12 }).box([2, 0.9, 0.16], '#ffb52e', [0, 1.5, 0.1], { r: [-0.6, 0, 0], round: 0.05, g: 0.8 });
      for (let i = 0; i < 4; i++) b.ball(0.12, [p.c[2], '#4fe08a', gold, '#6fd4ff'][i], [-0.7 + i * 0.46, 1.0, 0.52], { g: 1, seg: 7 });
    });
  },
};

function sphereWedge(r: number, i: number, n: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(r, 3, 12, (i / n) * Math.PI * 2, (Math.PI * 2) / n);
}

export const SETS: Record<BiomeDef['headgear'], SceneSet> = {
  fedora: alley,
  visorHelmet: bank,
  gasMask: sewers,
  ninjaHood: rooftops,
  magmaHorns: foundry,
  iceCrown: iceLab,
  pirateTricorn: skyFort,
  desertCrown: desert,
  voidHood: station,
  omegaHalo: doomsday,
};
