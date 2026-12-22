/**
 * Builds all thousand levels and proves that they can be played: npm run check:levels
 * It runs before every deployment, so a change to the level engine cannot break the live game.
 */
import { RECIPES } from '../src/levels/recipes';
import { DEBUT, LEVELS, SECTOR, TWISTS, getLevel, getMap } from '../src/levels/campaign';
import type { Level } from '../src/levels/campaign';
import { APRON, buildMap } from '../src/levels/generate';
import type { LevelMap } from '../src/levels/generate';
import { ARENA_ROWS, BARREL, COLS, MUD, STOP_ROWS, TAIL_ROWS, isOpen } from '../src/levels/road';
import { SECTORS } from '../src/game/worlds';

const faults: string[] = [];
const expect = (ok: boolean, level: number, what: string) => {
  if (!ok) faults.push(`Level ${level} (${RECIPES[getLevel(level).recipe].id}): ${what}`);
};

/** Marks the ground that can be walked to from the barricade. Kept apart from the engine's own search on purpose. */
function walkable({ cells, rows }: LevelMap): boolean[] {
  const seen = new Array<boolean>(cells.length).fill(false);
  const visit = (c: number, r: number) => {
    const i = r * COLS + c;
    if (c < 0 || c >= COLS || r < 0 || r >= rows || seen[i] || !isOpen(cells[i])) return;
    seen[i] = true;
    todo.push([c, r]);
  };
  const todo: Array<[number, number]> = [];
  for (let c = 0; c < COLS; c++) visit(c, 0);
  while (todo.length) {
    const [c, r] = todo.pop()!;
    visit(c - 1, r);
    visit(c + 1, r);
    visit(c, r - 1);
    visit(c, r + 1);
  }
  return seen;
}

function checkMap(level: Level, map: LevelMap) {
  const { n } = level;
  const { cells, rows, stops, stats } = map;
  const tile = (c: number, r: number) => cells[r * COLS + c];
  expect(rows === (level.boss ? ARENA_ROWS : 3 * STOP_ROWS + TAIL_ROWS) && cells.length === rows * COLS, n, 'has the wrong size');
  expect(cells.every((t) => t <= MUD), n, 'contains an unknown tile');

  const seen = walkable(map);
  expect(cells.every((t, i) => !isOpen(t) || seen[i]), n, 'has ground that nobody can reach');
  expect(seen.slice(-COLS).some(Boolean), n, 'cannot be crossed');
  for (let k = 0; k < stops; k++) {
    const front = cells.slice(k * STOP_ROWS * COLS, (k * STOP_ROWS + APRON) * COLS);
    expect(front.every(isOpen), n, `is blocked in front of barricade ${k + 1}`);
  }

  if (level.boss) {
    for (let r = 0; r < rows; r++) {
      for (let c = 3; c < COLS - 3; c++) expect(isOpen(tile(c, r)), n, `has something in the boss's way at ${c}, ${r}`);
      for (let c = 0; c < COLS / 2; c++) {
        const [a, b] = [tile(c, r), tile(COLS - 1 - c, r)];
        expect(a === b || a === BARREL || b === BARREL, n, `is lopsided in row ${r}`);
      }
    }
    return;
  }
  expect(stats.blocked <= 0.45, n, `is too crowded: ${stats.blocked}`);
  expect(stats.open >= 0.6, n, `hides the villains too well: ${stats.open}`);
  expect(stats.detour <= 1.5, n, `sends the villains the long way round: ${stats.detour}`);
}

const names = new Map<string, number>();
const maps = new Map<string, number>();
const table = new Map<string, { levels: number; blocked: number; water: number; detour: number; open: number }>();
let time = 0;
let slowest = 0;

for (let n = 1; n <= LEVELS; n++) {
  const level = getLevel(n);
  const before = n > 1 ? getLevel(n - 1) : null;
  expect(level.boss === (n % SECTOR === 0), n, 'has its boss in the wrong place');
  expect(!names.has(level.name), n, `shares the name "${level.name}" with level ${names.get(level.name)}`);
  expect(!before || before.kind !== level.kind, n, 'uses the same algorithm as the level before');
  expect(!before || level.twist === 'none' || before.twist !== level.twist, n, 'repeats the twist of the level before');
  expect(level.theme.mix.every((c) => DEBUT[c] <= n), n, 'brings villains who have not been introduced yet');
  names.set(level.name, n);

  const start = performance.now();
  const map = getMap(n);
  const ms = performance.now() - start;
  time += ms;
  slowest = Math.max(slowest, ms);
  checkMap(level, map);

  const print = map.cells.join('');
  expect(!maps.has(print), n, `has the same map as level ${maps.get(print)}`);
  maps.set(print, n);
  // The same seed has to give the same map every time and on every device.
  if (n % 25 === 7 || level.boss) {
    const again = buildMap({ recipe: level.recipe, seed: level.seed, boss: level.boss, density: level.density, barrels: level.twist === 'powder' ? 3 : 1, mud: level.twist === 'mud' ? 6 : 1 });
    expect(again.cells.join('') === print, n, 'comes out differently the second time');
  }

  const row = table.get(level.kind) ?? { levels: 0, blocked: 0, water: 0, detour: 0, open: 0 };
  row.levels += 1;
  if (!level.boss) for (const key of ['blocked', 'water', 'detour', 'open'] as const) row[key] += map.stats[key];
  table.set(level.kind, row);
}

for (let start = 1; start <= LEVELS; start += SECTOR) {
  const kinds = new Set(Array.from({ length: SECTOR }, (_, i) => getLevel(start + i).kind));
  expect(kinds.size === 6, start, `starts a sector that only uses ${kinds.size} of the six algorithms`);
}
const all = Array.from({ length: LEVELS }, (_, i) => getLevel(i + 1));
for (const [i, { id }] of RECIPES.entries()) if (!all.some((l) => l.recipe === i)) faults.push(`Nobody uses the recipe "${id}"`);
for (const twist of Object.keys(TWISTS)) if (!all.some((l) => l.twist === twist)) faults.push(`Nobody uses the twist "${twist}"`);
if (new Set(SECTORS.map((s) => s.name)).size !== LEVELS / SECTOR) faults.push('Two sectors share a name');
if (new Set(SECTORS.map((s) => s.bossName)).size !== LEVELS / SECTOR) faults.push('Two bosses share a name');

const fights = (kind: string) => all.filter((l) => l.kind === kind && !l.boss).length;
console.table(
  Object.fromEntries(
    [...table].map(([kind, r]) => {
      const mean = (sum: number) => Number((sum / fights(kind)).toFixed(2));
      return [kind, { levels: r.levels, blocked: mean(r.blocked), water: mean(r.water), detour: mean(r.detour), 'in view': mean(r.open) }];
    })
  )
);
console.log(`${LEVELS} levels, ${names.size} names, ${maps.size} different maps, ${(time / LEVELS).toFixed(1)} ms each, ${slowest.toFixed(0)} ms at most`);

if (faults.length) {
  console.error(faults.slice(0, 40).join('\n'));
  throw new Error(`${faults.length} faults in the campaign`);
}
console.log('All levels can be played.');
