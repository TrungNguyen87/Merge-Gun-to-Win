/**
 * Wave function collapse. Hand-made tiles of 3×3 cells are laid side by side, and two tiles may only
 * touch where the three cells along the shared edge look the same: a road runs on into a road, a wall
 * into a wall. Every place starts as "could be any tile". The place with the fewest options left gets
 * one of them, everything that no longer fits around it is struck out, and so on. When a place runs
 * out of options the whole attempt is thrown away and starts over.
 */
import { weighted } from './rng';
import type { Rng } from './rng';

export interface TileDef {
  /** three rows of three cells, far row first */
  art: [string, string, string];
  weight: number;
}

interface Oriented {
  art: string[];
  weight: number;
  /** cells along the far, right, near and left edge */
  edges: [string, string, string, string];
}

export interface TileSet {
  tiles: Oriented[];
  /** fits[side][tile] is the set of tiles that may stand on that side, as bits */
  fits: Uint32Array[][];
  words: number;
}

const turned = (art: string[]) => [0, 1, 2].map((r) => [2, 1, 0].map((c) => art[c][r]).join(''));

/** Adds the quarter turns of every tile and works out who can stand next to whom. */
export function tileSet(defs: TileDef[]): TileSet {
  const tiles: Oriented[] = [];
  for (const def of defs) {
    const looks: string[][] = [];
    let art: string[] = def.art;
    for (let i = 0; i < 4; i++) {
      if (!looks.some((l) => l.join() === art.join())) looks.push(art);
      art = turned(art);
    }
    for (const look of looks) {
      const column = (c: number) => look.map((row) => row[c]).join('');
      tiles.push({ art: look, weight: def.weight / looks.length, edges: [look[0], column(2), look[2], column(0)] });
    }
  }
  const words = Math.ceil(tiles.length / 32);
  const fits = [0, 1, 2, 3].map((side) =>
    tiles.map((tile) => {
      const set = new Uint32Array(words);
      tiles.forEach((other, i) => {
        if (tile.edges[side] === other.edges[(side + 2) % 4]) set[i >> 5] |= 1 << (i & 31);
      });
      return set;
    })
  );
  return { tiles, fits, words };
}

const bits = (n: number) => {
  let v = n - ((n >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
};

/** Lays `cols` × `rows` tiles. Returns the tile numbers, near row first, or null when it never worked out. */
export function collapse(set: TileSet, cols: number, rows: number, rnd: Rng, tries = 20): Int16Array | null {
  for (let i = 0; i < tries; i++) {
    const done = attempt(set, cols, rows, rnd);
    if (done) return done;
  }
  return null;
}

function attempt({ tiles, fits, words }: TileSet, cols: number, rows: number, rnd: Rng): Int16Array | null {
  const size = cols * rows;
  const wave = new Uint32Array(size * words);
  for (let i = 0; i < size; i++) for (let t = 0; t < tiles.length; t++) wave[i * words + (t >> 5)] |= 1 << (t & 31);
  const left = new Int16Array(size).fill(tiles.length);
  const result = new Int16Array(size).fill(-1);
  const weights = new Float64Array(tiles.length);

  for (let placed = 0; placed < size; placed++) {
    // The most constrained place goes next; ties are broken at random.
    let at = -1;
    let least = Infinity;
    for (let i = 0; i < size; i++) {
      if (result[i] >= 0) continue;
      const score = left[i] + rnd() * 0.5;
      if (score < least) {
        least = score;
        at = i;
      }
    }
    for (let t = 0; t < tiles.length; t++) weights[t] = wave[at * words + (t >> 5)] & (1 << (t & 31)) ? tiles[t].weight : 0;
    const tile = weighted(rnd, weights);
    result[at] = tile;
    left[at] = 1;
    for (let w = 0; w < words; w++) wave[at * words + w] = 0;
    wave[at * words + (tile >> 5)] = 1 << (tile & 31);

    const queue = [at];
    while (queue.length) {
      const i = queue.pop()!;
      const c = i % cols;
      const r = (i - c) / cols;
      for (let side = 0; side < 4; side++) {
        const nc = c + (side === 1 ? 1 : side === 3 ? -1 : 0);
        const nr = r + (side === 0 ? 1 : side === 2 ? -1 : 0);
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const n = nr * cols + nc;
        let changed = false;
        let count = 0;
        for (let w = 0; w < words; w++) {
          let allowed = 0;
          for (let v = 0; v < words; v++) {
            let rest = wave[i * words + v];
            while (rest) {
              const low = rest & -rest;
              allowed |= fits[side][v * 32 + 31 - Math.clz32(low)][w];
              rest ^= low;
            }
          }
          const before = wave[n * words + w];
          const after = (before & allowed) >>> 0;
          if (after !== before) {
            wave[n * words + w] = after;
            changed = true;
          }
          count += bits(after);
        }
        if (!count) return null;
        if (changed) {
          left[n] = count;
          queue.push(n);
        }
      }
    }
  }
  return result;
}
