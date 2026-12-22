/**
 * Perlin and simplex noise: smooth hills instead of static. Both are gradient noise. Perlin blends
 * the four corners of a square, simplex the three corners of a triangle, which hides the grid.
 */
import { random, shuffle } from './rng';

export type Noise = (x: number, y: number) => number;

const D = 0.7071067811865476;
const GRADIENTS = [1, 0, -1, 0, 0, 1, 0, -1, D, D, -D, D, D, -D, -D, -D];

/** Shuffled bytes, twice over so that lookups never have to wrap. */
function permutation(seed: number): Uint8Array {
  const order = shuffle(random(seed), Array.from({ length: 256 }, (_, i) => i));
  return Uint8Array.from({ length: 512 }, (_, i) => order[i & 255]);
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Classic Perlin noise, about -1..1. */
export function perlin(seed: number): Noise {
  const perm = permutation(seed);
  const corner = (xi: number, yi: number, xf: number, yf: number) => {
    const g = (perm[perm[xi & 255] + (yi & 255)] & 7) * 2;
    return GRADIENTS[g] * xf + GRADIENTS[g + 1] * yf;
  };
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = fade(xf);
    const near = corner(xi, yi, xf, yf) * (1 - u) + corner(xi + 1, yi, xf - 1, yf) * u;
    const far = corner(xi, yi + 1, xf, yf - 1) * (1 - u) + corner(xi + 1, yi + 1, xf - 1, yf - 1) * u;
    const v = fade(yf);
    return (near * (1 - v) + far * v) * 1.4;
  };
}

/** How far the square grid is squashed to turn it into triangles, and back. */
const SKEW = 0.3660254037844386;
const UNSKEW = 0.21132486540518713;

/** Simplex noise, about -1..1. */
export function simplex(seed: number): Noise {
  const perm = permutation(seed);
  const corner = (i: number, j: number, x: number, y: number) => {
    const t = 0.5 - x * x - y * y;
    if (t <= 0) return 0;
    const g = (perm[perm[i & 255] + (j & 255)] & 7) * 2;
    return t * t * t * t * (GRADIENTS[g] * x + GRADIENTS[g + 1] * y);
  };
  return (x, y) => {
    const s = (x + y) * SKEW;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * UNSKEW;
    const x0 = x - i + t;
    const y0 = y - j + t;
    const right = x0 > y0 ? 1 : 0;
    const mid = corner(i + right, j + 1 - right, x0 - right + UNSKEW, y0 - 1 + right + UNSKEW);
    return 99 * (corner(i, j, x0, y0) + mid + corner(i + 1, j + 1, x0 - 1 + 2 * UNSKEW, y0 - 1 + 2 * UNSKEW));
  };
}

/** Several octaves on top of each other: big hills with small bumps. */
export function fbm(noise: Noise, octaves: number): Noise {
  return (x, y) => {
    let sum = 0;
    let size = 1;
    let total = 0;
    for (let o = 0; o < octaves; o++) {
      const zoom = 1 << o;
      sum += noise(x * zoom + o * 17.3, y * zoom - o * 9.1) * size;
      total += size;
      size /= 2;
    }
    return sum / total;
  };
}

/** The level below which `share` of all values lie, so that "a fifth is water" really means a fifth. */
export function levelFor(values: ArrayLike<number>, share: number): number {
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(share * sorted.length)))];
}
