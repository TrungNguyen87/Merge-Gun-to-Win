/** All thousand levels at a glance: ten worlds, their sectors, and a map of every single level. */
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { CLASS_CARD } from '../game/combat';
import { STAR, WALL_GOAL, getTimeGoal } from '../game/data';
import { countStars, readStars } from '../game/storage';
import type { BiomeDef, GameSnapshot, VillainClass } from '../game/types';
import { LAST_LEVEL, SECTORS, WORLDS, WORLD_SIZE, getBiomeForStage, getWorld, worldStart } from '../game/worlds';
import { TWISTS, getLevel, seedCode } from '../levels/campaign';
import type { Level } from '../levels/campaign';
import { STOP_ROWS } from '../levels/road';
import { KIND_INFO } from '../levels/recipes';
import { MiniMap } from './MiniMap';
import { Skull, Star } from './icons';
import { Stars, Thumb, vars } from './ui';

/** Boss names are stored in capitals for the lettering; running text wants them calmer. */
export const calm = (name: string) => name.toLowerCase().replace(/(^|[\s-])\w/g, (c) => c.toUpperCase());

// ---------------------------------------------------------------- one level

/** The whole road of a level, with a mark where each wave is fought. */
export function LevelStrip({ level, sketch = false }: { level: Level; sketch?: boolean }) {
  const stops = level.boss ? 1 : 3;
  const rows = level.boss ? 36 : 60;
  return (
    <div className="strip" data-boss={level.boss || undefined}>
      <MiniMap level={level.n} across sketch={sketch} />
      {Array.from({ length: stops }, (_, i) => (
        <span key={i} style={{ left: `${((i * STOP_ROWS) / rows) * 100}%` }}>
          <b>{level.boss ? 'Boss' : i + 1}</b>
        </span>
      ))}
    </div>
  );
}

/** What the engine did to make this level, and what it does to the player. */
export function LevelStory({ level }: { level: Level }) {
  const { label, algorithm } = KIND_INFO[level.kind];
  const twist = TWISTS[level.twist];
  return (
    <p className="story">
      {label}, made with {algorithm}.
      {twist.name && (
        <span>
          <b>{twist.name}</b> {twist.blurb}.
        </span>
      )}
    </p>
  );
}

export function Goals({ level, bits }: { level: number; bits: number }) {
  const goals: Array<[number, ReactNode]> = [
    [STAR.done, 'Beat it'],
    [STAR.wall, `Keep ${WALL_GOAL}% wall`],
    [STAR.time, `Under ${getTimeGoal(level)} s`],
  ];
  return (
    <ul className="goals">
      {goals.map(([bit, text]) => (
        <li key={bit} data-won={(bits & bit) > 0 || undefined}>
          <Star className="size-5" />
          {text}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- the book page

interface AtlasProps {
  snapshot: GameSnapshot;
  onPlay: (level: number) => void;
  onToggleAuto: () => void;
}

export function Atlas({ snapshot: s, onPlay, onToggleAuto }: AtlasProps) {
  const here = Math.min(s.stage, LAST_LEVEL);
  const [world, setWorld] = useState(getWorld(here).id);
  const [open, setOpen] = useState(here);
  const page = useRef<HTMLDivElement>(null);
  const select = useCallback((n: number) => setOpen(n), []);
  const { name, blurb, color } = WORLDS[world - 1];
  const from = worldStart(world * WORLD_SIZE);

  // Start where the player is; other worlds start at the top.
  useEffect(() => {
    // One frame later, because the book is only opened after its pages are made.
    const frame = requestAnimationFrame(() => {
      const spot = page.current!.querySelector<HTMLElement>('.sector[data-here]');
      page.current!.scrollTop = spot ? spot.offsetTop - 12 : 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [world]);

  return (
    <>
      <nav className="worlds" aria-label="Worlds">
        {WORLDS.map((w) => (
          <button key={w.id} type="button" style={vars({ '--c': w.color })} aria-pressed={w.id === world} aria-label={`World ${w.id}: ${w.name}`} data-locked={worldStart(w.id * WORLD_SIZE) > s.bestStage || undefined} onClick={() => setWorld(w.id)}>
            {w.id}
            <small>{w.name}</small>
          </button>
        ))}
      </nav>
      <div className="page atlas" ref={page}>
        <header className="world-head dots" style={vars({ '--dots': color, '--dots-h': '100%', '--c': color })}>
          <div>
            <h3>{name}</h3>
            <p>{blurb}</p>
          </div>
          <div className="world-sum">
            <span className="tally">
              <Star className="size-5 is-won" />
              {countStars(s.stars, from, from + WORLD_SIZE - 1)} / {WORLD_SIZE * 3}
            </span>
            <label>
              <input type="checkbox" className="check" checked={s.autoAdvance} onChange={onToggleAuto} />
              Advance by itself
            </label>
          </div>
        </header>
        <ol className="sectors">
          {SECTORS.slice((world - 1) * 10, world * 10).map((def) => (
            <Sector
              key={def.stageStart}
              def={def}
              stars={s.stars.slice(def.stageStart - 1, def.stageEnd)}
              known={within(def, s.bestStage)}
              here={here >= def.stageStart && here <= def.stageEnd ? here : 0}
              open={open >= def.stageStart && open <= def.stageEnd ? open : 0}
              onSelect={select}
            />
          ))}
        </ol>
      </div>
      <LevelCard n={open} s={s} onPlay={onPlay} />
    </>
  );
}

/** How many levels of a sector somebody at level `n` has seen. */
const within = (def: BiomeDef, n: number) => Math.max(0, Math.min(def.stageEnd - def.stageStart + 1, n - def.stageStart + 1));

interface SectorProps {
  def: BiomeDef;
  /** the part of the star record that belongs to this sector */
  stars: string;
  /** how many of its levels have been reached */
  known: number;
  /** the level being played and the one being looked at, if they are in here */
  here: number;
  open: number;
  onSelect: (n: number) => void;
}

const Sector = memo(function Sector({ def, stars, known, here, open, onSelect }: SectorProps) {
  const size = def.stageEnd - def.stageStart + 1;
  const sum = countStars(stars, 1, size);
  const met = known === size;
  return (
    <li className="sector" data-here={here > 0 || undefined} style={vars({ '--c': known ? def.accentColor : '#cbb98f' })}>
      <header>
        <span className="sector-boss">
          <Thumb spec={{ kind: 'boss', sector: def.stageStart }} alt={met ? calm(def.bossName) : ''} hidden={!met} />
        </span>
        <div>
          <h4>{def.name}</h4>
          <p>
            Levels {def.stageStart}–{def.stageEnd}
            {met && `, ${calm(def.bossName)}`}
          </p>
        </div>
        <span className="tally" data-full={sum === size * 3 || undefined}>
          <Star className={`size-5 ${sum ? 'is-won' : ''}`} />
          {sum} / {size * 3}
        </span>
      </header>
      <div className="tiles">
        {Array.from({ length: size }, (_, i) => {
          const n = def.stageStart + i;
          const bits = readStars(stars, i + 1);
          const seen = i < known;
          return (
            <button key={n} type="button" className="tile" aria-pressed={n === open} data-new={!seen || undefined} data-here={n === here || undefined} aria-label={`Level ${n}: ${getLevel(n).name}`} onClick={() => onSelect(n)}>
              <MiniMap level={n} sketch={!seen} />
              <b>{n}</b>
              {i === size - 1 && <Skull className="tile-boss" />}
              <Stars bits={bits} />
            </button>
          );
        })}
      </div>
    </li>
  );
});

function LevelCard({ n, s, onPlay }: { n: number; s: GameSnapshot; onPlay: (n: number) => void }) {
  const level = getLevel(n);
  const biome = getBiomeForStage(n);
  const ready = n <= s.maxStageReached;
  const seen = n <= s.bestStage;
  return (
    <section className="level" aria-label={`Level ${n}`} style={vars({ '--c': seen ? biome.accentColor : '#cbb98f' })}>
      <LevelStrip level={level} sketch={!seen} />
      <div className="level-text">
        <h3>
          {n}. {level.name}
        </h3>
        <LevelStory level={level} />
        <p className="made">
          {KIND_INFO[level.kind].made} <span>Seed {seedCode(level)}</span>
        </p>
      </div>
      <Goals level={n} bits={readStars(s.stars, n)} />
      <div className="level-go">
        <Crowd level={level} biome={biome} met={s.metVillains} seen={seen} />
        <button type="button" className={`btn ${ready ? 'btn-yellow' : ''}`} disabled={!ready} onClick={() => onPlay(n)}>
          {ready ? (
            'Play'
          ) : (
            <>
              <Lock className="size-4" strokeWidth={3} /> Locked
            </>
          )}
        </button>
      </div>
    </section>
  );
}

/** Who will be there. Villains nobody has met yet are only a shadow. */
function Crowd({ level, biome, met, seen }: { level: Level; biome: BiomeDef; met: VillainClass[]; seen: boolean }) {
  if (level.boss) {
    return (
      <div className="crowd">
        <Thumb spec={{ kind: 'boss', sector: biome.stageStart }} alt={calm(biome.bossName)} hidden={!seen} />
      </div>
    );
  }
  return (
    <div className="crowd" title={level.theme.title}>
      {[...new Set(level.theme.mix)].slice(0, 4).map((cls) => (
        <Thumb key={cls} spec={{ kind: 'villain', sector: biome.stageStart, cls }} alt={met.includes(cls) ? CLASS_CARD[cls].name : ''} hidden={!met.includes(cls)} />
      ))}
    </div>
  );
}
