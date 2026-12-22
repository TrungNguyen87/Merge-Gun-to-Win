import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coins,
  FastForward,
  Gem,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  ShoppingBag,
  Skull,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ArmoryModal, ArmoryTab } from './components/ArmoryModal';
import { MergeGrid } from './components/MergeGrid';
import { RebirthModal } from './components/RebirthModal';
import { TitleScreen } from './components/TitleScreen';
import { formatDuration, formatNumber, MAX_CAMPAIGN_STAGE } from './game/data';
import { GameEngine } from './game/engine';
import { GameSnapshot, MergeBurstEvent, OfflineEarningsInfo } from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [mergeBursts, setMergeBursts] = useState<MergeBurstEvent[]>([]);
  const [showArmory, setShowArmory] = useState(false);
  const [showRebirth, setShowRebirth] = useState(false);
  const [armoryTab, setArmoryTab] = useState<ArmoryTab>('upgrades');
  const [offlineModal, setOfflineModal] = useState<OfflineEarningsInfo | null>(null);
  const [hasSavedRun, setHasSavedRun] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Initialize decoupled engine once
  useEffect(() => {
    const engine = new GameEngine(
      (snap) => setSnapshot(snap),
      (burst) => setMergeBursts((prev) => [...prev.slice(-19), burst])
    );
    engineRef.current = engine;
    setSnapshot(engine.getSnapshot());
    setHasSavedRun(engine.hasSavedRun());
    setOfflineModal(engine.getPendingOffline());

    const canvas = canvasRef.current;
    if (canvas) engine.attachCanvas(canvas);

    const handleResize = () => engine.resize();
    const handleVisibility = () => {
      if (document.hidden) engine.persist();
    };
    const handlePageHide = () => engine.persist();

    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      engine.persist();
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      engine.detachCanvas();
    };
  }, []);

  // Re-measure canvas whenever layout changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const raf = requestAnimationFrame(() => engine.resize());
    return () => cancelAnimationFrame(raf);
  }, [snapshot?.phase]);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame(false);
  }, []);

  const handleNewRun = useCallback(() => {
    engineRef.current?.startGame(true);
    setOfflineModal(null);
    setHasSavedRun(false);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || !snapshot) return;
      if (e.repeat) return;

      if (snapshot.phase === 'TITLE') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (showRebirth) {
          setShowRebirth(false);
        } else if (showArmory) {
          setShowArmory(false);
        } else if (snapshot.phase === 'PAUSED') {
          setConfirmReset(false);
          engine.resume();
        } else if (snapshot.phase === 'PLAYING') {
          engine.pause();
        }
        return;
      }

      if (snapshot.phase !== 'PLAYING' || showArmory || showRebirth || offlineModal) return;

      if (e.code === 'Space' || e.code === 'KeyB') {
        e.preventDefault();
        engine.buyGun();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        engine.mergeAll();
      } else if (e.code === 'KeyA') {
        e.preventDefault();
        engine.toggleAutoAdvance();
      } else if (e.code === 'KeyU') {
        e.preventDefault();
        setShowArmory(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snapshot, showArmory, showRebirth, offlineModal, handleStart]);

  const engine = engineRef.current;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#090d16] text-slate-100 flex flex-col lg:flex-row">
      {/* LEFT / TOP: Live Combat Arena */}
      <div className="relative flex-1 min-h-[44dvh] lg:min-h-0 lg:h-full overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (snapshot?.phase === 'PLAYING') {
              engine?.handleCanvasTap(e.clientX, e.clientY);
            }
          }}
          className={`block w-full h-full ${snapshot?.phase === 'PLAYING' ? 'cursor-crosshair' : 'cursor-default'}`}
        />

        {/* Minimal Perimeter HUD overlay (pointer-events-none wrapper) */}
        {snapshot && snapshot.phase !== 'TITLE' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 p-2.5 sm:p-3.5 flex flex-col gap-2 z-10">
            {/* Top Status Strip */}
            <div className="flex items-start justify-between gap-2">
              {/* Left: Gold, Gems, DPS */}
              <div className="pointer-events-auto flex flex-wrap items-center gap-x-3.5 gap-y-1 bg-[#090d16]/82 border border-slate-700/70 rounded-lg px-3 py-1.5">
                <span className="flex items-center gap-1.5 font-mono-num text-sm font-bold text-amber-300" title="Gold">
                  <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                  {formatNumber(snapshot.gold)}
                </span>
                <span className="flex items-center gap-1.5 font-mono-num text-sm font-bold text-violet-300" title="Gems">
                  <Gem className="w-4 h-4 text-violet-400 shrink-0" />
                  {formatNumber(snapshot.gems)}
                </span>
                <span className="hidden sm:flex items-center gap-1 font-mono-num text-xs font-semibold text-rose-300" title="Squad DPS">
                  <Zap className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  {formatNumber(snapshot.totalDps)}/s
                </span>
              </div>

              {/* Center: Stage / Biome Readout */}
              <div className="flex flex-col items-center bg-[#090d16]/82 border border-slate-700/70 rounded-lg px-3.5 py-1 min-w-[128px]">
                <div className="flex items-baseline gap-1.5">
                  {(snapshot.world === 2 || snapshot.world2Unlocked) && (
                    <span
                      className={`font-mono-num text-[11px] font-bold leading-none ${
                        snapshot.world === 2 ? 'text-amber-300' : 'text-sky-300'
                      }`}
                    >
                      W{snapshot.world}
                    </span>
                  )}
                  <span className="font-display text-lg font-extrabold tracking-wide text-slate-100 leading-none">
                    Stage {snapshot.localStage}
                  </span>
                  <span className="font-mono-num text-[11px] text-slate-400 leading-none">
                    {snapshot.isBossStage ? 'BOSS' : `W${snapshot.wave}/${snapshot.totalWaves}`}
                  </span>
                </div>
                <span
                  className="text-[10.5px] font-medium leading-tight mt-0.5 truncate max-w-[160px]"
                  style={{ color: snapshot.biome.accentColor }}
                >
                  {snapshot.biome.name}
                </span>
              </div>

              {/* Right: Utility Controls */}
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowRebirth(true)}
                  className={`h-9 px-2.5 rounded-lg border font-display text-sm font-bold tracking-wide flex items-center gap-1 transition-colors whitespace-nowrap ${
                    snapshot.rebirthUnlocked
                      ? 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/60 text-cyan-200'
                      : 'bg-[#090d16]/82 hover:bg-slate-800 border-slate-700/70 text-slate-400'
                  }`}
                  title={
                    snapshot.rebirthUnlocked
                      ? `Open Rebirth #${snapshot.rebirthCount + 1}`
                      : `Rebirth #${snapshot.rebirthCount + 1} unlocks at Stage ${snapshot.nextRebirthStage}`
                  }
                >
                  {snapshot.rebirthUnlocked ? (
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="hidden md:inline">Rebirth</span>
                  {!snapshot.rebirthUnlocked && (
                    <span className="font-mono-num text-[10px] text-slate-400">
                      S{snapshot.nextRebirthStage}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setArmoryTab('shop');
                    setShowArmory(true);
                  }}
                  className="h-9 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/55 text-amber-200 font-display text-sm font-bold tracking-wide flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  title="Open Shop ($19.99 Premium Bundle)"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Shop</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setArmoryTab('upgrades');
                    setShowArmory(true);
                  }}
                  className="h-9 px-3 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/50 text-violet-200 font-display text-sm font-bold tracking-wide flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  title="Open Armory Upgrades (U)"
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Armory</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine?.toggleAutoAdvance()}
                  className={`h-9 px-2.5 rounded-lg border text-xs font-display font-bold tracking-wide flex items-center gap-1 transition-colors whitespace-nowrap ${
                    snapshot.autoAdvance
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-[#090d16]/82 border-slate-700/70 text-slate-400 hover:text-slate-200'
                  }`}
                  title="Toggle Auto-Advance (A)"
                >
                  <FastForward className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Auto</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine?.toggleMute()}
                  className="w-9 h-9 rounded-lg bg-[#090d16]/82 hover:bg-slate-800 border border-slate-700/70 flex items-center justify-center text-slate-300 transition-colors"
                  aria-label={snapshot.muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {snapshot.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => engine?.pause()}
                  className="w-9 h-9 rounded-lg bg-[#090d16]/82 hover:bg-slate-800 border border-slate-700/70 flex items-center justify-center text-slate-300 transition-colors"
                  aria-label="Pause game"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Dedicated Boss HP Bar & 35s Enrage Timer */}
            {snapshot.isBossStage && snapshot.bossName && (
              <div className="mx-auto w-full max-w-md bg-[#090d16]/88 border border-rose-500/60 rounded-lg px-3 py-1.5">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-display text-sm font-extrabold tracking-wider text-rose-300 flex items-center gap-1.5 truncate">
                    <Skull className="w-4 h-4 text-rose-400 shrink-0" />
                    {snapshot.bossName}
                  </span>
                  <span
                    className={`font-mono-num text-xs font-bold flex items-center gap-1 ${
                      snapshot.bossTimer <= 10 ? 'text-rose-400' : 'text-amber-300'
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5" />
                    {snapshot.bossTimer.toFixed(1)}s
                  </span>
                </div>
                <div className="relative h-3 w-full rounded bg-slate-900 overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-transform duration-100 origin-left"
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(1, snapshot.bossHp / Math.max(1, snapshot.bossMaxHp)))})`,
                    }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[9.5px] font-bold text-white drop-shadow">
                    {formatNumber(snapshot.bossHp)} / {formatNumber(snapshot.bossMaxHp)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Transient Stage / Unlock Banner */}
        {snapshot?.stageBanner && snapshot.phase === 'PLAYING' && (
          <div
            key={snapshot.stageBanner.id}
            className={`animate-stage-banner pointer-events-none absolute left-1/2 top-[22%] z-20 px-5 py-2 rounded-lg border text-center shadow-2xl ${
              snapshot.stageBanner.tone === 'rose'
                ? 'bg-[#1a0b12]/92 border-rose-500/70 text-rose-200'
                : snapshot.stageBanner.tone === 'amber'
                  ? 'bg-[#1c1408]/92 border-amber-500/70 text-amber-200'
                  : snapshot.stageBanner.tone === 'sky'
                    ? 'bg-[#091827]/92 border-sky-500/70 text-sky-200'
                    : 'bg-[#081c14]/92 border-emerald-500/70 text-emerald-200'
            }`}
          >
            <div className="font-display text-2xl font-extrabold tracking-wide leading-tight">
              {snapshot.stageBanner.title}
            </div>
            <div className="text-[11px] opacity-85 font-medium">{snapshot.stageBanner.subtitle}</div>
          </div>
        )}

        {/* Bottom arena strip: tap hint (left) + 2x / 3x speed buttons (right) */}
        {snapshot?.phase === 'PLAYING' && (
          <>
            <div className="pointer-events-none absolute left-3 bottom-2.5 hidden sm:flex items-center gap-2 text-[11px] text-slate-400/90 font-medium">
              <span>Tap villains for</span>
              <span className="font-mono-num text-amber-300 font-bold">{formatNumber(snapshot.tapDamage)}</span>
              <span>dmg</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono-num text-emerald-300">+{formatNumber(snapshot.supplyPerSec)}G/s</span>
            </div>

            <div className="absolute right-3 bottom-2.5 z-10 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => engine?.setGameSpeed(2)}
                className={`h-8 px-2.5 rounded-lg border font-mono-num text-xs font-bold flex items-center gap-1 transition-all duration-150 whitespace-nowrap ${
                  snapshot.gameSpeed === 2
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20'
                    : 'bg-[#090d16]/85 hover:bg-slate-800 border-slate-700/80 text-slate-200'
                }`}
                title="Toggle 2× Speed"
              >
                <FastForward className="w-3.5 h-3.5 shrink-0" />
                2×
              </button>
              <button
                type="button"
                onClick={() => {
                  if (snapshot.speed3xOwned) {
                    engine?.setGameSpeed(3);
                  } else {
                    setArmoryTab('shop');
                    setShowArmory(true);
                  }
                }}
                className={`h-8 px-2.5 rounded-lg border font-mono-num text-xs font-bold flex items-center gap-1 transition-all duration-150 whitespace-nowrap ${
                  snapshot.gameSpeed === 3
                    ? 'bg-sky-500 text-slate-950 border-sky-400 shadow-lg shadow-sky-500/20'
                    : snapshot.speed3xOwned
                      ? 'bg-[#090d16]/85 hover:bg-slate-800 border-sky-500/60 text-sky-300'
                      : 'bg-[#090d16]/85 hover:bg-slate-800 border-amber-500/60 text-amber-300'
                }`}
                title={snapshot.speed3xOwned ? 'Toggle 3× Speed' : 'Unlock 3× Speed ($4.99)'}
              >
                {snapshot.speed3xOwned ? (
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Lock className="w-3 h-3 shrink-0" />
                )}
                <span>3×</span>
                {!snapshot.speed3xOwned && (
                  <span className="text-[10px] opacity-90">$4.99</span>
                )}
              </button>
            </div>
          </>
        )}
      </div>

      {/* RIGHT / BOTTOM: 5x4 Tactical Merge Grid */}
      {snapshot && snapshot.phase !== 'TITLE' && (
        <aside className="w-full lg:w-[400px] xl:w-[430px] h-[56dvh] lg:h-full shrink-0">
          <MergeGrid
            grid={snapshot.grid}
            activeSlotIndices={snapshot.activeSlotIndices}
            buyTier={snapshot.buyTier}
            buyCost={snapshot.buyCost}
            gold={snapshot.gold}
            gridFull={snapshot.gridFull}
            hasMergeablePair={snapshot.hasMergeablePair}
            mergeBursts={mergeBursts}
            onBuy={() => engine?.buyGun()}
            onMergeAll={() => engine?.mergeAll()}
            onMoveOrMerge={(from, to) => engine?.moveOrMerge(from, to)}
            onSell={(idx) => engine?.sellSlot(idx)}
          />
        </aside>
      )}

      {/* Title Screen overlay sitting over live animated arena */}
      {snapshot && snapshot.phase === 'TITLE' && (
        <TitleScreen
          hasSavedRun={hasSavedRun}
          savedStage={snapshot.stage}
          highestTier={snapshot.highestTierMerged}
          onPlay={handleStart}
          onNewRun={handleNewRun}
        />
      )}

      {/* Rebirth Prestige Modal */}
      {showRebirth && snapshot && (
        <RebirthModal
          snapshot={snapshot}
          onClose={() => setShowRebirth(false)}
          onRebirth={() => {
            engine?.performRebirth();
            setShowRebirth(false);
          }}
        />
      )}

      {/* Armory, Shop & Sectors Modal */}
      {showArmory && snapshot && (
        <ArmoryModal
          snapshot={snapshot}
          initialTab={armoryTab}
          onClose={() => setShowArmory(false)}
          onBuyUpgrade={(kind) => engine?.buyUpgrade(kind)}
          onBuyPremiumPack={() => engine?.buyPremiumPack()}
          onBuySpeed3xPack={() => engine?.buySpeed3xPack()}
          onJumpToStage={(stage) => engine?.jumpToStage(stage)}
        />
      )}

      {/* Offline Supply Line Earnings Modal */}
      {offlineModal && snapshot?.phase === 'PLAYING' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05080f]/80"
          role="dialog"
          aria-modal="true"
          aria-label="Offline Supply Earnings"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#0f172a] border border-amber-500/60 p-6 text-center shadow-2xl">
            <Coins className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-slate-100 mb-1">
              Supply Line Haul
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Away for <span className="font-mono-num text-slate-200">{formatDuration(offlineModal.elapsedSeconds)}</span> at{' '}
              <span className="font-mono-num text-emerald-300">{formatNumber(offlineModal.supplyPerSec)}/s</span>
            </p>
            <div className="font-mono-num text-3xl font-bold text-amber-300 mb-5">
              +{formatNumber(offlineModal.goldEarned)} Gold
            </div>
            <button
              type="button"
              onClick={() => {
                engine?.claimOfflineEarnings();
                setOfflineModal(null);
              }}
              className="w-full h-11 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xl font-extrabold tracking-wide transition-colors"
            >
              Claim Gold
            </button>
          </div>
        </div>
      )}

      {/* Pause / Settings Modal */}
      {snapshot?.phase === 'PAUSED' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05080f]/82"
          role="dialog"
          aria-modal="true"
          aria-label="Paused"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#0f172a] border border-slate-700 p-6 shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-wide text-slate-100 text-center mb-4">
              Paused
            </h2>
            <div className="grid grid-cols-2 gap-2.5 text-center mb-5">
              <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                <div className="text-[10.5px] text-slate-400">Best Stage</div>
                <div className="font-mono-num text-lg font-bold text-sky-300">{snapshot.maxStageReached}</div>
              </div>
              <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                <div className="text-[10.5px] text-slate-400">Highest Tier</div>
                <div className="font-mono-num text-lg font-bold text-amber-300">T{snapshot.highestTierMerged}</div>
              </div>
              <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                <div className="text-[10.5px] text-slate-400">Villains KO</div>
                <div className="font-mono-num text-lg font-bold text-rose-300">{formatNumber(snapshot.totalKills)}</div>
              </div>
              <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                <div className="text-[10.5px] text-slate-400">Merges</div>
                <div className="font-mono-num text-lg font-bold text-emerald-300">{formatNumber(snapshot.totalMerges)}</div>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  engine?.resume();
                }}
                className="w-full h-11 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xl font-extrabold tracking-wide flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                Resume
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 font-display text-base font-bold tracking-wide flex items-center justify-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset Progress
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReset(false);
                      engine?.resetAllProgress();
                    }}
                    className="flex-1 h-10 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-display text-base font-bold tracking-wide transition-colors"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-4 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* World 1 / World 2 Victory Modal */}
      {snapshot?.phase === 'VICTORY' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05080f]/86"
          role="dialog"
          aria-modal="true"
          aria-label={snapshot.victoryMilestone === 'world1' ? 'World 2 Unlocked' : 'World 2 Cleared'}
        >
          <div className="w-full max-w-md rounded-xl bg-[#0f172a] border border-amber-500/70 p-7 text-center shadow-2xl">
            <Trophy className="w-12 h-12 text-amber-400 mx-auto mb-3" />
            <h2 className="font-display text-4xl font-extrabold tracking-wide text-amber-300 leading-none mb-1">
              {snapshot.victoryMilestone === 'world1' ? 'World 2 Unlocked!' : 'World 2 Cleared!'}
            </h2>
            <p className="text-sm text-slate-300 mb-5">
              {snapshot.victoryMilestone === 'world1'
                ? `You defeated the Supreme Overlord and cleared all ${MAX_CAMPAIGN_STAGE} stages. Enter World 2 for 100 new stages, new villains, and bigger Gem rewards.`
                : 'You defeated the Omega Architect and conquered all 200 campaign stages across both worlds.'}
            </p>
            <div className="grid grid-cols-3 gap-2 mb-6">
              <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">Best Gun</div>
                <div className="font-mono-num text-base font-bold text-sky-300">T{snapshot.highestTierMerged}</div>
              </div>
              <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">Villains KO</div>
                <div className="font-mono-num text-base font-bold text-rose-300">{formatNumber(snapshot.totalKills)}</div>
              </div>
              <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">Merges</div>
                <div className="font-mono-num text-base font-bold text-emerald-300">{formatNumber(snapshot.totalMerges)}</div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              {snapshot.victoryMilestone === 'world1' ? (
                <button
                  type="button"
                  onClick={() => engine?.enterWorld2()}
                  className="flex-1 h-11 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-extrabold tracking-wide transition-colors"
                >
                  Enter World 2
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engine?.continueEndless()}
                  className="flex-1 h-11 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-extrabold tracking-wide transition-colors"
                >
                  Continue Endless
                </button>
              )}
              <button
                type="button"
                onClick={() => engine?.replayCampaignFromStage1()}
                className="flex-1 h-11 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-display text-lg font-bold tracking-wide transition-colors"
              >
                Replay World 1
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
