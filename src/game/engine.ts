/**
 * The game around the fight: economy, merge grid, progression, saves and the main loop.
 * Combat rules live in combat.ts, drawing lives behind the ArenaView interface.
 */
import { Combat } from './combat';
import type { CombatEvent, Crate, SkillId } from './combat';
import { RECRUITS, recruitsBy, rosterOf } from './squad';
import { SKILLS } from './combat';
import { TWISTS, getLevel, prepareMap } from '../levels/campaign';
import { KIND_INFO } from '../levels/recipes';
import {
  BOSS_TIMER_SECONDS,
  CRIT_MAX_LEVEL,
  GRID_SIZE,
  MAX_OFFLINE_SECONDS,
  PERFECT_SECTOR_GEMS,
  SHOP,
  formatNumber,
  getBuyCost,
  getBuyTier,
  getCritChance,
  getCritMultiplier,
  getCritUpgradeCost,
  getDamageMultiplier,
  getFortifyUpgradeCost,
  getGunStats,
  getMasteryUpgradeCost,
  getNextRebirthStage,
  getRebirthDamageMultiplier,
  getRebirthGemReward,
  getRebirthGoldMultiplier,
  getSellValue,
  getStageClearRewards,
  getStars,
  getStartTierUpgradeCost,
  getSupplyGoldPerSec,
  getSupplyUpgradeCost,
  isBossStageNumber,
} from './data';
import { sound } from './sound';
import { SKILL_STAGES, clearSave, countStars, createGunId, createInitialSave, loadSave, readStars, withStars, writeSave } from './storage';
import type {
  GamePhase,
  GameSnapshot,
  GunItem,
  MergeBurstEvent,
  OfflineEarningsInfo,
  SaveData,
  StageBannerInfo,
  TipId,
  UiCard,
  UpgradeKind,
} from './types';
import { LAST_LEVEL, WORLD_SIZE, getBiomeForStage } from './worlds';

export type PickTarget = { kind: 'lob' | 'weak' | 'crate' | 'hero' | 'foe' | 'thing'; id: number };

/** What the engine needs from whoever draws the arena. */
export interface ArenaView {
  resize(): void;
  /** Draws one frame. `dt` is wall-clock time, `simDt` how much game time went by. */
  frame(dt: number, simDt: number, events: CombatEvent[]): void;
  pick(clientX: number, clientY: number): PickTarget | null;
  /** Road units the squad should move per dragged pixel. */
  dragScale(): number;
  ripple(clientX: number, clientY: number, hit: boolean): void;
  dispose(): void;
}

/** Page-turn between sectors. The new scenery is built while it is closed. */
export interface Curtain {
  phase: 'close' | 'hold' | 'open';
  /** 0..1 through the current phase */
  t: number;
  stage: number;
}

const CURTAIN_TIME = { close: 0.4, hold: 1.15, open: 0.45 };
const STEP = 1 / 30;

export class GameEngine {
  readonly combat = new Combat();
  phase: GamePhase = 'TITLE';
  curtain: Curtain | null = null;

  private view: ArenaView | null = null;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private lastSnapshotAt = 0;
  private lastSaveAt = 0;
  private hiddenAt = 0;

  private save: SaveData;
  private hasExistingSave: boolean;
  private pendingOffline: OfflineEarningsInfo | null;
  private victoryWorld: number | null = null;

  private next: { t: number; run: () => void } | null = null;
  private onCurtainClosed: (() => void) | null = null;
  private failStreak = 0;
  private freeze = 0;
  private slow = 0;
  private ticks = 0;
  private supplyAccum = 0;
  private events: CombatEvent[] = [];

  private bannerId = 1;
  private stageBanner: StageBannerInfo | null = null;
  private stageBannerTimer = 0;
  private cardId = 1;
  private burstId = 1;

  private pointers = new Map<number, { x: number; from: number; drag: boolean }>();
  private keyDir = 0;

  constructor(
    private readonly onSnapshot: (snapshot: GameSnapshot) => void,
    private readonly onMergeBurst: (event: MergeBurstEvent) => void,
    private readonly onCard: (card: UiCard) => void = () => {}
  ) {
    const loaded = loadSave();
    this.save = loaded.data;
    this.hasExistingSave = loaded.hasExisting;
    this.pendingOffline = loaded.offline;
    sound.setMuted(this.save.muted);
    sound.setMusic(this.save.music);
    this.combat.met = new Set(this.save.metVillains);
    this.syncLoadout();
    this.combat.biome = getBiomeForStage(this.save.stage);
    this.combat.stage = this.save.stage;
  }

  hasSavedRun(): boolean {
    return this.hasExistingSave;
  }

  get stage(): number {
    return this.save.stage;
  }

  get highestTier(): number {
    return this.save.highestTierMerged;
  }

  /** Guns in the hands of the squad, strongest first. */
  get squadTiers(): number[] {
    return this.combat.loadout.tiers;
  }

  // ---- view & loop

  attachView(view: ArenaView) {
    this.view = view;
    view.resize();
    if (this.rafId === null) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  detachView() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.view?.dispose();
    this.view = null;
  }

  resize() {
    this.view?.resize();
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.12, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    const simDt = this.advance(dt);
    const events = this.events;
    this.events = [];
    this.view?.frame(dt, simDt, events);
    // The next map is drawn a little at a time, long before anybody gets there.
    if (++this.ticks % 10 === 0 && !this.curtain) prepareMap(this.phase === 'TITLE' ? this.save.stage : this.save.stage + 1);

    if (this.phase === 'PLAYING' && now - this.lastSaveAt > 15000) {
      this.persist();
      this.lastSaveAt = now;
    }
    if (now - this.lastSnapshotAt > 100) this.emitSnapshot();
  };

  /** Moves the whole game forward by `dt` wall-clock seconds; returns the game time that passed. */
  advance(dt: number): number {
    this.tickCurtain(dt);
    if (this.phase !== 'PLAYING') return this.phase === 'TITLE' ? dt : 0;

    if (this.curtain && this.curtain.phase !== 'open') return 0;
    if (this.stageBannerTimer > 0) {
      this.stageBannerTimer -= dt;
      if (this.stageBannerTimer <= 0) this.stageBanner = null;
    }

    if (this.freeze > 0) {
      this.freeze -= dt;
      return 0;
    }
    let time = dt * this.save.gameSpeed;
    if (this.slow > 0) {
      this.slow -= dt;
      time = dt * 0.28;
    }
    let left = time;
    while (left > 1e-6 && this.phase === 'PLAYING' && (!this.curtain || this.curtain.phase === 'open')) {
      const step = Math.min(left, STEP);
      this.step(step);
      left -= step;
    }
    return time;
  }

  private step(dt: number) {
    this.supplyAccum += this.supplyPerSec() * dt;
    if (this.supplyAccum >= 1) {
      const gain = Math.floor(this.supplyAccum);
      this.save.gold += gain;
      this.supplyAccum -= gain;
    }
    if (this.keyDir) this.combat.steer(this.combat.squadX + this.keyDir * 0.9);
    this.combat.update(dt);
    if (this.combat.goldOut) {
      this.save.gold += this.combat.goldOut;
      this.combat.goldOut = 0;
    }
    for (const e of this.combat.drain()) {
      this.react(e);
      this.events.push(e);
    }
    if (this.next) {
      this.next.t -= dt;
      if (this.next.t <= 0) {
        const { run } = this.next;
        this.next = null;
        run();
      }
    }
  }

  private tickCurtain(dt: number) {
    const c = this.curtain;
    if (!c || this.phase === 'PAUSED') return;
    c.t += dt / CURTAIN_TIME[c.phase];
    if (c.t < 1) return;
    if (c.phase === 'close') {
      this.curtain = { phase: 'hold', t: 0, stage: c.stage };
      const run = this.onCurtainClosed;
      this.onCurtainClosed = null;
      run?.();
    } else if (c.phase === 'hold') this.curtain = { phase: 'open', t: 0, stage: c.stage };
    else this.curtain = null;
  }

  /** Runs `then` behind a page turn. */
  private turnPage(stage: number, then: () => void) {
    this.next = null;
    this.curtain = { phase: 'close', t: 0, stage };
    this.onCurtainClosed = then;
    sound.page();
  }

  // ---- reactions to the fight

  private react(e: CombatEvent) {
    switch (e.t) {
      case 'shot':
      case 'rail':
      case 'arc':
      case 'beam':
        sound.shot(e.t === 'shot' ? e.style : e.t, e.tier);
        break;
      case 'hit':
        if (e.shield) sound.clank();
        else sound.hit(e.crit);
        break;
      case 'kill':
        this.save.totalKills += 1;
        if (e.combo > this.save.bestCombo) this.save.bestCombo = e.combo;
        sound.kill(e.kind === 'boss' ? 'boss' : e.kind === 'elite' ? 'elite' : 'minion', e.combo);
        if (e.kind === 'elite') this.freeze = 0.035;
        break;
      case 'bossDown':
        this.save.bossesBeaten += 1;
        this.freeze = 0.09;
        this.slow = 0.75;
        break;
      case 'shieldBreak':
        sound.shieldBreak();
        break;
      case 'blast':
        sound.boom(e.fx === 'air' ? 1 : e.fx === 'bomb' ? 0.9 : 0.55, e.fx === 'void');
        break;
      case 'heal':
        sound.heal();
        break;
      case 'wall':
        sound.wall(e.amount > 5);
        break;
      case 'heroHit':
        sound.heroHit(e.freeze);
        break;
      case 'thaw':
        sound.thaw();
        break;
      case 'charge':
        sound.charge();
        break;
      case 'panic':
        sound.panic();
        break;
      case 'aim':
        sound.aim();
        break;
      case 'land':
        if (e.hazard.fx === 'snipe') sound.snipe();
        else sound.boom(0.8, e.hazard.fx === 'ice');
        break;
      case 'dodge':
        sound.dodge();
        break;
      case 'lobPop':
        sound.pop();
        break;
      case 'lobLand':
        sound.boom(0.45, false);
        break;
      case 'windup':
        sound.windup(e.dur);
        break;
      case 'weakHit':
        sound.weak(e.left);
        this.dismissTip('weak');
        break;
      case 'stagger':
        sound.stagger();
        this.freeze = 0.08;
        break;
      case 'rage':
        sound.bossAlert();
        break;
      case 'boss':
        sound.bossAlert();
        break;
      case 'crate':
        sound.crate();
        break;
      case 'crateOpen':
        this.openCrate(e.crate);
        break;
      case 'knock':
        if (!e.barrel) sound.knock();
        break;
      case 'smash':
        if (e.barrel) this.dismissTip('barrel');
        else sound.smash();
        break;
      case 'skill':
        sound.skill(e.id);
        break;
      case 'skillEnd':
        if (e.id === 2) sound.thaw();
        break;
      case 'meet':
        this.save.metVillains = [...this.combat.met];
        if (e.cls !== 'grunt') this.card({ kind: 'villain', cls: e.cls, biome: this.combat.biome });
        break;
      case 'waveClear':
        sound.waveClear();
        break;
      case 'stageClear':
        this.onStageClear();
        break;
      case 'fail':
        this.onFail(e.boss);
        break;
    }
  }

  private openCrate(c: Crate) {
    const mult = getRebirthGoldMultiplier(this.save.rebirthCount);
    const gold = Math.max(40, Math.floor(getStageClearRewards(this.save.stage).gold * 0.8 * mult));
    if (c.kind === 'gems') {
      const gems = 3 + Math.floor(this.save.stage / 25);
      this.save.gems += gems;
      c.label = `+${gems} gems`;
    } else if (c.kind === 'gun') {
      const slot = this.save.grid.findIndex((g) => !g);
      const tier = this.shopTier() + 1;
      if (slot >= 0) {
        this.placeGun(slot, tier);
        c.label = `Free T${tier} gun!`;
      } else {
        this.save.gold += gold;
        c.label = `+${formatNumber(gold)} gold`;
      }
    } else if (c.kind === 'repair') {
      c.label = 'Barricade fixed!';
    } else {
      this.save.gold += gold;
      c.label = `+${formatNumber(gold)} gold`;
    }
    sound.crateOpen();
  }

  private onStageClear() {
    const s = this.save;
    const cleared = s.stage;
    const base = getStageClearRewards(cleared);
    const gold = Math.floor(base.gold * getRebirthGoldMultiplier(s.rebirthCount));
    s.gold += gold;
    s.gems += base.gems;
    this.failStreak = 0;
    sound.stageClear(isBossStageNumber(cleared));

    const first = cleared >= s.maxStageReached;
    if (first) s.maxStageReached = cleared + 1;
    s.bestStage = Math.max(s.bestStage, s.maxStageReached);

    const stars = getStars(cleared, this.combat.wall, this.combat.clock);
    const perfect = this.award(cleared, stars);
    this.showBanner(
      perfect ? 'Perfect sector!' : `Level ${cleared} clear!`,
      `+${formatNumber(gold)} gold · +${base.gems + (perfect ? PERFECT_SECTOR_GEMS : 0)} gems`,
      'emerald',
      stars
    );

    // The end of a world gets a page of its own, the first time in every run.
    if (first && cleared % WORLD_SIZE === 0 && cleared <= LAST_LEVEL) {
      this.next = {
        t: 1.7,
        run: () => {
          this.victoryWorld = cleared / WORLD_SIZE;
          this.phase = 'VICTORY';
          this.persist();
          this.emitSnapshot();
        },
      };
      this.persist();
      this.checkUnlocks();
      return;
    }

    const following = s.autoAdvance ? cleared + 1 : cleared;
    this.next = { t: isBossStageNumber(cleared) ? 1.7 : 0.95, run: () => this.goToStage(following) };
    // Saved right away, so closing the tab during the celebration never costs a clear.
    s.stage = following;
    this.persist();
    this.emitSnapshot();
    this.checkUnlocks();
  }

  /** Notes the stars of a level. True if one of them was the last the sector was missing. */
  private award(level: number, stars: number): boolean {
    const s = this.save;
    const had = readStars(s.stars, level);
    if (level > LAST_LEVEL || (had | stars) === had) return false;
    s.stars = withStars(s.stars, level, had | stars);
    const { stageStart, stageEnd } = getBiomeForStage(level);
    if (countStars(s.stars, stageStart, stageEnd) < (stageEnd - stageStart + 1) * 3) return false;
    s.gems += PERFECT_SECTOR_GEMS;
    return true;
  }

  private onFail(boss: boolean) {
    this.failStreak += 1;
    sound.fail();
    const stage = this.save.stage;
    // Losing to a boss, or twice in a row, drops the squad back one level to earn its next upgrade.
    const back = this.save.autoAdvance && stage % WORLD_SIZE !== 1 && (boss || this.failStreak > 1);
    const target = back ? stage - 1 : stage;
    if (back) this.failStreak = 0;
    this.showBanner(
      boss ? 'The boss got away!' : 'Overrun!',
      back ? `Falling back to level ${stage - 1}. Merge up and try again` : 'You keep all your gold. Regroup!',
      'rose'
    );
    this.save.stage = target;
    this.next = { t: 1.9, run: () => this.goToStage(target) };
    this.persist();
    this.emitSnapshot();
  }

  // ---- stage flow

  private goToStage(stage: number) {
    const swap = getBiomeForStage(stage) !== this.combat.biome;
    if (swap) this.turnPage(stage, () => this.beginStage(stage));
    else this.beginStage(stage);
  }

  private beginStage(stage: number) {
    this.next = null;
    this.save.stage = stage;
    const boss = isBossStageNumber(stage);
    this.syncLoadout();
    this.combat.startStage(stage, boss ? 2.2 : 0.95);
    const biome = getBiomeForStage(stage);
    sound.setScene(biome.id, biome.world, boss);
    if (boss) {
      this.stageBanner = null;
      this.card({ kind: 'boss', biome });
    } else if (this.failStreak === 0) {
      const level = getLevel(stage);
      const twist = TWISTS[level.twist];
      this.showBanner(level.name, twist.name ? `${twist.name}! ${twist.blurb}` : `${KIND_INFO[level.kind].label} map · ${level.theme.title}`, twist.name ? 'amber' : 'sky');
    }
    this.emitSnapshot();
  }

  /** Turns the cover page. The fight begins, and the layout changes, while the page is closed. */
  startGame(newRun = false) {
    if (this.phase !== 'TITLE' || this.curtain) return;
    sound.unlock();
    if (newRun) this.resetSave();
    this.turnPage(this.save.stage, () => {
      this.phase = 'PLAYING';
      this.beginStage(this.save.stage);
    });
    this.emitSnapshot();
  }

  private resetSave() {
    clearSave();
    const { muted, music } = this.save;
    this.save = { ...createInitialSave(), muted, music };
    this.hasExistingSave = false;
    this.pendingOffline = null;
    this.victoryWorld = null;
    this.failStreak = 0;
    this.combat.met = new Set();
    this.combat.clearRoad();
    this.combat.crates = [];
    this.syncLoadout();
    this.persist();
  }

  pause() {
    if (this.phase !== 'PLAYING') return;
    this.phase = 'PAUSED';
    this.pointers.clear();
    this.keyDir = 0;
    this.combat.releaseSteer();
    sound.duck(true);
    this.persist();
    this.emitSnapshot();
  }

  resume() {
    if (this.phase !== 'PAUSED') return;
    this.phase = 'PLAYING';
    this.lastFrameTime = performance.now();
    sound.duck(false);
    this.emitSnapshot();
  }

  /** On to the next world, or beyond the last one. */
  enterNextWorld() {
    if (this.phase !== 'VICTORY') return;
    this.victoryWorld = null;
    this.phase = 'PLAYING';
    if (this.save.stage >= LAST_LEVEL) this.save.endlessMode = true;
    this.save.stage += 1;
    this.goToStage(this.save.stage);
    this.persist();
    this.emitSnapshot();
  }

  replayCampaignFromStage1() {
    this.victoryWorld = null;
    this.phase = 'PLAYING';
    this.save.stage = 1;
    this.goToStage(1);
    this.persist();
    this.emitSnapshot();
  }

  performRebirth(): boolean {
    sound.unlock();
    const s = this.save;
    if (s.maxStageReached < getNextRebirthStage(s.rebirthCount)) {
      sound.error();
      return false;
    }
    const gems = getRebirthGemReward(s.maxStageReached);
    const starter = 1 + s.upgrades.startTierLevel;
    s.rebirthCount += 1;
    s.gems += gems;
    s.gold = 160;
    s.buyCount = 0;
    s.runTier = starter;
    s.stage = 1;
    s.maxStageReached = 1;
    s.upgrades.masteryLevel = 0;
    s.upgrades.supplyLevel = 0;
    s.upgrades.fortifyLevel = 0;
    s.grid = Array<GunItem | null>(GRID_SIZE).fill(null);
    s.grid[0] = { id: createGunId(), tier: starter };
    s.grid[1] = { id: createGunId(), tier: starter };
    s.highestTierMerged = Math.max(s.highestTierMerged, starter);

    this.victoryWorld = null;
    this.failStreak = 0;
    this.phase = 'PLAYING';
    this.syncLoadout();
    this.turnPage(1, () => {
      this.beginStage(1);
      this.showBanner(
        `Rebirth #${s.rebirthCount}!`,
        `${getRebirthDamageMultiplier(s.rebirthCount)}× damage · ${formatMult(getRebirthGoldMultiplier(s.rebirthCount))}× gold · +${formatNumber(gems)} gems`,
        'amber'
      );
    });
    sound.stageClear(true);
    this.persist();
    this.emitSnapshot();
    return true;
  }

  resetAllProgress() {
    this.resetSave();
    this.phase = 'PLAYING';
    sound.duck(false);
    this.turnPage(1, () => this.beginStage(1));
    this.emitSnapshot();
  }

  jumpToStage(targetStage: number) {
    if (this.phase === 'TITLE') return;
    const stage = Math.max(1, Math.min(this.save.maxStageReached, Math.floor(targetStage)));
    this.save.stage = stage;
    this.failStreak = 0;
    if (this.phase === 'PAUSED' || this.phase === 'VICTORY') {
      this.phase = 'PLAYING';
      sound.duck(false);
    }
    this.victoryWorld = null;
    this.turnPage(stage, () => this.beginStage(stage));
    this.persist();
    this.emitSnapshot();
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    sound.setMuted(this.save.muted);
    if (!this.save.muted) sound.unlock();
    this.persist();
    this.emitSnapshot();
  }

  toggleMusic() {
    this.save.music = !this.save.music;
    sound.unlock();
    sound.setMusic(this.save.music);
    this.persist();
    this.emitSnapshot();
  }

  toggleAutoAdvance() {
    this.save.autoAdvance = !this.save.autoAdvance;
    sound.click();
    this.persist();
    this.emitSnapshot();
  }

  // ---- offline earnings

  getPendingOffline(): OfflineEarningsInfo | null {
    return this.pendingOffline;
  }

  claimOfflineEarnings() {
    if (!this.pendingOffline) return;
    const amount = this.pendingOffline.goldEarned;
    this.save.gold += amount;
    this.pendingOffline = null;
    sound.crateOpen();
    this.showBanner(`+${formatNumber(amount)} gold`, 'The supply line kept rolling', 'amber');
    this.persist();
    this.emitSnapshot();
  }

  /** The tab went to sleep: browsers stop the loop, so credit the supply line on return. */
  setHidden(hidden: boolean): OfflineEarningsInfo | null {
    if (hidden) {
      this.hiddenAt = Date.now();
      this.pointers.clear();
      this.keyDir = 0;
      this.combat.releaseSteer();
      sound.duck(true);
      this.persist();
      return null;
    }
    sound.duck(this.phase === 'PAUSED');
    this.lastFrameTime = performance.now();
    const elapsedSeconds = this.hiddenAt ? Math.min(MAX_OFFLINE_SECONDS, Math.floor((Date.now() - this.hiddenAt) / 1000)) : 0;
    this.hiddenAt = 0;
    if (elapsedSeconds < 60 || this.phase === 'TITLE' || this.pendingOffline) return null;
    const supplyPerSec = this.supplyPerSec();
    this.pendingOffline = { elapsedSeconds, supplyPerSec, goldEarned: Math.floor(elapsedSeconds * supplyPerSec) };
    return this.pendingOffline;
  }

  // ---- merge grid

  private activeSlots(): number[] {
    const filled: Array<{ index: number; tier: number }> = [];
    this.save.grid.forEach((g, index) => g && filled.push({ index, tier: g.tier }));
    filled.sort((a, b) => b.tier - a.tier || a.index - b.index);
    return filled.slice(0, 5).map((f) => f.index);
  }

  private damageMultiplier(): number {
    return (
      getDamageMultiplier(this.save.upgrades) *
      (this.save.premiumPackOwned ? 2 : 1) *
      getRebirthDamageMultiplier(this.save.rebirthCount)
    );
  }

  private supplyPerSec(): number {
    return Math.floor(getSupplyGoldPerSec(this.save.upgrades, this.save.stage) * getRebirthGoldMultiplier(this.save.rebirthCount));
  }

  private shopTier(): number {
    return getBuyTier(this.save.upgrades, this.save.runTier);
  }

  /** Applies a change that may improve the shop's stock, forgiving part of the price climb if it did. */
  private withShop(change: () => void) {
    const before = this.shopTier();
    change();
    const gained = this.shopTier() - before;
    if (gained > 0) this.save.buyCount = Math.floor(this.save.buyCount * SHOP.relief ** gained);
  }

  /** Hands the current guns and upgrades to the squad. */
  private syncLoadout() {
    const s = this.save;
    const slots = this.activeSlots();
    while (s.recruits < slots.length) {
      s.recruits += 1;
      this.card({ kind: 'hero', index: s.squad[s.recruits - 1], bench: false });
      sound.join();
    }
    this.combat.setLoadout({
      tiers: slots.map((i) => s.grid[i]!.tier),
      damage: this.damageMultiplier(),
      critChance: getCritChance(s.upgrades),
      critMult: getCritMultiplier(s.upgrades),
      goldMult: getRebirthGoldMultiplier(s.rebirthCount),
      fortify: s.upgrades.fortifyLevel,
      skills: s.skills,
      recruits: s.recruits,
      squad: [...s.squad],
    });
  }

  /** Two heroes trade places, within the line-up or between line-up and bench. */
  swapHeroes(a: number, b: number): boolean {
    const { squad, recruits, joined } = this.save;
    const [atA, atB] = [squad.indexOf(a), squad.indexOf(b)];
    const free = (id: number, at: number) => (at >= 0 ? at < recruits : rosterOf(joined).includes(id));
    if (a === b || (atA < 0 && atB < 0) || !free(a, atA) || !free(b, atB)) {
      sound.error();
      return false;
    }
    if (atA >= 0) squad[atA] = b;
    if (atB >= 0) squad[atB] = a;
    sound.join();
    this.syncLoadout();
    this.persist();
    this.emitSnapshot();
    return true;
  }

  /** The player has looked at the bench. */
  seeBench() {
    if (this.save.benchSeen === this.save.joined) return;
    this.save.benchSeen = this.save.joined;
    this.emitSnapshot();
  }

  private checkUnlocks() {
    while (this.save.joined < recruitsBy(this.save.maxStageReached)) {
      this.card({ kind: 'hero', index: RECRUITS[this.save.joined].hero, bench: true });
      this.save.joined += 1;
      sound.join();
    }
    const earned = SKILL_STAGES.filter((st) => this.save.maxStageReached >= st).length;
    while (this.save.skills < earned) {
      this.save.skills += 1;
      this.card({ kind: 'skill', index: this.save.skills - 1 });
    }
    this.syncLoadout();
  }

  private placeGun(slot: number, tier: number) {
    this.save.grid[slot] = { id: createGunId(), tier, mergedAt: Date.now() };
    this.noteTier(tier);
    this.syncLoadout();
  }

  /** Records a tier; returns bonus gems if it was a milestone. */
  private noteTier(tier: number): number {
    if (tier > this.save.runTier) this.withShop(() => (this.save.runTier = tier));
    if (tier <= this.save.highestTierMerged) return 0;
    let gems = 0;
    for (let t = this.save.highestTierMerged + 1; t <= tier; t++) if (t % 5 === 0) gems += 10 + Math.floor(t / 2);
    this.save.highestTierMerged = tier;
    this.save.gems += gems;
    this.card({ kind: 'gun', tier });
    return gems;
  }

  buyGun(): boolean {
    sound.unlock();
    const slot = this.save.grid.findIndex((g) => !g);
    if (slot < 0) {
      sound.error();
      this.showBanner('No room!', 'Merge or sell a gun first', 'rose');
      this.emitSnapshot();
      return false;
    }
    const tier = this.shopTier();
    const cost = getBuyCost(tier, this.save.buyCount);
    if (this.save.gold < cost) {
      sound.error();
      return false;
    }
    this.save.gold -= cost;
    this.save.buyCount += 1;
    this.placeGun(slot, tier);
    sound.buy();
    this.persist();
    this.emitSnapshot();
    return true;
  }

  private mergeInto(target: number, source: number): { tier: number; gems: number } {
    const tier = this.save.grid[target]!.tier + 1;
    this.save.grid[target] = { id: createGunId(), tier, mergedAt: Date.now() };
    this.save.grid[source] = null;
    this.save.totalMerges += 1;
    return { tier, gems: this.noteTier(tier) };
  }

  private burst(slotIndex: number, tier: number, gemBonus?: number) {
    this.onMergeBurst({ id: this.burstId++, slotIndex, tier, color: getGunStats(tier).color, gemBonus });
  }

  moveOrMerge(from: number, to: number): boolean {
    sound.unlock();
    const { grid } = this.save;
    const src = grid[from];
    if (from === to || !src || to < 0 || to >= GRID_SIZE) return false;
    const dst = grid[to];
    if (dst && dst.tier === src.tier) {
      const { tier, gems } = this.mergeInto(to, from);
      this.burst(to, tier, gems || undefined);
      if (gems) this.showBanner(`Tier ${tier} unlocked!`, `+${gems} bonus gems`, 'amber');
      sound.merge(tier);
      this.dismissTip('merge');
      this.syncLoadout();
      this.persist();
    } else {
      grid[to] = src;
      grid[from] = dst;
      sound.place();
      this.syncLoadout();
    }
    this.emitSnapshot();
    return true;
  }

  mergeAll(): number {
    sound.unlock();
    let done = 0;
    let top = 0;
    let gems = 0;
    const results = new Map<number, number>();
    // Lowest tiers first, so chains cascade upwards.
    for (let again = true; again; ) {
      again = false;
      const byTier = new Map<number, number[]>();
      this.save.grid.forEach((g, i) => g && byTier.set(g.tier, [...(byTier.get(g.tier) ?? []), i]));
      for (const tier of [...byTier.keys()].sort((a, b) => a - b)) {
        const slots = byTier.get(tier)!;
        if (slots.length < 2) continue;
        for (let k = 0; k + 1 < slots.length; k += 2) {
          const r = this.mergeInto(slots[k], slots[k + 1]);
          results.delete(slots[k + 1]);
          results.set(slots[k], r.tier);
          top = Math.max(top, r.tier);
          gems += r.gems;
          done += 1;
        }
        again = true;
        break;
      }
    }
    if (!done) {
      sound.error();
      return 0;
    }
    results.forEach((tier, slot) => this.burst(slot, tier));
    sound.merge(top);
    this.dismissTip('merge');
    if (gems) this.showBanner(`Tier ${this.save.highestTierMerged} unlocked!`, `+${gems} bonus gems`, 'amber');
    this.syncLoadout();
    this.persist();
    this.emitSnapshot();
    return done;
  }

  sellSlot(index: number): boolean {
    sound.unlock();
    const gun = this.save.grid[index];
    if (!gun) return false;
    if (this.save.grid.filter(Boolean).length <= 1) {
      sound.error();
      this.showBanner('That is your last gun', 'Keep at least one in the squad', 'amber');
      this.emitSnapshot();
      return false;
    }
    this.save.grid[index] = null;
    this.save.gold += getSellValue(gun.tier);
    sound.sell();
    this.syncLoadout();
    this.persist();
    this.emitSnapshot();
    return true;
  }

  // ---- upgrades & shop

  buyUpgrade(kind: UpgradeKind): boolean {
    sound.unlock();
    const s = this.save;
    const u = s.upgrades;
    const offers: Record<UpgradeKind, { cost: number; pay: 'gold' | 'gems'; apply: () => void }> = {
      startTier: {
        cost: getStartTierUpgradeCost(u.startTierLevel),
        pay: 'gems',
        // Also takes the edge off current prices, so it is never a dead purchase mid-run.
        apply: () => {
          u.startTierLevel += 1;
          s.buyCount = Math.floor(s.buyCount * SHOP.relief);
        },
      },
      crit: { cost: getCritUpgradeCost(u.critLevel), pay: 'gems', apply: () => (u.critLevel += 1) },
      mastery: { cost: getMasteryUpgradeCost(u.masteryLevel), pay: 'gold', apply: () => (u.masteryLevel += 1) },
      supply: { cost: getSupplyUpgradeCost(u.supplyLevel), pay: 'gold', apply: () => (u.supplyLevel += 1) },
      fortify: { cost: getFortifyUpgradeCost(u.fortifyLevel), pay: 'gold', apply: () => (u.fortifyLevel += 1) },
    };
    const offer = offers[kind];
    if (kind === 'crit' && u.critLevel >= CRIT_MAX_LEVEL) return false;
    if (s[offer.pay] < offer.cost) {
      sound.error();
      return false;
    }
    s[offer.pay] -= offer.cost;
    offer.apply();
    sound.upgrade();
    this.syncLoadout();
    this.persist();
    this.emitSnapshot();
    return true;
  }

  buyPremiumPack(): boolean {
    sound.unlock();
    const s = this.save;
    if (s.premiumPackOwned) return false;
    s.premiumPackOwned = true;
    const gold = Math.max(10000, getStageClearRewards(s.stage).gold * 15);
    const tier = Math.max(4, s.highestTierMerged + 3);
    s.gems += 500;
    s.gold += gold;
    const free = s.grid.findIndex((g) => !g);
    this.placeGun(free >= 0 ? free : this.activeSlots()[0], tier);
    sound.stageClear(true);
    this.showBanner('Commander Vault opened!', `+500 gems · +${formatNumber(gold)} gold · T${tier} gun · 2× damage`, 'amber');
    this.persist();
    this.emitSnapshot();
    return true;
  }

  buySpeed3xPack(): boolean {
    sound.unlock();
    const owned = this.save.speed3xOwned;
    this.save.speed3xOwned = true;
    this.save.gameSpeed = 3;
    if (!owned) {
      sound.stageClear(false);
      this.showBanner('3× speed unlocked!', 'Hold on to your hat', 'sky');
    }
    this.persist();
    this.emitSnapshot();
    return !owned;
  }

  setGameSpeed(speed: 1 | 2 | 3): boolean {
    sound.unlock();
    if (speed === 3 && !this.save.speed3xOwned) return false;
    this.save.gameSpeed = this.save.gameSpeed === speed ? 1 : speed;
    sound.click();
    this.persist();
    this.emitSnapshot();
    return true;
  }

  // ---- arena input

  useSkill(id: SkillId): boolean {
    sound.unlock();
    if (this.phase !== 'PLAYING' || this.curtain) return false;
    const ok = this.combat.useSkill(id);
    if (ok) this.dismissTip('skill');
    else if (this.save.skills > id) sound.error();
    this.emitSnapshot();
    return ok;
  }

  pointerDown(id: number, clientX: number, clientY: number) {
    if (!this.view || this.phase !== 'PLAYING') return;
    sound.unlock();
    this.pointers.set(id, { x: clientX, from: this.combat.squadX, drag: false });
    const hit = this.curtain ? null : this.view.pick(clientX, clientY);
    this.view.ripple(clientX, clientY, !!hit);
    if (!hit) return;
    switch (hit.kind) {
      case 'lob':
        this.combat.tapLob(hit.id);
        break;
      case 'weak':
        this.combat.tapWeak();
        break;
      case 'crate':
        this.combat.tapCrate(hit.id);
        break;
      case 'hero':
        this.combat.tapHero(hit.id);
        break;
      case 'thing':
        sound.tap();
        this.combat.tapThing(hit.id);
        break;
      case 'foe':
        sound.tap();
        this.combat.tapFoe(hit.id);
        this.dismissTip('tap');
        break;
    }
  }

  pointerMove(id: number, clientX: number) {
    const p = this.pointers.get(id);
    if (!p || !this.view || this.phase !== 'PLAYING') return;
    if (!p.drag) {
      if (Math.abs(clientX - p.x) < 8) return;
      p.drag = true;
      p.x = clientX;
      p.from = this.combat.squadX;
      this.dismissTip('move');
    }
    this.combat.steer(p.from + (clientX - p.x) * this.view.dragScale());
  }

  pointerUp(id: number) {
    const p = this.pointers.get(id);
    this.pointers.delete(id);
    if (p?.drag) this.combat.releaseSteer();
  }

  /** Keyboard steering: -1 left, 1 right, 0 released. */
  setSteer(dir: number) {
    if (this.phase !== 'PLAYING') dir = 0;
    if (this.keyDir && !dir) this.combat.releaseSteer();
    if (dir) this.dismissTip('move');
    this.keyDir = Math.sign(dir);
  }

  dismissTip(id: TipId) {
    if (this.save.tips.includes(id)) return;
    this.save.tips.push(id);
  }

  // ---- telling the UI

  private card(card: CardInput) {
    this.onCard({ ...card, id: this.cardId++ } as UiCard);
  }

  private showBanner(title: string, subtitle: string, tone: StageBannerInfo['tone'], stars?: number) {
    this.stageBanner = { id: this.bannerId++, title, subtitle, tone, stars };
    this.stageBannerTimer = 1.95;
  }

  persist() {
    writeSave(this.save);
  }

  getSnapshot(): GameSnapshot {
    const s = this.save;
    const c = this.combat;
    const { boss } = c;
    // The next level is saved as soon as this one is won, but this one stays on show until the other begins.
    const stage = this.phase === 'TITLE' ? s.stage : c.stage;
    const isBoss = isBossStageNumber(stage);
    const tiers = new Set<number>();
    let pair = false;
    for (const g of s.grid) {
      if (!g) continue;
      pair ||= tiers.has(g.tier);
      tiers.add(g.tier);
    }
    return {
      phase: this.phase,
      gold: s.gold,
      gems: s.gems,
      stage,
      victoryWorld: this.victoryWorld,
      maxStageReached: s.maxStageReached,
      bestStage: s.bestStage,
      stars: s.stars,
      wave: c.wave,
      totalWaves: c.waves,
      isBossStage: isBoss,
      bossName: isBoss ? getBiomeForStage(stage).bossName : null,
      bossHp: boss ? Math.max(0, boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      bossTimer: c.bossTimer,
      bossMaxTimer: BOSS_TIMER_SECONDS,
      enemiesRemaining: c.foes.filter((f) => !f.dead).length,
      totalDps: c.dps(),
      tapDamage: c.tapDamage(),
      supplyPerSec: this.supplyPerSec(),
      critChance: getCritChance(s.upgrades),
      critMultiplier: getCritMultiplier(s.upgrades),
      damageMultiplier: this.damageMultiplier(),
      buyTier: this.shopTier(),
      buyCost: getBuyCost(this.shopTier(), s.buyCount),
      highestTierMerged: s.highestTierMerged,
      autoAdvance: s.autoAdvance,
      muted: s.muted,
      music: s.music,
      endlessMode: s.endlessMode,
      premiumPackOwned: s.premiumPackOwned,
      speed3xOwned: s.speed3xOwned,
      gameSpeed: s.gameSpeed,
      wall: c.wall,
      combo: c.combo,
      comboBonus: c.comboBonus,
      skills: SKILLS.map((def, i) => ({
        unlocked: s.skills > i,
        cooldown: c.skillCd[i],
        active: def.duration ? c.skillOn[i] / def.duration : 0,
      })),
      recruits: s.recruits,
      squad: [...s.squad],
      joined: s.joined,
      benchNews: s.joined > s.benchSeen,
      metVillains: [...c.met],
      tips: [...s.tips],
      bossesBeaten: s.bossesBeaten,
      bestCombo: s.bestCombo,
      rebirthCount: s.rebirthCount,
      rebirthUnlocked: s.maxStageReached >= getNextRebirthStage(s.rebirthCount),
      nextRebirthStage: getNextRebirthStage(s.rebirthCount),
      rebirthGoldMultiplier: getRebirthGoldMultiplier(s.rebirthCount),
      totalKills: s.totalKills,
      totalMerges: s.totalMerges,
      grid: s.grid.map((g) => (g ? { ...g } : null)),
      activeSlotIndices: this.activeSlots(),
      upgrades: { ...s.upgrades },
      biome: getBiomeForStage(stage),
      hasMergeablePair: pair,
      gridFull: s.grid.every((g) => g !== null),
      stageBanner: this.stageBanner ? { ...this.stageBanner } : null,
    };
  }

  private emitSnapshot() {
    this.lastSnapshotAt = typeof performance === 'undefined' ? 0 : performance.now();
    this.onSnapshot(this.getSnapshot());
  }
}

type CardInput = UiCard extends infer C ? (C extends UiCard ? Omit<C, 'id'> : never) : never;

const formatMult = (n: number) => n.toFixed(2).replace(/\.?0+$/, '');
