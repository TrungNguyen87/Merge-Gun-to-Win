import { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Crosshair,
  Crown,
  Gauge,
  Gem,
  Lock,
  Map,
  Shield,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  BIOMES,
  CRIT_MAX_LEVEL,
  WORLD_2_BIOMES,
  formatNumber,
  getBuyTier,
  getCritChance,
  getCritMultiplier,
  getCritUpgradeCost,
  getMasteryUpgradeCost,
  getStageClearRewards,
  getStartTierUpgradeCost,
  getSupplyUpgradeCost,
} from '../game/data';
import { GameSnapshot } from '../game/types';

export type ArmoryTab = 'upgrades' | 'shop' | 'sectors';

interface ArmoryModalProps {
  snapshot: GameSnapshot;
  initialTab?: ArmoryTab;
  onClose: () => void;
  onBuyUpgrade: (kind: 'startTier' | 'mastery' | 'supply' | 'crit') => void;
  onBuyPremiumPack: () => void;
  onBuySpeed3xPack: () => void;
  onJumpToStage: (stage: number) => void;
}

export function ArmoryModal({
  snapshot,
  initialTab = 'upgrades',
  onClose,
  onBuyUpgrade,
  onBuyPremiumPack,
  onBuySpeed3xPack,
  onJumpToStage,
}: ArmoryModalProps) {
  const [tab, setTab] = useState<ArmoryTab>(initialTab);
  const [sectorWorld, setSectorWorld] = useState<1 | 2>(snapshot.world);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  useEffect(() => {
    setSectorWorld(snapshot.world);
  }, [snapshot.world]);
  const u = snapshot.upgrades;
  const premiumGold = Math.max(10000, getStageClearRewards(snapshot.stage).gold * 15);
  const premiumGunTier = Math.max(4, snapshot.highestTierMerged + 3);

  const startCost = getStartTierUpgradeCost(u.startTierLevel);
  const masteryCost = getMasteryUpgradeCost(u.masteryLevel);
  const supplyCost = getSupplyUpgradeCost(u.supplyLevel);
  const critCost = getCritUpgradeCost(u.critLevel);
  const critMaxed = u.critLevel >= CRIT_MAX_LEVEL;

  const upgrades = [
    {
      key: 'mastery' as const,
      title: 'Weapon Mastery',
      level: u.masteryLevel,
      desc: `+15% total damage per level (Current: +${u.masteryLevel * 15}%)`,
      cost: masteryCost,
      currency: 'gold' as const,
      canAfford: snapshot.gold >= masteryCost,
      maxed: false,
      icon: Shield,
      accent: 'text-amber-300',
    },
    {
      key: 'supply' as const,
      title: 'Supply Line Income',
      level: u.supplyLevel,
      desc: `Boosts passive & offline gold (${formatNumber(snapshot.supplyPerSec)}/s)`,
      cost: supplyCost,
      currency: 'gold' as const,
      canAfford: snapshot.gold >= supplyCost,
      maxed: false,
      icon: TrendingUp,
      accent: 'text-emerald-300',
    },
    {
      key: 'startTier' as const,
      title: 'Starting Gun Tier',
      level: u.startTierLevel,
      desc: `Buy Tier ${getBuyTier(u)} directly from shop (Next: Tier ${getBuyTier(u) + 1})`,
      cost: startCost,
      currency: 'gems' as const,
      canAfford: snapshot.gems >= startCost,
      maxed: false,
      icon: Sparkles,
      accent: 'text-sky-300',
    },
    {
      key: 'crit' as const,
      title: 'Critical Calibration',
      level: u.critLevel,
      desc: `+4% crit chance & +25% crit dmg (${Math.round(getCritChance(u) * 100)}% · ${getCritMultiplier(u).toFixed(2)}×)`,
      cost: critCost,
      currency: 'gems' as const,
      canAfford: !critMaxed && snapshot.gems >= critCost,
      maxed: critMaxed,
      icon: Crosshair,
      accent: 'text-violet-300',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05080f]/80"
      role="dialog"
      aria-modal="true"
      aria-label="Armory and Sectors"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-[#0f172a] border border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-slate-100">
              Armory
            </h2>
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setTab('upgrades')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'upgrades'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Upgrades
              </button>
              <button
                type="button"
                onClick={() => setTab('shop')}
                className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  tab === 'shop'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Shop
              </button>
              <button
                type="button"
                onClick={() => setTab('sectors')}
                className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  tab === 'sectors'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Map className="w-3.5 h-3.5" />
                Sectors
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-3 text-xs font-mono-num">
              <span className="flex items-center gap-1 text-amber-300 font-bold">
                <Coins className="w-3.5 h-3.5" />
                {formatNumber(snapshot.gold)}
              </span>
              <span className="flex items-center gap-1 text-violet-300 font-bold">
                <Gem className="w-3.5 h-3.5" />
                {formatNumber(snapshot.gems)}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Close Armory"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto modal-scroll space-y-3">
          {tab === 'upgrades' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {upgrades.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.key}
                    className="flex flex-col justify-between p-4 rounded-xl bg-slate-900/90 border border-slate-800"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <Icon className={`w-4 h-4 ${item.accent}`} />
                          <h3 className="font-display text-lg font-bold text-slate-100 leading-none">
                            {item.title}
                          </h3>
                        </div>
                        <span className="font-mono-num text-xs text-slate-400">
                          Lv.{item.level}
                          {item.key === 'crit' ? `/${CRIT_MAX_LEVEL}` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed mb-4">
                        {item.desc}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!item.canAfford || item.maxed}
                      onClick={() => onBuyUpgrade(item.key)}
                      className={`h-10 rounded-lg px-3 flex items-center justify-between font-semibold text-sm transition-all duration-150 ${
                        item.maxed
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 cursor-default'
                          : item.canAfford
                            ? item.currency === 'gold'
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 active:scale-[0.98]'
                              : 'bg-violet-500 hover:bg-violet-400 text-white active:scale-[0.98]'
                            : 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed'
                      }`}
                    >
                      <span className="font-display font-bold tracking-wide text-base">
                        {item.maxed ? 'Maxed' : 'Upgrade'}
                      </span>
                      {!item.maxed && (
                        <span className="font-mono-num text-xs font-bold flex items-center gap-1">
                          {item.currency === 'gold' ? (
                            <Coins className="w-3.5 h-3.5" />
                          ) : (
                            <Gem className="w-3.5 h-3.5" />
                          )}
                          {formatNumber(item.cost)}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : tab === 'shop' ? (
            <div className="space-y-4">
              {/* Featured $19.99 Premium Shop Slot */}
              <div className="rounded-xl bg-gradient-to-br from-amber-500/12 via-slate-900 to-violet-500/12 border border-amber-500/60 p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-lg bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
                      <Crown className="w-6 h-6 text-amber-300" />
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-amber-300 mb-0.5">
                        Premium Bundle · One-Time Unlock
                      </div>
                      <h3 className="font-display text-2xl font-extrabold tracking-wide text-slate-100 leading-none">
                        Commander&apos;s Vault Pack
                      </h3>
                      <p className="text-xs text-slate-300 mt-1">
                        Instant power spike with permanent damage doubling and a high-tier weapon.
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-xl font-bold text-amber-300">
                      $19.99
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg bg-[#090d16]/75 border border-slate-800 p-2.5">
                    <div className="font-mono-num text-sm font-bold text-violet-300">+500</div>
                    <div className="text-[11px] text-slate-400">Gems</div>
                  </div>
                  <div className="rounded-lg bg-[#090d16]/75 border border-slate-800 p-2.5">
                    <div className="font-mono-num text-sm font-bold text-amber-300">
                      +{formatNumber(premiumGold)}
                    </div>
                    <div className="text-[11px] text-slate-400">Gold Crate</div>
                  </div>
                  <div className="rounded-lg bg-[#090d16]/75 border border-slate-800 p-2.5">
                    <div className="font-mono-num text-sm font-bold text-sky-300">
                      Tier {snapshot.premiumPackOwned ? snapshot.highestTierMerged : premiumGunTier}
                    </div>
                    <div className="text-[11px] text-slate-400">Bonus Gun</div>
                  </div>
                  <div className="rounded-lg bg-[#090d16]/75 border border-slate-800 p-2.5">
                    <div className="font-mono-num text-sm font-bold text-emerald-300">2× DMG</div>
                    <div className="text-[11px] text-slate-400">Permanent</div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-400">
                    Demo purchase — no real money is charged.
                  </p>
                  <button
                    type="button"
                    disabled={snapshot.premiumPackOwned}
                    onClick={onBuyPremiumPack}
                    className={`h-11 px-6 rounded-lg font-display text-lg font-extrabold tracking-wide flex items-center justify-center gap-2 transition-all duration-150 whitespace-nowrap ${
                      snapshot.premiumPackOwned
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 cursor-default'
                        : 'bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 shadow-lg shadow-amber-500/20'
                    }`}
                  >
                    {snapshot.premiumPackOwned ? (
                      <>
                        <Check className="w-5 h-5" />
                        Owned
                      </>
                    ) : (
                      <>Buy · $19.99</>
                    )}
                  </button>
                </div>
              </div>

              {/* $4.99 3x Speed Shop Slot */}
              <div className="rounded-xl bg-gradient-to-br from-sky-500/12 via-slate-900 to-cyan-500/10 border border-sky-500/60 p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-lg bg-sky-500/20 border border-sky-400/50 flex items-center justify-center shrink-0">
                      {snapshot.speed3xOwned ? (
                        <Gauge className="w-6 h-6 text-sky-300" />
                      ) : (
                        <Lock className="w-5 h-5 text-sky-300" />
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-sky-300 mb-0.5">
                        Speed Upgrade · Permanent Unlock
                      </div>
                      <h3 className="font-display text-2xl font-extrabold tracking-wide text-slate-100 leading-none">
                        3× Turbo Speed
                      </h3>
                      <p className="text-xs text-slate-300 mt-1">
                        Permanently unlocks the 3× combat speed button to clear waves and bosses three times faster.
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-xl font-bold text-sky-300">
                      $4.99
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-slate-400">
                    Demo purchase — no real money is charged.
                  </p>
                  <button
                    type="button"
                    disabled={snapshot.speed3xOwned}
                    onClick={onBuySpeed3xPack}
                    className={`h-11 px-6 rounded-lg font-display text-lg font-extrabold tracking-wide flex items-center justify-center gap-2 transition-all duration-150 whitespace-nowrap ${
                      snapshot.speed3xOwned
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 cursor-default'
                        : 'bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 shadow-lg shadow-sky-500/20'
                    }`}
                  >
                    {snapshot.speed3xOwned ? (
                      <>
                        <Check className="w-5 h-5" />
                        Owned
                      </>
                    ) : (
                      <>Buy · $4.99</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* World 1 / World 2 Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSectorWorld(1)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      sectorWorld === 1
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    World 1 · 1–100
                  </button>
                  <button
                    type="button"
                    onClick={() => setSectorWorld(2)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      sectorWorld === 2
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {!snapshot.world2Unlocked && <Lock className="w-3 h-3" />}
                    World 2 · 1–100
                  </button>
                </div>

                {sectorWorld === 2 && !snapshot.world2Unlocked && (
                  <span className="text-[11px] text-amber-300/90 font-medium">
                    Clear World 1 Stage 100 to unlock
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {(sectorWorld === 1 ? BIOMES : WORLD_2_BIOMES).map((biome) => {
                  const unlocked = snapshot.maxStageReached >= biome.stageStart;
                  const currentInBiome =
                    snapshot.stage >= biome.stageStart && snapshot.stage <= biome.stageEnd;
                  const targetStage = Math.min(biome.stageStart, snapshot.maxStageReached);
                  const bossStage = biome.stageEnd;
                  const bossUnlocked = snapshot.maxStageReached >= bossStage;
                  const localStart = sectorWorld === 2 ? biome.stageStart - 100 : biome.stageStart;
                  const localEnd = sectorWorld === 2 ? biome.stageEnd - 100 : biome.stageEnd;

                  return (
                    <div
                      key={`${sectorWorld}-${biome.id}`}
                      className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-lg border ${
                        currentInBiome
                          ? 'bg-slate-800/80 border-sky-500/60'
                          : unlocked
                            ? 'bg-slate-900/90 border-slate-800'
                            : 'bg-slate-950/60 border-slate-800/50 opacity-55'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-3 h-8 rounded-sm shrink-0"
                          style={{ backgroundColor: biome.accentColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-display text-lg font-bold text-slate-100 leading-none">
                              {biome.id}. {biome.name}
                            </span>
                            <span className="font-mono-num text-[11px] text-slate-400">
                              Stages {localStart}–{localEnd}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            Boss: <span className="text-rose-300 font-semibold">{biome.bossName}</span> · {biome.signature}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            onJumpToStage(targetStage);
                            onClose();
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                            unlocked
                              ? 'bg-slate-700 hover:bg-slate-600 text-slate-100'
                              : 'bg-slate-900 text-slate-600 cursor-not-allowed'
                          }`}
                        >
                          {unlocked ? `Go S${localStart}` : 'Locked'}
                        </button>
                        <button
                          type="button"
                          disabled={!bossUnlocked}
                          onClick={() => {
                            onJumpToStage(bossStage);
                            onClose();
                          }}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                            bossUnlocked
                              ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40'
                              : 'bg-slate-900 text-slate-600 cursor-not-allowed'
                          }`}
                        >
                          Boss
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
