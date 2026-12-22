/** Things on the road that are not people: the battle wagon, supply crates and whatever gets thrown. */
import * as THREE from 'three';
import type { LobFx } from '../game/combat';
import { Build, Model, Vec3, darken, lighten, mix } from './kit';

// ---------------------------------------------------------------- battle wagon

const cache = new Map<string, Model>();
const once = (key: string, make: () => Model): Model => {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = make()));
  return m;
};

/** Three looks: planks, steel, gold trim. Chosen from the fortify level. */
export function wagonLook(fortify: number): number {
  return fortify >= 40 ? 2 : fortify >= 12 ? 1 : 0;
}

const LOOKS = [
  { plate: '#c98a4b', edge: '#8a5a34', trim: '#ffc928', stripe: '#f0372e', wheel: '#4a3a4e' },
  { plate: '#8fa3bd', edge: '#53627c', trim: '#ffc928', stripe: '#2f5bea', wheel: '#3a3550' },
  { plate: '#5b4a86', edge: '#33285a', trim: '#ffd84a', stripe: '#1fb6e8', wheel: '#2b2440' },
];

/**
 * A low armoured fence on wheels that the squad rolls ahead of itself. Built from five shields so it
 * can lose them one by one: bones p0..p4 are the plates, w0..w3 the wheels, flag the banner.
 */
export function wagonModel(look: number): Model {
  return once(`wagon${look}`, () => {
    const c = LOOKS[look];
    const b = new Build();
    b.bone('body', 'root', [0, 0, 0]);
    // chassis
    b.box([9, 0.16, 0.34], c.edge, [0, 0.3, 0.1]);
    b.box([9, 0.1, 0.12], c.trim, [0, 0.46, 0.12], { g: -1 });
    for (const x of [-3.4, -1.15, 1.15, 3.4]) b.rod(0.05, 0.05, 0.85, darken(c.edge, 0.2), [x, 0.36, 0.45], { r: [0.5, 0, 0] });
    for (const x of [-2.75, -0.92, 0.92, 2.75]) {
      b.box([0.2, 0.86, 0.16], c.edge, [x, 0.6, 0]);
      b.ball(0.11, c.trim, [x, 1.06, 0], { g: -1 });
    }
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 1.83;
      b.bone(`p${i}`, 'body', [x, 0.62, -0.06]);
      const wide = 1.62;
      if (look === 0) {
        // nailed planks, each a little crooked
        for (let k = 0; k < 3; k++) b.box([wide, 0.24, 0.13], k % 2 ? darken(c.plate, 0.12) : c.plate, [0, (k - 1) * 0.255, 0], { r: [0, 0, ((i + k) % 3 - 1) * 0.02] });
        b.both((s) => b.box([0.12, 0.74, 0.06], c.edge, [s * 0.6, 0, 0.09]));
        b.both((s) => b.box([0.12, 0.74, 0.06], c.edge, [s * 0.6, 0, -0.09]));
      } else {
        b.box([wide, 0.78, 0.17], c.plate, [0, 0, 0], { round: 0.09, g: -1 });
        b.box([wide - 0.3, 0.5, 0.2], lighten(c.plate, 0.14), [0, 0, 0], { round: 0.06 });
        for (const [px, py] of [[-0.68, 0.28], [0.68, 0.28], [-0.68, -0.28], [0.68, -0.28]] as Array<[number, number]>) b.ball(0.05, c.trim, [px, py, 0.1], { seg: 7, g: -1 });
      }
      if (i === 2) {
        // squad star, on both faces so the player sees it too
        for (const z of [-0.14, 0.14]) {
          b.cyl(0.3, 0.3, 0.05, '#fff6e3', [0, 0, z], { r: [Math.PI / 2, 0, 0] });
          b.star(0.24, 0.11, 5, 0.05, c.stripe, [0, 0, z * 1.25]);
        }
      } else {
        for (const z of [-0.12, 0.12]) b.slab([[-0.18, -0.2], [0.02, -0.2], [0.18, 0.2], [-0.02, 0.2]], 0.05, i % 2 ? c.trim : c.stripe, [0, 0, z]);
      }
      if (look > 0) b.both((s) => b.cone(0.07, 0.26, c.trim, [s * 0.45, 0.5, 0], { g: -1 }));
    }
    const wheels: Array<[number, number]> = [[-3.75, 0], [-1.85, 0], [1.85, 0], [3.75, 0]];
    wheels.forEach(([x], i) => {
      b.bone(`w${i}`, 'root', [x, 0.26, 0.24]);
      b.axle(0.26, 0.2, c.wheel, [0, 0, 0], { seg: 14 });
      b.axle(0.13, 0.24, c.trim, [0, 0, 0], { seg: 8, g: -1 });
      b.box([0.22, 0.06, 0.4], lighten(c.wheel, 0.18), [0, 0, 0]);
    });
    b.bone('flag', 'body', [4.42, 0.5, 0.1]);
    b.cyl(0.035, 0.045, 1.5, darken(c.edge, 0.2), [0, 0.6, 0]);
    b.ball(0.08, c.trim, [0, 1.38, 0], { g: -1 });
    b.slab([[0, 0.22], [-0.86, 0.02], [0, -0.22]], 0.05, c.stripe, [-0.02, 1.08, 0]);
    return b.done();
  });
}

// ---------------------------------------------------------------- supply crate

export function crateModel(kind: 'gold' | 'gems' | 'repair' | 'gun'): Model {
  return once(`crate-${kind}`, () => {
    const col = { gold: '#ffc928', gems: '#7a3ff2', repair: '#2db84c', gun: '#f0372e' }[kind];
    const b = new Build();
    b.bone('box', 'root', [0, 0, 0]);
    b.box([1.05, 0.85, 1.05], '#d99a55', [0, 0.43, 0], { round: 0.07 });
    for (const y of [0.1, 0.76]) b.box([1.13, 0.16, 1.13], '#8a5a34', [0, y, 0]);
    b.both((s) => b.box([0.16, 0.85, 1.12], '#a56c3c', [s * 0.4, 0.43, 0]));
    for (const z of [-0.54, 0.54]) {
      b.cyl(0.27, 0.27, 0.06, '#fff6e3', [0, 0.44, z], { r: [Math.PI / 2, 0, 0] });
      const at: Vec3 = [0, 0.44, z * 1.08];
      if (kind === 'gold') b.cyl(0.17, 0.17, 0.05, col, at, { r: [Math.PI / 2, 0, 0], g: -1 });
      else if (kind === 'gems') b.gemstone(0.19, col, at, { s: [0.9, 1, 0.35], g: -1 });
      else if (kind === 'repair') b.box([0.32, 0.11, 0.05], col, at).box([0.11, 0.32, 0.05], col, at);
      else b.star(0.2, 0.09, 5, 0.05, col, at);
    }
    b.bone('chute', 'root', [0, 0.85, 0]);
    const seg = 8;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      // alternating canopy gores
      b.add(new THREE.SphereGeometry(1.45, 4, 6, a0, (Math.PI * 2) / seg, 0, Math.PI * 0.46), i % 2 ? '#fff6e3' : col, [0, 1.15, 0], { s: [1, 0.8, 1] });
    }
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as Array<[number, number]>) b.horn([[x * 0.42, 0, z * 0.42], [x * 1.0, 1.3, z * 1.0]], 0.02, 0.02, '#4a3a4e', [0, 0, 0], { seg: 2 });
    return b.done();
  });
}

// ---------------------------------------------------------------- things that get thrown

export function lobModel(fx: LobFx, tint = '#4ade80'): Model {
  return once(`lob-${fx}-${tint}`, () => {
    const b = new Build();
    switch (fx) {
      case 'shell':
        b.pill(0.26, 0.3, '#4b5a78', [0, 0, 0], { g: -1 });
        b.dome(0.265, '#f0372e', [0, 0.14, 0], Math.PI / 2, { g: -1 });
        b.cyl(0.28, 0.28, 0.08, '#ffc928', [0, 0.1, 0]);
        for (let i = 0; i < 4; i++) b.group([0, 0, 0], () => b.box([0.05, 0.24, 0.24], '#ffc928', [0, -0.34, 0.2]), [0, (i * Math.PI) / 2, 0]);
        break;
      case 'cannonball':
        b.ball(0.4, '#3a3550', [0, 0, 0], { g: -1 });
        b.star(0.2, 0.09, 5, 0.06, '#fff6e3', [0, 0, 0.38]);
        b.star(0.2, 0.09, 5, 0.06, '#fff6e3', [0, 0, -0.38], { r: [0, Math.PI, 0] });
        break;
      case 'slime':
        b.ball(0.4, tint, [0, 0, 0], { s: [1, 0.9, 1], g: -1 });
        b.ball(0.2, lighten(tint, 0.3), [0.24, 0.2, 0.1], { g: -1 });
        b.ball(0.15, tint, [-0.32, -0.16, 0.12], { g: -1 });
        b.ball(0.12, tint, [0.1, -0.4, -0.05], { g: -1 });
        break;
      case 'meteor':
        b.rock(0.4, '#6b3a3a', [0, 0, 0]);
        b.rock(0.3, '#ff8a2a', [0.1, 0.12, 0.1], { g: 0.8 });
        b.cone(0.3, 0.8, '#ff8a2a', [0, 0.55, 0], { g: 0.9, seg: 7 });
        b.cone(0.17, 0.6, '#ffe14a', [0, 0.45, 0], { g: 1, seg: 6 });
        break;
      case 'icicle':
        b.cone(0.26, 0.95, '#8fe3ff', [0, 0, 0], { r: [Math.PI, 0, 0], seg: 6, g: -1 });
        b.gemstone(0.26, '#e8fbff', [0, 0.48, 0], { s: [1, 0.5, 1], g: -1 });
        break;
      case 'shuriken':
        b.star(0.46, 0.14, 4, 0.08, '#cfe8f5', [0, 0, 0], { g: -1 });
        b.cyl(0.11, 0.11, 0.12, '#22d3ee', [0, 0, 0], { r: [Math.PI / 2, 0, 0], g: 0.8 });
        break;
      case 'orb':
        b.ball(0.32, '#ff5fd2', [0, 0, 0], { g: 0.85 });
        b.ring(0.48, 0.05, '#fff0fb', [0, 0, 0], { r: [1.1, 0.3, 0], g: 0.9 });
        break;
      case 'skull':
        b.ball(0.34, '#fff6e3', [0, 0.06, 0], { g: -1 });
        b.box([0.36, 0.2, 0.34], '#fff6e3', [0, -0.24, 0.06]);
        b.both((s) => b.ball(0.1, '#f0372e', [s * 0.14, 0.06, 0.27], { g: 1, s: [1, 1.2, 0.6] }));
        b.cone(0.2, 0.6, '#ff8a2a', [0, 0.5, -0.05], { g: 0.9, seg: 7 });
        break;
    }
    return b.done();
  });
}

// ---------------------------------------------------------------- bullets and debris

export function rocketModel(color: string): Model {
  return once(`rocket-${color}`, () => {
    const b = new Build();
    b.rod(0.09, 0.09, 0.42, '#fff6e3', [0, 0, 0]);
    b.cone(0.095, 0.2, color, [0, 0, 0.3], { r: [Math.PI / 2, 0, 0], g: -1 });
    b.both((s) => b.box([0.18, 0.03, 0.14], color, [s * 0.12, 0, -0.16]));
    b.box([0.03, 0.18, 0.14], color, [0, 0.12, -0.16]);
    b.cone(0.08, 0.34, '#ffc928', [0, 0, -0.36], { r: [-Math.PI / 2, 0, 0], g: 1 });
    return b.done();
  });
}

/** Core of a void shot: a hole with a glowing rim. */
export function voidModel(color: string): Model {
  return once(`void-${color}`, () => {
    const b = new Build();
    b.ball(0.3, '#1a1030', [0, 0, 0], { g: -1 });
    b.bone('spin', 'root', [0, 0, 0]);
    b.ring(0.46, 0.07, color, [0, 0, 0], { r: [1.25, 0, 0], g: 0.9 });
    b.ring(0.62, 0.035, lighten(color, 0.45), [0, 0, 0], { r: [1.05, 0.5, 0], g: 1 });
    return b.done();
  });
}

export function starModel(): Model {
  return once('weakstar', () => {
    const b = new Build();
    b.star(0.62, 0.3, 5, 0.18, '#ffe14a', [0, 0, 0], { g: 0.75 });
    b.star(0.36, 0.17, 5, 0.26, '#ff5a4a', [0, 0, 0], { g: 0.75 });
    return b.done();
  });
}

/** Toy bomber for the airstrike. */
export function planeModel(): Model {
  return once('plane', () => {
    const b = new Build();
    b.pill(0.42, 2, '#f0372e', [0, 0, 0], { r: [Math.PI / 2, 0, 0], g: -1 });
    b.box([4.6, 0.12, 0.95], '#fff6e3', [0, 0.05, 0.1], { round: 0.05 });
    b.both((s) => b.box([0.7, 0.14, 0.97], '#2f5bea', [s * 1.9, 0.05, 0.1], { round: 0.05 }));
    b.box([1.7, 0.1, 0.5], '#fff6e3', [0, 0.1, 1.35], { round: 0.04 });
    b.box([0.12, 0.75, 0.55], '#2f5bea', [0, 0.45, 1.35], { round: 0.05 });
    b.ball(0.3, '#8fe3ff', [0, 0.34, -0.45], { s: [0.8, 0.8, 1.3], g: -1 });
    b.both((s) => b.rod(0.2, 0.24, 0.8, '#ffc928', [s * 1.15, -0.05, -0.2], { g: -1 }));
    b.both((s) => b.star(0.26, 0.12, 5, 0.05, '#f0372e', [s * 1.25, 0.12, 0.3], { r: [-Math.PI / 2, 0, 0] }));
    return b.done();
  });
}

export function iceBlockModel(): Model {
  return once('ice', () => {
    const b = new Build();
    b.box([1.02, 1.75, 0.95], '#a9ecff', [0, 0.9, 0], { round: 0.1, g: -1 });
    b.gemstone(0.3, '#e8fbff', [-0.4, 1.8, 0.1], { g: -1 });
    b.gemstone(0.22, '#e8fbff', [0.38, 1.76, -0.1], { g: -1 });
    b.gemstone(0.24, mix('#a9ecff', '#1fb6e8', 0.3), [0.5, 0.15, 0.3], { g: -1 });
    return b.done();
  });
}
