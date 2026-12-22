import { Lock, RefreshCw, X } from 'lucide-react';
import {
  MAX_CAMPAIGN_STAGE,
  formatNumber,
  getNextRebirthStage,
  getRebirthDamageMultiplier,
  getRebirthGemReward,
  getRebirthGoldMultiplier,
  getWorldAndLocalStage,
} from '../game/data';
import { GameSnapshot } from '../game/types';

interface RebirthModalProps {
  snapshot: GameSnapshot;
  onClose: () => void;
  onRebirth: () => void;
}

export function RebirthModal({ snapshot, onClose, onRebirth }: RebirthModalProps) {
  const unlocked = snapshot.rebirthUnlocked;
  const nextRebirthNumber = snapshot.rebirthCount + 1;
  const targetStage = snapshot.nextRebirthStage;
  const followingStage = getNextRebirthStage(nextRebirthNumber);
  const currentDmg = getRebirthDamageMultiplier(snapshot.rebirthCount);
  const nextDmg = getRebirthDamageMultiplier(nextRebirthNumber);
  const currentGold = getRebirthGoldMultiplier(snapshot.rebirthCount);
  const nextGold = getRebirthGoldMultiplier(nextRebirthNumber);
  const gemReward = getRebirthGemReward(snapshot.maxStageReached);
  const progress = Math.min(1, snapshot.maxStageReached / targetStage);
  const targetInfo = getWorldAndLocalStage(targetStage);
  const targetLabel =
    targetStage > MAX_CAMPAIGN_STAGE && targetStage <= 200
      ? `Stage ${targetStage} (W2 · Stage ${targetInfo.localStage})`
      : `Stage ${targetStage}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05080f]/82"
      role="dialog"
      aria-modal="true"
      aria-label="Rebirth"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl bg-[#0f172a] border border-cyan-500/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2">
            {unlocked ? (
              <RefreshCw className="w-5 h-5 text-cyan-300" />
            ) : (
              <Lock className="w-5 h-5 text-slate-400" />
            )}
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-slate-100">
              Rebirth
            </h2>
            {snapshot.rebirthCount > 0 && (
              <span className="font-mono-num text-xs font-bold text-cyan-300">
                · #{snapshot.rebirthCount}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close Rebirth"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!unlocked ? (
            <div className="text-center space-y-3 py-2">
              <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6 text-slate-400" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-slate-100">
                  Rebirth #{nextRebirthNumber} Unlocks at Stage {targetStage}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Reach {targetLabel} to unlock Rebirth #{nextRebirthNumber} for permanent Damage &amp; Gold multipliers plus bonus Gems. Each rebirth requires +50 more stages.
                </p>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs font-mono-num text-slate-400">
                  <span>Progress</span>
                  <span className="text-cyan-300 font-bold">
                    Stage {Math.min(snapshot.maxStageReached, targetStage)} / {targetStage}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded bg-slate-900 border border-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-sky-400 transition-transform duration-200 origin-left"
                    style={{ transform: `scaleX(${progress})` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-display text-base font-bold tracking-wide transition-colors"
              >
                Keep Fighting
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Damage</div>
                  <div className="font-mono-num text-sm font-bold text-rose-300">
                    {currentDmg.toFixed(1)}× → {nextDmg.toFixed(1)}×
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Gold</div>
                  <div className="font-mono-num text-sm font-bold text-amber-300">
                    {currentGold.toFixed(2).replace(/\.00$/, '')}× → {nextGold.toFixed(2).replace(/\.00$/, '')}×
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Bonus Gems</div>
                  <div className="font-mono-num text-sm font-bold text-violet-300">
                    +{formatNumber(gemReward)}
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 text-xs space-y-1.5">
                <div className="text-slate-300">
                  <span className="text-rose-300 font-semibold">Resets:</span> Stage back to 1, Gold, gun grid, and Gold Armory upgrades.
                </div>
                <div className="text-slate-300">
                  <span className="text-emerald-300 font-semibold">Keeps:</span> Rebirth multipliers, Gems, Gem upgrades, World 2 unlock, and Shop packs.
                </div>
                <div className="text-slate-400">
                  <span className="text-cyan-300 font-semibold">Next Rebirth:</span> Unlocks at Stage {followingStage}.
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={onRebirth}
                  className="flex-1 h-11 rounded-lg bg-cyan-500 hover:bg-cyan-400 active:scale-[0.98] text-slate-950 font-display text-xl font-extrabold tracking-wide flex items-center justify-center gap-2 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" strokeWidth={2.5} />
                  Rebirth #{nextRebirthNumber}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 h-11 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
