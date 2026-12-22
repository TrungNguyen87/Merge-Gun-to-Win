/** The pages next to the fight: upgrades, gun collection, heroes, sector map and shop. */
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, Lock } from 'lucide-react';
import { CLASSES, CLASS_CARD } from '../game/combat';
import { BIOMES, MAX_CAMPAIGN_STAGE, WORLD_2_BIOMES, formatNumber, getGunStats, getStageClearRewards } from '../game/data';
import { FIRST_SQUAD, HEROES, RECRUITS, rosterOf } from '../game/squad';
import type { BiomeDef, GameSnapshot, UpgradeKind, VillainClass } from '../game/types';
import { STYLE_HINT, STYLE_LABEL, WEAPONS } from '../game/weapons';
import { Bag, Coin, Gem, Mask, Overdrive, Pistol, Sectors, Upgrade } from './icons';
import { Upgrades } from './Upgrades';
import { Chip, Sheet, Thumb, vars } from './ui';

export type BookTab = 'upgrades' | 'arsenal' | 'heroes' | 'sectors' | 'shop';

export const TABS: Array<{ id: BookTab; label: string; Icon: typeof Bag }> = [
  { id: 'upgrades', label: 'Upgrades', Icon: Upgrade },
  { id: 'heroes', label: 'Heroes', Icon: Mask },
  { id: 'arsenal', label: 'Arsenal', Icon: Pistol },
  { id: 'sectors', label: 'Sectors', Icon: Sectors },
  { id: 'shop', label: 'Shop', Icon: Bag },
];

interface BookProps {
  snapshot: GameSnapshot;
  tab: BookTab;
  onTab: (tab: BookTab) => void;
  onClose: () => void;
  onBuyUpgrade: (kind: UpgradeKind) => boolean;
  onBuyPremiumPack: () => void;
  onBuySpeed3xPack: () => void;
  onJumpToStage: (stage: number) => void;
  onToggleAuto: () => void;
  onSwapHeroes: (a: number, b: number) => boolean;
  onSeeBench: () => void;
}

export function Book(props: BookProps) {
  const { snapshot: s, tab, onTab, onClose } = props;
  return (
    <Sheet
      title={TABS.find((t) => t.id === tab)!.label}
      onClose={onClose}
      className="book"
      aside={
        <>
          <Chip icon={<Coin className="size-5" />} label="Gold" className="hidden sm:inline-flex">
            {formatNumber(s.gold)}
          </Chip>
          <Chip icon={<Gem className="size-5" />} label="Gems">
            {formatNumber(s.gems)}
          </Chip>
        </>
      }
    >
      <nav className="tabs" aria-label="Pages">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => onTab(id)}>
            <Icon className="size-6" />
            {label}
          </button>
        ))}
      </nav>
      <div className="page">
        {tab === 'upgrades' && <Upgrades snapshot={s} onBuy={props.onBuyUpgrade} className="is-list" />}
        {tab === 'arsenal' && <Arsenal best={s.highestTierMerged} />}
        {tab === 'heroes' && <Heroes {...props} />}
        {tab === 'sectors' && <SectorMap {...props} />}
        {tab === 'shop' && <Shop {...props} />}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- arsenal

function Arsenal({ best }: { best: number }) {
  const [open, setOpen] = useState(best);
  const count = Math.max(WEAPONS.length, Math.ceil(best / 5) * 5);
  const found = open <= best;
  const gun = getGunStats(open);
  return (
    <div className="flex flex-col gap-3">
      <div className="showcase dots" style={vars({ '--dots': gun.color, '--dots-h': '100%', '--c': gun.color })}>
        <Thumb spec={{ kind: 'gun', tier: open }} alt={gun.name} hidden={!found} className="h-24 w-40 shrink-0 sm:h-36 sm:w-56" />
        <div className="min-w-0">
          <h3 className="font-comic text-[26px] leading-none sm:text-[32px]">{found ? gun.name : `Tier ${open}`}</h3>
          {found ? (
            <>
              <p className="mt-1 text-[15px] leading-snug">{gun.blurb}</p>
              <p className="mt-2 font-label text-[17px] font-bold leading-tight">
                {STYLE_LABEL[gun.style]}: {STYLE_HINT[gun.style].toLowerCase()}
                <br />
                {formatNumber(gun.dps)} base damage per second
              </p>
            </>
          ) : (
            <p className="mt-1 text-[15px] leading-snug">Merge two tier {open - 1} guns to find out.</p>
          )}
        </div>
      </div>
      <div className="arsenal">
        {Array.from({ length: count }, (_, i) => i + 1).map((tier) => (
          <button key={tier} type="button" className="slot" aria-pressed={tier === open} aria-label={tier <= best ? `Tier ${tier}: ${getGunStats(tier).name}` : `Tier ${tier}, not found yet`} onClick={() => setOpen(tier)}>
            <span className="card" data-open={tier === open || undefined} style={vars({ '--c': tier <= best ? getGunStats(tier).color : '#cbb98f' })}>
              <Thumb spec={{ kind: 'gun', tier }} hidden={tier > best} />
              <b className="inked">{tier}</b>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- heroes

const PLACE = ['best', 'second', 'third', 'fourth', 'fifth'];

/** Who fights, who waits on the bench, and which villains are wanted. */
function Heroes({ snapshot: s, onSwapHeroes, onSeeBench }: BookProps) {
  const [open, setOpen] = useState(s.benchNews ? RECRUITS[s.joined - 1].hero : s.squad[0]);
  const [moving, setMoving] = useState(false);
  useEffect(onSeeBench, []);

  const roster = rosterOf(s.joined);
  const isHere = (id: number) => {
    const at = s.squad.indexOf(id);
    return at >= 0 ? at < s.recruits : roster.includes(id);
  };
  const fights = (id: number) => s.squad.indexOf(id) >= 0;
  const bench = [...FIRST_SQUAD, ...RECRUITS.map((r) => r.hero)].filter((id) => !fights(id));
  const hero = HEROES[open];
  const at = s.squad.indexOf(open);
  const here = isHere(open);
  const gun = s.grid[s.activeSlotIndices[at] ?? -1];
  const canTrade = (id: number) => id !== open && isHere(id) && (at >= 0 || fights(id));
  const choose = (id: number) => {
    if (moving && canTrade(id)) onSwapHeroes(open, id);
    else setOpen(id);
    setMoving(false);
  };
  const tile = (id: number, place?: number) => {
    const known = isHere(id);
    const from = RECRUITS.find((r) => r.hero === id)?.stage;
    return (
      <button key={id} type="button" className="mate" style={vars({ '--c': known ? HEROES[id].color : '#cbb98f' })} aria-pressed={id === open} data-pick={(moving && canTrade(id)) || undefined} onClick={() => choose(id)}>
        <span className="mate-art dots">
          <Thumb spec={{ kind: 'hero', index: id, tier: HEROES[id].prop }} hidden={!known} />
        </span>
        {place !== undefined && <b>{place + 1}</b>}
        <span className="mate-name">{known ? HEROES[id].name : place !== undefined ? `${place + 1} guns` : `Boss ${from}`}</span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="showcase is-hero dots" style={vars({ '--dots': here ? hero.color : '#cbb98f', '--dots-h': '100%', '--c': here ? hero.color : '#cbb98f' })}>
        <Thumb spec={{ kind: 'hero', index: open, tier: hero.prop }} alt={here ? hero.name : ''} hidden={!here} className="h-36 w-28 shrink-0 sm:h-44 sm:w-44" />
        <div className="min-w-0">
          <h3 className="font-comic text-[26px] leading-none sm:text-[32px]">{here ? hero.name : 'Who is that?'}</h3>
          {here ? (
            <>
              <p className="mt-1 text-[15px] leading-snug">“{hero.line}”</p>
              <p className="mt-2 font-label text-[17px] font-bold leading-tight">
                {hero.perk}: {hero.effect}
                <br />
                {at < 0 ? 'Waiting on the bench' : gun ? `Carries your ${PLACE[at]} gun, tier ${gun.tier}` : 'Waiting for a gun'}
              </p>
              <button type="button" className={`btn mt-2 h-11 px-4 text-[18px] ${moving ? '' : 'btn-yellow'}`} aria-pressed={moving} onClick={() => setMoving(!moving)}>
                {moving ? 'Never mind' : at < 0 ? 'Send in' : 'Change place'}
              </button>
            </>
          ) : (
            <p className="mt-1 text-[15px] leading-snug">{at >= 0 ? `Joins when you carry ${at + 1} guns.` : `Joins after the stage ${RECRUITS.find((r) => r.hero === open)?.stage} boss.`}</p>
          )}
        </div>
      </div>
      <p className="mate-hint" role="status">
        {moving ? `Who trades places with ${hero.name}?` : 'The first in line carries your best gun.'}
      </p>
      <h3 className="page-title">Your squad</h3>
      <div className="crew">{s.squad.map((id, i) => tile(id, i))}</div>
      <h3 className="page-title">On the bench</h3>
      <div className="crew">{bench.map((id) => tile(id))}</div>
      <h3 className="page-title">Wanted</h3>
      <ul className="wanted">
        {(Object.keys(CLASSES) as VillainClass[]).map((cls) => {
          const met = s.metVillains.includes(cls);
          return (
            <li key={cls} className="member" style={vars({ '--c': met ? s.biome.accentColor : '#cbb98f' })}>
              <div className="member-art dots">
                <Thumb spec={{ kind: 'villain', sector: s.biome.stageStart, cls }} alt={met ? CLASS_CARD[cls].name : ''} hidden={!met} />
              </div>
              <div className="flex flex-col gap-1 p-2">
                <h4 className="font-comic text-[22px] leading-none tracking-wide">{met ? CLASS_CARD[cls].name : 'Unknown'}</h4>
                <p className="font-label text-[16px] font-semibold leading-tight">{met ? CLASS_CARD[cls].tip : `Shows up from stage ${CLASSES[cls].from}.`}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- sectors

/** Boss names are stored in capitals for the lettering; running text wants them calmer. */
const title = (name: string) => name.toLowerCase().replace(/(^|[\s-])\w/g, (c) => c.toUpperCase());

function SectorMap({ snapshot: s, onJumpToStage, onClose, onToggleAuto }: BookProps) {
  const [world, setWorld] = useState<1 | 2>(s.world);
  const go = (stage: number) => {
    onJumpToStage(stage);
    onClose();
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {([1, 2] as const).map((w) => (
          <button key={w} type="button" className={`btn h-10 px-4 text-xl ${world === w ? 'btn-yellow' : ''}`} aria-pressed={world === w} onClick={() => setWorld(w)}>
            {w === 2 && !s.world2Unlocked && <Lock className="size-4" strokeWidth={3} />}
            World {w}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 font-label text-[16px] font-bold">
          <input type="checkbox" className="check" checked={s.autoAdvance} onChange={onToggleAuto} />
          Advance by itself
        </label>
      </div>
      {world === 2 && !s.world2Unlocked && <p className="text-[15px]">Clear stage {MAX_CAMPAIGN_STAGE} to open World 2.</p>}
      <ol className="sectors">
        {(world === 1 ? BIOMES : WORLD_2_BIOMES).map((b) => (
          <SectorCard key={b.stageStart} b={b} s={s} onGo={go} />
        ))}
      </ol>
    </div>
  );
}

function SectorCard({ b, s, onGo }: { b: BiomeDef; s: GameSnapshot; onGo: (stage: number) => void }) {
  const open = s.maxStageReached >= b.stageStart;
  const met = s.maxStageReached >= b.stageEnd;
  const beaten = s.maxStageReached > b.stageEnd;
  const here = s.stage >= b.stageStart && s.stage <= b.stageEnd;
  const offset = b.stageStart > MAX_CAMPAIGN_STAGE ? MAX_CAMPAIGN_STAGE : 0;
  return (
    <li className="sector" data-open={open || undefined} data-here={here || undefined} style={vars({ '--c': open ? b.accentColor : '#cbb98f' })}>
      <div className="sector-art">
        <Thumb spec={{ kind: 'boss', sector: b.stageStart }} alt={b.bossName} hidden={!met} className="h-full w-full" />
        {beaten && <span className="stamp">K.O.</span>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 p-2">
        <div>
          <h3 className="truncate font-comic text-[19px] leading-none tracking-wide">{open ? b.name : 'Unknown sector'}</h3>
          <p className="truncate font-label text-[14px] font-semibold leading-tight">
            Stages {b.stageStart - offset}–{b.stageEnd - offset}
            {met && `, ${title(b.bossName)}`}
          </p>
        </div>
        <div className="flex gap-1.5">
          <button type="button" className="btn btn-yellow h-8 flex-1 text-[17px]" disabled={!open} onClick={() => onGo(b.stageStart)}>
            {open ? `Stage ${b.stageStart - offset}` : <Lock className="size-4" strokeWidth={3} aria-label="Locked" />}
          </button>
          <button type="button" className="btn btn-red h-8 flex-1 text-[17px]" disabled={!met} onClick={() => onGo(b.stageEnd)}>
            Boss
          </button>
        </div>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- shop

function Shop({ snapshot: s, onBuyPremiumPack, onBuySpeed3xPack }: BookProps) {
  const gold = Math.max(10000, getStageClearRewards(s.stage).gold * 15);
  const tier = s.premiumPackOwned ? s.highestTierMerged : Math.max(4, s.highestTierMerged + 3);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ShopItem name="Commander's Vault" price="$19.99" owned={s.premiumPackOwned} color="#ffc928" onBuy={onBuyPremiumPack} art={<Thumb spec={{ kind: 'gun', tier }} alt="" className="h-28 w-44 sm:h-48 sm:w-72" />}>
        <li>2× damage, for good</li>
        <li>A tier {tier} gun right away</li>
        <li>500 gems</li>
        <li>{formatNumber(gold)} gold</li>
      </ShopItem>
      <ShopItem name="3× speed" price="$4.99" owned={s.speed3xOwned} color="#5fd0f5" onBuy={onBuySpeed3xPack} art={<Overdrive className="size-24 sm:size-40" />}>
        <li>Unlocks the 3× speed button</li>
        <li>Works on waves and bosses</li>
        <li>Yours for good</li>
      </ShopItem>
      <p className="text-[15px] sm:col-span-2">Demo purchase — no real money is charged.</p>
    </div>
  );
}

function ShopItem({ name, price, owned, color, art, children, onBuy }: { name: string; price: string; owned: boolean; color: string; art: ReactNode; children: ReactNode; onBuy: () => void }) {
  return (
    <article className="flex flex-col border-[3px] border-ink bg-white/60">
      <div className="dots grid h-32 place-items-center sm:h-56 overflow-hidden border-b-[3px] border-ink" style={{ ...vars({ '--dots': color, '--dots-h': '100%' }), background: `color-mix(in srgb, ${color} 35%, #fffaf0)` }}>
        {art}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <h3 className="font-comic text-[24px] leading-none tracking-wide">{name}</h3>
        <ul className="mb-1 list-disc pl-5 text-[15px] leading-snug">{children}</ul>
        <button type="button" className={`btn mt-auto h-11 text-[21px] ${owned ? '' : 'btn-yellow'}`} disabled={owned} onClick={onBuy}>
          {owned ? (
            <>
              <Check className="size-5" strokeWidth={3.4} /> Owned
            </>
          ) : (
            `Buy for ${price}`
          )}
        </button>
      </div>
    </article>
  );
}
