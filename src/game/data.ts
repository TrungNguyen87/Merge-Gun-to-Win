import type { GunStats, UpgradesState } from './types';
import { PRESTIGE_PREFIXES, WEAPONS } from './weapons';
import { WORLD_SIZE } from './worlds';

export const GRID_COLS = 5;
export const GRID_ROWS = 4;
export const GRID_SIZE = GRID_COLS * GRID_ROWS; // 20
export const REBIRTH_UNLOCK_STAGE = 50;
export const BOSS_TIMER_SECONDS = 35;
export const MAX_OFFLINE_SECONDS = 8 * 60 * 60; // 8 hours
export const CRIT_MAX_LEVEL = 15; // 15 * 4% = 60% crit chance

export function isBossStageNumber(stage: number): boolean {
  return stage > 0 && stage % 10 === 0;
}

const gunStatsCache = new Map<number, GunStats>();

/** Stats for any tier. Past the last named weapon the bodies repeat with a prestige finish. */
export function getGunStats(tier: number): GunStats {
  const safeTier = Math.max(1, Math.floor(tier));
  const cached = gunStatsCache.get(safeTier);
  if (cached) return cached;

  const def = WEAPONS[(safeTier - 1) % WEAPONS.length];
  let name = def.name;
  if (safeTier > WEAPONS.length) {
    const extra = safeTier - WEAPONS.length;
    const prefix = PRESTIGE_PREFIXES[extra % PRESTIGE_PREFIXES.length];
    name = `${prefix} ${def.name} Mk.${Math.floor(extra / PRESTIGE_PREFIXES.length) + 2}`;
  }

  // Every merge multiplies damage by 2.16, so one merged gun always beats the two it was made of.
  const dps = 15 * Math.pow(2.16, safeTier - 1);
  const stats: GunStats = {
    tier: safeTier,
    name,
    blurb: def.blurb,
    style: def.style,
    damagePerShot: dps / (def.rate * def.count),
    fireRate: def.rate,
    pellets: def.style === 'spread' ? def.count : 1,
    burstCount: def.style === 'spread' ? 1 : def.count,
    dps,
    color: def.color,
    accent: def.accent,
  };
  gunStatsCache.set(safeTier, stats);
  return stats;
}

export function getDamageMultiplier(upgrades: UpgradesState): number {
  return 1 + upgrades.masteryLevel * 0.15;
}

export function getNextRebirthStage(rebirthCount: number): number {
  return (Math.max(0, Math.floor(rebirthCount)) + 1) * REBIRTH_UNLOCK_STAGE;
}

export function getRebirthDamageMultiplier(rebirthCount: number): number {
  return 1 + Math.max(0, Math.floor(rebirthCount));
}

export function getRebirthGoldMultiplier(rebirthCount: number): number {
  return 1 + Math.max(0, Math.floor(rebirthCount)) * 0.25;
}

export function getRebirthGemReward(maxStageReached: number): number {
  const stage = Math.max(REBIRTH_UNLOCK_STAGE, Math.floor(maxStageReached));
  return 50 + stage * 2;
}

export function getCritChance(upgrades: UpgradesState): number {
  return Math.min(0.6, 0.04 + upgrades.critLevel * 0.04);
}

export function getCritMultiplier(upgrades: UpgradesState): number {
  return 1.75 + upgrades.critLevel * 0.25;
}

/**
 * Gold per level. It starts out climbing a little slower than the villains' health, so that upgrades
 * matter, and keeps pace with it from `from` on, or the thousandth level would be out of reach.
 */
export const GOLD = { minion: 14, clear: 48, early: 1.31, from: 60, later: 1.33, supplyFrom: 160 };

/** Endless mode stops getting harder here, because a little further on the numbers no longer fit into a double. */
const SUMMIT = 2200;
const levelsUp = (stage: number): number => Math.min(SUMMIT, Math.max(0, stage - 1));

/** Growth between the first level and this one: slow up to a certain level, steady after it. */
const climb = (stage: number, early: number, from: number): number => {
  const s = levelsUp(stage);
  return Math.pow(early, Math.min(s, from)) * Math.pow(GOLD.later, Math.max(0, s - from));
};

export function getSupplyGoldPerSec(upgrades: UpgradesState, stage: number): number {
  const l = upgrades.supplyLevel;
  // Upgrades add up quicker than levels do, so the share of the supply line would grow for ever without a brake.
  const brake = Math.pow(GOLD.supplyFrom / Math.max(GOLD.supplyFrom, stage - 1), 2);
  return Math.max(1, Math.floor((2.5 + l * 3.5) * (1 + l * 0.12) * climb(stage, 1.26, GOLD.supplyFrom) * brake));
}

/**
 * Shop economy. Every purchase makes the next one dearer, which on its own would stall the run for
 * good. So the shop grows with the player: a better best gun means better stock, and every time the
 * stock improves the price climb is partly forgiven.
 */
export const SHOP = {
  /** price growth per shop tier: steep while damage upgrades are cheap, gentler later on */
  tiers: [
    { upTo: 12, factor: 2.85 },
    { upTo: 30, factor: 2.3 },
    { upTo: Infinity, factor: 2.18 },
  ],
  /** price growth per purchase */
  growth: 1.12,
  /** the shop sells guns this far below the best gun of the run */
  gap: 4,
  /** share of the price climb that survives when the stock improves */
  relief: 0.5,
};

/** Tier the shop sells: follows the best gun, never below the starting tier bought with gems. */
export function getBuyTier(upgrades: UpgradesState, bestTier: number): number {
  return Math.max(1 + upgrades.startTierLevel, bestTier - SHOP.gap);
}

export function getBuyCost(tier: number, buyCount: number): number {
  let price = 20;
  let from = 1;
  for (const step of SHOP.tiers) {
    const to = Math.min(tier, step.upTo);
    if (to > from) price *= step.factor ** (to - from);
    from = Math.max(from, to);
  }
  return Math.floor(price * SHOP.growth ** Math.max(0, buyCount));
}

export function getSellValue(tier: number): number {
  const safeTier = Math.max(1, Math.floor(tier));
  return Math.max(5, Math.floor(10 * Math.pow(1.78, safeTier - 1)));
}

/**
 * Health of an ordinary goon on stage 1, how much tougher they get over the first dozen stages on
 * top of the steady growth, and how many goons' worth of health a boss has.
 */
export const ENEMY = { hp: 44, ramp: 1.3, boss: 22 };

export function getEnemyBaseHp(stage: number): number {
  const s = levelsUp(stage);
  return Math.floor(ENEMY.hp * (1 + ENEMY.ramp * (1 - Math.exp(-s / 5))) * Math.pow(1.33, s));
}

export function getEnemyGoldValue(stage: number, kind: 'minion' | 'elite' | 'boss'): number {
  const base = Math.floor(GOLD.minion * climb(stage, GOLD.early, GOLD.from));
  if (kind === 'boss') return Math.floor(base * 14);
  if (kind === 'elite') return Math.floor(base * 2.6);
  return base;
}

export function getStageClearRewards(stage: number): { gold: number; gems: number } {
  const later = stage > WORLD_SIZE;
  const gold = Math.floor(GOLD.clear * climb(stage, 1.33, GOLD.from));
  let gems = later ? 5 : 3;
  if (stage % 10 === 0) gems = (later ? 40 : 25) + Math.floor(stage / 2);
  else if (stage % 5 === 0) gems = (later ? 16 : 10) + Math.floor(stage / 10);
  return { gold, gems };
}

/** The three stars of a level, one bit each. They add up over several visits. */
export const STAR = { done: 1, wall: 2, time: 4 };
/** Percent of the barricade that has to be left, and seconds in which a level has to be finished. */
export const WALL_GOAL = 80;
export const getTimeGoal = (stage: number): number => (isBossStageNumber(stage) ? 25 : 18);

export function getStars(stage: number, wall: number, seconds: number): number {
  return STAR.done | (wall >= WALL_GOAL ? STAR.wall : 0) | (seconds <= getTimeGoal(stage) ? STAR.time : 0);
}

/** Gems for a sector with all thirty stars. */
export const PERFECT_SECTOR_GEMS = 30;

export function getStartTierUpgradeCost(level: number): number {
  return Math.floor(18 * Math.pow(1.62, level));
}

export function getMasteryUpgradeCost(level: number): number {
  return Math.floor(140 * Math.pow(1.48, level));
}

export function getSupplyUpgradeCost(level: number): number {
  return Math.floor(120 * Math.pow(1.44, level));
}

export function getCritUpgradeCost(level: number): number {
  return Math.floor(15 * Math.pow(1.42, level));
}

export function getFortifyUpgradeCost(level: number): number {
  return Math.floor(110 * Math.pow(1.5, level));
}

/** Share of barricade damage that is shrugged off, 0..1. */
export function getFortifyBlock(level: number): number {
  return 1 - 1 / (1 + Math.max(0, level) * 0.2);
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs < 1000) return Math.floor(n).toString();
  let tier = Math.floor(Math.log10(abs) / 3);
  let scaled = n / Math.pow(10, tier * 3);
  if (Math.abs(scaled) >= 999.5) {
    tier += 1;
    scaled /= 1000;
  }
  const formatted = scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
  return `${formatted.replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1')}${suffix(tier)}`;
}

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd'];
/** Where the proper names run out, letters take over: aa, ab, ac and so on. */
function suffix(tier: number): string {
  if (tier < SUFFIXES.length) return SUFFIXES[tier];
  const n = tier - SUFFIXES.length;
  return String.fromCharCode(97 + Math.floor(n / 26), 97 + (n % 26));
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
