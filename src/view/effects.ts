/** Ready-made effects on top of the batched particles, lines and road markings. */
import * as THREE from 'three';
import { D, Decals, Lines, P, Particles } from './fx';
import { clamp, easeOut, light, lighten } from './kit';

interface Bolt {
  pts: THREE.Vector3[];
  width: number;
  color: string;
  t: number;
  dur: number;
  /** sideways jitter for lightning, 0 for straight lines */
  jag: number;
  /** narrows to a point at the far end */
  taper: boolean;
}

interface Mark {
  kind: number;
  x: number;
  z: number;
  w: number;
  l: number;
  color: string;
  t: number;
  dur: number;
  alpha: number;
  spin: number;
}

export interface Boom {
  colors: string[];
  smoke?: string[];
  scorch?: boolean;
  shake?: number;
}

export const FIRE: Boom = { colors: ['#ffe14a', '#ff8a2a', '#ff4b3e'], smoke: ['#fff6e3', '#ffc98a', '#ff9a4a'], scorch: true };

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const side = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Effects {
  readonly particles = new Particles();
  readonly lines = new Lines();
  readonly decals = new Decals();
  /** 0..1, squared before use so small knocks stay small */
  trauma = 0;
  private bolts: Bolt[] = [];
  private marks: Mark[] = [];
  private queue: Array<{ t: number; run: () => void }> = [];
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.decals.mesh.renderOrder = -4;
    scene.add(this.particles.points, this.lines.mesh, this.decals.mesh);
  }

  begin() {
    this.lines.begin();
    this.decals.begin();
  }

  /** Advances everything and writes it to the batches; `roadStep` is how far the road rolled by. */
  update(dt: number, roadStep: number) {
    this.time += dt;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      q.t -= dt;
      if (q.t > 0) continue;
      this.queue.splice(i, 1);
      q.run();
    }
    this.particles.update(dt, roadStep);
    this.marks = this.marks.filter((m) => (m.t += dt) < m.dur);
    for (const m of this.marks) {
      m.z += roadStep;
      const k = m.t / m.dur;
      const fade = m.kind === D.shock || m.kind === D.puddle ? 1 : 1 - k * k;
      this.decals.add(m.kind, m.x, m.z, m.w, m.l, m.color, m.kind === D.shock ? easeOut(k) : k, m.alpha * fade, m.spin);
    }
    this.bolts = this.bolts.filter((s) => (s.t += dt) < s.dur);
    for (const s of this.bolts) this.drawBolt(s);
    light.uBlast.value.w *= Math.exp(-dt * 13);
    if (light.uBlast.value.w < 0.02) light.uBlast.value.w = 0;
  }

  end() {
    this.lines.end();
    this.decals.end();
  }

  clear() {
    this.particles.clear();
    this.bolts.length = 0;
    this.marks.length = 0;
    this.queue.length = 0;
    this.trauma = 0;
    light.uBlast.value.w = 0;
  }

  later(seconds: number, run: () => void) {
    this.queue.push({ t: seconds, run });
  }

  shake(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Lights up whatever stands nearby; the strongest flash wins. */
  blast(x: number, y: number, z: number, power: number, color: string) {
    const v = light.uBlast.value;
    if (power < v.w) return;
    v.set(x, y, z, power);
    light.uBlastCol.value.set(color);
  }

  mark(kind: number, x: number, z: number, w: number, color: string, dur: number, alpha = 1, l = w) {
    if (this.marks.length > 34) this.marks.shift();
    this.marks.push({ kind, x, z, w, l, color, t: 0, dur, alpha, spin: kind === D.scorch || kind === D.puddle ? Math.random() * 6 : 0 });
  }

  bolt(pts: THREE.Vector3[], width: number, color: string, dur: number, jag = 0, taper = false) {
    this.bolts.push({ pts: pts.map((p) => p.clone()), width, color, t: 0, dur, jag, taper });
  }

  private drawBolt(s: Bolt) {
    const left = 1 - s.t / s.dur;
    const w = s.width * (s.jag ? 0.45 + 0.55 * left : left);
    for (let i = 0; i + 1 < s.pts.length; i++) {
      const from = s.pts[i];
      const to = s.pts[i + 1];
      if (!s.jag) {
        this.lines.add(from, to, w, s.taper ? w * 0.08 : w, s.color);
        continue;
      }
      const len = from.distanceTo(to);
      const n = clamp(Math.round(len / 0.8), 2, 12);
      side.subVectors(to, from).normalize().cross(UP).normalize();
      a.copy(from);
      for (let k = 1; k <= n; k++) {
        b.lerpVectors(from, to, k / n);
        if (k < n) {
          b.addScaledVector(side, (Math.random() - 0.5) * s.jag * 2);
          b.y += (Math.random() - 0.5) * s.jag * 1.6;
        }
        this.lines.add(a, b, w, w, s.color);
        a.copy(b);
      }
    }
  }

  // ---- the vocabulary

  muzzle(at: THREE.Vector3, color: string, size: number) {
    this.particles.emit(at.x, at.y, at.z, { shape: P.spark, colors: [lighten(color, 0.35)], count: 1, size: [size, size * 1.35], life: [0.05, 0.07], turn: 0 });
    this.blast(at.x, at.y + 0.2, at.z - 0.4, 0.3 + size * 0.22, color);
  }

  casing(at: THREE.Vector3) {
    this.particles.emit(at.x + 0.1, at.y, at.z + 0.55, {
      shape: P.shard, colors: ['#ffc928'], count: 1, size: [0.11, 0.14], life: [0.4, 0.55], push: [1.6 + Math.random(), 2.6, 0.8], gravity: 16, bounce: true, turn: 20,
    });
  }

  impact(x: number, y: number, z: number, color: string, big: boolean) {
    this.particles.emit(x, y, z + 0.35, {
      shape: P.spark, colors: ['#ffffff', color], count: big ? 4 : 2, size: big ? [0.45, 0.8] : [0.24, 0.42], life: [0.09, 0.2], speed: big ? [3, 7] : [1.5, 4], drag: 5, push: [0, 0.6, 1.6],
    });
  }

  dust(x: number, z: number, count: number, size = 0.4, color = '#fff6e3') {
    this.particles.emit(x, 0.15, z, { shape: P.puff, colors: [color], count, size: [size * 0.7, size * 1.3], life: [0.3, 0.55], speed: [0.8, 2.2], up: 0.7, drag: 3.2, grow: size * 0.5, spread: size });
  }

  coins(x: number, y: number, z: number, count: number) {
    this.particles.emit(x, y, z, { shape: P.coin, colors: ['#ffc928'], count, size: [0.26, 0.34], life: [0.55, 0.95], speed: [0.8, 2.6], up: 5, gravity: 17, bounce: true, turn: 16 });
  }

  explode(x: number, y: number, z: number, r: number, o: Boom = FIRE) {
    const p = this.particles;
    const [hot] = o.colors;
    this.mark(D.shock, x, z, r * 1.3, '#ffffff', 0.36);
    if (o.scorch) this.mark(D.scorch, x, z, r * 0.95, '#2a1a34', 3.2, 0.85);
    p.emit(x, y + 0.3, z, { shape: P.spark, colors: [lighten(hot, 0.5)], count: 1, size: [r * 2.6, r * 2.9], life: [0.1, 0.12], turn: 0 });
    p.emit(x, y + 0.25, z, { shape: P.puff, colors: o.smoke ?? o.colors, count: Math.round(5 + r * 2.4), speed: [1.6, 2.2 + r * 1.5], size: [r * 0.36, r * 0.72], life: [0.3, 0.62], grow: r * 0.32, drag: 3.4, spread: r * 0.35, up: 1.3 });
    p.emit(x, y + 0.4, z, { shape: P.spark, colors: o.colors, count: 7, speed: [5, 11], size: [0.3, 0.6], life: [0.16, 0.36], drag: 4.5 });
    p.emit(x, y + 0.3, z, { shape: P.shard, colors: o.colors, count: 6, speed: [2, 6], up: 5, gravity: 18, bounce: true, size: [0.16, 0.3], life: [0.5, 0.95], turn: 14 });
    this.blast(x, y + 0.9, z, 0.7 + r * 0.3, hot);
    this.shake(o.shake ?? r * 0.1);
  }

  confetti(x: number, y: number, z: number, count: number) {
    this.particles.emit(x, y, z, {
      shape: P.shard, colors: ['#f0372e', '#ffc928', '#1fb6e8', '#2db84c', '#7a3ff2', '#fff6e3'], count, speed: [1, 5], up: 6.5, gravity: 9, drag: 1.1, size: [0.15, 0.27], life: [0.9, 1.7], turn: 16, spread: 1.4,
    });
  }

  dispose() {
    this.particles.dispose();
    this.lines.dispose();
    this.decals.dispose();
  }
}
