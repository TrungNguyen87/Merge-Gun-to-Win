export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY';

export type FireStyle = 'single' | 'burst' | 'spread' | 'rail';

export interface GunItem {
  id: string;
  tier: number;
  mergedAt?: number;
}

export interface GunStats {
  tier: number;
  name: string;
  style: FireStyle;
  silhouette: number; // 0..9 weapon body style
  damagePerShot: number;
  fireRate: number; // shots per second (cycles per second)
  pellets: number; // bullets per volley
  burstCount: number;
  dps: number;
  color: string;
  accent: string;
  glow: string;
  projectileSpeed: number;
}

export interface BiomeDef {
  id: number; // 1..10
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

export interface EnemyEntity {
  id: number;
  name: string;
  kind: 'minion' | 'elite' | 'boss';
  biomeId: number;
  x: number; // normalized 0..1 of arena width
  y: number; // normalized 0..1 of arena height
  targetX: number;
  targetY: number;
  radius: number; // relative px scale at base width
  hp: number;
  maxHp: number;
  goldValue: number;
  speed: number;
  wobblePhase: number;
  hitFlashTimer: number; // >0 shows white flash + X eyes + O mouth
  squashTimer: number;
  dead: boolean;
  entryProgress: number; // 0..1
  attackPulse: number;
}

export interface ProjectileEntity {
  id: number;
  style: FireStyle;
  x: number; // canvas logical px
  y: number;
  vx: number;
  vy: number;
  startX: number;
  startY: number;
  targetId: number;
  targetX: number;
  targetY: number;
  damage: number;
  isCrit: boolean;
  color: string;
  accent: string;
  tier: number;
  life: number;
  maxLife: number;
  isRail?: boolean;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'circle' | 'spark' | 'ring' | 'diamond';
}

export interface FloatingTextEntity {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  isCrit?: boolean;
}

export interface TurretVisual {
  lane: number;
  gridSlot: number;
  tier: number;
  angle: number; // radians from straight up (0 = up)
  recoil: number; // 0..1
  muzzleFlash: number; // 0..1
  cooldown: number;
  burstRemaining: number;
  burstTimer: number;
  targetId: number | null;
}

export interface UpgradesState {
  startTierLevel: number; // Gems: starts at 1, boosts purchased gun tier
  masteryLevel: number; // Gold: +15% total damage per level
  supplyLevel: number; // Gold: boosts passive gold & offline earnings
  critLevel: number; // Gems: +4% crit chance & +25% crit dmg (max 15 -> 60% crit)
}

export interface SaveData {
  version: number;
  gold: number;
  gems: number;
  stage: number;
  maxStageReached: number;
  highestTierMerged: number;
  buyCount: number;
  autoAdvance: boolean;
  muted: boolean;
  endlessMode: boolean;
  premiumPackOwned: boolean;
  speed3xOwned: boolean;
  gameSpeed: 1 | 2 | 3;
  rebirthCount: number;
  totalKills: number;
  totalMerges: number;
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
}

export interface GameSnapshot {
  phase: GamePhase;
  gold: number;
  gems: number;
  stage: number;
  world: 1 | 2;
  localStage: number;
  world2Unlocked: boolean;
  victoryMilestone: 'world1' | 'world2' | null;
  maxStageReached: number;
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
  endlessMode: boolean;
  premiumPackOwned: boolean;
  speed3xOwned: boolean;
  gameSpeed: 1 | 2 | 3;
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
