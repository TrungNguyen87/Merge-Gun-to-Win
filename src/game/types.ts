export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY';

export type FireStyle = 'single' | 'burst' | 'auto' | 'spread' | 'rail' | 'arc' | 'beam' | 'rocket' | 'void';

/** Body class of a street-level villain. Decides silhouette, movement and trick. */
export type VillainClass = 'grunt' | 'runner' | 'brute' | 'shield' | 'bomber' | 'flyer' | 'medic' | 'gunner' | 'captain' | 'sniper';

/** What a boss is doing right now. */
export type BossMove = 'enter' | 'idle' | 'windup' | 'strike' | 'stagger';

export interface GunItem {
  id: string;
  tier: number;
  mergedAt?: number;
}

export interface GunStats {
  tier: number;
  name: string;
  blurb: string;
  style: FireStyle;
  damagePerShot: number;
  /** volleys per second */
  fireRate: number;
  pellets: number;
  burstCount: number;
  dps: number;
  color: string;
  accent: string;
}

/** One sector: ten levels in the same place, with a boss at the end. */
export interface BiomeDef {
  /** 1..10, the kind of place */
  id: number;
  /** 1..10 */
  world: number;
  /** second set of clothes for the scenery, the villains and the boss */
  alt: boolean;
  name: string;
  stageStart: number;
  stageEnd: number;
  minionName: string;
  eliteName: string;
  bossName: string;
  signature: string;
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  horizonColor: string;
  accentColor: string;
  villainPrimary: string;
  villainSecondary: string;
  villainVisor: string;
  bossPrimary: string;
  bossAccent: string;
  headgear:
    | 'fedora'
    | 'visorHelmet'
    | 'gasMask'
    | 'ninjaHood'
    | 'magmaHorns'
    | 'iceCrown'
    | 'pirateTricorn'
    | 'desertCrown'
    | 'voidHood'
    | 'omegaHalo';
}

export interface UpgradesState {
  startTierLevel: number; // Gems: starts at 1, boosts purchased gun tier
  masteryLevel: number; // Gold: +15% total damage per level
  supplyLevel: number; // Gold: boosts passive gold & offline earnings
  critLevel: number; // Gems: +4% crit chance & +25% crit dmg (max 15 -> 60% crit)
  fortifyLevel: number; // Gold: tougher barricade
}

export type UpgradeKind = 'startTier' | 'mastery' | 'supply' | 'crit' | 'fortify';

/** One-time hints the player has already acted on. */
export type TipId = 'merge' | 'move' | 'tap' | 'weak' | 'skill' | 'barrel';

export interface SaveData {
  version: number;
  gold: number;
  gems: number;
  stage: number;
  maxStageReached: number;
  highestTierMerged: number;
  /** best gun since the last rebirth; the shop follows it */
  runTier: number;
  buyCount: number;
  autoAdvance: boolean;
  muted: boolean;
  music: boolean;
  /** the last level is beaten and the player wants more */
  endlessMode: boolean;
  /** farthest level of all runs; survives a rebirth */
  bestStage: number;
  /** one digit per level, a sum of STAR bits */
  stars: string;
  premiumPackOwned: boolean;
  speed3xOwned: boolean;
  gameSpeed: 1 | 2 | 3;
  rebirthCount: number;
  totalKills: number;
  totalMerges: number;
  bossesBeaten: number;
  bestCombo: number;
  /** squad members who have joined, 1..5 */
  recruits: number;
  /** hero ids in the line-up; the first one carries the best gun */
  squad: number[];
  /** how many of the later heroes have joined the bench, and how many of those the player has looked at */
  joined: number;
  benchSeen: number;
  /** special moves unlocked, 0..3; kept through a rebirth */
  skills: number;
  metVillains: VillainClass[];
  tips: TipId[];
  grid: Array<GunItem | null>;
  upgrades: UpgradesState;
  lastSavedAt: number;
}

export interface OfflineEarningsInfo {
  elapsedSeconds: number;
  goldEarned: number;
  supplyPerSec: number;
}

export interface StageBannerInfo {
  id: number;
  title: string;
  subtitle: string;
  tone: 'emerald' | 'rose' | 'amber' | 'sky';
  /** STAR bits of the level that was just finished */
  stars?: number;
}

export interface SkillSnapshot {
  unlocked: boolean;
  /** seconds until ready */
  cooldown: number;
  /** 0..1 share of the running effect that is left */
  active: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  gold: number;
  gems: number;
  stage: number;
  /** the world that was just finished for the first time */
  victoryWorld: number | null;
  maxStageReached: number;
  bestStage: number;
  stars: string;
  wave: number;
  totalWaves: number;
  isBossStage: boolean;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossTimer: number;
  bossMaxTimer: number;
  enemiesRemaining: number;
  totalDps: number;
  tapDamage: number;
  supplyPerSec: number;
  critChance: number;
  critMultiplier: number;
  damageMultiplier: number;
  buyTier: number;
  buyCost: number;
  highestTierMerged: number;
  autoAdvance: boolean;
  muted: boolean;
  music: boolean;
  endlessMode: boolean;
  premiumPackOwned: boolean;
  speed3xOwned: boolean;
  gameSpeed: 1 | 2 | 3;
  /** barricade health in percent */
  wall: number;
  combo: number;
  comboBonus: number;
  skills: SkillSnapshot[];
  recruits: number;
  squad: number[];
  joined: number;
  benchNews: boolean;
  metVillains: VillainClass[];
  tips: TipId[];
  bossesBeaten: number;
  bestCombo: number;
  rebirthCount: number;
  rebirthUnlocked: boolean;
  nextRebirthStage: number;
  rebirthGoldMultiplier: number;
  totalKills: number;
  totalMerges: number;
  grid: Array<GunItem | null>;
  activeSlotIndices: number[]; // indices of top 5 guns
  upgrades: UpgradesState;
  biome: BiomeDef;
  hasMergeablePair: boolean;
  gridFull: boolean;
  stageBanner: StageBannerInfo | null;
}

export type MergeBurstEvent = {
  id: number;
  slotIndex: number;
  color: string;
  tier: number;
  gemBonus?: number;
};

/** Short comic captions the engine asks the UI to show. */
export type UiCard =
  | { id: number; kind: 'gun'; tier: number }
  | { id: number; kind: 'villain'; cls: VillainClass; biome: BiomeDef }
  | { id: number; kind: 'hero'; index: number; bench: boolean }
  | { id: number; kind: 'skill'; index: number }
  | { id: number; kind: 'boss'; biome: BiomeDef };
