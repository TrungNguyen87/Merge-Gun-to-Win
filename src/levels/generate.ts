/**
 * From a rough draft to a road worth fighting on. Every level goes through the same steps:
 *
 *   1. a recipe draws the draft                       (recipes.ts)
 *   2. crumbs are swept away and the ground in front of the barricade is cleared
 *   3. crowded maps get a few squares, and blocked roads are opened: gaps in walls, fords through water
 *   4. walls that hide the villains for too long are lowered
 *   5. the result is measured, and the best of a few attempts wins
 *   6. crates, barrels and mud are added where they matter
 */
import { ARENA_ROWS, BARREL, CELL, COLS, CRATE, FLOOR, LOW, MUD, MUD_PACE, POOL, STOP_ROWS, TAIL_ROWS, WALL, flow, groups, isOpen, isTall, reachable, sight } from './road';
import type { Flow } from './road';
import { RECIPES } from './recipes';
import type { Recipe } from './recipes';
import { between, mix, random } from './rng';
import type { Rng } from './rng';

export interface MapStats {
  /** shares of the fought-over ground, 0..1 */
  blocked: number;
  tall: number;
  water: number;
  /** how much longer than a straight line the villains have to walk */
  detour: number;
  /** share of their way on which the squad can shoot at them */
  open: number;
  crates: number;
  barrels: number;
}

export interface LevelMap {
  recipe: Recipe;
  seed: number;
  rows: number;
  /** how often the squad digs in, one wave each */
  stops: number;
  cells: Uint8Array;
  stats: MapStats;
  /** per stop: seconds under fire compared to an empty road. Villains bring more health where it is high. */
  exposure: number[];
  /** attempts it took */
  tries: number;
}

export interface MapOrder {
  /** index into RECIPES */
  recipe: number;
  seed: number;
  boss: boolean;
  /** 0 is an empty road, 1 is as crowded as it gets */
  density: number;
  /** multiply the usual number of barrels and the amount of mud */
  barrels?: number;
  mud?: number;
}

/** Rows right in front of the barricade that always stay clear. */
export const APRON = 3;
/** Rows beyond a stretch between which its wave sets off. */
export const MUSTER = [17, 26] as const;
const TRIES = 6;
const GOOD_ENOUGH = -0.15;

/** Where bullets come from, in rows before the first row, and how far the squad reaches to the sides. */
const MUZZLE = -4.6;
const MUZZLES = [0.6, 3.3, 6, 8.7, 11.4];
const LEANS = [-1, 0, 1];
/** pace of an ordinary goon, and how long it is under fire on an empty road */
const WALK = 2.5;
const OPEN_ROAD = ((STOP_ROWS + 1) * CELL) / WALK;

/** Draws a map one attempt at a time, so that it can be spread over several frames. */
export function* drawMap(order: MapOrder): Generator<void, LevelMap> {
  const recipe = RECIPES[order.recipe];
  const stops = order.boss ? 1 : 3;
  const rows = order.boss ? ARENA_ROWS : stops * STOP_ROWS + TAIL_ROWS;
  // What a good result looks like differs from seed to seed, or all levels would end up alike.
  const taste = random(mix(order.seed, 77));
  const wish = { detour: 1.08 + 0.35 * order.density * taste(), open: 0.7 + 0.2 * taste() };

  let cells = new Uint8Array(rows * COLS);
  let tries = 0;
  let top = -Infinity;
  for (let n = 0; n < TRIES && top < GOOD_ENOUGH; n++) {
    const rnd = random(mix(order.seed, n));
    const draft = new Uint8Array(rows * COLS);
    recipe.build({ cells: draft, rows, rnd, density: order.density });
    if (order.boss) arena(draft, rows);
    clearAprons(draft, stops);
    sweep(draft);
    if (!order.boss) thinOut(draft, stops, rnd);
    openUp(draft, rnd);
    fillPockets(draft, rnd);
    let score = 0;
    if (order.boss) {
      // Opening the way may have touched only one of the sides.
      mirror(draft, rows);
      // Something should line the walls, but not all of it.
      let edge = 0;
      for (let r = APRON; r < rows; r++) for (let c = 0; c < 2; c++) edge += isOpen(draft[r * COLS + c]) ? 0 : 1;
      score = -Math.abs(edge / ((rows - APRON) * 2) - 0.3 - 0.25 * taste());
    } else {
      letSee(draft, stops, rnd);
      const { stats } = measure(draft, stops);
      score =
        -Math.abs(stats.detour - wish.detour) -
        Math.abs(stats.open - wish.open) -
        Math.max(0, stats.blocked - 0.42) * 4 -
        Math.max(0, 0.05 + 0.1 * order.density - stats.blocked) * 6 -
        Math.max(0, stats.tall - 0.2) * 3 -
        Math.max(0, 0.58 - stats.open) * 8;
    }
    tries = n + 1;
    if (score > top) {
      top = score;
      cells = draft;
    }
    yield;
  }
  furnish(cells, stops, random(mix(order.seed, 99)), order);
  return { recipe, seed: order.seed, rows, stops, cells, tries, ...measure(cells, stops) };
}

export function buildMap(order: MapOrder): LevelMap {
  const work = drawMap(order);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** Bosses are wide and walk straight in, so an arena keeps its middle free and mirrors its sides. */
function arena(cells: Uint8Array, rows: number) {
  for (let r = 0; r < rows; r++) {
    const edge = r < STOP_ROWS + 2 ? 2 : 3;
    for (let c = 0; c < COLS / 2; c++) {
      const i = r * COLS + c;
      if (c >= edge && cells[i] !== MUD) cells[i] = FLOOR;
      // Only the outermost column may be tall: the boss sways past the next one.
      if (c > 0 && cells[i] === WALL) cells[i] = LOW;
    }
  }
  mirror(cells, rows);
}

/** Copies the left side of the road to the right. */
function mirror(cells: Uint8Array, rows: number) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < COLS / 2; c++) cells[r * COLS + COLS - 1 - c] = cells[r * COLS + c];
}

/** Single cells left over by the noise are clutter: they go, unless they belong to something bigger. */
function sweep(cells: Uint8Array) {
  for (const lump of groups(cells.length, (i) => !isOpen(cells[i]) && cells[i] !== BARREL)) {
    if (lump.length < 3) for (const i of lump) cells[i] = FLOOR;
  }
  for (const [tile, least] of [[POOL, 4], [MUD, 3], [WALL, 2]]) {
    for (const lump of groups(cells.length, (i) => cells[i] === tile)) {
      if (lump.length < least) for (const i of lump) cells[i] = tile === WALL ? LOW : tile === MUD ? FLOOR : MUD;
    }
  }
}

function clearAprons(cells: Uint8Array, stops: number) {
  for (let k = 0; k < stops; k++) {
    for (let r = k * STOP_ROWS; r < k * STOP_ROWS + APRON; r++) {
      for (let i = r * COLS; i < (r + 1) * COLS; i++) if (!isOpen(cells[i])) cells[i] = FLOOR;
    }
  }
}

/** Share of the ground that may be built on. */
const CROWDED = 0.41;

/** Clears small squares until there is enough room. Those without a way in get one later. */
function thinOut(cells: Uint8Array, stops: number, rnd: Rng) {
  const fought = stops * STOP_ROWS * COLS;
  let solid = 0;
  for (let i = 0; i < fought; i++) if (!isOpen(cells[i])) solid += 1;
  while (solid > fought * CROWDED) {
    const at = Math.floor(rnd() * fought);
    if (isOpen(cells[at])) continue;
    const c0 = Math.min(COLS - 3, at % COLS);
    for (let r = 0; r < 3; r++) {
      for (let c = c0; c < c0 + 3; c++) {
        const i = at - (at % COLS) + r * COLS + c;
        if (i >= fought || isOpen(cells[i])) continue;
        cells[i] = FLOOR;
        solid -= 1;
      }
    }
  }
}

/** What it costs to break through, by tile, so that the shortcut runs through whatever is thinnest. */
const DIG = [1, 7, 5, 6, 4, 4, 1.2];

/** Makes sure that there is a way to the barricade from `from`, or else from the far end, and digs one where there is none. */
function openUp(cells: Uint8Array, rnd: Rng, from = -1) {
  const way = flow(cells, 0, rnd() * 1.2 - 0.6, DIG);
  let at = from;
  if (at < 0) {
    at = cells.length - COLS;
    for (let i = at; i < cells.length; i++) if (way.cost[i] < way.cost[at]) at = i;
  }
  const dig = (i: number) => {
    if (!isOpen(cells[i])) cells[i] = cells[i] === POOL ? MUD : FLOOR;
  };
  while (at >= 0) {
    const to = way.next[at];
    const c = at % COLS;
    if (!isOpen(cells[at])) {
      // Two cells wide, or the big ones get stuck.
      dig(at);
      dig(c < COLS - 1 && (c === 0 || rnd() < 0.5) ? at + 1 : at - 1);
    }
    // A diagonal step needs both corners free.
    if (to >= 0 && to % COLS !== c && Math.abs(to - at) > 1) {
      dig(to - (to % COLS) + c);
      dig(at - c + (to % COLS));
    }
    at = to;
  }
}

/** Ground nobody can reach: small patches are filled in, larger ones get a door. */
function fillPockets(cells: Uint8Array, rnd: Rng) {
  for (let guard = 0; guard < 24; guard++) {
    const seen = reachable(cells);
    const lost = groups(cells.length, (i) => isOpen(cells[i]) && !seen[i]);
    if (!lost.length) return;
    const largest = lost.reduce((a, b) => (b.length > a.length ? b : a));
    if (largest.length > 7 && guard < 12) {
      openUp(cells, rnd, largest[0]);
      continue;
    }
    for (const patch of lost) {
      let water = 0;
      for (const i of patch) for (const n of [i - 1, i + 1, i - COLS, i + COLS]) if (n >= 0 && n < cells.length && !isOpen(cells[n])) water += cells[n] === POOL ? 1 : -1;
      for (const i of patch) cells[i] = water > 0 ? POOL : LOW;
    }
  }
}

/** Walks the signposts from a cell to the barricade. */
export function follow(way: Flow, from: number, step: (i: number, diagonal: boolean) => void) {
  let at = from;
  while (at >= 0) {
    const to = way.next[at];
    step(at, to >= 0 && Math.abs(to - at) !== 1 && Math.abs(to - at) !== COLS);
    at = to;
  }
}

/** What hides a villain in the middle of this cell from here, or -1. Half a body showing is enough. */
function hiddenBy(cells: Uint8Array, u: number, front: number, i: number): number {
  const c = i % COLS;
  const r = (i - c) / COLS;
  const v = front + MUZZLE;
  const by = sight(cells, u, v, c + 0.5, r + 0.5, front);
  if (by < 0 || sight(cells, u, v, c + 0.15, r + 0.5, front) < 0 || sight(cells, u, v, c + 0.85, r + 0.5, front) < 0) return -1;
  return by;
}

/** Lowers the walls that block the most shots until the villains are in view often enough. */
function letSee(cells: Uint8Array, stops: number, rnd: Rng) {
  const ways = LEANS.map((lean) => flow(cells, 0, lean));
  for (let stop = 0; stop < stops; stop++) {
    const front = stop * STOP_ROWS;
    // How often each cell is walked over when villains set off from everywhere.
    const busy = new Uint16Array(cells.length);
    const start = (front + MUSTER[0] + 2) * COLS;
    for (const way of ways) for (let c = 0; c < COLS; c++) if (way.cost[start + c] < Infinity) follow(way, start + c, (i) => (busy[i] += 1));

    const shots: Array<{ i: number; u: number; by: number }> = [];
    let all = 0;
    let seen = 0;
    for (let i = front * COLS; i < (front + STOP_ROWS) * COLS; i++) {
      if (!busy[i]) continue;
      for (const u of MUZZLES) {
        const by = hiddenBy(cells, u, front, i);
        all += busy[i];
        if (by < 0) seen += busy[i];
        else shots.push({ i, u, by });
      }
    }
    const goal = 0.62 + rnd() * 0.12;
    while (seen < all * goal) {
      const blame = new Uint32Array(cells.length);
      let worst = 0;
      for (const s of shots) if (s.by >= 0 && (blame[s.by] += busy[s.i]) > blame[worst]) worst = s.by;
      const c0 = worst % COLS;
      const lowered = new Set<number>();
      for (let i = worst - COLS; i <= worst + COLS; i += COLS) {
        for (let k = i - 1; k <= i + 1; k++) {
          if (k < 0 || k >= cells.length || Math.abs((k % COLS) - c0) > 1 || !isTall(cells[k])) continue;
          cells[k] = LOW;
          lowered.add(k);
        }
      }
      for (const s of shots) {
        if (!lowered.has(s.by)) continue;
        s.by = hiddenBy(cells, s.u, front, s.i);
        if (s.by < 0) seen += busy[s.i];
      }
    }
  }
}

/** Adds the things that can be shot at, and the odd puddle. */
function furnish(cells: Uint8Array, stops: number, rnd: Rng, order: MapOrder) {
  const side = (i: number, dc: number, dr: number) => {
    const c = (i % COLS) + dc;
    const n = i + dc + dr * COLS;
    return c < 0 || c >= COLS || n < 0 || n >= cells.length ? WALL : cells[n];
  };
  /** Puts something down unless that would lock somebody in. */
  const place = (i: number, tile: number): boolean => {
    const before = cells[i];
    cells[i] = tile;
    const seen = reachable(cells);
    if (cells.every((t, k) => !isOpen(t) || seen[k])) return true;
    cells[i] = before;
    return false;
  };
  if (order.boss) {
    // Two pairs next to the boss, for whoever has the nerve to wait until it stands there.
    for (const [r, c] of [[8, 1], [9, COLS - 2], [13, 1], [14, COLS - 2]]) place(r * COLS + c, BARREL);
    return;
  }
  for (let stop = 0; stop < stops; stop++) {
    const first = (stop * STOP_ROWS + APRON + 1) * COLS;
    const span = (STOP_ROWS - APRON - 2) * COLS;
    const put = (count: number, tile: number, gap: number, fits: (i: number) => boolean) => {
      const placed: number[] = [];
      for (let n = 0; n < 50 && placed.length < count; n++) {
        const i = first + Math.floor(rnd() * span);
        if (cells[i] !== FLOOR || !fits(i)) continue;
        const apart = placed.every((p) => Math.abs((p % COLS) - (i % COLS)) + Math.abs(Math.floor(p / COLS) - Math.floor(i / COLS)) >= gap);
        if (apart && place(i, tile)) placed.push(i);
      }
    };
    // Barrels stand where villains pass, crates lean against something.
    const barrels = rnd() < 0.72 ? between(rnd, 1, 2) : 0;
    if (order.density > 0.4) put(Math.round(barrels * (order.barrels ?? 1)) + ((order.barrels ?? 1) > 1 ? 1 : 0), BARREL, 4, () => true);
    if (order.density > 0.2) put(between(rnd, 0, 2), CRATE, 3, (i) => [side(i, 1, 0), side(i, -1, 0), side(i, 0, 1), side(i, 0, -1)].some((t) => t === WALL || t === LOW || t === CRATE));
    const puddles = (rnd() < 0.3 ? 1 : 0) + Math.round((order.mud ?? 1) - 1);
    for (let n = 0; n < puddles; n++) {
      const at = first + Math.floor(rnd() * span);
      const wide = between(rnd, 3, 5);
      for (let r = 0; r < 3; r++) {
        for (let c = r % 2 ? 0 : 1; c < wide - (r % 2 ? 0 : 1); c++) {
          const i = at + r * COLS + c;
          if ((at % COLS) + c < COLS && cells[i] === FLOOR) cells[i] = MUD;
        }
      }
    }
  }
}

/** Counts what is there and sends a few villains down the road to see how they fare. */
function measure(cells: Uint8Array, stops: number): { stats: MapStats; exposure: number[] } {
  const count = [0, 0, 0, 0, 0, 0, 0];
  const fought = stops * STOP_ROWS * COLS;
  for (let i = 0; i < fought; i++) count[cells[i]] += 1;
  const exposure: number[] = [];
  let detour = 0;
  let open = 0;
  let walks = 0;
  const share = new Float32Array(cells.length).fill(-1);
  const ways = LEANS.map((lean) => flow(cells, 0, lean));
  for (let stop = 0; stop < stops; stop++) {
    const front = stop * STOP_ROWS;
    let fire = 0;
    let n = 0;
    share.fill(-1);
    for (const way of ways) {
      const start = (front + STOP_ROWS) * COLS;
      for (let c = 1; c < COLS; c += 2) {
        if (way.cost[start + c] === Infinity) continue;
        let length = 0;
        let lit = 0;
        let time = 0;
        follow(way, start + c, (i, diagonal) => {
          if (i < front * COLS) return;
          if (share[i] < 0) {
            let clear = 0;
            for (const u of MUZZLES) if (hiddenBy(cells, u, front, i) < 0) clear += 1;
            share[i] = clear / MUZZLES.length;
          }
          const len = diagonal ? 1.4142 : 1;
          const seconds = (len * CELL) / WALK / (cells[i] === MUD ? MUD_PACE : 1);
          length += len;
          time += seconds;
          lit += seconds * share[i];
        });
        detour += length / (STOP_ROWS + 1);
        open += lit / time;
        fire += lit / OPEN_ROAD;
        n += 1;
        walks += 1;
      }
    }
    exposure.push(n ? fire / n : 1);
  }
  const round = (x: number) => Math.round(x * 1000) / 1000;
  return {
    stats: {
      blocked: round((count[WALL] + count[LOW] + count[POOL] + count[CRATE] + count[BARREL]) / fought),
      tall: round((count[WALL] + count[CRATE]) / fought),
      water: round(count[POOL] / fought),
      detour: round(detour / Math.max(1, walks)),
      open: round(open / Math.max(1, walks)),
      crates: count[CRATE],
      barrels: count[BARREL],
    },
    exposure: exposure.map(round),
  };
}
