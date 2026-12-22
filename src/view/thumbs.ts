/**
 * Portraits for the interface. Cards and menus show the very same 3D models as the arena, each
 * photographed once on a small transparent canvas and cached as an image.
 */
import * as THREE from 'three';
import { BIOMES, WORLD_2_BIOMES } from '../game/data';
import type { BiomeDef, VillainClass } from '../game/types';
import { bossModel, poseBoss } from './bosses';
import { gunModel } from './guns';
import { HeroActor } from './heroes';
import { Rig, light } from './kit';
import { poseVillain, villainModel } from './villains';

/** What to photograph. Sectors are named by the stage they start at. */
export type ThumbSpec =
  | { kind: 'gun'; tier: number }
  | { kind: 'hero'; index: number; tier: number }
  | { kind: 'villain'; sector: number; cls: VillainClass }
  | { kind: 'boss'; sector: number };

const thumbKey = (s: ThumbSpec) => Object.values(s).join(':');

const SIZE: Record<ThumbSpec['kind'], [number, number]> = {
  gun: [320, 216],
  hero: [260, 300],
  villain: [240, 250],
  boss: [300, 240],
};

// ---------------------------------------------------------------- the photo booth

const v = new THREE.Vector3();
const m = new THREE.Matrix4();

class Booth {
  readonly scene = new THREE.Scene();
  lost = false;
  private readonly canvas = document.createElement('canvas');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 90);
  private readonly kept = new Map<string, () => void>();

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, stencil: true });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.canvas.addEventListener('webglcontextlost', () => (this.lost = true));
    // Slightly above eye level, looking down the models' front.
    this.camera.position.set(0, 7.5, 40);
    this.camera.rotation.x = -0.16;
    this.camera.updateMatrixWorld(true);
  }

  /** Fills the frame with the given rigs, or with the area around one bone. */
  shoot(rigs: Rig[], [w, h]: [number, number], focus?: { bone: string; span: number; lift: number }): string {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const rig of rigs) {
      const pos = rig.model.geo.getAttribute('position');
      const bone = rig.model.geo.getAttribute('aBone');
      for (let i = 0; i < pos.count; i++) {
        m.multiplyMatrices(this.camera.matrixWorldInverse, rig.matrixOf(bone.getX(i)));
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        x0 = Math.min(x0, v.x);
        x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y);
        y1 = Math.max(y1, v.y);
      }
    }
    if (focus) {
      v.setFromMatrixPosition(rigs[0].get(focus.bone)!.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse);
      const half = focus.span / 2;
      [x0, x1, y0, y1] = [v.x - half, v.x + half, v.y + focus.lift - half, v.y + focus.lift + half];
    }
    // Room for the ink line.
    const pad = 9;
    const unit = focus ? h / (y1 - y0) : Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0));
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    Object.assign(this.camera, { left: cx - w / 2 / unit, right: cx + w / 2 / unit, top: cy + h / 2 / unit, bottom: cy - h / 2 / unit });
    this.camera.updateProjectionMatrix();

    const restore = studioLight(w, h);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
    restore();
    return this.canvas.toDataURL('image/png');
  }

  /**
   * Clears the set. The most recent model of each kind stays around, because its shaders would
   * otherwise be compiled again for the next picture.
   */
  strike(kind: string, dispose: () => void) {
    this.scene.clear();
    const previous = this.kept.get(kind);
    this.kept.set(kind, dispose);
    previous?.();
  }
}

/** Neutral light, whatever sector the arena is in. Returns the way back. */
function studioLight(w: number, h: number): () => void {
  const uniforms = Object.values(light) as Array<{ value: unknown }>;
  const before = uniforms.map(({ value }) => (typeof value === 'number' ? value : (value as THREE.Vector3).clone()));
  // A frontal sun keeps the faces clean.
  light.uSun.value.set(-0.38, 0.62, 0.7).normalize();
  light.uRes.value.set(w, h);
  light.uDot.value = 7;
  light.uInkPx.value = 1.45;
  light.uFogRange.value.set(500, 900);
  light.uSunCol.value.set('#ffffff');
  light.uShade.value.set('#9a8fd0');
  light.uRim.value.set('#ffffff');
  light.uBlast.value.set(0, 0, 0, 0);
  light.uTime.value = 0.3;
  return () =>
    uniforms.forEach((u, i) => {
      const old = before[i];
      if (typeof old === 'number') u.value = old;
      else (u.value as THREE.Vector3).copy(old as THREE.Vector3);
    });
}

let booth: Booth | null = null;
let broken = false;

function getBooth(): Booth | null {
  if (booth?.lost) booth = null;
  if (booth || broken) return booth;
  try {
    booth = new Booth();
  } catch {
    broken = true;
  }
  return booth;
}

const sectorOf = (start: number): BiomeDef => [...BIOMES, ...WORLD_2_BIOMES].find((b) => b.stageStart === start) ?? BIOMES[0];

function photograph(spec: ThumbSpec): string {
  const studio = getBooth();
  if (!studio) return '';
  const size = SIZE[spec.kind];
  let rig: Rig;
  let url = '';

  if (spec.kind === 'hero') {
    const actor = new HeroActor(spec.index, studio.scene);
    actor.equip(spec.tier, false);
    actor.snap(0.22);
    actor.rig.shadow = false;
    actor.gun!.shadow = false;
    actor.update(0.2, 1.1, { x: 0, z: 0, vx: 0, yaw: 0.22, mood: 'pose', firing: false });
    url = studio.shoot([actor.rig, actor.gun!], size);
    studio.strike(spec.kind, () => actor.dispose());
    return url;
  }

  if (spec.kind === 'gun') {
    rig = new Rig(gunModel(spec.tier), { shadow: false });
    rig.root.rotation.set(0.3, Math.PI / 2 - 0.4, 0);
    rig.sync();
    studio.scene.add(rig.group);
    url = studio.shoot([rig], size);
  } else if (spec.kind === 'villain') {
    rig = new Rig(villainModel(sectorOf(spec.sector), spec.cls), { shadow: false });
    // Snipers are pictured on one knee, with the whole rifle in view.
    const kneels = spec.cls === 'sniper';
    const pose = { x: 0, y: 0, z: 0, yaw: kneels ? 0.85 : 0.3, stride: 1.1, speed: kneels ? 0 : 0.9, flash: 0, squash: 0, strike: 0, frozen: false, spawn: 1, shieldUp: true, scale: 1 };
    poseVillain(rig, spec.cls, pose, 1.2, 0.4, kneels ? 9 : 0.1);
    studio.scene.add(rig.group);
    url = studio.shoot([rig], size);
  } else {
    const sector = sectorOf(spec.sector);
    rig = new Rig(bossModel(sector), { shadow: false });
    const pose = { x: 0, y: 0, z: 0, yaw: 0.24, stride: 0, speed: 0, move: 'idle' as const, k: 0, flash: 0, squash: 0, rage: false, frozen: false, vanish: 0 };
    poseBoss(rig, sector.headgear, pose, 1.2, 0.1);
    studio.scene.add(rig.group);
    url = studio.shoot([rig], size, { bone: 'head', span: 4.6, lift: 0.35 });
  }
  studio.strike(spec.kind, () => rig.dispose());
  return url;
}

// ---------------------------------------------------------------- cache and queue

const cache = new Map<string, string>();
const queue: Array<{ key: string; spec: ThumbSpec; tell: Array<(url: string) => void> }> = [];
let timer = 0;

function develop(key: string, spec: ThumbSpec): string {
  const url = photograph(spec);
  cache.set(key, url);
  return url;
}

function work() {
  timer = 0;
  const job = queue.shift();
  if (!job) return;
  const url = cache.get(job.key) ?? develop(job.key, job.spec);
  for (const tell of job.tell) tell(url);
  // One at a time with a breather in between, so the fight never stutters.
  if (queue.length) timer = window.setTimeout(work, 34);
}

/** The finished picture, if there is one already. */
export function peekThumb(spec: ThumbSpec): string | undefined {
  return cache.get(thumbKey(spec));
}

/** Queues a picture. `tell` runs once it is ready; without it the picture is only prepared. */
export function requestThumb(spec: ThumbSpec, tell?: (url: string) => void) {
  const key = thumbKey(spec);
  const done = cache.get(key);
  if (done !== undefined) {
    tell?.(done);
    return;
  }
  const waiting = queue.find((j) => j.key === key);
  if (waiting) {
    if (tell) waiting.tell.push(tell);
  } else queue.push({ key, spec, tell: tell ? [tell] : [] });
  if (!timer) timer = window.setTimeout(work, 0);
}
