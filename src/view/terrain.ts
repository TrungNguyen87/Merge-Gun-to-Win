/**
 * Turns the cells of a generated map into scenery. Walls are pieced together from the sector's own
 * building blocks, boulders and plants, pools and mud are drawn by a shader straight from the cells,
 * and the whole map unfolds out of the road like a page of a pop-up book.
 */
import * as THREE from 'three';
import type { BiomeDef } from '../game/types';
import type { LevelMap } from '../levels/generate';
import { CELL, COLS, LOW, MUD, POOL, WALL, groups, isOpen } from '../levels/road';
import { mix as stir, random } from '../levels/rng';
import type { Rng } from '../levels/rng';
import { SETS } from './biomes';
import { COVERS, barrelModel, breakable, shapesOf } from './cover';
import type { Cover, Shapes } from './cover';
import { Grade } from './grade';
import { INK, Model, ORDER, Pages, Prop, clamp, light, rgb } from './kit';

/** Built, natural or grown: what walls and low obstacles look like, by recipe. */
export type Style = 'built' | 'rock' | 'green';
export const STYLES: Record<string, Style> = {
  lakes: 'rock', river: 'rock', ridges: 'rock', cave: 'rock', isles: 'green', rubble: 'rock', tunnels: 'rock', trenches: 'rock',
  town: 'built', yards: 'built', canals: 'built', rooms: 'built', blocks: 'built', gates: 'built', pits: 'built', streets: 'built',
  delta: 'green', hedges: 'green',
};

/** The parts a sector's maps are put together from. Built once per sector, a piece at a time. */
export class Quarry {
  readonly cover: Cover;
  readonly shapes: Shapes;
  readonly crate: Model;
  readonly barrel: Model;
  readonly grade: Grade;
  private readonly clear: () => void;

  constructor(readonly def: BiomeDef) {
    this.grade = new Grade(def.world);
    this.cover = COVERS[def.headgear](SETS[def.headgear].palette(def.alt));
    const { shapes, dispose } = shapesOf(this.cover, this.grade.geo);
    this.shapes = shapes;
    this.clear = dispose;
    this.crate = breakable(this.cover.crate);
    this.grade.geo(this.crate.geo);
    this.barrel = barrelModel();
  }

  dispose() {
    this.clear();
    this.crate.geo.dispose();
    this.barrel.geo.dispose();
  }
}

/** The same curve the shader uses, for things that are drawn one by one. */
export function unfolded(age: number, z: number, phase: number, closed = 0): number {
  const t = clamp((age - phase * 0.14 - Math.max(0, -z - 8) * 0.013) * 2.7, 0, 1);
  const smooth = (a: number, b: number, v: number) => {
    const k = clamp((v - a) / (b - a), 0, 1);
    return k * k * (3 - 2 * k);
  };
  return (1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2) * (1 - smooth(-6.5, -5.1, z)) * (1 - smooth(0, 0.6, closed * 1.6 - phase));
}

// ---------------------------------------------------------------- pools and mud

const FLOOR_VERT = /* glsl */ `
  varying vec2 vCell;
  varying vec3 vW;
  void main() {
    vCell = vec2(position.x / ${CELL} + ${COLS / 2}.0, -position.z / ${CELL});
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FLOOR_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 uSize, uFogRange, uPop, uRes;
  uniform vec3 uDeep, uMain, uLight, uBank, uMud, uMudDark, uMudLight, uFog, uBlastCol, uShadowCol;
  uniform vec4 uBlast;
  uniform float uTime, uWobble, uMono, uDot, uInkPx;
  uniform int uFlow;
  varying vec2 vCell;
  varying vec3 vW;
  const vec3 INK = vec3(${rgb(INK).map((v) => v.toFixed(3)).join(', ')});

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  /** 1 above the line, 0 below it, with an edge one pixel wide. */
  float cut(float line, float v) {
    float w = fwidth(v) * 0.75;
    return smoothstep(line - w, line + w, v);
  }
  // r: water, g: mud, b: anything that stands there. Smooth in between, because the texture is.
  vec3 cells(vec2 q) {
    vec3 v = texture2D(map, q / uSize).rgb;
    vec2 off = max(vec2(abs(q.x - uSize.x * 0.5) - uSize.x * 0.5, max(-q.y, q.y - uSize.y)), 0.0);
    return v * clamp(1.0 - max(off.x, off.y) * 1.2, 0.0, 1.0);
  }
  float dots(float fill) {
    vec2 c = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / uDot;
    return 1.0 - smoothstep(fill * 0.72 - 0.08, fill * 0.72 + 0.08, length(fract(c) - 0.5));
  }

  vec3 surface(vec2 q, float shore) {
    vec2 p = q * ${CELL};
    vec3 c = uMain;
    if (uFlow == 0) {
      c = mix(uMain, uDeep, smoothstep(0.62, 0.95, shore) * 0.55);
      float n = noise(p * vec2(1.1, 1.7) + vec2(uTime * 0.25, noise(p * 1.3 - uTime * 0.2) * 1.6));
      float curl = abs(fract(n * 2.0 + uTime * 0.05) - 0.5);
      c = mix(c, uLight, (1.0 - cut(0.05, curl)) * cut(0.36, noise(p * 0.8 + 7.0)));
    } else if (uFlow == 1) {
      c = mix(uMain, uDeep, cut(0.55, noise(p * 1.1 + uTime * 0.12)) * 0.6);
      vec2 g = p * 1.6, i = floor(g);
      float life = fract(uTime * (0.25 + hash(i) * 0.3) + hash(i + 3.0));
      vec2 at = fract(g) - 0.5 - (vec2(hash(i + 1.0), hash(i + 2.0)) - 0.5) * 0.5;
      float r = life * 0.24 * step(0.35, hash(i + 5.0));
      if (r > 0.02) {
        float d = length(at), w = fwidth(p.x) * 1.6;
        c = mix(uLight, c, smoothstep(r - w, r + w, d));
        c = mix(INK, c, smoothstep(0.03 - w, 0.03 + w, abs(d - r)));
        c = mix(vec3(1.0), c, smoothstep(r * 0.3 - w, r * 0.3 + w, length(at + vec2(0.05, -0.06) * r * 5.0)));
      }
    } else if (uFlow == 2) {
      vec2 g = p * 1.25 + vec2(0.0, uTime * 0.1), i = floor(g), f = fract(g);
      float a = 9.0, b = 9.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 s = o + 0.5 + 0.38 * sin(uTime * 0.35 + 6.28 * vec2(hash(i + o), hash(i + o + 9.0))) - f;
        float d = dot(s, s);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      float seam = sqrt(b) - sqrt(a), w = fwidth(p.x) * 1.5;
      c = mix(uDeep, uMain, 0.25 * cut(0.4, noise(p * 2.0)));
      c = mix(uMain, c, smoothstep(0.26 - w, 0.26 + w, seam));
      c = mix(uLight, c, smoothstep(0.1 - w, 0.1 + w, seam));
      c = mix(uLight, c, smoothstep(0.52, 0.66, shore));
    } else if (uFlow == 3) {
      c = mix(uDeep, uMain, smoothstep(0.35, 0.75, noise(p * 0.7 + vec2(uTime * 0.06, 0.0))));
      vec2 g = p * 2.4, i = floor(g);
      vec2 at = abs(fract(g) - 0.5 - (vec2(hash(i), hash(i + 4.0)) - 0.5) * 0.6);
      float k = 0.2 * step(0.55, hash(i + 8.0)) * (0.55 + 0.45 * sin(uTime * 3.0 + hash(i) * 30.0));
      if (k > 0.0 && pow(at.x / k, 0.5) + pow(at.y / k, 0.5) < 1.0) c = uLight;
    } else {
      // The ground is far, far below.
      vec2 far = p * 0.55 + vec2(cameraPosition.x * 0.12 + uTime * 0.1, 0.0);
      float n = noise(far) * 0.65 + noise(far * 2.3) * 0.35;
      c = mix(uDeep, uMain, cut(0.36, n));
      c = mix(c, uLight, cut(0.55, n));
    }
    return c;
  }

  void main() {
    vec2 q = vCell;
    // The map opens in the distance and closes under the squad's feet, together with its pieces.
    float open = clamp((uPop.x - 0.05 - max(0.0, -vW.z - 8.0) * 0.013) * 2.4, 0.0, 1.0);
    open *= 1.0 - smoothstep(-6.2, -5.0, vW.z);
    open *= 1.0 - smoothstep(0.1, 0.8, uPop.y);
    if (open < 0.01) discard;
    vec2 wob = (vec2(noise(q * 1.15), noise(q * 1.15 + 19.0)) - 0.5) * uWobble;
    float shut = (1.0 - open) * 0.6;
    vec3 v = cells(q + wob);
    float pool = v.r - shut;
    float mud = v.g + (noise(q * 2.3 + 5.0) - 0.5) * 0.42 - shut;
    // Looking down into a hole, the wall on the far side shows.
    float rim = cells(q + wob + vec2(0.0, 0.5)).r - shut;
    float bank = cells(q + wob + vec2(0.0, 0.42)).r - shut;
    float poolEdge = (pool - 0.5) / max(fwidth(pool), 0.0001);
    float mudEdge = (mud - 0.5) / max(fwidth(mud), 0.0001);
    float dist = distance(cameraPosition, vW);
    float line = clamp(34.0 / dist, 0.7, 3.4) * uInkPx * 1.15;

    vec3 c = uShadowCol * 0.72;
    float a = 0.0;
    float solid = v.b * step(0.5, open);
    // Things stand firmer with a bit of shade around their feet.
    if (solid > 0.12 && solid < 0.75) a = dots(smoothstep(0.1, 0.62, solid) * 0.72) * 0.5;
    float wet = smoothstep(-0.8, 0.8, mudEdge);
    if (wet < 1.0 && mud > 0.36) {
      float drop = dots((mud - 0.36) * 5.0) * 0.9;
      c = mix(c, uMud, drop);
      a = max(a, drop);
    }
    if (wet > 0.0) {
      vec3 m = mix(uMud, uMudDark, cut(0.66, noise(q * 1.9 + 31.0)));
      m = mix(m, uMudLight, cut(0.76, noise(q * 3.1)));
      m = mix(uMudDark * 0.82, m, smoothstep(line * 0.75 - 0.8, line * 0.75 + 0.8, mudEdge));
      c = mix(c, m, wet);
      a = max(a, wet);
    }
    float shore = smoothstep(-line - 0.8, -line + 0.8, poolEdge);
    if (shore > 0.0) {
      vec3 w = surface(q, pool);
      w = mix(INK, w, cut(0.5, rim));
      w = mix(uBank, w, cut(0.5, bank));
      w = mix(INK, w, smoothstep(line - 0.8, line + 0.8, poolEdge));
      c = mix(c, w, max(shore, 1.0 - a));
      a = max(a, shore);
    }
    if (a < 0.02) discard;
    float bi = uBlast.w * max(0.0, 1.0 - distance(uBlast.xyz, vW) / 7.0);
    c += (c * 0.5 + 0.1) * uBlastCol * (step(0.2, bi) * 0.3 + step(0.5, bi) * 0.34);
    float luma = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(c, mix(vec3(0.2, 0.18, 0.27), vec3(0.97, 0.96, 0.93), smoothstep(0.25, 0.7, luma)), uMono);
    c = mix(c, uFog, smoothstep(uFogRange.x, uFogRange.y, dist));
    gl_FragColor = vec4(c, a);
  }
`;

// ---------------------------------------------------------------- the map

interface Rect {
  c: number;
  r: number;
  w: number;
  d: number;
}

/** Cuts an area into rectangles, largest first from the near left. */
function cut(rows: number, has: (i: number) => boolean, used: Uint8Array, maxW: number, maxD: number, rnd: Rng): Rect[] {
  const out: Rect[] = [];
  const free = (c: number, r: number) => c < COLS && r < rows && !used[r * COLS + c] && has(r * COLS + c);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!free(c, r)) continue;
      const wide = 1 + Math.floor(rnd() * maxW * 1.6);
      let w = 1;
      while (w < Math.min(maxW, wide) && free(c + w, r)) w += 1;
      let d = 1;
      while (d < maxD) {
        let all = true;
        for (let k = 0; k < w; k++) all = all && free(c + k, r + d);
        if (!all) break;
        d += 1;
      }
      for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) used[(r + y) * COLS + c + x] = 1;
      out.push({ c, r, w, d });
    }
  }
  return out;
}

export class Terrain {
  readonly group = new THREE.Group();
  private readonly pop = { value: new THREE.Vector2(0, 0) };
  private readonly mono = { value: 0 };
  private readonly pages: Prop | null;
  private readonly pageGeo?: THREE.BufferGeometry;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly map: THREE.DataTexture;
  private readonly paint: THREE.ShaderMaterial;

  constructor(readonly level: LevelMap, quarry: Quarry) {
    const rnd = random(stir(level.seed, 4242));
    const book = this.build(level, quarry.shapes, rnd);
    if (book.size) {
      const geo = book.done();
      this.geos.push(geo);
      this.pageGeo = geo;
      this.pages = new Prop(geo, { shadow: true, pop: this.pop });
      this.group.add(this.pages.group);
    } else this.pages = null;
    this.map = this.chart(level);
    this.paint = this.pour(level, quarry);
  }

  /** Seconds since the map was rolled out. */
  get age(): number {
    return this.pop.value.x;
  }

  /** 0 while it stands, 1 when everything has been folded away. */
  get closed(): number {
    return this.pop.value.y;
  }

  update(dt: number, z: number, mono: number, closing: boolean) {
    this.group.position.z = z;
    this.pop.value.x += dt;
    if (closing) this.pop.value.y = Math.min(1, this.pop.value.y + dt * 2.2);
    this.mono.value = mono;
    if (this.pages) {
      this.pages.look.uMono.value = mono;
      // Whatever is this near has folded flat already.
      Pages.skip(this.pageGeo!, -5 - z);
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.pages?.dispose();
    for (const g of this.geos) g.dispose();
    this.map.dispose();
    this.paint.dispose();
  }

  // ---- walls, fences, plants, bridges

  private build(level: LevelMap, shapes: Shapes, rnd: Rng): Pages {
    const { cells, rows } = level;
    const book = new Pages();
    const main = STYLES[level.recipe.id] ?? 'built';
    // Now and then a group of cells is made of something else, or it would all look machine-made.
    const style = new Array<Style>(cells.length).fill(main);
    for (const tile of [WALL, LOW]) {
      for (const lump of groups(cells.length, (i) => cells[i] === tile)) {
        if (rnd() > (lump.length < 3 ? 0.34 : 0.14)) continue;
        const other: Style = main === 'rock' ? (rnd() < 0.55 ? 'green' : 'built') : main === 'green' ? 'rock' : rnd() < 0.6 ? 'green' : 'rock';
        for (const i of lump) style[i] = other;
      }
    }
    const x = (c: number) => (c - COLS / 2) * CELL;
    const z = (r: number) => -r * CELL;
    const is = (tile: number, kind: Style) => (i: number) => cells[i] === tile && style[i] === kind;
    const v = (n: number) => Math.floor(rnd() * n);
    const used = new Uint8Array(cells.length);

    for (const q of cut(rows, is(WALL, 'built'), used, 4, 3, rnd)) {
      const tall = 0.92 + rnd() * 0.2 + (q.w > 1 && q.d > 1 ? 0.08 : 0);
      book.put(shapes.block(q.w * CELL, q.d * CELL, 1.2, v(6)), x(q.c + q.w / 2), z(q.r + q.d / 2), rnd(), 0, 1, tall);
    }
    for (const q of cut(rows, is(WALL, 'green'), used, 3, 2, rnd)) {
      const w = q.w * CELL;
      const tall = 0.9 + rnd() * 0.24;
      const phase = rnd();
      book.put(shapes.hedge(w, q.d * CELL, 1.05, v(2)), x(q.c + q.w / 2), z(q.r + q.d / 2), phase, 0, 1, tall);
      if (rnd() < 0.42) book.put(shapes.tree(v(3)), x(q.c + 0.5 + v(q.w)), z(q.r + 0.5 + v(q.d)), phase, rnd() * 6, 1);
    }
    // Low cover that fills an area becomes platforms. Rows and rows of fences would be hard to read.
    const low = is(LOW, 'built');
    const at = (c: number, r: number) => c >= 0 && c < COLS && r >= 0 && r < rows && low(r * COLS + c);
    const square = (c: number, r: number) => at(c, r) && at(c + 1, r) && at(c, r + 1) && at(c + 1, r + 1);
    const patch = (i: number) => {
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      return square(c, r) || square(c - 1, r) || square(c, r - 1) || square(c - 1, r - 1);
    };
    for (const q of cut(rows, patch, used, 4, 2, rnd)) {
      book.put(shapes.deck(q.w * CELL, q.d * CELL, v(2)), x(q.c + q.w / 2), z(q.r + q.d / 2), rnd(), 0, 1, 0.94 + rnd() * 0.12);
    }
    for (const q of cut(rows, low, used, 3, 1, rnd)) {
      // Fences that run along the road are laid lengthwise.
      let d = 1;
      while (q.w === 1 && d < 3 && cells[(q.r + d) * COLS + q.c] === LOW && style[(q.r + d) * COLS + q.c] === 'built' && !used[(q.r + d) * COLS + q.c]) used[(q.r + d++) * COLS + q.c] = 1;
      if (q.w === 1 && d === 1) {
        if (rnd() < 0.55) book.put(shapes.stub(v(2)), x(q.c + 0.5), z(q.r + 0.5), rnd(), 0, 1.1);
        else book.put(shapes.rail(CELL, v(2)), x(q.c + 0.5), z(q.r + 0.5), rnd());
      } else if (d > 1) book.put(shapes.rail(d * CELL, v(2)), x(q.c + 0.5), z(q.r + d / 2), rnd(), Math.PI / 2);
      else book.put(shapes.rail(q.w * CELL, v(2)), x(q.c + q.w / 2), z(q.r + 0.5), rnd());
    }

    const wall = (c: number, r: number) => c >= 0 && c < COLS && r >= 0 && r < rows && cells[r * COLS + c] === WALL;
    for (let i = 0; i < cells.length; i++) {
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      const spot: [number, number] = [x(c + 0.5) + (rnd() - 0.5) * 0.08, z(r + 0.5) + (rnd() - 0.5) * 0.08];
      if (is(WALL, 'rock')(i)) {
        // Ridges are highest in the middle.
        const inside = Number(wall(c - 1, r)) + Number(wall(c + 1, r)) + Number(wall(c, r - 1)) + Number(wall(c, r + 1));
        book.put(shapes.lump(1.2, v(4)), ...spot, rnd(), rnd() * 6, 1, 0.82 + rnd() * 0.2 + inside * 0.075, 1);
      } else if (is(LOW, 'rock')(i)) {
        if (rnd() < 0.24) book.put(shapes.stub(v(2)), ...spot, rnd(), 0, 1.05);
        else book.put(shapes.lump(1.2, v(4)), ...spot, rnd(), rnd() * 6, 0.92, 0.36 + rnd() * 0.06, 0.92);
      } else if (is(LOW, 'green')(i)) {
        if (rnd() < 0.12) book.put(shapes.stub(v(2)), ...spot, rnd(), 0, 1.05);
        else book.put(shapes.shrub(v(4)), ...spot, rnd(), 0, 1.02 + rnd() * 0.14);
      } else if (isOpen(cells[i])) {
        const across = this.span(level, c, r, 1, 0);
        const down = this.span(level, c, r, 0, 1);
        if (across || down) book.put(shapes.plank(!!across && (!down || across <= down)), x(c + 0.5), z(r + 0.5), rnd());
      }
    }
    return book;
  }

  /** Width of a crossing with water on both sides in this direction, or 0 if there is none. */
  private span({ cells, rows }: LevelMap, c: number, r: number, dc: number, dr: number): number {
    let wide = 1;
    for (const s of [-1, 1]) {
      let k = 1;
      for (; ; k++) {
        const cc = c + dc * s * k;
        const rr = r + dr * s * k;
        if (cc < 0 || cc >= COLS || rr < 0 || rr >= rows) return 0;
        const tile = cells[rr * COLS + cc];
        if (tile === POOL) break;
        if (!isOpen(tile) || k > 2) return 0;
        wide += 1;
      }
    }
    return wide <= 2 ? wide : 0;
  }

  // ---- water and mud

  /** The cells as a tiny picture: red is water, green is mud, blue is anything solid. */
  private chart({ cells, rows }: LevelMap): THREE.DataTexture {
    const data = new Uint8Array(cells.length * 4);
    cells.forEach((tile, i) => {
      data[i * 4] = tile === POOL ? 255 : 0;
      data[i * 4 + 1] = tile === MUD ? 255 : 0;
      data[i * 4 + 2] = tile === WALL || tile === LOW ? 255 : 0;
      data[i * 4 + 3] = 255;
    });
    const t = new THREE.DataTexture(data, COLS, rows, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  private pour(level: LevelMap, { cover, grade }: Quarry): THREE.ShaderMaterial {
    const geo = new THREE.PlaneGeometry(COLS * CELL + 1.2, level.rows * CELL + 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, (-level.rows * CELL) / 2);
    const paint = (hex: string) => ({ value: new THREE.Color(grade.color(hex)) });
    const [mud, mudDark, mudLight] = cover.mud;
    const mat = new THREE.ShaderMaterial({
      vertexShader: FLOOR_VERT,
      fragmentShader: FLOOR_FRAG,
      uniforms: {
        ...light,
        map: { value: this.map },
        uSize: { value: new THREE.Vector2(COLS, level.rows) },
        uPop: this.pop,
        uMono: this.mono,
        // What people dig has straight edges.
        uWobble: { value: STYLES[level.recipe.id] === 'built' ? 0.12 : 0.7 },
        uFlow: { value: cover.pool.flow },
        uDeep: paint(cover.pool.deep), uMain: paint(cover.pool.main), uLight: paint(cover.pool.light), uBank: paint(cover.pool.bank),
        uMud: paint(mud), uMudDark: paint(mudDark), uMudLight: paint(mudLight),
      },
      // Drawn between the road and the shadows, so it cannot wait for the transparent things.
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.006;
    mesh.renderOrder = (ORDER.ground + ORDER.shadow) / 2;
    mesh.frustumCulled = false;
    this.geos.push(geo);
    this.group.add(mesh);
    return mat;
  }
}
