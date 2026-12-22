import {
  BOSS_TIMER_SECONDS,
  CRIT_MAX_LEVEL,
  GRID_SIZE,
  MAX_CAMPAIGN_STAGE,
  WORLD_2_MAX_STAGE,
  WORLD_2_UNLOCK_STAGE,
  formatNumber,
  getBiomeForStage,
  getBuyCost,
  getBuyTier,
  getCritChance,
  getCritMultiplier,
  getCritUpgradeCost,
  getDamageMultiplier,
  getEnemyBaseHp,
  getEnemyGoldValue,
  getGunStats,
  getMasteryUpgradeCost,
  getNextRebirthStage,
  getRebirthDamageMultiplier,
  getRebirthGemReward,
  getRebirthGoldMultiplier,
  getSellValue,
  getStageClearRewards,
  getStartTierUpgradeCost,
  getSupplyGoldPerSec,
  getSupplyUpgradeCost,
  getWorldAndLocalStage,
  isBossStageNumber,
} from './data';
import { getTurretAnchor, renderArena } from './renderer';
import { sound } from './sound';
import { clearSave, createGunId, createInitialSave, loadSave, writeSave } from './storage';
import {
  EnemyEntity,
  FloatingTextEntity,
  GamePhase,
  GameSnapshot,
  GunItem,
  MergeBurstEvent,
  OfflineEarningsInfo,
  ParticleEntity,
  ProjectileEntity,
  SaveData,
  StageBannerInfo,
  TurretVisual,
} from './types';

const MAX_PARTICLES = 180;
const MAX_FLOATING_TEXTS = 40;

export class GameEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private simTime = 0;
  private lastSnapshotAt = 0;
  private lastSaveAt = 0;
  private width = 800;
  private height = 500;
  private dpr = 1;

  private phase: GamePhase = 'TITLE';
  private victoryMilestone: 'world1' | 'world2' | null = null;
  private save: SaveData;
  private hasExistingSave = false;
  private pendingOffline: OfflineEarningsInfo | null = null;

  private wave = 1;
  private totalWaves = 3;
  private waveCooldown = 0;
  private pendingNextAction: 'none' | 'nextWave' | 'nextStage' = 'none';
  private bossTimer = BOSS_TIMER_SECONDS;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeStrength = 0;
  private supplyAccum = 0;
  private bannerId = 1;
  private stageBanner: StageBannerInfo | null = null;
  private stageBannerTimer = 0;

  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private particles: ParticleEntity[] = [];
  private floatingTexts: FloatingTextEntity[] = [];
  private tapRipples: Array<{ x: number; y: number; life: number; maxLife: number }> = [];
  private turrets: TurretVisual[] = [];
  private nextEntityId = 1;

  private onSnapshot: (snapshot: GameSnapshot) => void;
  private onMergeBurst: (event: MergeBurstEvent) => void;
  private mergeBurstCounter = 1;

  constructor(
    onSnapshot: (snapshot: GameSnapshot) => void,
    onMergeBurst: (event: MergeBurstEvent) => void
  ) {
    this.onSnapshot = onSnapshot;
    this.onMergeBurst = onMergeBurst;
    const loaded = loadSave();
    this.save = loaded.data;
    this.hasExistingSave = loaded.hasExisting;
    this.pendingOffline = loaded.offline;
    sound.setMuted(this.save.muted);
    this.syncTurretsWithGrid();
    this.spawnDemoWave();
  }

  hasSavedRun(): boolean {
    return this.hasExistingSave;
  }

  getPendingOffline(): OfflineEarningsInfo | null {
    return this.pendingOffline;
  }

  claimOfflineEarnings() {
    if (!this.pendingOffline) return;
    const amount = this.pendingOffline.goldEarned;
    this.save.gold += amount;
    this.pendingOffline = null;
    sound.playStageClear();
    this.showBanner(`+${formatNumber(amount)} Gold`, 'Supply line offline haul collected', 'amber');
    this.persist();
    this.emitSnapshot(true);
  }

  attachCanvas(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    if (!this.rafId) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  detachCanvas() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.canvas = null;
    this.ctx = null;
  }

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.floor(rect.width * this.dpr);
    this.canvas.height = Math.floor(rect.height * this.dpr);
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  startGame(newRun = false) {
    sound.unlock();
    if (newRun) {
      clearSave();
      this.save = createInitialSave();
      this.hasExistingSave = false;
      this.pendingOffline = null;
      this.persist();
    }
    this.phase = 'PLAYING';
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.syncTurretsWithGrid();
    this.startStage(this.save.stage, false);
    this.emitSnapshot(true);
  }

  pause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.persist();
      this.emitSnapshot(true);
    }
  }

  resume() {
    if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastFrameTime = performance.now();
      this.emitSnapshot(true);
    }
  }

  enterWorld2() {
    this.victoryMilestone = null;
    this.phase = 'PLAYING';
    if (this.save.maxStageReached < WORLD_2_UNLOCK_STAGE) {
      this.save.maxStageReached = WORLD_2_UNLOCK_STAGE;
    }
    this.startStage(WORLD_2_UNLOCK_STAGE, true);
    this.showBanner('World 2 Unlocked!', 'Stage 1–100 · New Villains & Bosses', 'amber');
    this.persist();
    this.emitSnapshot(true);
  }

  continueEndless() {
    this.victoryMilestone = null;
    this.save.endlessMode = true;
    this.phase = 'PLAYING';
    this.startStage(this.save.stage + 1, true);
    this.persist();
    this.emitSnapshot(true);
  }

  replayCampaignFromStage1() {
    this.victoryMilestone = null;
    this.phase = 'PLAYING';
    this.startStage(1, false);
    this.persist();
    this.emitSnapshot(true);
  }

  performRebirth(): boolean {
    sound.unlock();
    const nextRebirthStage = getNextRebirthStage(this.save.rebirthCount);
    const unlocked = this.save.maxStageReached >= nextRebirthStage;
    if (!unlocked) {
      sound.playError();
      return false;
    }

    const gemReward = getRebirthGemReward(this.save.maxStageReached);
    const keepWorld2 = this.save.maxStageReached >= WORLD_2_UNLOCK_STAGE;
    const starterTier = getBuyTier(this.save.upgrades);

    this.save.rebirthCount += 1;
    this.save.gems += gemReward;
    this.save.gold = 160;
    this.save.buyCount = 0;
    this.save.stage = 1;
    this.save.maxStageReached = keepWorld2 ? WORLD_2_UNLOCK_STAGE : 1;
    this.save.upgrades.masteryLevel = 0;
    this.save.upgrades.supplyLevel = 0;

    // Reset grid to two starter guns at player's upgraded Starting Gun Tier
    const newGrid: Array<GunItem | null> = Array(GRID_SIZE).fill(null);
    newGrid[0] = { id: createGunId(), tier: starterTier };
    newGrid[1] = { id: createGunId(), tier: starterTier };
    this.save.grid = newGrid;
    if (starterTier > this.save.highestTierMerged) {
      this.save.highestTierMerged = starterTier;
    }

    this.victoryMilestone = null;
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.syncTurretsWithGrid();
    this.phase = 'PLAYING';
    this.startStage(1, false);
    sound.playStageClear();
    this.showBanner(
      `Rebirth #${this.save.rebirthCount}!`,
      `+${formatNumber(gemReward)} Gems · ${getRebirthDamageMultiplier(this.save.rebirthCount)}× DMG · ${getRebirthGoldMultiplier(this.save.rebirthCount).toFixed(2).replace(/\.00$/, '')}× Gold`,
      'sky'
    );
    this.persist();
    this.emitSnapshot(true);
    return true;
  }

  resetAllProgress() {
    clearSave();
    this.save = createInitialSave();
    this.hasExistingSave = false;
    this.pendingOffline = null;
    this.victoryMilestone = null;
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.syncTurretsWithGrid();
    this.phase = 'PLAYING';
    this.startStage(1, false);
    this.persist();
    this.emitSnapshot(true);
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    sound.setMuted(this.save.muted);
    if (!this.save.muted) sound.unlock();
    this.persist();
    this.emitSnapshot(true);
  }

  toggleAutoAdvance() {
    this.save.autoAdvance = !this.save.autoAdvance;
    this.persist();
    this.emitSnapshot(true);
  }

  jumpToStage(targetStage: number) {
    const safe = Math.max(1, Math.min(this.save.maxStageReached, Math.floor(targetStage)));
    this.save.stage = safe;
    this.projectiles = [];
    this.startStage(safe, false);
    if (this.phase === 'PAUSED' || this.phase === 'VICTORY') {
      this.phase = 'PLAYING';
    }
    this.persist();
    this.emitSnapshot(true);
  }

  private getActiveSlotIndices(): number[] {
    const filled: Array<{ index: number; tier: number }> = [];
    for (let i = 0; i < GRID_SIZE; i++) {
      const gun = this.save.grid[i];
      if (gun) filled.push({ index: i, tier: gun.tier });
    }
    filled.sort((a, b) => (b.tier !== a.tier ? b.tier - a.tier : a.index - b.index));
    return filled.slice(0, 5).map((f) => f.index);
  }

  private syncTurretsWithGrid() {
    const topSlots = this.getActiveSlotIndices();
    const prevBySlot = new Map<number, TurretVisual>();
    for (const t of this.turrets) prevBySlot.set(t.gridSlot, t);

    this.turrets = topSlots.map((slotIndex, lane) => {
      const gun = this.save.grid[slotIndex]!;
      const prev = prevBySlot.get(slotIndex);
      if (prev && prev.tier === gun.tier) {
        return { ...prev, lane };
      }
      return {
        lane,
        gridSlot: slotIndex,
        tier: gun.tier,
        angle: 0,
        recoil: 0,
        muzzleFlash: 0,
        cooldown: Math.random() * 0.25,
        burstRemaining: 0,
        burstTimer: 0,
        targetId: null,
      };
    });
  }

  private computeDamageMultiplier(): number {
    return (
      getDamageMultiplier(this.save.upgrades) *
      (this.save.premiumPackOwned ? 2 : 1) *
      getRebirthDamageMultiplier(this.save.rebirthCount)
    );
  }

  private computeTotalDps(): number {
    const dmgMult = this.computeDamageMultiplier();
    const critChance = getCritChance(this.save.upgrades);
    const critMult = getCritMultiplier(this.save.upgrades);
    const avgCritFactor = 1 + critChance * (critMult - 1);
    let total = 0;
    for (const slotIdx of this.getActiveSlotIndices()) {
      const gun = this.save.grid[slotIdx];
      if (gun) {
        total += getGunStats(gun.tier).dps * dmgMult * avgCritFactor;
      }
    }
    return total;
  }

  private computeTapDamage(): number {
    const dps = this.computeTotalDps();
    return Math.max(8, Math.round(dps * 0.22));
  }

  // ---- Grid Operations ----

  buyGun(): boolean {
    sound.unlock();
    const emptyIdx = this.save.grid.findIndex((s) => s === null);
    if (emptyIdx === -1) {
      sound.playError();
      this.showBanner('Grid Full', 'Merge or sell a weapon to free a slot', 'rose');
      this.emitSnapshot(true);
      return false;
    }
    const cost = getBuyCost(this.save.upgrades, this.save.buyCount);
    if (this.save.gold < cost) {
      sound.playError();
      return false;
    }
    const tier = getBuyTier(this.save.upgrades);
    this.save.gold -= cost;
    this.save.buyCount += 1;
    this.save.grid[emptyIdx] = { id: createGunId(), tier, mergedAt: Date.now() };
    if (tier > this.save.highestTierMerged) {
      this.save.highestTierMerged = tier;
    }
    sound.playBuy();
    this.syncTurretsWithGrid();
    this.persist();
    this.emitSnapshot(true);
    return true;
  }

  moveOrMerge(fromIndex: number, toIndex: number): boolean {
    sound.unlock();
    if (fromIndex === toIndex) return false;
    if (fromIndex < 0 || fromIndex >= GRID_SIZE || toIndex < 0 || toIndex >= GRID_SIZE) return false;
    const src = this.save.grid[fromIndex];
    if (!src) return false;
    const dst = this.save.grid[toIndex];

    if (!dst) {
      // Move to empty slot
      this.save.grid[toIndex] = src;
      this.save.grid[fromIndex] = null;
      this.syncTurretsWithGrid();
      this.emitSnapshot(true);
      return true;
    }

    if (dst.tier === src.tier) {
      // Merge!
      const newTier = src.tier + 1;
      this.save.grid[toIndex] = { id: createGunId(), tier: newTier, mergedAt: Date.now() };
      this.save.grid[fromIndex] = null;
      this.save.totalMerges += 1;

      let gemBonus: number | undefined;
      if (newTier > this.save.highestTierMerged) {
        this.save.highestTierMerged = newTier;
        if (newTier % 5 === 0) {
          gemBonus = 10 + Math.floor(newTier / 2);
          this.save.gems += gemBonus;
          this.showBanner(`Tier ${newTier} Unlocked!`, `+${gemBonus} Bonus Gems`, 'sky');
        }
      }

      const stats = getGunStats(newTier);
      sound.playMerge(newTier);
      this.onMergeBurst({
        id: this.mergeBurstCounter++,
        slotIndex: toIndex,
        color: stats.color,
        tier: newTier,
        gemBonus,
      });
      this.syncTurretsWithGrid();
      this.persist();
      this.emitSnapshot(true);
      return true;
    }

    // Swap different tiers
    this.save.grid[toIndex] = src;
    this.save.grid[fromIndex] = dst;
    this.syncTurretsWithGrid();
    this.emitSnapshot(true);
    return true;
  }

  mergeAll(): number {
    sound.unlock();
    let mergesDone = 0;
    let maxCreatedTier = 0;
    let totalGemBonus = 0;
    const now = Date.now();
    const burstEvents: MergeBurstEvent[] = [];

    while (true) {
      const seenByTier = new Map<number, number>();
      let mergedThisPass = false;

      // Sort tiers ascending so chain merges cascade upward cleanly
      const tiers = Array.from(
        new Set(this.save.grid.filter(Boolean).map((g) => g!.tier))
      ).sort((a, b) => a - b);

      for (const tier of tiers) {
        const indices: number[] = [];
        for (let i = 0; i < GRID_SIZE; i++) {
          const g = this.save.grid[i];
          if (g && g.tier === tier) indices.push(i);
        }
        if (indices.length < 2) continue;

        for (let k = 0; k + 1 < indices.length; k += 2) {
          const targetIdx = indices[k];
          const sourceIdx = indices[k + 1];
          const newTier = tier + 1;

          this.save.grid[targetIdx] = { id: createGunId(), tier: newTier, mergedAt: now };
          this.save.grid[sourceIdx] = null;
          this.save.totalMerges += 1;
          mergesDone += 1;
          mergedThisPass = true;
          if (newTier > maxCreatedTier) maxCreatedTier = newTier;

          let gemBonus: number | undefined;
          if (newTier > this.save.highestTierMerged) {
            this.save.highestTierMerged = newTier;
            if (newTier % 5 === 0) {
              gemBonus = 10 + Math.floor(newTier / 2);
              this.save.gems += gemBonus;
              totalGemBonus += gemBonus;
            }
          }

          const stats = getGunStats(newTier);
          burstEvents.push({
            id: this.mergeBurstCounter++,
            slotIndex: targetIdx,
            color: stats.color,
            tier: newTier,
            gemBonus,
          });
        }
        seenByTier.clear();
        if (mergedThisPass) break;
      }

      if (!mergedThisPass) break;
    }

    if (mergesDone === 0) {
      sound.playError();
      return 0;
    }

    // Emit deduplicated latest burst per resulting slot so animations stay crisp
    const finalBurstBySlot = new Map<number, MergeBurstEvent>();
    for (const ev of burstEvents) {
      if (this.save.grid[ev.slotIndex]) {
        finalBurstBySlot.set(ev.slotIndex, ev);
      }
    }
    finalBurstBySlot.forEach((ev) => this.onMergeBurst(ev));

    sound.playMerge(maxCreatedTier);
    if (totalGemBonus > 0) {
      this.showBanner(`Tier ${this.save.highestTierMerged} Unlocked!`, `+${totalGemBonus} Bonus Gems`, 'sky');
    } else if (mergesDone >= 2) {
      this.showBanner(`Merged ${mergesDone}×!`, `Top gun created: T${maxCreatedTier}`, 'emerald');
    }

    this.syncTurretsWithGrid();
    this.persist();
    this.emitSnapshot(true);
    return mergesDone;
  }

  sellSlot(index: number): boolean {
    sound.unlock();
    if (index < 0 || index >= GRID_SIZE) return false;
    const gun = this.save.grid[index];
    if (!gun) return false;
    const filledCount = this.save.grid.filter(Boolean).length;
    if (filledCount <= 1) {
      sound.playError();
      this.showBanner('Last Weapon', 'Keep at least 1 gun deployed', 'amber');
      return false;
    }
    const buyCost = getBuyCost(this.save.upgrades, this.save.buyCount);
    const refund = getSellValue(gun.tier, buyCost, getBuyTier(this.save.upgrades));
    this.save.grid[index] = null;
    this.save.gold += refund;
    sound.playSell();
    this.spawnFloatingText(
      this.width * 0.5,
      this.height * 0.8,
      `+${formatNumber(refund)}G`,
      '#fbbf24',
      1.05
    );
    this.syncTurretsWithGrid();
    this.emitSnapshot(true);
    return true;
  }

  // ---- Armory Upgrades ----

  buyUpgrade(kind: 'startTier' | 'mastery' | 'supply' | 'crit'): boolean {
    sound.unlock();
    const u = this.save.upgrades;
    if (kind === 'startTier') {
      const cost = getStartTierUpgradeCost(u.startTierLevel);
      if (this.save.gems < cost) {
        sound.playError();
        return false;
      }
      this.save.gems -= cost;
      u.startTierLevel += 1;
      sound.playUpgrade();
      this.showBanner(`Starting Tier ${getBuyTier(u)}`, 'Shop weapons upgraded', 'sky');
    } else if (kind === 'mastery') {
      const cost = getMasteryUpgradeCost(u.masteryLevel);
      if (this.save.gold < cost) {
        sound.playError();
        return false;
      }
      this.save.gold -= cost;
      u.masteryLevel += 1;
      sound.playUpgrade();
    } else if (kind === 'supply') {
      const cost = getSupplyUpgradeCost(u.supplyLevel);
      if (this.save.gold < cost) {
        sound.playError();
        return false;
      }
      this.save.gold -= cost;
      u.supplyLevel += 1;
      sound.playUpgrade();
    } else if (kind === 'crit') {
      if (u.critLevel >= CRIT_MAX_LEVEL) return false;
      const cost = getCritUpgradeCost(u.critLevel);
      if (this.save.gems < cost) {
        sound.playError();
        return false;
      }
      this.save.gems -= cost;
      u.critLevel += 1;
      sound.playUpgrade();
    }
    this.persist();
    this.emitSnapshot(true);
    return true;
  }

  buyPremiumPack(): boolean {
    sound.unlock();
    if (this.save.premiumPackOwned) return false;
    this.save.premiumPackOwned = true;

    const bonusGems = 500;
    const stageGold = getStageClearRewards(this.save.stage).gold;
    const bonusGold = Math.max(10000, stageGold * 15);
    const rewardTier = Math.max(4, this.save.highestTierMerged + 3);

    this.save.gems += bonusGems;
    this.save.gold += bonusGold;

    const emptyIdx = this.save.grid.findIndex((s) => s === null);
    if (emptyIdx !== -1) {
      this.save.grid[emptyIdx] = { id: createGunId(), tier: rewardTier, mergedAt: Date.now() };
    } else {
      // Grid full: upgrade highest-tier gun directly
      const topSlot = this.getActiveSlotIndices()[0];
      if (topSlot !== undefined && this.save.grid[topSlot]) {
        this.save.grid[topSlot] = { id: createGunId(), tier: rewardTier, mergedAt: Date.now() };
      }
    }
    if (rewardTier > this.save.highestTierMerged) {
      this.save.highestTierMerged = rewardTier;
    }

    sound.playStageClear();
    this.showBanner(
      'Commander Vault Unlocked!',
      `+500 Gems · +${formatNumber(bonusGold)}G · T${rewardTier} Gun · 2× DMG`,
      'amber'
    );
    this.syncTurretsWithGrid();
    this.persist();
    this.emitSnapshot(true);
    return true;
  }

  buySpeed3xPack(): boolean {
    sound.unlock();
    if (this.save.speed3xOwned) {
      this.save.gameSpeed = 3;
      this.persist();
      this.emitSnapshot(true);
      return false;
    }
    this.save.speed3xOwned = true;
    this.save.gameSpeed = 3;
    sound.playStageClear();
    this.showBanner('3× Speed Unlocked!', 'Turbo combat speed activated', 'sky');
    this.persist();
    this.emitSnapshot(true);
    return true;
  }

  setGameSpeed(speed: 1 | 2 | 3): boolean {
    sound.unlock();
    if (speed === 3 && !this.save.speed3xOwned) {
      return false;
    }
    this.save.gameSpeed = this.save.gameSpeed === speed && speed !== 1 ? 1 : speed;
    sound.playBuy();
    this.persist();
    this.emitSnapshot(true);
    return true;
  }

  // ---- Active Tap-to-Shoot ----

  handleCanvasTap(clientX: number, clientY: number) {
    if (!this.canvas || this.phase !== 'PLAYING') return;
    sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    this.tapRipples.push({ x, y, life: 0.28, maxLife: 0.28 });

    // Find enemy hit (prefer closest living enemy within generous touch hitbox)
    const alive = this.enemies.filter((e) => !e.dead);
    if (alive.length === 0) return;

    let hitEnemy: EnemyEntity | null = null;
    let bestDist = Infinity;
    const scaleBase = Math.min(this.width, this.height) / 560;
    for (const enemy of alive) {
      const ex = enemy.x * this.width;
      const ey = enemy.y * this.height;
      const hitRadius = enemy.radius * Math.max(0.8, scaleBase) * 1.45 + 16;
      const d = Math.hypot(x - ex, y - ey);
      if (d <= hitRadius && d < bestDist) {
        bestDist = d;
        hitEnemy = enemy;
      }
    }

    if (!hitEnemy) return;

    const critChance = getCritChance(this.save.upgrades);
    const critMult = getCritMultiplier(this.save.upgrades);
    const isCrit = Math.random() < critChance;
    const dmg = Math.round(this.computeTapDamage() * (isCrit ? critMult : 1));
    sound.playTapShot();
    this.damageEnemy(hitEnemy, dmg, isCrit, '#fde047', true);
  }

  // ---- Stage & Wave Logic ----

  private spawnDemoWave() {
    this.enemies = [];
    const biome = getBiomeForStage(this.save.stage);
    for (let i = 0; i < 4; i++) {
      this.enemies.push({
        id: this.nextEntityId++,
        name: biome.minionName,
        kind: i === 2 ? 'elite' : 'minion',
        biomeId: biome.id,
        x: 0.2 + i * 0.2,
        y: 0.44 + (i % 2) * 0.08,
        targetX: 0.2 + i * 0.2,
        targetY: 0.56 + (i % 2) * 0.07,
        radius: i === 2 ? 32 : 25,
        hp: 999999,
        maxHp: 999999,
        goldValue: 0,
        speed: 0.015,
        wobblePhase: i * 1.4,
        hitFlashTimer: 0,
        squashTimer: 0,
        dead: false,
        entryProgress: 1,
        attackPulse: 0,
      });
    }
  }

  private startStage(stage: number, showClearTone = false) {
    this.save.stage = stage;
    const isBoss = isBossStageNumber(stage);
    this.totalWaves = isBoss ? 1 : 3;
    this.wave = 1;
    this.waveCooldown = 0;
    this.pendingNextAction = 'none';
    this.bossTimer = BOSS_TIMER_SECONDS;
    const biome = getBiomeForStage(stage);
    const { world, localStage, isWorld2 } = getWorldAndLocalStage(stage);
    const stageLabel = isWorld2 ? `W${world} · Stage ${localStage}` : `Stage ${localStage}`;

    if (isBoss) {
      sound.playBossAlert();
      this.showBanner(biome.bossName, `${stageLabel} Boss · 35s Timer`, 'rose');
    } else if (showClearTone) {
      this.showBanner(stageLabel, `${biome.name}`, 'emerald');
    }
    this.spawnWave();
  }

  private spawnWave() {
    this.enemies = [];
    const stage = this.save.stage;
    const biome = getBiomeForStage(stage);
    const baseHp = getEnemyBaseHp(stage);

    if (isBossStageNumber(stage)) {
      const bossHp = Math.floor(baseHp * 22);
      this.enemies.push({
        id: this.nextEntityId++,
        name: biome.bossName,
        kind: 'boss',
        biomeId: biome.id,
        x: 0.5,
        y: 0.34,
        targetX: 0.5,
        targetY: 0.5,
        radius: 56,
        hp: bossHp,
        maxHp: bossHp,
        goldValue: getEnemyGoldValue(stage, 'boss'),
        speed: 0.008,
        wobblePhase: 0,
        hitFlashTimer: 0,
        squashTimer: 0,
        dead: false,
        entryProgress: 0,
        attackPulse: 0,
      });
      this.bossTimer = BOSS_TIMER_SECONDS;
      return;
    }

    const count = this.wave === 3 ? 5 : 4;
    const eliteSlots = this.wave === 3 ? [1, 3] : this.wave === 2 ? [2] : [];
    for (let i = 0; i < count; i++) {
      const isElite = eliteSlots.includes(i);
      const hpMult = isElite ? 2.4 : 1;
      const maxHp = Math.floor(baseHp * hpMult * (0.9 + Math.random() * 0.2));
      const spreadX = 0.16 + (i / (count - 1)) * 0.68;
      const rowOffset = (i % 2) * 0.09;
      this.enemies.push({
        id: this.nextEntityId++,
        name: isElite ? biome.eliteName : biome.minionName,
        kind: isElite ? 'elite' : 'minion',
        biomeId: biome.id,
        x: spreadX + (Math.random() - 0.5) * 0.04,
        y: 0.26 - Math.random() * 0.08,
        targetX: spreadX,
        targetY: 0.49 + rowOffset,
        radius: isElite ? 32 : 25,
        hp: maxHp,
        maxHp,
        goldValue: getEnemyGoldValue(stage, isElite ? 'elite' : 'minion'),
        speed: isElite ? 0.02 : 0.026,
        wobblePhase: Math.random() * Math.PI * 2,
        hitFlashTimer: 0,
        squashTimer: 0,
        dead: false,
        entryProgress: 0,
        attackPulse: 0,
      });
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    isCrit: boolean,
    color: string,
    isManualTap = false
  ) {
    if (enemy.dead) return;
    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.11;
    enemy.squashTimer = 0.11;

    const ex = enemy.x * this.width;
    const ey = enemy.y * this.height;

    if (this.phase === 'PLAYING') {
      sound.playHit(isCrit);
      this.spawnFloatingText(
        ex + (Math.random() - 0.5) * 26,
        ey - enemy.radius * 0.65 + (Math.random() - 0.5) * 12,
        isCrit ? `${formatNumber(amount)}!` : formatNumber(amount),
        isManualTap ? '#fde047' : isCrit ? '#fb7185' : color,
        isCrit ? 1.15 : isManualTap ? 1.05 : 0.92,
        isCrit
      );
    }

    this.spawnBurst(ex, ey, isCrit ? '#fde047' : color, isCrit ? 6 : 3);

    if (enemy.hp <= 0) {
      if (this.phase === 'TITLE') {
        enemy.hp = enemy.maxHp;
        return;
      }
      enemy.dead = true;
      const isBoss = enemy.kind === 'boss';
      const goldEarned = Math.floor(
        enemy.goldValue * getRebirthGoldMultiplier(this.save.rebirthCount)
      );
      this.save.gold += goldEarned;
      this.save.totalKills += 1;
      sound.playKill(isBoss);

      // Explosion juice
      const biome = getBiomeForStage(this.save.stage);
      this.spawnBurst(ex, ey, isBoss ? '#fbbf24' : biome.accentColor, isBoss ? 32 : 14);
      this.spawnRing(ex, ey, isBoss ? '#f43f5e' : biome.accentColor, isBoss ? 52 : 26);
      this.spawnFloatingText(ex, ey - 10, `+${formatNumber(goldEarned)}G`, '#fbbf24', isBoss ? 1.4 : 1.05);

      if (isBoss) {
        this.triggerShake(12, 0.36);
        this.hitstopTimer = 0.065;
      } else {
        this.triggerShake(enemy.kind === 'elite' ? 5 : 2.8, 0.14);
        if (enemy.kind === 'elite') this.hitstopTimer = 0.035;
      }

      this.checkWaveClear();
    }
  }

  private checkWaveClear() {
    if (this.enemies.some((e) => !e.dead)) return;

    if (this.wave < this.totalWaves) {
      this.wave += 1;
      this.waveCooldown = 0.55;
      this.pendingNextAction = 'nextWave';
      this.emitSnapshot(true);
      return;
    }

    // Stage cleared!
    const clearedStage = this.save.stage;
    const baseRewards = getStageClearRewards(clearedStage);
    const rewards = {
      gold: Math.floor(baseRewards.gold * getRebirthGoldMultiplier(this.save.rebirthCount)),
      gems: baseRewards.gems,
    };
    this.save.gold += rewards.gold;
    this.save.gems += rewards.gems;
    sound.playStageClear();

    const wasWorld2Locked = this.save.maxStageReached <= MAX_CAMPAIGN_STAGE;

    if (clearedStage >= this.save.maxStageReached) {
      this.save.maxStageReached = clearedStage + 1;
    }

    if (clearedStage === MAX_CAMPAIGN_STAGE && wasWorld2Locked) {
      this.victoryMilestone = 'world1';
      this.phase = 'VICTORY';
      this.pendingNextAction = 'none';
      this.persist();
      this.emitSnapshot(true);
      return;
    }

    if (clearedStage === WORLD_2_MAX_STAGE && !this.save.endlessMode) {
      this.victoryMilestone = 'world2';
      this.phase = 'VICTORY';
      this.pendingNextAction = 'none';
      this.persist();
      this.emitSnapshot(true);
      return;
    }

    const { world, localStage, isWorld2 } = getWorldAndLocalStage(clearedStage);
    const clearedLabel = isWorld2 ? `W${world} · Stage ${localStage}` : `Stage ${localStage}`;
    this.showBanner(
      `${clearedLabel} Cleared`,
      `+${formatNumber(rewards.gold)} Gold · +${rewards.gems} Gems`,
      'emerald'
    );

    if (this.save.autoAdvance) {
      this.save.stage = clearedStage + 1;
    }
    this.waveCooldown = 0.9;
    this.pendingNextAction = 'nextStage';
    this.persist();
    this.emitSnapshot(true);
  }

  // ---- Particles & Feedback ----

  private triggerShake(strength: number, duration: number) {
    if (strength > this.shakeStrength || this.shakeTimer <= 0) {
      this.shakeStrength = strength;
    }
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnBurst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 210;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 3 + Math.random() * 4.5,
        color,
        life: 0.28 + Math.random() * 0.26,
        maxLife: 0.54,
        gravity: 240,
        shape: i % 3 === 0 ? 'spark' : i % 3 === 1 ? 'diamond' : 'circle',
      });
    }
  }

  private spawnRing(x: number, y: number, color: string, size: number) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size,
      color,
      life: 0.34,
      maxLife: 0.34,
      gravity: 0,
      shape: 'ring',
    });
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
    isCrit = false
  ) {
    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x,
      y,
      vy: -56 - Math.random() * 20,
      text,
      color,
      scale,
      life: 0.72,
      maxLife: 0.72,
      isCrit,
    });
  }

  private showBanner(title: string, subtitle: string, tone: StageBannerInfo['tone']) {
    this.stageBanner = { id: this.bannerId++, title, subtitle, tone };
    this.stageBannerTimer = 1.95;
  }

  // ---- Main Loop ----

  private loop = (now: number) => {
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase === 'PLAYING' && this.stageBannerTimer > 0) {
      this.stageBannerTimer -= dt;
      if (this.stageBannerTimer <= 0) {
        this.stageBanner = null;
      }
    }

    const steps = this.phase === 'PLAYING' ? this.save.gameSpeed : 1;
    for (let s = 0; s < steps; s++) {
      this.update(dt, now);
    }
    this.render();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number, now: number) {
    if (this.phase === 'PAUSED' || this.phase === 'VICTORY') {
      return;
    }

    this.simTime += dt;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Brief hitstop freeze for heavy kills
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt * 0.45);
      return;
    }

    // Passive Supply Line Gold tick while playing
    if (this.phase === 'PLAYING') {
      const supplyPerSec = Math.floor(
        getSupplyGoldPerSec(this.save.upgrades, this.save.stage) *
          getRebirthGoldMultiplier(this.save.rebirthCount)
      );
      this.supplyAccum += supplyPerSec * dt;
      if (this.supplyAccum >= 1) {
        const gain = Math.floor(this.supplyAccum);
        this.save.gold += gain;
        this.supplyAccum -= gain;
      }
    }

    // Wave transition countdown
    if (this.phase === 'PLAYING' && this.pendingNextAction !== 'none') {
      this.waveCooldown -= dt;
      if (this.waveCooldown <= 0) {
        const action = this.pendingNextAction;
        this.pendingNextAction = 'none';
        if (action === 'nextWave') {
          this.spawnWave();
        } else {
          this.startStage(this.save.stage, !isBossStageNumber(this.save.stage));
        }
        this.emitSnapshot(true);
      }
    }

    // Boss enrage timer
    if (
      this.phase === 'PLAYING' &&
      isBossStageNumber(this.save.stage) &&
      this.enemies.some((e) => !e.dead && e.kind === 'boss')
    ) {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0) {
        this.bossTimer = BOSS_TIMER_SECONDS;
        this.showBanner('Boss Escaped!', 'Timer expired · Boss HP reset', 'rose');
        sound.playBossAlert();
        this.spawnWave();
      }
    }

    // Update enemies movement & reactions
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      if (enemy.hitFlashTimer > 0) enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      if (enemy.squashTimer > 0) enemy.squashTimer = Math.max(0, enemy.squashTimer - dt);

      // Move smoothly to target formation line, then slowly sway/creep
      const dy = enemy.targetY - enemy.y;
      if (Math.abs(dy) > 0.004) {
        enemy.y += dy * Math.min(1, dt * 3.8);
      } else {
        enemy.x = Math.max(0.12, Math.min(0.88, enemy.targetX + Math.sin(this.simTime * 0.9 + enemy.wobblePhase) * 0.025));
      }
    }

    // Update turrets targeting & firing
    const alive = this.enemies.filter((e) => !e.dead);
    const dmgMult = this.computeDamageMultiplier();
    const critChance = getCritChance(this.save.upgrades);
    const critMult = getCritMultiplier(this.save.upgrades);

    for (const turret of this.turrets) {
      if (turret.recoil > 0) turret.recoil = Math.max(0, turret.recoil - dt * 6.5);
      if (turret.muzzleFlash > 0) turret.muzzleFlash = Math.max(0, turret.muzzleFlash - dt * 11);

      if (alive.length === 0) {
        turret.angle *= 0.9;
        continue;
      }

      const anchor = getTurretAnchor(turret.lane, this.width, this.height);
      let target = alive.find((e) => e.id === turret.targetId);
      if (!target) {
        target = alive[turret.lane % alive.length];
        turret.targetId = target.id;
      }

      const tx = target.x * this.width;
      const ty = target.y * this.height;
      const desiredAngle = Math.atan2(tx - anchor.x, anchor.y - ty);
      turret.angle += (desiredAngle - turret.angle) * Math.min(1, dt * 14);

      const stats = getGunStats(turret.tier);

      if (turret.burstRemaining > 0) {
        turret.burstTimer -= dt;
        if (turret.burstTimer <= 0) {
          this.fireTurretShot(turret, target, anchor, stats, dmgMult, critChance, critMult);
          turret.burstRemaining -= 1;
          turret.burstTimer = 0.075;
        }
        continue;
      }

      turret.cooldown -= dt;
      if (turret.cooldown <= 0) {
        this.fireTurretShot(turret, target, anchor, stats, dmgMult, critChance, critMult);
        if (stats.burstCount > 1) {
          turret.burstRemaining = stats.burstCount - 1;
          turret.burstTimer = 0.075;
        }
        turret.cooldown = 1 / stats.fireRate;
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.isRail) {
        if (p.life <= 0) this.projectiles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Hit check against target or any alive enemy
      let hit = false;
      for (const enemy of this.enemies) {
        if (enemy.dead) continue;
        const ex = enemy.x * this.width;
        const ey = enemy.y * this.height;
        const hr = enemy.radius * 0.95;
        if (Math.hypot(p.x - ex, p.y - ey) <= hr + 8) {
          this.damageEnemy(enemy, p.damage, p.isCrit, p.color);
          hit = true;
          break;
        }
      }

      if (
        hit ||
        p.life <= 0 ||
        p.x < -30 ||
        p.x > this.width + 30 ||
        p.y < -30 ||
        p.y > this.height + 30
      ) {
        this.projectiles.splice(i, 1);
      }
    }

    this.updateParticles(dt);

    // Floating texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Tap ripples
    for (let i = this.tapRipples.length - 1; i >= 0; i--) {
      const r = this.tapRipples[i];
      r.life -= dt;
      if (r.life <= 0) this.tapRipples.splice(i, 1);
    }

    // Auto-save every 15 seconds
    if (this.phase === 'PLAYING' && now - this.lastSaveAt > 15000) {
      this.persist();
      this.lastSaveAt = now;
    }

    // Emit throttled UI snapshots (~10Hz)
    if (now - this.lastSnapshotAt > 100) {
      this.emitSnapshot(false);
      this.lastSnapshotAt = now;
    }
  }

  private fireTurretShot(
    turret: TurretVisual,
    target: EnemyEntity,
    anchor: { x: number; y: number },
    stats: ReturnType<typeof getGunStats>,
    dmgMult: number,
    critChance: number,
    critMult: number
  ) {
    const tx = target.x * this.width;
    const ty = target.y * this.height;
    const dx = tx - anchor.x;
    const dy = ty - anchor.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const muzzleLen = stats.style === 'rail' ? 36 : 30;
    const mx = anchor.x + (dx / dist) * muzzleLen;
    const my = anchor.y + (dy / dist) * muzzleLen;

    turret.recoil = 1;
    turret.muzzleFlash = 1;
    if (this.phase === 'PLAYING') {
      sound.playShot(stats.tier, stats.style);
    }

    if (stats.style === 'rail') {
      const isCrit = Math.random() < critChance;
      const dmg = Math.max(1, Math.round(stats.damagePerShot * dmgMult * (isCrit ? critMult : 1)));
      this.projectiles.push({
        id: this.nextEntityId++,
        style: 'rail',
        x: mx,
        y: my,
        vx: 0,
        vy: 0,
        startX: mx,
        startY: my,
        targetId: target.id,
        targetX: tx,
        targetY: ty,
        damage: dmg,
        isCrit,
        color: stats.color,
        accent: stats.accent,
        tier: stats.tier,
        life: 0.14,
        maxLife: 0.14,
        isRail: true,
      });
      this.damageEnemy(target, dmg, isCrit, stats.color);
      return;
    }

    const baseAngle = Math.atan2(dy, dx);
    const pelletCount = stats.style === 'spread' ? stats.pellets : 1;
    const spreadArc = pelletCount > 1 ? 0.28 : 0.03;

    for (let i = 0; i < pelletCount; i++) {
      const offset =
        pelletCount === 1
          ? (Math.random() - 0.5) * spreadArc
          : ((i / (pelletCount - 1)) - 0.5) * spreadArc;
      const a = baseAngle + offset;
      const speed = stats.projectileSpeed;
      const isCrit = Math.random() < critChance;
      const dmg = Math.max(1, Math.round(stats.damagePerShot * dmgMult * (isCrit ? critMult : 1)));
      this.projectiles.push({
        id: this.nextEntityId++,
        style: stats.style,
        x: mx,
        y: my,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        startX: mx,
        startY: my,
        targetId: target.id,
        targetX: tx,
        targetY: ty,
        damage: dmg,
        isCrit,
        color: stats.color,
        accent: stats.accent,
        tier: stats.tier,
        life: 1.4,
        maxLife: 1.4,
      });
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  private render() {
    if (!this.ctx || !this.canvas) return;
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeStrength : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeStrength : 0;

    renderArena(this.ctx, {
      width: this.width,
      height: this.height,
      time: this.simTime,
      biome: getBiomeForStage(this.save.stage),
      enemies: this.enemies,
      projectiles: this.projectiles,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      turrets: this.turrets,
      shakeX,
      shakeY,
      isBossStage: isBossStageNumber(this.save.stage),
      tapRipples: this.tapRipples,
      isTitleDemo: this.phase === 'TITLE',
    });
  }

  persist() {
    writeSave(this.save);
  }

  private hasMergeablePair(): boolean {
    const seen = new Set<number>();
    for (const gun of this.save.grid) {
      if (!gun) continue;
      if (seen.has(gun.tier)) return true;
      seen.add(gun.tier);
    }
    return false;
  }

  getSnapshot(): GameSnapshot {
    const boss = this.enemies.find((e) => !e.dead && e.kind === 'boss') || null;
    const isBoss = isBossStageNumber(this.save.stage);
    const { world, localStage } = getWorldAndLocalStage(this.save.stage);
    return {
      phase: this.phase,
      gold: this.save.gold,
      gems: this.save.gems,
      stage: this.save.stage,
      world,
      localStage,
      world2Unlocked: this.save.maxStageReached >= WORLD_2_UNLOCK_STAGE,
      victoryMilestone: this.victoryMilestone,
      maxStageReached: this.save.maxStageReached,
      wave: this.wave,
      totalWaves: this.totalWaves,
      isBossStage: isBoss,
      bossName: boss ? boss.name : isBoss ? getBiomeForStage(this.save.stage).bossName : null,
      bossHp: boss ? Math.max(0, boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      bossTimer: Math.max(0, this.bossTimer),
      bossMaxTimer: BOSS_TIMER_SECONDS,
      enemiesRemaining: this.enemies.filter((e) => !e.dead).length,
      totalDps: this.computeTotalDps(),
      tapDamage: this.computeTapDamage(),
      supplyPerSec: Math.floor(
        getSupplyGoldPerSec(this.save.upgrades, this.save.stage) *
          getRebirthGoldMultiplier(this.save.rebirthCount)
      ),
      critChance: getCritChance(this.save.upgrades),
      critMultiplier: getCritMultiplier(this.save.upgrades),
      damageMultiplier: this.computeDamageMultiplier(),
      buyTier: getBuyTier(this.save.upgrades),
      buyCost: getBuyCost(this.save.upgrades, this.save.buyCount),
      highestTierMerged: this.save.highestTierMerged,
      autoAdvance: this.save.autoAdvance,
      muted: this.save.muted,
      endlessMode: this.save.endlessMode,
      premiumPackOwned: this.save.premiumPackOwned,
      speed3xOwned: this.save.speed3xOwned,
      gameSpeed: this.save.gameSpeed,
      rebirthCount: this.save.rebirthCount,
      rebirthUnlocked: this.save.maxStageReached >= getNextRebirthStage(this.save.rebirthCount),
      nextRebirthStage: getNextRebirthStage(this.save.rebirthCount),
      rebirthGoldMultiplier: getRebirthGoldMultiplier(this.save.rebirthCount),
      totalKills: this.save.totalKills,
      totalMerges: this.save.totalMerges,
      grid: this.save.grid.map((g) => (g ? { ...g } : null)),
      activeSlotIndices: this.getActiveSlotIndices(),
      upgrades: { ...this.save.upgrades },
      biome: getBiomeForStage(this.save.stage),
      hasMergeablePair: this.hasMergeablePair(),
      gridFull: this.save.grid.every((s) => s !== null),
      stageBanner: this.stageBanner ? { ...this.stageBanner } : null,
    };
  }

  private emitSnapshot(force: boolean) {
    if (force) {
      this.lastSnapshotAt = performance.now();
    }
    this.onSnapshot(this.getSnapshot());
  }
}
