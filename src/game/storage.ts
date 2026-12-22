import { GRID_SIZE, MAX_OFFLINE_SECONDS, getSupplyGoldPerSec } from './data';
import { GunItem, OfflineEarningsInfo, SaveData } from './types';

const STORAGE_KEY = 'merge_gun_100_villain_hunt_v1';
const SAVE_VERSION = 1;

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
    buyCount: 0,
    autoAdvance: true,
    muted: false,
    endlessMode: false,
    premiumPackOwned: false,
    speed3xOwned: false,
    gameSpeed: 1,
    rebirthCount: 0,
    totalKills: 0,
    totalMerges: 0,
    grid,
    upgrades: {
      startTierLevel: 0,
      masteryLevel: 0,
      supplyLevel: 0,
      critLevel: 0,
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
    };

    const data: SaveData = {
      version: SAVE_VERSION,
      gold: Math.max(0, Number.isFinite(parsed.gold) ? Number(parsed.gold) : base.gold),
      gems: Math.max(0, Math.floor(Number.isFinite(parsed.gems) ? Number(parsed.gems) : base.gems)),
      stage,
      maxStageReached,
      highestTierMerged: Math.max(1, Math.floor(Number(parsed.highestTierMerged) || 1)),
      buyCount: Math.max(0, Math.floor(Number(parsed.buyCount) || 0)),
      autoAdvance: typeof parsed.autoAdvance === 'boolean' ? parsed.autoAdvance : true,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      endlessMode: typeof parsed.endlessMode === 'boolean' ? parsed.endlessMode : false,
      premiumPackOwned: typeof parsed.premiumPackOwned === 'boolean' ? parsed.premiumPackOwned : false,
      speed3xOwned: typeof parsed.speed3xOwned === 'boolean' ? parsed.speed3xOwned : false,
      gameSpeed:
        parsed.gameSpeed === 2
          ? 2
          : parsed.gameSpeed === 3 && parsed.speed3xOwned
            ? 3
            : 1,
      rebirthCount: Math.max(0, Math.floor(Number(parsed.rebirthCount) || 0)),
      totalKills: Math.max(0, Math.floor(Number(parsed.totalKills) || 0)),
      totalMerges: Math.max(0, Math.floor(Number(parsed.totalMerges) || 0)),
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
