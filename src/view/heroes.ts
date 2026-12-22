/**
 * The squad's models and how they move. Each hero is readable from behind by silhouette alone:
 *   ACE   spiky hair + headband tails      NOVA  two big hair puffs + battery pack
 *   BRICK mohawk + shoulder plates         BYTE  monitor-headed robot
 *   VIX   fox hood + bushy tail            the serious five are in veterans.ts
 * Models face +Z; in combat they are turned around to face the road.
 */
import * as THREE from 'three';
import { WHO } from '../game/squad';
import { gunModel, GunModel } from './guns';
import { Build, Model, Rig, Vec3, clamp, damp, darken, lerp, lighten } from './kit';
import { face, humanoid } from './people';
import { VETERANS } from './veterans';

/** One per hero id, see game/squad.ts. */
const MAKERS: Array<(b: Build) => void> = [
  // ACE
  (b) => {
    const skin = '#f2b48a';
    humanoid(b, { skin, top: '#ff4b3e', top2: '#ffffff', pants: '#2f4a86', boots: '#8a4a2a', glove: '#ffd23c' });
    b.use('torso');
    b.star(0.2, 0.085, 5, 0.05, '#ffffff', [0, 0.32, -0.22]);
    b.box([0.2, 0.5, 0.05], '#ffffff', [0, 0.32, 0.2], { round: 0.02 });
    b.box([0.66, 0.14, 0.46], '#d6322c', [0, 0.57, 0], { round: 0.06 });
    b.box([0.68, 0.09, 0.46], '#6b3a22', [0, 0.3, 0], { r: [0, 0, 0.7], round: 0.03 });
    b.use('head');
    b.ball(0.36, skin, [0, 0.3, 0], { s: [1, 0.98, 0.95] });
    b.both((s) => b.ball(0.08, skin, [s * 0.35, 0.26, 0]));
    face(b, 0.29, 0.3, '#b06a10', '#2f7de0', { smirk: true });
    b.ball(0.05, darken(skin, 0.1), [0, 0.2, 0.36]);
    // spiky hair
    const hair = '#ffc22e';
    b.dome(0.385, hair, [0, 0.33, -0.03], 1.35, { r: [-0.35, 0, 0] });
    const spikes: Array<[number, number, number, number, number]> = [
      [0, 0.72, 0.1, 0.5, 0], [0.2, 0.68, 0.02, 0.1, -0.55], [-0.2, 0.68, 0.02, 0.1, 0.55], [0, 0.72, -0.2, -0.6, 0],
      [0.28, 0.5, -0.22, -0.9, -0.7], [-0.28, 0.5, -0.22, -0.9, 0.7], [0, 0.45, -0.36, -1.3, 0],
    ];
    for (const [x, y, z, rx, rz] of spikes) b.cone(0.15, 0.36, hair, [x, y, z], { r: [rx, 0, rz], seg: 7 });
    b.cyl(0.392, 0.392, 0.11, '#e8362c', [0, 0.45, -0.01], { r: [-0.14, 0, 0], seg: 22 });
    b.bone('tail', 'head', [0.12, 0.42, -0.36]);
    b.box([0.17, 0.15, 0.12], '#c92a24', [0, 0, 0], { round: 0.05 });
    b.horn([[0.02, 0, 0], [0.1, 0.02, -0.18], [0.2, -0.14, -0.3], [0.2, -0.38, -0.34]], 0.05, 0.075, '#e8362c');
    b.horn([[-0.02, 0, 0], [0.0, -0.06, -0.14], [0.06, -0.26, -0.2], [0.02, -0.5, -0.2]], 0.045, 0.07, '#ff5a4a');
  },
  // NOVA
  (b) => {
    const skin = '#a8633c';
    humanoid(b, { skin, top: '#17c3b2', top2: '#ffd23c', pants: '#253a63', boots: '#ffd23c', glove: '#f5f7ff', sleeve: '#17c3b2' });
    b.use('torso');
    b.box([0.12, 0.62, 0.45], '#ffd23c', [0.17, 0.32, 0.0], { round: 0.03 }).box([0.12, 0.62, 0.45], '#ffd23c', [-0.17, 0.32, 0.0], { round: 0.03 });
    b.box([0.46, 0.5, 0.2], '#39466e', [0, 0.32, -0.3], { round: 0.07, g: -1 });
    b.both((s) => {
      b.cyl(0.08, 0.08, 0.42, '#7dfff0', [s * 0.13, 0.34, -0.42], { g: 1, seg: 12 });
      b.cyl(0.1, 0.1, 0.08, '#ffd23c', [s * 0.13, 0.56, -0.42], { seg: 12 }).cyl(0.1, 0.1, 0.08, '#ffd23c', [s * 0.13, 0.12, -0.42], { seg: 12 });
    });
    b.use('head');
    b.ball(0.35, skin, [0, 0.3, 0], { s: [1, 0.98, 0.95] });
    face(b, 0.27, 0.29, '#3b1f4a', '#17c3b2', { lash: true, smirk: true });
    b.ball(0.045, darken(skin, 0.14), [0, 0.18, 0.34]);
    const hair = '#7b3df0';
    b.dome(0.38, hair, [0, 0.33, -0.03], 1.4, { r: [-0.38, 0, 0] });
    b.both((s) => {
      b.ball(0.29, hair, [s * 0.36, 0.64, -0.08], { seg: 14 });
      b.ball(0.17, lighten(hair, 0.18), [s * 0.44, 0.78, 0.02], { seg: 10 });
      b.ball(0.15, darken(hair, 0.15), [s * 0.5, 0.58, -0.22], { seg: 10 });
      b.ring(0.13, 0.045, '#ffd23c', [s * 0.24, 0.52, -0.06], { r: [0.4, s * 0.9, 0], seg: 14 });
      // goggles pushed up
      b.rod(0.115, 0.115, 0.09, '#ffd23c', [s * 0.13, 0.56, 0.28], { r: [-0.55, 0, 0], seg: 14 });
      b.rod(0.085, 0.085, 0.03, '#7dfff0', [s * 0.13, 0.585, 0.325], { r: [-0.55, 0, 0], seg: 14, g: 0.7 });
    });
    b.bone('tail', 'head', [0, 0.1, -0.34]);
    b.ball(0.12, hair, [0, 0, 0]).ball(0.09, hair, [0, -0.12, -0.03]);
  },
  // BRICK
  (b) => {
    const skin = '#e79a76';
    humanoid(b, { skin, top: '#4fae3b', top2: '#ffc93c', pants: '#6b4a35', boots: '#3a3350', glove: '#3a3350', sleeve: skin, wide: 1.36 });
    b.use('torso');
    b.box([0.92, 0.42, 0.52], '#3b8a2d', [0, 0.34, 0], { round: 0.12, g: -1 });
    b.box([0.6, 0.34, 0.12], '#2f6f25', [0, 0.34, -0.27], { round: 0.05 });
    for (let i = 0; i < 6; i++) b.cyl(0.04, 0.04, 0.17, '#ffc93c', [-0.34 + i * 0.135, 0.52 - i * 0.075, -0.33], { r: [0, 0, 0.5], seg: 8, g: -1 });
    b.both((s) => {
      b.ball(0.28, '#8d97b5', [s * 0.52, 0.58, 0], { s: [1, 0.8, 1.05], g: -1, seg: 14 });
      b.ball(0.06, '#ffc93c', [s * 0.62, 0.72, 0.1]);
      b.cone(0.07, 0.2, '#e9eefa', [s * 0.56, 0.82, -0.04], { r: [0, 0, -s * 0.25], seg: 8 });
    });
    b.use('armL').pill(0.135, 0.16, skin, [0, -0.18, 0]);
    b.use('armR').pill(0.135, 0.16, skin, [0, -0.18, 0]);
    b.use('head');
    b.box([0.56, 0.6, 0.54], skin, [0, 0.28, 0], { round: 0.2 });
    b.box([0.5, 0.24, 0.3], darken(skin, 0.14), [0, 0.1, 0.16], { round: 0.1 });
    face(b, 0.33, 0.25, '#a8431c', '#3a7d2c');
    b.box([0.2, 0.05, 0.03], '#ffffff', [0, 0.12, 0.32], { round: 0.01 });
    b.both((s) => b.ball(0.075, skin, [s * 0.3, 0.26, 0]));
    b.bone('tail', 'head', [0, 0.5, -0.02]);
    const crest: Array<[number, number]> = [[0.3, 0], [0.34, 0.2], [0.18, 0.18], [0.16, 0.42], [0, 0.32], [-0.08, 0.46], [-0.18, 0.26], [-0.34, 0.3], [-0.3, 0.06], [-0.36, -0.14], [-0.22, -0.2], [0, 0]];
    b.slab(crest, 0.17, '#ff5a2a', [0, 0, 0], { r: [0, -Math.PI / 2, 0], bevel: 0.045 });
    b.slab(crest, 0.21, '#ffb02e', [0, -0.06, 0], { r: [0, -Math.PI / 2, 0], s: [0.86, 0.62, 1], bevel: 0.04 });
  },
  // BYTE
  (b) => {
    const shell = '#f3f6fd';
    humanoid(b, { skin: '#8f9cc0', top: shell, top2: '#3f8cff', pants: '#46527e', boots: '#3f8cff', glove: '#3f8cff', sleeve: shell });
    b.use('torso');
    b.box([0.66, 0.2, 0.46], '#3f8cff', [0, 0.14, 0], { round: 0.07, g: -1 });
    b.box([0.4, 0.34, 0.12], '#46527e', [0, 0.38, -0.23], { round: 0.04 });
    for (let i = 0; i < 3; i++) b.box([0.3, 0.05, 0.05], '#ffb02e', [0, 0.28 + i * 0.1, -0.29], { g: 1, round: 0.02 });
    b.ball(0.09, '#5cf2ff', [0, 0.4, 0.21], { g: 1, s: [1, 1, 0.4] });
    b.use('head');
    b.box([0.76, 0.62, 0.52], shell, [0, 0.34, 0], { round: 0.14, g: -1 });
    b.box([0.6, 0.44, 0.06], '#1d2140', [0, 0.34, 0.25], { round: 0.03 });
    b.both((s) => {
      b.box([0.1, 0.17, 0.03], '#5cf2ff', [s * 0.13, 0.38, 0.29], { g: 1, round: 0.012 });
      b.axle(0.14, 0.12, '#3f8cff', [s * 0.42, 0.34, 0], { g: -1 });
      b.axle(0.07, 0.14, '#ffd23c', [s * 0.42, 0.34, 0]);
    });
    b.box([0.2, 0.04, 0.03], '#5cf2ff', [0, 0.22, 0.29], { g: 1, round: 0.012 });
    b.box([0.44, 0.3, 0.06], '#d5def2', [0, 0.36, -0.26], { round: 0.03 });
    for (let i = 0; i < 3; i++) b.box([0.3, 0.035, 0.03], '#46527e', [0, 0.28 + i * 0.08, -0.29], { round: 0.01 });
    b.bone('tail', 'head', [0.16, 0.64, 0]);
    b.cyl(0.025, 0.035, 0.32, '#46527e', [0, 0.16, 0], { seg: 8 });
    b.ball(0.085, '#ff4b6e', [0, 0.36, 0], { g: 1, seg: 12 });
  },
  // VIX
  (b) => {
    const fur = '#ff8a2a';
    const skin = '#ffd9b8';
    humanoid(b, { skin, top: '#3b3160', top2: fur, pants: '#4a3f72', boots: '#2b2440', glove: '#ffffff', sleeve: '#3b3160' });
    b.use('torso');
    b.lathe([[0.2, 0.62], [0.36, 0.55], [0.47, 0.34], [0.43, 0.28], [0.3, 0.5]], fur, [0, 0.02, 0], { s: [1.02, 1, 0.82] });
    b.box([0.12, 0.6, 0.1], '#c2673a', [0.05, 0.24, -0.27], { r: [0, 0, 0.6], round: 0.04 });
    b.use('head');
    b.ball(0.33, skin, [0, 0.28, 0.02]);
    face(b, 0.24, 0.29, '#c25a12', '#38b048', { lash: true, smirk: true });
    b.dome(0.41, fur, [0, 0.3, -0.04], 1.6, { r: [-0.62, 0, 0] });
    b.ball(0.32, fur, [0, 0.22, -0.13], { s: [1.1, 0.95, 0.95] });
    b.both((s) => {
      b.cone(0.17, 0.42, fur, [s * 0.24, 0.74, -0.03], { r: [-0.1, 0, -s * 0.28], seg: 9, s: [1, 1, 0.6] });
      b.cone(0.1, 0.27, '#fff3df', [s * 0.235, 0.72, 0.035], { r: [-0.1, 0, -s * 0.28], seg: 9, s: [1, 1, 0.5] });
      b.cone(0.085, 0.16, '#2b2440', [s * 0.297, 0.905, -0.05], { r: [-0.1, 0, -s * 0.28], seg: 9, s: [1, 1, 0.65] });
    });
    b.bone('tail', 'hips', [0, 0.06, -0.18]);
    b.horn([[0, 0, 0], [0, 0.02, -0.26], [0, 0.2, -0.46], [0, 0.48, -0.5]], 0.09, 0.2, fur);
    b.ball(0.205, '#fff3df', [0, 0.56, -0.5], { s: [1, 1.35, 1] });
    b.cone(0.17, 0.26, '#fff3df', [0, 0.85, -0.46], { r: [0.15, 0, 0], seg: 12 });
  },
  ...VETERANS,
];

const cache: Array<Model | undefined> = [];

export function heroModel(index: number): Model {
  let m = cache[index];
  if (!m) {
    const b = new Build();
    MAKERS[index](b);
    // The weapon hangs off this bone so the whole upper body can aim it.
    b.bone('gun', 'torso', [-0.3, 0.36, 0.24]);
    m = b.done();
    cache[index] = m;
  }
  return m;
}

// ---------------------------------------------------------------- animation

const DOWN = new THREE.Vector3(0, -1, 0);
const vA = new THREE.Vector3();
const vB = new THREE.Vector3();
const ARM = 0.53;

/** Points a limb at a spot in its parent's space, stretching it a little if needed. */
export function reach(limb: THREE.Object3D, target: THREE.Vector3, rest = ARM) {
  vA.copy(target).sub(limb.position);
  const d = vA.length();
  limb.quaternion.setFromUnitVectors(DOWN, vA.divideScalar(Math.max(d, 0.001)));
  const k = clamp(d / rest, 0.72, 1.5);
  limb.scale.set(1, k, 1);
}

export type HeroMood = 'fight' | 'run' | 'cheer' | 'stun' | 'frozen' | 'pose';

export interface HeroInput {
  x: number;
  z: number;
  /** height of whatever the hero is standing on */
  y?: number;
  /** lateral velocity in units/s */
  vx: number;
  /** heading in radians: 0 looks down the road */
  yaw: number;
  mood: HeroMood;
  firing: boolean;
}

export class HeroActor {
  readonly rig: Rig;
  gun: Rig | null = null;
  gunInfo: GunModel | null = null;
  tier = 0;
  private kick = 0;
  private spin = 0;
  private spinSpeed = 0;
  private phase = Math.random() * 6;
  private hop = 0;
  private turn = 0;
  private drop = 0;
  private lean = 0;
  private yaw = 0;
  private swap = 0;
  private hurt = 0;
  readonly muzzle = new THREE.Vector3();

  constructor(readonly index: number, private readonly parent: THREE.Object3D, readonly heavy = index === WHO.brick || index === WHO.kane) {
    this.rig = new Rig(heroModel(index));
    parent.add(this.rig.group);
  }

  setVisible(on: boolean) {
    this.rig.group.visible = on;
    if (this.gun) this.gun.group.visible = on;
  }

  /** Falls in from above: used when a new member joins the squad. */
  dropIn() {
    this.drop = 1;
  }

  equip(tier: number, celebrate: boolean) {
    if (this.tier === tier && this.gun) return;
    if (this.gun) {
      this.gun.root.removeFromParent();
      this.gun.group.removeFromParent();
      this.gun.dispose();
    }
    this.tier = tier;
    this.gunInfo = gunModel(tier);
    this.gun = new Rig(this.gunInfo, { ink: 0.85 });
    this.rig.get('gun')!.add(this.gun.root);
    this.parent.add(this.gun.group);
    if (celebrate) {
      this.hop = 1;
      this.swap = 1;
    }
  }

  /** Hands the gun back: the member stays in line without one. */
  disarm() {
    if (!this.gun) return;
    this.gun.root.removeFromParent();
    this.gun.group.removeFromParent();
    this.gun.dispose();
    this.gun = null;
    this.gunInfo = null;
    this.tier = 0;
  }

  /** White flash and a flinch. */
  ouch() {
    this.hurt = 1;
    this.hop = Math.max(this.hop, 0.6);
  }

  /** Faces the given way at once instead of turning there. */
  snap(yaw: number) {
    this.turn = yaw;
  }

  fire(power = 1) {
    this.kick = Math.min(1.3, this.kick + power);
    this.spinSpeed = 26;
  }

  update(dt: number, time: number, s: HeroInput) {
    const { rig } = this;
    const hips = rig.get('hips')!;
    const torso = rig.get('torso')!;
    const head = rig.get('head')!;
    const armL = rig.get('armL')!;
    const armR = rig.get('armR')!;
    const legL = rig.get('legL')!;
    const legR = rig.get('legR')!;
    const tail = rig.get('tail');
    const gunBone = rig.get('gun')!;

    this.kick = Math.max(0, this.kick - dt * 7.5);
    this.hop = Math.max(0, this.hop - dt * 2.6);
    this.swap = Math.max(0, this.swap - dt * 3.2);
    this.drop = Math.max(0, this.drop - dt * 2.2);
    this.hurt = Math.max(0, this.hurt - dt * 6);
    this.spinSpeed = Math.max(s.firing ? 14 : 0, this.spinSpeed - dt * 22);
    this.spin += this.spinSpeed * dt;

    const frozen = s.mood === 'frozen';
    const t = frozen ? 0 : time;
    const speed = s.mood === 'run' ? 7.5 : Math.abs(s.vx);
    const moving = clamp(speed / 3.2, 0, 1);
    if (!frozen) this.phase += dt * (3 + speed * 2.1);
    const ph = this.phase;
    const swing = Math.sin(ph) * moving;

    // Turn towards the camera to celebrate, otherwise face the road.
    const face = s.mood === 'cheer' ? 0 : s.mood === 'pose' ? s.yaw : Math.PI;
    this.turn += (face - this.turn) * damp(s.mood === 'pose' ? 60 : 9, dt);
    this.yaw += (s.yaw - this.yaw) * damp(14, dt);

    const hopY = Math.sin(this.hop * Math.PI) * 0.42;
    const dropY = this.drop * this.drop * 9;
    const breathe = Math.sin(t * 2.6 + this.index * 1.3) * 0.012;
    const cheerY = s.mood === 'cheer' ? Math.abs(Math.sin(t * 7 + this.index * 0.9)) * 0.34 : 0;
    const bounce = Math.abs(Math.cos(ph)) * 0.07 * moving;

    rig.root.position.set(s.x, (s.y ?? 0) + hopY + dropY + cheerY, s.z);
    rig.root.rotation.set(0, this.turn - (s.mood === 'pose' || s.mood === 'cheer' ? 0 : this.yaw * 0.55), 0);
    const land = this.drop > 0 && this.drop < 0.12 ? 1 - this.drop / 0.12 : 0;
    rig.root.scale.set(1 + land * 0.2, 1 - land * 0.25, 1 + land * 0.2);

    // Hips lead sideways movement while the chest keeps aiming.
    const stride = s.mood === 'run' ? 0 : clamp(-s.vx * 0.22, -0.9, 0.9);
    hips.position.y = 0.6 + breathe + bounce - (s.mood === 'stun' ? 0.06 : 0);
    hips.rotation.set(0, stride, 0);
    this.lean += ((s.mood === 'run' ? 0.3 : 0.08) - this.lean) * damp(10, dt);
    torso.rotation.set(
      this.lean - this.kick * 0.12 + (s.mood === 'stun' ? 0.35 + Math.sin(t * 6) * 0.08 : 0),
      -stride - (s.mood === 'pose' ? 0 : this.yaw * 0.45) + swing * 0.12,
      s.mood === 'stun' ? Math.sin(t * 4) * 0.2 : clamp(-s.vx * 0.03, -0.18, 0.18)
    );
    head.rotation.set(
      -this.lean * 0.7 + (s.mood === 'stun' ? 0.25 : 0) + Math.sin(t * 1.7 + this.index) * 0.03,
      s.mood === 'fight' ? -this.yaw * 0.3 + Math.sin(t * 0.8 + this.index * 2) * 0.08 : 0,
      s.mood === 'stun' ? Math.sin(t * 5) * 0.28 : 0
    );

    const wide = this.heavy ? 0.16 : 0.1;
    legL.rotation.set(swing * 0.95 - 0.1 * (1 - moving), 0, wide * (1 - moving * 0.6));
    legR.rotation.set(-swing * 0.95 + 0.14 * (1 - moving), 0, -wide * (1 - moving * 0.6));

    if (tail) {
      const flow = Math.sin(t * 3.4 + this.index) * 0.12 + swing * 0.2;
      tail.rotation.set(-0.1 - moving * 0.35 + this.kick * 0.2, flow + clamp(-s.vx * 0.08, -0.5, 0.5), flow * 0.6);
    }

    if (this.gun && this.gunInfo) {
      const big = this.tier >= 8;
      const size = (big ? 0.86 : 0.98) * (1 + this.swap * 0.5) * (this.heavy ? 1.08 : 1);
      const out = this.heavy ? -0.44 : -0.32;
      gunBone.rotation.order = s.mood === 'pose' ? 'ZYX' : 'XYZ';
      if (s.mood === 'cheer') {
        gunBone.position.set(-0.56, 0.84 + Math.sin(t * 7 + this.index) * 0.08, 0.06);
        gunBone.rotation.set(-1.42, 0.2, 0);
      } else if (s.mood === 'pose') {
        // Slung across the chest, muzzle up and out, so the whole gun shows.
        gunBone.position.set(out + 0.02, 0.12, 0.42);
        gunBone.rotation.set(0, 1.12, 0.5);
      } else if (s.mood === 'run') {
        gunBone.position.set(out + 0.08, 0.3 + bounce * 0.4, 0.34);
        gunBone.rotation.set(-0.5, 0.5, 0.1);
      } else {
        gunBone.position.set(out, 0.42 + breathe, 0.3 - this.kick * 0.16);
        gunBone.rotation.set(-this.lean - this.kick * 0.16 + (s.mood === 'stun' ? 0.7 : 0), 0, 0);
      }
      gunBone.scale.setScalar(size);
      const spinBone = this.gun.get('spin');
      if (spinBone) spinBone.rotation.z = this.spin;

      gunBone.updateMatrix();
      vB.set(0, -0.12, -0.02).applyMatrix4(gunBone.matrix);
      reach(armR, vB);
      const front = clamp(this.gunInfo.muzzle[2] * 0.42, 0.18, 0.56);
      vB.set(0.06, -0.02, front).applyMatrix4(gunBone.matrix);
      if (s.mood === 'cheer') vB.set(0.62, 0.95 + Math.sin(t * 9 + this.index) * 0.1, 0.05);
      reach(armL, vB);
    } else {
      const wave = s.mood === 'cheer' ? 2.6 : 0;
      armL.scale.set(1, 1, 1);
      armR.scale.set(1, 1, 1);
      armL.rotation.set(-swing * 0.8, 0, 0.18 + wave + Math.sin(t * 9) * wave * 0.1);
      armR.rotation.set(swing * 0.8, 0, -0.18 - wave - Math.sin(t * 9) * wave * 0.1);
    }

    rig.sync();
    if (this.gun && this.gunInfo) {
      this.gun.sync();
      const m: Vec3 = this.gunInfo.muzzle;
      this.muzzle.set(m[0], m[1], m[2]).applyMatrix4(this.gun.root.matrixWorld);
    } else {
      this.muzzle.set(s.x, 1.2, s.z - 0.6);
    }

    rig.look.uTintAmt.value = lerp(rig.look.uTintAmt.value, frozen ? 0.55 : 0, damp(12, dt));
    rig.look.uTint.value.set('#8fdcff');
    rig.look.uFlash.value = this.hurt > 0.45 ? 0.8 : 0;
    if (this.gun) this.gun.look.uFlash.value = this.swap > 0.75 ? 1 : 0;
  }

  dispose() {
    this.rig.group.removeFromParent();
    this.rig.dispose();
    if (this.gun) {
      this.gun.group.removeFromParent();
      this.gun.dispose();
    }
  }
}
