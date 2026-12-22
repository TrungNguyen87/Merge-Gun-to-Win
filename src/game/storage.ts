import { GRID_SIZE, MAX_OFFLINE_SECONDS, REBIRTH_UNLOCK_STAGE, STAR, getSupplyGoldPerSec } from './data';
import { FIRST_SQUAD, RECRUITS, checkSquad, recruitsBy } from './squad';
import { GunItem, OfflineEarningsInfo, SaveData, TipId, VillainClass } from './types';
import { LAST_LEVEL } from './worlds';

const STORAGE_KEY = 'merge_gun_100_villain_hunt_v1';
const SAVE_VERSION = 1;

const CLASS_IDS: VillainClass[] = ['grunt', 'runner', 'brute', 'shield', 'bomber', 'flyer', 'medic', 'gunner', 'captain', 'sniper'];
const TIP_IDS: TipId[] = ['merge', 'move', 'tap', 'weak', 'skill', 'barrel'];
/** Stage at which each special move is handed out. */
export const SKILL_STAGES = [4, 8, 15];

let gunUidCounter = 1;
export function createGunId(): string {
  gunUidCounter += 1;
  return `g_${Date.now().toString(36)}_${gunUidCounter.toString(36)}`;
}

export function createInitialSave(): SaveData {
  const grid: Array<GunItem | null> = Array(GRID_SIZE).fill(null);
  // Start with two Tier-1 pistols so players can fire immediately AND try merging right away
  grid[0] = { id: createGunId(), tier: 1 };
  grid[1] = { id: createGunId(), tier: 1 };
  return {
    version: SAVE_VERSION,
    gold: 160,
    gems: 15,
    stage: 1,
    maxStageReached: 1,
    highestTierMerged: 1,
    runTier: 1,
    buyCount: 0,
    autoAdvance: true,
    muted: false,
    music: true,
    endlessMode: false,
    bestStage: 1,
    stars: '',
    premiumPackOwned: false,
    speed3xOwned: false,
    gameSpeed: 1,
    rebirthCount: 0,
    totalKills: 0,
    totalMerges: 0,
    bossesBeaten: 0,
    bestCombo: 0,
    recruits: 2,
    squad: [...FIRST_SQUAD],
    joined: 0,
    benchSeen: 0,
    skills: 0,
    metVillains: [],
    tips: [],
    grid,
    upgrades: {
      startTierLevel: 0,
      masteryLevel: 0,
      supplyLevel: 0,
      critLevel: 0,
      fortifyLevel: 0,
    },
    lastSavedAt: Date.now(),
  };
}

export function loadSave(): { data: SaveData; hasExisting: boolean; offline: OfflineEarningsInfo | null } {
  if (typeof window === 'undefined') {
    return { data: createInitialSave(), hasExisting: false, offline: null };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { data: createInitialSave(), hasExisting: false, offline: null };
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.grid)) {
      return { data: createInitialSave(), hasExisting: false, offline: null };
    }

    const base = createInitialSave();
    const grid: Array<GunItem | null> = Array(GRID_SIZE).fill(null);
    for (let i = 0; i < GRID_SIZE; i++) {
      const slot = parsed.grid[i];
      if (slot && typeof slot.tier === 'number' && Number.isFinite(slot.tier) && slot.tier >= 1) {
        grid[i] = {
          id: typeof slot.id === 'string' ? slot.id : createGunId(),
          tier: Math.floor(slot.tier),
        };
      }
    }

    const stage = Math.max(1, Math.floor(Number(parsed.stage) || 1));
    const maxStageReached = Math.max(stage, Math.floor(Number(parsed.maxStageReached) || 1));
    const upgrades = {
      startTierLevel: Math.max(0, Math.floor(Number(parsed.upgrades?.startTierLevel) || 0)),
      masteryLevel: Math.max(0, Math.floor(Number(parsed.upgrades?.masteryLevel) || 0)),
      supplyLevel: Math.max(0, Math.floor(Number(parsed.upgrades?.supplyLevel) || 0)),
      critLevel: Math.max(0, Math.min(15, Math.floor(Number(parsed.upgrades?.critLevel) || 0))),
      // Added later: older runs start with the barricade they would have needed to get this far.
      fortifyLevel: Math.max(0, Math.floor(Number(parsed.upgrades?.fortifyLevel ?? maxStageReached * 0.6) || 0)),
    };

    // Runs saved before the squad existed: work out what they would have earned by now.
    const veteran = maxStageReached > 3 || Number(parsed.rebirthCount) > 0;
    const guns = grid.filter(Boolean).length;
    const bestGun = grid.reduce((top, g) => Math.max(top, g?.tier ?? 1), 1);
    const recruits = Math.floor(Number(parsed.recruits)) || (veteran ? 5 : Math.max(2, Math.min(5, guns)));
    const skills = Math.max(
      Math.floor(Number(parsed.skills)) || 0,
      Number(parsed.rebirthCount) > 0 ? 3 : SKILL_STAGES.filter((st) => maxStageReached >= st).length
    );

    // Nobody gets sent home, so a rebirth in an older run means that everybody had joined.
    const signedUp = Math.floor(Number(parsed.joined ?? (Number(parsed.rebirthCount) > 0 ? RECRUITS.length : 0))) || 0;
    const joined = Math.max(recruitsBy(maxStageReached), Math.min(RECRUITS.length, signedUp));

    // Every rebirth proves how far the run before it must have come.
    const rebirthCount = Math.max(0, Math.floor(Number(parsed.rebirthCount) || 0));
    const bestStage = Math.max(maxStageReached, rebirthCount * REBIRTH_UNLOCK_STAGE, Math.floor(Number(parsed.bestStage)) || 1);

    const data: SaveData = {
      version: SAVE_VERSION,
      gold: Math.max(0, Number.isFinite(parsed.gold) ? Number(parsed.gold) : base.gold),
      gems: Math.max(0, Math.floor(Number.isFinite(parsed.gems) ? Number(parsed.gems) : base.gems)),
      stage,
      maxStageReached,
      highestTierMerged: Math.max(1, Math.floor(Number(parsed.highestTierMerged) || 1)),
      runTier: Math.max(bestGun, Math.floor(Number(parsed.runTier)) || 1),
      // The shop used to have no price relief; long runs get it granted retroactively.
      buyCount: Math.min(parsed.runTier ? 1e6 : 24, Math.max(0, Math.floor(Number(parsed.buyCount) || 0))),
      autoAdvance: typeof parsed.autoAdvance === 'boolean' ? parsed.autoAdvance : true,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      music: typeof parsed.music === 'boolean' ? parsed.music : true,
      // Endless used to begin after level 200, which is now the way to World 3.
      endlessMode: parsed.endlessMode === true && maxStageReached > LAST_LEVEL,
      bestStage,
      // Runs from before the stars get one for every level they have beaten.
      stars: typeof parsed.stars === 'string' && /^[0-7]*$/.test(parsed.stars) ? parsed.stars.slice(0, LAST_LEVEL) : String(STAR.done).repeat(Math.min(LAST_LEVEL, bestStage - 1)),
      premiumPackOwned: typeof parsed.premiumPackOwned === 'boolean' ? parsed.premiumPackOwned : false,
      speed3xOwned: typeof parsed.speed3xOwned === 'boolean' ? parsed.speed3xOwned : false,
      gameSpeed:
        parsed.gameSpeed === 2
          ? 2
          : parsed.gameSpeed === 3 && parsed.speed3xOwned
            ? 3
            : 1,
      rebirthCount,
      totalKills: Math.max(0, Math.floor(Number(parsed.totalKills) || 0)),
      totalMerges: Math.max(0, Math.floor(Number(parsed.totalMerges) || 0)),
      bossesBeaten: Math.max(0, Math.floor(Number(parsed.bossesBeaten) || Math.floor((maxStageReached - 1) / 10))),
      bestCombo: Math.max(0, Math.floor(Number(parsed.bestCombo) || 0)),
      recruits: Math.max(1, Math.min(5, recruits)),
      squad: checkSquad(parsed.squad, joined),
      joined,
      benchSeen: Math.max(0, Math.min(joined, Math.floor(Number(parsed.benchSeen)) || 0)),
      skills: Math.min(3, skills),
      metVillains: Array.isArray(parsed.metVillains) ? CLASS_IDS.filter((c) => parsed.metVillains!.includes(c)) : [],
      tips: Array.isArray(parsed.tips) ? TIP_IDS.filter((t) => parsed.tips!.includes(t)) : veteran ? ['merge'] : [],
      grid,
      upgrades,
      lastSavedAt: typeof parsed.lastSavedAt === 'number' ? parsed.lastSavedAt : Date.now(),
    };

    let offline: OfflineEarningsInfo | null = null;
    const elapsedMs = Date.now() - data.lastSavedAt;
    const elapsedSeconds = Math.min(MAX_OFFLINE_SECONDS, Math.floor(elapsedMs / 1000));
    if (elapsedSeconds >= 60) {
      const supplyPerSec = getSupplyGoldPerSec(data.upgrades, data.stage);
      const goldEarned = Math.floor(elapsedSeconds * supplyPerSec);
      if (goldEarned > 0) {
        offline = { elapsedSeconds, goldEarned, supplyPerSec };
      }
    }

    return { data, hasExisting: true, offline };
  } catch {
    return { data: createInitialSave(), hasExisting: false, offline: null };
  }
}

/** STAR bits of a level, 0 if it has none yet. */
export const readStars = (stars: string, level: number): number => Number(stars[level - 1] ?? 0);

export function withStars(stars: string, level: number, bits: number): string {
  const long = stars.padEnd(level, '0');
  return long.slice(0, level - 1) + bits + long.slice(level);
}

/** Stars collected in a stretch of levels, both ends included. */
export function countStars(stars: string, from: number, to: number): number {
  let sum = 0;
  for (let n = from; n <= Math.min(to, stars.length); n++) {
    const bits = Number(stars[n - 1]);
    sum += (bits & 1) + ((bits >> 1) & 1) + (bits >> 2);
  }
  return sum;
}

export function writeSave(data: SaveData) {
  if (typeof window === 'undefined') return;
  try {
    const payload: SaveData = {
      ...data,
      version: SAVE_VERSION,
      lastSavedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSave() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
