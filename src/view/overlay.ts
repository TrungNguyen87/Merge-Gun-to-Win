/**
 * The lettering layer: a 2D canvas on top of the 3D scene for everything a comic would write or
 * draw over the picture. Damage numbers, health bars, sound words, speech bubbles, page turns.
 */
import { formatNumber } from '../game/data';
import type { Curtain } from '../game/engine';
import type { BiomeDef } from '../game/types';
import type { World } from '../game/worlds';
import { INK, backOut, clamp, darken, easeInOut, easeOut, lerp, lighten, mix, rgb } from './kit';

export const LETTER = 'Bangers, Impact, "Arial Black", sans-serif';

const PAPER = '#fff6e3';
const YELLOW = '#ffc928';
const RED = '#f0372e';

/** Screen position of a world point; `s` is pixels per world unit at that depth, 0 if behind the camera. */
export interface Spot {
  x: number;
  y: number;
  s: number;
}
export type Project = (x: number, y: number, z: number) => Spot;

interface Hit {
  foe: number;
  x: number;
  y: number;
  z: number;
  amount: number;
  weight: number;
  crit: boolean;
  tap: boolean;
  shield: boolean;
  t: number;
  pop: number;
  drift: number;
  /** where it was moved to so that it does not cover another number, in pixels */
  dx: number;
  dy: number;
  placed: boolean;
}

/** Where a number may go when its own place is taken, in units of its size. */
const SPREAD = [[0, 0], [0, -1], [-1, -0.2], [1, -0.2], [0, -2], [-1, -1.2], [1, -1.2], [0, 1], [-1, 0.8], [1, 0.8]];

interface Word {
  text: string;
  x: number;
  y: number;
  z: number;
  t: number;
  dur: number;
  size: number;
  fill: string;
  ink: string;
  spin: number;
  seed: number;
  burst: boolean;
}

interface Label {
  text: string;
  x: number;
  y: number;
  z: number;
  t: number;
  dur: number;
  color: string;
  size: number;
}

interface Bubble {
  text: string;
  t: number;
  dur: number;
  angry: boolean;
}

/** Splits a line into two of similar length when it is longer than `max` characters. */
function wrap(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const words = text.split(' ');
  let best: string[] = [text];
  let score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const worst = Math.max(pair[0].length, pair[1].length);
    if (worst < score) {
      score = worst;
      best = pair;
    }
  }
  return best;
}

const isPale = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return r * 0.3 + g * 0.59 + b * 0.11 > 0.72;
};

export class Overlay {
  private ctx: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private hits: Hit[] = [];
  private words: Word[] = [];
  private labels: Label[] = [];
  private ripples: Array<{ x: number; y: number; t: number; hit: boolean }> = [];
  private bubble: Bubble | null = null;
  private edge: HTMLCanvasElement | null = null;
  private alarm = 0;
  private flash = 0;
  private lines = 0;
  private comboPop = 0;
  private comboSeen = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.edge = null;
  }

  // ---- things to show

  hit(h: { foe: number; x: number; y: number; z: number; amount: number; weight: number; crit: boolean; tap: boolean; shield: boolean }) {
    // Rapid fire on one villain adds up into a single number instead of a pile of small ones.
    const open = this.hits.find((o) => o.foe === h.foe && o.shield === h.shield && o.t < 0.32);
    if (open) {
      open.amount += h.amount;
      open.weight += h.weight;
      open.crit ||= h.crit;
      open.tap ||= h.tap;
      open.pop = Math.min(1, open.pop + 0.35 + (h.crit ? 0.5 : 0));
      open.t = Math.max(0, open.t - 0.1);
      return;
    }
    if (this.hits.length > 26) this.hits.shift();
    this.hits.push({ ...h, t: 0, pop: 1, drift: (Math.random() - 0.5) * 0.9, dx: 0, dy: 0, placed: false });
  }

  word(text: string, x: number, y: number, z: number, o: { size?: number; fill?: string; ink?: string; dur?: number; burst?: boolean } = {}) {
    if (this.words.length > 4) this.words.shift();
    this.words.push({
      text, x, y, z, t: 0, dur: o.dur ?? 0.7, size: o.size ?? 30, fill: o.fill ?? YELLOW, ink: o.ink ?? RED,
      spin: (Math.random() - 0.5) * 0.36, seed: Math.random() * 100, burst: o.burst ?? true,
    });
  }

  label(text: string, x: number, y: number, z: number, color = YELLOW, size = 19, dur = 0.95) {
    if (this.labels.length > 18) this.labels.shift();
    this.labels.push({ text, x, y, z, t: 0, dur, color, size });
  }

  say(text: string, dur: number, angry = true) {
    this.bubble = { text, t: 0, dur, angry };
  }

  hush() {
    this.bubble = null;
  }

  ripple(x: number, y: number, hit: boolean) {
    this.ripples.push({ x, y, t: 0, hit });
  }

  /** Red edges when the barricade takes a beating. */
  warn(amount: number) {
    this.alarm = Math.min(0.75, this.alarm + amount);
  }

  whiteFlash(amount: number) {
    this.flash = Math.max(this.flash, amount);
  }

  speedLines(amount: number) {
    this.lines = Math.max(this.lines, amount);
  }

  clear() {
    this.hits.length = 0;
    this.words.length = 0;
    this.labels.length = 0;
    this.bubble = null;
    this.alarm = 0;
  }

  // ---- drawing

  begin(dt: number) {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.alarm = Math.max(0, this.alarm - dt * 1.4);
    this.flash = Math.max(0, this.flash - dt * 5);
    this.lines = Math.max(0, this.lines - dt * 3.2);
    this.comboPop = Math.max(0, this.comboPop - dt * 5);
  }

  /** Outlined comic lettering centred on (x, y). */
  private text(s: string, x: number, y: number, size: number, fill: string, line = size * 0.24, outline = INK, font = LETTER) {
    const { ctx } = this;
    ctx.font = `${size}px ${font}`;
    ctx.lineWidth = line;
    ctx.strokeStyle = outline;
    ctx.strokeText(s, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(s, x, y);
  }

  /** Health bar over a villain's head. */
  bar(at: Spot, width: number, hp: number, shield: number, color: string) {
    const { ctx } = this;
    const w = clamp(width * at.s, 20, 74);
    const h = clamp(w * 0.13, 4, 8);
    const x = at.x - w / 2;
    const y = at.y - h;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 3);
    ctx.fill();
    ctx.fillStyle = '#5b5168';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * clamp(hp, 0, 1), h);
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.fillRect(x, y, w * clamp(hp, 0, 1), h * 0.35);
    if (shield > 0) {
      ctx.fillStyle = '#4fc8ff';
      ctx.fillRect(x, y - 1, w * clamp(shield, 0, 1), h * 0.55);
    }
  }

  /** Pulsing "hit me" ring; with `parts` it is cut into that many segments, `left` of them lit. */
  target(at: Spot, radius: number, color: string, time: number, parts = 0, left = 0) {
    if (!at.s) return;
    const { ctx } = this;
    const r = radius * (1 + Math.sin(time * 11) * 0.06);
    const ring = (width: number, stroke: string, lit: boolean) => {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      if (!parts) {
        ctx.beginPath();
        ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
        ctx.stroke();
        return;
      }
      const step = (Math.PI * 2) / parts;
      for (let i = 0; i < parts; i++) {
        if (lit !== i < left) continue;
        ctx.beginPath();
        ctx.arc(at.x, at.y, r, i * step - Math.PI / 2 + 0.12, (i + 1) * step - Math.PI / 2 - 0.12);
        ctx.stroke();
      }
    };
    ctx.lineCap = 'butt';
    if (parts) {
      ring(8, INK, false);
      ring(4, 'rgba(255,255,255,.35)', false);
    }
    ring(parts ? 10 : 6, INK, true);
    ring(parts ? 5.5 : 3, color, true);
    ctx.lineCap = 'round';
  }

  /** Little stars going round a dazed head. */
  dizzy(at: Spot, radius: number, time: number, count = 3) {
    if (!at.s) return;
    const { ctx } = this;
    const size = clamp(radius * 0.42, 5, 15);
    for (let i = 0; i < count; i++) {
      const a = time * 5 + (i / count) * Math.PI * 2;
      const x = at.x + Math.cos(a) * radius;
      const y = at.y + Math.sin(a) * radius * 0.32;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const b = -Math.PI / 2 + (k * Math.PI) / 5;
        const r = k % 2 ? size * 0.45 : size;
        ctx.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r);
      }
      ctx.closePath();
      ctx.lineWidth = 4;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = YELLOW;
      ctx.fill();
    }
  }

  /** Short caption that stays on something, e.g. TAP! */
  tag(text: string, at: Spot, color: string, time: number, size = 20) {
    if (!at.s) return;
    this.text(text, at.x, at.y, size * (1 + Math.sin(time * 9) * 0.07), color);
  }

  drawRipples(dt: number) {
    const { ctx } = this;
    this.ripples = this.ripples.filter((r) => (r.t += dt) < 0.26);
    for (const r of this.ripples) {
      const k = r.t / 0.26;
      const n = r.hit ? 8 : 6;
      const inner = (r.hit ? 15 : 9) + k * 13;
      const len = (r.hit ? 13 : 7) * (1 - k);
      for (const [w, c] of [[r.hit ? 7 : 5, INK], [r.hit ? 3.5 : 2.5, r.hit ? YELLOW : PAPER]] as Array<[number, string]>) {
        ctx.lineWidth = w;
        ctx.strokeStyle = c;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.3;
          ctx.moveTo(r.x + Math.cos(a) * inner, r.y + Math.sin(a) * inner);
          ctx.lineTo(r.x + Math.cos(a) * (inner + len), r.y + Math.sin(a) * (inner + len));
        }
        ctx.stroke();
      }
    }
  }

  drawHits(dt: number, project: Project) {
    const { ctx } = this;
    this.hits = this.hits.filter((h) => (h.t += dt) < 0.72);
    const taken: Array<[x: number, y: number, half: number, size: number]> = [];
    for (const h of this.hits) {
      h.pop = Math.max(0, h.pop - dt * 6);
      const p = project(h.x + h.drift * 0.35, h.y + 0.15 + easeOut(h.t / 0.72) * 0.75, h.z);
      if (!p.s) continue;
      const base = clamp(13 + Math.sqrt(clamp(h.weight, 0, 1)) * 13, 13, 26) * clamp(this.h / 460, 0.82, 1.15);
      const rest = base * (h.crit ? 1.22 : 1) * clamp(0.6 + p.s * 0.008, 0.72, 1);
      const text = formatNumber(Math.max(1, h.amount)) + (h.crit ? '!' : '');
      const half = text.length * rest * 0.23;
      if (!h.placed) {
        h.placed = true;
        const free = SPREAD.find(([ox, oy]) => {
          const x = p.x + ox * half * 1.7;
          const y = p.y + oy * rest;
          return !taken.some(([tx, ty, th, ts]) => Math.abs(tx - x) < th + half && Math.abs(ty - y) < (ts + rest) * 0.45);
        });
        if (free) {
          h.dx = free[0] * half * 1.7;
          h.dy = free[1] * rest;
        }
      }
      const x = p.x + h.dx;
      const y = p.y + h.dy;
      taken.push([x, y, half, rest]);
      const size = rest * (1 + h.pop * 0.35);
      ctx.globalAlpha = 1 - clamp((h.t - 0.5) / 0.22, 0, 1);
      const fill = h.shield ? '#9fe0ff' : h.crit ? '#ff6a4d' : h.tap ? '#ffe14a' : '#ffffff';
      this.text(text, x, y, size, fill, size * 0.26);
    }
    ctx.globalAlpha = 1;
  }

  drawLabels(dt: number, project: Project) {
    const { ctx } = this;
    this.labels = this.labels.filter((l) => (l.t += dt) < l.dur);
    for (const l of this.labels) {
      const k = l.t / l.dur;
      const p = project(l.x, l.y + easeOut(k) * 1.1, l.z);
      if (!p.s) continue;
      ctx.globalAlpha = 1 - clamp((k - 0.7) / 0.3, 0, 1);
      this.text(l.text, p.x, p.y, l.size * (0.6 + 0.4 * backOut(Math.min(1, l.t * 6))), l.color);
    }
    ctx.globalAlpha = 1;
  }

  drawWords(dt: number, project: Project) {
    const { ctx } = this;
    this.words = this.words.filter((w) => (w.t += dt) < w.dur);
    for (const w of this.words) {
      const p = project(w.x, w.y, w.z);
      if (!p.s) continue;
      const grow = backOut(Math.min(1, w.t / 0.16));
      const out = clamp((w.t - w.dur + 0.14) / 0.14, 0, 1);
      const scale = grow * (1 - out);
      if (scale <= 0.01) continue;
      const size = w.size * clamp(this.h / 460, 0.8, 1.25);
      ctx.save();
      ctx.translate(clamp(p.x, size * 1.6, this.w - size * 1.6), Math.max(size * 1.4, p.y));
      ctx.rotate(w.spin);
      ctx.scale(scale, scale);
      if (w.burst) {
        ctx.font = `${size}px ${LETTER}`;
        const half = ctx.measureText(w.text).width / 2 + size * 0.35;
        this.spiky(half * 1.25, size * 1.12, w.seed);
        ctx.translate(size * 0.09, size * 0.11);
        ctx.fillStyle = INK;
        ctx.fill();
        ctx.translate(-size * 0.09, -size * 0.11);
        this.spiky(half * 1.25, size * 1.12, w.seed);
        ctx.fillStyle = w.fill;
        ctx.fill();
        ctx.lineWidth = Math.max(2.5, size * 0.1);
        ctx.strokeStyle = INK;
        ctx.stroke();
        this.text(w.text, 0, size * 0.04, size, w.ink, size * 0.2, isPale(w.ink) ? INK : PAPER);
      } else {
        this.text(w.text, 0, 0, size, w.fill, size * 0.3);
      }
      ctx.restore();
    }
  }

  private spiky(rx: number, ry: number, seed: number) {
    const { ctx } = this;
    const n = 13;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const wob = 0.12 * Math.sin(seed + i * 12.9);
      const k = i % 2 ? 0.76 + wob * 0.4 : 1.12 + wob;
      ctx.lineTo(Math.cos(a) * rx * k, Math.sin(a) * ry * k);
    }
    ctx.closePath();
  }

  /** Speech bubble with its tail on the given spot. */
  drawBubble(dt: number, at: Spot | null) {
    const b = this.bubble;
    if (!b) return;
    b.t += dt;
    if (b.t > b.dur) {
      this.bubble = null;
      return;
    }
    if (!at || !at.s) return;
    const { ctx } = this;
    const size = clamp(this.h * 0.048, 16, 25);
    const pop = backOut(Math.min(1, b.t / 0.18)) * (1 - clamp((b.t - b.dur + 0.12) / 0.12, 0, 1));
    ctx.font = `${size}px ${LETTER}`;
    const lines = wrap(b.text, 15);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 2;
    const h = size * (1.05 * lines.length + 0.95);
    const toLeft = at.x > this.w / 2;
    const cx = clamp(at.x + (toLeft ? -1 : 1) * (w * 0.5 + 46), w / 2 + 14, this.w - w / 2 - 14);
    // Stay clear of the boss bar, which is printed over the top of the picture.
    const bar = this.w < 620 ? 112 : 128;
    const cy = Math.max(bar + h / 2 + 12, at.y);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pop, pop);
    const dir = Math.sign(at.x - cx) || 1;
    const shape = () => {
      ctx.beginPath();
      if (b.angry) this.jagged(w / 2, h / 2);
      else ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
      ctx.moveTo(dir * w * 0.3, h * 0.2);
      ctx.lineTo(dir * (w / 2 + Math.min(40, Math.abs(at.x - cx) - w / 2)), h * 0.5 + 18);
      ctx.lineTo(dir * w * 0.46, -h * 0.05);
      ctx.closePath();
    };
    shape();
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.fillStyle = b.angry ? RED : INK;
    lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 1.05 + size * 0.05));
    ctx.restore();
  }

  /** Rounded box with a shouting, saw-toothed edge. */
  private jagged(rx: number, ry: number) {
    const { ctx } = this;
    const n = 15;
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const k = i % 2 ? 1 : 1.17 + 0.05 * Math.sin(i * 7.3);
      const c = Math.cos(a);
      const d = Math.sin(a);
      ctx.lineTo(Math.sign(c) * Math.abs(c) ** 0.62 * rx * k, Math.sign(d) * Math.abs(d) ** 0.62 * ry * (i % 2 ? 1 : k + 0.1));
    }
    ctx.closePath();
  }

  drawCombo(combo: number, left: number, bonus: number) {
    if (combo > this.comboSeen) this.comboPop = 1;
    this.comboSeen = combo;
    if (combo < 4) return;
    const { ctx } = this;
    const unit = clamp(this.h / 460, 0.8, 1.25);
    const x = this.w - 58 * unit;
    const y = this.h * 0.5;
    const heat = clamp(combo / 40, 0, 1);
    const fill = heat < 0.5 ? mix(YELLOW, '#ff8a2a', heat * 2) : mix('#ff8a2a', RED, heat * 2 - 1);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.1);
    const s = (1 + this.comboPop * 0.28) * unit;
    ctx.scale(s, s);
    this.text(`×${combo}`, 0, 0, 38 + heat * 10, fill, 10);
    this.text('COMBO', 0, 27, 16, PAPER, 5);
    ctx.fillStyle = INK;
    ctx.fillRect(-29, 39, 58, 7);
    ctx.fillStyle = fill;
    ctx.fillRect(-27, 41, 54 * clamp(left, 0, 1), 3);
    this.text(`+${Math.round(bonus * 100)}% gold`, 0, 57, 14, YELLOW, 4.5);
    ctx.restore();
  }

  /** Full-panel treatments: alarm edges, speed lines, the freeze-frame border and flashes. */
  drawFrame(time: number, wall: number, frozen: number) {
    const { ctx, w, h } = this;
    const alarm = Math.max(this.alarm, wall < 30 && wall > 0 ? 0.38 + 0.2 * Math.sin(time * 7) : 0);
    if (alarm > 0.02) {
      ctx.globalAlpha = clamp(alarm, 0, 0.62);
      ctx.drawImage((this.edge ??= this.makeEdge()), 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (this.lines > 0.02) {
      const n = 26;
      const r = Math.hypot(w, h) / 2;
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = ((i + ((Math.sin(i * 91.7 + Math.floor(time * 24) * 13.1) + 1) / 2)) / n) * Math.PI * 2;
        const inner = r * lerp(1, 0.62 + 0.2 * ((i * 7) % 3) * 0.5, this.lines);
        const half = 0.012 + 0.012 * ((i * 5) % 3) * 0.5;
        ctx.moveTo(w / 2 + Math.cos(a) * inner, h * 0.46 + Math.sin(a) * inner);
        ctx.lineTo(w / 2 + Math.cos(a - half) * r * 1.1, h * 0.46 + Math.sin(a - half) * r * 1.1);
        ctx.lineTo(w / 2 + Math.cos(a + half) * r * 1.1, h * 0.46 + Math.sin(a + half) * r * 1.1);
      }
      ctx.fill();
    }
    if (frozen > 0) {
      const m = 12;
      ctx.lineWidth = 9;
      ctx.strokeStyle = INK;
      ctx.strokeRect(m, m, w - m * 2, h - m * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = PAPER;
      ctx.strokeRect(m, m, w - m * 2, h - m * 2);
      ctx.fillStyle = YELLOW;
      ctx.fillRect(m, h - m - 5, (w - m * 2) * clamp(frozen, 0, 1), 5);
    }
    if (this.flash > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${clamp(this.flash, 0, 1)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private makeEdge(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = Math.ceil(this.w);
    c.height = Math.ceil(this.h);
    const g = c.getContext('2d')!;
    const pitch = 13;
    g.fillStyle = RED;
    const reach = Math.min(this.w, this.h) * 0.15;
    for (let y = 0; y <= this.h + pitch; y += pitch) {
      for (let x = (Math.round(y / pitch) % 2) * (pitch / 2); x <= this.w + pitch; x += pitch) {
        const d = Math.min(x, y, this.w - x, this.h - y);
        const r = (1 - d / reach) * pitch * 0.72;
        if (r < 0.7) continue;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      }
    }
    return c;
  }

  /** The page turn: a slanted panel sweeps in with the next sector's title and sweeps out again. */
  drawCurtain(c: Curtain, biome: BiomeDef, world: World, colors: { base: string; accent: string }) {
    const { ctx, w, h } = this;
    const slant = h * 0.22;
    const span = w + slant * 2;
    let left = -slant;
    let right = w + slant;
    if (c.phase === 'close') left = w + slant - span * easeInOut(clamp(c.t, 0, 1));
    if (c.phase === 'open') right = w + slant - span * easeInOut(clamp(c.t, 0, 1));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(left + slant, -20);
    ctx.lineTo(right + slant, -20);
    ctx.lineTo(right - slant, h + 20);
    ctx.lineTo(left - slant, h + 20);
    ctx.closePath();
    ctx.fillStyle = colors.base;
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = PAPER;
    ctx.stroke();
    ctx.clip();

    ctx.fillStyle = lighten(colors.base, 0.14);
    const cx = w / 2;
    const cy = h * 0.5;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + c.t * 0.12;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * w * 1.5, cy + Math.sin(a) * w * 1.5);
      ctx.lineTo(cx + Math.cos(a + 0.22) * w * 1.5, cy + Math.sin(a + 0.22) * w * 1.5);
      ctx.fill();
    }
    ctx.fillStyle = darken(colors.base, 0.22);
    const pitch = 15;
    for (let y = h * 0.6; y < h + pitch; y += pitch) {
      const r = clamp((y - h * 0.6) / (h * 0.4), 0, 1) * pitch * 0.62;
      for (let x = (Math.round(y / pitch) % 2) * (pitch / 2); x < w + pitch; x += pitch) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 7);
        ctx.fill();
      }
    }

    const shown = c.phase === 'close' ? 0 : c.phase === 'hold' ? backOut(clamp(c.t / 0.22, 0, 1)) : 1;
    if (shown > 0) {
      const big = clamp(Math.min(w * 0.13, h * 0.2), 30, 84);
      ctx.font = `${big}px ${LETTER}`;
      const fit = Math.min(1, (w * 0.88) / ctx.measureText(biome.name.toUpperCase()).width);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.05);
      ctx.scale(shown * fit, shown * fit);
      this.text(biome.name.toUpperCase(), 6, big * 0.14, big, INK, big * 0.2);
      this.text(biome.name.toUpperCase(), 0, 0, big, PAPER, big * 0.2);
      ctx.restore();
      const tag = `${world.id > 1 ? `${world.name.toUpperCase()} · ` : ''}SECTOR ${biome.id}`;
      const small = clamp(big * 0.42, 17, 34);
      ctx.font = `${small}px ${LETTER}`;
      const tw = ctx.measureText(tag).width + small * 1.2;
      ctx.save();
      ctx.translate(cx, cy - big * 0.95);
      ctx.rotate(-0.05);
      ctx.scale(shown, shown);
      ctx.fillStyle = colors.accent;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.rect(-tw / 2, -small * 0.75, tw, small * 1.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.fillText(tag, 0, small * 0.06);
      ctx.restore();
      ctx.globalAlpha = clamp(shown, 0, 1);
      this.text(`Boss: ${biome.bossName}`, cx, cy + big * 0.95, small * 0.86, YELLOW, small * 0.24);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}
