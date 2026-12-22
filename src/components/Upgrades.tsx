import type { ReactNode } from 'react';
import {
  CRIT_MAX_LEVEL,
  formatNumber,
  getCritChance,
  getCritMultiplier,
  getCritUpgradeCost,
  getFortifyBlock,
  getFortifyUpgradeCost,
  getMasteryUpgradeCost,
  getStartTierUpgradeCost,
  getSupplyUpgradeCost,
} from '../game/data';
import type { GameSnapshot, UpgradeKind } from '../game/types';
import { Barricade, Bullet, Coin, Crosshair, Gem, Supply, Tag } from './icons';
import { useHold } from './ui';

interface Offer {
  kind: UpgradeKind;
  name: string;
  /** for the small tiles */
  short: string;
  icon: ReactNode;
  level: number;
  /** what the next level does */
  effect: string;
  cost: number;
  pay: 'gold' | 'gems';
  maxed?: boolean;
}

export function getOffers(s: GameSnapshot): Offer[] {
  const u = s.upgrades;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  // Late barricade levels add less than a percent each.
  const block = (level: number) => `${(getFortifyBlock(level) * 100).toFixed(level > 9 ? 1 : 0)}%`;
  const crit = { ...u, critLevel: u.critLevel + 1 };
  const maxed = u.critLevel >= CRIT_MAX_LEVEL;
  const chance = [getCritChance(u), getCritChance(crit)].map(pct);
  const power = [getCritMultiplier(u), getCritMultiplier(crit)].map((n) => `${n.toFixed(2).replace(/0$/, '')}×`);
  return [
    { kind: 'mastery', name: 'Weapon mastery', short: 'Damage', icon: <Bullet className="upgrade-icon" />, level: u.masteryLevel, effect: `Damage +${u.masteryLevel * 15}% → +${(u.masteryLevel + 1) * 15}%`, cost: getMasteryUpgradeCost(u.masteryLevel), pay: 'gold' },
    { kind: 'supply', name: 'Supply line', short: 'Supply', icon: <Supply className="upgrade-icon" />, level: u.supplyLevel, effect: `More gold per second, now ${formatNumber(s.supplyPerSec)}`, cost: getSupplyUpgradeCost(u.supplyLevel), pay: 'gold' },
    { kind: 'fortify', name: 'Barricade', short: 'Barricade', icon: <Barricade className="upgrade-icon" />, level: u.fortifyLevel, effect: `Blocks ${block(u.fortifyLevel)} → ${block(u.fortifyLevel + 1)} of hits`, cost: getFortifyUpgradeCost(u.fortifyLevel), pay: 'gold' },
    {
      kind: 'crit',
      name: 'Critical hits',
      short: 'Crits',
      icon: <Crosshair className="upgrade-icon" />,
      level: u.critLevel,
      effect: maxed ? `${chance[0]} chance, ${power[0]} damage` : chance[0] === chance[1] ? `Crit damage ${power[0]} → ${power[1]}` : `Chance ${chance[0]} → ${chance[1]}, stronger crits`,
      cost: getCritUpgradeCost(u.critLevel),
      pay: 'gems',
      maxed,
    },
    { kind: 'startTier', name: 'Better stock', short: 'Stock', icon: <Tag className="upgrade-icon" />, level: u.startTierLevel, effect: `Shop sells tier ${u.startTierLevel + 2} or better. Halves the price climb`, cost: getStartTierUpgradeCost(u.startTierLevel), pay: 'gems' },
  ];
}

export const canAfford = (s: GameSnapshot, o: Offer) => !o.maxed && s[o.pay] >= o.cost;

function Row({ s, offer, onBuy }: { s: GameSnapshot; offer: Offer; onBuy: (kind: UpgradeKind) => boolean }) {
  const ok = canAfford(s, offer);
  const hold = useHold(() => onBuy(offer.kind));
  return (
    <button type="button" className={`btn upgrade ${ok ? (offer.pay === 'gold' ? 'btn-yellow' : 'btn-violet') : ''}`} data-off={!ok || undefined} aria-disabled={!ok} title={`${offer.name}: ${offer.effect}`} {...hold}>
      {!ok && !offer.maxed && <i className="fill" style={{ transform: `scaleX(${Math.min(1, s[offer.pay] / offer.cost)})` }} />}
      {offer.icon}
      <span className="upgrade-text">
        <strong>
          {offer.name} <small>Lv {offer.level}</small>
        </strong>
        <span>{offer.effect}</span>
      </span>
      <span className="upgrade-short">{offer.short}</span>
      <span className="price">
        {offer.maxed ? (
          'Max'
        ) : (
          <>
            {offer.pay === 'gold' ? <Coin className="size-[18px]" /> : <Gem className="size-[18px]" />}
            {formatNumber(offer.cost)}
          </>
        )}
      </span>
    </button>
  );
}

export function Upgrades({ snapshot, onBuy, className = '' }: { snapshot: GameSnapshot; onBuy: (kind: UpgradeKind) => boolean; className?: string }) {
  return (
    <div className={`upgrades ${className}`}>
      {getOffers(snapshot).map((o) => (
        <Row key={o.kind} s={snapshot} offer={o} onBuy={onBuy} />
      ))}
    </div>
  );
}
