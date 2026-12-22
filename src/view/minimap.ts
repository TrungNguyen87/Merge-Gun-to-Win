/**
 * Level maps for the interface: the very cells the squad will fight on, drawn as a small bird's-eye
 * view in the colours of the sector. Levels nobody has reached yet are only sketched.
 */
import type { BiomeDef } from '../game/types';
import { prepareMap, getMap } from '../levels/campaign';
import type { LevelMap } from '../levels/generate';
import { BARREL, COLS, CRATE, LOW, MUD, POOL, WALL } from '../levels/road';
import { SETS } from './biomes';
import { COVERS } from './cover';
import { Grade } from './grade';
import { INK, darken, lighten, mix } from './kit';
import { STYLES } from './terrain';
import type { Style } from './terrain';

interface Look {
  ink: string;
  floor: string;
  line: string;
  wall: string;
  low: string;
  pool: string;
  foam: string;
  mud: string;
  crate: string;
  barrel: string;
}

const looks = new Map<string, Look>();

function lookOf(def: BiomeDef, style: Style): Look {
  const key = `${def.stageStart}${style}`;
  let look = looks.get(key);
  if (!look) {
    const palette = SETS[def.headgear].palette(def.alt);
    const { chart, plant, pool, mud, crate } = COVERS[def.headgear](palette);
    const { color } = new Grade(def.world);
    const [wall, low] = style === 'green' ? plant.leaf : style === 'rock' ? [chart[1], lighten(chart[1], 0.3)] : [chart[0], chart[2]];
    const floor = palette.road[0];
    look = {
      ink: INK,
      floor: color(floor),
      line: color(lighten(floor, 0.16)),
      wall: color(wall), low: color(low),
      pool: color(pool.main), foam: color(pool.light),
      mud: color(mud[1]),
      crate: color(crate[0]),
      barrel: '#f0372e',
    };
    looks.set(key, look);
  }
  return look;
}

/** Brown pencil on old paper. */
const SKETCH: Look = {
  ink: '#8f7650', floor: '#f3e4c0', line: '#ead8ae', wall: '#cdb27c', low: '#dfc896', pool: '#c9d3b8', foam: '#dfe5cd', mud: '#d8c08c', crate: '#d3b67e', barrel: '#d38a63',
};

export interface MapFrame {
  /** first row shown, and how many */
  from: number;
  rows: number;
  /** size of a cell in pixels */
  unit: number;
  /** the road runs from left to right instead of upwards */
  across?: boolean;
  sketch?: boolean;
}

export function paintMap(canvas: HTMLCanvasElement, map: LevelMap, def: BiomeDef, { from, rows, unit: u, across, sketch }: MapFrame) {
  canvas.width = (across ? rows : COLS) * u;
  canvas.height = (across ? COLS : rows) * u;
  const ctx = canvas.getContext('2d')!;
  const look = sketch ? SKETCH : lookOf(def, STYLES[map.recipe.id]);
  /** Top left corner of a cell. */
  const at = (c: number, r: number): [number, number] => (across ? [(r - from) * u, c * u] : [c * u, (rows - 1 - r + from) * u]);
  const each = (tile: number, draw: (x: number, y: number, c: number, r: number) => void) => {
    // Far rows first, so that whatever stands in front covers what is behind.
    for (let r = Math.min(map.rows, from + rows) - 1; r >= from; r--) for (let c = 0; c < COLS; c++) if (map.cells[r * COLS + c] === tile) draw(...at(c, r), c, r);
  };
  const line = Math.max(1, u * 0.17);
  ctx.lineJoin = 'round';

  ctx.fillStyle = look.floor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Lane markings.
  ctx.fillStyle = look.line;
  for (let r = from; r < from + rows; r++) for (const c of [4, 8]) if (r % 4 < 2) {
    const [x, y] = at(c, r);
    if (across) ctx.fillRect(x, y - u * 0.12, u, u * 0.24);
    else ctx.fillRect(x - u * 0.12, y, u * 0.24, u);
  }

  ctx.fillStyle = look.mud;
  each(MUD, (x, y) => {
    for (const [dx, dy] of [[0.28, 0.3], [0.74, 0.22], [0.5, 0.72]]) {
      ctx.beginPath();
      ctx.arc(x + dx * u, y + dy * u, u * 0.19, 0, 7);
      ctx.fill();
    }
  });

  /** One shape out of many cells, with round corners and an ink line around it. */
  const lump = (tile: number, fill: string, lift: number, round: number) => {
    const shape = new Path2D();
    const grow = u * round;
    each(tile, (x, y) => shape.rect(x + grow, y + grow, u - grow * 2 + 0.01, u - grow * 2 + 0.01));
    const print = (dy: number, color: string, extra: number) => {
      ctx.save();
      ctx.translate(0, dy);
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.lineWidth = (grow + extra) * 2;
      ctx.stroke(shape);
      ctx.fill(shape);
      ctx.restore();
    };
    if (lift) for (let k = 0; k <= lift; k += u * 0.12) print(-k, look.ink, line);
    else print(0, look.ink, line);
    if (lift) for (let k = 0; k < lift; k += u * 0.12) print(-k, darken(fill, 0.34), 0);
    print(-lift, fill, 0);
  };

  lump(POOL, look.pool, 0, 0.3);
  ctx.strokeStyle = look.foam;
  ctx.lineWidth = u * 0.15;
  ctx.lineCap = 'round';
  each(POOL, (x, y, c, r) => {
    if ((c * 5 + r * 3) % 7 > 2) return;
    ctx.beginPath();
    ctx.moveTo(x + u * 0.24, y + u * 0.52);
    ctx.quadraticCurveTo(x + u * 0.5, y + u * 0.28, x + u * 0.76, y + u * 0.52);
    ctx.stroke();
  });
  lump(LOW, look.low, u * 0.22, 0.2);
  lump(WALL, look.wall, u * 0.55, 0.14);
  each(CRATE, (x, y) => {
    ctx.fillStyle = look.ink;
    ctx.fillRect(x + u * 0.04, y - u * 0.12, u * 0.92, u * 1.02);
    ctx.fillStyle = darken(look.crate, 0.3);
    ctx.fillRect(x + u * 0.18, y + u * 0.5, u * 0.64, u * 0.26);
    ctx.fillStyle = look.crate;
    ctx.fillRect(x + u * 0.18, y + u * 0.02, u * 0.64, u * 0.54);
  });
  each(BARREL, (x, y) => {
    const spot = (r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + u / 2, y + u / 2, u * r, 0, 7);
      ctx.fill();
    };
    spot(0.62, look.ink);
    spot(0.46, look.barrel);
    spot(0.2, sketch ? mix(look.barrel, '#ffffff', 0.5) : '#ffe14a');
  });
}

// ---------------------------------------------------------------- work queue

const queue: Array<{ level: number; ready: (map: LevelMap) => void }> = [];
let timer = 0;
/** Milliseconds of map building per turn; the fight goes on behind the page. */
const SLICE = 7;

function work() {
  timer = 0;
  const end = performance.now() + SLICE;
  while (queue.length && performance.now() < end) {
    if (!prepareMap(queue[0].level)) continue;
    const { level, ready } = queue.shift()!;
    ready(getMap(level));
  }
  if (queue.length) timer = window.setTimeout(work, 9);
}

/** Has a map built in the background, `urgent` ones before all others. Returns a way to change one's mind. */
export function requestMap(level: number, ready: (map: LevelMap) => void, urgent = false): () => void {
  const job = { level, ready };
  if (urgent) queue.unshift(job);
  else queue.push(job);
  if (!timer) timer = window.setTimeout(work, 0);
  return () => {
    const i = queue.indexOf(job);
    if (i >= 0) queue.splice(i, 1);
  };
}
