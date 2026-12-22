/**
 * The arena on screen: owns the renderer, the camera and every actor, follows the simulation and
 * turns its events into pictures. Never changes the simulation itself.
 */
import * as THREE from 'three';
import { HEROES, WHO } from '../game/squad';
import { LINE_UP, LOCKED, WALL_Z } from '../game/combat';
import type { CombatEvent, Crate, Hazard, HazardFx, Lob } from '../game/combat';
import { formatNumber, getGunStats } from '../game/data';
import type { ArenaView, GameEngine, PickTarget } from '../game/engine';
import type { BiomeDef } from '../game/types';
import { WORLDS, getBiomeForStage } from '../game/worlds';
import { BARREL } from '../levels/road';
import { FoeActor, RigPool, Wreck } from './actors';
import { BOSS_BODY, bossModel, forgetBosses, poseBoss } from './bosses';
import { Effects, FIRE } from './effects';
import { Environment } from './environment';
import { D, P } from './fx';
import { crateModel, iceBlockModel, lobModel, planeModel, rocketModel, starModel, voidModel, wagonLook, wagonModel } from './gear';
import { HeroActor, HeroMood } from './heroes';
import { Rig, Vec3, clamp, damp, easeInOut, easeOut, lerp, light, lighten, mix } from './kit';
import { Overlay, Project, Spot } from './overlay';
import { Quarry, Terrain, unfolded } from './terrain';
import { forgetVillains } from './villains';

/** High enough to see over the first walls of a map, low enough to see the sky. */
const PITCH = (21 * Math.PI) / 180;
const HOME: Vec3 = [0, 8.8, 11.8];
const FOV = 42;
/** Road half-width that must stay visible next to the squad on narrow screens. */
const FRAME_HALF = 4.75;

const YELLOW = '#ffc928';
const PAPER = '#fff6e3';

/** Where everybody stands on the cover. Whoever is off the ground gets a crate to stand on. */
const COVER_WIDE: Array<{ who: number; x: number; y: number; z: number; yaw: number }> = [
  { who: WHO.ace, x: 0, y: 0, z: 1.9, yaw: 0.08 },
  { who: WHO.sarge, x: -1.14, y: 0, z: 0.6, yaw: -0.2 },
  { who: WHO.raven, x: 1.18, y: 0, z: 0.55, yaw: 0.28 },
  { who: WHO.kane, x: -2.25, y: 0, z: -0.7, yaw: -0.26 },
  { who: WHO.wyatt, x: 2.3, y: 0, z: -0.7, yaw: 0.32 },
  { who: WHO.nova, x: -1.2, y: 1, z: -1.7, yaw: -0.22 },
  { who: WHO.byte, x: 1.24, y: 1, z: -1.7, yaw: 0.28 },
  { who: WHO.brick, x: -2.6, y: 1.35, z: -2.7, yaw: -0.28 },
  { who: WHO.vix, x: 2.6, y: 1.35, z: -2.7, yaw: 0.34 },
  { who: WHO.doc, x: 3.5, y: 0, z: -1.9, yaw: 0.36 },
];
/** Upright screens have no room for a sixth in the front row, so Doc climbs up between Nova and Byte. */
const COVER_TALL = COVER_WIDE.map((c) => (c.who === WHO.doc ? { ...c, x: 0.04, y: 1.25, z: -2.15, yaw: 0.06 } : c));
/** Half the height of the cover camera's view, one step away. */
const COVER_TAN = Math.tan((20 * Math.PI) / 180);

const HAZARD: Record<HazardFx, { color: string; bits: string[]; word: string }> = {
  bullets: { color: '#ff5a3c', bits: ['#ffe14a', '#ffffff'], word: 'RATATA!' },
  fist: { color: '#ff5a3c', bits: ['#c9d3e6', '#ffc98a'], word: 'WHAM!' },
  slime: { color: '#5fd13a', bits: ['#8bf05a', '#3fae2a'], word: 'SPLORCH!' },
  blade: { color: '#ff3b6b', bits: ['#ffffff', '#9ff3ff'], word: 'SLASH!' },
  lava: { color: '#ff6a1f', bits: ['#ffd23c', '#ff6a1f', '#8a2a1c'], word: 'FWOOM!' },
  ice: { color: '#3fb8ff', bits: ['#e8fbff', '#8fe3ff'], word: 'KRRRK!' },
  broadside: { color: '#ff5a3c', bits: ['#ffb347', '#fff6e3'], word: 'BA-BOOM!' },
  sand: { color: '#e8a23a', bits: ['#ffe0a0', '#d9a04a'], word: 'SHUNK!' },
  beam: { color: '#ff5fd2', bits: ['#ffd0f4', '#ffffff'], word: 'VZZZT!' },
  doom: { color: '#a13bff', bits: ['#e0b8ff', '#ff5fd2'], word: 'DOOM!' },
  snipe: { color: '#ff3b2e', bits: ['#ffe14a', '#ffffff'], word: 'BLAM!' },
};

const SMALL_WORDS = ['POW!', 'BAM!', 'BOP!', 'WHAP!', 'BIFF!', 'BONK!'];
const BIG_WORDS = ['KRAK!', 'WHAM!', 'KA-POW!', 'SMASH!', 'CRUNCH!'];
const pickOne = (list: string[]) => list[Math.floor(Math.random() * list.length)];

const CRATE_COLOR: Record<Crate['kind'], string> = { gold: '#ffc928', gems: '#b48bff', repair: '#5fe07a', gun: '#ff7a5c' };

interface CameraShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

interface Plate {
  angle: number;
  speed: number;
  down: boolean;
}

const vA = new THREE.Vector3();
const vB = new THREE.Vector3();
const vC = new THREE.Vector3();
const OFF: Spot = { x: 0, y: 0, s: 0 };

/** True when this browser can draw the arena at all. */
export function canDraw(): boolean {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    probe?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!probe;
  } catch {
    return false;
  }
}

export class Stage3D implements ArenaView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 190);
  private readonly overlay: Overlay;
  private readonly fx: Effects;
  private readonly pool: RigPool;
  private readonly gear: RigPool;
  private env: Environment | null = null;
  private quarry: Quarry | null = null;
  private terrain: Terrain | null = null;
  /** maps the squad has just left, folding flat */
  private folding: Terrain[] = [];
  /** which of the ground's maps is on the table, 0 for none */
  private mapSeen = 0;
  private things = new Map<number, { rig: Rig; key: string; jolt: number }>();
  private mist = 0;

  private heroes: HeroActor[] = [];
  private squadSize = 0;
  private foes = new Map<number, FoeActor>();
  private wrecks: Wreck[] = [];
  private doomed: Array<{ actor: FoeActor; t: number; next: number }> = [];
  private lobs = new Map<number, { rig: Rig; key: string; spin: THREE.Vector3 }>();
  private crates = new Map<number, { rig: Rig; key: string; landed: number }>();
  private rockets = new Map<number, { rig: Rig; key: string }>();
  private holes = new Map<number, { rig: Rig; key: string }>();
  private ice: Array<Rig | null> = [];
  private origins = new Map<number, THREE.Vector3>();
  private beams = new Map<number, { foe: number; tier: number; ramp: number; t: number }>();

  private wagon: Rig | null = null;
  private wagonKind = -1;
  private plates: Plate[] = Array.from({ length: 5 }, () => ({ angle: 0, speed: 0, down: false }));
  private wagonKick = 0;
  private wallSeen = 100;

  private star: Rig;
  private plane: Rig;
  private planeT = 9;
  private coverBoss: { rig: Rig; key: string; biome: BiomeDef } | null = null;
  private coverCrates: Rig[] = [];

  private w = 1;
  private h = 1;
  /** CSS pixels per world unit at distance 1 */
  private unit = 500;
  private quality = 1;
  private frames = 0;
  private spent = 0;
  /** mean frame time before the last drop in resolution, 0 if there is nothing to compare */
  private before = 0;
  private holdOff = 0;
  private lost = false;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  private time = 0;
  private lastTravel = 0;
  private mono = 0;
  private camX = 0;
  private punch = 0;
  private intro = 0;
  private bossFocus = 0;
  private readonly focusAt = new THREE.Vector3();
  private runBlend = 0;
  private cover = 1;
  private party = 0;
  private wordGap = 0;
  private sparkBudget = 0;

  constructor(
    private readonly engine: GameEngine,
    private readonly host: HTMLElement,
    canvas: HTMLCanvasElement,
    letters: HTMLCanvasElement
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.overlay = new Overlay(letters);
    this.fx = new Effects(this.scene);
    this.pool = new RigPool(this.scene);
    this.gear = new RigPool(this.scene);
    this.star = this.gear.take('star', starModel);
    this.star.shadow = false;
    this.star.group.visible = false;
    this.plane = this.gear.take('plane', planeModel);
    this.plane.group.visible = false;
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.setScene(engine.combat.biome);
    this.warmUp();
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
  };

  private onRestored = () => {
    this.lost = false;
  };

  /** Compiles every shader up front, so the first explosion does not stutter. */
  private warmUp() {
    const { combat } = this.engine;
    const rigs = [this.gear.take('warm', () => crateModel('gold')), this.pool.take('warm-boss', () => bossModel(combat.biome))];
    // Shaders are thrown away together with the last thing that uses them, so one map stays behind the scenes.
    const spare = new Terrain(combat.ground.map, this.quarry!);
    spare.group.visible = false;
    this.scene.add(spare.group);
    this.renderer.compile(this.scene, this.camera);
    this.gear.give('crate-gold', rigs[0]);
    this.pool.give(`${this.engine.combat.biome.stageStart}:boss`, rigs[1]);
  }

  // ---------------------------------------------------------------- size and quality

  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.w = w;
    this.h = h;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.max(0.6, dpr * this.quality);
    this.renderer.setPixelRatio(px);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    light.uRes.value.set(w, h);
    light.uDot.value = clamp(Math.min(w, h) / 110, 3.6, 5.2) * px;
    light.uInkPx.value = clamp(Math.min(w, h) / 460, 0.72, 1.15);
    this.overlay.resize(w, h, dpr);
  }

  /** Steps the resolution down on machines that cannot keep up. */
  private measure(dt: number) {
    if (dt > 0.1) return;
    this.frames += 1;
    this.spent += dt;
    if (this.frames < 90) return;
    const mean = this.spent / this.frames;
    this.frames = 0;
    this.spent = 0;
    if (this.holdOff > 0) {
      this.holdOff -= 1;
      return;
    }
    if (this.before && mean > this.before * 0.93) {
      // Fewer pixels made no difference, so something else sets the pace, such as a 30 Hz battery mode.
      this.setQuality(this.quality / 0.78);
      this.before = 0;
      this.holdOff = 40;
    } else if (mean > 1 / 40 && this.quality > 0.5) {
      this.setQuality(this.quality * 0.78);
      this.before = mean;
    } else this.before = 0;
  }

  private setQuality(q: number) {
    this.quality = clamp(q, 0.48, 1);
    this.fx.particles.density = clamp(this.quality, 0.5, 1);
    this.resize();
  }

  // ---------------------------------------------------------------- the frame

  frame(dt: number, simDt: number, events: CombatEvent[]) {
    if (this.lost) return;
    this.measure(dt);
    const { combat, phase } = this.engine;
    if (this.env?.def !== combat.biome) this.setScene(combat.biome);

    const live = phase === 'PAUSED' ? 0 : simDt;
    this.time += live;
    light.uTime.value = this.time;
    let roadStep = combat.travel - this.lastTravel;
    this.lastTravel = combat.travel;
    if (roadStep < 0 || roadStep > 6) roadStep = 0;

    this.sparkBudget = 14;
    this.wordGap -= live;
    this.party = Math.max(0, this.party - dt);
    this.mono += ((combat.frozen ? 1 : 0) - this.mono) * damp(14, dt);

    this.fx.begin();
    this.syncMap(live, roadStep);
    this.syncCover(live);
    this.syncHeroes(live, roadStep);
    for (const e of events) this.on(e);
    this.syncFoes(live);
    this.syncThings(live);
    this.syncWagon(live);
    this.syncShots(live);
    this.syncLobs(live);
    this.syncCrates(live);
    this.syncGround();
    this.syncPlane(live);
    this.wrecks = this.wrecks.filter((k) => k.update(live, roadStep));
    this.fx.update(live, roadStep);
    this.fx.end();

    this.moveCamera(phase === 'PAUSED' ? 0 : dt);
    light.uFog.value.set(mix(this.env!.palette.fog, '#f7f5ee', this.mono));
    this.renderer.setClearColor(light.uFog.value, 1);
    this.env!.update(combat.travel, this.camera.position.x, this.mono);
    this.renderer.render(this.scene, this.camera);
    this.letter(phase === 'PAUSED' ? 0 : dt);
  }

  private setScene(biome: BiomeDef) {
    this.dropActors();
    this.env?.dispose();
    this.pool.empty();
    this.quarry?.dispose();
    forgetVillains(biome.stageStart);
    forgetBosses(biome.stageStart);
    this.quarry = new Quarry(biome);
    this.env = new Environment(biome);
    this.scene.add(this.env.group);
    this.env.applyLight();
    this.renderer.setClearColor(this.env.palette.fog, 1);
    this.lastTravel = this.engine.combat.travel;
  }

  private dropActors() {
    for (const a of this.foes.values()) a.release();
    this.foes.clear();
    for (const d of this.doomed) d.actor.release();
    this.doomed.length = 0;
    for (const w of this.wrecks) w.cancel();
    this.wrecks.length = 0;
    if (this.coverBoss) this.pool.give(this.coverBoss.key, this.coverBoss.rig);
    this.coverBoss = null;
    for (const t of this.things.values()) this.pool.give(t.key, t.rig);
    this.things.clear();
    this.clearMaps();
    this.fx.clear();
    this.overlay.clear();
  }

  // ---------------------------------------------------------------- the map

  private clearMaps() {
    this.terrain?.dispose();
    this.terrain = null;
    for (const t of this.folding) t.dispose();
    this.folding.length = 0;
    this.mapSeen = 0;
  }

  /** Rolls out the map of a level while the one before folds flat. */
  private syncMap(dt: number, roadStep: number) {
    const { combat, phase } = this.engine;
    const { ground } = combat;
    if (phase === 'TITLE') {
      if (this.mapSeen) this.clearMaps();
    } else if (ground.serial !== this.mapSeen) {
      if (this.terrain) this.folding.push(this.terrain);
      this.terrain = new Terrain(ground.map, this.quarry!);
      this.scene.add(this.terrain.group);
      this.mapSeen = ground.serial;
    }
    this.terrain?.update(dt, ground.z(0), this.mono, combat.status === 'won');
    this.folding = this.folding.filter((t) => {
      t.update(dt, t.group.position.z + roadStep, this.mono, true);
      if (t.closed < 1) return true;
      t.dispose();
      return false;
    });
    const thick = phase !== 'TITLE' && combat.level.twist === 'fog' ? 1 : 0;
    this.mist = Math.abs(thick - this.mist) < 0.002 ? thick : this.mist + (thick - this.mist) * damp(1.5, dt);
    this.env!.setMist(this.mist);
  }

  /** Crates to shoot to pieces, and barrels nobody should stand next to. */
  private syncThings(dt: number) {
    const { ground } = this.engine.combat;
    const { terrain, quarry, fx } = this;
    const live = new Set<number>();
    for (const t of terrain ? ground.things : []) {
      const z = ground.thingZ(t);
      const up = unfolded(terrain!.age, z, (t.cell * 0.618) % 1, terrain!.closed);
      if (up < 0.02) continue;
      live.add(t.id);
      const barrel = t.tile === BARREL;
      let r = this.things.get(t.id);
      if (!r) {
        const key = barrel ? 'barrel' : 'breakable';
        r = { key, rig: this.pool.take(key, () => (barrel ? quarry!.barrel : quarry!.crate)), jolt: 0 };
        this.things.set(t.id, r);
      }
      r.jolt = Math.max(0, r.jolt - dt * 4.5);
      const lit = t.fuse >= 0;
      const wobble = Math.sin(this.time * 52 + t.id) * (lit ? 0.7 : r.jolt);
      const fat = lit ? 1.12 + Math.sin(this.time * 44) * 0.08 : 1;
      const { root } = r.rig;
      root.position.set(t.x + wobble * 0.045, 0, z);
      root.rotation.set(0, barrel ? t.cell * 0.9 : ((t.cell * 7) % 5) * 0.08 - 0.16, wobble * 0.08);
      root.scale.set(fat * Math.min(1, up * 1.5), fat * up, fat * Math.min(1, up * 1.5));
      r.rig.look.uFlash.value = lit ? (Math.sin(this.time * 60) > 0 ? 0.75 : 0) : Math.min(1, t.flash);
      // Red stays red, even while everything else is frozen in black and white.
      r.rig.look.uMono.value = barrel ? 0 : this.mono;
      r.rig.sync();
      if (barrel && (t.near > 0.15 || lit || t.mark > 0)) {
        const size = 1.05 + Math.sin(this.time * 11) * 0.12;
        fx.decals.add(D.focus, t.x, z, size, size, '#ff4b3e', 0, 1, 0);
      } else if (t.mark > 0) fx.decals.add(D.focus, t.x, z, 0.85, 0.85, YELLOW, 0, Math.min(1, t.mark), 0);
      if (lit && Math.random() < dt * 40) {
        fx.particles.emit(t.x + 0.1, 1.1, z, { shape: P.spark, colors: ['#ffe14a', '#ff8a2a'], count: 1, size: [0.24, 0.42], life: [0.12, 0.26], speed: [1, 3], up: 2 });
      }
    }
    for (const [id, r] of this.things) {
      if (live.has(id)) continue;
      this.pool.give(r.key, r.rig);
      this.things.delete(id);
    }
  }

  /** Where to aim at a villain, a crate or a barrel. */
  private target(id: number, out: THREE.Vector3): THREE.Vector3 | null {
    const a = this.foes.get(id);
    if (a) return out.set(a.x, a.y + a.height * 0.5, a.z + (a.big ? 0.9 : 0.25));
    const { ground } = this.engine.combat;
    const t = ground.find(id);
    return t ? out.set(t.x, 0.6, ground.thingZ(t) + 0.35) : null;
  }

  // ---------------------------------------------------------------- squad

  private get mood(): HeroMood {
    if (this.engine.phase === 'TITLE') return 'pose';
    if (this.engine.phase === 'VICTORY') return 'cheer';
    const { status } = this.engine.combat;
    return status === 'run' ? 'run' : status === 'won' ? 'cheer' : status === 'lost' ? 'stun' : 'fight';
  }

  private syncHeroes(dt: number, roadStep: number) {
    const { combat, squadTiers, phase } = this.engine;
    const onCover = phase === 'TITLE';
    const cast = this.coverCast;
    const count = onCover ? cast.length : combat.heroes.length;
    const mood = this.mood;
    if (onCover) this.squadSize = 0;

    if (!onCover) for (const extra of this.heroes.splice(5)) extra.dispose();

    for (let i = 0; i < Math.max(5, count); i++) {
      if (i >= count) {
        this.heroes[i]?.setVisible(false);
        this.melt(i);
        continue;
      }
      const spot = cast[i];
      const who = onCover ? spot.who : combat.loadout.squad[i];
      const swapped = !!this.heroes[i] && this.heroes[i].index !== who;
      if (swapped) this.heroes[i].dispose();
      if (swapped || !this.heroes[i]) this.heroes[i] = new HeroActor(who, this.scene);
      const actor = this.heroes[i];
      const tier = onCover ? HEROES[spot.who].prop : squadTiers[i];
      if (!tier) actor.disarm();
      else if (actor.tier !== tier) {
        const better = !onCover && this.squadSize > i && tier > actor.tier;
        actor.equip(tier, better);
        if (better) {
          const stats = getGunStats(tier);
          this.fx.particles.emit(combat.heroX(i), 1.1, combat.heroZ(i), { shape: P.star, colors: [stats.color, YELLOW], count: 5, size: [0.25, 0.42], life: [0.35, 0.6], speed: [1.5, 3], up: 2.4, gravity: 5 });
        }
      }
      actor.setVisible(true);

      if (onCover) {
        const s = this.coverSpread;
        actor.update(dt, this.time, { x: spot.x * s, y: spot.y, z: spot.z, vx: 0, yaw: spot.yaw, mood, firing: false });
        continue;
      }
      if (this.squadSize > 0 && (swapped || i >= this.squadSize)) this.welcome(i, actor);
      const h = combat.heroes[i];
      const x = combat.heroX(i);
      const z = combat.heroZ(i);
      actor.update(dt, this.time, {
        x,
        z,
        vx: combat.squadV,
        yaw: h.aim,
        mood: mood === 'fight' || mood === 'run' ? (h.frozen ? 'frozen' : h.stun > 0 ? 'stun' : mood) : mood,
        firing: h.firing > 0,
      });
      if (h.frozen) this.encase(i, x, z);
      else this.melt(i);
      if (combat.skillOn[1] > 0 && Math.random() < dt * 14) {
        this.fx.particles.emit(x, 0.3, z, { shape: P.spark, colors: ['#ffe14a', '#ff8a2a'], count: 1, size: [0.3, 0.5], life: [0.25, 0.4], up: 4, spread: 0.7 });
      }
      if (mood === 'run' && roadStep > 0 && Math.random() < dt * 9) this.fx.dust(x, z + 0.2, 1, 0.22);
    }
    if (!onCover) this.squadSize = count;
  }

  /** A new member drops in from above. */
  private welcome(i: number, actor: HeroActor) {
    actor.dropIn();
    const x = this.engine.combat.heroX(i);
    this.fx.later(0.45, () => {
      this.fx.dust(x, 0.2, 7, 0.45);
      this.fx.mark(D.shock, x, 0.1, 1.5, '#ffffff', 0.35);
      this.fx.shake(0.25);
      this.overlay.word('TA-DA!', x, 2.6, 0, { size: 24 });
    });
  }

  private encase(i: number, x: number, z: number) {
    const rig = (this.ice[i] ??= this.gear.take('ice', iceBlockModel));
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = i * 0.4;
    rig.sync();
  }

  private melt(i: number) {
    const rig = this.ice[i];
    if (!rig) return;
    this.gear.give('ice', rig);
    this.ice[i] = null;
  }

  // ---------------------------------------------------------------- cover

  /** Title beside the art, as in the stylesheet. Otherwise it sits above. */
  private get coverWide(): boolean {
    return this.w / this.h >= 1.2;
  }

  private get coverCast() {
    return this.coverWide ? COVER_WIDE : COVER_TALL;
  }

  private get coverSpread(): number {
    const aspect = this.w / this.h;
    return this.coverWide ? clamp(0.78 + aspect * 0.09, 0.9, 0.98) : clamp(0.66 + aspect * 0.42, 0.84, 1);
  }

  private syncCover(dt: number) {
    if (this.engine.phase !== 'TITLE') {
      if (this.coverBoss) {
        this.pool.give(this.coverBoss.key, this.coverBoss.rig);
        this.coverBoss = null;
        for (const rig of this.coverCrates) this.gear.give('crate-gun', rig);
        this.coverCrates = [];
      }
      return;
    }
    const biome = this.engine.combat.biome;
    if (!this.coverBoss) {
      const key = `${biome.stageStart}:boss`;
      this.coverBoss = { key, biome, rig: this.pool.take(key, () => bossModel(biome)) };
    }
    const sway = Math.sin(this.time * 0.35);
    // Short bosses stand on something behind the crates, so that their face clears the squad.
    const body = BOSS_BODY[biome.headgear];
    const lift = Math.max(0, (this.coverWide ? 6 : 6.3) - body.height * body.scale);
    poseBoss(
      this.coverBoss.rig,
      biome.headgear,
      { x: sway * 0.35, y: lift, z: -7.4, yaw: sway * 0.1, stride: 0, speed: 0, move: 'windup', k: 0.42 + 0.12 * Math.sin(this.time * 0.9), flash: 0, squash: 0, rage: false, frozen: false, vanish: 0 },
      this.time,
      dt
    );
    this.coverBoss.rig.look.uTintAmt.value = 0;
    const raised = this.coverCast.filter((c) => c.y > 0);
    while (this.coverCrates.length < raised.length) this.coverCrates.push(this.gear.take('crate-gun', () => crateModel('gun')));
    for (const rig of this.coverCrates.splice(raised.length)) this.gear.give('crate-gun', rig);
    this.coverCrates.forEach((rig, i) => {
      const spot = raised[i];
      rig.root.position.set(spot.x * this.coverSpread, 0, spot.z);
      rig.root.rotation.y = i % 2 ? -0.25 : 0.3;
      rig.root.scale.setScalar(spot.y * 1.17);
      rig.get('chute')!.scale.setScalar(0.0001);
      rig.sync();
    });
  }

  // ---------------------------------------------------------------- villains

  private syncFoes(dt: number) {
    const { combat } = this.engine;
    const { fx } = this;
    for (const a of this.foes.values()) a.seen = false;
    const taunt = combat.status === 'lost';
    for (const f of combat.foes) {
      let a = this.foes.get(f.id);
      if (!a) {
        a = new FoeActor(this.pool, f, combat.biome);
        this.foes.set(f.id, a);
      }
      a.seen = true;
      a.update(dt, this.time, combat.frozen, taunt, combat.squadX);
      if (f.lit && Math.random() < dt * 22) {
        this.fx.particles.emit(f.x, 1.5, f.z + 0.4, { shape: P.spark, colors: ['#ffe14a', '#ff8a2a'], count: 1, size: [0.2, 0.36], life: [0.12, 0.24], speed: [1, 3] });
      }
      if (f.hype > 0 && f.pace > 0 && Math.random() < dt * 11) fx.dust(f.x, f.z - 0.4, 1, 0.36);
      if (f.cls === 'flyer' && f.kind === 'minion' && Math.random() < dt * 9) {
        this.fx.particles.emit(f.x, f.y + 0.2, f.z - 0.4, { shape: P.puff, colors: ['#fff6e3'], count: 1, size: [0.2, 0.3], life: [0.25, 0.4], grow: 0.3, push: [0, -2, 0] });
      }
    }
    for (const [id, a] of this.foes) {
      if (a.seen) continue;
      // Gone without a fight: the stage was restarted.
      this.fx.dust(a.x, a.z, 4, 0.5);
      a.release();
      this.foes.delete(id);
    }

    const b = combat.boss;
    this.star.group.visible = !!b && b.weak > 0;
    if (b && b.weak > 0) {
      this.weakSpot(vA);
      this.star.root.position.copy(vA);
      this.star.root.rotation.set(-0.2, 0, this.time * 1.8);
      this.star.root.scale.setScalar(0.95 + Math.sin(this.time * 12) * 0.12);
      this.star.sync();
    }

    for (let i = this.doomed.length - 1; i >= 0; i--) {
      const d = this.doomed[i];
      const f = d.actor.foe;
      d.t += dt;
      f.flash = Math.sin(d.t * 90) > 0 ? 0.9 : 0;
      d.actor.update(dt, this.time, false, false, combat.squadX);
      if (d.t > d.next) {
        d.next += 0.05;
        this.fx.explode(f.x + (Math.random() - 0.5) * 2.4, 0.8 + Math.random() * d.actor.height * 0.8, f.z + 1.2, 1.1, { ...FIRE, scorch: false, shake: 0.14 });
      }
      if (d.t < 0.24) continue;
      this.doomed.splice(i, 1);
      this.wrecks.push(d.actor.shatter(0, -3, 1.7));
      this.fx.explode(f.x, 1.6, f.z, 4.4, { ...FIRE, shake: 0.7 });
      this.fx.mark(D.shock, f.x, f.z, 9, YELLOW, 0.6);
      this.fx.coins(f.x, 2.4, f.z, 26);
      this.fx.confetti(f.x, 3, f.z, 40);
      fx.later(0.05, () => this.overlay.word('K.O.!', f.x, d.actor.height * 0.95, f.z, { size: 66, dur: 1.3 }));
      this.overlay.whiteFlash(this.calm.matches ? 0.2 : 0.7);
    }
  }

  /** The boss's glowing weak point in front of its chest. */
  private weakSpot(out: THREE.Vector3): THREE.Vector3 {
    const b = this.engine.combat.boss!;
    const body = BOSS_BODY[this.engine.combat.biome.headgear];
    return out.set(b.x, body.height * body.scale * 0.52, b.z + body.scale * 0.95);
  }

  // ---------------------------------------------------------------- barricade

  private syncWagon(dt: number) {
    const { combat, phase } = this.engine;
    const look = wagonLook(combat.loadout.fortify);
    if (look !== this.wagonKind) {
      if (this.wagon) this.gear.give(`wagon${this.wagonKind}`, this.wagon);
      this.wagon = this.gear.take(`wagon${look}`, () => wagonModel(look));
      this.wagonKind = look;
    }
    const rig = this.wagon!;
    rig.group.visible = phase !== 'TITLE';
    if (phase === 'TITLE') return;

    const { wall } = combat;
    const order = [1, 3, 0, 4, 2];
    const broken = wall <= 0 ? 5 : Math.min(4, Math.floor((100 - wall) / 20 + 0.001));
    if (wall > this.wallSeen + 14) {
      this.fx.particles.emit(0, 0.8, WALL_Z, { shape: P.cross, colors: ['#5fe07a'], count: 9, size: [0.3, 0.45], life: [0.5, 0.9], up: 2, spread: 4 });
    }
    this.wallSeen = wall;
    this.wagonKick = Math.max(0, this.wagonKick - dt * 5);

    const running = combat.status === 'run';
    const body = rig.get('body')!;
    body.position.set((Math.random() - 0.5) * this.wagonKick * 0.12, running ? Math.abs(Math.sin(this.time * 17)) * 0.05 : 0, 0);
    body.rotation.x = this.wagonKick * 0.12;
    this.plates.forEach((p, i) => {
      const down = order.indexOf(i) < broken;
      if (down && !p.down) {
        p.speed = 7;
        const x = (i - 2) * 1.83;
        this.fx.particles.emit(x, 0.7, WALL_Z, { shape: P.shard, colors: ['#c98a4b', '#8fa3bd', '#fff6e3'], count: 8, size: [0.18, 0.34], life: [0.5, 0.9], speed: [1, 4], up: 4, gravity: 17, bounce: true, turn: 16 });
        this.fx.dust(x, WALL_Z, 4, 0.4);
      }
      p.down = down;
      const goal = down ? 1.22 : 0;
      p.speed += ((goal - p.angle) * 130 - p.speed * 11) * dt;
      p.angle = clamp(p.angle + p.speed * dt, -0.5, 1.5);
      const plate = rig.get(`p${i}`)!;
      plate.rotation.x = -p.angle;
      plate.position.y = 0.62 - Math.max(0, p.angle) * 0.33;
      plate.position.z = -0.06 - Math.max(0, p.angle) * 0.26;
    });
    for (let i = 0; i < 4; i++) rig.get(`w${i}`)!.rotation.x = combat.travel / 0.26;
    rig.get('flag')!.rotation.set(0, Math.sin(this.time * 3.1) * 0.22 + (running ? 0.5 : 0), 0);
    rig.root.position.set(0, 0, WALL_Z);
    rig.sync();
  }

  // ---------------------------------------------------------------- bullets, bombs, boxes

  private syncShots(dt: number) {
    const { combat } = this.engine;
    const { lines, particles } = this.fx;
    const live = new Set<number>();
    for (const s of combat.shots) {
      live.add(s.id);
      const from = this.origins.get(s.id) ?? this.heroes[s.hero]?.muzzle;
      if (!from) continue;
      const stats = getGunStats(s.tier);
      const k = clamp(s.t / s.dur, 0, 1);
      if (s.style === 'rocket') {
        const at = this.arcPoint(vA, from, s, k);
        const nose = this.arcPoint(vB, from, s, Math.min(1, k + 0.06));
        let r = this.rockets.get(s.id);
        if (!r) {
          const key = `rocket-${stats.color}`;
          r = { key, rig: this.gear.take(key, () => rocketModel(stats.color)) };
          this.rockets.set(s.id, r);
        }
        r.rig.root.position.copy(at);
        if (nose.distanceToSquared(at) > 0.0001) r.rig.root.lookAt(nose);
        r.rig.root.scale.setScalar(1.25);
        r.rig.sync();
        if (Math.random() < dt * 70) particles.emit(at.x, at.y, at.z + 0.3, { shape: P.puff, colors: ['#fff6e3', '#ffd9a8'], count: 1, size: [0.2, 0.3], life: [0.22, 0.4], grow: 0.24 });
        continue;
      }
      if (s.style === 'void') {
        const at = vA.set(lerp(from.x, s.tx, k), lerp(from.y, 1, k) + Math.sin(k * Math.PI) * 0.9, lerp(from.z, s.tz, k));
        this.hole(s.id, stats.color, at, 0.85);
        if (Math.random() < dt * 40) particles.emit(at.x, at.y, at.z, { shape: P.spark, colors: [stats.color, stats.accent], count: 1, size: [0.2, 0.4], life: [0.2, 0.35], spread: 0.4 });
        continue;
      }
      // Pellets to the same villain are nudged apart so a volley looks like a volley.
      const off = ((s.id * 7.31) % 1) - 0.5;
      const offY = ((s.id * 3.77) % 1) - 0.5;
      const wide = s.style === 'spread' ? 1 : 0.25;
      vC.set(s.tx + off * wide, s.ty + offY * wide * 0.8, s.tz);
      const len = s.style === 'spread' ? 1.1 : s.style === 'single' ? 2.3 : 1.7;
      const dist = Math.max(0.5, from.distanceTo(vC));
      vA.lerpVectors(from, vC, Math.max(0, k - len / dist));
      vB.lerpVectors(from, vC, k);
      const fat = (s.style === 'single' ? 0.15 : s.style === 'burst' ? 0.12 : 0.1) * (s.crit ? 1.4 : 1);
      lines.add(vA, vB, fat * 0.3, fat, s.crit ? '#ff6a4d' : stats.color);
    }

    for (const v of combat.vortices) {
      live.add(v.id);
      const stats = getGunStats(v.tier);
      const k = clamp(v.t / v.dur, 0, 1);
      this.hole(v.id, stats.color, vA.set(v.x, 1 + Math.sin(this.time * 9) * 0.06, v.z), 0.9 + easeOut(k) * 1.5);
      this.fx.decals.add(D.target, v.x, v.z, 3.4, 3.4, stats.color, k, 0.75, 0);
      if (Math.random() < dt * 60) {
        const a = Math.random() * Math.PI * 2;
        particles.emit(v.x + Math.cos(a) * 3, 0.6 + Math.random(), v.z + Math.sin(a) * 3, { shape: P.spark, colors: [stats.color, '#ffffff'], count: 1, size: [0.25, 0.45], life: [0.28, 0.34], push: [-Math.cos(a) * 9, 0, -Math.sin(a) * 9] });
      }
    }

    for (const [hero, b] of this.beams) {
      b.t -= dt;
      const from = this.heroes[hero]?.muzzle;
      if (b.t <= 0 || !from || !this.target(b.foe, vB)) {
        this.beams.delete(hero);
        continue;
      }
      const stats = getGunStats(b.tier);
      const w = 0.12 + b.ramp * 0.13 + Math.sin(this.time * 60) * 0.02;
      lines.add(from, vB, w * 0.75, w, stats.color);
      if (Math.random() < dt * 40) this.fx.impact(vB.x, vB.y, vB.z, stats.color, b.ramp > 0.6);
    }

    for (const id of this.origins.keys()) if (!live.has(id)) this.origins.delete(id);
    this.sweep(this.rockets, live);
    this.sweep(this.holes, live);
  }

  private arcPoint(out: THREE.Vector3, from: THREE.Vector3, s: { tx: number; ty: number; tz: number; bend: number }, k: number) {
    const bow = Math.sin(k * Math.PI);
    return out.set(lerp(from.x, s.tx, k) + bow * s.bend * 0.38, lerp(from.y, s.ty, k) + bow * 1.5, lerp(from.z, s.tz, k));
  }

  private hole(id: number, color: string, at: THREE.Vector3, size: number) {
    let h = this.holes.get(id);
    if (!h) {
      const key = `void-${color}`;
      h = { key, rig: this.gear.take(key, () => voidModel(color)) };
      this.holes.set(id, h);
    }
    h.rig.root.position.copy(at);
    h.rig.root.scale.setScalar(size);
    h.rig.get('spin')!.rotation.y = this.time * 9;
    h.rig.sync();
  }

  private sweep(map: Map<number, { rig: Rig; key: string }>, live: Set<number>) {
    for (const [id, r] of map) {
      if (live.has(id)) continue;
      this.gear.give(r.key, r.rig);
      map.delete(id);
    }
  }

  private syncLobs(dt: number) {
    const live = new Set<number>();
    const tint = this.engine.combat.biome.bossAccent;
    for (const l of this.engine.combat.lobs) {
      live.add(l.id);
      let r = this.lobs.get(l.id);
      if (!r) {
        const key = `lob-${l.fx}-${tint}`;
        r = { key, rig: this.gear.take(key, () => lobModel(l.fx, tint)), spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, l.fx === 'shuriken' ? 16 : 4) };
        this.lobs.set(l.id, r);
      }
      const { root } = r.rig;
      root.position.set(l.x, l.y, l.z);
      if (l.fx === 'shuriken') root.rotation.set(-0.5, 0, this.time * r.spin.z);
      else if (l.fx === 'shell' || l.fx === 'icicle' || l.fx === 'meteor') {
        // Nose first along the arc.
        const k = l.t / l.dur;
        root.rotation.set(l.fx === 'shell' ? Math.PI * clamp(k * 1.25 - 0.1, 0, 1) : -0.35 * (1 - k), 0, 0);
      } else root.rotation.set(r.spin.x + this.time * 4, r.spin.y + this.time * 3, 0);
      root.scale.setScalar(1.15);
      r.rig.sync();
      const k = l.t / l.dur;
      this.fx.decals.add(D.target, l.tx, 0, 0.95, 0.95, l.fx === 'icicle' ? '#3fb8ff' : '#ff3b2e', k, 0.9, 0);
      if (l.fx === 'meteor' || l.fx === 'skull' || l.fx === 'shell') {
        if (Math.random() < dt * 26) this.fx.particles.emit(l.x, l.y + 0.4, l.z - 0.2, { shape: P.puff, colors: l.fx === 'shell' ? ['#fff6e3'] : ['#ffc98a', '#ff8a2a'], count: 1, size: [0.22, 0.36], life: [0.22, 0.42], grow: 0.24 });
      } else if (l.fx === 'slime' && Math.random() < dt * 14) {
        this.fx.particles.emit(l.x, l.y, l.z, { shape: P.drop, colors: [tint], count: 1, size: [0.2, 0.3], life: [0.3, 0.5], gravity: 12 });
      }
    }
    this.sweep(this.lobs, live);
  }

  private syncCrates(dt: number) {
    const live = new Set<number>();
    for (const c of this.engine.combat.crates) {
      live.add(c.id);
      let r = this.crates.get(c.id);
      if (!r) {
        const key = `crate-${c.kind}`;
        r = { key, rig: this.gear.take(key, () => crateModel(c.kind)), landed: 0 };
        this.crates.set(c.id, r);
      }
      const falling = c.y > 0.02;
      if (!falling && r.landed === 0) {
        this.fx.dust(c.x, c.z, 6, 0.4);
        this.fx.shake(0.12);
      }
      r.landed = falling ? 0 : r.landed + dt;
      const squash = falling ? 0 : Math.exp(-r.landed * 9) * Math.cos(r.landed * 26) * 0.25;
      const { root } = r.rig;
      root.position.set(c.x + (falling ? Math.sin(this.time * 1.7) * 0.3 : (Math.random() - 0.5) * c.pull * 0.12), c.y, c.z);
      root.rotation.set(0, 0.35 + (falling ? Math.sin(this.time * 1.3) * 0.3 : 0), falling ? Math.sin(this.time * 1.7) * 0.12 : 0);
      root.scale.set(1.1 + squash, 1.1 - squash, 1.1 + squash);
      const chute = r.rig.get('chute')!;
      chute.scale.setScalar(falling ? 1 : Math.max(0.0001, 1 - r.landed * 5));
      r.rig.sync();
      if (!falling) this.fx.decals.add(D.focus, c.x, c.z, 1.05 + Math.sin(this.time * 6) * 0.08, 1.05 + Math.sin(this.time * 6) * 0.08, CRATE_COLOR[c.kind], 0, 1, 0);
    }
    this.sweep(this.crates, live);
  }

  private syncPlane(dt: number) {
    this.planeT += dt;
    const on = this.planeT < 1.75;
    this.plane.group.visible = on;
    if (!on) return;
    const t = this.planeT;
    // Dives in over the camera, then matches the pace of the falling bombs.
    const z = t < 0.5 ? lerp(19, -5.5, easeInOut(t / 0.5) * 0.5 + (t / 0.5) * 0.5) : -5.5 - (t - 0.5) * 27;
    this.plane.root.position.set(Math.sin(t * 1.4) * 0.6 - 0.4, 6.3 + Math.max(0, z - 2) * 0.24 + Math.max(0, t - 0.9) * 3, z);
    this.plane.root.rotation.set(t > 0.9 ? 0.2 : -0.05, 0, Math.sin(t * 2.2) * 0.16);
    this.plane.sync();
  }

  private syncGround() {
    const { combat, phase } = this.engine;
    if (phase === 'TITLE') return;
    if (combat.status === 'fight') {
      this.fx.decals.add(D.lane, combat.squadX, -11.4, LINE_UP, 8.2, combat.skillOn[1] > 0 ? '#ff8a2a' : YELLOW, 0, combat.steering ? 0.95 : 0.5, 0);
    }
    for (const h of combat.hazards) {
      if (h.landed) continue;
      const k = clamp(1 - h.t / h.delay, 0, 1);
      if (h.fx === 'snipe') {
        this.laser(h, k);
        continue;
      }
      this.fx.decals.add(D.strip, h.x, -5.6, h.half, 7.2, HAZARD[h.fx].color, k, 0.95, 0);
    }
    for (const f of combat.foes) {
      if (f.mark > 0) this.fx.decals.add(D.focus, f.x, f.z, f.kind === 'boss' ? 2.3 : 1.05, f.kind === 'boss' ? 2.3 : 1.05, '#ff4b3e', 0, Math.min(1, f.mark), 0);
    }
  }

  /** A sniper's red line: thin while it follows a hero, thick and flickering once it holds still. */
  private laser(h: Hazard, k: number) {
    const a = this.foes.get(h.owner!);
    if (!a) return;
    const locked = h.t <= LOCKED;
    a.muzzle(vA);
    vB.set(h.x, 0.95, 0.35);
    const w = locked ? 0.075 + (Math.sin(this.time * 50) > 0 ? 0.035 : 0) : 0.042;
    this.fx.lines.add(vA, vB, w, w, HAZARD.snipe.color, 1);
    this.fx.decals.add(D.target, h.x, 0, 0.66, 0.66, HAZARD.snipe.color, k, locked ? 1 : 0.7, 0);
    if (Math.random() < 0.3) this.fx.particles.emit(vA.x, vA.y, vA.z, { shape: P.spark, colors: ['#ff8a7c'], count: 1, size: [0.16, 0.3], life: [0.06, 0.1] });
  }

  // ---------------------------------------------------------------- events

  private word(big: boolean, x: number, y: number, z: number, text?: string, look: { fill?: string; ink?: string; size?: number; dur?: number } = {}) {
    if (this.wordGap > 0) return;
    this.wordGap = big ? 0.34 : 0.55;
    this.overlay.word(text ?? pickOne(big ? BIG_WORDS : SMALL_WORDS), x, y, z, { size: big ? 36 : 25, ...look });
  }

  private on(e: CombatEvent) {
    const { combat } = this.engine;
    const { fx } = this;
    switch (e.t) {
      case 'shot': {
        const actor = this.heroes[e.hero];
        if (!actor) break;
        const stats = getGunStats(e.tier);
        const heavy = e.style === 'rocket' || e.style === 'void' ? 1 : e.style === 'spread' ? 0.8 : e.style === 'single' ? 0.65 : 0.4;
        if (e.shot) this.origins.set(e.shot.id, actor.muzzle.clone());
        actor.fire(heavy);
        fx.muzzle(actor.muzzle, stats.color, 0.75 + heavy * 0.7);
        if ((e.style === 'auto' || e.style === 'burst') && Math.random() < 0.4) fx.casing(actor.muzzle);
        break;
      }
      case 'rail': {
        const actor = this.heroes[e.hero];
        if (!actor) break;
        const stats = getGunStats(e.tier);
        actor.fire(1);
        fx.muzzle(actor.muzzle, stats.color, 1.7);
        fx.bolt([actor.muzzle, vA.set(e.tx, 0.95, e.tz)], 0.26, stats.color, 0.24);
        for (let i = 1; i < 7; i++) {
          vB.lerpVectors(actor.muzzle, vA, i / 7.5);
          fx.particles.emit(vB.x, vB.y, vB.z, { shape: P.ring, colors: [stats.accent], count: 1, size: [0.5, 0.62], life: [0.16, 0.26], grow: 0.5 });
        }
        fx.shake(0.06);
        break;
      }
      case 'arc': {
        const actor = this.heroes[e.hero];
        if (!actor) break;
        const stats = getGunStats(e.tier);
        actor.fire(0.7);
        fx.muzzle(actor.muzzle, stats.color, 1.2);
        const pts = [actor.muzzle.clone()];
        for (const id of e.chain) {
          const at = this.target(id, new THREE.Vector3());
          if (at) pts.push(at);
        }
        if (pts.length > 1) fx.bolt(pts, 0.11, stats.color, 0.17, 0.3);
        break;
      }
      case 'beam': {
        this.heroes[e.hero]?.fire(0.12);
        this.beams.set(e.hero, { foe: e.foe, tier: e.tier, ramp: e.ramp, t: 0.2 });
        break;
      }
      case 'hit': {
        const a = this.foes.get(e.foe);
        if (!a) break;
        const y = a.y + a.height * (a.big ? 0.62 : 0.72);
        const z = a.z + (a.big ? 1.6 : 0.4);
        this.overlay.hit({ foe: e.foe, x: a.x + (a.big ? a.height * 0.4 : 0), y: a.big ? a.height * 0.42 : a.y + a.height + 0.1, z: a.z, amount: e.amount, weight: e.amount / a.maxHp, crit: e.crit, tap: e.tap, shield: e.shield });
        if (this.sparkBudget > 0 || e.tap) {
          this.sparkBudget -= 1;
          fx.impact(a.x + (Math.random() - 0.5) * 0.6, y - Math.random() * a.height * 0.35, z, e.shield ? '#4fc8ff' : e.crit ? '#ff6a4d' : YELLOW, e.crit || e.tap);
        }
        if (e.tap) {
          fx.particles.emit(a.x, y - 0.3, z + 0.3, { shape: P.ring, colors: ['#ffffff'], count: 1, size: [0.7, 0.8], life: [0.16, 0.2], grow: 0.9 });
          this.punch = Math.min(1, this.punch + 0.05);
        }
        break;
      }
      case 'kill': {
        const a = this.foes.get(e.foe);
        if (e.kind === 'boss') {
          if (a) {
            this.foes.delete(e.foe);
            this.doomed.push({ actor: a, t: 0, next: 0 });
            this.focusAt.set(e.x, 2.6, e.z);
            this.bossFocus = 1.5;
          }
          this.overlay.hush();
          this.overlay.label(`+${formatNumber(e.gold)}`, e.x, 3.2, e.z + 1, YELLOW, 34, 1.7);
          break;
        }
        const elite = e.kind === 'elite';
        const away = Math.sign(e.x - combat.squadX) * (1 + Math.random());
        if (a) {
          this.foes.delete(e.foe);
          this.wrecks.push(a.shatter(away, -3.2, elite ? 1.2 : 1));
        }
        fx.dust(e.x, e.z, elite ? 8 : 4, elite ? 0.6 : 0.42, PAPER);
        fx.mark(D.shock, e.x, e.z, elite ? 2.3 : 1.25, '#ffffff', 0.28);
        fx.coins(e.x, e.y + 0.9, e.z, elite ? 7 : 3);
        this.overlay.label(`+${formatNumber(e.gold)}`, e.x, e.y + 1.1, e.z, YELLOW, elite ? 22 : 17);
        if (elite) {
          fx.shake(0.22);
          this.punch = Math.min(1, this.punch + 0.3);
          this.word(true, e.x, e.y + 1.9, e.z);
        } else if (Math.random() < 0.3) this.word(false, e.x, e.y + 1.9, e.z);
        break;
      }
      case 'shieldBreak': {
        const a = this.foes.get(e.foe);
        if (!a) break;
        fx.particles.emit(a.x, a.height * 0.5, a.z + 0.5, { shape: P.shard, colors: ['#8fe3ff', '#4fc8ff', '#ffffff'], count: 12, size: [0.18, 0.36], life: [0.4, 0.8], speed: [2, 6], up: 3, gravity: 15, bounce: true, turn: 14 });
        this.word(true, a.x, a.height + 0.4, a.z, 'KRAK!', { fill: '#4fc8ff', ink: '#2f5bea', size: 30 });
        break;
      }
      case 'knock': {
        const r = this.things.get(e.thing);
        if (r) r.jolt = 1;
        if (this.sparkBudget <= 0) break;
        this.sparkBudget -= 1;
        fx.particles.emit(e.x, 0.6, e.z + 0.35, { shape: P.shard, colors: e.barrel ? ['#f0372e', YELLOW] : this.quarry!.cover.crate, count: 2, size: [0.14, 0.26], life: [0.25, 0.45], speed: [1.5, 3.5], up: 2.4, gravity: 14, turn: 14 });
        break;
      }
      case 'smash': {
        // The bang of a barrel arrives as an explosion of its own.
        const bits = e.barrel ? ['#f0372e', '#8f1f24', YELLOW] : this.quarry!.cover.crate;
        fx.particles.emit(e.x, 0.6, e.z, { shape: P.shard, colors: bits, count: 14, size: [0.2, 0.42], life: [0.5, 0.95], speed: [2, 5.5], up: 4.5, gravity: 16, bounce: true, turn: 14 });
        if (e.barrel) break;
        fx.dust(e.x, e.z, 5, 0.42);
        fx.coins(e.x, 0.7, e.z, 4);
        if (e.gold) this.overlay.label(`+${formatNumber(e.gold)}`, e.x, 1.2, e.z, YELLOW, 17);
        this.word(false, e.x, 1.8, e.z, 'CRUNCH!');
        break;
      }
      case 'blast':
        this.blastFx(e.fx, e.x, e.z, e.r, e.tier);
        break;
      case 'heal': {
        const a = this.foes.get(e.foe);
        if (a) fx.particles.emit(a.x, a.height * 0.7, a.z + 0.3, { shape: P.cross, colors: ['#5fe07a', '#2db84c'], count: 3, size: [0.26, 0.4], life: [0.45, 0.7], up: 1.6, spread: 0.7 });
        break;
      }
      case 'charge': {
        const a = this.foes.get(e.foe);
        if (!a) break;
        this.overlay.word('CHARGE!', a.x, a.height + 0.7, a.z, { size: 34, fill: '#ff5a3c', ink: '#ffffff', dur: 0.9 });
        fx.mark(D.shock, a.x, a.z, 5, '#ff5a3c', 0.5);
        for (const id of e.ids) {
          const o = this.foes.get(id);
          if (o) fx.dust(o.x, o.z, 3, 0.45, PAPER);
        }
        break;
      }
      case 'panic':
        for (const id of e.ids) {
          const o = this.foes.get(id);
          if (o) fx.particles.emit(o.x, o.height + 0.1, o.z, { shape: P.drop, colors: ['#8fe3ff', '#ffffff'], count: 3, size: [0.2, 0.32], life: [0.35, 0.6], speed: [1.5, 3], up: 3, gravity: 13 });
        }
        break;
      case 'wall': {
        this.wagonKick = Math.min(1.4, this.wagonKick + 0.35 + e.amount * 0.05);
        const near = clamp(Math.round(e.x / 1.83) + 2, 0, 4);
        const plate = this.plates[near];
        if (!plate.down) plate.speed -= 5 + e.amount * 0.3;
        fx.impact(e.x, 0.8, WALL_Z - 0.4, '#ffe14a', true);
        fx.dust(e.x, WALL_Z - 0.2, 2, 0.35);
        fx.shake(clamp(e.amount * 0.018, 0.04, 0.3));
        this.overlay.warn(clamp(0.1 + e.amount * 0.035, 0, 0.7));
        break;
      }
      case 'heroHit': {
        this.heroes[e.hero]?.ouch();
        const x = combat.heroX(e.hero);
        fx.shake(0.2);
        this.word(true, x, 2.3, 0.2, e.freeze ? 'BRRR!' : 'OOF!', e.freeze ? { fill: '#8fe3ff', ink: '#2f5bea', size: 26 } : { size: 26 });
        break;
      }
      case 'thaw': {
        const x = combat.heroX(e.hero);
        fx.particles.emit(x, 1, 0.3, { shape: P.shard, colors: ['#e8fbff', '#8fe3ff'], count: 12, size: [0.18, 0.36], life: [0.4, 0.7], speed: [2, 5], up: 3, gravity: 15, bounce: true });
        this.overlay.word('CRACK!', x, 2.3, 0.2, { size: 24, fill: '#8fe3ff', ink: '#2f5bea' });
        break;
      }
      case 'land':
        if (e.hazard.fx === 'snipe') this.snipeFx(e.hazard, e.hits > 0);
        else this.landFx(e.hazard.fx, e.hazard.x, e.hazard.half);
        break;
      case 'dodge':
        this.overlay.label('DODGED!', combat.squadX, 2.5, 0.3, '#7dffb0', 30, 1.1);
        if (!this.calm.matches) this.overlay.speedLines(0.7);
        break;
      case 'lobPop':
        fx.explode(e.lob.x, e.lob.y - 0.3, e.lob.z, 1, { colors: ['#ffffff', YELLOW], smoke: [PAPER], shake: 0.08 });
        this.overlay.word(e.auto ? 'GOTCHA!' : 'POP!', e.lob.x, e.lob.y + 0.5, e.lob.z, { size: 24, fill: PAPER });
        break;
      case 'lobLand':
        this.lobFx(e.lob);
        break;
      case 'windup':
        this.overlay.say(e.callout, e.dur + 0.7);
        break;
      case 'weakHit': {
        this.weakSpotSafe(vA);
        fx.explode(vA.x, vA.y - 0.3, vA.z, 1.2, { colors: ['#ffe14a', '#ffffff'], smoke: [PAPER], shake: 0.16 });
        this.punch = Math.min(1, this.punch + 0.3);
        break;
      }
      case 'stagger': {
        const b = combat.boss;
        if (!b) break;
        fx.shake(0.5);
        fx.mark(D.shock, b.x, b.z, 6, YELLOW, 0.5);
        this.overlay.hush();
        this.overlay.word('STUNNED!', b.x + (b.x > 0 ? -3.4 : 3.4), 3.4, b.z + 1, { size: 38, dur: 1.2 });
        this.punch = 1;
        break;
      }
      case 'rage': {
        const b = combat.boss;
        if (!b) break;
        this.overlay.say('Now you made me ANGRY!', 1.8);
        fx.mark(D.shock, b.x, b.z, 8, '#ff3b2e', 0.6);
        fx.shake(0.5);
        fx.particles.emit(b.x, 3.5, b.z, { shape: P.puff, colors: ['#ff6a4d', PAPER], count: 10, size: [0.5, 0.9], life: [0.5, 0.9], speed: [1, 3], up: 3, grow: 0.5, drag: 2 });
        break;
      }
      case 'summon': {
        const b = combat.boss;
        if (b) fx.dust(b.x, b.z, 10, 0.8);
        break;
      }
      case 'poof': {
        const a = this.foes.get(e.foe);
        if (!a) break;
        fx.particles.emit(e.x, a.height * 0.45, e.z, { shape: P.puff, colors: a.big ? ['#ffe3a6', '#e8c27a'] : [PAPER], count: a.big ? 16 : 6, size: [0.5, 1], life: [0.35, 0.65], speed: [1, 3.4], grow: 0.4, drag: 2.5, spread: a.big ? 1.6 : 0.6 });
        if (a.big) this.word(true, e.x, 3, e.z, 'FAKE!', { fill: '#ffe3a6', ink: '#8a5a34' });
        a.release();
        this.foes.delete(e.foe);
        break;
      }
      case 'boss':
        this.intro = 2.25;
        break;
      case 'crateOpen': {
        const c = e.crate;
        fx.explode(c.x, c.y + 0.3, c.z, 1.1, { colors: [CRATE_COLOR[c.kind], '#ffffff'], smoke: ['#d99a55', PAPER], shake: 0.14 });
        fx.particles.emit(c.x, c.y + 0.5, c.z, { shape: P.shard, colors: ['#d99a55', '#8a5a34'], count: 10, size: [0.2, 0.4], life: [0.5, 0.9], speed: [2, 5], up: 4, gravity: 16, bounce: true, turn: 14 });
        if (c.kind === 'gold') fx.coins(c.x, c.y + 0.6, c.z, 14);
        else fx.particles.emit(c.x, c.y + 0.6, c.z, { shape: c.kind === 'repair' ? P.cross : P.star, colors: [CRATE_COLOR[c.kind]], count: 10, size: [0.3, 0.5], life: [0.6, 1], speed: [1, 3], up: 4, gravity: 9 });
        this.overlay.label(c.label ?? '', c.x, c.y + 1.7, c.z, lighten(CRATE_COLOR[c.kind], 0.2), 27, 1.5);
        break;
      }
      case 'crateGone':
        fx.dust(e.crate.x, e.crate.z, 5, 0.5);
        break;
      case 'skill':
        if (e.id === 0) {
          this.planeT = 0;
          this.overlay.word('INCOMING!', 0, 5.2, -8, { size: 36, dur: 0.55 });
        } else if (e.id === 1) {
          this.overlay.word('OVERDRIVE!', combat.squadX, 3, 0, { size: 38, dur: 1 });
          if (!this.calm.matches) this.overlay.speedLines(1);
        } else {
          this.overlay.whiteFlash(this.calm.matches ? 0.15 : 0.55);
          this.overlay.word('FREEZE!', 0, 3.4, -6, { size: 44, dur: 1, fill: '#ffffff', ink: '#1a1423' });
        }
        this.punch = 1;
        break;
      case 'stageClear':
        this.party = 1.4;
        fx.confetti(combat.squadX - 2.6, 1.6, -0.6, 22);
        fx.confetti(combat.squadX + 2.6, 1.6, -0.6, 22);
        break;
      case 'fail':
        fx.shake(0.8);
        fx.explode(0, 0.4, WALL_Z, 3, { ...FIRE, shake: 0.5 });
        this.overlay.word('CRASH!', 0, 1.5, WALL_Z, { size: 42, dur: 1 });
        break;
      case 'waveClear':
        if (!this.calm.matches) this.overlay.speedLines(0.55);
        break;
    }
  }

  /** Like weakSpot, but falls back to the last known place once the boss is gone. */
  private weakSpotSafe(out: THREE.Vector3): THREE.Vector3 {
    return this.engine.combat.boss ? this.weakSpot(out) : out.copy(this.star.root.position);
  }

  private blastFx(kind: 'bomb' | 'rocket' | 'void' | 'air' | 'pop', x: number, z: number, r: number, tier: number) {
    const { fx } = this;
    const stats = getGunStats(tier);
    switch (kind) {
      case 'rocket':
        fx.explode(x, 0.6, z, r * 0.8, { colors: [stats.color, '#ffe14a', '#ffffff'], smoke: [PAPER, lighten(stats.color, 0.5)], scorch: true, shake: 0.13 });
        break;
      case 'void':
        fx.explode(x, 0.8, z, r * 0.9, { colors: [stats.color, stats.accent, '#ffffff'], smoke: [mix(stats.color, '#2a1a4a', 0.5), stats.color], shake: 0.18 });
        this.word(true, x, 2, z, 'VWORP!', { fill: stats.color, ink: '#ffffff', size: 28 });
        break;
      case 'air':
        fx.explode(x, 0.4, z, r * 1.05, { ...FIRE, shake: 0.26 });
        this.word(true, x, 2.4, z, 'KABOOM!', { size: 42, dur: 0.75 });
        break;
      default:
        fx.explode(x, 0.5, z, r, { ...FIRE, shake: 0.32 });
        this.word(true, x, 2.1, z, 'BOOM!', { size: 38 });
    }
  }

  private lobFx(l: Lob) {
    const { fx } = this;
    if (l.fx === 'slime') {
      const tint = this.engine.combat.biome.bossAccent;
      fx.mark(D.puddle, l.tx, 0, 1.3, tint, 1.6, 1);
      fx.particles.emit(l.tx, 0.4, 0, { shape: P.drop, colors: [tint, lighten(tint, 0.35)], count: 12, size: [0.24, 0.42], life: [0.4, 0.7], speed: [1.5, 4], up: 4, gravity: 14 });
      fx.shake(0.2);
      this.word(true, l.tx, 1.9, 0, 'SPLAT!', { fill: tint, ink: '#1a1423', size: 28 });
    } else if (l.fx === 'icicle') {
      fx.explode(l.tx, 0.3, 0, 1.4, { colors: ['#e8fbff', '#8fe3ff', '#3fb8ff'], shake: 0.22 });
    } else if (l.fx === 'shuriken') {
      fx.explode(l.tx, 0.4, 0, 1, { colors: ['#9ff3ff', '#ffffff'], smoke: [PAPER], shake: 0.16 });
    } else if (l.fx === 'orb') {
      fx.explode(l.tx, 0.5, 0, 1.6, { colors: ['#ff5fd2', '#ffd0f4', '#ffffff'], shake: 0.25 });
    } else fx.explode(l.tx, 0.4, 0, 1.6, { ...FIRE, shake: 0.28 });
  }

  private snipeFx(h: Hazard, hit: boolean) {
    const { fx } = this;
    const a = this.foes.get(h.owner!);
    if (!a) return;
    a.muzzle(vA);
    fx.muzzle(vA, '#ff8a2a', 1.5);
    vB.set(h.x, 0.95, 0.35);
    if (!hit) vB.sub(vA).multiplyScalar(1.4).add(vA);
    fx.bolt([vA, vB], 0.15, '#ffe14a', 0.2, 0, true);
    fx.shake(0.16);
    this.word(true, a.x, a.height + 0.5, a.z, HAZARD.snipe.word, { fill: '#ffe14a', ink: '#e8362c', size: 32 });
    if (hit) fx.impact(h.x, 1, 0.3, '#ffe14a', true);
    else fx.dust(h.x, 1.6, 3, 0.35);
  }

  /** A marked strip goes off. */
  private landFx(kind: HazardFx, x: number, half: number) {
    const { fx } = this;
    const { color, bits, word } = HAZARD[kind];
    const boss = this.engine.combat.boss;
    const bx = boss?.x ?? 0;
    const bz = boss?.z ?? -9;
    const n = half > 2 ? 3 : 1;
    const from = vC.set(bx, 3.2, bz + 1.6);
    for (let i = 0; i < n; i++) {
      const px = x + (n === 1 ? 0 : (i - 1) * half * 0.62);
      switch (kind) {
        case 'bullets':
          for (let k = 0; k < 4; k++) fx.bolt([from, vA.set(px + (Math.random() - 0.5) * half * 2, 0.1, -4 + k * 1.7)], 0.13, '#ffe14a', 0.12 + k * 0.03, 0, false);
          fx.particles.emit(px, 0.3, -1, { shape: P.spark, colors: bits, count: 5, size: [0.4, 0.7], life: [0.12, 0.25], speed: [2, 5], up: 2, spread: 2 });
          fx.dust(px, -0.6, 2, 0.4);
          break;
        case 'beam':
          fx.bolt([from, vA.set(px, 0.1, -8), vB.set(px, 0.1, 1.6)], 0.5, color, 0.32);
          fx.particles.emit(px, 0.3, -1, { shape: P.spark, colors: bits, count: 6, size: [0.4, 0.8], life: [0.15, 0.35], speed: [2, 6], up: 3, spread: 2 });
          break;
        case 'blade':
          fx.bolt([vA.set(px - 0.9, 1.8, -8), vB.set(px + 0.9, 0.3, 1.8)], 0.42, '#ffffff', 0.24, 0, true);
          fx.particles.emit(px, 0.6, -1, { shape: P.spark, colors: bits, count: 8, size: [0.4, 0.8], life: [0.15, 0.3], speed: [3, 8], spread: 1 });
          break;
        case 'sand':
        case 'ice':
          for (let k = 0; k < 7; k++) {
            const sx = px + (Math.random() - 0.5) * half * 1.5;
            const sz = -8 + k * 1.5;
            fx.bolt([vA.set(sx, -0.2, sz), vB.set(sx + (Math.random() - 0.5) * 0.7, 1.5 + Math.random() * 1.1, sz)], 0.34, kind === 'ice' ? '#8fe3ff' : '#e8b25a', 0.55 + Math.random() * 0.2, 0, true);
          }
          fx.particles.emit(px, 0.4, -1, { shape: P.shard, colors: bits, count: 9, size: [0.2, 0.4], life: [0.4, 0.8], speed: [1, 4], up: 5, gravity: 15, bounce: true, spread: 2.4 });
          break;
        case 'slime':
          for (let k = 0; k < 3; k++) fx.mark(D.puddle, px + (Math.random() - 0.5), -6 + k * 3, 1.5, color, 1.5, 1);
          fx.particles.emit(px, 0.4, -1, { shape: P.drop, colors: bits, count: 14, size: [0.3, 0.55], life: [0.5, 0.9], speed: [1, 4], up: 6, gravity: 15, spread: 3 });
          break;
        default:
          fx.explode(px, 0.2, -0.8, kind === 'broadside' ? 1.5 : 2.2, { colors: bits, scorch: true, shake: 0.12 });
          if (n > 1) fx.explode(px, 0.2, -5, 2, { colors: bits, scorch: true, shake: 0.08 });
      }
    }
    fx.shake(half > 2 ? 0.55 : 0.2);
    this.word(true, x, 2.7, -1.6, word, { fill: color, ink: '#ffffff', size: half > 2 ? 46 : 32, dur: 0.9 });
  }

  // ---------------------------------------------------------------- camera

  private readonly home: CameraShot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: FOV };

  private moveCamera(dt: number) {
    const { combat, phase } = this.engine;
    const { camera, calm } = this;
    const aspect = this.w / this.h;

    this.camX += (combat.squadX * 0.44 - this.camX) * damp(6, dt);
    this.runBlend += ((combat.status === 'run' && phase === 'PLAYING' ? 1 : 0) - this.runBlend) * damp(7, dt);
    this.punch = Math.max(0, this.punch - dt * 3.4);
    this.fx.trauma = Math.max(0, this.fx.trauma - dt * 1.9);

    // The usual view over the squad's shoulders.
    const shot = this.home;
    const bob = calm.matches ? 0 : Math.sin(this.time * 13) * 0.05 * this.runBlend;
    shot.pos.set(this.camX + HOME[0], HOME[1] - this.runBlend * 0.45 + bob, HOME[2] - this.punch * 0.4 + this.runBlend * 0.3);
    shot.look.set(this.camX, shot.pos.y - Math.sin(PITCH) * 20, shot.pos.z - Math.cos(PITCH) * 20);
    const depth = 12.6;
    shot.fov = Math.max(FOV, (Math.atan(FRAME_HALF / (depth * aspect)) * 360) / Math.PI) + (calm.matches ? 0 : this.runBlend * 3 - this.punch * 1.6);

    // Close-up of the boss while it makes its entrance.
    this.intro = Math.max(0, this.intro - dt);
    const boss = combat.boss;
    if (boss && this.intro > 0) {
      const k = easeInOut(clamp((2.25 - this.intro) / 0.45, 0, 1)) * easeInOut(clamp(this.intro / 0.5, 0, 1));
      const body = BOSS_BODY[combat.biome.headgear];
      const tall = body.height * body.scale;
      const away = Math.max(1, 0.86 / aspect) * tall * 1.75;
      vA.set(boss.x + tall * 0.3, tall * 0.42, boss.z + away);
      vB.set(boss.x, tall * 0.56, boss.z);
      shot.pos.lerp(vA, k);
      shot.look.lerp(vB, k);
      shot.fov = lerp(shot.fov, 40, k);
    }

    // Lean in on the knockout.
    this.bossFocus = Math.max(0, this.bossFocus - dt);
    if (this.bossFocus > 0) {
      const k = easeInOut(clamp((1.5 - this.bossFocus) / 0.25, 0, 1)) * easeInOut(clamp(this.bossFocus / 0.55, 0, 1)) * 0.55;
      vA.set(this.focusAt.x * 0.7, 4.4, this.focusAt.z + 13);
      shot.pos.lerp(vA, k);
      shot.look.lerp(this.focusAt, k);
    }

    // Victory lap around the squad.
    if (phase === 'VICTORY') {
      const a = this.time * 0.25;
      shot.pos.set(Math.sin(a) * 2.4, 2.3, 7.4);
      shot.look.set(combat.squadX, 1.3, 0);
    }

    // The cover: low and heroic. On wide screens the art steps aside for the title.
    const wide = this.coverWide;
    const aside = wide ? 0.18 : 0;
    this.cover += ((phase === 'TITLE' ? 1 : 0) - this.cover) * (phase === 'TITLE' ? 1 : damp(30, dt));
    if (this.cover > 0.01) {
      const sway = calm.matches ? 0 : Math.sin(this.time * 0.3) * 0.35;
      const s = this.coverSpread;
      // Near enough to fill the page, far enough that nobody is cut off.
      let far = wide ? (5.75 * s + 2.1) / (1.12 * COVER_TAN * aspect) - 1.3 : (2.25 * s + 0.6) / (COVER_TAN * aspect) - 0.7;
      let feet = lerp(0.8, 0.88, clamp((aspect - 1.3) / 0.45, 0, 1));
      if (!wide) {
        // Between the title and the buttons.
        const title = 22 + 0.72 * Math.min(460, 0.42 * this.h, this.w - 36);
        feet = 1 - 200 / this.h;
        far = Math.max(far, 4.4 / (Math.max(0.2, feet - title / this.h) * 2 * COVER_TAN));
      }
      far = clamp(far, 7.8, 14.4);
      vA.set(sway, 1.45, far);
      vB.set(sway * 0.3, 1.45 + far * ((feet - 0.5) * 2 * COVER_TAN - 1.45 / (far - 1.9)), 0);
      shot.pos.lerp(vA, this.cover);
      shot.look.lerp(vB, this.cover);
      shot.fov = lerp(shot.fov, 40, this.cover);
    }

    const shake = calm.matches ? 0 : this.fx.trauma * this.fx.trauma;
    const t = this.time * 38;
    camera.position.copy(shot.pos);
    camera.position.x += Math.sin(t * 1.13) * shake * 0.34;
    camera.position.y += Math.sin(t * 1.37 + 2) * shake * 0.28;
    camera.lookAt(shot.look.x + Math.sin(t * 0.9 + 1) * shake * 0.2, shot.look.y, shot.look.z);
    camera.rotation.z += Math.sin(t * 1.2 + 4) * shake * 0.022;
    camera.fov = shot.fov;
    if (this.cover > 0.01 && aside) camera.setViewOffset(this.w, this.h, -aside * this.cover * this.w, 0, this.w, this.h);
    else if (camera.view) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.unit = this.h / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const px = this.unit * this.renderer.getPixelRatio();
    this.fx.particles.px.value = px;
    this.fx.particles.line.value = 2.6 * this.renderer.getPixelRatio();
    this.env!.setPixelScale(px);
  }

  private project: Project = (x, y, z) => {
    vC.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    if (vC.z > -0.4) return OFF;
    const s = this.unit / -vC.z;
    return { x: this.w / 2 + vC.x * s, y: this.h / 2 - vC.y * s, s };
  };

  // ---------------------------------------------------------------- lettering

  private letter(dt: number) {
    const { overlay: o, project } = this;
    const { combat, curtain, phase } = this.engine;
    o.begin(dt);
    if (phase !== 'TITLE') {
      const accent = combat.biome.accentColor;
      for (const a of this.foes.values()) {
        const f = a.foe;
        if (f.kind === 'boss') {
          if (f.kind === 'boss' && combat.boss?.move === 'stagger') o.dizzy(project(f.x, a.height + 0.35, f.z), 46, this.time, 4);
          continue;
        }
        if (f.kind === 'decoy' || f.z < -24) continue;
        if (f.hp < f.maxHp || f.shield < f.maxShield || f.kind === 'elite') {
          o.bar(project(f.x, f.y + a.height + 0.28, f.z), f.kind === 'elite' ? 1.7 : 1.05, f.hp / f.maxHp, f.maxShield ? f.shield / f.maxShield : 0, f.kind === 'elite' ? '#ff8a2a' : accent);
        }
        if (f.stun > 0) o.dizzy(project(f.x, f.y + a.height + 0.1, f.z), 15, this.time + f.seed);
      }
      combat.heroes.forEach((h, i) => {
        const at = () => project(combat.heroX(i), 2.05, combat.heroZ(i));
        if (h.frozen) o.tag('TAP!', at(), '#c9f4ff', this.time, 23);
        else if (h.stun > 0) o.dizzy(at(), 17, this.time + i);
      });
      for (const t of combat.ground.things) {
        if (t.near > 0.15 && t.fuse < 0 && this.things.has(t.id)) o.tag('TAP!', project(t.x, 1.75, combat.ground.thingZ(t)), YELLOW, this.time, 21);
      }
      for (const l of combat.lobs) {
        const at = project(l.x, l.y, l.z);
        o.target(at, clamp(at.s * 0.72, 20, 52), PAPER, this.time);
      }
      const b = combat.boss;
      if (b && b.weak > 0) {
        const at = project(...(this.weakSpot(vB).toArray() as Vec3));
        o.target(at, clamp(at.s * 1.0, 27, 62), YELLOW, this.time, b.weakMax, b.weak);
      }
      o.drawHits(dt, project);
      o.drawLabels(dt, project);
      o.drawWords(dt, project);
      o.drawBubble(dt, b ? project(b.x, BOSS_BODY[combat.biome.headgear].height * BOSS_BODY[combat.biome.headgear].scale * 0.88, b.z) : null);
      if (combat.status === 'fight' || combat.status === 'run') o.drawCombo(combat.combo, combat.comboT / 3, combat.comboBonus);
      o.drawFrame(this.time, combat.status === 'fight' ? combat.wall : 100, combat.skillOn[2] / 4.5);
    }
    o.drawRipples(dt);
    if (curtain) {
      const biome = getBiomeForStage(curtain.stage);
      const world = WORLDS[biome.world - 1];
      const base = biome.world < 3 ? biome.accentColor : mix(biome.accentColor, world.color, 0.55);
      o.drawCurtain(curtain, biome, world, { base: mix(base, '#2a1a4a', 0.12), accent: YELLOW });
    }
  }

  // ---------------------------------------------------------------- pointer

  pick(clientX: number, clientY: number): PickTarget | null {
    const box = this.host.getBoundingClientRect();
    const px = clientX - box.left;
    const py = clientY - box.top;
    const { combat } = this.engine;
    const { project } = this;
    const near = (p: Spot, r: number) => (p.s ? Math.hypot(p.x - px, p.y - py) / Math.max(r, 34) : Infinity);

    let best: PickTarget | null = null;
    let score = 1;
    const offer = (kind: PickTarget['kind'], id: number, d: number) => {
      if (d < score) {
        score = d;
        best = { kind, id };
      }
    };
    for (const l of combat.lobs) {
      const p = project(l.x, l.y, l.z);
      offer('lob', l.id, near(p, p.s * 0.95));
    }
    if (best) return best;
    if (combat.boss && combat.boss.weak > 0) {
      const p = project(...(this.weakSpot(vB).toArray() as Vec3));
      offer('weak', combat.boss.id, near(p, p.s * 1.25));
    }
    if (best) return best;
    combat.heroes.forEach((h, i) => {
      if (!h.frozen) return;
      const p = project(combat.heroX(i), 1, combat.heroZ(i));
      offer('hero', i, near(p, p.s * 0.95));
    });
    for (const c of combat.crates) {
      const p = project(c.x, c.y + 0.6, c.z);
      offer('crate', c.id, near(p, p.s * 0.95));
    }
    if (best) return best;

    // Villains: distance to their outline, with a generous margin for thumbs.
    let gap = 72;
    for (const a of this.foes.values()) {
      const f = a.foe;
      if (f.dead) continue;
      const p = project(f.x, f.y + a.height / 2, f.z);
      if (!p.s) continue;
      const halfH = (a.height / 2) * p.s;
      const halfW = halfH * (a.big ? 0.62 : 0.5);
      const d = Math.hypot(Math.max(0, Math.abs(p.x - px) - halfW), Math.max(0, Math.abs(p.y - py) - halfH)) - f.z * -0.02;
      if (d < gap) {
        gap = d;
        best = { kind: 'foe', id: f.id };
      }
    }
    // Crates and barrels, if the finger is on one of them. A barrel is a better idea than the villain behind it.
    const { ground } = combat;
    for (const t of ground.things) {
      if (!this.things.has(t.id)) continue;
      const p = project(t.x, 0.55, ground.thingZ(t));
      if (!p.s) continue;
      const d = Math.hypot(Math.max(0, Math.abs(p.x - px) - p.s * 0.4), Math.max(0, Math.abs(p.y - py) - p.s * 0.6)) - (t.tile === BARREL ? 14 : 0);
      if (d < gap && d < 30) {
        gap = d;
        best = { kind: 'thing', id: t.id };
      }
    }
    return best;
  }

  dragScale(): number {
    const p = this.project(this.engine.combat.squadX, 0.9, 0);
    return p.s ? 1.35 / p.s : 0.02;
  }

  ripple(clientX: number, clientY: number, hit: boolean) {
    const box = this.host.getBoundingClientRect();
    this.overlay.ripple(clientX - box.left, clientY - box.top, hit);
  }

  dispose() {
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.dropActors();
    for (const h of this.heroes) h.dispose();
    this.heroes = [];
    this.pool.empty();
    this.gear.empty();
    this.quarry?.dispose();
    this.env?.dispose();
    this.fx.dispose();
    this.renderer.dispose();
  }
}
