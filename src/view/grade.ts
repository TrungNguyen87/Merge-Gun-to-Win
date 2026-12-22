/**
 * The light of the ten worlds. A sector is painted in its own colours first and then graded as a whole,
 * like a film: sky, ground, scenery and obstacles all go through the same three steps, so a hundred
 * sectors look like a hundred places without a hundred sets of colours.
 */
import * as THREE from 'three';
import { tree } from './cover';
import type { AmbientKind, Palette } from './biomes';
import { Build, darken, lighten, rgb } from './kit';
import { alpha } from './paint';
import type { Ctx } from './paint';

interface Light {
  /** 1 keeps all colour, 0 is black and white */
  sat: number;
  /** everything is multiplied by this */
  filter: string;
  /** and then mixed with this */
  haze: string;
  amount: number;
  /** replacements for the light of the sector */
  sun: string;
  shade: string;
  fog: string;
  ambient?: AmbientKind;
  bits?: string[];
  /** light along the edges of everything, brighter than usual where it is dark */
  rim?: [string, number];
}

/** Worlds 1 and 2 show their sectors as they were painted. */
const LIGHTS: Array<Light | null> = [
  null,
  null,
  // Golden Hour
  { sat: 1.02, filter: '#ffe6b8', haze: '#ff9a3c', amount: 0.13, sun: '#fff0c4', shade: '#a067a6', fog: '#ffbf73', ambient: 'glitter', bits: ['#ffe27a', '#fff3c4', '#ffb84a'] },
  // Monsoon
  { sat: 0.66, filter: '#b8d2de', haze: '#3f7f98', amount: 0.17, sun: '#e4f2f6', shade: '#5f7fac', fog: '#86aebd', ambient: 'rain', bits: ['#d4f0fa', '#a8d4e8', '#ffffff'] },
  // Overgrowth
  { sat: 0.94, filter: '#dcf6bc', haze: '#3f9a3c', amount: 0.17, sun: '#fbffd8', shade: '#5f8f8a', fog: '#b4dc84', ambient: 'petals', bits: ['#ffb4d4', '#e4ffa0', '#ffffff'] },
  // Red Planet
  { sat: 0.86, filter: '#ffc8a4', haze: '#d8432a', amount: 0.22, sun: '#ffe8d0', shade: '#94508c', fog: '#ec8a5c', ambient: 'sand', bits: ['#ffb48a', '#ff8a5c', '#ffe0c0'] },
  // Blackout
  { sat: 0.8, filter: '#a2abea', haze: '#262b78', amount: 0.17, sun: '#dde4ff', shade: '#6468be', fog: '#474e9a', ambient: 'fireflies', bits: ['#ffe27a', '#fff6c4', '#8ff4ff'], rim: ['#9fe4ff', 1.9] },
  // Deep Winter
  { sat: 0.62, filter: '#e8f4ff', haze: '#dcefff', amount: 0.36, sun: '#ffffff', shade: '#8a9fdc', fog: '#d8ecfb', ambient: 'snow', bits: ['#ffffff', '#e4f4ff', '#ffffff'] },
  // Ash Country
  { sat: 0.42, filter: '#dcc8b8', haze: '#8a6f62', amount: 0.2, sun: '#ffeedd', shade: '#7f6c8c', fog: '#b89c8c', ambient: 'ash', bits: ['#5a4a50', '#8f7c78', '#ff8a4a'] },
  // Zero Hour
  { sat: 0.9, filter: '#e4bcf4', haze: '#a01f8c', amount: 0.2, sun: '#ffe4fa', shade: '#5f3aa4', fog: '#c0489c', ambient: 'stars', bits: ['#ffffff', '#ff9fe0', '#ffdf6a'] },
];

export class Grade {
  private readonly light: Light | null;

  constructor(private readonly world: number) {
    this.light = LIGHTS[world - 1] ?? null;
  }

  private apply(c: [number, number, number], keep = 0): [number, number, number] {
    const l = this.light;
    if (!l) return c;
    const luma = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    const f = rgb(l.filter);
    const h = rgb(l.haze);
    return c.map((v, i) => {
      const graded = Math.max(0, Math.min(1, (luma + (v - luma) * l.sat) * f[i])) * (1 - l.amount) + h[i] * l.amount;
      return graded + (v - graded) * keep;
    }) as [number, number, number];
  }

  color = (hex: string): string =>
    this.light ? `#${this.apply(rgb(hex)).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}` : hex;

  /** Colours a model. Whatever glows by itself keeps most of its colour, above all in the dark. */
  geo = (geo: THREE.BufferGeometry) => {
    if (!this.light) return;
    const col = geo.getAttribute('aCol') as THREE.BufferAttribute;
    const glow = geo.getAttribute('aGlow');
    for (let i = 0; i < col.count; i++) col.setXYZ(i, ...this.apply([col.getX(i), col.getY(i), col.getZ(i)], glow.getX(i) > 0.3 ? 0.82 : 0));
  };

  /** Colours a finished painting. */
  paint(ctx: Ctx, w: number, h: number) {
    const l = this.light;
    if (!l) return;
    ctx.save();
    if (l.sat < 1) {
      ctx.globalCompositeOperation = 'saturation';
      ctx.fillStyle = `rgba(128,128,128,${1 - l.sat})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = l.filter;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = alpha(l.haze, l.amount);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  palette(p: Palette): Palette {
    const l = this.light;
    if (!l) return p;
    const all = (list: string[]) => list.map(this.color);
    return {
      ...p,
      sky: all(p.sky), ground: all(p.ground), road: all(p.road), c: all(p.c),
      fog: l.fog, sun: l.sun, shade: l.shade, shadow: this.color(p.shadow),
      ambient: l.ambient ?? p.ambient, ambientColors: l.bits ?? p.ambientColors,
    };
  }

  rim(out: THREE.Color): THREE.Color {
    const [color, power] = this.light?.rim ?? ['#ffffff', 1];
    return out.set(color).multiplyScalar(power);
  }

  /** What a world leaves along the roadside of every sector. */
  roadside(b: Build, n: Build, length: number, rnd: () => number) {
    const spots = (pitch: number, place: (side: number, x: number, z: number, i: number) => void) => {
      let i = 0;
      for (const side of [-1, 1]) for (let z = -length / 2 + pitch * 0.4; z < length / 2 - 0.5; z += pitch) place(side, side * (6.35 + rnd() * 0.7), z + (rnd() - 0.5) * pitch * 0.5, i++);
    };
    const pebbles = (color: string, pitch: number, size: number) =>
      spots(pitch, (_, x, z, i) => {
        const r = size * (0.7 + rnd() * 0.7);
        b.rock(r, i % 2 ? color : lighten(color, 0.14), [x, r * 0.35, z], { r: [i, i * 2, 0] });
      });
    switch (this.world) {
      case 4:
        // Rain butts full to the brim.
        spots(9, (_, x, z) => b.cyl(0.42, 0.36, 0.95, '#5f86a4', [x, 0.47, z], { seg: 11 }).cyl(0.45, 0.45, 0.1, '#34506c', [x, 0.8, z], { seg: 11 }).cyl(0.37, 0.37, 0.04, '#a8e4ff', [x, 0.95, z], { seg: 11 }));
        break;
      case 5:
        spots(5.2, (_, x, z, i) => {
          b.group([x, 0, z], () => tree(b, { stem: '#7a5238', leaf: ['#3fa84a', '#8fdc62'], bloom: '#ff8ab8', shape: i % 3 === 2 ? 'cap' : 'ball', fat: 0.12 }, i, 2.6 + rnd() * 1.4), [0, rnd() * 6, 0]);
        });
        spots(3.1, (side, x, z) => n.ball(0.5 + rnd() * 0.3, rnd() < 0.5 ? '#4fb84f' : '#7fd05c', [x - side * 0.35, 0.05, z], { seg: 7, s: [1.1, 0.8, 1.3] }));
        break;
      case 6:
        pebbles('#c8583c', 2.7, 0.62);
        break;
      case 7:
        // The only lamps that still work are the ones people carried here.
        spots(6.6, (_, x, z, i) => {
          b.cyl(0.05, 0.07, 1.7, '#2a2c5c', [x, 0.85, z], { seg: 6 }).box([0.34, 0.44, 0.34], '#2a2c5c', [x, 1.75, z], { round: 0.05, seg: 1 });
          b.ball(0.24, i % 2 ? '#ffe27a' : '#ffc84a', [x, 1.75, z], { seg: 8, g: 1 }).cone(0.3, 0.22, '#2a2c5c', [x, 2.08, z], { seg: 6 });
        });
        break;
      case 8:
        spots(3.4, (side, x, z) => n.ball(0.85 + rnd() * 0.4, '#ffffff', [x + side * 0.1, -0.2, z], { seg: 9, s: [1, 0.85, 1.5] }));
        break;
      case 9:
        spots(6.4, (_, x, z, i) => {
          if (i % 2) b.group([x, 0, z], () => tree(b, { stem: '#4a3c40', leaf: ['#4a3c40', '#4a3c40'], bloom: '#ff7a3c', shape: 'none', fat: 0.13 }, i, 2.4 + rnd()), [0, rnd() * 6, 0]);
          else b.rock(0.5, '#5a484c', [x, 0.2, z], { r: [i, i, 0] }).rock(0.26, '#ff8a3c', [x + 0.1, 0.42, z + 0.2], { g: 0.9, r: [i, 0, 0] });
        });
        break;
      case 10:
        // Pieces of the last nine worlds, hanging in the air.
        spots(5.6, (_, x, z, i) => {
          const y = 1.4 + rnd() * 2.6;
          const c = ['#ff6fc4', '#ffcf5c', '#8f7af0', '#6fe4ff'][i % 4];
          b.gemstone(0.42, c, [x, y, z], { s: [0.7, 1.5, 0.7], r: [0.2, i, 0.25], g: 0.6 }).gemstone(0.2, darken(c, 0.12), [x + 0.4, y - 0.7, z + 0.2], { s: [0.8, 1.3, 0.8], r: [0, i, -0.4], g: 0.6 });
        });
        break;
    }
  }
}
