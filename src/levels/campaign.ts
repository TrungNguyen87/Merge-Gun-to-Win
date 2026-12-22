/**
 * The campaign. Given a level number, decides everything about that level: which algorithm draws the
 * map, how crowded it is, who comes marching in, what is odd about it and what it is called. Nothing
 * is stored. Change CAMPAIGN_SEED and all thousand levels are new ones.
 */
import { getBiomeForStage } from '../game/worlds';
import type { VillainClass } from '../game/types';
import { drawMap } from './generate';
import type { LevelMap } from './generate';
import { BOSS_WORDS, MAP_WORDS, PLACE_WORDS } from './names';
import { KINDS, RECIPES } from './recipes';
import type { MapKind } from './recipes';
import { mix, pick, random, shuffle } from './rng';
import type { Rng } from './rng';

export const CAMPAIGN_SEED = 100_000;
export const LEVELS = 1000;
export const SECTOR = 10;

// ---------------------------------------------------------------- who comes marching in

/** The level a villain class shows up in for the first time. */
export const DEBUT: Record<VillainClass, number> = {
  grunt: 1, brute: 2, runner: 3, shield: 6, captain: 12, bomber: 16, gunner: 17, sniper: 23, flyer: 28, medic: 34,
};

export interface Theme {
  title: string;
  mix: VillainClass[];
}

/** The first two sectors are fixed, because they introduce the villains one at a time. */
const OPENING: Theme[] = [
  { title: 'Welcoming Committee', mix: ['grunt'] },
  { title: 'Big Boned', mix: ['grunt', 'grunt', 'brute'] },
  { title: 'Rush Hour', mix: ['runner', 'runner', 'grunt'] },
  { title: 'Traffic Jam', mix: ['grunt', 'runner', 'grunt'] },
  { title: 'Heavy Traffic', mix: ['brute', 'grunt', 'runner'] },
  { title: 'Shield Wall', mix: ['shield', 'grunt', 'shield'] },
  { title: 'Hide and Sneak', mix: ['shield', 'runner', 'runner'] },
  { title: 'Brute Force', mix: ['brute', 'grunt', 'runner', 'grunt'] },
  { title: 'Everybody Now', mix: ['shield', 'runner', 'grunt', 'brute'] },
  { title: 'Boss Fight', mix: ['grunt'] },
  { title: 'Stone Faces', mix: ['grunt', 'shield', 'grunt'] },
  { title: 'Chain of Command', mix: ['grunt', 'captain', 'grunt', 'runner'] },
  { title: 'Smash and Dash', mix: ['brute', 'runner', 'runner', 'grunt'] },
  { title: 'Marching Band', mix: ['grunt', 'grunt', 'captain', 'grunt', 'shield'] },
  { title: 'Cavalry Charge', mix: ['captain', 'runner', 'runner', 'brute'] },
  { title: 'Short Fuses', mix: ['bomber', 'grunt', 'grunt', 'bomber', 'runner'] },
  { title: 'Shooting Gallery', mix: ['shield', 'gunner', 'grunt', 'gunner'] },
  { title: 'Boom Town', mix: ['bomber', 'bomber', 'runner', 'grunt'] },
  { title: 'Everybody Now', mix: ['captain', 'shield', 'bomber', 'gunner', 'runner', 'brute'] },
];

/** Later on, any crowd whose members have all been introduced can turn up. */
const CROWDS: Theme[] = [
  { title: 'Welcoming Committee', mix: ['grunt', 'grunt', 'runner', 'grunt'] },
  { title: 'Chain of Command', mix: ['grunt', 'captain', 'grunt', 'runner'] },
  { title: 'Rush Hour', mix: ['runner', 'runner', 'grunt', 'runner'] },
  { title: 'Shield Wall', mix: ['shield', 'grunt', 'shield', 'medic'] },
  { title: 'Heavy Traffic', mix: ['brute', 'runner', 'medic', 'grunt'] },
  { title: 'Short Fuses', mix: ['bomber', 'grunt', 'grunt', 'bomber', 'runner'] },
  { title: 'Shooting Gallery', mix: ['shield', 'gunner', 'grunt', 'gunner'] },
  { title: 'Air Raid', mix: ['flyer', 'runner', 'flyer', 'grunt'] },
  { title: 'Stone Faces', mix: ['grunt', 'shield', 'grunt', 'captain'] },
  { title: 'Big Boned', mix: ['grunt', 'brute', 'grunt'] },
  { title: 'Sniper Alley', mix: ['sniper', 'grunt', 'runner', 'grunt', 'sniper'] },
  { title: 'Dead Serious', mix: ['captain', 'shield', 'grunt', 'medic', 'shield'] },
  { title: 'Bad Company', mix: ['bomber', 'runner', 'sniper', 'grunt'] },
  { title: 'Mortar Monday', mix: ['gunner', 'grunt', 'shield', 'gunner'] },
  { title: 'Cavalry Charge', mix: ['captain', 'runner', 'runner', 'brute'] },
  { title: 'House Call', mix: ['medic', 'brute', 'grunt', 'shield'] },
  { title: 'Boom Town', mix: ['bomber', 'bomber', 'runner', 'grunt'] },
  { title: 'Red Dot Special', mix: ['sniper', 'shield', 'sniper', 'grunt'] },
  { title: 'Marching Band', mix: ['grunt', 'grunt', 'captain', 'grunt', 'shield'] },
  { title: 'Long Range', mix: ['gunner', 'sniper', 'grunt', 'shield'] },
  { title: 'Smash and Dash', mix: ['brute', 'runner', 'runner', 'grunt'] },
  { title: 'Flying Doctors', mix: ['flyer', 'medic', 'flyer', 'runner'] },
  { title: 'Rolling Thunder', mix: ['gunner', 'bomber', 'brute', 'grunt'] },
  { title: 'Night Shift', mix: ['shield', 'runner', 'flyer', 'grunt'] },
  { title: 'Family Reunion', mix: ['grunt', 'brute', 'runner', 'shield', 'grunt'] },
  { title: 'Special Delivery', mix: ['bomber', 'shield', 'bomber', 'captain'] },
  { title: 'Everybody Now', mix: ['captain', 'sniper', 'shield', 'flyer', 'bomber', 'gunner', 'medic'] },
];

/** How a wave lines up at the far end. */
export type Formation = 'rows' | 'wedge' | 'column' | 'flanks';
const FORMATIONS: Formation[] = ['rows', 'rows', 'wedge', 'column', 'flanks'];

// ---------------------------------------------------------------- twists

export type TwistId = 'none' | 'swarm' | 'giants' | 'hurry' | 'powder' | 'mud' | 'payday' | 'fog' | 'ambush' | 'plated';

export const TWISTS: Record<TwistId, { name: string; blurb: string }> = {
  none: { name: '', blurb: '' },
  swarm: { name: 'Swarm', blurb: 'Twice the villains, half the size' },
  giants: { name: 'Giants', blurb: 'Few villains, but enormous ones' },
  hurry: { name: 'Fast Forward', blurb: 'Villains are fast but fragile' },
  powder: { name: 'Powder Keg', blurb: 'Explosive barrels everywhere' },
  mud: { name: 'Mudslide', blurb: 'Deep mud slows villains down' },
  payday: { name: 'Payday', blurb: 'Villains drop 60% more gold' },
  fog: { name: 'Thick Fog', blurb: 'You see villains late' },
  ambush: { name: 'Ambush', blurb: 'Villains start much closer' },
  plated: { name: 'Plated', blurb: 'Everybody brought a shield' },
};
/** Twists begin once the player has seen the plain game. */
const TWISTS_FROM = 21;
const TWIST_SHARE = 0.42;

// ---------------------------------------------------------------- the levels

export interface Level {
  n: number;
  /** 1..10, position inside the sector; 10 is the boss */
  step: number;
  boss: boolean;
  seed: number;
  name: string;
  kind: MapKind;
  /** index into RECIPES */
  recipe: number;
  density: number;
  theme: Theme;
  twist: TwistId;
  formation: Formation;
}

/** One of each kind in an order that starts gently. */
const FIRST_SECTOR = ['rubble', 'yards', 'lakes', 'rooms', 'pits', 'hedges', 'cave', 'river', 'town', 'blocks'];

const levels: Level[] = [];
const names = new Set<string>();
/** how often each kind and twist has been used, so that variants and twists take turns */
const used: Record<string, number> = {};
let bag: Theme[] = [];

/** Levels are decided a sector at a time, because neighbours should not look alike. */
function addSector() {
  const start = levels.length + 1;
  const rnd = random(mix(CAMPAIGN_SEED, start, 1));
  const before = levels[levels.length - 1]?.kind;
  let order: MapKind[];
  do {
    order = [...shuffle(rnd, [...KINDS]), ...shuffle(rnd, [...KINDS]).slice(0, 4)];
  } while (order[0] === before || order.some((k, i) => i > 0 && k === order[i - 1]));
  let last: TwistId = levels[levels.length - 1]?.twist ?? 'none';

  for (let step = 1; step <= SECTOR; step++) {
    const n = start + step - 1;
    const boss = step === SECTOR;
    const own = random(mix(CAMPAIGN_SEED, n, 2));
    let recipe: number;
    if (n <= SECTOR) recipe = RECIPES.findIndex((r) => r.id === FIRST_SECTOR[n - 1]);
    else {
      const kind = order[step - 1];
      const turn = (used[kind] = (used[kind] ?? 0) + 1);
      recipe = KINDS.indexOf(kind) * 3 + (turn % 3);
    }
    const twist = boss || n < TWISTS_FROM || own() > TWIST_SHARE ? 'none' : nextTwist(own, last);
    last = twist;
    // The first sector fills up slowly, and every sector has a roomy level in the middle to breathe.
    const ramp = Math.min(1, 0.3 + (n - 1) * 0.07);
    const density = ramp * (boss ? 1 : step === 5 && n > SECTOR ? 0.7 : 0.8 + 0.2 * own());
    levels.push({
      n, step, boss, recipe, twist, density,
      seed: mix(CAMPAIGN_SEED, n, 3),
      kind: RECIPES[recipe].kind,
      name: nameFor(n, boss, RECIPES[recipe].id, own),
      theme: themeFor(n, boss, own),
      formation: n < 6 ? 'rows' : pick(own, FORMATIONS),
    });
  }
}

function nextTwist(rnd: Rng, last: TwistId): TwistId {
  const rest = (Object.keys(TWISTS) as TwistId[]).filter((t) => t !== 'none' && t !== last);
  const least = Math.min(...rest.map((t) => used[t] ?? 0));
  const twist = pick(rnd, rest.filter((t) => (used[t] ?? 0) === least));
  used[twist] = least + 1;
  return twist;
}

function themeFor(n: number, boss: boolean, rnd: Rng): Theme {
  if (boss || n <= OPENING.length) return OPENING[Math.min(n, OPENING.length) - 1];
  // Drawn from a bag, so that every crowd turns up before the first one comes back.
  const known = (t: Theme) => t.mix.every((c) => DEBUT[c] <= n);
  if (!bag.some(known)) bag = [...CROWDS];
  // Newcomers are shown off right away.
  const fresh = bag.filter((t) => known(t) && t.mix.some((c) => DEBUT[c] === n));
  const theme = pick(rnd, fresh.length ? fresh : bag.filter(known));
  bag = bag.filter((t) => t !== theme);
  return theme;
}

function nameFor(n: number, boss: boolean, recipe: string, rnd: Rng): string {
  const places = PLACE_WORDS[getBiomeForStage(n).headgear];
  const kinds = boss ? BOSS_WORDS : MAP_WORDS[recipe];
  let name = '';
  for (let i = 0; i < 400; i++) {
    name = `${pick(rnd, places)} ${pick(rnd, kinds)}`;
    if (!names.has(name)) break;
  }
  names.add(name);
  return name;
}

export function getLevel(n: number): Level {
  const at = Math.max(1, Math.floor(n));
  while (levels.length < at) addSector();
  return levels[at - 1];
}

const maps = new Map<number, LevelMap>();
const drafts = new Map<number, Generator<void, LevelMap>>();
const KEEP = 1200;

/** Works on a map for a few milliseconds, so that it is ready when it is needed. True once it is. */
export function prepareMap(n: number): boolean {
  if (maps.has(n)) return true;
  let work = drafts.get(n);
  if (!work) {
    const level = getLevel(n);
    work = drawMap({
      recipe: level.recipe,
      seed: level.seed,
      boss: level.boss,
      density: level.density,
      barrels: level.twist === 'powder' ? 3 : 1,
      mud: level.twist === 'mud' ? 6 : 1,
    });
    drafts.set(n, work);
  }
  const step = work.next();
  if (!step.done) return false;
  drafts.delete(n);
  if (maps.size >= KEEP) maps.delete(maps.keys().next().value!);
  maps.set(n, step.value);
  return true;
}

export function getMap(n: number): LevelMap {
  while (!prepareMap(n));
  return maps.get(n)!;
}

/** Short code that identifies a level, shown to the curious. */
export const seedCode = (level: Level) => level.seed.toString(16).toUpperCase().padStart(8, '0');

