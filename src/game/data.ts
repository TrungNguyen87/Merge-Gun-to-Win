import { BiomeDef, FireStyle, GunStats, UpgradesState } from './types';

export const GRID_COLS = 5;
export const GRID_ROWS = 4;
export const GRID_SIZE = GRID_COLS * GRID_ROWS; // 20
export const MAX_CAMPAIGN_STAGE = 100;
export const WORLD_2_UNLOCK_STAGE = 101;
export const WORLD_2_MAX_STAGE = 200;
export const REBIRTH_UNLOCK_STAGE = 50;
export const BOSS_TIMER_SECONDS = 35;
export const MAX_OFFLINE_SECONDS = 8 * 60 * 60; // 8 hours
export const CRIT_MAX_LEVEL = 15; // 15 * 4% = 60% crit chance

export const BIOMES: BiomeDef[] = [
  {
    id: 1,
    name: 'Street Alley',
    stageStart: 1,
    stageEnd: 10,
    minionName: 'Alley Goon',
    eliteName: 'Syndicate Enforcer',
    bossName: 'THE SHADOW CAPO',
    signature: 'Dark fedora, slate coat',
    bgTop: '#0b1020',
    bgMid: '#151c30',
    bgBottom: '#1c2438',
    horizonColor: '#38bdf8',
    accentColor: '#38bdf8',
    villainPrimary: '#334155',
    villainSecondary: '#1e293b',
    villainVisor: '#fbbf24',
    bossPrimary: '#1e293b',
    bossAccent: '#38bdf8',
    headgear: 'fedora',
  },
  {
    id: 2,
    name: 'Bank Vault',
    stageStart: 11,
    stageEnd: 20,
    minionName: 'Safecracker',
    eliteName: 'Vault Bruiser',
    bossName: 'IRON KNUCKLE',
    signature: 'Helmet, glowing blue visor',
    bgTop: '#0a1426',
    bgMid: '#13223b',
    bgBottom: '#192b47',
    horizonColor: '#60a5fa',
    accentColor: '#60a5fa',
    villainPrimary: '#475569',
    villainSecondary: '#1e3a5f',
    villainVisor: '#38bdf8',
    bossPrimary: '#334155',
    bossAccent: '#60a5fa',
    headgear: 'visorHelmet',
  },
  {
    id: 3,
    name: 'Toxic Sewers',
    stageStart: 21,
    stageEnd: 30,
    minionName: 'Mutant Crook',
    eliteName: 'Bio Raider',
    bossName: 'BARON SLUDGE',
    signature: 'Gas mask, neon green goggles',
    bgTop: '#071713',
    bgMid: '#0e2820',
    bgBottom: '#123326',
    horizonColor: '#34d399',
    accentColor: '#10b981',
    villainPrimary: '#1f4d3a',
    villainSecondary: '#112a21',
    villainVisor: '#4ade80',
    bossPrimary: '#166534',
    bossAccent: '#4ade80',
    headgear: 'gasMask',
  },
  {
    id: 4,
    name: 'Neon Rooftops',
    stageStart: 31,
    stageEnd: 40,
    minionName: 'Cyber Ninja',
    eliteName: 'Pulse Assassin',
    bossName: 'PHANTOM BLADE',
    signature: 'Stealth hood, cyan visor',
    bgTop: '#0b0e26',
    bgMid: '#17193f',
    bgBottom: '#1e204f',
    horizonColor: '#22d3ee',
    accentColor: '#22d3ee',
    villainPrimary: '#1e1b4b',
    villainSecondary: '#0f172a',
    villainVisor: '#22d3ee',
    bossPrimary: '#312e81',
    bossAccent: '#22d3ee',
    headgear: 'ninjaHood',
  },
  {
    id: 5,
    name: 'Lava Foundry',
    stageStart: 41,
    stageEnd: 50,
    minionName: 'Magma Brute',
    eliteName: 'Cinder Crusher',
    bossName: 'INFERNO WARLORD',
    signature: 'Fiery horns, obsidian armor',
    bgTop: '#1c0c0d',
    bgMid: '#311413',
    bgBottom: '#421a12',
    horizonColor: '#f97316',
    accentColor: '#f97316',
    villainPrimary: '#292524',
    villainSecondary: '#7c2d12',
    villainVisor: '#fb923c',
    bossPrimary: '#1c1917',
    bossAccent: '#f97316',
    headgear: 'magmaHorns',
  },
  {
    id: 6,
    name: 'Frozen Lab',
    stageStart: 51,
    stageEnd: 60,
    minionName: 'Cryo Agent',
    eliteName: 'Frost Trooper',
    bossName: 'DR. ABSOLUTE',
    signature: 'Ice crystal crown, frosty coat',
    bgTop: '#091829',
    bgMid: '#102944',
    bgBottom: '#183b5c',
    horizonColor: '#7dd3fc',
    accentColor: '#7dd3fc',
    villainPrimary: '#cbd5e1',
    villainSecondary: '#0369a1',
    villainVisor: '#38bdf8',
    bossPrimary: '#e2e8f0',
    bossAccent: '#38bdf8',
    headgear: 'iceCrown',
  },
  {
    id: 7,
    name: 'Sky Fortress',
    stageStart: 61,
    stageEnd: 70,
    minionName: 'Sky Pirate',
    eliteName: 'Airship Corsair',
    bossName: 'CAPTAIN DREADNOUGHT',
    signature: 'Tricorn crown, crimson coat',
    bgTop: '#13162f',
    bgMid: '#232046',
    bgBottom: '#322952',
    horizonColor: '#f43f5e',
    accentColor: '#f43f5e',
    villainPrimary: '#9f1239',
    villainSecondary: '#1e1b4b',
    villainVisor: '#fcd34d',
    bossPrimary: '#be123c',
    bossAccent: '#fbbf24',
    headgear: 'pirateTricorn',
  },
  {
    id: 8,
    name: 'Desert Citadel',
    stageStart: 71,
    stageEnd: 80,
    minionName: 'Sand Assassin',
    eliteName: 'Dune Guard',
    bossName: 'THE MIRAGE KING',
    signature: 'Golden crown, desert robes',
    bgTop: '#1d140a',
    bgMid: '#362310',
    bgBottom: '#4a3114',
    horizonColor: '#f59e0b',
    accentColor: '#f59e0b',
    villainPrimary: '#b45309',
    villainSecondary: '#78350f',
    villainVisor: '#fef08a',
    bossPrimary: '#d97706',
    bossAccent: '#fef08a',
    headgear: 'desertCrown',
  },
  {
    id: 9,
    name: 'Orbital Station',
    stageStart: 81,
    stageEnd: 90,
    minionName: 'Void Trooper',
    eliteName: 'Nebula Stalker',
    bossName: 'STAR OVERLORD',
    signature: 'Void hood, purple plasma visor',
    bgTop: '#0d0921',
    bgMid: '#1b1140',
    bgBottom: '#241850',
    horizonColor: '#a855f7',
    accentColor: '#a855f7',
    villainPrimary: '#3b0764',
    villainSecondary: '#1e1b4b',
    villainVisor: '#e879f9',
    bossPrimary: '#581c87',
    bossAccent: '#d946ef',
    headgear: 'voidHood',
  },
  {
    id: 10,
    name: 'Doomsday Core',
    stageStart: 91,
    stageEnd: 100,
    minionName: 'Omega Elite',
    eliteName: 'Apex Sentinel',
    bossName: 'SUPREME OVERLORD',
    signature: 'Omega horns, rotating golden halo',
    bgTop: '#160812',
    bgMid: '#2d101d',
    bgBottom: '#3c1322',
    horizonColor: '#f59e0b',
    accentColor: '#f43f5e',
    villainPrimary: '#881337',
    villainSecondary: '#1f2937',
    villainVisor: '#fbbf24',
    bossPrimary: '#450a0a',
    bossAccent: '#fbbf24',
    headgear: 'omegaHalo',
  },
];

export const WORLD_2_BIOMES: BiomeDef[] = [
  {
    id: 1,
    name: 'Midnight Harbor',
    stageStart: 101,
    stageEnd: 110,
    minionName: 'Harbor Enforcer',
    eliteName: 'Smuggler Captain',
    bossName: 'DOCKSIDE REAPER',
    signature: 'Shadow fedora, crimson trim',
    bgTop: '#070b18',
    bgMid: '#15142b',
    bgBottom: '#1f1632',
    horizonColor: '#f43f5e',
    accentColor: '#fb7185',
    villainPrimary: '#1e293b',
    villainSecondary: '#4c0519',
    villainVisor: '#fb7185',
    bossPrimary: '#0f172a',
    bossAccent: '#f43f5e',
    headgear: 'fedora',
  },
  {
    id: 2,
    name: 'Gold Reserve',
    stageStart: 111,
    stageEnd: 120,
    minionName: 'Vault Raider',
    eliteName: 'Armored Breaker',
    bossName: 'THE BULLION TITAN',
    signature: 'Gilded helmet, amber visor',
    bgTop: '#161107',
    bgMid: '#2a1f0b',
    bgBottom: '#38270d',
    horizonColor: '#fbbf24',
    accentColor: '#f59e0b',
    villainPrimary: '#52525b',
    villainSecondary: '#78350f',
    villainVisor: '#fde047',
    bossPrimary: '#27272a',
    bossAccent: '#fbbf24',
    headgear: 'visorHelmet',
  },
  {
    id: 3,
    name: 'Venom Plant',
    stageStart: 121,
    stageEnd: 130,
    minionName: 'Hazard Trooper',
    eliteName: 'Acid Chemist',
    bossName: 'DR. BIOHAZARD',
    signature: 'Bio mask, acid lime goggles',
    bgTop: '#0a1608',
    bgMid: '#142910',
    bgBottom: '#1c3813',
    horizonColor: '#a3e635',
    accentColor: '#84cc16',
    villainPrimary: '#365314',
    villainSecondary: '#1a2e05',
    villainVisor: '#bef264',
    bossPrimary: '#1a2e05',
    bossAccent: '#a3e635',
    headgear: 'gasMask',
  },
  {
    id: 4,
    name: 'Synth Spire',
    stageStart: 131,
    stageEnd: 140,
    minionName: 'Neon Stalker',
    eliteName: 'Chrome Ronin',
    bossName: 'ZERO PROTOCOL',
    signature: 'Stealth hood, magenta visor',
    bgTop: '#130824',
    bgMid: '#231042',
    bgBottom: '#311457',
    horizonColor: '#e879f9',
    accentColor: '#d946ef',
    villainPrimary: '#2e1065',
    villainSecondary: '#0f172a',
    villainVisor: '#f0abfc',
    bossPrimary: '#1e1b4b',
    bossAccent: '#e879f9',
    headgear: 'ninjaHood',
  },
  {
    id: 5,
    name: 'Obsidian Core',
    stageStart: 141,
    stageEnd: 150,
    minionName: 'Cinder Knight',
    eliteName: 'Hellfire Juggernaut',
    bossName: 'MAGMA SOVEREIGN',
    signature: 'Molten horns, black steel',
    bgTop: '#140606',
    bgMid: '#2b0b0d',
    bgBottom: '#3f1014',
    horizonColor: '#ef4444',
    accentColor: '#f97316',
    villainPrimary: '#18181b',
    villainSecondary: '#991b1b',
    villainVisor: '#f87171',
    bossPrimary: '#09090b',
    bossAccent: '#ef4444',
    headgear: 'magmaHorns',
  },
  {
    id: 6,
    name: 'Glacier Bunker',
    stageStart: 151,
    stageEnd: 160,
    minionName: 'Arctic Guard',
    eliteName: 'Blizzard Warden',
    bossName: 'FROST EMPEROR',
    signature: 'Prism crown, diamond armor',
    bgTop: '#06151c',
    bgMid: '#0b2936',
    bgBottom: '#103c4e',
    horizonColor: '#22d3ee',
    accentColor: '#38bdf8',
    villainPrimary: '#cffafe',
    villainSecondary: '#0e7490',
    villainVisor: '#06b6d4',
    bossPrimary: '#ecfeff',
    bossAccent: '#22d3ee',
    headgear: 'iceCrown',
  },
  {
    id: 7,
    name: 'Cloud Armada',
    stageStart: 161,
    stageEnd: 170,
    minionName: 'Storm Buccaneer',
    eliteName: 'Zeppelin Commodore',
    bossName: 'ADMIRAL TEMPEST',
    signature: 'Storm tricorn, gold epaulets',
    bgTop: '#0d142c',
    bgMid: '#1c234d',
    bgBottom: '#292f63',
    horizonColor: '#60a5fa',
    accentColor: '#f59e0b',
    villainPrimary: '#1d4ed8',
    villainSecondary: '#1e1b4b',
    villainVisor: '#fde047',
    bossPrimary: '#1e3a8a',
    bossAccent: '#fbbf24',
    headgear: 'pirateTricorn',
  },
  {
    id: 8,
    name: 'Crimson Dunes',
    stageStart: 171,
    stageEnd: 180,
    minionName: 'Blood Nomad',
    eliteName: 'Dune Warlord',
    bossName: 'SOLAR PHARAOH',
    signature: 'Radiant crown, scarlet robes',
    bgTop: '#1d0d08',
    bgMid: '#3a1a0e',
    bgBottom: '#522412',
    horizonColor: '#fb923c',
    accentColor: '#fb923c',
    villainPrimary: '#9a3412',
    villainSecondary: '#431407',
    villainVisor: '#fde68a',
    bossPrimary: '#7c2d12',
    bossAccent: '#fbbf24',
    headgear: 'desertCrown',
  },
  {
    id: 9,
    name: 'Nebula Rift',
    stageStart: 181,
    stageEnd: 190,
    minionName: 'Rift Raider',
    eliteName: 'Pulsar Knight',
    bossName: 'GALAXY EATER',
    signature: 'Cosmic hood, astral visor',
    bgTop: '#05071b',
    bgMid: '#11113d',
    bgBottom: '#1d1554',
    horizonColor: '#818cf8',
    accentColor: '#a855f7',
    villainPrimary: '#312e81',
    villainSecondary: '#0f172a',
    villainVisor: '#38bdf8',
    bossPrimary: '#1e1b4b',
    bossAccent: '#c084fc',
    headgear: 'voidHood',
  },
  {
    id: 10,
    name: 'Apex Singularity',
    stageStart: 191,
    stageEnd: 200,
    minionName: 'Apex Herald',
    eliteName: 'Prime Executioner',
    bossName: 'OMEGA ARCHITECT',
    signature: 'Crown horns, supernova halo',
    bgTop: '#0c0512',
    bgMid: '#210b29',
    bgBottom: '#331039',
    horizonColor: '#fbbf24',
    accentColor: '#fbbf24',
    villainPrimary: '#581c87',
    villainSecondary: '#18181b',
    villainVisor: '#fde047',
    bossPrimary: '#09090b',
    bossAccent: '#fbbf24',
    headgear: 'omegaHalo',
  },
];

export function getWorldAndLocalStage(stage: number): {
  world: 1 | 2;
  localStage: number;
  isWorld2: boolean;
} {
  const safe = Math.max(1, Math.floor(stage));
  if (safe <= MAX_CAMPAIGN_STAGE) {
    return { world: 1, localStage: safe, isWorld2: false };
  }
  return { world: 2, localStage: safe - MAX_CAMPAIGN_STAGE, isWorld2: true };
}

export function getBiomeForStage(stage: number): BiomeDef {
  const clamped = Math.max(1, stage);
  if (clamped <= MAX_CAMPAIGN_STAGE) {
    const sectorIdx = Math.min(9, Math.floor((clamped - 1) / 10));
    return BIOMES[sectorIdx];
  }
  const w2SectorIdx = Math.min(9, Math.floor(((clamped - MAX_CAMPAIGN_STAGE - 1) % 100) / 10));
  return WORLD_2_BIOMES[w2SectorIdx];
}

export function isBossStageNumber(stage: number): boolean {
  return stage > 0 && stage % 10 === 0;
}

const WEAPON_BASE_NAMES: string[] = [
  'Scout Pistol',
  'Heavy Sidearm',
  'Compact SMG',
  'Tactical Burst',
  'Riot Shotgun',
  'Enforcer Carbine',
  'Vector SMG',
  'Longbow Rifle',
  'Striker Scatter',
  'Apex Sniper',
  'Viper Dual-Burst',
  'Shredder Minigun',
  'Ion Repeater',
  'Arc Shotgun',
  'Magnet Railgun',
  'Helios Lance',
  'Tempest Vulcan',
  'Nova Scattergun',
  'Void Disruptor',
  'Starlight Rail',
  'Photon Breaker',
  'Quantum Cannon',
  'Hyperion Swarm',
  'Titan Accelerator',
  'Omega Singularity',
];

const PROCEDURAL_PREFIXES = [
  'Prime',
  'Overclocked',
  'Aether',
  'Eclipse',
  'Valkyrie',
  'Sentinel',
  'Obsidian',
  'Celestial',
  'Sovereign',
  'Infinity',
];

const TIER_PALETTES: Array<{ color: string; accent: string; glow: string }> = [
  { color: '#64748b', accent: '#cbd5e1', glow: 'rgba(148,163,184,0.45)' },
  { color: '#38bdf8', accent: '#bae6fd', glow: 'rgba(56,189,248,0.5)' },
  { color: '#10b981', accent: '#a7f3d0', glow: 'rgba(16,185,129,0.5)' },
  { color: '#f59e0b', accent: '#fde68a', glow: 'rgba(245,158,11,0.52)' },
  { color: '#f43f5e', accent: '#fecdd3', glow: 'rgba(244,63,94,0.52)' },
  { color: '#a855f7', accent: '#e9d5ff', glow: 'rgba(168,85,247,0.55)' },
  { color: '#22d3ee', accent: '#cffafe', glow: 'rgba(34,211,238,0.55)' },
  { color: '#fb923c', accent: '#fed7aa', glow: 'rgba(251,146,60,0.55)' },
  { color: '#ec4899', accent: '#fbcfe8', glow: 'rgba(236,72,153,0.55)' },
  { color: '#eab308', accent: '#fef08a', glow: 'rgba(234,179,8,0.6)' },
];

const STYLES_PATTERN: FireStyle[] = [
  'single',
  'single',
  'burst',
  'burst',
  'spread',
  'burst',
  'burst',
  'rail',
  'spread',
  'rail',
];

const gunStatsCache = new Map<number, GunStats>();

export function getGunStats(tier: number): GunStats {
  const safeTier = Math.max(1, Math.floor(tier));
  const cached = gunStatsCache.get(safeTier);
  if (cached) return cached;

  let name: string;
  if (safeTier <= WEAPON_BASE_NAMES.length) {
    name = WEAPON_BASE_NAMES[safeTier - 1];
  } else {
    const extra = safeTier - WEAPON_BASE_NAMES.length;
    const prefix = PROCEDURAL_PREFIXES[extra % PROCEDURAL_PREFIXES.length];
    const base = WEAPON_BASE_NAMES[(safeTier - 1) % WEAPON_BASE_NAMES.length];
    const mk = Math.floor(extra / PROCEDURAL_PREFIXES.length) + 2;
    name = `${prefix} ${base} Mk.${mk}`;
  }

  const style: FireStyle = STYLES_PATTERN[(safeTier - 1) % STYLES_PATTERN.length];
  const palette = TIER_PALETTES[(safeTier - 1) % TIER_PALETTES.length];
  const silhouette = Math.min(9, Math.floor((safeTier - 1) / 2.2)) % 10;

  // Target total DPS per gun scales strongly with each merge (~2.18x per tier)
  const rawDps = 15 * Math.pow(2.16, safeTier - 1);
  let fireRate = 1.2 + Math.min(1.6, safeTier * 0.045);
  let pellets = 1;
  let burstCount = 1;
  let projectileSpeed = 900;

  if (style === 'single') {
    fireRate *= 1.05;
    projectileSpeed = 980;
  } else if (style === 'burst') {
    burstCount = safeTier >= 12 ? 3 : 2;
    fireRate *= 0.85;
    projectileSpeed = 1050;
  } else if (style === 'spread') {
    pellets = safeTier >= 14 ? 5 : 3;
    fireRate *= 0.72;
    projectileSpeed = 860;
  } else if (style === 'rail') {
    fireRate *= 0.58;
    projectileSpeed = 1800;
  }

  const shotsPerCycle = style === 'spread' ? pellets : burstCount;
  const damagePerShot = Math.max(1, Math.round(rawDps / (fireRate * shotsPerCycle)));
  const dps = damagePerShot * fireRate * shotsPerCycle;

  const stats: GunStats = {
    tier: safeTier,
    name,
    style,
    silhouette,
    damagePerShot,
    fireRate,
    pellets,
    burstCount,
    dps,
    color: palette.color,
    accent: palette.accent,
    glow: palette.glow,
    projectileSpeed,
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

export function getSupplyGoldPerSec(upgrades: UpgradesState, stage: number): number {
  const stageScale = Math.pow(1.26, Math.max(0, stage - 1));
  return Math.max(1, Math.floor((2.5 + upgrades.supplyLevel * 3.5) * (1 + upgrades.supplyLevel * 0.12) * stageScale));
}

export function getBuyTier(upgrades: UpgradesState): number {
  return 1 + upgrades.startTierLevel;
}

export function getBuyCost(upgrades: UpgradesState, buyCount: number): number {
  const tier = getBuyTier(upgrades);
  const safeCount = Math.max(0, Math.floor(buyCount));
  return Math.floor(20 * Math.pow(1.88, tier - 1) * Math.pow(1.12, safeCount));
}

export function getSellValue(tier: number, _buyCostForCurrent?: number, _buyTier?: number): number {
  const safeTier = Math.max(1, Math.floor(tier));
  return Math.max(5, Math.floor(10 * Math.pow(1.78, safeTier - 1)));
}

export function getEnemyBaseHp(stage: number): number {
  return Math.floor(28 * Math.pow(1.33, Math.max(0, stage - 1)));
}

export function getEnemyGoldValue(stage: number, kind: 'minion' | 'elite' | 'boss'): number {
  const base = Math.max(8, Math.floor(14 * Math.pow(1.31, Math.max(0, stage - 1))));
  if (kind === 'boss') return Math.floor(base * 14);
  if (kind === 'elite') return Math.floor(base * 2.6);
  return base;
}

export function getStageClearRewards(stage: number): { gold: number; gems: number } {
  const isW2 = stage > MAX_CAMPAIGN_STAGE;
  const gold = Math.floor(48 * Math.pow(1.33, Math.max(0, stage - 1)));
  let gems = isW2 ? 5 : 3;
  if (stage % 10 === 0) gems = (isW2 ? 40 : 25) + Math.floor(stage / 2);
  else if (stage % 5 === 0) gems = (isW2 ? 16 : 10) + Math.floor(stage / 10);
  return { gold, gems };
}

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

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs < 1000) return Math.floor(n).toString();
  const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd'];
  const tier = Math.floor(Math.log10(abs) / 3);
  if (tier >= suffixes.length) {
    return n.toExponential(2);
  }
  const scaled = n / Math.pow(10, tier * 3);
  const formatted = scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
  return `${formatted.replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1')}${suffixes[tier]}`;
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
