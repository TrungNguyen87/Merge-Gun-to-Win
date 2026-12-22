/** Villains and bosses on the road. Rigs are pooled by model, and break into their parts when beaten. */
import * as THREE from 'three';
import type { Boss, Foe } from '../game/combat';
import type { BiomeDef } from '../game/types';
import { BOSS_BODY, bossModel, poseBoss } from './bosses';
import { Model, Rig, clamp, damp } from './kit';
import { SHAPES, poseVillain, villainModel } from './villains';

/** Rough standing height of a goon in world units, before class scaling. */
const GOON_HEIGHT = 1.75;
/** Whoever wears a steel coat without carrying a shield, on levels where everybody is plated. */
const STEEL = '#a9c4e4';

// ---------------------------------------------------------------- pool

/** Keeps finished rigs around so a new wave does not have to build materials again. */
export class RigPool {
  private free = new Map<string, Rig[]>();

  constructor(private readonly parent: THREE.Object3D) {}

  take(key: string, model: () => Model): Rig {
    const rig = this.free.get(key)?.pop();
    if (rig) {
      rig.resetPose();
      rig.group.visible = true;
      rig.shadow = true;
      rig.look.uFlash.value = 0;
      rig.look.uTintAmt.value = 0;
      rig.look.uMono.value = 0;
      return rig;
    }
    const fresh = new Rig(model());
    this.parent.add(fresh.group);
    return fresh;
  }

  give(key: string, rig: Rig) {
    rig.group.visible = false;
    const list = this.free.get(key);
    if (list) list.push(rig);
    else this.free.set(key, [rig]);
  }

  /** Throws away idle rigs, for example when their sector is left behind. */
  empty(keep: (key: string) => boolean = () => false) {
    for (const [key, list] of this.free) {
      if (keep(key)) continue;
      for (const rig of list) {
        rig.group.removeFromParent();
        rig.dispose();
      }
      this.free.delete(key);
    }
  }
}

// ---------------------------------------------------------------- living villains

export class FoeActor {
  readonly key: string;
  readonly rig: Rig;
  x = 0;
  y = 0;
  z = 0;
  /** top of the head above the ground */
  height: number;
  maxHp = 1;
  seen = true;
  private yaw = 0;

  constructor(private readonly pool: RigPool, readonly foe: Foe, private readonly biome: BiomeDef) {
    const big = foe.kind === 'boss' || foe.kind === 'decoy';
    this.key = `${biome.stageStart}:${big ? 'boss' : foe.cls}`;
    this.rig = pool.take(this.key, () => (big ? bossModel(biome) : villainModel(biome, foe.cls)));
    if (foe.kind === 'decoy') this.rig.shadow = false;
    const body = BOSS_BODY[biome.headgear];
    const shape = SHAPES[foe.cls];
    this.height = big ? body.height * body.scale : GOON_HEIGHT * shape.scale * (0.55 + 0.45 * shape.h) * foe.size;
  }

  get big(): boolean {
    return this.foe.kind === 'boss' || this.foe.kind === 'decoy';
  }

  update(dt: number, time: number, frozen: boolean, taunt: boolean, squadX: number) {
    const f = this.foe;
    this.maxHp = f.maxHp;
    this.x = f.x;
    this.y = f.y;
    this.z = f.z;

    if (this.big) {
      const b = f as Boss;
      const look = clamp((squadX - f.x) * 0.06, -0.3, 0.3);
      this.yaw += (look - this.yaw) * damp(5, dt);
      poseBoss(
        this.rig,
        this.biome.headgear,
        {
          x: f.x,
          y: taunt ? Math.abs(Math.sin(time * 5)) * 0.35 : 0,
          z: f.z,
          yaw: this.yaw,
          stride: f.stride,
          speed: f.pace,
          move: f.kind === 'decoy' ? 'idle' : b.move,
          k: b.k ?? 0,
          flash: f.flash,
          squash: f.squash,
          rage: !!b.rage,
          frozen,
          vanish: b.vanish ?? 0,
        },
        time + f.seed * (f.kind === 'decoy' ? 1 : 0),
        dt
      );
      if (f.kind === 'decoy') {
        // The tell: fakes are a shade too sandy and throw no shadow.
        this.rig.look.uTint.value.set('#ffe3a6');
        this.rig.look.uTintAmt.value = 0.34;
      }
      return;
    }

    // They look where they are going, and at the squad once they have arrived.
    const facing = f.cls === 'sniper' && f.pace === 0 ? Math.atan2(f.aim - f.x, -f.z) : f.pace > 0 ? clamp(Math.atan2(f.hx, Math.max(0.05, f.hz)), -1.35, 1.35) : 0;
    this.yaw += (facing - this.yaw) * damp(9, dt);
    const party = taunt ? time * 6.5 + f.seed * 3 : 0;
    poseVillain(
      this.rig,
      f.cls,
      {
        x: f.x,
        y: f.y + (taunt ? Math.abs(Math.sin(party)) * 0.45 : 0),
        z: f.z,
        yaw: this.yaw + (taunt ? Math.sin(party * 0.5) * 0.5 : 0) + (f.stun > 0 ? Math.sin(time * 14) * 0.25 : 0),
        stride: f.stride,
        speed: f.pace,
        flash: f.flash,
        squash: f.squash,
        strike: taunt ? 0.35 + 0.18 * Math.sin(party) : f.strike,
        frozen,
        spawn: f.spawn,
        shieldUp: f.shield > 0,
        scale: f.size,
      },
      time,
      f.seed,
      dt
    );
    if (f.cls !== 'shield' && f.maxShield > 0) {
      this.rig.look.uTint.value.set(STEEL);
      this.rig.look.uTintAmt.value = Math.max(this.rig.look.uTintAmt.value, f.shield > 0 ? 0.52 : 0);
    }
  }

  /** Business end of the weapon in world space. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    const prop = this.rig.get('prop');
    return prop ? prop.localToWorld(out.set(0, 0.03, 1.66)) : out.set(this.x, 1.1, this.z + 1);
  }

  /** Vanishes without a fuss. */
  release() {
    this.pool.give(this.key, this.rig);
  }

  /** Falls apart; the returned wreck gives the rig back to the pool when it is done. */
  shatter(pushX: number, pushZ: number, power: number): Wreck {
    return new Wreck(this.rig, pushX, pushZ, power, () => this.pool.give(this.key, this.rig));
  }
}

// ---------------------------------------------------------------- falling apart

interface Piece {
  bone: number;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
  vel: THREE.Vector3;
  axis: THREE.Vector3;
  turn: number;
  now: THREE.Matrix4;
}

interface Weld {
  bone: number;
  to: Piece;
  rel: THREE.Matrix4;
}

const tq = new THREE.Quaternion();
const tm = new THREE.Matrix4();
const ts = new THREE.Vector3();

export class Wreck {
  private pieces: Piece[] = [];
  private welds: Weld[] = [];
  private t = 0;
  private readonly life: number;

  constructor(private readonly rig: Rig, pushX: number, pushZ: number, power: number, private readonly done: () => void) {
    this.life = 0.75 + power * 0.12;
    const { bones } = rig.model;
    const byBone = new Map<number, Piece>();
    bones.forEach((def, i) => {
      if (i === 0) return;
      const now = rig.matrixOf(i).clone();
      // Faces stay on their heads.
      const parent = byBone.get(def.parent);
      if ((def.name === 'faceA' || def.name === 'faceB') && parent) {
        this.welds.push({ bone: i, to: parent, rel: parent.now.clone().invert().multiply(now) });
        return;
      }
      const p: Piece = {
        bone: i,
        now,
        pos: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        scale: new THREE.Vector3(),
        vel: new THREE.Vector3(
          pushX + (Math.random() - 0.5) * 5 * power,
          (3 + Math.random() * 4.5) * power,
          pushZ + (Math.random() - 0.7) * 4 * power
        ),
        axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        turn: 5 + Math.random() * 11,
      };
      now.decompose(p.pos, p.quat, p.scale);
      byBone.set(i, p);
      this.pieces.push(p);
    });
    rig.look.uFlash.value = 0.9;
    rig.look.uTintAmt.value = 0;
  }

  /** Returns false once the last piece is gone. */
  update(dt: number, roadStep: number): boolean {
    this.t += dt;
    if (this.t >= this.life) {
      this.done();
      return false;
    }
    if (this.t > 0.05) this.rig.look.uFlash.value = 0;
    const shrink = 1 - clamp((this.t - this.life + 0.24) / 0.24, 0, 1);
    for (const p of this.pieces) {
      p.vel.y -= 19 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.pos.z += roadStep;
      if (p.pos.y < 0.16) {
        p.pos.y = 0.16;
        p.vel.y = Math.abs(p.vel.y) * 0.42;
        p.vel.x *= 0.65;
        p.vel.z *= 0.65;
        p.turn *= 0.55;
      }
      p.quat.premultiply(tq.setFromAxisAngle(p.axis, p.turn * dt));
      p.now.compose(p.pos, p.quat, ts.copy(p.scale).multiplyScalar(shrink));
      this.rig.setMatrix(p.bone, p.now);
    }
    for (const w of this.welds) this.rig.setMatrix(w.bone, tm.multiplyMatrices(w.to.now, w.rel));
    return true;
  }

  cancel() {
    this.done();
  }
}
