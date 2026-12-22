/** Everything printed on top of the arena while playing. */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { FastForward, Lock, Pause, Timer } from 'lucide-react';
import { quoteOf } from '../game/boss';
import { CLASS_CARD, SKILLS } from '../game/combat';
import type { SkillId } from '../game/combat';
import { formatNumber, getGunStats } from '../game/data';
import type { GameEngine } from '../game/engine';
import type { BiomeDef, GameSnapshot, TipId, UiCard } from '../game/types';
import { STYLE_HINT, STYLE_LABEL } from '../game/weapons';
import { HEROES } from '../game/squad';
import { TWISTS, getLevel } from '../levels/campaign';
import { BARREL } from '../levels/road';
import { Airstrike, Barricade, Bolt, Coin, FreezeFrame, Gem, Overdrive, Skull } from './icons';
import { Burst, Chip, Stars, Thumb, vars } from './ui';

const SKILL_LOOK = [
  { Icon: Airstrike, color: '#ff8a7c' },
  { Icon: Overdrive, color: '#ffc928' },
  { Icon: FreezeFrame, color: '#5fd0f5' },
];

interface HudProps {
  snapshot: GameSnapshot;
  engine: GameEngine;
  cards: UiCard[];
  onCardDone: (id: number) => void;
  onOpenShop: () => void;
}

export function Hud({ snapshot: s, engine, cards, onCardDone, onOpenShop }: HudProps) {
  const toasts = cards.filter((c) => c.kind !== 'boss');
  const bossUp = s.isBossStage && s.bossHp > 0;
  // Captions wait until the page has been turned.
  const turning = !!engine.curtain && engine.curtain.phase !== 'open';
  return (
    <div className="hud" data-boss={bossUp || undefined}>
      <div className="hud-top">
        <div className="purse">
          <Chip icon={<Coin className="size-5" />} label="Gold">
            {formatNumber(s.gold)}
          </Chip>
          <Chip icon={<Gem className="size-5" />} label="Gems">
            {formatNumber(s.gems)}
          </Chip>
          <Chip icon={<Bolt className="size-5" />} label="Squad damage per second" className="chip-quiet">
            {formatNumber(s.totalDps)}/s
          </Chip>
        </div>
        <StagePlate s={s} />
        <div className="hud-tools">
          <Speed s={s} engine={engine} onOpenShop={onOpenShop} />
          <button type="button" className={`btn auto ${s.autoAdvance ? 'btn-green' : ''}`} onClick={() => engine.toggleAutoAdvance()} aria-pressed={s.autoAdvance} title="Move on to the next level by itself (T)">
            Auto
          </button>
          <button type="button" className="btn size-10" onClick={() => engine.pause()} aria-label="Pause" title="Pause (Esc)">
            <Pause className="size-5 fill-ink" strokeWidth={2} />
          </button>
        </div>
      </div>

      {bossUp && <BossBar s={s} />}
      <Skills s={s} engine={engine} />
      <WallBar wall={s.wall} />
      {s.stageBanner && !turning && (
        <div key={s.stageBanner.id} className="banner" data-tone={s.stageBanner.tone} role="status">
          {s.stageBanner.stars !== undefined && <Stars bits={s.stageBanner.stars} />}
          <strong className="inked">{s.stageBanner.title}</strong>
          <span>{s.stageBanner.subtitle}</span>
        </div>
      )}
      <BossSplash up={bossUp && !turning} cards={cards} onCardDone={onCardDone} />
      <Toast card={toasts[0]} waiting={toasts.length - 1} onDone={onCardDone} />
      {!turning && <Tip s={s} engine={engine} />}
    </div>
  );
}

// ---------------------------------------------------------------- top row

/** Level number, waves, and the road to the sector boss. */
function StagePlate({ s }: { s: GameSnapshot }) {
  const { step, name, twist } = getLevel(s.stage);
  return (
    <div className="plate" title={`${s.biome.name}: ${name}`}>
      <div className="plate-title">
        <strong>Level {s.stage}</strong>
        <span>{s.isBossStage ? 'Boss' : `${Math.max(1, s.wave)}/${s.totalWaves}`}</span>
      </div>
      <div className="track" style={vars({ '--c': s.biome.accentColor })} aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <i key={i} data-done={i < step - 1 || undefined} data-now={i === step - 1 || undefined} />
        ))}
        <Skull className={`size-[19px] ${s.isBossStage ? 'track-boss' : ''}`} />
      </div>
      {twist !== 'none' && <em title={TWISTS[twist].blurb}>{TWISTS[twist].name}</em>}
    </div>
  );
}

function Speed({ s, engine, onOpenShop }: { s: GameSnapshot; engine: GameEngine; onOpenShop: () => void }) {
  const next = () => {
    if (s.gameSpeed === 1) engine.setGameSpeed(2);
    else if (s.gameSpeed === 2 && s.speed3xOwned) engine.setGameSpeed(3);
    else engine.setGameSpeed(s.gameSpeed);
  };
  return (
    <>
      <div className="speed-wide" role="group" aria-label="Game speed">
        {([1, 2, 3] as const).map((n) => {
          const locked = n === 3 && !s.speed3xOwned;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={s.gameSpeed === n}
              title={locked ? '3× speed is in the shop' : `${n}× speed`}
              onClick={() => (locked ? onOpenShop() : n === 1 ? s.gameSpeed > 1 && engine.setGameSpeed(s.gameSpeed) : s.gameSpeed !== n && engine.setGameSpeed(n))}
            >
              {n}×{locked && <Lock className="size-3" strokeWidth={3.4} />}
            </button>
          );
        })}
      </div>
      <button type="button" className={`btn speed-small ${s.gameSpeed > 1 ? 'btn-green' : ''}`} onClick={next} aria-label={`Game speed ${s.gameSpeed}×`}>
        {s.gameSpeed}×
        <FastForward className="size-3.5 fill-ink" strokeWidth={2} />
      </button>
    </>
  );
}

function BossBar({ s }: { s: GameSnapshot }) {
  const share = Math.max(0, Math.min(1, s.bossHp / s.bossMaxHp));
  const late = s.bossTimer <= 10;
  return (
    <div className="boss-bar">
      <strong className="inked">{s.bossName}</strong>
      <span className={`clock ${late ? 'is-late' : ''}`}>
        <Timer className="size-4" strokeWidth={3} />
        {Math.max(0, s.bossTimer).toFixed(late ? 1 : 0)}
      </span>
      <div className="meter" role="progressbar" aria-label={`${s.bossName} health`} aria-valuenow={Math.round(share * 100)}>
        <i className="lag" style={{ transform: `scaleX(${share})` }} />
        <i style={{ transform: `scaleX(${share})`, backgroundColor: 'var(--color-pop-red)' }} />
        <span className="meter-text">{formatNumber(s.bossHp)}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- squad controls

function Skills({ s, engine }: { s: GameSnapshot; engine: GameEngine }) {
  const next = s.skills.findIndex((k) => !k.unlocked);
  return (
    <div className="skills">
      {s.skills.map((k, i) => {
        const { Icon, color } = SKILL_LOOK[i];
        const def = SKILLS[i];
        // Only the next skill to earn is teased.
        if (!k.unlocked && i !== next) return null;
        const ready = k.unlocked && k.cooldown <= 0;
        return (
          <button
            key={i}
            type="button"
            className="skill"
            data-ready={ready || undefined}
            data-locked={!k.unlocked || undefined}
            style={vars({ '--c': color, '--wait': k.unlocked ? Math.min(1, k.cooldown / def.cooldown) : 0, '--on': k.active })}
            onClick={() => engine.useSkill(i as SkillId)}
            aria-disabled={!ready}
            aria-label={k.unlocked ? `${def.name}. ${def.blurb}${ready ? '' : `. Ready in ${Math.ceil(k.cooldown)} seconds`}` : `${def.name} unlocks at level ${def.unlock}`}
            title={`${def.name}: ${def.blurb} (${i + 1})`}
          >
            <Icon className="skill-icon" />
            {k.unlocked ? (
              <>
                {!ready && <span className="inked">{Math.ceil(k.cooldown)}</span>}
                <kbd>{i + 1}</kbd>
              </>
            ) : (
              <small>Level {def.unlock}</small>
            )}
          </button>
        );
      })}
    </div>
  );
}

function WallBar({ wall }: { wall: number }) {
  const last = useRef(wall);
  const [hits, setHits] = useState(0);
  useEffect(() => {
    if (wall < last.current - 0.2) setHits((n) => n + 1);
    last.current = wall;
  }, [wall]);
  const color = wall > 60 ? '#4cd067' : wall > 30 ? '#ffc928' : '#ff5648';
  return (
    <div className="wall" key={hits} data-hit={hits > 0 || undefined}>
      <Barricade className="size-7" />
      <div className="meter h-[22px] flex-1" role="progressbar" aria-label="Barricade" aria-valuenow={Math.round(wall)}>
        <i style={{ transform: `scaleX(${wall / 100})`, backgroundColor: color }} />
        <span className="meter-text">{Math.ceil(wall)}%</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- captions

/** The boss introduces itself while the camera closes in. */
function BossSplash({ up, cards, onCardDone }: { up: boolean; cards: UiCard[]; onCardDone: (id: number) => void }) {
  const card = cards.find((c) => c.kind === 'boss');
  const [shown, setShown] = useState<BiomeDef | null>(null);
  useEffect(() => {
    if (!up || !card || card.kind !== 'boss') return;
    setShown(card.biome);
    onCardDone(card.id);
  }, [up, card]);
  useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(() => setShown(null), 2500);
    return () => window.clearTimeout(t);
  }, [shown]);
  if (!shown || !up) return null;
  return (
    <div className="splash">
      <strong className="inked">{shown.bossName}</strong>
      <p>{quoteOf(shown)}</p>
    </div>
  );
}

function Toast({ card, waiting, onDone }: { card?: UiCard; waiting: number; onDone: (id: number) => void }) {
  const id = card?.id;
  useEffect(() => {
    if (id === undefined) return;
    const t = window.setTimeout(() => onDone(id), waiting > 0 ? 1900 : 3600);
    return () => window.clearTimeout(t);
  }, [id, waiting > 0]);
  if (!card || card.kind === 'boss') return null;

  let picture: ReactNode;
  let color = '#ffc928';
  let kicker = '';
  let name = '';
  let text = '';
  if (card.kind === 'gun') {
    const gun = getGunStats(card.tier);
    picture = <Thumb spec={{ kind: 'gun', tier: card.tier }} className="size-full" />;
    color = gun.color;
    kicker = `New gun, tier ${card.tier}`;
    name = gun.name;
    text = `${STYLE_LABEL[gun.style]}. ${STYLE_HINT[gun.style]}.`;
  } else if (card.kind === 'villain') {
    picture = <Thumb spec={{ kind: 'villain', sector: card.biome.stageStart, cls: card.cls }} className="size-full" />;
    color = '#ff8a7c';
    kicker = 'New villain';
    name = CLASS_CARD[card.cls].name;
    text = CLASS_CARD[card.cls].tip;
  } else if (card.kind === 'hero') {
    const hero = HEROES[card.index];
    picture = <Thumb spec={{ kind: 'hero', index: card.index, tier: hero.prop }} className="size-full" />;
    color = hero.color;
    kicker = card.bench ? 'New hero on the bench' : 'Joins the squad';
    name = hero.name;
    text = `${hero.perk}. ${hero.effect}.`;
  } else {
    const { Icon } = SKILL_LOOK[card.index];
    picture = <Icon className="size-4/5" />;
    color = SKILL_LOOK[card.index].color;
    kicker = 'New special move';
    name = SKILLS[card.index].name;
    text = `${SKILLS[card.index].blurb}.`;
  }
  return (
    <button type="button" key={card.id} className="toast" onClick={() => onDone(card.id)} aria-label={`${kicker}: ${name}. ${text} Dismiss`}>
      <span className="toast-art" style={vars({ '--c': color })}>
        <Burst fill="#fff6e3" className="absolute inset-[4%] size-[92%]" />
        <span className="relative grid size-[86%] place-items-center">{picture}</span>
      </span>
      <span className="toast-text">
        <em>{kicker}</em>
        <strong>{name}</strong>
        <span>{text}</span>
      </span>
    </button>
  );
}

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** The one hint that matters right now, until the player has done it once. */
function currentTip(s: GameSnapshot, engine: GameEngine): { id: TipId; text: string } | null {
  const todo = (id: TipId) => !s.tips.includes(id);
  if (s.phase !== 'PLAYING') return null;
  if (s.isBossStage && todo('weak') && (engine.combat.boss?.weak ?? 0) > 0) return { id: 'weak', text: 'Hit the star to break the attack!' };
  if (todo('merge')) {
    if (s.hasMergeablePair) return { id: 'merge', text: 'Drag two matching guns together to merge.' };
    if (s.gold >= s.buyCost && !s.gridFull) return { id: 'merge', text: 'Buy a gun: you need two of a kind.' };
    return null;
  }
  if (todo('barrel') && engine.combat.ground.things.some((t) => t.tile === BARREL && t.near > 0.15)) return { id: 'barrel', text: 'Villains next to a barrel! Tap it.' };
  if (todo('tap')) return s.enemiesRemaining > 0 ? { id: 'tap', text: 'Tap a villain to focus your fire.' } : null;
  if (todo('move') && s.stage > 1) return { id: 'move', text: touch ? 'Drag the road to move your squad.' : 'Drag the road, or press A and D, to move.' };
  if (todo('skill') && s.skills.some((k) => k.unlocked && k.cooldown <= 0)) return { id: 'skill', text: touch ? 'Airstrike is ready. Tap the bomb.' : 'Airstrike is ready. Press 1.' };
  return null;
}

function Tip({ s, engine }: { s: GameSnapshot; engine: GameEngine }) {
  const tip = currentTip(s, engine);
  if (!tip) return null;
  return (
    <p key={tip.id + tip.text} className="tip caption" role="status">
      {tip.text}
    </p>
  );
}
