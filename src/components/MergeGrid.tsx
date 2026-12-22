import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { formatNumber, getGunStats, getSellValue } from '../game/data';
import type { GunItem, MergeBurstEvent } from '../game/types';
import { HEROES } from '../game/squad';
import { Coin } from './icons';
import { Burst, Thumb, useHold, vars } from './ui';

interface MergeGridProps {
  grid: Array<GunItem | null>;
  activeSlotIndices: number[];
  /** hero ids in line-up order */
  squad: number[];
  buyTier: number;
  buyCost: number;
  gold: number;
  gridFull: boolean;
  hasMergeablePair: boolean;
  mergeBursts: MergeBurstEvent[];
  onBuy: () => boolean;
  onMergeAll: () => void;
  onMoveOrMerge: (from: number, to: number) => void;
  onSell: (index: number) => void;
}

interface Drag {
  from: number;
  tier: number;
  over: number | null;
  trash: boolean;
}

/** Face of a gun card: picture, tier and, for the five in use, the hero who carries it. */
function CardFace({ tier, hero }: { tier: number; hero?: number }) {
  const stats = getGunStats(tier);
  return (
    <span className="card" style={vars({ '--c': stats.color })}>
      <Thumb spec={{ kind: 'gun', tier }} />
      {hero !== undefined && <em style={vars({ '--hero': HEROES[hero].color })}>{HEROES[hero].name}</em>}
      <b className="inked">{tier}</b>
    </span>
  );
}

export const MergeGrid = memo(function MergeGrid(props: MergeGridProps) {
  const { grid, activeSlotIndices, squad, buyTier, buyCost, gold, gridFull, hasMergeablePair, mergeBursts } = props;
  const [picked, setPicked] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [restless, setRestless] = useState(false);
  const slots = useRef<Array<HTMLButtonElement | null>>([]);
  const trash = useRef<HTMLButtonElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; from: number; tier: number; x: number; y: number; w: number; h: number; moved: boolean } | null>(null);

  const layout = grid.map((g) => g?.tier ?? 0).join();

  useEffect(() => {
    if (picked !== null && !grid[picked]) setPicked(null);
  }, [layout]);

  // After a few quiet seconds, the best available pair starts to fidget.
  useEffect(() => {
    setRestless(false);
    if (!hasMergeablePair || drag || picked !== null) return;
    const t = window.setTimeout(() => setRestless(true), 2600);
    return () => window.clearTimeout(t);
  }, [layout, hasMergeablePair, drag, picked]);

  const pair = useMemo(() => {
    const seen = new Map<number, number>();
    let best: [number, number] | null = null;
    let top = 0;
    grid.forEach((g, i) => {
      if (!g) return;
      const other = seen.get(g.tier);
      if (other !== undefined && g.tier > top) {
        top = g.tier;
        best = [other, i];
      }
      seen.set(g.tier, i);
    });
    return best as [number, number] | null;
  }, [layout]);

  const spotAt = (x: number, y: number) => {
    const inside = (el: Element | null) => {
      const r = el?.getBoundingClientRect();
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const over = slots.current.findIndex(inside);
    return { over: over < 0 ? null : over, trash: inside(trash.current) };
  };

  const moveGhost = (x: number, y: number) => {
    const p = press.current;
    if (p && ghost.current) ghost.current.style.transform = `translate(${x - p.w * 0.58}px, ${y - p.h * 0.72}px)`;
  };

  const onDown = (e: React.PointerEvent, index: number) => {
    const gun = grid[index];
    if (!gun || press.current || e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    press.current = { id: e.pointerId, from: index, tier: gun.tier, x: e.clientX, y: e.clientY, w: box.width, h: box.height, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 7) return;
    p.moved = true;
    const spot = spotAt(e.clientX, e.clientY);
    if (!drag || drag.over !== spot.over || drag.trash !== spot.trash) {
      setPicked(null);
      setDrag({ from: p.from, tier: p.tier, ...spot });
    }
    moveGhost(e.clientX, e.clientY);
  };

  const onUp = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    press.current = null;
    setDrag(null);
    if (e.type === 'pointercancel') return;
    if (p.moved) {
      const spot = spotAt(e.clientX, e.clientY);
      if (spot.trash) props.onSell(p.from);
      else if (spot.over !== null && spot.over !== p.from) props.onMoveOrMerge(p.from, spot.over);
    } else choose(p.from);
  };

  /** Tap or keyboard: first press picks a gun up, the second one puts it down. */
  const choose = (index: number) => {
    if (picked === null) {
      if (grid[index]) setPicked(index);
    } else {
      if (picked !== index) props.onMoveOrMerge(picked, index);
      setPicked(null);
    }
  };

  const held = drag ? drag.tier : picked !== null ? grid[picked]?.tier : undefined;
  const from = drag ? drag.from : picked;
  const buy = useHold(props.onBuy);
  const canBuy = gold >= buyCost && !gridFull;

  return (
    <>
      <section aria-label="Gun rack" className="board dots">
        {grid.map((gun, i) => {
          const hero = squad[activeSlotIndices.indexOf(i)] as number | undefined;
          const match = held !== undefined && i !== from && gun?.tier === held;
          const hint = restless && !!pair?.includes(i);
          const burst = mergeBursts.find((b) => b.slotIndex === i);
          const state = [
            'slot',
            drag?.over === i && i !== from && 'is-over',
            picked === i && 'is-picked',
            drag?.from === i && 'is-lifted',
            match && 'is-match',
            held !== undefined && !match && i !== from && gun && 'is-faded',
            hint && 'is-hint',
          ];
          return (
            <button
              key={i}
              ref={(el) => {
                slots.current[i] = el;
              }}
              type="button"
              className={state.filter(Boolean).join(' ')}
              aria-label={gun ? `Tier ${gun.tier} ${getGunStats(gun.tier).name}${hero !== undefined ? `, carried by ${HEROES[hero].name}` : ''}` : `Empty slot ${i + 1}`}
              aria-pressed={picked === i}
              onPointerDown={(e) => onDown(e, i)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onClick={(e) => {
                if (e.detail === 0 || !gun) choose(i);
              }}
            >
              {gun && (
                <span key={gun.id} className="is-fresh-wrap">
                  <CardFace tier={gun.tier} hero={hero} />
                </span>
              )}
              {burst && (
                <span key={burst.id} className="flash">
                  <Burst fill={burst.color} />
                  <span className="inked">Tier {burst.tier}!</span>
                </span>
              )}
            </button>
          );
        })}
      </section>

      <div className="flex shrink-0 gap-2">
        <button type="button" className="btn btn-yellow buy" aria-disabled={!canBuy} data-off={!canBuy || undefined} {...buy} title="Buy a gun (Space). Hold to keep buying.">
          {!gridFull && gold < buyCost && <i className="fill" style={{ transform: `scaleX(${Math.min(1, gold / buyCost)})` }} />}
          <Thumb spec={{ kind: 'gun', tier: buyTier }} className="relative" />
          <span className="relative text-left leading-none">
            {gridFull ? 'Full' : 'Buy'}
            <small>{gridFull ? 'Merge first' : `Tier ${buyTier}`}</small>
          </span>
          <span className="price relative ml-auto">
            <Coin className="size-5" />
            {formatNumber(buyCost)}
          </span>
        </button>
        <button type="button" className="btn btn-green merge" onClick={props.onMergeAll} disabled={!hasMergeablePair} title="Merge every matching pair (M)">
          Merge all
        </button>
        <button
          ref={trash}
          type="button"
          className={`btn sell ${held !== undefined ? 'btn-red' : ''} ${drag?.trash ? 'scale-110' : ''}`}
          onClick={() => {
            if (picked === null) return;
            props.onSell(picked);
            setPicked(null);
          }}
          aria-label={held !== undefined ? `Sell for ${formatNumber(getSellValue(held))} gold` : 'Sell: pick a gun first'}
          title="Drop a gun here to sell it"
        >
          <Trash2 className="size-5" strokeWidth={2.8} />
          <small>{held !== undefined ? `+${formatNumber(getSellValue(held))}` : 'Sell'}</small>
        </button>
      </div>

      {drag && (
        <div
          className="ghost"
          ref={(el) => {
            ghost.current = el;
            const p = press.current;
            if (el && p && !el.style.transform) moveGhost(p.x, p.y);
          }}
          style={{ width: press.current?.w, height: press.current?.h }}
        >
          <CardFace tier={drag.tier} />
        </div>
      )}
    </>
  );
}, sameGrid);

/** Gold changes ten times a second; the rack only cares when it changes something visible. */
function sameGrid(a: MergeGridProps, b: MergeGridProps) {
  return (
    a.buyCost === b.buyCost &&
    a.buyTier === b.buyTier &&
    a.gridFull === b.gridFull &&
    a.hasMergeablePair === b.hasMergeablePair &&
    a.mergeBursts === b.mergeBursts &&
    a.gold >= a.buyCost === b.gold >= b.buyCost &&
    (b.gold >= b.buyCost || Math.round((a.gold / a.buyCost) * 40) === Math.round((b.gold / b.buyCost) * 40)) &&
    a.activeSlotIndices.join() === b.activeSlotIndices.join() &&
    a.squad.join() === b.squad.join() &&
    a.grid.every((g, i) => g?.id === b.grid[i]?.id)
  );
}
