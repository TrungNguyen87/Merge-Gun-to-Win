import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, Merge, Plus, Trash2 } from 'lucide-react';
import { GRID_COLS, formatNumber, getGunStats, getSellValue } from '../game/data';
import { GunItem, MergeBurstEvent } from '../game/types';
import { WeaponSvg } from './WeaponSvg';

interface MergeGridProps {
  grid: Array<GunItem | null>;
  activeSlotIndices: number[];
  buyTier: number;
  buyCost: number;
  gold: number;
  gridFull: boolean;
  hasMergeablePair: boolean;
  mergeBursts: MergeBurstEvent[];
  onBuy: () => void;
  onMergeAll: () => void;
  onMoveOrMerge: (fromIdx: number, toIdx: number) => void;
  onSell: (index: number) => void;
}

const SPARK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315, 22, 112, 202, 292];

export function MergeGrid({
  grid,
  activeSlotIndices,
  buyTier,
  buyCost,
  gold,
  gridFull,
  hasMergeablePair,
  mergeBursts,
  onBuy,
  onMergeAll,
  onMoveOrMerge,
  onSell,
}: MergeGridProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [dragState, setDragState] = useState<{
    fromIdx: number;
    tier: number;
    x: number;
    y: number;
    hoverIdx: number | null;
    overTrash: boolean;
    moved: boolean;
  } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; fromIdx: number } | null>(null);
  const trashRef = useRef<HTMLButtonElement | null>(null);
  const slotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeBursts, setActiveBursts] = useState<MergeBurstEvent[]>([]);

  const seenBurstIdsRef = useRef<Set<number>>(new Set());

  // Clear selection if slot becomes empty
  useEffect(() => {
    if (selectedIdx !== null && !grid[selectedIdx]) {
      setSelectedIdx(null);
    }
  }, [grid, selectedIdx]);

  // Show spark burst overlay for every new merge event (including simultaneous Merge All bursts)
  useEffect(() => {
    const fresh = mergeBursts.filter((b) => !seenBurstIdsRef.current.has(b.id));
    if (fresh.length === 0) return;
    fresh.forEach((b) => seenBurstIdsRef.current.add(b.id));
    const freshIds = new Set(fresh.map((b) => b.id));
    setActiveBursts((prev) => [...prev, ...fresh]);
    window.setTimeout(() => {
      setActiveBursts((prev) => prev.filter((b) => !freshIds.has(b.id)));
      fresh.forEach((b) => seenBurstIdsRef.current.delete(b.id));
    }, 450);
  }, [mergeBursts]);

  // Compute mergeable pairs for subtle emerald pulse hint
  const mergeHintIndices = useMemo(() => {
    const counts = new Map<number, number[]>();
    grid.forEach((gun, idx) => {
      if (!gun) return;
      const list = counts.get(gun.tier) || [];
      list.push(idx);
      counts.set(gun.tier, list);
    });
    const set = new Set<number>();
    counts.forEach((indices) => {
      if (indices.length >= 2) {
        indices.forEach((i) => set.add(i));
      }
    });
    return set;
  }, [grid]);

  const activeSet = useMemo(() => new Set(activeSlotIndices), [activeSlotIndices]);

  const findDropTarget = (clientX: number, clientY: number): { hoverIdx: number | null; overTrash: boolean } => {
    if (trashRef.current) {
      const tr = trashRef.current.getBoundingClientRect();
      if (clientX >= tr.left && clientX <= tr.right && clientY >= tr.top && clientY <= tr.bottom) {
        return { hoverIdx: null, overTrash: true };
      }
    }
    for (let i = 0; i < slotRefs.current.length; i++) {
      const el = slotRefs.current[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return { hoverIdx: i, overTrash: false };
      }
    }
    return { hoverIdx: null, overTrash: false };
  };

  useEffect(() => {
    if (!dragState) return;
    const handleMove = (e: PointerEvent) => {
      const start = dragStartRef.current;
      const moved = start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8 : true;
      const { hoverIdx, overTrash } = findDropTarget(e.clientX, e.clientY);
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              x: e.clientX,
              y: e.clientY,
              hoverIdx,
              overTrash,
              moved: prev.moved || moved,
            }
          : null
      );
    };

    const handleUp = (e: PointerEvent) => {
      const { hoverIdx, overTrash } = findDropTarget(e.clientX, e.clientY);
      const current = dragState;
      const start = dragStartRef.current;
      const didMove = current.moved || (start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8 : false);

      if (didMove) {
        if (overTrash) {
          onSell(current.fromIdx);
          setSelectedIdx(null);
        } else if (hoverIdx !== null && hoverIdx !== current.fromIdx) {
          onMoveOrMerge(current.fromIdx, hoverIdx);
          setSelectedIdx(null);
        }
      } else {
        // Handle crisp tap-to-select & tap-to-merge
        const tapped = current.fromIdx;
        if (selectedIdx === null) {
          setSelectedIdx(tapped);
        } else if (selectedIdx === tapped) {
          setSelectedIdx(null);
        } else {
          onMoveOrMerge(selectedIdx, tapped);
          setSelectedIdx(null);
        }
      }
      dragStartRef.current = null;
      setDragState(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragState, onMoveOrMerge, onSell, selectedIdx]);

  const handleEmptySlotClick = (idx: number) => {
    if (selectedIdx !== null && grid[selectedIdx]) {
      onMoveOrMerge(selectedIdx, idx);
      setSelectedIdx(null);
    }
  };

  const handleTrashClick = () => {
    if (selectedIdx !== null && grid[selectedIdx]) {
      onSell(selectedIdx);
      setSelectedIdx(null);
    }
  };

  const canBuy = gold >= buyCost && !gridFull;
  const selectedGun = selectedIdx !== null ? grid[selectedIdx] : null;
  const selectedStats = selectedGun ? getGunStats(selectedGun.tier) : null;
  const selectedSellVal = selectedGun ? getSellValue(selectedGun.tier, buyCost, buyTier) : 0;

  return (
    <section
      aria-label="Tactical Merge Grid"
      className="flex flex-col h-full bg-[#0e1525] border-t lg:border-t-0 lg:border-l border-slate-800/90 p-3 sm:p-4 select-none"
    >
      {/* Grid Header */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-baseline gap-2">
          <h2 className="font-display text-lg font-bold tracking-wide text-slate-100 leading-none">
            Armory Grid
          </h2>
          <span className="text-[11px] font-medium text-slate-400">
            5 × 4 · Top 5 Fire
          </span>
        </div>
        {selectedStats ? (
          <div className="text-[11px] text-amber-300 font-medium truncate max-w-[170px]">
            T{selectedStats.tier} {selectedStats.name}
          </div>
        ) : (
          <span className="text-[11px] font-mono-num text-slate-400">
            {grid.filter(Boolean).length}/20
          </span>
        )}
      </div>

      {/* 5 x 4 Merge Grid */}
      <div
        className="grid gap-1.5 sm:gap-2 flex-1 min-h-0"
        style={{ gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))` }}
      >
        {grid.map((gun, idx) => {
          const isActive = activeSet.has(idx);
          const isSelected = selectedIdx === idx;
          const isDraggingSource = dragState?.moved && dragState.fromIdx === idx;
          const isHovered = dragState?.moved && dragState.hoverIdx === idx;
          const isMatchTarget = Boolean(
            gun &&
              ((dragState?.moved && dragState.fromIdx !== idx && dragState.tier === gun.tier) ||
                (selectedGun && selectedIdx !== idx && selectedGun.tier === gun.tier))
          );
          const showIdleHint = !selectedGun && !dragState?.moved && gun && mergeHintIndices.has(idx);
          const stats = gun ? getGunStats(gun.tier) : null;
          const burst = activeBursts.find((b) => b.slotIndex === idx);

          return (
            <button
              key={idx}
              type="button"
              ref={(el) => {
                slotRefs.current[idx] = el;
              }}
              onPointerDown={(e) => {
                if (!gun) return;
                e.preventDefault();
                dragStartRef.current = { x: e.clientX, y: e.clientY, fromIdx: idx };
                setDragState({
                  fromIdx: idx,
                  tier: gun.tier,
                  x: e.clientX,
                  y: e.clientY,
                  hoverIdx: idx,
                  overTrash: false,
                  moved: false,
                });
              }}
              onClick={() => {
                if (!gun) handleEmptySlotClick(idx);
              }}
              aria-label={gun && stats ? `Slot ${idx + 1}: Tier ${gun.tier} ${stats.name}` : `Empty slot ${idx + 1}`}
              className={`relative rounded-lg border transition-transform duration-150 flex items-center justify-center overflow-visible min-h-[54px] sm:min-h-[62px] ${
                !gun
                  ? isHovered
                    ? 'bg-sky-500/15 border-sky-400 border-dashed'
                    : 'bg-[#090d16]/75 border-slate-800/80 hover:border-slate-700'
                  : isSelected
                    ? 'bg-amber-500/15 border-amber-400 scale-[1.03]'
                    : isHovered && isMatchTarget
                      ? 'bg-emerald-500/25 border-emerald-400 scale-[1.05]'
                      : isHovered
                        ? 'bg-sky-500/15 border-sky-400'
                        : isMatchTarget
                          ? 'bg-emerald-500/12 border-emerald-400/85'
                          : isActive
                            ? 'bg-slate-900/95 border-sky-500/55'
                            : 'bg-slate-900/80 border-slate-700/80 hover:border-slate-600'
              } ${showIdleHint ? 'slot-merge-hint' : ''}`}
            >
              {/* Subtle corner slot index */}
              {!gun && <span className="text-[10px] font-mono-num text-slate-700">{idx + 1}</span>}

              {gun && stats && (
                <div
                  className={`relative w-full h-full flex flex-col items-center justify-center p-1 transition-opacity duration-150 ${
                    isDraggingSource ? 'opacity-25' : 'opacity-100'
                  } ${gun.mergedAt && Date.now() - gun.mergedAt < 280 ? 'animate-merge-pop' : ''}`}
                >
                  {/* Top row: FIRE indicator for active squad */}
                  {isActive && (
                    <span className="absolute top-0.5 left-1 px-1 py-0 rounded bg-sky-500/20 text-sky-300 text-[8.5px] font-display font-bold tracking-wider leading-tight">
                      FIRE
                    </span>
                  )}

                  {/* Weapon Tier badge */}
                  <span
                    className="absolute top-0.5 right-1 font-mono-num text-[10px] font-bold leading-tight"
                    style={{ color: stats.accent }}
                  >
                    T{gun.tier}
                  </span>

                  {/* SVG Weapon Illustration */}
                  <div className="w-[92%] h-[68%] mt-2 pointer-events-none">
                    <WeaponSvg tier={gun.tier} />
                  </div>

                  {/* Style micro-label */}
                  <span
                    className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[8.5px] font-medium uppercase tracking-wider opacity-75 pointer-events-none"
                    style={{ color: stats.accent }}
                  >
                    {stats.style}
                  </span>
                </div>
              )}

              {/* Merge Radial Spark Burst */}
              {burst && (
                <div className="pointer-events-none absolute inset-0 z-20 overflow-visible">
                  {SPARK_ANGLES.map((deg, i) => {
                    const rad = (deg * Math.PI) / 180;
                    const dist = i % 2 === 0 ? 36 : 26;
                    const tx = `${Math.cos(rad) * dist}px`;
                    const ty = `${Math.sin(rad) * dist}px`;
                    return (
                      <span
                        key={i}
                        className="animate-spark absolute left-1/2 top-1/2 w-2 h-2 rounded-full"
                        style={
                          {
                            backgroundColor: i % 2 === 0 ? burst.color : '#fef08a',
                            '--tx': tx,
                            '--ty': ty,
                          } as React.CSSProperties
                        }
                      />
                    );
                  })}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Action Bar: Buy Gun, Auto-Merge, Trash/Sell */}
      <div className="mt-3 grid grid-cols-12 gap-2">
        <button
          type="button"
          onClick={onBuy}
          disabled={!canBuy}
          className={`col-span-6 h-12 rounded-lg px-3 flex items-center justify-between gap-2 font-semibold transition-all duration-150 ${
            canBuy
              ? 'bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 shadow-lg shadow-amber-500/15'
              : 'bg-slate-800/80 text-slate-500 cursor-not-allowed border border-slate-700/60'
          }`}
        >
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="w-4 h-4 shrink-0" strokeWidth={2.6} />
            <span className="font-display text-base font-bold tracking-wide">
              {gridFull ? 'Grid Full' : `Buy T${buyTier}`}
            </span>
          </span>
          <span
            key={buyCost}
            className="font-mono-num text-xs font-bold flex items-center gap-1 whitespace-nowrap animate-merge-pop"
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            {formatNumber(buyCost)}
          </span>
        </button>

        <button
          type="button"
          onClick={onMergeAll}
          disabled={!hasMergeablePair}
          className={`col-span-4 h-12 rounded-lg px-2 flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap ${
            hasMergeablePair
              ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/50 active:scale-[0.98]'
              : 'bg-slate-800/70 text-slate-500 border border-slate-700/50 cursor-not-allowed'
          }`}
          title="Merge all matching pairs (M)"
        >
          <Merge className="w-4 h-4 shrink-0" />
          <span className="font-display text-sm font-bold tracking-wide">Merge All</span>
        </button>

        <button
          ref={trashRef}
          type="button"
          onClick={handleTrashClick}
          className={`col-span-2 h-12 rounded-lg flex flex-col items-center justify-center transition-all duration-150 border ${
            dragState?.overTrash
              ? 'bg-rose-500/35 border-rose-400 text-rose-100 scale-105'
              : selectedGun
                ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/50 text-rose-300'
                : 'bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-rose-300'
          }`}
          title={selectedGun ? `Sell for ${formatNumber(selectedSellVal)} Gold` : 'Drag or tap weapon to sell'}
          aria-label="Sell weapon slot"
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          {selectedGun && (
            <span className="font-mono-num text-[9px] leading-none mt-0.5">
              +{formatNumber(selectedSellVal)}
            </span>
          )}
        </button>
      </div>

      {/* Floating Drag Ghost */}
      {dragState?.moved && (
        <div
          className="fixed z-50 pointer-events-none w-16 h-12 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]"
          style={{ left: dragState.x, top: dragState.y }}
        >
          <WeaponSvg tier={dragState.tier} />
          <span
            className="absolute -top-2 right-0 font-mono-num text-[11px] font-bold px-1 rounded bg-[#090d16]/90"
            style={{ color: getGunStats(dragState.tier).accent }}
          >
            T{dragState.tier}
          </span>
        </div>
      )}
    </section>
  );
}
