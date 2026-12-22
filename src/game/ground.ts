/**
 * The ground a level is fought on: a live copy of its map that scrolls towards the squad. Knows what
 * stands where, what it hides, and how to get around it.
 */
import { BARREL, CELL, COLS, CRATE, FLOOR, MUD, MUD_PACE, canWalk, flow, isOpen, sight } from '../levels/road';
import type { Flow } from '../levels/road';
import type { LevelMap } from '../levels/generate';

/** Near edge of the stretch that is being fought over, right in front of the barricade. */
export const FRONT_Z = -4.4;
/** how far from the middle of the road somebody can stand */
export const EDGE = 4.1;

/** A crate or a barrel that is still standing. */
export interface Thing {
  id: number;
  cell: number;
  tile: typeof CRATE | typeof BARREL;
  x: number;
  hp: number;
  maxHp: number;
  flash: number;
  /** seconds the player wants it gone */
  mark: number;
  /** seconds until a barrel goes off, or -1 */
  fuse: number;
  /** how long villains have been standing around a barrel */
  near: number;
}

export interface Walker {
  x: number;
  z: number;
  /** which side of the road somebody prefers, 0..2 */
  lean: number;
  /** heading: sideways, and towards the squad */
  hx: number;
  hz: number;
}

const LEANS = [-1, 0, 1];
/** how many cells ahead villains look for a shortcut */
const LOOK = 5;
/** half the room somebody needs, in cells */
const BODY = 0.34;
const ELBOW = 0.32;

const clampRoad = (x: number) => Math.max(-EDGE, Math.min(EDGE, x));

export class Ground {
  map!: LevelMap;
  cells = new Uint8Array(0);
  things: Thing[] = [];
  /** first row of the stretch that is being fought over */
  front = 0;
  /** how far the squad has come on this map, negative on the way there */
  shift = 0;
  /** counts loaded maps, so that whoever draws them notices a restart */
  serial = 0;
  private ways: Flow[] = [];
  private stale = true;

  /** Rolls out a map whose first row is still `ahead` away. */
  load(map: LevelMap, ahead: number, nextId: () => number, hp: { crate: number; barrel: number }) {
    this.map = map;
    this.cells = map.cells.slice();
    this.front = 0;
    this.shift = -ahead;
    this.serial += 1;
    this.stale = true;
    this.things = [];
    this.cells.forEach((tile, cell) => {
      if (tile !== CRATE && tile !== BARREL) return;
      const full = tile === CRATE ? hp.crate : hp.barrel;
      this.things.push({ id: nextId(), cell, tile, x: this.x((cell % COLS) + 0.5), hp: full, maxHp: full, flash: 0, mark: 0, fuse: -1, near: 0 });
    });
  }

  /** The squad moves on to the stretch that starts at this row. */
  moveTo(front: number) {
    this.front = front;
    this.stale = true;
    this.things = this.things.filter((t) => t.cell >= front * COLS);
  }

  // ---- places

  col = (x: number) => x / CELL + COLS / 2;
  row = (z: number) => (FRONT_Z + this.shift - z) / CELL;
  x = (col: number) => (col - COLS / 2) * CELL;
  z = (row: number) => FRONT_Z + this.shift - row * CELL;

  thingZ(t: Thing): number {
    return this.z(Math.floor(t.cell / COLS) + 0.5);
  }

  find(id: number): Thing | undefined {
    return this.things.find((t) => t.id === id);
  }

  /** What lies under somebody's feet. */
  tileAt(x: number, z: number): number {
    const r = Math.floor(this.row(z));
    const c = Math.floor(this.col(x));
    return r < this.front || r >= this.map.rows || c < 0 || c >= COLS ? FLOOR : this.cells[r * COLS + c];
  }

  remove(t: Thing) {
    this.cells[t.cell] = FLOOR;
    this.things = this.things.filter((k) => k !== t);
    this.stale = true;
  }

  // ---- cover

  /** The cell that stops a bullet on this line, or -1. Half a body showing is enough to hit it. */
  cover(x0: number, z0: number, x1: number, z1: number): number {
    const u0 = this.col(x0);
    const v0 = this.row(z0);
    const u1 = this.col(x1);
    const v1 = this.row(z1);
    if (v1 <= this.front) return -1;
    const by = sight(this.cells, u0, v0, u1, v1, this.front);
    if (by < 0) return -1;
    for (const side of [-0.35, 0.35]) if (sight(this.cells, u0, v0, u1 + side, v1, this.front) < 0) return -1;
    return by;
  }

  // ---- getting around

  private way(lean: number): Flow {
    if (this.stale) {
      this.stale = false;
      this.ways = LEANS.map((l) => flow(this.cells, this.front, l));
    }
    return this.ways[lean];
  }

  pace(x: number, z: number): number {
    return this.tileAt(x, z) === MUD ? MUD_PACE : 1;
  }

  /** Closest place between two rows from which villains can set off, and that nobody else has taken. */
  spot(x: number, z: number, from: number, to: number, taken: Set<number>): { x: number; z: number } {
    const { cost } = this.way(1);
    const u = this.col(x);
    const v = this.row(z);
    let best = -1;
    let near = Infinity;
    const first = Math.max(this.front, Math.floor(from)) * COLS;
    const last = Math.min(this.map.rows, Math.ceil(to)) * COLS;
    for (let i = first; i < last; i++) {
      if (cost[i] === Infinity || taken.has(i)) continue;
      const d = Math.hypot((i % COLS) + 0.5 - u, Math.floor(i / COLS) + 0.5 - v);
      if (d < near) {
        near = d;
        best = i;
      }
    }
    if (best < 0) return { x: clampRoad(x), z };
    taken.add(best);
    // Not everybody stands in the exact middle of a square.
    const c = best % COLS;
    const r = Math.floor(best / COLS);
    const inside = (a: number, lo: number) => Math.max(lo + ELBOW, Math.min(lo + 1 - ELBOW, a));
    return { x: this.x(inside(u, c)), z: this.z(inside(v, r)) };
  }

  /** Moves somebody towards the barricade, around whatever stands in the way. */
  walk(w: Walker, metres: number, dt: number, sway = 0) {
    const u = this.col(w.x);
    const v = this.row(w.z);
    let du = 0;
    let dv = -1;
    if (v > this.front && v < this.map.rows) {
      const goal = this.goal(u, v, w.lean, sway);
      du = goal.u - u;
      dv = goal.v - v;
    }
    const len = Math.hypot(du, dv) || 1;
    const turn = Math.min(1, dt * 9);
    w.hx += (du / len - w.hx) * turn;
    w.hz += (-dv / len - w.hz) * turn;
    const h = Math.hypot(w.hx, w.hz) || 1;
    w.x += (w.hx / h) * metres;
    w.z += (w.hz / h) * metres;
  }

  /** The farthest signpost that can be reached in a straight line, or the way around the next corner. */
  private goal(u: number, v: number, lean: number, sway: number): { u: number; v: number } {
    const way = this.way(lean);
    const c = Math.max(0, Math.min(COLS - 1, Math.floor(u)));
    const r = Math.floor(v);
    let at = r * COLS + c;
    if (way.cost[at] === Infinity) {
      // Shoved to where nobody can stand: back to the nearest way through.
      let near = Infinity;
      for (let i = Math.max(this.front, r - 3) * COLS; i < Math.min(this.map.rows, r + 4) * COLS; i++) {
        if (way.cost[i] === Infinity) continue;
        const d = Math.hypot((i % COLS) + 0.5 - u, Math.floor(i / COLS) + 0.5 - v);
        if (d >= near) continue;
        near = d;
        at = i;
      }
      return { u: (at % COLS) + 0.5, v: Math.floor(at / COLS) + 0.5 };
    }
    let to: { u: number; v: number } | null = null;
    for (let n = 0; n < LOOK; n++) {
      const next = way.next[at];
      const step = next < 0 ? { u: (at % COLS) + 0.5, v: this.front - 0.6 } : { u: (next % COLS) + 0.5, v: Math.floor(next / COLS) + 0.5 };
      if (!canWalk(this.cells, u, v, step.u, step.v, BODY, this.front)) {
        // Round a corner: through the middle of this square first, from where the next one is always free.
        if (!to) to = Math.abs(u - c - 0.5) + Math.abs(v - r - 0.5) > 0.12 ? { u: c + 0.5, v: r + 0.5 } : step;
        break;
      }
      to = step;
      if (next < 0) break;
      at = next;
    }
    if (sway && to) {
      const len = Math.hypot(to.u - u, to.v - v) || 1;
      const side = { u: to.u + ((to.v - v) / len) * sway, v: to.v - ((to.u - u) / len) * sway };
      if (canWalk(this.cells, u, v, side.u, side.v, BODY, this.front)) return side;
    }
    return to!;
  }

  /** Pushes somebody, unless there is something in the way. */
  push(w: { x: number; z: number }, dx: number, dz: number) {
    if (isOpen(this.tileAt(w.x + dx, w.z))) w.x = clampRoad(w.x + dx);
    if (isOpen(this.tileAt(w.x, w.z + dz))) w.z += dz;
  }

  /** Keeps shoulders out of the walls. */
  settle(w: { x: number; z: number }) {
    let u = this.col(clampRoad(w.x));
    let v = this.row(w.z);
    const { cells, front } = this;
    for (let r = Math.max(front, Math.floor(v - ELBOW)); r <= Math.min(this.map.rows - 1, Math.floor(v + ELBOW)); r++) {
      for (let c = Math.max(0, Math.floor(u - ELBOW)); c <= Math.min(COLS - 1, Math.floor(u + ELBOW)); c++) {
        if (isOpen(cells[r * COLS + c])) continue;
        const du = u - Math.max(c, Math.min(c + 1, u));
        const dv = v - Math.max(r, Math.min(r + 1, v));
        const d = Math.hypot(du, dv);
        // Whoever is right inside walks out by themselves.
        if (d === 0 || d >= ELBOW) continue;
        u += (du / d) * (ELBOW - d);
        v += (dv / d) * (ELBOW - d);
      }
    }
    w.x = this.x(u);
    w.z = this.z(v);
  }
}
