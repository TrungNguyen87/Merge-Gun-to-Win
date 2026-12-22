/**
 * Combat simulation. Knows nothing about the DOM, rendering or the economy, so it can run headless.
 *
 * World space: the squad stands at z = 0 and looks down the road towards -Z. Villains march in from
 * the far end, the barricade stands between the two. Everything the view or the sound engine needs
 * to react to is pushed into `events` and drained once per frame.
 */
import { MUSTER } from '../levels/generate';
import { BARREL, CELL, STOP_ROWS } from '../levels/road';
import { getLevel, getMap } from '../levels/campaign';
import type { Formation, Level, TwistId } from '../levels/campaign';
import { attacksOf } from './boss';
import type { AttackDef } from './boss';
import { BOSS_TIMER_SECONDS, ENEMY, getEnemyBaseHp, getEnemyGoldValue, getGunStats, isBossStageNumber } from './data';
import { EDGE, FRONT_Z, Ground } from './ground';
import type { Thing } from './ground';
import { FIRST_SQUAD, WHO } from './squad';
import type { BiomeDef, BossMove, FireStyle, VillainClass } from './types';
import { getBiomeForStage } from './worlds';

// ---------------------------------------------------------------- layout

export const WALL_Z = -2.3;
export const MELEE_Z = -3.45;
export const RANGE = 24;
export const SLIDE = 2.5;
export const SPACING = 1.2;
export const LINE_UP = 1.5;
/** Left-to-right order of the line-up; the first member always carries the strongest gun. */
export const FORMATION = [1, 2, 0, 3, 4];

/** a tap is worth this share of one second of squad fire */
const TAP_POWER = 0.16;
const SLIDE_SPEED = 8.5;
const AUTO_SPEED = 3.3;
const AUTO_REACTION = 0.5;
const AUTO_AFTER = 2.6;
const RUN_SPEED = 11;
/** seconds it takes to move up to the next stretch of road between two waves */
const MOVE_UP = 0.85;

// ---------------------------------------------------------------- villains

interface ClassDef {
  hp: number;
  gold: number;
  speed: number;
  /** barricade damage in percent, and seconds between blows */
  wall: number;
  every: number;
  mass: number;
}

export const CLASSES: Record<VillainClass, ClassDef> = {
  grunt: { hp: 1, gold: 1, speed: 2.5, wall: 2.4, every: 1.5, mass: 1 },
  runner: { hp: 0.55, gold: 0.6, speed: 4.7, wall: 1.5, every: 0.95, mass: 0.7 },
  brute: { hp: 2.4, gold: 2.6, speed: 1.8, wall: 7, every: 2.1, mass: 4 },
  shield: { hp: 0.9, gold: 1.3, speed: 2.15, wall: 3, every: 1.6, mass: 2.4 },
  captain: { hp: 1.6, gold: 2, speed: 2.2, wall: 3.6, every: 1.8, mass: 1.8 },
  bomber: { hp: 0.75, gold: 1, speed: 2.4, wall: 13, every: 1, mass: 1.2 },
  gunner: { hp: 1.1, gold: 1.35, speed: 2.4, wall: 2, every: 3.6, mass: 1.4 },
  sniper: { hp: 0.8, gold: 1.4, speed: 2.5, wall: 2, every: 5.2, mass: 0.9 },
  flyer: { hp: 0.8, gold: 1.15, speed: 3.1, wall: 1.2, every: 2.7, mass: 0.8 },
  medic: { hp: 1, gold: 1.5, speed: 2.3, wall: 1.5, every: 2.3, mass: 1 },
};

/** They hang back and leave the barricade to the others. */
const REAR: VillainClass[] = ['medic', 'gunner', 'captain', 'sniper'];
/** Seconds between a captain's orders, and how long the troops keep charging after one. */
const ORDER_EVERY = 5;
const CHARGE = 2.6;
/** A sniper follows one hero for a while, then holds the line still for the last bit before the shot. */
const AIM = 1.9;
export const LOCKED = 0.95;

/** Portion of a shield bearer's health that sits in the shield. */
const SHIELD_PART = 0.55;
/** What a crate can take, compared to an ordinary goon. */
const CRATE_HP = 0.22;

export const CLASS_CARD: Record<VillainClass, { name: string; tip: string }> = {
  grunt: { name: 'Goon', tip: 'Marches in, hits the barricade. Classic.' },
  runner: { name: 'Runner', tip: 'Fast and zig-zagging. Tap it to focus fire.' },
  brute: { name: 'Bruiser', tip: 'Slow, tough, and very bad for barricades.' },
  shield: { name: 'Shield Bearer', tip: 'Soaks up bullets. Pierce, blast and chain guns go right past it.' },
  bomber: { name: 'Bomber', tip: 'Pop it in a crowd. Never at the barricade.' },
  gunner: { name: 'Mortar Man', tip: 'Lobs shells at the squad. Tap a shell to pop it.' },
  flyer: { name: 'Jetpacker', tip: 'Flies over the barricade and bonks heroes.' },
  medic: { name: 'Medic', tip: 'Heals everyone nearby. Take it out first.' },
  captain: { name: 'Captain', tip: 'Orders the others to charge. Drop the captain and they freeze.' },
  sniper: { name: 'Sniper', tip: 'Follows one hero with a red line. Once it stops moving, step aside.' },
};

export type FoeKind = 'minion' | 'elite' | 'boss' | 'decoy';

export interface Foe {
  id: number;
  cls: VillainClass;
  kind: FoeKind;
  x: number;
  y: number;
  z: number;
  home: number;
  seed: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  gold: number;
  speed: number;
  /** current ground speed, for the walk cycle */
  pace: number;
  stride: number;
  shove: number;
  mass: number;
  /** 1 is ordinary; some levels send giants, others a swarm of small fry */
  size: number;
  /** which side of the road it prefers, and where it is heading */
  lean: number;
  hx: number;
  hz: number;
  spawn: number;
  flash: number;
  squash: number;
  strike: number;
  timer: number;
  stun: number;
  mark: number;
  /** seconds left of a captain's order to charge */
  hype: number;
  /** where a sniper is looking, sideways on the squad's line */
  aim: number;
  /** damage already in the air towards this villain */
  incoming: number;
  lit: boolean;
  dead: boolean;
}

export interface Boss extends Foe {
  move: BossMove;
  k: number;
  moveT: number;
  moveDur: number;
  attack: string;
  callout: string;
  weak: number;
  weakMax: number;
  guard: number;
  rage: boolean;
  vanish: number;
  wait: number;
  turn: number;
  /** alternates so the same side is not hit all the time */
  side: number;
  readonly attacks: AttackDef[];
}

// ---------------------------------------------------------------- everything else on the road

export type HazardFx = 'bullets' | 'fist' | 'slime' | 'blade' | 'lava' | 'ice' | 'broadside' | 'sand' | 'beam' | 'doom' | 'snipe';

/** Marked strip of road. Slide the squad out of it before it lands. */
export interface Hazard {
  id: number;
  x: number;
  half: number;
  delay: number;
  t: number;
  fx: HazardFx;
  freeze: boolean;
  landed: boolean;
  group: number;
  /** the sniper behind it and the hero in the crosshairs */
  owner?: number;
  hero?: number;
}

export type LobFx = 'shell' | 'slime' | 'meteor' | 'icicle' | 'cannonball' | 'shuriken' | 'orb' | 'skull';

/** Something thrown at the squad. Tap it out of the air. */
export interface Lob {
  id: number;
  fx: LobFx;
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  t: number;
  dur: number;
  hp: number;
  peak: number;
  x: number;
  y: number;
  z: number;
}

export interface Shot {
  id: number;
  style: FireStyle;
  hero: number;
  tier: number;
  foe: number;
  sx: number;
  sz: number;
  tx: number;
  ty: number;
  tz: number;
  t: number;
  dur: number;
  damage: number;
  crit: boolean;
  /** sideways bow of the flight path, for rockets */
  bend: number;
}

export interface Vortex {
  id: number;
  x: number;
  z: number;
  t: number;
  dur: number;
  damage: number;
  tier: number;
}

export type CrateKind = 'gold' | 'gems' | 'repair' | 'gun';

export interface Crate {
  id: number;
  kind: CrateKind;
  x: number;
  z: number;
  y: number;
  t: number;
  pull: number;
  /** what was inside, filled in when it is opened */
  label?: string;
}

export interface Hero {
  cooldown: number;
  burst: number;
  burstT: number;
  target: number;
  stun: number;
  frozen: boolean;
  aim: number;
  ramp: number;
  firing: number;
  /** barrel this hero is about to set off, or 0 */
  keg: number;
}

/** Whatever can be shot at: a villain, a crate or a barrel. */
interface Target {
  id: number;
  x: number;
  y: number;
  z: number;
}

export type SkillId = 0 | 1 | 2;

export const SKILLS: Array<{ name: string; blurb: string; cooldown: number; duration: number; unlock: number }> = [
  { name: 'Airstrike', blurb: 'Bombs the whole road', cooldown: 30, duration: 0, unlock: 4 },
  { name: 'Overdrive', blurb: 'Double fire rate for 6 s', cooldown: 38, duration: 6, unlock: 8 },
  { name: 'Freeze Frame', blurb: 'Stops villains for 4.5 s', cooldown: 48, duration: 4.5, unlock: 15 },
];

export interface Loadout {
  /** strongest first, five at most */
  tiers: number[];
  damage: number;
  critChance: number;
  critMult: number;
  goldMult: number;
  fortify: number;
  skills: number;
  /** squad size; members beyond the number of guns stand by unarmed */
  recruits: number;
  /** hero ids in line-up order, see squad.ts */
  squad: number[];
}

export type BlastFx = 'bomb' | 'rocket' | 'void' | 'air' | 'pop';

export type CombatEvent =
  | { t: 'shot'; hero: number; style: FireStyle; tier: number; shot?: Shot; foe: number }
  | { t: 'rail'; hero: number; tier: number; tx: number; tz: number; hits: number[] }
  | { t: 'arc'; hero: number; tier: number; chain: number[] }
  | { t: 'beam'; hero: number; tier: number; foe: number; ramp: number }
  | { t: 'hit'; foe: number; amount: number; crit: boolean; shield: boolean; tap: boolean; lined: boolean; boss: boolean }
  | { t: 'kill'; foe: number; kind: FoeKind; cls: VillainClass; x: number; y: number; z: number; gold: number; combo: number }
  | { t: 'shieldBreak'; foe: number }
  | { t: 'knock'; thing: number; x: number; z: number; barrel: boolean }
  | { t: 'smash'; thing: number; cell: number; x: number; z: number; barrel: boolean; gold: number }
  | { t: 'blast'; fx: BlastFx; x: number; z: number; r: number; tier: number }
  | { t: 'heal'; foe: number; amount: number }
  | { t: 'charge'; foe: number; ids: number[] }
  | { t: 'panic'; ids: number[] }
  | { t: 'aim'; foe: number; hero: number }
  | { t: 'wall'; amount: number; x: number }
  | { t: 'heroHit'; hero: number; freeze: boolean }
  | { t: 'thaw'; hero: number }
  | { t: 'land'; hazard: Hazard; hits: number }
  | { t: 'dodge' }
  | { t: 'lob'; lob: Lob }
  | { t: 'lobPop'; lob: Lob; auto: boolean }
  | { t: 'lobLand'; lob: Lob }
  | { t: 'windup'; attack: string; callout: string; dur: number }
  | { t: 'weakHit'; left: number }
  | { t: 'stagger' }
  | { t: 'rage' }
  | { t: 'summon' }
  | { t: 'poof'; foe: number; x: number; z: number }
  | { t: 'boss' }
  | { t: 'bossDown' }
  | { t: 'crate'; crate: Crate }
  | { t: 'crateOpen'; crate: Crate }
  | { t: 'crateGone'; crate: Crate }
  | { t: 'skill'; id: SkillId }
  | { t: 'skillEnd'; id: SkillId }
  | { t: 'meet'; cls: VillainClass }
  | { t: 'wave'; wave: number }
  | { t: 'waveClear' }
  | { t: 'stageClear' }
  | { t: 'fail'; boss: boolean };

// ---------------------------------------------------------------- waves

const HP_UNITS = [4, 5.4, 7.8];
const GOLD_UNITS = [3.9, 5.4, 7.9];
const ELITES = [0, 1, 2];

/** What the twist of a level changes in the fight. Maps take care of the mud and the powder kegs. */
interface Rules {
  /** how many villains, and how big they are */
  count: number;
  size: number;
  speed: number;
  /** health of the whole wave, to keep a level as hard as its neighbours */
  hp: number;
  gold: number;
  /** how far the squad can see */
  reach: number;
  /** rows between which a wave sets off, seen from the barricade */
  muster: readonly [number, number];
  /** extra shield, as a share of health */
  plate: number;
}

const PLAIN: Rules = { count: 1, size: 1, speed: 1, hp: 1, gold: 1, reach: RANGE, muster: MUSTER, plate: 0 };

const RULES: Partial<Record<TwistId, Partial<Rules>>> = {
  swarm: { count: 2, size: 0.76, speed: 1.06 },
  giants: { count: 0.5, size: 1.34, speed: 0.86 },
  hurry: { speed: 1.42, hp: 0.76 },
  payday: { gold: 1.6 },
  fog: { reach: 13.5, hp: 0.86 },
  ambush: { muster: [9, 18], hp: 0.8 },
  plated: { plate: 0.4, hp: 0.92 },
};

/** Who marches in, in no particular order. */
export function composeWave(level: Level, wave: number): VillainClass[] {
  const { mix } = level.theme;
  const { count } = { ...PLAIN, ...RULES[level.twist] };
  const out: VillainClass[] = [];
  let units = 0;
  const budget = HP_UNITS[wave - 1] * count + 0.35;
  for (let i = 0; i < ELITES[wave - 1]; i++) {
    out.push('brute');
    units += CLASSES.brute.hp;
  }
  let i = wave - 1;
  while (units < budget - 0.5 && out.length < 11 * Math.max(1, count * 0.8)) {
    const c = mix[i++ % mix.length];
    // one medic or captain per wave is plenty, and brutes stay special
    if ((c === 'medic' || c === 'captain') && out.includes(c)) continue;
    if (c === 'sniper' && out.filter((o) => o === c).length > 1) continue;
    if (c === 'brute' && units + 2.4 > budget + 0.4) {
      out.push('grunt');
      units += 1;
      continue;
    }
    out.push(c);
    units += CLASSES[c].hp + (c === 'shield' ? SHIELD_PART : 0);
  }
  return out;
}

/** Shields up front, support at the back. */
const RANK: Record<VillainClass, number> = { shield: 0, runner: 1, grunt: 2, bomber: 2, brute: 3, flyer: 3, captain: 3.5, gunner: 4, sniper: 4.5, medic: 5 };

/** Place of number `i` out of `n` in a formation: sideways, and rows behind the first. */
function lineUp(formation: Formation, i: number, n: number, side: number): { x: number; back: number } {
  if (formation === 'wedge') {
    const rank = Math.ceil((i % 7) / 2);
    return { x: (i % 2 ? -1 : 1) * rank * 1.35, back: rank * 1.6 + Math.floor(i / 7) * 5 };
  }
  if (formation === 'column') return { x: side * 1.6 + (i % 2 ? 0.75 : -0.75), back: Math.floor(i / 2) * 1.7 };
  if (formation === 'flanks') return { x: (i % 2 ? -1 : 1) * (3.5 - (i % 4 > 1 ? 1.3 : 0)), back: Math.floor(i / 4) * 2.4 };
  const row = Math.floor(i / 4);
  const inRow = Math.min(4, n - row * 4);
  return { x: (inRow === 1 ? 0 : ((i % 4) / (inRow - 1) - 0.5) * 7) + (row % 2 ? 0.6 : -0.3), back: row * 3 };
}

// ---------------------------------------------------------------- the simulation

export type CombatStatus = 'run' | 'fight' | 'won' | 'lost';

const STYLE_POWER: Record<FireStyle, number> = {
  single: 1.04, burst: 1, auto: 1, spread: 1.12, rail: 0.92, arc: 0.86, beam: 0.86, rocket: 0.92, void: 0.9,
};

const FLIGHT: Partial<Record<FireStyle, number>> = { single: 46, burst: 50, auto: 52, spread: 40, rocket: 21, void: 13 };

export class Combat {
  stage = 1;
  wave = 1;
  waves = 3;
  level: Level = getLevel(1);
  biome: BiomeDef = getBiomeForStage(1);
  readonly ground = new Ground();
  status: CombatStatus = 'run';
  time = 0;
  /** seconds spent on this level so far */
  clock = 0;
  /** distance covered, scrolls the scenery */
  travel = 0;
  runLeft = 0;
  squadX = 0;
  squadV = 0;
  heroes: Hero[] = [];
  foes: Foe[] = [];
  boss: Boss | null = null;
  bossTimer = BOSS_TIMER_SECONDS;
  shots: Shot[] = [];
  vortices: Vortex[] = [];
  hazards: Hazard[] = [];
  lobs: Lob[] = [];
  crates: Crate[] = [];
  /** barricade health in percent */
  wall = 100;
  combo = 0;
  comboT = 0;
  skillCd: [number, number, number] = [0, 0, 0];
  skillOn: [number, number, number] = [0, 0, 0];
  events: CombatEvent[] = [];
  loadout: Loadout = { tiers: [1, 1], damage: 1, critChance: 0.04, critMult: 1.75, goldMult: 1, fortify: 0, skills: 0, recruits: 2, squad: FIRST_SQUAD };
  /** gold earned since the owner last collected it */
  goldOut = 0;
  met = new Set<VillainClass>();

  private nextId = 1;
  private rules: Rules = PLAIN;
  private runSpeed = RUN_SPEED;
  private wantX: number | null = null;
  private lookT = 0;
  private lookX = 0;
  private idle = 99;
  private strikes: Array<{ t: number; left: number }> = [];
  private bombs: Array<{ t: number; x: number; z: number; damage: number }> = [];
  private crateT = 26;
  private crateN = 0;
  private intercept = 3;
  private group = 1;

  constructor(private readonly rnd: () => number = Math.random) {
    this.ground.load(getMap(1), 0, this.newId, { crate: 1, barrel: 1 });
  }

  private newId = () => this.nextId++;

  // ---- set-up

  setLoadout(l: Loadout) {
    this.loadout = l;
    const size = Math.max(1, Math.min(5, Math.max(l.recruits, l.tiers.length)));
    while (this.heroes.length < size) {
      this.heroes.push({ cooldown: this.rnd() * 0.3, burst: 0, burstT: 0, target: 0, stun: 0, frozen: false, aim: 0, ramp: 0, firing: 0, keg: 0 });
    }
    this.heroes.length = size;
  }

  startStage(stage: number, run = 1) {
    const fresh = stage !== this.stage || this.status === 'lost';
    this.stage = stage;
    const biome = getBiomeForStage(stage);
    if (biome !== this.biome) {
      for (const crate of this.crates) this.events.push({ t: 'crateGone', crate });
      this.crates = [];
    }
    this.biome = biome;
    this.level = getLevel(stage);
    this.rules = { ...PLAIN, ...RULES[this.level.twist] };
    const map = getMap(stage);
    this.waves = map.stops;
    this.wave = 1;
    this.clock = 0;
    this.clearRoad();
    this.wall = 100;
    if (fresh) this.bossTimer = BOSS_TIMER_SECONDS;
    this.beginRun(run, run * RUN_SPEED);
    const base = getEnemyBaseHp(stage);
    this.ground.load(map, run * RUN_SPEED, this.newId, { crate: base * CRATE_HP, barrel: 1 });
    this.spawnWave();
  }

  /** Drops everything in flight; used on stage changes, resets and rebirth. */
  clearRoad() {
    this.foes = [];
    this.boss = null;
    this.shots = [];
    this.vortices = [];
    this.hazards = [];
    this.lobs = [];
    this.bombs = [];
    this.strikes = [];
    for (const h of this.heroes) {
      h.stun = 0;
      h.frozen = false;
      h.target = 0;
      h.burst = 0;
      h.keg = 0;
    }
  }

  private beginRun(seconds: number, metres: number) {
    this.status = 'run';
    this.runLeft = Math.max(0.05, seconds);
    this.runSpeed = metres / this.runLeft;
  }

  /** How far the squad can see, less than the guns reach in fog. */
  get reach(): number {
    return this.rules.reach;
  }

  /** Place of a hero in the line-up, or -1 while they are not fighting. */
  private at(id: number): number {
    const i = this.loadout.squad.indexOf(id);
    return i < this.heroes.length ? i : -1;
  }

  private has(id: number): boolean {
    return this.at(id) >= 0;
  }

  /** Damage of a critical hit, as a multiple. */
  private get critPower(): number {
    return this.loadout.critMult * (this.has(WHO.raven) ? 1.15 : 1);
  }

  private get pace(): number {
    return this.has(WHO.sarge) ? 1.08 : 1;
  }

  heroX(index: number): number {
    const order = FORMATION.filter((h) => h < this.heroes.length);
    return this.squadX + (order.indexOf(index) - (order.length - 1) / 2) * SPACING;
  }

  heroZ(index: number): number {
    return FORMATION.indexOf(index) % 2 ? 0.36 : 0;
  }

  /** Average damage per second of the current loadout, crits included. */
  dps(): number {
    const l = this.loadout;
    let sum = 0;
    for (const t of l.tiers) sum += getGunStats(t).dps;
    return sum * l.damage * this.pace * (1 + l.critChance * (this.critPower - 1));
  }

  tapDamage(): number {
    return Math.max(8, Math.round(this.dps() * TAP_POWER));
  }

  get frozen(): boolean {
    return this.skillOn[2] > 0;
  }

  // ---- player input

  /** Steers the squad towards a road position. */
  steer(x: number) {
    this.wantX = Math.max(-SLIDE, Math.min(SLIDE, x));
    this.idle = 0;
  }

  releaseSteer() {
    this.wantX = null;
    this.idle = Math.min(this.idle, 0);
  }

  get steering(): boolean {
    return this.idle < AUTO_AFTER;
  }

  useSkill(id: SkillId): boolean {
    if (id >= this.loadout.skills || this.skillCd[id] > 0 || this.status === 'won' || this.status === 'lost') return false;
    this.skillCd[id] = SKILLS[id].cooldown;
    this.events.push({ t: 'skill', id });
    if (id === 0) this.strikes.push({ t: 0.5, left: 5 });
    else this.skillOn[id] = SKILLS[id].duration;
    return true;
  }

  tapFoe(id: number): boolean {
    const foe = this.find(id);
    if (!foe || foe.dead) return false;
    for (const f of this.foes) f.mark = 0;
    foe.mark = 3;
    const crit = this.rnd() < this.loadout.critChance;
    this.hurt(foe, this.tapDamage() * (crit ? this.critPower : 1), { crit, tap: true, pierce: false });
    this.bumpCombo(0);
    return true;
  }

  tapWeak(): boolean {
    const b = this.boss;
    if (!b || b.dead || b.weak <= 0) return false;
    b.weak -= 1;
    this.events.push({ t: 'weakHit', left: b.weak });
    this.hurt(b, this.tapDamage() * 2.5, { crit: true, tap: true, pierce: true });
    if (b.weak <= 0 && !b.dead) this.stagger(b);
    return true;
  }

  tapLob(id: number, auto = false): boolean {
    const i = this.lobs.findIndex((l) => l.id === id);
    if (i < 0) return false;
    const lob = this.lobs[i];
    this.lobs.splice(i, 1);
    this.events.push({ t: 'lobPop', lob, auto });
    if (!auto) this.bumpCombo(1);
    return true;
  }

  tapCrate(id: number): boolean {
    const c = this.crates.find((k) => k.id === id);
    if (!c) return false;
    this.openCrate(c);
    return true;
  }

  /** A tap sets off a barrel at once; crates take a beating, and the squad joins in. */
  tapThing(id: number): boolean {
    const t = this.ground.find(id);
    if (!t) return false;
    t.mark = 2.5;
    this.hitThing(t, this.tapDamage() * 1.5);
    this.bumpCombo(0);
    return true;
  }

  tapHero(index: number): boolean {
    const h = this.heroes[index];
    if (!h || !h.frozen) return false;
    h.frozen = false;
    h.stun = 0;
    this.events.push({ t: 'thaw', hero: index });
    return true;
  }

  // ---- main step

  update(dt: number) {
    this.time += dt;
    this.idle += dt;
    this.moveSquad(dt);
    for (let i = 0; i < 3; i++) {
      this.skillCd[i] = Math.max(0, this.skillCd[i] - dt);
      if (this.skillOn[i] > 0) {
        this.skillOn[i] -= dt;
        if (this.skillOn[i] <= 0) {
          this.skillOn[i] = 0;
          this.events.push({ t: 'skillEnd', id: i as SkillId });
        }
      }
    }

    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }

    if (this.status === 'run') {
      const step = Math.min(dt, this.runLeft) * this.runSpeed;
      this.travel += step;
      this.ground.shift += step;
      for (const list of [this.foes, this.crates, this.vortices, this.bombs]) for (const it of list) it.z += step;
      this.runLeft -= dt;
      if (this.runLeft <= 0) {
        this.status = 'fight';
        this.ground.shift = this.ground.front * CELL;
      }
    }
    for (const f of this.foes) {
      f.flash = Math.max(0, f.flash - dt * 7);
      f.squash = Math.max(0, f.squash - dt * 6);
      f.mark = Math.max(0, f.mark - dt);
    }
    for (const t of this.ground.things) {
      t.flash = Math.max(0, t.flash - dt * 7);
      t.mark = Math.max(0, t.mark - dt);
    }
    if (this.status === 'won' || this.status === 'lost') {
      this.updateShots(dt);
      return;
    }
    this.clock += dt;

    const still = this.frozen;
    if (!still) {
      for (const f of this.foes) if (!f.dead) this.updateFoe(f, dt);
      this.separate(dt);
      if (this.boss && !this.boss.dead) this.updateBoss(this.boss, dt);
      this.updateHazards(dt);
      this.updateLobs(dt);
    }
    if (this.status === 'fight') this.updateHeroes(dt);
    this.updateShots(dt);
    this.updateVortices(dt);
    this.updateThings(dt);
    this.updateStrikes(dt);
    this.updateCrates(dt);
    this.foes = this.foes.filter((f) => !f.dead);
    if (this.boss?.dead) this.boss = null;
    this.checkEnd();
  }

  /** Hands over everything that happened since the last call. */
  drain(): CombatEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ---- squad

  private moveSquad(dt: number) {
    let want = this.wantX;
    let speed = SLIDE_SPEED;
    if (want === null) {
      if (this.idle < AUTO_AFTER) want = this.squadX;
      else {
        want = this.autoSpot();
        speed = AUTO_SPEED;
      }
    }
    const stunned = this.heroes.length > 0 && this.heroes.every((h) => h.stun > 0);
    const gap = want - this.squadX;
    const target = stunned ? 0 : Math.max(-speed, Math.min(speed, gap * 11));
    this.squadV += (target - this.squadV) * Math.min(1, dt * 16);
    this.squadX = Math.max(-SLIDE, Math.min(SLIDE, this.squadX + this.squadV * dt));
  }

  /** Where the squad drifts when nobody is steering: out of danger first, then towards the action. */
  private autoSpot(): number {
    const threat = this.hazards.filter((h) => !h.landed && h.t > AUTO_REACTION);
    if (threat.length) {
      let best = this.squadX;
      let score = Infinity;
      for (let i = -5; i <= 5; i++) {
        const x = (i / 5) * SLIDE;
        let s = Math.abs(x - this.squadX) * 0.12;
        for (let h = 0; h < this.heroes.length; h++) {
          const hx = this.heroX(h) - this.squadX + x;
          for (const z of threat) if (Math.abs(hx - z.x) < z.half + 0.15) s += 1;
        }
        if (s < score) {
          score = s;
          best = x;
        }
      }
      return best;
    }
    if (this.hazards.some((h) => !h.landed)) return this.squadX;
    const crate = this.crates.find((c) => c.y <= 0);
    if (crate) return Math.max(-SLIDE, Math.min(SLIDE, crate.x));
    if (this.boss) return Math.max(-SLIDE, Math.min(SLIDE, this.boss.x)) * 0.8;
    // Somewhere with a good view of whoever is closest, straight ahead if possible.
    if (this.time < this.lookT) return this.lookX;
    this.lookT = this.time + 0.2;
    let top = -Infinity;
    const from = this.lookX;
    for (let i = -5; i <= 5; i++) {
      const x = (i / 5) * SLIDE;
      let s = Math.abs(x - from) * -0.012;
      for (const f of this.foes) {
        if (f.dead || f.z < -RANGE) continue;
        let seen = 0;
        for (const side of [-1.6, 0, 1.6]) if (f.kind === 'boss' || f.y > 1 || this.ground.cover(x + side, -0.9, f.x, f.z) < 0) seen += 1;
        s += (seen * (Math.abs(f.x - x) < LINE_UP ? 1.5 : 1)) / (3 + Math.max(0, MELEE_Z - f.z));
      }
      if (s > top) {
        top = s;
        this.lookX = x;
      }
    }
    return this.lookX;
  }

  private updateHeroes(dt: number) {
    const l = this.loadout;
    const rush = (this.skillOn[1] > 0 ? 2 : 1) * this.pace;
    const recover = this.has(WHO.doc) ? 2 : 1;
    this.heroes.forEach((h, i) => {
      h.firing = Math.max(0, h.firing - dt);
      if (h.stun > 0) {
        h.stun -= dt * recover;
        if (h.stun <= 0) h.frozen = false;
        h.ramp = 0;
        return;
      }
      if (i >= l.tiers.length) {
        h.aim *= 1 - Math.min(1, dt * 6);
        h.target = 0;
        return;
      }
      const stats = getGunStats(l.tiers[i]);
      const foe = this.choose(i, stats.style);
      if (foe?.id !== h.target) h.ramp = 0;
      if (!foe) {
        h.target = 0;
        h.aim *= 1 - Math.min(1, dt * 6);
        h.burst = 0;
        return;
      }
      h.target = foe.id;
      const want = Math.atan2(foe.x - this.heroX(i), this.heroZ(i) - foe.z);
      h.aim += (want - h.aim) * Math.min(1, dt * 14);

      if (h.burst > 0) {
        h.burstT -= dt * rush;
        if (h.burstT <= 0) {
          this.fire(i, foe, stats);
          h.burst -= 1;
          h.burstT = 0.07;
        }
      }
      h.cooldown -= dt * rush;
      if (h.cooldown <= 0) {
        this.fire(i, foe, stats);
        if (stats.style === 'burst' || stats.style === 'rocket') {
          h.burst = stats.burstCount - 1;
          h.burstT = 0.07;
        }
        // Carry the remainder so fire rate does not depend on the frame rate.
        h.cooldown = Math.max(h.cooldown + 1 / stats.fireRate, -0.02);
      }
    });
  }

  /** Can this hero hit something there? Rockets and black holes fly over cover, and rails go through it. */
  private sees(hero: number, style: FireStyle | null, x: number, z: number): boolean {
    return style === 'rocket' || style === 'void' || style === 'rail' || this.ground.cover(this.heroX(hero), this.heroZ(hero) - 0.9, x, z) < 0;
  }

  private exposed(hero: number, style: FireStyle, f: Foe): boolean {
    return f.kind === 'boss' || f.kind === 'decoy' || f.y > 1 || this.sees(hero, style, f.x, f.z);
  }

  private aimAt(t: Thing): Target {
    return { id: t.id, x: t.x, y: -0.35, z: this.ground.thingZ(t) };
  }

  /** The player's pick comes first, then whatever this hero was busy with, then the best choice. */
  private choose(i: number, style: FireStyle): Foe | Target | undefined {
    const h = this.heroes[i];
    const wanted = this.foes.find((f) => f.mark > 0 && !f.dead && f.z > -this.reach);
    if (wanted && this.exposed(i, style, wanted)) return wanted;
    const thing = this.ground.things.find((t) => (t.mark > 0 && t.tile !== BARREL) || t.id === h.keg);
    if (thing) {
      const at = this.aimAt(thing);
      if (this.sees(i, style, at.x, at.z)) return at;
      if (thing.id === h.keg) h.keg = 0;
    }
    const foe = this.find(h.target);
    if (foe && !foe.dead && foe.z >= -this.reach && (foe.kind === 'boss' || foe.hp + foe.shield > foe.incoming) && this.exposed(i, style, foe)) return foe;
    return this.pickTarget(i, style) ?? this.clearTheWay(i, style);
  }

  /** Nobody in sight: shoot the crate that the nearest villain hides behind. */
  private clearTheWay(i: number, style: FireStyle): Target | undefined {
    let near: Foe | undefined;
    for (const f of this.foes) if (!f.dead && f.z > -this.reach && f.incoming < f.hp && (!near || f.z > near.z)) near = f;
    if (!near) return undefined;
    const cell = this.ground.cover(this.heroX(i), this.heroZ(i) - 0.9, near.x, near.z);
    const crate = this.ground.things.find((t) => t.cell === cell);
    if (!crate) return undefined;
    const at = this.aimAt(crate);
    return this.sees(i, style, at.x, at.z) ? at : undefined;
  }

  private pickTarget(hero: number, style: FireStyle): Foe | undefined {
    const hx = this.heroX(hero);
    let best: Foe | undefined;
    let top = -Infinity;
    for (const f of this.foes) {
      if (f.dead || f.z < -this.reach || f.spawn < 0.6) continue;
      if (f.kind !== 'boss' && f.hp + f.shield <= f.incoming) continue;
      if (!this.exposed(hero, style, f)) continue;
      // nearest first, own lane preferred; support villains and lit fuses matter more
      let s = f.z * 0.5 - Math.abs(f.x - hx) * 0.55 - f.incoming / f.maxHp;
      if ((f.cls === 'medic' || f.cls === 'captain') && f.kind !== 'boss') s += 2.5;
      if (f.cls === 'sniper' && f.strike > 0) s += 3;
      if (f.cls === 'bomber' && f.lit) s += 3;
      if (f.shield > 0 && (style === 'single' || style === 'auto' || style === 'burst')) s -= 2;
      if (f.kind === 'boss') s += this.foes.some((o) => o !== f && !o.dead && o.kind !== 'decoy' && o.z > -7) ? -3 : 4;
      if (f.kind === 'decoy') s += hero % 2 ? 3.5 : -2;
      if (s > top) {
        top = s;
        best = f;
      }
    }
    return best;
  }

  private roll(hero: number, base: number): { damage: number; crit: boolean } {
    const l = this.loadout;
    const crit = this.rnd() < l.critChance + (l.squad[hero] === WHO.ace ? 0.1 : 0);
    return { damage: base * l.damage * (crit ? this.critPower : 1), crit };
  }

  private fire(i: number, target: Foe | Target, stats: ReturnType<typeof getGunStats>) {
    const h = this.heroes[i];
    const foe = target as Foe;
    const thing = this.ground.find(target.id);
    const style = stats.style;
    const hx = this.heroX(i);
    const hz = this.heroZ(i) - 0.9;
    const base = stats.damagePerShot * STYLE_POWER[style];
    h.firing = 0.16;

    if (style === 'rail') {
      const { damage, crit } = this.roll(i, base);
      const dx = foe.x - hx;
      const dz = foe.z - hz;
      const len = Math.hypot(dx, dz) || 1;
      const hits: number[] = [];
      for (const f of [...this.foes]) {
        if (f.dead || f.z > hz) continue;
        const along = ((f.x - hx) * dx + (f.z - hz) * dz) / len;
        const off = Math.abs((f.x - hx) * dz - (f.z - hz) * dx) / len;
        if (along < 0 || off > (f.kind === 'boss' ? 1.8 : 0.8)) continue;
        hits.push(f.id);
        this.hurt(f, damage * (f === foe ? 1 : 0.7), { crit, tap: false, pierce: true, shove: 1.1, hero: i });
      }
      if (thing) this.hitThing(thing, damage);
      const far = 34 / len;
      this.events.push({ t: 'rail', hero: i, tier: stats.tier, tx: hx + dx * far, tz: hz + dz * far, hits });
      return;
    }
    if (style === 'arc') {
      const { damage, crit } = this.roll(i, base);
      const chain = [foe.id];
      if (thing) this.hitThing(thing, damage);
      else this.hurt(foe, damage, { crit, tap: false, pierce: true, shove: 0.3, hero: i });
      let from: Target = foe;
      for (let n = 0; n < 3; n++) {
        let next: Foe | undefined;
        let near = 4.8;
        for (const f of this.foes) {
          if (f.dead || chain.includes(f.id)) continue;
          const d = Math.hypot(f.x - from.x, f.z - from.z);
          if (d < near) {
            near = d;
            next = f;
          }
        }
        if (!next) break;
        chain.push(next.id);
        this.hurt(next, damage * 0.5, { crit: false, tap: false, pierce: true, shove: 0.2, hero: i });
        from = next;
      }
      this.events.push({ t: 'arc', hero: i, tier: stats.tier, chain });
      return;
    }
    if (style === 'beam') {
      h.ramp = Math.min(1, h.ramp + 0.045);
      const { damage, crit } = this.roll(i, base * (1 + h.ramp * 0.45));
      this.events.push({ t: 'beam', hero: i, tier: stats.tier, foe: foe.id, ramp: h.ramp });
      if (thing) this.hitThing(thing, damage);
      else this.hurt(foe, damage, { crit, tap: false, pierce: false, hero: i });
      return;
    }

    const pellets = style === 'spread' ? stats.pellets : 1;
    for (let p = 0; p < pellets; p++) {
      let to = foe;
      const dist = Math.max(1, hz - foe.z);
      if (style === 'spread' && p > 0 && !thing) {
        // Pellets fan out: at range some find a neighbour, some find nothing.
        const side = this.foes.filter((f) => !f.dead && f !== foe && Math.abs(f.x - foe.x) < 2.6 && Math.abs(f.z - foe.z) < 4);
        const stray = Math.min(0.55, Math.max(0, (dist - 5) / 34));
        if (this.rnd() < stray) {
          if (!side.length) continue;
          to = side[Math.floor(this.rnd() * side.length)];
        }
      }
      const { damage, crit } = this.roll(i, base);
      const speed = FLIGHT[style] ?? 46;
      const shot: Shot = {
        id: this.nextId++, style, hero: i, tier: stats.tier, foe: to.id,
        sx: hx, sz: hz, tx: to.x, ty: to.y + 0.9, tz: to.z,
        t: 0, dur: Math.max(0.05, dist / speed), damage, crit,
        bend: style === 'rocket' ? (this.rnd() - 0.5) * 7 : 0,
      };
      if (!thing) to.incoming += damage;
      this.shots.push(shot);
      this.events.push({ t: 'shot', hero: i, style, tier: stats.tier, shot, foe: to.id });
    }
  }

  private updateShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const foe = this.find(s.foe);
      if (foe && !foe.dead) {
        s.tx = foe.x;
        s.tz = foe.z;
        s.ty = foe.y + 0.9;
      }
      s.t += dt;
      if (s.t < s.dur) continue;
      this.shots.splice(i, 1);
      if (foe) foe.incoming = Math.max(0, foe.incoming - s.damage);
      const thing = foe ? undefined : this.ground.find(s.foe);
      if (thing) this.hitThing(thing, s.damage);
      if (s.style === 'rocket') {
        this.events.push({ t: 'blast', fx: 'rocket', x: s.tx, z: s.tz, r: 2.2, tier: s.tier });
        this.rattle(s.tx, s.tz, 2.2, s.damage * 0.5);
        for (const f of [...this.foes]) {
          if (f.dead) continue;
          const d = Math.hypot(f.x - s.tx, f.z - s.tz);
          if (f === foe) this.hurt(f, s.damage, { crit: s.crit, tap: false, pierce: true, shove: 1.4, hero: s.hero });
          else if (d < 2.2) this.hurt(f, s.damage * 0.5, { crit: false, tap: false, pierce: true, shove: 1, hero: s.hero });
        }
        continue;
      }
      if (s.style === 'void') {
        this.vortices.push({ id: this.nextId++, x: s.tx, z: s.tz, t: 0, dur: 0.8, damage: s.damage, tier: s.tier });
        continue;
      }
      let hit = foe && !foe.dead ? foe : undefined;
      if (!hit && !thing) {
        // Target fell first: carry on into whoever stands right behind.
        let near = 2.2;
        for (const f of this.foes) {
          const d = Math.hypot(f.x - s.tx, f.z - s.tz);
          if (!f.dead && d < near) {
            near = d;
            hit = f;
          }
        }
      }
      if (hit) this.hurt(hit, s.damage, { crit: s.crit, tap: false, pierce: false, shove: s.style === 'spread' ? 0.55 : s.style === 'single' ? 0.4 : 0.14, hero: s.hero });
    }
  }

  private updateVortices(dt: number) {
    for (let i = this.vortices.length - 1; i >= 0; i--) {
      const v = this.vortices[i];
      v.t += dt;
      for (const f of this.foes) {
        if (f.dead || f.kind === 'boss') continue;
        const dx = v.x - f.x;
        const dz = v.z - f.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.6 && d > 0.25) {
          const pull = (dt * 4.2) / Math.sqrt(f.mass) / d;
          if (f.cls === 'flyer') {
            f.x += dx * pull;
            f.z += dz * pull;
          } else this.ground.push(f, dx * pull, dz * pull);
        }
      }
      if (v.t < v.dur) continue;
      this.vortices.splice(i, 1);
      this.events.push({ t: 'blast', fx: 'void', x: v.x, z: v.z, r: 2.7, tier: v.tier });
      this.rattle(v.x, v.z, 2.7, v.damage);
      for (const f of [...this.foes]) {
        if (!f.dead && Math.hypot(f.x - v.x, f.z - v.z) < (f.kind === 'boss' ? 3.6 : 2.7)) {
          this.hurt(f, v.damage, { crit: false, tap: false, pierce: true, shove: 0.4 });
        }
      }
    }
  }

  private updateStrikes(dt: number) {
    for (const s of this.strikes) {
      s.t -= dt;
      while (s.t <= 0 && s.left > 0) {
        s.left -= 1;
        s.t += 0.17;
        const row = 4 - s.left;
        const z = -5.5 - row * 4.2;
        const dps = this.dps();
        for (const x of [-2.4 + (row % 2) * 1.2, 1.8 + (row % 2) * 1.2]) {
          this.events.push({ t: 'blast', fx: 'air', x, z, r: 2.6, tier: 1 });
          this.rattle(x, z, 2.6, dps);
        }
        for (const f of [...this.foes]) {
          if (!f.dead) this.hurt(f, dps * (f.kind === 'boss' ? 0.9 : 1.15), { crit: false, tap: false, pierce: true, shove: 1.6 });
        }
      }
    }
    this.strikes = this.strikes.filter((s) => s.left > 0);

    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.t -= dt;
      if (b.t > 0) continue;
      this.bombs.splice(i, 1);
      this.events.push({ t: 'blast', fx: 'bomb', x: b.x, z: b.z, r: 2.9, tier: 1 });
      this.rattle(b.x, b.z, 2.7, b.damage);
      for (const f of [...this.foes]) {
        const d = Math.max(0, Math.hypot(f.x - b.x, f.z - b.z) - (f.kind === 'boss' ? 1.2 : 0));
        if (!f.dead && d < 2.9) this.hurt(f, b.damage * (1 - d * 0.14), { crit: false, tap: false, pierce: true, shove: 2.2 });
      }
    }
  }

  // ---- crates and barrels

  private updateThings(dt: number) {
    for (const t of [...this.ground.things]) {
      if (t.tile !== BARREL) continue;
      if (t.fuse >= 0) {
        t.fuse -= dt;
        if (t.fuse <= 0) this.blowUp(t);
        continue;
      }
      if (this.status !== 'fight' || this.heroes.some((h) => h.keg === t.id)) continue;
      // The squad sets barrels off by itself, but gives a player who is at it the chance to time it better.
      const z = this.ground.thingZ(t);
      let crowd = 0;
      if (z > -this.reach) for (const f of this.foes) if (!f.dead && f.y < 1 && Math.hypot(f.x - t.x, f.z - z) < (f.kind === 'boss' ? 3 : 1.9)) crowd += f.kind === 'minion' ? f.size : 2;
      t.near = crowd >= 1.9 ? t.near + dt : 0;
      if (t.near < (this.steering ? 1 : 0.4)) continue;
      const hero = this.heroes.findIndex((h, i) => h.stun <= 0 && i < this.loadout.tiers.length && this.sees(i, null, t.x, z));
      if (hero >= 0) this.heroes[hero].keg = t.id;
    }
  }

  private hitThing(t: Thing, damage: number) {
    if (!this.ground.things.includes(t)) return;
    const z = this.ground.thingZ(t);
    t.hp -= damage;
    t.flash = 1;
    this.events.push({ t: 'knock', thing: t.id, x: t.x, z, barrel: t.tile === BARREL });
    if (t.hp > 0) return;
    if (t.tile === BARREL) this.blowUp(t);
    else {
      // Now and then somebody has hidden their savings in one.
      const gold = this.rnd() < 0.22 ? Math.max(1, Math.floor(getEnemyGoldValue(this.stage, 'minion') * 0.6 * this.loadout.goldMult)) : 0;
      this.goldOut += gold;
      this.ground.remove(t);
      this.events.push({ t: 'smash', thing: t.id, cell: t.cell, x: t.x, z, barrel: false, gold });
    }
  }

  private blowUp(t: Thing) {
    const z = this.ground.thingZ(t);
    this.ground.remove(t);
    this.events.push({ t: 'smash', thing: t.id, cell: t.cell, x: t.x, z, barrel: true, gold: 0 });
    this.bombs.push({ t: 0, x: t.x, z, damage: this.blastDamage });
  }

  /** What a barrel or a bomber's bag does to whoever stands next to it. */
  private get blastDamage(): number {
    return getEnemyBaseHp(this.stage) * (this.has(WHO.nova) ? 1.35 : 0.9);
  }

  /** An explosion lights the fuse of barrels nearby and splinters crates. */
  private rattle(x: number, z: number, r: number, damage: number) {
    for (const t of [...this.ground.things]) {
      if (Math.hypot(t.x - x, this.ground.thingZ(t) - z) > r + 0.2) continue;
      if (t.tile !== BARREL) this.hitThing(t, damage);
      else if (t.fuse < 0) t.fuse = 0.09 + this.rnd() * 0.08;
    }
  }

  // ---- damage

  private hurt(foe: Foe, raw: number, o: { crit: boolean; tap: boolean; pierce: boolean; shove?: number; hero?: number }) {
    if (foe.dead) return;
    let amount = raw;
    const isBoss = foe.kind === 'boss';
    const lined = Math.abs(foe.x - this.squadX) < LINE_UP + (isBoss ? 0.6 : 0);
    if (lined && !o.tap) amount *= 1.25;
    if (o.hero !== undefined && (isBoss || foe.kind === 'elite') && this.has(WHO.vix)) amount *= 1.1;
    if (isBoss) {
      const b = foe as Boss;
      if (b.move === 'stagger') amount *= 1.6;
      if (b.guard > 0) amount *= 0.2;
    }
    if (foe.kind === 'decoy') {
      // Fakes pop when touched by the player, and only soak up stray bullets otherwise.
      foe.flash = 1;
      if (o.tap) this.poof(foe);
      else {
        foe.hp -= amount;
        if (foe.hp <= 0) this.poof(foe);
      }
      return;
    }
    let onShield = false;
    if (foe.shield > 0 && !o.pierce) {
      onShield = true;
      const soak = Math.min(foe.shield, amount * (o.tap ? 1.6 : 1) * (this.has(WHO.kane) ? 1.5 : 1));
      foe.shield -= soak;
      amount = 0;
      if (foe.shield <= 0) {
        foe.shield = 0;
        foe.stun = 0.9;
        this.events.push({ t: 'shieldBreak', foe: foe.id });
      }
      this.events.push({ t: 'hit', foe: foe.id, amount: soak, crit: false, shield: true, tap: o.tap, lined, boss: false });
    }
    foe.hp -= amount;
    foe.flash = Math.max(foe.flash, o.crit ? 1 : 0.8);
    foe.squash = 1;
    if (o.shove && !isBoss) foe.shove = Math.min(5.5, foe.shove + o.shove / foe.mass);
    if (!onShield) this.events.push({ t: 'hit', foe: foe.id, amount, crit: o.crit, shield: false, tap: o.tap, lined, boss: isBoss });
    if (foe.hp <= 0) this.kill(foe);
  }

  private poof(foe: Foe) {
    foe.dead = true;
    this.events.push({ t: 'poof', foe: foe.id, x: foe.x, z: foe.z });
  }

  private bumpCombo(n: number) {
    this.combo += n;
    if (n > 0 || this.combo > 0) this.comboT = 3;
  }

  get comboBonus(): number {
    return Math.min(0.4, Math.max(0, this.combo - 1) * 0.01);
  }

  private kill(foe: Foe) {
    if (foe.dead) return;
    foe.dead = true;
    this.bumpCombo(1);
    const gold = Math.max(1, Math.floor(foe.gold * this.loadout.goldMult * (this.has(WHO.wyatt) ? 1.12 : 1) * (1 + this.comboBonus)));
    this.goldOut += gold;
    this.events.push({ t: 'kill', foe: foe.id, kind: foe.kind, cls: foe.cls, x: foe.x, y: foe.y, z: foe.z, gold, combo: this.combo });
    this.lowerRifle(foe);
    if (foe.cls === 'captain') {
      const lost = this.foes.filter((o) => !o.dead && o.kind !== 'boss' && !REAR.includes(o.cls) && o.z > -RANGE);
      for (const o of lost) {
        o.hype = 0;
        o.stun = Math.max(o.stun, 1.1);
      }
      if (lost.length) this.events.push({ t: 'panic', ids: lost.map((o) => o.id) });
    }
    if (foe.cls === 'bomber' && foe.kind !== 'boss') {
      this.bombs.push({ t: 0.09, x: foe.x, z: foe.z, damage: this.blastDamage });
    }
    if (foe.kind === 'boss') {
      this.hazards = [];
      this.lobs = [];
      for (const f of this.foes) {
        if (f.dead) continue;
        if (f.kind === 'decoy') this.poof(f);
        else {
          f.hp = 0;
          this.kill(f);
        }
      }
      this.events.push({ t: 'bossDown' });
    }
  }

  private hitWall(percent: number, x: number) {
    if (this.status !== 'fight') return;
    // Villains hit harder every stage; keeping the barricade upgraded cancels that out.
    const guard = this.has(WHO.brick) ? 0.85 : 1;
    const power = 1 + (this.stage - 1) * 0.12;
    const amount = (percent * guard * power) / (1 + this.loadout.fortify * 0.2);
    this.wall = Math.max(0, this.wall - amount);
    this.events.push({ t: 'wall', amount, x });
  }

  private stunHero(i: number, seconds: number, freeze: boolean) {
    const h = this.heroes[i];
    if (!h || h.stun > 0.4) return;
    h.stun = seconds;
    h.frozen = freeze;
    h.burst = 0;
    this.events.push({ t: 'heroHit', hero: i, freeze });
  }

  // ---- villains

  find(id: number): Foe | undefined {
    return this.foes.find((f) => f.id === id);
  }

  private makeFoe(cls: VillainClass, kind: FoeKind, x: number, z: number, hp: number, gold: number): Foe {
    const def = CLASSES[cls];
    return {
      id: this.nextId++, cls, kind, x, y: 0, z, home: x, seed: this.rnd() * 6.28,
      hp, maxHp: hp, shield: 0, maxShield: 0, gold, speed: def.speed * (0.92 + this.rnd() * 0.16), pace: 0, stride: this.rnd() * 3, shove: 0, mass: def.mass,
      size: 1, lean: 1, hx: 0, hz: 1, spawn: 0, flash: 0, squash: 0, strike: 0, timer: def.every * (0.4 + this.rnd() * 0.5), stun: 0, mark: 0, hype: 0, aim: x, incoming: 0, lit: false, dead: false,
    };
  }

  private spawnWave() {
    const { stage, level, rules, ground } = this;
    const base = getEnemyBaseHp(stage);
    this.events.push({ t: 'wave', wave: this.wave });
    if (level.boss) {
      this.spawnBoss(base);
      return;
    }
    const list = composeWave(level, this.wave);
    let hpSum = 0;
    let goldSum = 0;
    for (const c of list) {
      hpSum += CLASSES[c].hp * (1 + (c === 'shield' ? 0 : rules.plate)) + (c === 'shield' ? SHIELD_PART : 0);
      goldSum += CLASSES[c].gold;
    }
    // Where the road keeps villains under fire for longer, they bring more health.
    const exposure = Math.max(0.78, Math.min(1.3, ground.map.exposure[this.wave - 1]));
    const hpK = (HP_UNITS[this.wave - 1] / hpSum) * base * rules.hp * exposure;
    const goldK = (GOLD_UNITS[this.wave - 1] / goldSum) * getEnemyGoldValue(stage, 'minion') * rules.gold;

    const sorted = [...list].sort((a, b) => RANK[a] - RANK[b]);
    const side = this.rnd() < 0.5 ? -1 : 1;
    const [near, far] = rules.muster;
    const taken = new Set<number>();
    sorted.forEach((c, i) => {
      const def = CLASSES[c];
      const place = lineUp(level.formation, i, sorted.length, side);
      const x = clampRoad(place.x * (rules.count > 1 ? 1.1 : 1) + (this.rnd() - 0.5) * 0.8);
      const row = ground.front + near + 0.5 + Math.min(far - near - 1, place.back + this.rnd() * 1.4);
      const at = c === 'flyer' ? { x, z: ground.z(row) } : ground.spot(x, ground.z(row), ground.front + near, ground.front + far, taken);
      const f = this.makeFoe(c, c === 'brute' ? 'elite' : 'minion', at.x, at.z, def.hp * hpK, def.gold * goldK);
      f.size = rules.size;
      f.mass *= rules.size * rules.size;
      f.speed *= rules.speed;
      f.lean = this.leaning(at.x);
      if (c === 'shield') f.shield = f.maxShield = SHIELD_PART * hpK;
      else if (rules.plate) f.shield = f.maxShield = f.hp * rules.plate;
      if (c === 'flyer') f.y = 2.3;
      this.foes.push(f);
      if (!this.met.has(c)) {
        this.met.add(c);
        this.events.push({ t: 'meet', cls: c });
      }
    });
  }

  /** Most villains stay on their side of the road, some would rather cross it. */
  private leaning(x: number): number {
    return this.rnd() < 0.3 ? Math.floor(this.rnd() * 3) : x < -1.4 ? 0 : x > 1.4 ? 2 : 1;
  }

  private updateFoe(f: Foe, dt: number) {
    if (f.kind === 'boss') {
      f.spawn = Math.min(1, f.spawn + dt * 1.6);
      return;
    }
    f.spawn = Math.min(1, f.spawn + dt * 3.2);
    f.pace = 0;
    const flies = f.cls === 'flyer';
    if (f.shove > 0) {
      const back = f.shove * dt * 2.4;
      if (flies) f.z -= back;
      else this.ground.push(f, 0, -back);
      f.shove = Math.max(0, f.shove - dt * 9);
    }
    f.hype = Math.max(0, f.hype - dt);
    if (f.stun > 0) {
      f.stun -= dt;
      this.lowerRifle(f);
      return;
    }
    if (f.kind === 'decoy') return;
    const def = CLASSES[f.cls];
    // Villains jog in from the far end, then settle into their own pace.
    const hurry = f.z < -20 && this.status === 'fight' ? 2.3 : 1;
    let speed = f.speed * hurry * (f.hype > 0 ? 1.7 : 1);
    let stopAt = MELEE_Z + (f.cls === 'brute' ? -0.5 : 0);
    const t = this.time + f.seed;

    if (flies) {
      stopAt = -5.6;
      f.y = 2.3 + Math.sin(t * 2) * 0.18;
      f.x = clampRoad(f.home + Math.sin(t * 0.9) * 2.2);
    }
    if (f.cls === 'gunner' || f.cls === 'sniper') {
      stopAt = f.cls === 'gunner' ? -13 + Math.sin(f.seed) * 1.4 : -14.6 + Math.sin(f.seed) * 1.2;
      // Nobody shoots through a wall: they walk on until they can see the squad.
      stopAt = Math.max(stopAt, 1.2 - this.reach);
      if (f.z >= stopAt - 0.1 && f.z < -7 && this.ground.cover(this.squadX, -0.9, f.x, f.z) >= 0) stopAt = -7;
    }
    if (f.cls === 'medic' || f.cls === 'captain') {
      let front = -99;
      for (const o of this.foes) if (!o.dead && o !== f && !REAR.includes(o.cls)) front = Math.max(front, o.z);
      if (front > -90) stopAt = Math.min(stopAt, front - (f.cls === 'medic' ? 3.2 : 2.2));
    }
    if (f.cls === 'bomber' && f.z > -9.5) {
      f.lit = true;
      speed = f.speed * 1.75;
    }

    if (f.z < stopAt - 0.02) {
      if (flies) f.z += Math.min(speed * dt, stopAt - f.z);
      else {
        speed *= this.ground.pace(f.x, f.z);
        this.ground.walk(f, Math.min(speed * dt, Math.max(stopAt - f.z, 0.01)), dt, f.cls === 'runner' ? Math.sin(t * 2.5) * 1.3 : 0);
      }
      f.pace = speed;
      f.stride += (speed * dt) / f.size;
    }
    const arrived = f.z >= stopAt - 0.1;

    if (f.cls === 'medic') {
      f.timer -= dt;
      if (f.timer <= 0) {
        f.timer = def.every;
        for (const o of this.foes) {
          if (o.dead || o === f || o.kind === 'boss' || o.hp >= o.maxHp || Math.hypot(o.x - f.x, o.z - f.z) > 5.4) continue;
          const amount = Math.min(o.maxHp - o.hp, o.maxHp * 0.1);
          o.hp += amount;
          this.events.push({ t: 'heal', foe: o.id, amount });
        }
      }
      return;
    }
    const troops = f.cls === 'captain' && f.z > -21 ? this.foes.filter((o) => !o.dead && !REAR.includes(o.cls) && Math.hypot(o.x - f.x, o.z - f.z) < 9) : [];
    if (!arrived && !troops.length) {
      f.strike = 0;
      return;
    }
    if (f.cls === 'sniper') {
      this.takeAim(f, dt);
      return;
    }
    if (f.cls === 'bomber') {
      f.dead = true;
      this.events.push({ t: 'blast', fx: 'bomb', x: f.x, z: f.z, r: 2.4, tier: 1 });
      this.events.push({ t: 'poof', foe: f.id, x: f.x, z: f.z });
      this.hitWall(def.wall * f.size * f.size, f.x);
      this.heroes.forEach((_, i) => {
        if (Math.abs(this.heroX(i) - f.x) < 1.4) this.stunHero(i, 1.4, false);
      });
      return;
    }

    f.timer -= dt * (f.hype > 0 ? 1.5 : 1);
    const swing = Math.min(0.62, def.every * 0.5);
    const before = f.strike;
    f.strike = f.timer < swing ? Math.min(1, 1 - f.timer / swing) : 0;
    if (before < 0.72 && f.strike >= 0.72) {
      if (f.cls === 'gunner') {
        const at = Math.floor(this.rnd() * this.heroes.length);
        this.throwLob('shell', f.x, 1.3, f.z + 0.8, this.heroX(at), 1.9);
      } else if (troops.length) {
        for (const o of troops) o.hype = CHARGE;
        this.events.push({ t: 'charge', foe: f.id, ids: troops.map((o) => o.id) });
      } else {
        this.hitWall(def.wall * f.size * f.size, f.x);
        if (flies) {
          let near = -1;
          let d = 2.2;
          this.heroes.forEach((_, i) => {
            const k = Math.abs(this.heroX(i) - f.x);
            if (k < d) {
              d = k;
              near = i;
            }
          });
          if (near >= 0) this.stunHero(near, 1.1, false);
        }
      }
    }
    if (f.timer <= 0) f.timer = troops.length ? ORDER_EVERY : def.every;
  }

  // ---- snipers

  /** Picks a hero, follows them with the red line, then holds it still and fires. */
  private takeAim(f: Foe, dt: number) {
    f.timer -= dt;
    const line = this.hazards.find((h) => h.owner === f.id && !h.landed);
    if (line) {
      if (line.t > LOCKED) {
        const step = 3 * dt;
        line.x += Math.max(-step, Math.min(step, this.heroX(line.hero!) - line.x));
      }
      f.aim = line.x;
      f.strike = 1 - line.t / line.delay;
      return;
    }
    f.strike = 0;
    f.aim += (this.squadX - f.aim) * Math.min(1, dt * 3);
    // Two of them never pull the trigger at once.
    if (f.timer > 0 || this.status !== 'fight' || this.hazards.some((h) => h.owner && h.t > 0)) return;
    f.timer = CLASSES.sniper.every;
    const awake = this.heroes.map((_, i) => i).filter((i) => this.heroes[i].stun <= 0);
    if (!awake.length) return;
    const hero = awake[Math.floor(this.rnd() * awake.length)];
    this.hazards.push({ id: this.nextId++, x: this.heroX(hero), half: 0.28, delay: AIM, t: AIM, fx: 'snipe', freeze: false, landed: false, group: ++this.group, owner: f.id, hero });
    this.events.push({ t: 'aim', foe: f.id, hero });
  }

  private lowerRifle(f: Foe) {
    if (f.cls !== 'sniper') return;
    f.strike = 0;
    this.hazards = this.hazards.filter((h) => h.owner !== f.id || h.landed);
  }

  /** Nobody likes to be stepped on. On the map villains spread out in all directions, at the barricade side by side. */
  private separate(dt: number) {
    const { ground } = this;
    const crowd = this.foes.filter((f) => !f.dead && f.kind !== 'boss' && f.kind !== 'decoy' && f.cls !== 'flyer');
    for (let i = 0; i < crowd.length; i++) {
      const a = crowd[i];
      for (let j = i + 1; j < crowd.length; j++) {
        const b = crowd[j];
        const wide = ((a.cls === 'brute' || b.cls === 'brute' ? 1.7 : 1.15) * (a.size + b.size)) / 2;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(dx) >= wide || Math.abs(dz) >= 1.1) continue;
        if (Math.max(a.z, b.z) > FRONT_Z - 0.7) {
          const push = (wide - Math.abs(dx)) * dt * 3 * (dx >= 0 ? 1 : -1);
          ground.push(a, -push / a.mass, 0);
          ground.push(b, push / b.mass, 0);
          continue;
        }
        const d = Math.hypot(dx, dz) || 0.01;
        const room = wide * 0.85;
        if (d >= room) continue;
        const push = ((room - d) * dt * 3) / d;
        ground.push(a, (-dx * push) / a.mass, (-dz * push) / a.mass);
        ground.push(b, (dx * push) / b.mass, (dz * push) / b.mass);
      }
    }
    for (const f of crowd) ground.settle(f);
  }

  // ---- boss

  private spawnBoss(base: number) {
    const hp = base * ENEMY.boss;
    // Waits in the middle of its arena until the squad has arrived.
    const f = this.makeFoe('brute', 'boss', 0, this.ground.z(20), hp, getEnemyGoldValue(this.stage, 'boss'));
    const boss: Boss = {
      ...f, mass: 99, move: 'enter', k: 0, moveT: 0, moveDur: 1.6, attack: '', callout: '', weak: 0, weakMax: 0, guard: 0, rage: false, vanish: 0,
      wait: 1.4, turn: 0, side: this.rnd() < 0.5 ? -1 : 1, attacks: attacksOf(this.biome),
    };
    this.boss = boss;
    this.foes.push(boss);
    this.bossTimer = BOSS_TIMER_SECONDS;
    this.events.push({ t: 'boss' });
  }

  private setMove(b: Boss, move: BossMove, dur: number) {
    b.move = move;
    b.moveT = 0;
    b.moveDur = dur;
    b.k = 0;
  }

  private updateBoss(b: Boss, dt: number) {
    b.moveT += dt;
    b.k = Math.min(1, b.moveT / b.moveDur);
    b.guard = Math.max(0, b.guard - dt);
    if (this.status === 'fight') this.bossTimer = Math.max(0, this.bossTimer - dt);
    if (!b.rage && b.hp < b.maxHp * 0.35) {
      b.rage = true;
      this.events.push({ t: 'rage' });
    }
    // The clock is a place: when it runs out, the boss stands at the barricade.
    const left = this.bossTimer / BOSS_TIMER_SECONDS;
    const line = -6.4 - left * 5.2;
    b.pace = 0;
    const speed = b.move === 'enter' ? 9 : 1.5;
    if (this.status === 'fight' && (b.move === 'enter' || b.move === 'idle')) {
      const sway = b.move === 'idle' ? Math.sin(this.time * 0.55 + b.seed) * 1.8 : 0;
      const dx = Math.max(-1.5 * dt, Math.min(1.5 * dt, sway - b.x));
      b.x += dx;
      if (b.z < line) {
        const step = Math.min(speed * dt, line - b.z);
        b.z += step;
        b.pace = step / dt;
      }
      b.pace = Math.min(3, Math.max(b.pace, (Math.abs(dx) / dt) * 0.8));
      b.stride += b.pace * dt;
    }

    const { attacks } = b;
    switch (b.move) {
      case 'enter':
        if (b.z >= line - 0.2 && b.k >= 1) this.setMove(b, 'idle', 1);
        break;
      case 'idle':
        b.vanish = Math.max(0, b.vanish - dt * 5);
        b.wait -= dt;
        if (b.wait <= 0 && this.status === 'fight') {
          let def = attacks[b.turn++ % attacks.length];
          // No second crowd while the first is still standing.
          if ((def.kind === 'summon' || def.kind === 'decoys') && this.foes.length > 2) def = attacks[b.turn++ % attacks.length];
          this.windup(b, def);
        }
        break;
      case 'windup': {
        const def = attacks.find((a) => a.id === b.attack)!;
        if (def.kind === 'dash') b.vanish = Math.min(1, b.vanish + dt * 3);
        if (b.k >= 1) {
          b.weak = 0;
          this.strikeNow(b, def);
          this.setMove(b, 'strike', def.kind === 'sweep' ? 1.0 : 0.7);
        }
        break;
      }
      case 'strike':
        b.vanish = Math.max(0, b.vanish - dt * 5);
        if (b.k >= 1) {
          this.setMove(b, 'idle', 1);
          b.wait = b.rage ? 1.7 : 2.9;
        }
        break;
      case 'stagger':
        b.vanish = 0;
        if (b.k >= 1) {
          this.setMove(b, 'idle', 1);
          b.wait = 1.6;
        }
        break;
    }
    if (this.bossTimer <= 0 && this.status === 'fight') {
      this.wall = 0;
      this.events.push({ t: 'wall', amount: 100, x: b.x });
    }
  }

  private windup(b: Boss, def: AttackDef) {
    const dur = b.rage ? 1.3 : 1.6;
    b.attack = def.id;
    b.callout = def.callout;
    // The weak point opens while the boss is busy winding up.
    b.weakMax = b.weak = this.stage <= 10 ? 3 : this.stage <= 60 ? 4 : 5;
    this.setMove(b, 'windup', dur);
    this.events.push({ t: 'windup', attack: def.id, callout: def.callout, dur });
    const group = ++this.group;
    const zone = (x: number, half: number, delay: number) => {
      this.hazards.push({ id: this.nextId++, x, half, delay, t: delay, fx: def.fx ?? 'fist', freeze: !!def.freeze, landed: false, group });
    };
    if (def.kind === 'half') {
      // Aim where the squad stands, unless it is dead centre.
      const side = Math.abs(this.squadX) > 0.5 ? Math.sign(this.squadX) : b.side;
      b.side = -b.side;
      zone(side * 2.45, 2.45, dur + 0.1);
    } else if (def.kind === 'lanes' || def.kind === 'dash') {
      const at = this.squadX;
      zone(clampRoad(at), 1.15, dur + 0.1);
      zone(at > 0 ? 3.7 : -3.7, 1.15, dur + 0.35);
    } else if (def.kind === 'sweep') {
      const from = Math.abs(this.squadX) > 0.5 ? Math.sign(this.squadX) : b.side;
      b.side = -b.side;
      for (let i = 0; i < 6; i++) zone(from * (4.3 - i * 1.02), 0.52, dur + 0.05 + i * 0.09);
    }
  }

  private strikeNow(b: Boss, def: AttackDef) {
    if (def.kind === 'lobs') {
      const n = (def.count ?? 4) + (b.rage ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const at = this.heroX(Math.floor(this.rnd() * this.heroes.length)) + (this.rnd() - 0.5) * 0.8;
        this.throwLob(def.lob ?? 'shell', b.x + (this.rnd() - 0.5) * 2, 4.4, b.z + 1.4, clampRoad(at), 1.75 + i * 0.42);
      }
    } else if (def.kind === 'summon') {
      this.events.push({ t: 'summon' });
      const base = getEnemyBaseHp(this.stage);
      const gold = getEnemyGoldValue(this.stage, 'minion');
      const taken = new Set<number>();
      for (let i = 0; i < (def.count ?? 3); i++) {
        const cls: VillainClass = i % 2 ? 'runner' : 'grunt';
        const row = this.ground.row(b.z);
        const at = this.ground.spot(-2.6 + (5.2 * i) / ((def.count ?? 3) - 1), b.z - 1 + this.rnd(), row - 2, row + 4, taken);
        const f = this.makeFoe(cls, 'minion', at.x, at.z, base * CLASSES[cls].hp * 0.45, gold * 0.4);
        f.lean = this.leaning(at.x);
        this.foes.push(f);
      }
    } else if (def.kind === 'guard') {
      b.guard = 3.4;
    } else if (def.kind === 'decoys') {
      this.events.push({ t: 'summon' });
      const spots = [-2.6, 0, 2.6];
      const mine = Math.floor(this.rnd() * 3);
      spots.forEach((x, i) => {
        if (i === mine) {
          b.x = x;
          return;
        }
        const d = this.makeFoe('brute', 'decoy', x, b.z + (this.rnd() - 0.5), this.dps() * 2.4, 0);
        this.foes.push(d);
      });
    } else if (def.kind === 'dash') {
      b.x = -Math.sign(b.x || 1) * 1.9;
    }
  }

  private stagger(b: Boss) {
    for (const h of this.hazards) h.landed = true;
    this.hazards = [];
    b.guard = 0;
    this.setMove(b, 'stagger', 2.4);
    this.bumpCombo(3);
    this.events.push({ t: 'stagger' });
  }

  private updateHazards(dt: number) {
    let landedGroup = 0;
    let hits = 0;
    for (const h of this.hazards) {
      h.t -= dt;
      if (h.landed || h.t > 0) continue;
      h.landed = true;
      landedGroup = h.group;
      let n = 0;
      this.heroes.forEach((_, i) => {
        if (Math.abs(this.heroX(i) - h.x) < h.half + 0.12) {
          const free = this.heroes[i].stun <= 0;
          this.stunHero(i, h.freeze ? 3.4 : 2.1, h.freeze);
          if (free) n += 1;
        }
      });
      hits += n;
      this.events.push({ t: 'land', hazard: h, hits: n });
      if (n) this.hitWall(1.6 * n, h.x);
      (h as Hazard & { hits?: number }).hits = n;
    }
    if (landedGroup) {
      const mates = this.hazards.filter((h) => h.group === landedGroup);
      if (mates.every((h) => h.landed)) {
        const total = mates.reduce((s, h) => s + ((h as Hazard & { hits?: number }).hits ?? 0), 0);
        if (total === 0) {
          const small = mates[0].fx === 'snipe';
          this.events.push({ t: 'dodge' });
          this.bumpCombo(small ? 1 : 2);
          if (this.steering) for (let i = 0; i < 3; i++) this.skillCd[i] = Math.max(0, this.skillCd[i] - (small ? 0.7 : 2));
        }
      }
    }
    this.hazards = this.hazards.filter((h) => !h.landed || h.t > -0.4);
  }

  private throwLob(fx: LobFx, sx: number, sy: number, sz: number, tx: number, dur: number) {
    const lob: Lob = { id: this.nextId++, fx, sx, sy, sz, tx, t: 0, dur, hp: 1, peak: 5 + this.rnd() * 1.5, x: sx, y: sy, z: sz };
    this.lobs.push(lob);
    this.events.push({ t: 'lob', lob });
  }

  private updateLobs(dt: number) {
    // Byte shoots one down now and then.
    this.intercept -= dt;
    const byte = this.at(WHO.byte);
    if (byte >= 0 && this.intercept <= 0) {
      const lob = this.lobs.find((l) => l.t / l.dur > 0.45);
      if (lob && this.heroes[byte].stun <= 0) {
        this.intercept = 6;
        this.tapLob(lob.id, true);
      }
    }
    for (let i = this.lobs.length - 1; i >= 0; i--) {
      const l = this.lobs[i];
      l.t += dt;
      const k = Math.min(1, l.t / l.dur);
      l.x = l.sx + (l.tx - l.sx) * k;
      l.z = l.sz + (0 - l.sz) * k;
      l.y = l.sy * (1 - k) + 0.6 * k + Math.sin(k * Math.PI) * l.peak * 0.8;
      if (k < 1) continue;
      this.lobs.splice(i, 1);
      this.events.push({ t: 'lobLand', lob: l });
      let hit = 0;
      this.heroes.forEach((_, h) => {
        if (Math.abs(this.heroX(h) - l.tx) < 0.95) {
          this.stunHero(h, l.fx === 'icicle' ? 2.6 : 1.5, l.fx === 'icicle');
          hit += 1;
        }
      });
      this.hitWall(hit ? 2.4 : 1, l.tx);
    }
  }

  // ---- supply drops

  private updateCrates(dt: number) {
    if (this.status === 'fight') this.crateT -= dt;
    if (this.crateT <= 0 && this.stage > 1) {
      this.crateT = 42 + this.rnd() * 16;
      this.crateN += 1;
      const roll = this.rnd();
      const kind: CrateKind = this.wall < 55 ? 'repair' : this.crateN % 3 === 0 ? 'gems' : roll < 0.3 ? 'gun' : 'gold';
      const c: Crate = { id: this.nextId++, kind, x: (this.rnd() * 2 - 1) * 2.5, z: -5.6, y: 11, t: 0, pull: 0 };
      this.crates.push(c);
      this.events.push({ t: 'crate', crate: c });
    }
    for (const c of [...this.crates]) {
      c.t += dt;
      c.y = Math.max(0, c.y - dt * 3.4);
      if (c.y <= 0) {
        // Parking the squad in front of it hooks it in.
        c.pull = Math.abs(c.x - this.squadX) < 0.95 ? c.pull + dt : Math.max(0, c.pull - dt);
        if (c.pull > 0.45) this.openCrate(c);
      }
      if (c.t > 17 || c.z > 4) {
        this.crates = this.crates.filter((k) => k !== c);
        this.events.push({ t: 'crateGone', crate: c });
      }
    }
  }

  private openCrate(c: Crate) {
    this.crates = this.crates.filter((k) => k !== c);
    if (c.kind === 'repair') this.wall = Math.min(100, this.wall + 45);
    this.events.push({ t: 'crateOpen', crate: c });
  }

  // ---- flow

  private checkEnd() {
    if (this.status !== 'fight') return;
    if (this.wall <= 0) {
      const boss = !!this.boss;
      this.status = 'lost';
      this.combo = 0;
      this.hazards = [];
      this.lobs = [];
      this.events.push({ t: 'fail', boss });
      return;
    }
    if (this.foes.some((f) => !f.dead)) return;
    if (this.wave < this.waves) {
      this.wave += 1;
      this.wall = Math.min(100, this.wall + 20);
      this.events.push({ t: 'waveClear' });
      this.beginRun(MOVE_UP, STOP_ROWS * CELL);
      this.ground.moveTo((this.wave - 1) * STOP_ROWS);
      this.spawnWave();
      return;
    }
    this.status = 'won';
    this.hazards = [];
    this.lobs = [];
    this.events.push({ t: 'stageClear' });
  }
}

const clampRoad = (x: number) => Math.max(-EDGE, Math.min(EDGE, x));
