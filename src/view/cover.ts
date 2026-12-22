/**
 * What the walls of a generated map are made of. Each of the ten kinds of place has its own blocks,
 * boulders, fences and plants, and its own stuff to fill the holes with. The colours come from the
 * sector's palette, so one design serves all ten worlds.
 */
import * as THREE from 'three';
import { rewrite, trace } from '../levels/lsystem';
import { random } from '../levels/rng';
import type { BiomeDef } from '../game/types';
import type { Palette } from './biomes';
import { Build, INK, Opt, Vec3, darken, lighten, mix } from './kit';

const HALF = Math.PI / 2;
const PAPER = '#fff6e3';

/** How the surface of a pool moves. */
export const FLOW = { ripples: 0, bubbles: 1, crust: 2, stars: 3, clouds: 4 } as const;

export interface Liquid {
  flow: number;
  deep: string;
  main: string;
  light: string;
  /** the wall of the hole, seen at the far side */
  bank: string;
}

export interface Plant {
  stem: string;
  leaf: [string, string];
  bloom: string;
  shape: 'ball' | 'gem' | 'cap' | 'none';
  /** thickness of the trunk */
  fat?: number;
  glow?: number;
}

/** Everything stands on the ground around the origin, with its front towards the squad (+Z). */
export interface Cover {
  /** something built: `w` wide, `d` deep and `h` high */
  block(b: Build, w: number, d: number, h: number, v: number): void;
  /** something that has always been there; fills one cell and touches its neighbours */
  lump(b: Build, h: number, v: number): void;
  /** hip-high and straight, `w` long */
  rail(b: Build, w: number, v: number): void;
  /** hip-high and flat, for low cover that fills an area */
  deck(b: Build, w: number, d: number, v: number): void;
  /** hip-high and round */
  stub(b: Build, v: number): void;
  plant: Plant;
  pool: Liquid;
  /** ground that slows down: main colour, dark spots, light spots */
  mud: [string, string, string];
  /** bridges: planks and beams */
  plank: [string, string];
  /** crates that can be shot to pieces */
  crate: [string, string];
  /** on the level map: walls, boulders, fences */
  chart: [string, string, string];
}

// ---------------------------------------------------------------- shared parts

const GAP = 0.05;

/** Box with a lid that sticks out a little, which catches the light and reads well from above. */
function hull(b: Build, w: number, h: number, d: number, body: string, lid: string, foot?: string, thick = 0.14) {
  b.block([w - GAP, h - thick, d - GAP], body, [0, (h - thick) / 2, 0]);
  b.block([w + 0.05, thick, d + 0.05], lid, [0, h - thick / 2, 0]);
  if (foot) b.block([w + 0.03, 0.17, d + 0.03], foot, [0, 0.085, 0]);
}

/** Evenly spaced positions along a width. */
function along(w: number, pitch: number): number[] {
  const n = Math.max(1, Math.round(w / pitch));
  return Array.from({ length: n }, (_, i) => (i + 0.5) * (w / n) - w / 2);
}

/** Round things with few corners: there can be hundreds of them on one map. */
function knob(b: Build, r: number, color: string, at: Vec3, o: Opt = {}) {
  return b.add(new THREE.SphereGeometry(r, o.seg ?? 6, 4), color, at, o);
}

function cap(b: Build, r: number, color: string, at: Vec3, o: Opt = {}) {
  return b.add(new THREE.SphereGeometry(r, o.seg ?? 7, 3, 0, Math.PI * 2, 0, HALF), color, at, o);
}

/** Cylinder whose ends nobody gets to see. */
function pipe(b: Build, top: number, bottom: number, h: number, color: string, at: Vec3, o: Opt = {}) {
  return b.add(new THREE.CylinderGeometry(top, bottom, h, o.seg ?? 7, 1, true), color, at, o);
}

function drip(b: Build, r: number, len: number, color: string, at: Vec3, g: number) {
  return b.add(new THREE.CapsuleGeometry(r, len, 2, 5), color, at, { g });
}

function drum(b: Build, x: number, z: number, r: number, h: number, color: string, band: string, y = 0, seg = 10) {
  b.cyl(r, r, h, color, [x, y + h / 2, z], { seg });
  for (const t of [0.22, 0.78]) pipe(b, r * 1.08, r * 1.08, h * 0.1, band, [x, y + h * t, z], { seg });
}

function box(b: Build, x: number, z: number, s: number, h: number, wood: string, trim: string, yaw = 0, y = 0) {
  b.group([x, y, z], () => {
    b.block([s, h, s], wood, [0, h / 2, 0]);
    b.block([s * 1.07, h * 0.15, s * 1.07], trim, [0, h * 0.09, 0]).block([s * 1.07, h * 0.15, s * 1.07], trim, [0, h * 0.91, 0]);
    b.block([s * 0.2, h * 0.98, s * 1.06], trim, [0, h * 0.5, 0]);
  }, [0, yaw, 0]);
}

/** A frame and a sunken field on top of a deck. */
function inlay(b: Build, w: number, d: number, frame: string, field: string, y = 0.42, o: Opt = {}) {
  b.block([w - 0.2, 0.04, d - 0.2], frame, [0, y, 0], o).block([w - 0.36, 0.06, d - 0.36], field, [0, y, 0]);
}

function skull(b: Build, bone: string, eyes: string, g: number) {
  b.ball(0.24, bone, [0, 0.23, 0], { seg: 8 }).block([0.26, 0.15, 0.2], bone, [0, 0.075, 0.08]);
  for (const s of [-1, 1]) knob(b, 0.075, eyes, [s * 0.09, 0.25, 0.19], { g, seg: 5 });
}

function stone(b: Build, h: number, v: number, color: string, top: string, side = lighten(color, 0.13)) {
  b.rock(0.52, color, [0, h * 0.42, 0], { s: [1, h * 1.06, 0.96], r: [0, v * 1.9, 0.12 * ((v % 3) - 1)] });
  b.rock(0.3, side, [v % 2 ? 0.26 : -0.26, 0.2, 0.2], { r: [v, v * 2, 0] });
  b.rock(0.34, top, [0, h * 0.82, 0.02], { s: [1.05, 0.42, 1], r: [0, v, 0] });
}

/** Straight cylinder between two points. */
const up = new THREE.Vector3(0, 1, 0);
function limb(b: Build, from: Vec3, to: Vec3, r0: number, r1: number, color: string, seg = 5) {
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = dir.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
  pipe(b, r1, r0, len + r0 * 0.6, color, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], { r: [e.x, e.y, e.z], seg });
}

// ---------------------------------------------------------------- things that grow

/** What the plants look like, before their leaves: forks to both sides, thinner with every fork. */
const GROWTH: Array<{ rules: Record<string, string>; rounds: number; turn: number }> = [
  { rules: { T: 'F[+!T*][-!T*]F!T*' }, rounds: 2, turn: 2 },
  { rules: { T: 'F[+!FT*]F[-!T*]!T*' }, rounds: 2, turn: 2 },
  { rules: { T: 'FF[-!FT*]F[+!T*]' }, rounds: 2, turn: 1 },
];

/** A little tree, drawn by the same L-system engine that lays out rivers and hedges. */
export function tree(b: Build, plant: Plant, v: number, h = 1.65) {
  const { rules, rounds, turn } = GROWTH[v % GROWTH.length];
  const rnd = random(v * 77 + 5);
  const fat = plant.fat ?? 0.085;
  for (let plane = 0; plane < 2; plane++) {
    const twigs = trace(rewrite('T', rules, rounds, rnd), { x: 0, y: 0, heading: 0, step: 1, turn });
    const tall = Math.max(...twigs.map((t) => t.y1));
    const k = (h * (plane ? 0.86 : 1)) / tall;
    const yaw = 0.35 + plane * 1.45 + v;
    const at = (x: number, y: number): Vec3 => [x * k * Math.cos(yaw) * 1.15, y * k, x * k * Math.sin(yaw) * 1.15];
    for (const t of twigs) {
      const r = fat * Math.pow(0.66, t.depth);
      if (!t.leaf) {
        // Both planes share one trunk.
        if (plane && t.x0 === 0 && t.x1 === 0) continue;
        limb(b, at(t.x0, t.y0), at(t.x1, t.y1), r, r * 0.85, plant.stem);
        continue;
      }
      const size = (0.3 - t.depth * 0.04) * (h / 1.65);
      const color = plant.leaf[(t.depth + plane) % 2];
      const p = at(t.x0, t.y0);
      if (plant.shape === 'ball') knob(b, size, color, p, { g: plant.glow, s: [1, 0.86, 1], r: [0, rnd() * 3, 0] });
      else if (plant.shape === 'gem') b.gemstone(size * 0.72, color, p, { s: [0.8, 1.35, 0.8], r: [0, rnd() * 3, 0.2], g: plant.glow ?? -1 });
      else if (plant.shape === 'cap') {
        cap(b, size * 1.05, color, [p[0], p[1] - size * 0.2, p[2]], { s: [1, 0.72, 1], seg: 8 });
        if (t.depth < 2) b.gemstone(size * 0.26, plant.bloom, [p[0] + size * 0.3, p[1] + size * 0.32, p[2] + size * 0.45]);
      } else knob(b, r * 1.9, t.depth > 1 ? plant.bloom : plant.stem, p);
    }
  }
}

/** Clipped greenery as a wall. */
export function hedge(b: Build, plant: Plant, w: number, d: number, h: number, v: number) {
  const [dark, light] = plant.leaf;
  const g = plant.glow ? plant.glow * 0.3 : 0;
  b.block([w - 0.04, h * 0.84, d - 0.04], dark, [0, h * 0.42, 0], { g });
  const rnd = random(v * 31 + Math.round(w * 40 + d * 7));
  for (const x of along(w, 0.42)) {
    for (const z of along(d, 0.5)) cap(b, 0.28, rnd() < 0.55 ? light : mix(dark, light, 0.4), [x + (rnd() - 0.5) * 0.1, h * 0.76 + rnd() * 0.08, z + (rnd() - 0.5) * 0.1], { seg: 6, s: [1, 0.86, 1], g });
    knob(b, 0.2, light, [x + (rnd() - 0.5) * 0.12, h * (0.25 + rnd() * 0.35), d / 2 - 0.04], { s: [1, 1, 0.5], g });
  }
  if (plant.shape === 'cap') return;
  for (let i = 0; i < Math.ceil(w * 1.7); i++) b.gemstone(0.085, plant.bloom, [(rnd() - 0.5) * (w - 0.2), h * (0.35 + rnd() * 0.45), d / 2 + 0.06], { g: plant.glow ? 1 : 0 });
}

/** Tuft that leaves a view over it. */
function shrub(b: Build, plant: Plant, v: number) {
  const [dark, light] = plant.leaf;
  const g = plant.glow ? plant.glow * 0.3 : 0;
  cap(b, 0.38, dark, [0, 0, 0], { seg: 8, s: [1.05, 1.15, 1.05], g });
  knob(b, 0.2, light, [v % 2 ? 0.16 : -0.16, 0.3, 0.08], { g });
  knob(b, 0.16, light, [v % 2 ? -0.18 : 0.18, 0.24, 0.16], { g });
  for (const [x, y, z] of [[0.05, 0.43, 0.2], [-0.2, 0.32, 0.28]]) b.gemstone(0.08, plant.bloom, [x, y, z], { g: plant.glow ? 1 : 0 });
}

// ---------------------------------------------------------------- the ten kinds of place

type Maker = (p: Palette) => Cover;

const alley: Maker = (p) => {
  const [red, teal, gold, violet, cream, navy] = p.c;
  const green = p.w2 ? '#3f8f7f' : '#2fa06a';
  return {
    block(b, w, d, h, v) {
      if (p.w2) {
        // shipping containers
        const col = p.c[v % 4];
        b.block([w - GAP, h, d - GAP], col, [0, h / 2, 0]);
        for (const x of along(w - 0.16, 0.27)) b.block([0.1, h - 0.26, 0.08], darken(col, 0.24), [x, h / 2 - 0.02, d / 2 - 0.03]);
        b.block([w, 0.13, d], darken(col, 0.34), [0, h - 0.03, 0]).block([w, 0.13, d], darken(col, 0.34), [0, 0.065, 0]);
        if (w > 1) b.block([0.52, 0.34, 0.12], PAPER, [w * 0.18, h * 0.56, d / 2]);
        return;
      }
      if (v % 3 === 1 && w > 1) {
        // market stall
        b.block([w - 0.1, 0.62, d - 0.12], teal, [0, 0.31, 0]).block([w, 0.09, d], cream, [0, 0.65, 0]);
        for (const s of [-1, 1]) b.block([0.09, h, 0.09], navy, [s * (w / 2 - 0.08), h / 2, -d / 2 + 0.12]);
        const stripes = along(w + 0.1, 0.3);
        stripes.forEach((x, i) => b.block([(w + 0.1) / stripes.length, 0.09, d + 0.16], i % 2 ? red : PAPER, [x, h - 0.06, 0.02], { r: [0.2, 0, 0] }));
        along(w - 0.3, 0.36).forEach((x, i) => knob(b, 0.14, [red, gold, green][i % 3], [x, 0.76, d / 2 - 0.2]));
        return;
      }
      if (v % 3 === 2 && d < 1) {
        // dumpster
        b.block([w - 0.06, h * 0.72, d - 0.08], green, [0, h * 0.4, 0]).block([w + 0.04, 0.12, d + 0.06], darken(green, 0.3), [0, h * 0.78, 0]);
        b.block([w - 0.04, 0.1, d], darken(green, 0.18), [0, h * 0.9, -0.03], { r: [0.13, 0, 0] });
        for (const x of along(w, 0.6)) b.block([0.11, h * 0.62, 0.1], darken(green, 0.24), [x, h * 0.4, d / 2 - 0.03]);
        knob(b, 0.19, INK, [w * 0.2, h + 0.02, 0]);
        knob(b, 0.16, gold, [-w * 0.18, h, 0.04]);
        return;
      }
      // brick wall
      const wall = [red, violet][Math.floor(v / 3) % 2];
      hull(b, w, h, d, wall, cream, darken(wall, 0.28));
      for (let r = 0; r < 3; r++) along(w - 0.06, 0.37).forEach((x, i) => (i + r + v) % 2 && b.block([0.27, 0.13, 0.08], lighten(wall, 0.2), [x, 0.34 + r * 0.26, d / 2 - 0.02]));
    },
    lump(b, h, v) {
      // broken concrete
      const grey = p.w2 ? '#8fa3c8' : '#b9b0d8';
      b.block([0.78, h * 0.62, 0.7], grey, [0, h * 0.3, 0], { r: [0.06, v * 0.7, 0.08 * ((v % 3) - 1)] });
      b.block([0.66, h * 0.4, 0.5], lighten(grey, 0.2), [0.06, h * 0.68, -0.03], { r: [0.24, v * 1.3, 0.3 - (v % 2) * 0.6] });
      b.block([0.34, 0.3, 0.34], darken(grey, 0.16), [v % 2 ? 0.28 : -0.28, 0.16, 0.3], { r: [0.3, v, 0.2] });
      for (const s of [-1, 1]) b.cyl(0.035, 0.035, 0.5, red, [s * 0.14, h * 0.98, 0], { seg: 5, r: [0.2 * s, 0, 0.3 * s] });
    },
    rail(b, w, v) {
      if (v % 2) {
        // jersey barrier
        b.slab([[-0.22, 0], [0.22, 0], [0.12, 0.2], [0.09, 0.5], [-0.09, 0.5], [-0.12, 0.2]], w - 0.04, cream, [0, 0, 0], { r: [0, HALF, 0], bevel: 0 });
        for (const x of along(w, 0.36)) b.block([0.16, 0.14, 0.32], red, [x, 0.36, 0]);
      } else {
        for (const x of along(w, 0.72)) b.block([0.1, 0.5, 0.36], navy, [x, 0.25, 0]);
        const n = Math.round(w / 0.25);
        for (let i = 0; i < n; i++) b.block([w / n, 0.22, 0.12], i % 2 ? red : PAPER, [(i + 0.5) * (w / n) - w / 2, 0.4, 0.04]);
      }
    },
    deck(b, w, d, v) {
      // raised flower bed
      hull(b, w, 0.4, d, p.w2 ? teal : red, cream, undefined, 0.1);
      b.block([w - 0.22, 0.1, d - 0.22], green, [0, 0.4, 0]);
      const rnd = random(v * 17 + Math.round(w * 9 + d * 4));
      for (const x of along(w - 0.2, 0.5)) {
        for (const z of along(d - 0.2, 0.55)) {
          const at: Vec3 = [x + (rnd() - 0.5) * 0.16, 0.42, z + (rnd() - 0.5) * 0.16];
          cap(b, 0.17, lighten(green, 0.14), at, { seg: 6 });
          if (rnd() < 0.7) b.gemstone(0.075, rnd() < 0.5 ? gold : PAPER, [at[0], 0.6, at[2] + 0.03]);
        }
      }
    },
    stub(b, v) {
      if (v % 2) {
        for (const y of [0.13, 0.36]) b.add(new THREE.TorusGeometry(0.25, 0.13, 5, 9), y > 0.2 ? '#3a3050' : INK, [y * 0.1, y, 0], { r: [HALF, 0, 0] });
      } else {
        b.cone(0.22, 0.56, '#ff7a2f', [0, 0.3, 0], { seg: 9 }).block([0.5, 0.07, 0.5], '#ff7a2f', [0, 0.04, 0]).cyl(0.11, 0.15, 0.13, PAPER, [0, 0.34, 0], { seg: 9 });
      }
    },
    plant: { stem: '#7a4f3c', leaf: p.w2 ? ['#2f8f7a', '#5fc49a'] : ['#3fae5a', '#7fe08a'], bloom: '#ff7fb0', shape: 'ball' },
    pool: { flow: FLOW.ripples, deep: '#2f7fd0', main: '#4fb4ec', light: '#d4f4ff', bank: darken(p.road[1], 0.4) },
    mud: p.w2 ? ['#7a5a6c', '#5f4660', '#a88a94'] : ['#8a74b4', '#6f5b9c', '#b8a4d8'],
    plank: ['#d99a5c', '#8a5a34'],
    crate: ['#d99a55', '#8a5a34'],
    chart: [red, p.w2 ? '#8fa3c8' : '#b9b0d8', cream],
  };
};

const bank: Maker = (p) => {
  const [marble, gold, mint, blue, sand, navy] = p.c;
  const cash = p.w2 ? '#3fae7a' : '#5fc47f';
  return {
    block(b, w, d, h, v) {
      if (v % 3 === 1 && w > 1) {
        // vault
        const body = p.w2 ? '#e0a02c' : navy;
        b.box([w - 0.04, h, d - 0.04], body, [0, h / 2, 0], { round: 0.1, seg: 1 });
        b.rod(h * 0.38, h * 0.38, 0.12, p.w2 ? navy : '#b7c6e6', [0, h * 0.5, d / 2], { seg: 12, g: -1 });
        b.rod(h * 0.13, h * 0.13, 0.1, gold, [0, h * 0.5, d / 2 + 0.09], { seg: 8 });
        for (let i = 0; i < 3; i++) b.block([h * 0.56, 0.07, 0.07], gold, [0, h * 0.5, d / 2 + 0.09], { r: [0, 0, 0.3 + (i * Math.PI) / 3] });
        return;
      }
      if (v % 3 === 2) {
        // pallets of cash
        b.block([w, 0.14, d], '#a56c3c', [0, 0.07, 0]);
        for (const x of along(w, 0.38)) {
          const tall = h - 0.2 - ((Math.round(x * 10) + v) & 1) * 0.16;
          b.block([0.33, tall, d - 0.12], cash, [x, 0.14 + tall / 2, 0]);
          b.block([0.14, tall + 0.03, d - 0.08], PAPER, [x, 0.15 + tall / 2, 0]);
        }
        return;
      }
      hull(b, w, h, d, marble, gold, gold);
      for (const x of along(w, 0.75)) {
        b.block([0.44, h * 0.46, 0.08], mint, [x, h * 0.48, d / 2 - 0.02]);
        b.gemstone(0.11, gold, [x, h * 0.48, d / 2 + 0.04], { s: [1, 1.3, 0.5], g: -1 });
      }
    },
    lump(b, h, v) {
      // heaps of coins
      b.lathe([[0.16, h * 0.95], [0.36, h * 0.52], [0.54, 0]], gold, [0, 0, 0], { seg: 8 });
      const rnd = random(v * 13 + 3);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.2 + v;
        const t = i === 5 ? 0.95 : 0.15 + i * 0.15;
        b.cyl(0.14, 0.14, 0.055, i % 2 ? lighten(gold, 0.35) : darken(gold, 0.16), [Math.cos(a) * (0.5 - t * 0.42), h * t, Math.sin(a) * (0.5 - t * 0.42)], { seg: 7, r: [0.3 + rnd() * 1.2, 0, rnd() * 1.2], g: -1 });
      }
      b.gemstone(0.13, ['#ff5f7a', '#4fc8ff', '#b48bff'][v % 3], [0.1, h * 0.86, 0.14], { g: -1 });
    },
    rail(b, w, v) {
      if (v % 2) {
        // bars of gold
        for (const x of along(w, 0.5)) for (const [z, y] of [[-0.14, 0], [0.14, 0], [0, 0.22]]) b.slab([[-0.22, 0], [0.22, 0], [0.16, 0.2], [-0.16, 0.2]], 0.26, y ? lighten(gold, 0.2) : gold, [x, y, z], { bevel: 0, g: -1 });
        return;
      }
      const posts = [-w / 2 + 0.1, ...(w > 2 ? [0] : []), w / 2 - 0.1];
      for (const x of posts) {
        pipe(b, 0.05, 0.05, 0.6, gold, [x, 0.3, 0], { seg: 6, g: -1 });
        knob(b, 0.11, gold, [x, 0.63, 0], { g: -1 });
        cap(b, 0.19, gold, [x, 0, 0], { s: [1, 0.5, 1] });
      }
      for (let i = 0; i + 1 < posts.length; i++) {
        const mid = (posts[i] + posts[i + 1]) / 2;
        const rope = p.w2 ? '#1fa88a' : '#e4465a';
        for (const y of [0.52, 0.3]) for (const k of [i, i + 1]) limb(b, [posts[k], y, 0], [mid, y - 0.13, 0], 0.06, 0.06, rope);
      }
    },
    deck(b, w, d) {
      // podium with a carpet
      hull(b, w, 0.42, d, marble, gold, undefined, 0.1);
      inlay(b, w, d, darken(gold, 0.2), p.w2 ? '#1fa88a' : '#e4465a');
      for (const x of along(w, 0.38)) b.block([0.1, 0.22, 0.05], sand, [x, 0.17, d / 2 - 0.02]);
    },
    stub(b, v) {
      b.ball(0.31, '#e2b878', [0, 0.24, 0], { s: [1, 0.86, 1], seg: 8 }).cone(0.16, 0.26, '#e2b878', [0, 0.55, 0], { seg: 7 });
      pipe(b, 0.14, 0.14, 0.07, '#e4465a', [0, 0.48, 0]);
      b.rod(0.13, 0.13, 0.06, gold, [0, 0.26, 0.29], { seg: 8, g: -1 });
      if (v % 2) b.cyl(0.12, 0.12, 0.05, gold, [0.3, 0.04, 0.24], { seg: 9, g: -1 });
    },
    plant: { stem: '#8a5a3c', leaf: p.w2 ? ['#2f8f6a', '#5fc48f'] : ['#3fae7a', '#7fe0a8'], bloom: gold, shape: 'ball' },
    pool: { flow: FLOW.ripples, deep: '#1f8fae', main: '#4fc8d8', light: '#e4fff8', bank: gold },
    mud: p.w2 ? ['#c98f2c', '#a87420', '#ffdf7a'] : ['#e8b84a', '#cf9a30', '#ffe9a0'],
    plank: [sand, gold],
    crate: p.w2 ? ['#8a6fb0', gold] : ['#d99a55', blue],
    chart: [p.w2 ? '#e0a02c' : marble, gold, lighten(gold, 0.35)],
  };
};

const sewers: Maker = (p) => {
  const [stoneC, stoneD, orange, teal, lilac, deep] = p.c;
  const slime = p.glow;
  const drips = (b: Build, w: number, d: number, h: number, v: number) => {
    for (const [i, x] of along(w - 0.1, 0.34).entries()) {
      const len = 0.18 + ((i * 7 + v * 3) % 5) * 0.09;
      drip(b, 0.075, len, slime, [x, h - len / 2 - 0.02, d / 2], 0.45);
    }
    b.block([w - 0.04, 0.12, d - 0.02], slime, [0, h + 0.02, 0], { g: 0.45 });
  };
  return {
    block(b, w, d, h, v) {
      if (p.w2) {
        if (v % 2) {
          // tanks
          for (const x of along(w, 0.75)) for (const z of along(d, 0.75)) {
            pipe(b, 0.32, 0.32, h * 0.86, '#d6ff6a', [x, h * 0.43, z], { seg: 9, g: 0.5 });
            for (const y of [0.1, 0.5, 0.88]) b.cyl(0.36, 0.36, 0.12, y === 0.88 ? orange : lilac, [x, h * y, z], { seg: 9 });
            cap(b, 0.34, orange, [x, h * 0.9, z], { s: [1, 0.4, 1], seg: 9 });
          }
          return;
        }
        hull(b, w, h, d, [teal, stoneC][v % 4 ? 1 : 0], '#e8e4d0', deep);
        const n = Math.max(3, Math.round(w / 0.22));
        for (let i = 0; i < n; i++) if (i % 2) b.block([w / n, 0.2, 0.08], INK, [(i + 0.5) * (w / n) - w / 2, h * 0.34, d / 2 - 0.01]);
        return;
      }
      if (v % 3 === 1) {
        // bundle of pipes
        for (const x of along(w, 0.38)) for (const z of along(d, 0.56)) {
          const tall = h - ((Math.abs(Math.round((x + z) * 10) + v) % 3) + 1) * 0.1;
          pipe(b, 0.18, 0.18, tall, teal, [x, tall / 2, z]);
          b.cyl(0.215, 0.215, 0.13, lighten(teal, 0.25), [x, tall - 0.06, z], { seg: 7 }).cyl(0.13, 0.13, 0.02, INK, [x, tall + 0.01, z], { seg: 6 });
        }
        return;
      }
      hull(b, w, h, d, lilac, lighten(lilac, 0.35), stoneD);
      for (let r = 0; r < 3; r++) along(w - 0.06, 0.37).forEach((x, i) => (i + r + v) % 2 && b.block([0.27, 0.13, 0.08], stoneC, [x, 0.32 + r * 0.26, d / 2 - 0.02]));
      if (v % 2) drips(b, w, d, h, v);
    },
    lump(b, h, v) {
      // stones that something has been growing on
      const rock = p.w2 ? '#a89c78' : '#8f7fd0';
      b.rock(0.52, rock, [0, h * 0.4, 0], { s: [1, h * 1.02, 0.96], r: [0, v * 1.7, 0] });
      cap(b, 0.47, slime, [0, h * 0.58, 0], { s: [1, h * 0.75, 1], seg: 8, g: 0.4 });
      drip(b, 0.085, 0.26, slime, [0.2, h * 0.52, 0.38], 0.4);
      b.gemstone(0.1, lighten(slime, 0.5), [v % 2 ? 0.18 : -0.18, h * 0.93, 0.14], { g: 0.6 });
    },
    rail(b, w, v) {
      const col = v % 2 ? orange : teal;
      b.axle(0.2, w - 0.1, col, [0, 0.24, 0], { seg: 9 });
      for (const s of [-1, 1]) b.axle(0.25, 0.13, darken(col, 0.28), [s * (w / 2 - 0.1), 0.24, 0], { seg: 9 });
      if (w > 1) b.axle(0.25, 0.12, darken(col, 0.28), [0, 0.24, 0], { seg: 9 }).cyl(0.05, 0.05, 0.2, deep, [w * 0.24, 0.48, 0], { seg: 5 }).cyl(0.16, 0.16, 0.06, '#f0372e', [w * 0.24, 0.58, 0], { seg: 8 });
    },
    deck(b, w, d) {
      // grating with something moving underneath
      hull(b, w, 0.4, d, stoneD, stoneC, undefined, 0.12);
      b.block([w - 0.26, 0.03, d - 0.26], slime, [0, 0.405, 0], { g: 0.5 });
      for (const x of along(w - 0.24, 0.25)) b.block([0.09, 0.07, d - 0.2], deep, [x, 0.42, 0]);
      b.block([w - 0.2, 0.08, 0.09], deep, [0, 0.425, 0]);
    },
    stub(b, v) {
      const hat = v % 2 ? '#ff5fa0' : orange;
      pipe(b, 0.1, 0.14, 0.34, '#fff3d6', [0, 0.17, 0]);
      cap(b, 0.32, hat, [0, 0.27, 0], { s: [1, 0.72, 1], seg: 9 });
      b.gemstone(0.07, '#fff3d6', [0.12, 0.47, 0.12]).gemstone(0.06, '#fff3d6', [-0.14, 0.42, 0.18]);
      pipe(b, 0.06, 0.08, 0.2, '#fff3d6', [0.27, 0.1, 0.16]);
      cap(b, 0.17, hat, [0.27, 0.17, 0.16], { s: [1, 0.7, 1] });
    },
    plant: { stem: '#fff3d6', leaf: p.w2 ? ['#ef6a3a', '#f5b92e'] : ['#e84f98', '#ff8ac0'], bloom: '#fff3d6', shape: 'cap', fat: 0.1 },
    pool: { flow: FLOW.bubbles, deep: darken(p.ground[0], 0.25), main: p.ground[0], light: p.ground[2], bank: p.w2 ? '#8a7a4a' : '#5a3f8c' },
    mud: p.w2 ? ['#b4b24a', '#8f9438', '#dce87a'] : ['#7f9a5c', '#64804a', '#b4d880'],
    plank: p.w2 ? ['#f5b92e', INK] : ['#c9a8f0', '#6d4aa8'],
    crate: p.w2 ? ['#e8c25a', '#8a5a34'] : ['#d99a55', '#6d4a3c'],
    chart: [p.w2 ? teal : lilac, slime, p.w2 ? orange : teal],
  };
};

const rooftops: Maker = (p) => {
  const [violet, pink, cyan, yellow, slate, pale] = p.c;
  return {
    block(b, w, d, h, v) {
      if (v % 3 === 1) {
        // air conditioning
        b.box([w - 0.05, h * 0.86, d - 0.05], pale, [0, h * 0.43, 0], { round: 0.07, seg: 1 });
        for (const x of along(w, 0.75)) {
          b.rod(0.27, 0.27, 0.07, slate, [x, h * 0.44, d / 2], { seg: 12 });
          for (let i = 0; i < 3; i++) b.block([0.46, 0.08, 0.08], pale, [x, h * 0.44, d / 2 + 0.03], { r: [0, 0, 0.35 + v + (i * Math.PI) / 3] });
          b.cyl(0.26, 0.26, 0.12, INK, [x, h * 0.88, 0], { seg: 11 }).cyl(0.31, 0.31, 0.07, violet, [x, h * 0.86, 0], { seg: 11 });
        }
        return;
      }
      if (v % 3 === 2 && w > 1) {
        // neon sign
        const body = p.w2 ? slate : '#2c2272';
        b.block([w - 0.06, h, d * 0.62], body, [0, h / 2, 0]);
        const lit = v % 2 ? pink : cyan;
        for (const s of [-1, 1]) b.block([w - 0.14, 0.07, 0.08], lit, [0, h * 0.52 + s * h * 0.36, d * 0.31], { g: 1 }).block([0.07, h * 0.72, 0.08], lit, [s * (w / 2 - 0.1), h * 0.52, d * 0.31], { g: 1 });
        b.star(0.26, 0.12, 5, 0.08, yellow, [-w * 0.2, h * 0.52, d * 0.33], { g: 1 });
        for (const y of [0.13, -0.13]) b.block([w * 0.3, 0.09, 0.08], y > 0 ? pink : cyan, [w * 0.16, h * 0.52 + y, d * 0.33], { g: 1 });
        return;
      }
      hull(b, w, h, d, violet, pale, slate);
      b.block([w - 0.12, 0.08, 0.08], cyan, [0, h * 0.7, d / 2 - 0.01], { g: 1 });
      for (const x of along(w, 0.38)) b.block([0.22, 0.24, 0.08], (Math.round(x * 10) + v) % 3 ? darken(violet, 0.3) : yellow, [x, h * 0.4, d / 2 - 0.01], { g: (Math.round(x * 10) + v) % 3 ? 0 : 0.9 });
    },
    lump(b, h, v) {
      if (p.w2) {
        // shards of glass
        b.cone(0.46, h * 1.1, violet, [0, h * 0.55, 0], { seg: 4, r: [0, v, 0.06] }).cone(0.3, h * 0.72, pink, [v % 2 ? 0.24 : -0.24, h * 0.36, 0.18], { seg: 4, r: [0.12, v * 2, 0.2] });
        b.cyl(0.24, 0.29, 0.07, cyan, [0, h * 0.5, 0], { seg: 4, r: [0, v, 0.06], g: 1 });
        return;
      }
      // whatever the tenants keep under a tarpaulin
      const cloth = [pink, violet, '#2f8fd8'][v % 3];
      b.add(new THREE.ConeGeometry(0.6, h * 1.12, 7), cloth, [0, h * 0.52, 0], { s: [0.96, 1, 0.92], r: [0, v, 0.05 * ((v % 3) - 1)] });
      b.rock(0.34, lighten(cloth, 0.16), [v % 2 ? 0.16 : -0.16, h * 0.48, 0.14], { s: [1, 1.2, 0.8], r: [v, v, 0] });
      b.ring(0.42, 0.035, yellow, [0, h * 0.3, 0], { r: [HALF, 0, 0], seg: 9 });
    },
    rail(b, w, v) {
      if (v % 2) {
        b.block([w - 0.05, 0.36, 0.36], violet, [0, 0.18, 0]).block([w, 0.1, 0.44], pale, [0, 0.4, 0]).block([w - 0.1, 0.07, 0.05], pink, [0, 0.22, 0.19], { g: 1 });
        return;
      }
      for (const x of along(w, 0.75)) b.block([0.09, 0.56, 0.09], slate, [x, 0.28, 0]);
      b.block([w, 0.09, 0.1], cyan, [0, 0.55, 0], { g: 1 }).block([w, 0.09, 0.1], pink, [0, 0.31, 0], { g: 1 });
    },
    deck(b, w, d) {
      // solar panels
      b.block([w - 0.12, 0.16, d - 0.1], slate, [0, 0.08, 0]);
      const cell = p.w2 ? '#3a2a86' : '#2b3fae';
      for (const z of along(d, 0.75)) {
        b.group([0, 0.32, z], () => {
          b.block([w - 0.02, 0.05, 0.7], pale, [0, 0, 0]).block([w - 0.12, 0.05, 0.6], cell, [0, 0.02, 0]);
          for (const x of along(w - 0.12, 0.31).slice(1)) b.block([0.035, 0.05, 0.6], cyan, [x - (w - 0.12) / along(w - 0.12, 0.31).length / 2, 0.03, 0]);
          b.block([w - 0.12, 0.05, 0.035], cyan, [0, 0.03, 0]);
        }, [0.36, 0, 0]);
      }
    },
    stub(b, v) {
      if (v % 2) b.cyl(0.2, 0.24, 0.32, pale, [0, 0.16, 0], { seg: 9 }).cone(0.33, 0.2, violet, [0, 0.42, 0], { seg: 9 });
      else b.box([0.52, 0.4, 0.46], slate, [0, 0.2, 0], { round: 0.07, seg: 1 }).block([0.36, 0.07, 0.06], cyan, [0, 0.26, 0.23], { g: 1 });
    },
    plant: p.w2
      ? { stem: slate, leaf: [pink, cyan], bloom: yellow, shape: 'gem', glow: 0.8 }
      : { stem: '#6a4058', leaf: ['#ff7fb8', '#ffb4d8'], bloom: '#fff0f8', shape: 'ball' },
    pool: p.w2
      ? { flow: FLOW.stars, deep: '#1c0a48', main: '#3a1a78', light: cyan, bank: pink }
      : { flow: FLOW.ripples, deep: '#2468c8', main: '#3fa4ec', light: '#c4f4ff', bank: '#5a68b8' },
    mud: p.w2 ? ['#e87ac8', '#c95fb0', '#ffc4ec'] : ['#7484cc', '#5f6eb4', '#a4b4f0'],
    plank: p.w2 ? [pale, violet] : ['#d99a5c', '#8a5a34'],
    crate: p.w2 ? [violet, cyan] : ['#d9905c', '#6a3f5c'],
    chart: [violet, pink, cyan],
  };
};

const foundry: Maker = (p) => {
  const [iron, rust, amber, steel, coal, pale] = p.c;
  const metal = p.w2 ? '#7a6488' : steel;
  return {
    block(b, w, d, h, v) {
      if (v % 3 === 1) {
        // furnace
        hull(b, w, h, d, iron, coal, coal);
        for (const x of along(w, 0.75)) {
          b.block([0.5, h * 0.46, 0.08], coal, [x, h * 0.44, d / 2 - 0.01]).block([0.38, h * 0.34, 0.1], amber, [x, h * 0.42, d / 2], { g: 1 });
          for (const s of [-1, 0, 1]) b.block([0.05, h * 0.4, 0.06], coal, [x + s * 0.12, h * 0.43, d / 2 + 0.05]);
          b.cyl(0.14, 0.17, 0.3, rust, [x, h + 0.1, -d * 0.15], { seg: 8 });
        }
        return;
      }
      if (v % 3 === 2) {
        // stacked ingots, still warm
        const rows = 3;
        for (let r = 0; r < rows; r++) for (const x of along(w, 0.38)) b.slab([[-0.18, 0], [0.18, 0], [0.14, h / rows - 0.03], [-0.14, h / rows - 0.03]], d - 0.1 - r * 0.06, r === rows - 1 ? lighten(amber, 0.3) : r ? amber : '#ff7a2f', [x, (r * h) / rows, 0], { bevel: 0, g: 0.55 });
        return;
      }
      hull(b, w, h, d, metal, lighten(metal, 0.3), coal);
      const n = Math.max(4, Math.round(w / 0.2));
      for (let i = 0; i < n; i++) b.block([w / n, 0.2, 0.07], i % 2 ? INK : amber, [(i + 0.5) * (w / n) - w / 2, h * 0.36, d / 2 - 0.01]);
      for (const x of along(w, 0.38)) b.block([0.08, 0.08, 0.05], pale, [x, h * 0.66, d / 2 - 0.01]);
    },
    lump(b, h, v) {
      // cooled lava with fire inside
      const crust = p.w2 ? '#4a3850' : '#7a4a50';
      b.rock(0.5, p.glow, [0, h * 0.4, 0], { s: [0.94, h, 0.92], r: [0, v, 0], g: 0.9 });
      const rnd = random(v * 9 + 2);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + v;
        b.rock(0.27, i % 2 ? crust : lighten(crust, 0.14), [Math.cos(a) * 0.3, h * (0.16 + (i % 3) * 0.26), Math.sin(a) * 0.3], { r: [rnd() * 3, a, 0], s: [1, 1.15, 0.9] });
      }
      b.rock(0.3, lighten(crust, 0.2), [0, h * 0.88, 0], { s: [1, 0.7, 1], r: [0, v, 0] });
    },
    rail(b, w, v) {
      if (v % 2) {
        b.axle(0.19, w - 0.1, metal, [0, 0.24, 0], { seg: 9 });
        for (const x of [-w / 2 + 0.1, 0, w / 2 - 0.1]) b.axle(0.24, 0.12, coal, [x, 0.24, 0], { seg: 9 });
        return;
      }
      b.block([w - 0.04, 0.2, 0.42], coal, [0, 0.1, 0]);
      const n = Math.max(3, Math.round(w / 0.25));
      for (let i = 0; i < n; i++) b.block([w / n, 0.24, 0.26], i % 2 ? INK : amber, [(i + 0.5) * (w / n) - w / 2, 0.32, 0]);
    },
    deck(b, w, d) {
      // steel plates, still warm
      hull(b, w, 0.42, d, coal, metal, undefined, 0.14);
      inlay(b, w, d, amber, darken(metal, 0.2), 0.42, { g: 1 });
      const n = Math.max(3, Math.round(w / 0.25));
      for (let i = 0; i < n; i++) b.block([w / n, 0.16, 0.06], i % 2 ? INK : amber, [(i + 0.5) * (w / n) - w / 2, 0.17, d / 2 - 0.01]);
    },
    stub(b, v) {
      if (v % 2) b.axle(0.3, 0.2, amber, [0, 0.26, 0], { seg: 10 }).axle(0.13, 0.24, coal, [0, 0.26, 0], { seg: 8 }).block([0.18, 0.7, 0.16], amber, [0, 0.26, 0]).block([0.18, 0.16, 0.7], amber, [0, 0.26, 0]);
      else b.rock(0.34, iron, [0, 0.18, 0], { r: [v, v, 0] }).rock(0.2, p.glow, [0.12, 0.28, 0.14], { r: [v, 1, 0], g: 0.9 });
    },
    plant: { stem: coal, leaf: ['#ff7a2f', '#ffc23c'], bloom: '#fff0a0', shape: 'ball', glow: 0.75 },
    pool: { flow: FLOW.crust, deep: '#d8301c', main: p.ground[0], light: '#ffe27a', bank: coal },
    mud: p.w2 ? ['#6a5270', '#4f3a58', '#ff7a4c'] : ['#a8785c', '#8a5a48', '#ffb46a'],
    plank: [metal, coal],
    crate: p.w2 ? ['#9a6a58', '#3a2430'] : ['#c98a4b', '#6d3f34'],
    chart: [metal, p.glow, amber],
  };
};

const iceLab: Maker = (p) => {
  const [blue, white, navy, warm, ice, sun] = p.c;
  const snow = '#ffffff';
  const drift = (b: Build, w: number, d: number, h: number) => {
    b.box([w + 0.06, 0.2, d + 0.06], snow, [0, h, 0], { round: 0.09, seg: 1 });
    knob(b, 0.14, snow, [-w * 0.28, h - 0.1, d / 2]);
  };
  return {
    block(b, w, d, h, v) {
      if (v % 3 === 1) {
        // cold storage
        b.box([w - 0.05, h - 0.06, d - 0.05], p.w2 ? blue : navy, [0, h / 2 - 0.03, 0], { round: 0.09, seg: 1 });
        along(w, 0.75).forEach((x, i) => {
          b.block([0.5, h * 0.56, 0.08], p.glow, [x, h * 0.46, d / 2 - 0.01], { g: 0.7 });
          drip(b, 0.1, 0.24, [warm, sun, navy][(v + i) % 3], [x, h * 0.44, d / 2 + 0.05], 0);
        });
        drift(b, w, d, h);
        return;
      }
      // blocks of ice
      const n = along(w, 0.75);
      n.forEach((x, i) => {
        const tall = h - ((i + v) % 2) * 0.12;
        b.block([w / n.length - 0.03, tall * 0.52, d - 0.05], ice, [x, tall * 0.26, 0], { g: -1 });
        b.block([w / n.length - 0.09, tall * 0.48, d - 0.11], lighten(ice, 0.35), [x, tall * 0.75, 0], { g: -1 });
      });
      if (v % 3 === 0) drift(b, w, d, h);
      else b.gemstone(0.24, lighten(ice, 0.4), [w * 0.2, h * 0.98, 0], { s: [0.7, 1.3, 0.7], g: -1 });
    },
    lump(b, h, v) {
      stone(b, h, v, p.w2 ? '#3f8fae' : '#6f8fd8', snow, p.w2 ? '#5fb4c8' : '#94b0ec');
      cap(b, 0.45, snow, [0, h * 0.67, 0], { s: [1, h * 0.6, 1], seg: 8 });
    },
    rail(b, w, v) {
      if (v % 2) {
        for (const x of along(w, 0.38)) b.block([0.34, 0.36, 0.4], ice, [x, 0.19, 0], { g: -1 });
        b.box([w + 0.02, 0.12, 0.44], snow, [0, 0.42, 0], { round: 0.05, seg: 1 });
        return;
      }
      for (const x of along(w, 0.5)) cap(b, 0.36, snow, [x, 0, 0], { s: [1.05, 1.25, 0.85], seg: 8 });
      knob(b, 0.2, lighten(ice, 0.5), [w * 0.2, 0.38, 0.06]);
    },
    deck(b, w, d, v) {
      // sheet of ice under fresh snow
      b.block([w - 0.04, 0.34, d - 0.04], ice, [0, 0.17, 0], { g: -1 }).box([w + 0.03, 0.14, d + 0.03], snow, [0, 0.38, 0], { round: 0.06, seg: 1 });
      const rnd = random(v * 13 + Math.round(w * 9 + d * 4));
      for (const x of along(w, 0.75)) cap(b, 0.24 + rnd() * 0.08, snow, [x + (rnd() - 0.5) * 0.2, 0.41, (rnd() - 0.5) * (d - 0.5)], { s: [1.2, 0.6, 1] });
      for (const x of along(w, 0.5)) b.cone(0.05, 0.2, lighten(ice, 0.4), [x, 0.23, d / 2 + 0.01], { seg: 4, r: [Math.PI, 0, 0] });
    },
    stub(b, v) {
      if (v % 2) b.gemstone(0.3, ice, [0, 0.24, 0], { s: [0.8, 1.2, 0.8], r: [0, v, 0.2], g: -1 }).gemstone(0.2, lighten(ice, 0.4), [0.2, 0.15, 0.12], { r: [0, 1, -0.5], g: -1 });
      else {
        cap(b, 0.34, snow, [0, 0, 0], { s: [1, 1.1, 1], seg: 9 });
        b.ball(0.2, snow, [0.02, 0.44, 0.02], { seg: 8 }).cone(0.05, 0.2, '#ff8f3c', [0.02, 0.44, 0.26], { r: [HALF, 0, 0], seg: 5 });
      }
    },
    plant: { stem: p.w2 ? '#5fb4c8' : '#7fa4e0', leaf: ['#ffffff', ice], bloom: warm, shape: 'ball' },
    pool: { flow: FLOW.ripples, deep: '#1f4fb0', main: '#2f7fd8', light: '#e4fbff', bank: '#ffffff' },
    mud: ['#ffffff', p.w2 ? '#c4ecec' : '#cfe4fa', '#ffffff'],
    plank: ['#c98a5c', '#7a4f3c'],
    crate: [p.w2 ? '#e8a06a' : '#d99a6a', white === '#ffffff' ? navy : blue],
    chart: [ice, snow, white],
  };
};

const skyFort: Maker = (p) => {
  const [flag, gold, cream, blue, wood, plankC] = p.c;
  const timber = p.w2 ? '#7a6a9c' : wood;
  const deck = p.w2 ? '#9a8cc0' : plankC;
  return {
    block(b, w, d, h, v) {
      if (v % 3 === 1 && w > 1) {
        // cannon behind a parapet
        b.block([w - 0.05, h * 0.62, d - 0.05], timber, [0, h * 0.31, 0]).block([w + 0.04, 0.12, d + 0.04], gold, [0, h * 0.64, 0]);
        b.rod(0.19, 0.25, 0.9, '#4a4668', [0, h * 0.86, d * 0.12], { seg: 10, r: [-0.12, 0, 0], g: -1 }).rod(0.24, 0.24, 0.12, gold, [0, h * 0.91, d * 0.12 + 0.42], { seg: 10 });
        for (const s of [-1, 1]) b.block([0.14, 0.34, 0.6], darken(timber, 0.24), [s * 0.28, h * 0.78, 0]);
        return;
      }
      if (v % 3 === 2) {
        // rum, lots of it
        for (const x of along(w, 0.75)) for (const z of along(d, 0.75)) {
          drum(b, x, z, 0.32, h * 0.62, deck, darken(timber, 0.15), 0, 8);
          b.rod(0.25, 0.25, 0.62, lighten(deck, 0.1), [x, h * 0.62 + 0.2, z], { seg: 8 }).rod(0.13, 0.13, 0.66, gold, [x, h * 0.62 + 0.2, z], { seg: 6 });
        }
        return;
      }
      // cabin
      hull(b, w, h, d, timber, [flag, blue][v % 2], gold);
      for (const y of [0.34, 0.6]) b.block([w - 0.02, 0.05, 0.05], darken(timber, 0.3), [0, h * y, d / 2 - 0.01]);
      for (const x of along(w, 0.75)) b.rod(0.17, 0.17, 0.07, gold, [x, h * 0.48, d / 2], { seg: 9, g: -1 }).rod(0.11, 0.11, 0.09, '#8fe3ff', [x, h * 0.48, d / 2 + 0.01], { seg: 8, g: 0.5 });
    },
    lump(b, h, v) {
      // treasure chests, some of them open
      const wood = v % 2 ? deck : timber;
      const chest = (x: number, y: number, z: number, k: number, yaw: number, open: boolean) =>
        b.group([x, y, z], () => {
          b.block([0.84, 0.44, 0.58], wood, [0, 0.22, 0]).block([0.88, 0.09, 0.62], gold, [0, 0.42, 0]);
          for (const s of [-0.3, 0.3]) b.block([0.1, 0.46, 0.62], gold, [s, 0.23, 0]);
          b.group([0, 0.44, open ? -0.26 : 0], () => {
            b.axle(0.29, 0.84, lighten(wood, 0.12), [0, 0, open ? 0.02 : 0], { seg: 10, s: [1, 0.9, 1] });
            for (const s of [-0.3, 0.3]) pipe(b, 0.31, 0.31, 0.1, gold, [s, 0, 0], { seg: 10, r: [0, 0, HALF], s: [0.9, 1, 1] });
          }, open ? [-0.9, 0, 0] : [0, 0, 0]);
          if (open) cap(b, 0.36, gold, [0, 0.36, 0.04], { s: [1, 0.7, 0.72], g: -1 });
          b.block([0.14, 0.17, 0.06], open ? flag : cream, [0, 0.38, 0.31]);
        }, [0, yaw, 0], k);
      chest(0, 0, 0, 1, 0, v % 4 === 1);
      if (v % 4 !== 1) chest(0.03, h * 0.58, -0.02, 0.66, 0.5 + v, false);
    },
    rail(b, w, v) {
      if (v % 2) {
        for (const x of along(w, 0.28)) pipe(b, 0.055, 0.08, 0.42, cream, [x, 0.23, 0], { seg: 5 });
        b.block([w, 0.1, 0.22], timber, [0, 0.49, 0]).block([w, 0.08, 0.26], timber, [0, 0.04, 0]);
        return;
      }
      b.block([w - 0.05, 0.34, 0.4], timber, [0, 0.17, 0]).block([w, 0.1, 0.46], gold, [0, 0.38, 0]);
      for (const x of along(w, 0.75)) b.star(0.13, 0.06, 5, 0.05, cream, [x, 0.18, 0.21]);
    },
    deck(b, w, d, v) {
      // loading platform
      b.block([w - 0.06, 0.34, d - 0.06], timber, [0, 0.17, 0]).block([w + 0.02, 0.07, d + 0.02], gold, [0, 0.35, 0]);
      along(d, 0.25).forEach((z, i) => b.block([w - 0.04, 0.08, 0.23], i % 2 ? deck : lighten(deck, 0.14), [0, 0.4, z]));
      if (v % 2 && w > 1 && d > 1) for (const y of [0, 0.08]) b.ring(0.22 - y * 0.4, 0.05, cream, [w * 0.2, 0.49 + y, -d * 0.14], { r: [HALF, 0, 0], seg: 10 });
    },
    stub(b, v) {
      if (v % 2) for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(0.25 - i * 0.03, 0.08, 4, 8), i % 2 ? '#d9b27a' : '#f0d49a', [0, 0.08 + i * 0.13, 0], { r: [HALF, 0, 0] });
      else for (const [x, y, z] of [[-0.16, 0.16, 0.08], [0.18, 0.16, 0.08], [0, 0.16, -0.2], [0.01, 0.42, 0]]) knob(b, 0.18, y > 0.3 ? '#4a4568' : '#3a3550', [x, y, z], { g: -1, seg: 7 });
    },
    // trees with clouds for leaves
    plant: { stem: timber, leaf: p.w2 ? ['#b4a4ea', '#e8e0ff'] : ['#cfeaff', '#ffffff'], bloom: gold, shape: 'ball' },
    pool: { flow: FLOW.clouds, deep: p.w2 ? '#5a4ab0' : '#2f8fe4', main: p.w2 ? '#7f6cd0' : '#62b8f8', light: '#ffffff', bank: darken(timber, 0.2) },
    mud: p.w2 ? ['#8a90bc', '#6f76a4', '#c4c8e8'] : ['#b8824c', '#9a683a', '#e0b078'],
    plank: [lighten(deck, 0.2), darken(timber, 0.1)],
    crate: p.w2 ? ['#a89ad0', '#4a3f7c'] : ['#e0a860', '#8a4a34'],
    chart: [flag, gold, cream],
  };
};

const desert: Maker = (p) => {
  const [paint, gold, sandC, clay, brown, tan] = p.c;
  return {
    block(b, w, d, h, v) {
      if (v % 3 === 1) {
        // stepped tomb
        b.block([w - 0.02, h * 0.4, d - 0.02], tan, [0, h * 0.2, 0]).block([w * 0.76, h * 0.32, d * 0.76], sandC, [0, h * 0.54, 0]).block([w * 0.5, h * 0.24, d * 0.5], tan, [0, h * 0.8, 0]);
        b.cone(0.16 + w * 0.07, 0.3, gold, [0, h + 0.05, 0], { seg: 4, r: [0, Math.PI / 4, 0], g: -1 });
        b.block([w * 0.4, 0.12, 0.06], paint, [0, h * 0.22, d / 2]);
        return;
      }
      if (v % 3 === 2) {
        // columns, whole and broken
        for (const x of along(w, 0.75)) for (const z of along(d, 0.75)) {
          const tall = (Math.round((x + z) * 4) + v) % 3 ? h : h * 0.68;
          b.cyl(0.27, 0.31, tall - 0.2, sandC, [x, tall / 2, z], { seg: 8 }).block([0.7, 0.16, 0.7], tan, [x, 0.08, z]);
          pipe(b, 0.29, 0.29, 0.13, paint, [x, tall * 0.62, z], { seg: 8 });
          if (tall === h) b.block([0.7, 0.18, 0.7], gold, [x, h - 0.06, z]);
        }
        return;
      }
      hull(b, w, h, d, sandC, tan, tan);
      b.block([w - 0.02, 0.15, 0.07], paint, [0, h * 0.72, d / 2 - 0.01]);
      along(w, 0.38).forEach((x, i) => {
        const k = (i + v) % 3;
        if (k === 0) b.rod(0.1, 0.1, 0.07, clay, [x, h * 0.42, d / 2], { seg: 6 });
        else if (k === 1) for (const y of [-0.1, 0, 0.1]) b.block([0.22, 0.05, 0.07], paint, [x, h * 0.42 + y, d / 2]);
        else b.slab([[-0.13, -0.12], [0.13, -0.12], [0, 0.15]], 0.07, gold, [x, h * 0.42, d / 2], { bevel: 0 });
      });
    },
    lump(b, h, v) {
      // wind-worn sandstone
      const red = p.w2 ? '#d8674c' : '#e8a468';
      b.cyl(0.4, 0.5, h * 0.36, red, [0, h * 0.18, 0], { seg: 7, r: [0, v, 0] }).cyl(0.43, 0.35, h * 0.24, lighten(red, 0.22), [0.03, h * 0.46, 0], { seg: 7, r: [0, v * 2, 0] });
      b.cyl(0.36, 0.42, h * 0.26, red, [-0.03, h * 0.7, 0], { seg: 7, r: [0, v * 3, 0] }).cyl(0.22, 0.34, h * 0.18, lighten(red, 0.3), [0, h * 0.91, 0], { seg: 7, r: [0, v, 0] });
      b.rock(0.2, darken(red, 0.1), [v % 2 ? 0.34 : -0.34, 0.13, 0.26], { r: [v, v, 0] });
    },
    rail(b, w, v) {
      if (v % 2) {
        // a column that has fallen over
        b.axle(0.22, w - 0.16, sandC, [0, 0.23, 0], { seg: 9 });
        for (const s of [-1, 1]) b.block([0.12, 0.5, 0.5], gold, [s * (w / 2 - 0.08), 0.24, 0]);
        return;
      }
      along(w, 0.38).forEach((x, i) => b.block([0.35, 0.34 + ((i + v) % 2) * 0.12, 0.42], i % 2 ? tan : sandC, [x, 0.17 + ((i + v) % 2) * 0.06, 0]));
    },
    deck(b, w, d) {
      // foot of a monument nobody finished
      b.block([w - 0.03, 0.26, d - 0.03], tan, [0, 0.13, 0]).block([w - 0.24, 0.2, d - 0.24], sandC, [0, 0.34, 0]);
      if (w > 1 && d > 1) b.block([w - 0.62, 0.04, d - 0.62], paint, [0, 0.45, 0]).block([w - 0.78, 0.05, d - 0.78], gold, [0, 0.45, 0], { g: -1 });
      for (const x of along(w, 0.38)) b.block([0.2, 0.09, 0.05], clay, [x, 0.14, d / 2 - 0.03]);
    },
    stub(b, v) {
      if (v % 2) {
        b.lathe([[0.02, 0.5], [0.13, 0.52], [0.09, 0.42], [0.25, 0.26], [0.19, 0.04]], clay, [0, 0, 0], { seg: 8 });
        pipe(b, 0.26, 0.26, 0.07, gold, [0, 0.26, 0], { seg: 8 });
      } else skull(b, '#fff6e3', INK, 0);
    },
    // cactus
    plant: { stem: p.w2 ? '#5f9a5c' : '#4fae5a', leaf: p.w2 ? ['#5f9a5c', '#84bf72'] : ['#4fae5a', '#7fd070'], bloom: '#ff6f91', shape: 'none', fat: 0.17 },
    pool: { flow: FLOW.ripples, deep: '#148a9c', main: '#2fbcb8', light: '#dcfff0', bank: brown },
    mud: p.w2 ? ['#eeb068', '#d8904c', '#ffd89a'] : ['#f8d088', '#e4b062', '#fff0c0'],
    plank: ['#c98a5c', '#7a4a34'],
    crate: ['#c9824c', '#7a3f30'],
    chart: [gold, p.w2 ? '#d8674c' : '#e8a468', sandC],
  };
};

const station: Maker = (p) => {
  const [shell, violet, amber, cyan, slate, pink] = p.c;
  const white = p.w2 ? '#f4ecff' : shell;
  const accent = p.w2 ? shell : amber;
  return {
    block(b, w, d, h, v) {
      if (v % 3 === 1) {
        // computers
        b.box([w - 0.05, h, d - 0.05], slate, [0, h / 2, 0], { round: 0.07, seg: 1 });
        for (const x of along(w, 0.75)) {
          b.block([0.54, h * 0.34, 0.07], cyan, [x, h * 0.66, d / 2 - 0.01], { g: 0.9 });
          for (let i = 0; i < 3; i++) b.block([0.12, 0.09, 0.07], [accent, '#5fe07a', pink][(i + v) % 3], [x - 0.18 + i * 0.18, h * 0.3, d / 2 - 0.01], { g: 1 });
        }
        return;
      }
      if (v % 3 === 2) {
        // fuel cells
        for (const x of along(w, 0.75)) for (const z of along(d, 0.75)) {
          b.cyl(0.32, 0.32, 0.2, white, [x, 0.1, z], { seg: 8 }).cyl(0.32, 0.32, 0.2, white, [x, h * 0.84, z], { seg: 8 });
          pipe(b, 0.24, 0.24, h * 0.62, p.glow, [x, h * 0.46, z], { g: 0.85 });
          cap(b, 0.24, accent, [x, h * 0.9, z], { s: [1, 0.6, 1] });
          for (const a of [0.8, 2.3]) b.block([0.06, h * 0.7, 0.06], violet, [x + Math.cos(a) * 0.28, h * 0.46, z + Math.sin(a) * 0.28]);
        }
        return;
      }
      b.box([w - 0.04, h - 0.04, d - 0.04], white, [0, h / 2 - 0.02, 0], { round: 0.12, seg: 1 });
      b.block([w - 0.24, 0.08, d - 0.24], violet, [0, h - 0.01, 0]).block([w - 0.2, 0.09, 0.06], p.glow, [0, h * 0.62, d / 2 - 0.01], { g: 1 });
      for (const x of along(w, 0.75)) b.block([0.46, h * 0.3, 0.07], violet, [x, h * 0.32, d / 2 - 0.02]);
    },
    lump(b, h, v) {
      // meteorites
      const rock = p.w2 ? '#8a6fd0' : '#7a74b8';
      stone(b, h, v, rock, lighten(rock, 0.24));
      b.gemstone(0.2, p.glow, [v % 2 ? 0.2 : -0.2, h * 0.86, 0.12], { s: [0.7, 1.5, 0.7], r: [0, v, 0.3], g: 0.8 }).gemstone(0.14, pink, [v % 2 ? -0.24 : 0.24, h * 0.56, 0.32], { s: [0.7, 1.4, 0.7], r: [0.6, v, 0], g: 0.8 });
    },
    rail(b, w, v) {
      for (const s of [-1, 1]) b.block([0.16, 0.6, 0.26], white, [s * (w / 2 - 0.1), 0.3, 0]).block([0.18, 0.1, 0.28], violet, [s * (w / 2 - 0.1), 0.6, 0]);
      const lit = v % 2 ? pink : cyan;
      for (const y of [0.46, 0.28, 0.12]) b.block([w - 0.3, 0.07, 0.07], lit, [0, y, 0], { g: 1 });
    },
    deck(b, w, d, v) {
      // landing pad for small things
      hull(b, w, 0.42, d, white, violet, undefined, 0.12);
      inlay(b, w, d, v % 2 ? pink : cyan, slate, 0.42, { g: 1 });
      if (w > 1 && d > 1) b.cyl(0.24, 0.24, 0.05, accent, [0, 0.46, 0], { seg: 10 });
    },
    stub(b, v) {
      if (v % 2) b.cyl(0.2, 0.3, 0.2, slate, [0, 0.1, 0], { seg: 8 }).ball(0.22, p.glow, [0, 0.34, 0], { seg: 8, g: 0.9 }).cyl(0.29, 0.29, 0.06, white, [0, 0.34, 0], { r: [0.3, 0, 0.2], seg: 10 });
      else b.box([0.5, 0.42, 0.44], white, [0, 0.21, 0], { round: 0.09, seg: 1 }).block([0.36, 0.09, 0.05], accent, [0, 0.24, 0.22], { g: 0.9 });
    },
    plant: { stem: violet, leaf: p.w2 ? [pink, cyan] : ['#2fc8f0', '#8ff4ff'], bloom: '#fff0ff', shape: 'ball', glow: 0.7 },
    pool: { flow: FLOW.stars, deep: '#0c0a30', main: '#241a68', light: '#ffffff', bank: p.w2 ? pink : cyan },
    mud: p.w2 ? ['#c48ae8', '#a46fd0', '#f0c4ff'] : ['#7f8ad8', '#6670bc', '#b4bcf8'],
    plank: [white, slate],
    crate: p.w2 ? ['#8f7af0', '#ff9fe0'] : ['#a4b0e0', amber],
    chart: [violet, p.w2 ? '#8a6fd0' : '#7a74b8', cyan],
  };
};

const doomsday: Maker = (p) => {
  const dark = p.w2 ? '#8f78d8' : p.c[0];
  const gold = p.c[1];
  const hot = p.w2 ? '#ffcf5c' : p.c[2];
  const bone = p.w2 ? '#fff6e3' : p.c[3];
  const black = p.c[4];
  return {
    block(b, w, d, h, v) {
      if (v % 3 === 1) {
        // battlements
        b.block([w - 0.03, h * 0.72, d - 0.03], dark, [0, h * 0.36, 0]).block([w + 0.03, 0.14, d + 0.03], black, [0, h * 0.74, 0]);
        for (const x of along(w, 0.4)) b.block([0.24, h * 0.28, d - 0.06], lighten(dark, 0.14), [x, h * 0.9, 0]);
        for (const x of along(w, 0.75)) b.block([0.14, h * 0.4, 0.07], hot, [x, h * 0.38, d / 2 - 0.01], { g: 1 });
        return;
      }
      if (v % 3 === 2) {
        // reliquary
        hull(b, w, h * 0.82, d, bone, gold, gold);
        for (const x of along(w, 0.75)) {
          knob(b, 0.2, p.w2 ? '#7a4fd0' : bone, [x, h * 0.46, d / 2], { seg: 8, s: [1, 1, 0.6] });
          for (const s of [-1, 1]) b.gemstone(0.07, hot, [x + s * 0.07, h * 0.48, d / 2 + 0.11], { g: 1 });
          b.cone(0.11, 0.42, gold, [x, h * 0.96, 0], { seg: 5, g: -1 });
        }
        return;
      }
      hull(b, w, h, d, black, dark, dark);
      for (const x of along(w, 0.38)) b.cone(0.1, 0.34, gold, [x, h + 0.12, d * 0.2], { seg: 5 });
      for (const x of along(w, 0.75)) b.slab([[-0.17, -0.22], [0.17, -0.22], [0.17, 0.08], [0, 0.26], [-0.17, 0.08]], 0.07, hot, [x, h * 0.46, d / 2], { bevel: 0, g: 1 });
    },
    lump(b, h, v) {
      stone(b, h, v, p.w2 ? '#7f68c8' : '#54406c', p.w2 ? '#c9b8f0' : '#7f6a9c');
      b.gemstone(0.23, hot, [v % 2 ? 0.2 : -0.2, h * 0.84, 0.16], { s: [0.65, 1.7, 0.65], r: [0.1, v, v % 2 ? -0.35 : 0.35], g: 0.85 }).gemstone(0.15, hot, [v % 2 ? 0.02 : 0.06, h * 0.96, 0.1], { s: [0.65, 1.6, 0.65], r: [0, v, 0.1], g: 0.85 });
    },
    rail(b, w, v) {
      if (v % 2) {
        b.block([w, 0.14, 0.2], black, [0, 0.07, 0]).block([w, 0.09, 0.12], gold, [0, 0.36, 0]);
        for (const x of along(w, 0.25)) b.cone(0.08, 0.56, dark, [x, 0.33, 0], { seg: 5 });
        return;
      }
      for (const x of along(w, 0.38)) {
        limb(b, [x, 0, 0], [x + 0.03, 0.34, 0.03], 0.1, 0.075, bone);
        b.cone(0.075, 0.32, bone, [x + 0.09, 0.45, 0.04], { r: [0, 0, -0.38], seg: 5 });
      }
    },
    deck(b, w, d) {
      // altar
      hull(b, w, 0.42, d, black, dark, undefined, 0.14);
      inlay(b, w, d, gold, black);
      if (w > 1 && d > 1) b.star(0.26, 0.12, 5, 0.04, hot, [0, 0.46, 0], { r: [-HALF, 0, 0], g: 1 });
      for (const x of [-1, 1]) for (const z of [-1, 1]) b.cone(0.075, 0.26, bone, [x * (w / 2 - 0.09), 0.53, z * (d / 2 - 0.09)], { seg: 5 });
    },
    stub(b, v) {
      if (v % 2) skull(b, bone, hot, 1);
      else b.cyl(0.13, 0.22, 0.32, black, [0, 0.16, 0], { seg: 7 }).cone(0.17, 0.36, hot, [0, 0.46, 0], { seg: 7, g: 1 });
    },
    plant: { stem: p.w2 ? '#c9b8f0' : '#3a2748', leaf: p.w2 ? ['#ffcf5c', '#fff0b0'] : ['#ff3f4c', '#ff8a5c'], bloom: gold, shape: 'gem', glow: 0.8 },
    pool: p.w2 ? { flow: FLOW.stars, deep: '#140a3c', main: '#3a2078', light: '#ffdf6a', bank: gold } : { flow: FLOW.crust, deep: '#5a1040', main: '#c42c48', light: '#ffc23c', bank: black },
    mud: p.w2 ? ['#b4a0dc', '#9a84c8', '#e8dcff'] : ['#6f5a8c', '#564270', '#a48fc0'],
    plank: [bone, black],
    crate: p.w2 ? ['#b49ae8', gold] : ['#9a6a7c', '#3a2030'],
    chart: [dark, p.w2 ? '#7f68c8' : '#54406c', gold],
  };
};

export const COVERS: Record<BiomeDef['headgear'], Maker> = {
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

// ---------------------------------------------------------------- crates and barrels

export interface Shapes {
  block(w: number, d: number, h: number, v: number): THREE.BufferGeometry;
  lump(h: number, v: number): THREE.BufferGeometry;
  hedge(w: number, d: number, h: number, v: number): THREE.BufferGeometry;
  tree(v: number): THREE.BufferGeometry;
  rail(w: number, v: number): THREE.BufferGeometry;
  deck(w: number, d: number, v: number): THREE.BufferGeometry;
  stub(v: number): THREE.BufferGeometry;
  shrub(v: number): THREE.BufferGeometry;
  plank(along: boolean): THREE.BufferGeometry;
}

/** Builds each shape once and hands out the same geometry afterwards. */
export function shapesOf(cover: Cover, grade: (geo: THREE.BufferGeometry) => void): { shapes: Shapes; dispose(): void } {
  const made = new Map<string, THREE.BufferGeometry>();
  const once = (key: string, draw: (b: Build) => void) => {
    let geo = made.get(key);
    if (!geo) {
      const b = new Build();
      draw(b);
      geo = b.done().geo;
      grade(geo);
      made.set(key, geo);
    }
    return geo;
  };
  return {
    shapes: {
      block: (w, d, h, v) => once(`b${w}:${d}:${h}:${v}`, (b) => cover.block(b, w, d, h, v)),
      lump: (h, v) => once(`l${h}:${v}`, (b) => cover.lump(b, h, v)),
      hedge: (w, d, h, v) => once(`h${w}:${d}:${h}:${v}`, (b) => hedge(b, cover.plant, w, d, h, v)),
      tree: (v) => once(`t${v}`, (b) => tree(b, cover.plant, v)),
      rail: (w, v) => once(`r${w}:${v}`, (b) => cover.rail(b, w, v)),
      deck: (w, d, v) => once(`d${w}:${d}:${v}`, (b) => cover.deck(b, w, d, v)),
      stub: (v) => once(`s${v}`, (b) => cover.stub(b, v)),
      shrub: (v) => once(`g${v}`, (b) => shrub(b, cover.plant, v)),
      plank: (up) => once(`p${up}`, (b) => {
        const [wood, beam] = cover.plank;
        const size = (long: number, across: number): Vec3 => (up ? [long, 0.07, across] : [across, 0.07, long]);
        for (const t of [-0.25, 0, 0.25]) b.block(size(0.84, 0.21), t ? wood : lighten(wood, 0.14), up ? [0, 0.075, t] : [t, 0.075, 0]);
        for (const s of [-1, 1]) b.block(size(0.1, 0.77), beam, up ? [s * 0.36, 0.09, 0] : [0, 0.09, s * 0.36]);
      }),
    },
    dispose: () => made.forEach((g) => g.dispose()),
  };
}

/** Crate that can be shot to pieces: two boxes, a little askew. */
export function breakable([wood, trim]: [string, string]) {
  const b = new Build();
  b.bone('body', 'root', [0, 0, 0]);
  box(b, 0, 0, 0.7, 0.66, wood, trim, 0.06);
  box(b, 0.04, -0.02, 0.5, 0.48, lighten(wood, 0.16), trim, 0.5, 0.66);
  return b.done();
}

/** Same red everywhere, because everybody has to recognise it at a glance. */
export function barrelModel() {
  const b = new Build();
  b.bone('body', 'root', [0, 0, 0]);
  drum(b, 0, 0, 0.31, 0.92, '#f0372e', '#8f1f24', 0, 12);
  b.cyl(0.24, 0.24, 0.05, '#8f1f24', [0, 0.94, 0], { seg: 10 });
  pipe(b, 0.325, 0.325, 0.3, '#ffc928', [0, 0.46, 0], { seg: 12 });
  for (const s of [1, -1]) b.slab([[-0.11, -0.13], [0.11, -0.13], [0.15, 0], [0.07, 0.03], [0.05, 0.17], [-0.05, 0.06], [-0.13, 0.05]], 0.05, INK, [0, 0.45, s * 0.32], { bevel: 0 });
  b.cyl(0.03, 0.03, 0.2, '#fff6e3', [0.08, 1.04, 0], { seg: 5, r: [0, 0, -0.3] }).ball(0.06, '#ffe14a', [0.12, 1.15, 0], { seg: 6, g: 1 });
  return b.done();
}
