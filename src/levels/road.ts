/**
 * The road as a chequerboard. Row 0 lies right in front of the barricade and rows count away from the
 * squad. A level is longer than one screen: after every wave the squad moves up by STOP_ROWS.
 */
export const COLS = 12;
/** edge of a cell in road units */
export const CELL = 0.75;
/** rows between two places where the squad digs in; every wave is fought over one such stretch */
export const STOP_ROWS = 16;
/** rows behind the last stretch, where its villains come from */
export const TAIL_ROWS = 12;
/** boss arenas are a single, slightly longer stretch */
export const ARENA_ROWS = 36;

export const FLOOR = 0;
/** stops feet and bullets */
export const WALL = 1;
/** stops feet, bullets fly over it */
export const LOW = 2;
export const POOL = 3;
/** a wall that can be shot to pieces */
export const CRATE = 4;
/** goes off when it is hit */
export const BARREL = 5;
/** slows villains down */
export const MUD = 6;

export const isOpen = (tile: number) => tile === FLOOR || tile === MUD;
export const isTall = (tile: number) => tile === WALL || tile === CRATE;
/** How fast villains wade through mud, compared to dry ground. */
export const MUD_PACE = 0.55;

/**
 * First thing that stops a bullet on the straight line between two points, or -1 when the view is
 * clear. Points are in cells; the cell of the end point itself does not count.
 */
export function sight(cells: Uint8Array, u0: number, v0: number, u1: number, v1: number, from = 0): number {
  const rows = cells.length / COLS;
  let c = Math.floor(u0);
  let r = Math.floor(v0);
  const c1 = Math.floor(u1);
  const r1 = Math.floor(v1);
  const du = Math.abs(u1 - u0);
  const dv = Math.abs(v1 - v0);
  const sc = u1 > u0 ? 1 : -1;
  const sr = v1 > v0 ? 1 : -1;
  const tu = du ? 1 / du : Infinity;
  const tv = dv ? 1 / dv : Infinity;
  let mu = du ? (sc > 0 ? c + 1 - u0 : u0 - c) * tu : Infinity;
  let mv = dv ? (sr > 0 ? r + 1 - v0 : v0 - r) * tv : Infinity;
  while ((c !== c1 || r !== r1) && Math.min(mu, mv) <= 1) {
    if (r >= from && r < rows && c >= 0 && c < COLS && isTall(cells[r * COLS + c])) return r * COLS + c;
    if (mu < mv) {
      mu += tu;
      c += sc;
    } else {
      mv += tv;
      r += sr;
    }
  }
  return -1;
}

/** Can somebody `half` cells wide to either side walk straight from one point to the other? */
export function canWalk(cells: Uint8Array, u0: number, v0: number, u1: number, v1: number, half: number, from = 0): boolean {
  const rows = cells.length / COLS;
  const du = u1 - u0;
  const dv = v1 - v0;
  const len = Math.sqrt(du * du + dv * dv);
  if (!len) return true;
  const nu = (-dv / len) * half;
  const nv = (du / len) * half;
  const n = Math.ceil(len * 3);
  for (let i = 1; i <= n; i++) {
    const u = u0 + (du * i) / n;
    const v = v0 + (dv * i) / n;
    for (let s = -1; s <= 1; s += 2) {
      const c = Math.floor(u + nu * s);
      const r = Math.floor(v + nv * s);
      if (c < 0 || c >= COLS || r >= rows) return false;
      if (r >= from && !isOpen(cells[r * COLS + c])) return false;
    }
  }
  return true;
}

/** Signpost on every cell: which neighbour to step on next to reach the barricade, and how far it is. */
export interface Flow {
  /** Infinity where nobody can get through */
  cost: Float64Array;
  /** neighbouring cell, or -1 on the last row before the barricade */
  next: Int16Array;
}

/** What a step costs villains, by tile. They wade through mud if the way around is long. */
const WALK_PRICE = [1, Infinity, Infinity, Infinity, Infinity, Infinity, 1.7];
const STEP_C = [0, 1, -1, 0, 1, -1, 1, -1];
const STEP_R = [1, 0, 0, -1, 1, 1, -1, -1];
const DIAGONAL = 1.4142;

/**
 * Works out the signposts with Dijkstra's algorithm, starting at the barricade. `lean` shifts the taste
 * from the left (-1) to the right (1) side of the road, so that not everybody takes the same alley.
 */
export function flow(cells: Uint8Array, front: number, lean = 0, price: ArrayLike<number> = WALK_PRICE): Flow {
  const rows = cells.length / COLS;
  const cost = new Float64Array(cells.length).fill(Infinity);
  const next = new Int16Array(cells.length).fill(-1);
  const heap = new Heap();
  const taste = 6 + lean * 4;
  const solid = (i: number) => price[cells[i]] > 2;
  for (let c = 0; c < COLS; c++) {
    const i = front * COLS + c;
    const p = price[cells[i]];
    if (p === Infinity) continue;
    cost[i] = p + Math.abs(c + 0.5 - taste) * 0.1;
    heap.push(i, cost[i]);
  }
  while (heap.size) {
    const from = heap.top();
    const reached = heap.pop();
    if (reached > cost[from]) continue;
    const c = from % COLS;
    const r = (from - c) / COLS;
    for (let k = 0; k < 8; k++) {
      const nc = c + STEP_C[k];
      const nr = r + STEP_R[k];
      if (nc < 0 || nc >= COLS || nr < front || nr >= rows) continue;
      const to = nr * COLS + nc;
      if (cost[to] <= reached) continue;
      const p = price[cells[to]];
      if (p === Infinity) continue;
      // Nobody squeezes diagonally between two corners.
      if (k > 3 && (solid(r * COLS + nc) || solid(nr * COLS + c))) continue;
      const tight = (nc === 0 || solid(to - 1) ? 0.3 : 0) + (nc === COLS - 1 || solid(to + 1) ? 0.3 : 0);
      const total = reached + (k > 3 ? DIAGONAL : 1) * (p + tight) + Math.abs(nc + 0.5 - taste) * 0.05;
      if (total >= cost[to]) continue;
      cost[to] = total;
      next[to] = from;
      heap.push(to, total);
    }
  }
  return { cost, next };
}

/** Marks every cell that villains can reach from row `front`. Much quicker than the full signposts. */
export function reachable(cells: Uint8Array, front = 0): Uint8Array {
  const seen = new Uint8Array(cells.length);
  const list: number[] = [];
  const visit = (i: number) => {
    if (i < front * COLS || i >= cells.length || seen[i] || !isOpen(cells[i])) return;
    seen[i] = 1;
    list.push(i);
  };
  for (let c = 0; c < COLS; c++) visit(front * COLS + c);
  for (let n = 0; n < list.length; n++) {
    const i = list[n];
    const c = i % COLS;
    if (c > 0) visit(i - 1);
    if (c < COLS - 1) visit(i + 1);
    visit(i - COLS);
    visit(i + COLS);
  }
  return seen;
}

/** Smallest number first. */
class Heap {
  size = 0;
  private items: number[] = [];
  private keys: number[] = [];

  top(): number {
    return this.items[0];
  }

  push(item: number, key: number) {
    let i = this.size++;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.keys[up] <= key) break;
      this.items[i] = this.items[up];
      this.keys[i] = this.keys[up];
      i = up;
    }
    this.items[i] = item;
    this.keys[i] = key;
  }

  /** Removes the top entry and returns its key. */
  pop(): number {
    const first = this.keys[0];
    const item = this.items[--this.size];
    const key = this.keys[this.size];
    let i = 0;
    for (;;) {
      let down = i * 2 + 1;
      if (down >= this.size) break;
      if (down + 1 < this.size && this.keys[down + 1] < this.keys[down]) down += 1;
      if (this.keys[down] >= key) break;
      this.items[i] = this.items[down];
      this.keys[i] = this.keys[down];
      i = down;
    }
    this.items[i] = item;
    this.keys[i] = key;
    return first;
  }
}

/** Groups of touching cells (sides only) for which `belongs` holds. */
export function groups(size: number, belongs: (i: number) => boolean): number[][] {
  const seen = new Uint8Array(size);
  const out: number[][] = [];
  for (let start = 0; start < size; start++) {
    if (seen[start] || !belongs(start)) continue;
    const group = [start];
    seen[start] = 1;
    for (let n = 0; n < group.length; n++) {
      const i = group[n];
      const c = i % COLS;
      const visit = (to: number) => {
        if (to < 0 || to >= size || seen[to] || !belongs(to)) return;
        seen[to] = 1;
        group.push(to);
      };
      if (c > 0) visit(i - 1);
      if (c < COLS - 1) visit(i + 1);
      visit(i - COLS);
      visit(i + COLS);
    }
    out.push(group);
  }
  return out;
}
