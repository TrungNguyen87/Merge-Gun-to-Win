/**
 * 2D painting helpers for skies and ground textures. Everything is drawn once per sector into a
 * canvas: flat shapes, halftone dots, hard edges, the way a printed comic panel is coloured.
 */
import * as THREE from 'three';
import { mix, rgb, seeded } from './kit';

export type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export function toTexture(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

export const alpha = (c: string, a: number) => {
  const [r, g, b] = rgb(c);
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
};

/** Banded sky: flat steps rather than a smooth gradient, joined by rows of halftone dots. */
export function bandedSky(ctx: Ctx, w: number, top: number, bottom: number, colors: string[]) {
  const n = colors.length;
  const step = (bottom - top) / n;
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, top + i * step - 1, w, step + 2);
  });
  for (let i = 1; i < n; i++) {
    const y = top + i * step;
    // dots of the lower colour climbing into the band above
    halftone(ctx, 0, y - step * 0.62, w, step * 0.62, colors[i], 13, 'up');
  }
}

/** Field of dots that grow towards one edge. */
export function halftone(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, pitch: number, grow: 'up' | 'down' | 'even', max = 0.62) {
  ctx.save();
  // Dots may spill over the top and bottom, never over the sides.
  ctx.beginPath();
  ctx.rect(x, y - pitch, w, h + pitch * 2);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.beginPath();
  const rows = Math.ceil(h / (pitch * 0.5)) + 1;
  for (let r = 0; r < rows; r++) {
    const yy = y + r * pitch * 0.5;
    const t = grow === 'even' ? 0.6 : grow === 'up' ? r / rows : 1 - r / rows;
    const rad = pitch * max * t;
    if (rad < 0.5) continue;
    for (let xx = x + (r % 2 ? pitch / 2 : 0); xx < x + w + pitch; xx += pitch) {
      ctx.moveTo(xx + rad, yy);
      ctx.arc(xx, yy, rad, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.restore();
}

export function rays(ctx: Ctx, cx: number, cy: number, r: number, color: string, count: number, phase = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const a = phase + (i / count) * Math.PI * 2;
    const half = (Math.PI / count) * 0.5;
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a - half) * r, cy + Math.sin(a - half) * r);
    ctx.lineTo(cx + Math.cos(a + half) * r, cy + Math.sin(a + half) * r);
    ctx.closePath();
  }
  ctx.fill();
}

export function disc(ctx: Ctx, x: number, y: number, r: number, color: string, ink?: string, line = 5) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (ink) {
    ctx.lineWidth = line;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }
}

/** Puffy cloud with an ink rim and a shaded belly. */
export function cloud(ctx: Ctx, x: number, y: number, s: number, color: string, belly: string, ink?: string) {
  const puffs: Array<[number, number, number]> = [
    [-1.5, 0, 0.62],
    [-0.75, -0.42, 0.85],
    [0.2, -0.62, 1.05],
    [1.1, -0.28, 0.8],
    [1.75, 0.04, 0.55],
  ];
  const trace = () => {
    ctx.beginPath();
    for (const [px, py, pr] of puffs) {
      ctx.moveTo(x + (px + pr) * s, y + py * s);
      ctx.arc(x + px * s, y + py * s, pr * s, 0, Math.PI * 2);
    }
    ctx.rect(x - 1.6 * s, y - 0.1 * s, 3.5 * s, 0.62 * s);
  };
  if (ink) {
    trace();
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink;
    ctx.stroke();
  }
  trace();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  trace();
  ctx.clip();
  ctx.fillStyle = belly;
  ctx.fillRect(x - 3 * s, y + 0.16 * s, 6 * s, s);
  halftone(ctx, x - 2.2 * s, y - 0.32 * s, 4.6 * s, 0.5 * s, belly, Math.max(8, s * 0.17), 'up');
  ctx.restore();
}

/** Row of city blocks with lit windows. */
export function skyline(ctx: Ctx, w: number, base: number, o: { color: string; lit?: string; min: number; max: number; seed: number; ink?: string; spires?: boolean }) {
  const rnd = seeded(o.seed);
  let x = -40;
  while (x < w + 40) {
    const bw = 34 + rnd() * 58;
    // lower towards the middle so the road's vanishing point stays open
    const open = Math.min(1, Math.abs(x + bw / 2 - w / 2) / (w * 0.16)) * 0.65 + 0.35;
    const bh = (o.min + rnd() * (o.max - o.min)) * open;
    ctx.fillStyle = o.color;
    ctx.fillRect(x, base - bh, bw, bh + 4);
    if (o.spires && rnd() > 0.55) {
      ctx.beginPath();
      ctx.moveTo(x + bw * 0.3, base - bh);
      ctx.lineTo(x + bw * 0.5, base - bh - 36 - rnd() * 30);
      ctx.lineTo(x + bw * 0.7, base - bh);
      ctx.fill();
    } else if (rnd() > 0.6) {
      ctx.fillRect(x + bw * 0.42, base - bh - 24, 4, 24);
    }
    if (o.ink) {
      ctx.fillStyle = o.ink;
      ctx.fillRect(x, base - bh, 3, bh);
      ctx.fillRect(x, base - bh, bw, 3);
    }
    if (o.lit) {
      ctx.fillStyle = o.lit;
      for (let wy = base - bh + 10; wy < base - 8; wy += 15) {
        for (let wx = x + 8; wx < x + bw - 8; wx += 13) if (rnd() > 0.55) ctx.fillRect(wx, wy, 6, 8);
      }
    }
    x += bw + (rnd() > 0.7 ? 6 : 0);
  }
}

/** Jagged mountain / dune / crystal line. */
export function ridge(ctx: Ctx, w: number, base: number, o: { color: string; min: number; max: number; seed: number; step: number; smooth?: boolean; light?: string; ink?: string }) {
  const rnd = seeded(o.seed);
  const pts: Array<[number, number]> = [];
  for (let x = -o.step; x <= w + o.step; x += o.step * (0.6 + rnd() * 0.8)) {
    const open = Math.min(1, Math.abs(x - w / 2) / (w * 0.2)) * 0.6 + 0.4;
    pts.push([x, base - (o.min + rnd() * (o.max - o.min)) * open]);
  }
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-80, base + 6);
    pts.forEach(([x, y], i) => {
      if (o.smooth && i > 0) {
        const [px, py] = pts[i - 1];
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      } else {
        ctx.lineTo(x, y);
        if (!o.smooth) ctx.lineTo(x + o.step * 0.32, base - (base - y) * 0.36);
      }
    });
    ctx.lineTo(w + 120, base + 6);
    ctx.closePath();
  };
  path();
  if (o.ink) {
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = o.ink;
    ctx.stroke();
  }
  ctx.fillStyle = o.color;
  ctx.fill();
  if (o.light && !o.smooth) {
    ctx.fillStyle = o.light;
    for (const [x, y] of pts) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - o.step * 0.1, base);
      ctx.lineTo(x - o.step * 0.36, base);
      ctx.lineTo(x - o.step * 0.12, y + (base - y) * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function stars(ctx: Ctx, w: number, h: number, count: number, seed: number, color = '#ffffff') {
  const rnd = seeded(seed);
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    // clear of the top edge, whose colour is stretched upwards on tall screens
    const y = 10 + rnd() * (h - 10);
    const s = 1.5 + rnd() * rnd() * 7;
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.quadraticCurveTo(x, y, x + s, y);
    ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y);
    ctx.quadraticCurveTo(x, y, x, y - s);
    ctx.fill();
  }
}

/** Loose scatter of flat splats: puddles, stains, snow patches. */
export function splats(ctx: Ctx, w: number, h: number, count: number, size: number, color: string, seed: number, squash = 1) {
  const rnd = seeded(seed);
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = size * (0.4 + rnd() * 0.9);
    // drawn at wrapped positions too, so the texture tiles without seams
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      ctx.beginPath();
      for (let k = 0; k <= 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const rr = r * (0.8 + 0.2 * Math.sin(a * 3 + i) + 0.1 * Math.sin(a * 5 + i * 2));
        const px = x + ox + Math.cos(a) * rr * squash;
        const py = y + oy + Math.sin(a) * rr;
        if (k) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.fill();
    }
  }
}

export function cracks(ctx: Ctx, w: number, h: number, count: number, color: string, width: number, seed: number) {
  const rnd = seeded(seed);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < count; i++) {
    let x = rnd() * w;
    let y = 40 + rnd() * (h - 80);
    let a = rnd() * Math.PI * 2;
    ctx.lineWidth = width * (0.6 + rnd() * 0.8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      a += (rnd() - 0.5) * 1.5;
      x += Math.cos(a) * 26;
      y += Math.sin(a) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

/** Regular slabs with a bright edge and an ink seam. */
export function tiles(ctx: Ctx, w: number, h: number, cols: number, rows: number, colors: string[], seam: string, seed: number, offset = false, line = 5) {
  const rnd = seeded(seed);
  const tw = w / cols;
  const th = h / rows;
  for (let r = 0; r < rows; r++) {
    const shift = offset && r % 2 ? tw / 2 : 0;
    for (let c = -1; c < cols + 1; c++) {
      const x = c * tw + shift;
      const col = colors[Math.floor(rnd() * colors.length)];
      ctx.fillStyle = col;
      ctx.fillRect(x, r * th, tw, th);
      ctx.fillStyle = alpha('#ffffff', 0.22);
      ctx.fillRect(x + line, r * th + line, tw - line * 2, 4);
      ctx.fillStyle = seam;
      ctx.fillRect(x, r * th, tw, line);
      ctx.fillRect(x, r * th, line, th);
    }
  }
}

export function dashes(ctx: Ctx, x: number, h: number, width: number, on: number, off: number, color: string) {
  ctx.fillStyle = color;
  for (let y = off / 2; y < h; y += on + off) ctx.fillRect(x - width / 2, y, width, on);
}

export function hazard(ctx: Ctx, x: number, y: number, w: number, h: number, a: string, b: string, step: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = a;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = b;
  for (let k = -h; k < h + step; k += step) {
    ctx.beginPath();
    ctx.moveTo(x, y + k);
    ctx.lineTo(x + w, y + k - w);
    ctx.lineTo(x + w, y + k - w + step / 2);
    ctx.lineTo(x, y + k + step / 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export const tone = (a: string, b: string, t: number) => mix(a, b, t);
