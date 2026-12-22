/**
 * Eighteen ways to turn the six algorithms into a road. A recipe only makes a rough draft: whether
 * villains get through and the squad has something to shoot at is settled afterwards in generate.ts.
 */
import { partition } from './bsp';
import type { Room } from './bsp';
import { caves } from './cellular';
import { rewrite, trace } from './lsystem';
import type { Rules } from './lsystem';
import { fbm, levelFor, perlin, simplex } from './noise';
import { BARREL, COLS, CRATE, FLOOR, LOW, MUD, POOL, WALL, groups } from './road';
import { between, pick, weighted } from './rng';
import type { Rng } from './rng';
import { wander } from './walk';
import { collapse, tileSet } from './wfc';
import type { TileDef } from './wfc';

export type MapKind = 'noise' | 'wfc' | 'bsp' | 'cellular' | 'walk' | 'lsystem';

export const KINDS: MapKind[] = ['noise', 'wfc', 'bsp', 'cellular', 'walk', 'lsystem'];

/** `algorithm` reads on after "made with". */
export const KIND_INFO: Record<MapKind, { label: string; algorithm: string; made: string }> = {
  noise: { label: 'Landscape', algorithm: 'Perlin and simplex noise', made: 'Two noise fields decide where the ground sinks into water and where rock breaks through.' },
  wfc: { label: 'Town', algorithm: 'wave function collapse', made: 'Small street tiles snap together wherever their edges match, until the whole road is filled.' },
  bsp: { label: 'Compound', algorithm: 'binary space partitioning', made: 'The plan is cut in two again and again, and every cut gets a wall with a door in it.' },
  cellular: { label: 'Cave', algorithm: 'cellular automata', made: 'Random static melts into caves and coastlines as every cell copies its neighbours.' },
  walk: { label: 'Tunnel', algorithm: 'a random walk', made: 'Dizzy diggers stagger through solid ground and leave tunnels and pits behind.' },
  lsystem: { label: 'Branches', algorithm: 'an L-system', made: 'One short word grows by simple rules into rivers, hedges and side roads that fork.' },
};

export interface Draft {
  cells: Uint8Array;
  rows: number;
  rnd: Rng;
  /** 0 is an empty road, 1 is as crowded as it gets */
  density: number;
}

export interface Recipe {
  id: string;
  kind: MapKind;
  build(d: Draft): void;
}

const seedOf = (rnd: Rng) => Math.floor(rnd() * 4294967296);

/** One value per cell. */
function field(rows: number, value: (c: number, r: number) => number): Float64Array {
  const out = new Float64Array(rows * COLS);
  for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) out[r * COLS + c] = value(c, r);
  return out;
}

/** Gives every separate lump of a mask one material, with the chances taken from `mixOf`. */
function cast(d: Draft, solid: (i: number) => boolean, materials: number[], chances: number[]) {
  for (const lump of groups(d.cells.length, solid)) {
    const tile = materials[weighted(d.rnd, chances)];
    for (const i of lump) d.cells[i] = tile;
  }
}

/** Big lumps would be one endless wall, so their height changes along the way like real terrain. */
function layer(d: Draft, solid: (i: number) => boolean, tallShare: number, low = LOW) {
  const height = simplex(seedOf(d.rnd));
  const h = field(d.rows, (c, r) => height(c * 0.16, r * 0.16));
  const level = levelFor(h, 1 - tallShare);
  for (let i = 0; i < d.cells.length; i++) if (solid(i)) d.cells[i] = h[i] > level ? WALL : low;
}

// ---------------------------------------------------------------- Perlin and simplex noise

const lakes: Recipe = {
  id: 'lakes',
  kind: 'noise',
  build(d) {
    const ground = fbm(perlin(seedOf(d.rnd)), 2);
    const stone = simplex(seedOf(d.rnd));
    const h = field(d.rows, (c, r) => ground(c * 0.16, r * 0.15));
    const s = field(d.rows, (c, r) => stone(c * 0.15, r * 0.15));
    const water = levelFor(h, 0.04 + 0.21 * d.density);
    const shore = levelFor(h, 0.09 + 0.25 * d.density);
    const rock = levelFor(s, 1 - 0.13 * d.density);
    const scree = levelFor(s, 1 - 0.2 * d.density);
    for (let i = 0; i < d.cells.length; i++) {
      d.cells[i] = h[i] <= water ? POOL : s[i] > rock ? WALL : s[i] > scree ? LOW : h[i] <= shore ? MUD : FLOOR;
    }
  },
};

const river: Recipe = {
  id: 'river',
  kind: 'noise',
  build(d) {
    const bed = simplex(seedOf(d.rnd));
    const depth = perlin(seedOf(d.rnd));
    const stone = simplex(seedOf(d.rnd));
    // A river runs where the noise crosses zero, which is always one unbroken line.
    const w = field(d.rows, (c, r) => Math.abs(bed(c * 0.075, r * 0.05)));
    const s = field(d.rows, (c, r) => stone(c * 0.15, r * 0.15));
    const water = levelFor(w, 0.05 + 0.2 * d.density);
    const bank = levelFor(w, 0.1 + 0.23 * d.density);
    const rock = levelFor(s, 1 - 0.1 * d.density);
    const scree = levelFor(s, 1 - 0.17 * d.density);
    for (let r = 0; r < d.rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        const ford = depth(c * 0.12, r * 0.22) > 0.3;
        d.cells[i] = w[i] <= water ? (ford ? MUD : POOL) : s[i] > rock ? WALL : s[i] > scree ? LOW : w[i] <= bank ? MUD : FLOOR;
      }
    }
  },
};

const ridges: Recipe = {
  id: 'ridges',
  kind: 'noise',
  build(d) {
    const crest = simplex(seedOf(d.rnd));
    const slant = d.rnd() < 0.5 ? 0.6 : -0.6;
    // Stretched along one direction, hills turn into long slanting ridges.
    const h = field(d.rows, (c, r) => crest((c * slant + r) * 0.16, (c - r * slant) * 0.05));
    const low = levelFor(h, 1 - (0.06 + 0.24 * d.density));
    const high = levelFor(h, 1 - (0.02 + 0.11 * d.density));
    const wet = levelFor(h, 0.09);
    for (let i = 0; i < d.cells.length; i++) d.cells[i] = h[i] > high ? WALL : h[i] > low ? LOW : h[i] < wet ? MUD : FLOOR;
  },
};

// ---------------------------------------------------------------- wave function collapse

const PLAZA: TileDef = { art: ['...', '...', '...'], weight: 2.2 };
const HOUSES: TileDef[] = [
  { art: ['###', '###', '###'], weight: 0.5 },
  { art: ['#..', '#..', '#..'], weight: 3 },
  { art: ['#..', '...', '...'], weight: 2.6 },
  { art: ['###', '#..', '#..'], weight: 0.6 },
  { art: ['...', '.B.', '...'], weight: 0.35 },
];
const FENCES: TileDef[] = [
  { art: ['.=.', '.=.', '.=.'], weight: 2.6 },
  { art: ['.=.', '.==', '...'], weight: 2.2 },
  { art: ['.=.', '.=.', '...'], weight: 1.4 },
  { art: ['.=.', '.==', '.=.'], weight: 0.6 },
  { art: ['.=.', '...', '.=.'], weight: 1.2 },
];
const WATER: TileDef[] = [
  { art: ['.~.', '.~.', '.~.'], weight: 3 },
  { art: ['.~.', '.~~', '...'], weight: 2 },
  { art: ['.~.', '~~~', '...'], weight: 0.5 },
  { art: ['.~.', '.,.', '.~.'], weight: 1.6 },
  { art: ['.~.', '.~.', '...'], weight: 0.6 },
];
const STORES: TileDef[] = [
  { art: ['...', '.x.', '...'], weight: 1 },
  { art: ['x..', 'x..', 'x..'], weight: 0.8 },
  { art: ['x..', '...', '...'], weight: 1.2 },
];
const lighter = (list: TileDef[], by: number) => list.map((t) => ({ ...t, weight: t.weight * by }));

const TOWN = tileSet([PLAZA, ...HOUSES, ...lighter(FENCES, 0.18), ...lighter(STORES, 0.4)]);
const YARDS = tileSet([PLAZA, ...FENCES, ...STORES, ...lighter(HOUSES, 0.12)]);
const CANALS = tileSet([PLAZA, ...WATER, ...lighter(HOUSES, 0.45), ...lighter(STORES, 0.3)]);

const INK: Record<string, number> = { '.': FLOOR, '#': WALL, '=': LOW, '~': POOL, x: CRATE, B: BARREL, ',': MUD };

function lay(d: Draft, set: ReturnType<typeof tileSet>) {
  const cols = COLS / 3;
  const rows = Math.ceil(d.rows / 3);
  const plan = collapse(set, cols, rows, d.rnd);
  if (!plan) return;
  plan.forEach((tile, i) => {
    const c = (i % cols) * 3;
    const r = Math.floor(i / cols) * 3;
    set.tiles[tile].art.forEach((row, far) => {
      const at = r + 2 - far;
      if (at < d.rows) for (let k = 0; k < 3; k++) d.cells[at * COLS + c + k] = INK[row[k]];
    });
  });
}

const town: Recipe = {
  id: 'town',
  kind: 'wfc',
  build(d) {
    lay(d, TOWN);
    // Not every house is tall: some are walls you can shoot over, some are stacks of crates.
    cast(d, (i) => d.cells[i] === WALL, [WALL, LOW, CRATE], [0.5, 0.36, 0.14]);
  },
};

const yards: Recipe = { id: 'yards', kind: 'wfc', build: (d) => lay(d, YARDS) };

const canals: Recipe = {
  id: 'canals',
  kind: 'wfc',
  build(d) {
    lay(d, CANALS);
    cast(d, (i) => d.cells[i] === WALL, [WALL, LOW, CRATE], [0.5, 0.4, 0.1]);
  },
};

// ---------------------------------------------------------------- binary space partitioning

const rooms: Recipe = {
  id: 'rooms',
  kind: 'bsp',
  build(d) {
    const { rooms: list, cuts } = partition(COLS, d.rows, d.rnd, { minW: 3, minH: 4, maxH: 11, stop: 0.12 });
    for (const cut of cuts) {
      const tile = pick(d.rnd, cut.upright ? [WALL, LOW, LOW] : [WALL, LOW, CRATE, LOW]);
      for (let k = cut.from; k <= cut.to; k++) d.cells[cut.upright ? k * COLS + cut.at : cut.at * COLS + k] = tile;
    }
    // Doors come last, when all walls stand, so that none opens onto the end of another wall.
    for (const cut of cuts) {
      const free: number[] = [];
      for (let k = cut.from; k < cut.to; k++) {
        const clear = [0, 1].every((n) => {
          const i = cut.upright ? (k + n) * COLS + cut.at : cut.at * COLS + k + n;
          const side = cut.upright ? 1 : COLS;
          return d.cells[i - side] === FLOOR && d.cells[i + side] === FLOOR;
        });
        if (clear) free.push(k);
      }
      const doors = cut.to - cut.from > 7 ? 2 : 1;
      for (let n = 0; n < doors && free.length; n++) {
        const k = pick(d.rnd, free);
        for (let w = 0; w < (cut.upright ? 2 : between(d.rnd, 2, 3)); w++) if (k + w <= cut.to) d.cells[cut.upright ? (k + w) * COLS + cut.at : cut.at * COLS + k + w] = FLOOR;
      }
    }
    for (const room of list) furnishRoom(d, room);
  },
};

function furnishRoom(d: Draft, room: Room) {
  if (room.w < 4 || room.h < 4 || d.rnd() > 0.55 * d.density + 0.15) return;
  const c = room.c + between(d.rnd, 1, room.w - 3);
  const r = room.r + between(d.rnd, 1, room.h - 3);
  const tile = pick(d.rnd, [POOL, CRATE, LOW, BARREL]);
  if (tile === BARREL) d.cells[r * COLS + c] = BARREL;
  else for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) d.cells[(r + y) * COLS + c + x] = tile;
}

const blocks: Recipe = {
  id: 'blocks',
  kind: 'bsp',
  build(d) {
    const { rooms: list } = partition(COLS, d.rows, d.rnd, { minW: 3, minH: 3, maxH: 8, stop: 0.18 });
    // The other way round: the rooms are solid and the cuts between them are the streets.
    for (const room of list) {
      if (d.rnd() > 0.45 + 0.5 * d.density) continue;
      const tile = [WALL, LOW, POOL, CRATE][weighted(d.rnd, [0.34, 0.34, 0.2, 0.12])];
      const right = room.c + room.w < COLS ? 1 : 0;
      const left = room.c > 0 && room.w > 3 ? 1 : 0;
      const far = room.h > 3 ? 1 : 0;
      for (let r = room.r + far; r < room.r + room.h; r++) for (let c = room.c + left; c < room.c + room.w - right; c++) d.cells[r * COLS + c] = tile;
    }
  },
};

const gates: Recipe = {
  id: 'gates',
  kind: 'bsp',
  build(d) {
    // Only cuts across the road: a row of checkpoints with doors on changing sides.
    const { cuts } = partition(COLS, d.rows, d.rnd, { minW: COLS, minH: 3, maxH: 6, stop: 0.1 });
    let side = d.rnd() < 0.5;
    for (const cut of cuts.sort((a, b) => a.at - b.at)) {
      const tile = [WALL, LOW, CRATE, POOL][weighted(d.rnd, [0.36, 0.36, 0.12, 0.16])];
      const wide = between(d.rnd, 3, 5);
      const at = side ? between(d.rnd, 0, 2) : COLS - wide - between(d.rnd, 0, 2);
      const second = d.rnd() < 0.4 ? (at + COLS / 2) % COLS : -9;
      const thick = d.rnd() < 0.3 && cut.at + 1 < d.rows ? 2 : 1;
      for (let c = 0; c < COLS; c++) {
        if ((c >= at && c < at + wide) || (c >= second && c < second + 2)) continue;
        for (let r = 0; r < thick; r++) d.cells[(cut.at + r) * COLS + c] = tile;
      }
      side = d.rnd() < 0.8 ? !side : side;
    }
  },
};

// ---------------------------------------------------------------- cellular automata

const cave: Recipe = {
  id: 'cave',
  kind: 'cellular',
  build(d) {
    const rock = caves(COLS, d.rows, d.rnd, { fill: 0.37 + 0.09 * d.density, steps: 3, birth: 5, survive: 4, walled: d.rnd() < 0.3 });
    layer(d, (i) => rock[i] === 1, 0.42);
    cast(d, (i) => d.cells[i] === LOW, [LOW, POOL, CRATE], [0.6, 0.3, 0.1]);
  },
};

const isles: Recipe = {
  id: 'isles',
  kind: 'cellular',
  build(d) {
    // Here the automaton grows the land, and what is left over is water with a shallow rim.
    const land = caves(COLS, d.rows, d.rnd, { fill: 0.64 - 0.13 * d.density, steps: 3, birth: 5, survive: 4 });
    const near = (i: number, c: number) => (c > 0 && land[i - 1]) || (c < COLS - 1 && land[i + 1]) || land[i - COLS] || land[i + COLS];
    for (let i = 0; i < d.cells.length; i++) d.cells[i] = land[i] ? FLOOR : near(i, i % COLS) && d.rnd() < 0.22 ? MUD : POOL;
    const stone = simplex(seedOf(d.rnd));
    const s = field(d.rows, (c, r) => stone(c * 0.17, r * 0.17));
    const level = levelFor(s, 1 - 0.13 * d.density);
    cast(d, (i) => land[i] === 1 && s[i] > level, [WALL, LOW], [0.6, 0.4]);
  },
};

const rubble: Recipe = {
  id: 'rubble',
  kind: 'cellular',
  build(d) {
    const rock = caves(COLS, d.rows, d.rnd, { fill: 0.24 + 0.13 * d.density, steps: 2, birth: 5, survive: 3 });
    cast(d, (i) => rock[i] === 1, [WALL, LOW, CRATE], [0.42, 0.42, 0.16]);
  },
};

// ---------------------------------------------------------------- random walk

const tunnels: Recipe = {
  id: 'tunnels',
  kind: 'walk',
  build(d) {
    const dug = wander(COLS, d.rows, d.rnd, { walkers: d.density > 0.6 ? 2 : 3, drift: 0.42, stride: 0.55, brush: 2, pits: 0.012, pitSize: 2 });
    layer(d, (i) => !dug[i], 0.36);
  },
};

const trenches: Recipe = {
  id: 'trenches',
  kind: 'walk',
  build(d) {
    const dug = wander(COLS, d.rows, d.rnd, { walkers: 3, drift: 0.3, stride: 0.7, brush: 2 });
    const ditch = wander(COLS, d.rows, d.rnd, { walkers: 1, drift: 0.35, stride: 0.6, brush: 1 });
    layer(d, (i) => !dug[i], 0.14);
    for (let i = 0; i < d.cells.length; i++) if (ditch[i] && d.cells[i] === FLOOR) d.cells[i] = MUD;
  },
};

const pits: Recipe = {
  id: 'pits',
  kind: 'walk',
  build(d) {
    const dug = wander(COLS, d.rows, d.rnd, { walkers: 2, drift: 0.5, stride: 0.5, brush: 2, pits: 0.05, pitSize: d.density > 0.75 ? 2 : 3 });
    layer(d, (i) => !dug[i], 0.45, d.rnd() < 0.5 ? LOW : POOL);
  },
};

// ---------------------------------------------------------------- L-systems

/** Draws a grown word onto the road, `wide` cells across and a little thinner after every fork. */
function draw(d: Draft, word: string, start: { x: number; y: number; heading: number }, wide: number, paint: (i: number, depth: number) => void) {
  for (const t of trace(word, { ...start, step: 1, turn: 2 })) {
    const w = t.depth > 0 ? Math.max(1, wide - 1) : wide;
    for (let k = 0; k <= 2; k++) {
      const x = t.x0 + ((t.x1 - t.x0) * k) / 2;
      const y = t.y0 + ((t.y1 - t.y0) * k) / 2;
      for (let dc = 0; dc < w; dc++) {
        const c = Math.floor(x + dc - (w - 1) / 2);
        const r = Math.floor(y);
        if (c >= 0 && c < COLS && r >= 0 && r < d.rows) paint(r * COLS + c, t.depth);
      }
    }
  }
}

/** T is the trunk, which always comes back to its heading; B is a branch that keeps forking. */
const DELTA: Rules = {
  T: [[3, 'FF[+!B]FT'], [3, 'FF[-!B]FT'], [2, 'F+FF-FT'], [2, 'F-FF+FT']],
  B: [[3, 'FF+FFB'], [3, 'FF-FFB'], [2, 'FF[+FB]FFB'], [1, 'FFF']],
};

const delta: Recipe = {
  id: 'delta',
  kind: 'lsystem',
  build(d) {
    const word = rewrite('T', DELTA, Math.ceil(d.rows / 3.4), d.rnd);
    const heading = 8;
    draw(d, word, { x: between(d.rnd, 4, 8), y: d.rows - 0.5, heading }, d.density > 0.55 ? 2 : 1, (i) => (d.cells[i] = POOL));
    const stone = simplex(seedOf(d.rnd));
    const s = field(d.rows, (c, r) => stone(c * 0.16, r * 0.16));
    const level = levelFor(s, 1 - 0.15 * d.density);
    cast(d, (i) => d.cells[i] === FLOOR && s[i] > level, [WALL, LOW], [0.55, 0.45]);
  },
};

const HEDGE: Rules = {
  H: [[3, 'FF[+!K]FH'], [3, 'FF[-!K]FH'], [2, 'FFF+H'], [2, 'FFF-H'], [1, 'FF']],
  K: [[3, 'FFK'], [2, 'FF+FK'], [2, 'FF-FK'], [2, 'FF']],
};

const hedges: Recipe = {
  id: 'hedges',
  kind: 'lsystem',
  build(d) {
    // Hedges reach in from both sides and fork on their way across.
    const gap = 8 - 3.4 * d.density;
    let left = d.rnd() < 0.5;
    for (let r = 4; r < d.rows; r += between(d.rnd, Math.floor(gap) - 2, Math.ceil(gap))) {
      const word = rewrite('H', HEDGE, between(d.rnd, 2, 3), d.rnd);
      const tile = pick(d.rnd, [WALL, LOW, LOW, LOW, CRATE]);
      draw(d, word, { x: left ? 0.5 : COLS - 0.5, y: r + 0.5, heading: left ? pick(d.rnd, [2, 4, 4, 6]) : pick(d.rnd, [10, 12, 12, 14]) }, 1, (i) => (d.cells[i] = tile));
      left = d.rnd() < 0.85 ? !left : left;
    }
  },
};

const STREETS: Rules = {
  T: [[3, 'FFF[++!S]FT'], [3, 'FFF[--!S]FT'], [2, 'FFF[++!S][--!S]FT'], [2, 'F+FFF-FT'], [2, 'F-FFF+FT']],
  S: [[3, 'FFFFS'], [1, 'FFF++FFFF'], [1, 'FFF--FFFF'], [1, 'FFFFFF']],
};

const streets: Recipe = {
  id: 'streets',
  kind: 'lsystem',
  build(d) {
    const road = new Uint8Array(d.cells.length);
    for (const x of d.density > 0.6 ? [between(d.rnd, 3, 8)] : [between(d.rnd, 2, 4), between(d.rnd, 7, 9)]) {
      const word = rewrite('T', STREETS, Math.ceil(d.rows / 4), d.rnd);
      draw(d, word, { x, y: d.rows - 0.5, heading: 8 }, 3, (i) => (road[i] = 1));
    }
    // Between the roads stands whatever the town could afford, or nothing at all.
    cast(d, (i) => !road[i], [WALL, LOW, POOL, CRATE, FLOOR], [0.3, 0.3, 0.14, 0.08, 0.18]);
  },
};

/** Three of each family, always in this order. */
export const RECIPES: Recipe[] = [lakes, river, ridges, town, yards, canals, rooms, blocks, gates, cave, isles, rubble, tunnels, trenches, pits, delta, hedges, streets];
