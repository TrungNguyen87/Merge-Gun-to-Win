/** Pages that stop the show: pause, rebirth, victory and the haul from while you were away. */
import { useState } from 'react';
import type { ReactNode } from 'react';
import { FORMATION } from '../game/combat';
import { formatDuration, formatNumber, getNextRebirthStage, getRebirthDamageMultiplier, getRebirthGemReward, getRebirthGoldMultiplier } from '../game/data';
import type { GameEngine } from '../game/engine';
import { HEROES } from '../game/squad';
import { countStars, readStars } from '../game/storage';
import type { GameSnapshot, OfflineEarningsInfo } from '../game/types';
import { LAST_LEVEL, WORLDS, WORLD_SIZE, getBiomeForStage } from '../game/worlds';
import { getLevel } from '../levels/campaign';
import { Goals, LevelStory, LevelStrip, calm } from './Atlas';
import { Coin, Gem, Supply } from './icons';
import { Sheet, Thumb, vars } from './ui';

const times = (n: number) => `${n.toFixed(2).replace(/\.?0+$/, '')}×`;

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-[2.5px] border-ink bg-white/60 px-2 py-1.5 text-center">
      <div className="font-comic text-[24px] leading-none">{children}</div>
      <div className="font-label text-[14px] font-semibold leading-tight">{label}</div>
    </div>
  );
}

// ---------------------------------------------------------------- pause

const KEYS: Array<[string, string]> = [
  ['A D', 'Move the squad'],
  ['1 2 3', 'Special moves'],
  ['Space', 'Buy a gun'],
  ['M', 'Merge all'],
  ['U', 'Upgrades'],
  ['H', 'Heroes'],
  ['T', 'Auto-advance'],
];

export function PauseSheet({ snapshot: s, engine }: { snapshot: GameSnapshot; engine: GameEngine }) {
  const [asking, setAsking] = useState(false);
  const level = getLevel(s.stage);
  return (
    <Sheet title="Paused" onClose={() => engine.resume()}>
      <div className="flex flex-col gap-3 overflow-y-auto p-4">
        <button type="button" className="btn btn-yellow h-12 shrink-0 text-[24px]" onClick={() => engine.resume()} data-first>
          Back to the fight
        </button>
        <section className="level is-framed" aria-label={`Level ${s.stage}`} style={vars({ '--c': s.biome.accentColor })}>
          <LevelStrip level={level} />
          <h3>
            {s.stage}. {level.name}
          </h3>
          <LevelStory level={level} />
          <Goals level={s.stage} bits={readStars(s.stars, s.stage)} />
        </section>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Best level">{s.bestStage}</Stat>
          <Stat label="Best gun">Tier {s.highestTierMerged}</Stat>
          <Stat label="Best combo">{s.bestCombo}</Stat>
          <Stat label="Villains beaten">{formatNumber(s.totalKills)}</Stat>
          <Stat label="Bosses beaten">{s.bossesBeaten}</Stat>
          <Stat label="Merges">{formatNumber(s.totalMerges)}</Stat>
        </div>
        <div className="flex flex-col gap-2 font-label text-[17px] font-bold">
          <Toggle on={!s.muted} onChange={() => engine.toggleMute()}>
            Sound
          </Toggle>
          <Toggle on={s.music} onChange={() => engine.toggleMusic()} disabled={s.muted}>
            Music
          </Toggle>
          <Toggle on={s.autoAdvance} onChange={() => engine.toggleAutoAdvance()}>
            Advance to the next level by itself
          </Toggle>
        </div>
        <dl className="keys">
          {KEYS.map(([key, what]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        {asking ? (
          <div className="flex flex-col gap-2 border-t-[3px] border-ink pt-3">
            <p className="text-[15px] font-semibold">Erase everything? Levels, stars, guns, gems and rebirths are gone for good.</p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-red h-10 flex-1 text-lg" onClick={() => engine.resetAllProgress()}>
                Erase it all
              </button>
              <button type="button" className="btn h-10 flex-1 text-lg" onClick={() => setAsking(false)}>
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="self-start text-[15px] font-semibold underline underline-offset-2" onClick={() => setAsking(true)}>
            Erase progress
          </button>
        )}
      </div>
    </Sheet>
  );
}

function Toggle({ on, onChange, disabled, children }: { on: boolean; onChange: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label className={`flex items-center gap-2.5 ${disabled ? 'opacity-50' : ''}`}>
      <input type="checkbox" className="check" checked={on} onChange={onChange} disabled={disabled} />
      {children}
    </label>
  );
}

// ---------------------------------------------------------------- rebirth

export function RebirthSheet({ snapshot: s, onClose, onRebirth }: { snapshot: GameSnapshot; onClose: () => void; onRebirth: () => void }) {
  const next = s.rebirthCount + 1;
  const goal = s.nextRebirthStage;
  const rows: Array<[string, string, string]> = [
    ['Damage', times(getRebirthDamageMultiplier(s.rebirthCount)), times(getRebirthDamageMultiplier(next))],
    ['Gold', times(getRebirthGoldMultiplier(s.rebirthCount)), times(getRebirthGoldMultiplier(next))],
  ];
  return (
    <Sheet title={`Rebirth ${next}`} tone="#b79bff" onClose={onClose}>
      <div className="flex flex-col gap-3 overflow-y-auto p-4">
        <p className="text-[16px] leading-snug">Start again from level 1, permanently stronger.</p>
        <div className="flex flex-col gap-2">
          {rows.map(([name, now, then]) => (
            <div key={name} className="flex items-baseline gap-3 border-b-2 border-ink/20 pb-1">
              <span className="flex-1 font-label text-[18px] font-bold">{name}</span>
              <span className="font-comic text-[22px] text-ink/55">{now}</span>
              <span className="font-comic text-[30px] leading-none">{then}</span>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <span className="flex-1 font-label text-[18px] font-bold">Bonus gems</span>
            <Gem />
            <span className="font-comic text-[30px] leading-none">{formatNumber(getRebirthGemReward(Math.max(goal, s.maxStageReached)))}</span>
          </div>
        </div>
        <div className="text-[15px] leading-snug">
          <p>
            <strong>You keep</strong> gems, gem upgrades, heroes, special moves, stars and shop packs.
          </p>
          <p className="mt-1">
            <strong>You lose</strong> your level, gold, guns and gold upgrades.
          </p>
        </div>
        {s.rebirthUnlocked ? (
          <>
            <button type="button" className="btn btn-violet h-12 text-[24px]" onClick={onRebirth}>
              Rebirth now
            </button>
            <p className="text-[14px]">The one after this opens at level {getNextRebirthStage(next)}.</p>
          </>
        ) : (
          <div>
            <div className="meter h-7">
              <i style={{ transform: `scaleX(${Math.min(1, s.maxStageReached / goal)})`, backgroundColor: '#a47bff' }} />
              <span className="meter-text">
                {s.maxStageReached} / {goal}
              </span>
            </div>
            <p className="mt-2 text-[15px]">Opens when you reach level {goal}.</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- offline earnings

export function OfflineSheet({ info, onClaim }: { info: OfflineEarningsInfo; onClaim: () => void }) {
  return (
    <Sheet title="Meanwhile…" onClose={onClaim} className="max-w-sm">
      <div className="flex flex-col items-center gap-3 p-5 text-center">
        <Supply className="size-20" />
        <p className="text-[16px] leading-snug">
          The supply line kept rolling for {formatDuration(info.elapsedSeconds)}, at {formatNumber(info.supplyPerSec)} gold per second.
        </p>
        <p className="flex items-center gap-2 font-comic text-[44px] leading-none">
          <Coin className="size-10" />
          {formatNumber(info.goldEarned)}
        </p>
        <button type="button" className="btn btn-yellow h-12 w-full text-[24px]" onClick={onClaim} data-first>
          Take the gold
        </button>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- victory

/** The last page of a world. */
export function VictorySheet({ snapshot: s, engine }: { snapshot: GameSnapshot; engine: GameEngine }) {
  const id = s.victoryWorld ?? 1;
  const end = id * WORLD_SIZE;
  const world = WORLDS[id - 1];
  const next = WORLDS[id];
  const boss = calm(getBiomeForStage(end).bossName).replace(/^The /, '');
  return (
    <Sheet title={next ? `${world.name} is safe!` : `All ${LAST_LEVEL.toLocaleString('en')} levels clear!`} className="max-w-lg" tone={world.color}>
      <div className="flex flex-col gap-4 overflow-y-auto p-4">
        <div className="dots flex justify-center overflow-hidden border-[3px] border-ink bg-[#8fe0f7]" style={vars({ '--dots': '#46c3ee', '--dots-h': '100%' })}>
          {FORMATION.map((i) => s.squad[i]).map((id) => (
            <Thumb key={id} spec={{ kind: 'hero', index: id, tier: HEROES[id].prop }} alt={HEROES[id].name} className="-mx-6 h-32 w-28 min-w-0 sm:-mx-3 sm:h-40 sm:w-36" />
          ))}
        </div>
        <p className="text-[16px] leading-snug">
          {next
            ? `The ${boss} is down, and that was level ${end}. Next up is ${next.name}, with a hundred new levels. ${next.blurb}`
            : `The ${boss} is down. Ten worlds, a hundred bosses, and nobody left to fight. Well, almost: the level engine never runs out, so endless mode keeps going from here.`}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Stat label={`Stars in ${world.name}`}>
            {countStars(s.stars, end - WORLD_SIZE + 1, end)}/{WORLD_SIZE * 3}
          </Stat>
          <Stat label="Best gun">Tier {s.highestTierMerged}</Stat>
          <Stat label="Villains beaten">{formatNumber(s.totalKills)}</Stat>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" className="btn btn-yellow h-12 text-[22px] sm:flex-1" onClick={() => engine.enterNextWorld()} data-first>
            {next ? `On to ${next.name}` : 'Keep going'}
          </button>
          <button type="button" className="btn h-12 text-[22px] sm:flex-1" onClick={() => engine.replayCampaignFromStage1()}>
            Back to level 1
          </button>
        </div>
      </div>
    </Sheet>
  );
}
