/**
 * Effects, batched: every particle, tracer and ground marking on screen costs three draw calls in
 * total. Shapes are cut out in the fragment shader with an ink rim, so smoke and sparks look drawn.
 */
import * as THREE from 'three';
import { INK, clamp, light, rgb } from './kit';

export const P = { puff: 0, spark: 1, shard: 2, coin: 3, ring: 4, star: 5, cross: 6, glow: 7, drop: 8 } as const;
export const D = { strip: 0, target: 1, shock: 2, scorch: 3, focus: 4, lane: 5, puddle: 6 } as const;

const ink = rgb(INK).map((v) => v.toFixed(3)).join(', ');

// ---------------------------------------------------------------- particles

const MAX_PARTICLES = 700;

const PT_VERT = /* glsl */ `
  attribute vec3 aCol;
  attribute vec4 aPar; // size, shape, spin, age 0..1
  uniform float uPx;
  uniform float uInk;
  varying vec3 vCol;
  varying float vShape, vSpin, vAge, vLine;
  void main() {
    vec4 mv = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aPar.x * uPx / max(0.5, -mv.z), 0.0, 480.0);
    vCol = aCol; vShape = aPar.y; vSpin = aPar.z; vAge = aPar.w;
    // Contours keep the same width on screen however big the puff, and thin out with age.
    vLine = min(0.14, 2.0 * uInk / max(1.0, gl_PointSize)) * (1.0 - 0.7 * smoothstep(0.55, 0.95, vAge));
  }
`;

const PT_FRAG = /* glsl */ `
  varying vec3 vCol;
  varying float vShape, vSpin, vAge, vLine;
  const vec3 INK = vec3(${ink});
  void main() {
    vec2 q = (gl_PointCoord - 0.5) * 2.0;
    q.y = -q.y;
    float c = cos(vSpin), s = sin(vSpin);
    vec2 r = mat2(c, -s, s, c) * q;
    vec3 col = vCol;
    float d = length(q);
    int k = int(vShape + 0.5);
    if (k == 0) {                       // comic smoke puff, eaten away from the inside as it ages
      float lump = 0.86 + 0.1 * sin(atan(r.y, r.x) * 5.0);
      if (d > lump) discard;
      float hole = smoothstep(0.45, 1.0, vAge) * 0.95;
      if (length(q - vec2(0.2, 0.25)) < hole) discard;
      if (d > lump - vLine || length(q - vec2(0.2, 0.25)) < hole + vLine * step(0.01, hole)) col = INK;
      else col = mix(col, col * vec3(0.72, 0.66, 0.84), step(0.12, -q.y - q.x * 0.3));
    } else if (k == 1) {                // four-point spark
      vec2 a = abs(r);
      float f = pow(a.x, 0.55) + pow(a.y, 0.55);
      if (f > 1.0) discard;
      col = mix(vec3(1.0), col, smoothstep(0.45, 0.75, f));
    } else if (k == 2) {                // debris
      vec2 a = abs(r);
      float m = max(a.x, a.y * 1.35);
      if (m > 0.72) discard;
      if (m > 0.5) col = INK;
    } else if (k == 3) {                // spinning coin
      float w = max(0.16, abs(c));
      vec2 e = vec2(q.x / w, q.y);
      float f = length(e);
      if (f > 0.9) discard;
      col = f > 0.72 ? INK : f > 0.5 ? vCol : mix(vCol, vec3(1.0, 0.95, 0.7), 0.6);
    } else if (k == 4) {                // expanding ring
      float w = mix(0.3, 0.05, vAge);
      if (d > 0.98 || d < 0.98 - w) discard;
      if (d > 0.93 || d < 0.98 - w + 0.04) col = INK;
    } else if (k == 5) {                // five-point star
      float a = atan(r.x, r.y);
      float m = mod(a + 0.62832, 1.25664) - 0.62832;
      float edge = 0.42 / max(0.2, cos(m) * 0.42 + abs(sin(m)) * 0.95) * 0.95;
      if (d > edge) discard;
      if (d > edge - 0.16) col = INK;
    } else if (k == 6) {                // plus
      vec2 a = abs(q);
      float m = min(max(a.x, a.y * 2.6), max(a.y, a.x * 2.6));
      if (m > 0.9) discard;
      if (m > 0.66) col = INK;
    } else if (k == 7) {                // hot core
      if (d > 0.95) discard;
      col = d < 0.55 ? vec3(1.0) : col;
    } else {                            // slime drop
      vec2 e = vec2(q.x * (1.1 + max(0.0, q.y) * 0.9), q.y);
      float f = length(e);
      if (f > 0.85) discard;
      col = f > 0.62 ? INK : length(q - vec2(-0.2, 0.1)) < 0.16 ? vec3(1.0) : col;
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface Bit {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  size: number; grow: number;
  shape: number;
  spin: number; turn: number;
  life: number; max: number;
  gravity: number; drag: number;
  bounce: boolean;
  r: number; g: number; b: number;
}

export interface Emit {
  shape: number;
  colors: string[];
  count: number;
  /** speed range */
  speed?: [number, number];
  size: [number, number];
  life: [number, number];
  /** extra upward speed */
  up?: number;
  gravity?: number;
  drag?: number;
  grow?: number;
  bounce?: boolean;
  /** start offset radius */
  spread?: number;
  /** direction added to every particle */
  push?: [number, number, number];
  turn?: number;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function upload(geo: THREE.BufferGeometry, ...names: string[]) {
  for (const name of names) (geo.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
}

export class Particles {
  readonly points: THREE.Points;
  private bits: Bit[] = [];
  private geo = new THREE.BufferGeometry();
  private pos = new Float32Array(MAX_PARTICLES * 3);
  private col = new Float32Array(MAX_PARTICLES * 3);
  private par = new Float32Array(MAX_PARTICLES * 4);
  /** device pixels per world unit at distance 1 */
  readonly px = { value: 600 };
  /** contour width in device pixels */
  readonly line = { value: 3 };
  /** 0..1, lowered on slow devices */
  density = 1;

  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aPar', new THREE.BufferAttribute(this.par, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({ vertexShader: PT_VERT, fragmentShader: PT_FRAG, uniforms: { uPx: this.px, uInk: this.line } });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, e: Emit) {
    const n = e.count <= 2 ? e.count : Math.max(2, Math.round(e.count * this.density));
    for (let i = 0; i < n; i++) {
      if (this.bits.length >= MAX_PARTICLES) this.bits.shift();
      const a = Math.random() * Math.PI * 2;
      const el = Math.random() * 1.5 - 0.35;
      const v = rnd(...(e.speed ?? [0, 0]));
      const off = e.spread ?? 0;
      const life = rnd(...e.life);
      const [r, g, b] = rgb(e.colors[i % e.colors.length]);
      this.bits.push({
        x: x + Math.cos(a) * off * Math.random(),
        y: y + (Math.random() - 0.5) * off,
        z: z + Math.sin(a) * off * Math.random(),
        vx: Math.cos(a) * v * Math.cos(el) + (e.push?.[0] ?? 0),
        vy: Math.sin(el) * v + (e.up ?? 0) + (e.push?.[1] ?? 0),
        vz: Math.sin(a) * v * Math.cos(el) + (e.push?.[2] ?? 0),
        size: rnd(...e.size),
        grow: e.grow ?? 0,
        shape: e.shape,
        spin: Math.random() * 6.28,
        turn: (Math.random() - 0.5) * (e.turn ?? 6),
        life,
        max: life,
        gravity: e.gravity ?? 0,
        drag: e.drag ?? 0,
        bounce: e.bounce ?? false,
        r, g, b,
      });
    }
  }

  update(dt: number, roadStep: number) {
    let n = 0;
    const { bits } = this;
    for (let i = 0; i < bits.length; i++) {
      const p = bits[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt + roadStep;
      if (p.bounce && p.y < 0.12) {
        p.y = 0.12;
        p.vy = Math.abs(p.vy) * 0.45;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      p.spin += p.turn * dt;
      bits[n] = p;
      const age = 1 - p.life / p.max;
      const at = n * 3;
      this.pos[at] = p.x;
      this.pos[at + 1] = p.y;
      this.pos[at + 2] = p.z;
      this.col[at] = p.r;
      this.col[at + 1] = p.g;
      this.col[at + 2] = p.b;
      const fade = p.shape === P.puff || p.shape === P.ring ? 1 : clamp(p.life / (p.max * 0.35), 0, 1);
      this.par[n * 4] = (p.size + p.grow * age) * fade;
      this.par[n * 4 + 1] = p.shape;
      this.par[n * 4 + 2] = p.spin;
      this.par[n * 4 + 3] = age;
      n += 1;
    }
    bits.length = n;
    this.geo.setDrawRange(0, n);
    if (n) upload(this.geo, 'position', 'aCol', 'aPar');
  }

  clear() {
    this.bits.length = 0;
  }

  dispose() {
    this.geo.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

// ---------------------------------------------------------------- tracers and beams

const MAX_LINES = 320;

const LINE_VERT = /* glsl */ `
  attribute vec3 aA;
  attribute vec3 aB;
  attribute vec3 aCol;
  attribute vec3 aPar; // width at tail, width at head, kind
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vKind;
  void main() {
    vec3 at = mix(aA, aB, position.x);
    vec3 dir = normalize(aB - aA + vec3(0.0001));
    vec3 side = normalize(cross(dir, cameraPosition - at));
    float w = mix(aPar.x, aPar.y, position.x);
    at += side * position.y * w + dir * (position.x - 0.5) * w * 0.7;
    vUv = position.xy; vCol = aCol; vKind = aPar.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`;

const LINE_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vKind;
  const vec3 INK = vec3(${ink});
  void main() {
    float e = abs(vUv.y);
    vec3 c = e < 0.34 ? vec3(1.0) : e < 0.74 ? vCol : INK;
    // kind 1: no rim, for soft companion glows
    if (vKind > 0.5 && e > 0.74) discard;
    gl_FragColor = vec4(c, 1.0);
  }
`;

export class Lines {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private a = new Float32Array(MAX_LINES * 3);
  private b = new Float32Array(MAX_LINES * 3);
  private c = new Float32Array(MAX_LINES * 3);
  private p = new Float32Array(MAX_LINES * 3);
  private n = 0;

  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name: string, arr: Float32Array) => this.geo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, 3).setUsage(THREE.DynamicDrawUsage));
    attr('aA', this.a);
    attr('aB', this.b);
    attr('aCol', this.c);
    attr('aPar', this.p);
    const mat = new THREE.ShaderMaterial({ vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  begin() {
    this.n = 0;
  }

  add(a: THREE.Vector3, b: THREE.Vector3, tail: number, head: number, color: string, kind = 0) {
    if (this.n >= MAX_LINES) return;
    const i = this.n * 3;
    this.a[i] = a.x; this.a[i + 1] = a.y; this.a[i + 2] = a.z;
    this.b[i] = b.x; this.b[i + 1] = b.y; this.b[i + 2] = b.z;
    const c = rgb(color);
    this.c[i] = c[0]; this.c[i + 1] = c[1]; this.c[i + 2] = c[2];
    this.p[i] = tail; this.p[i + 1] = head; this.p[i + 2] = kind;
    this.n += 1;
  }

  end() {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) upload(this.geo, 'aA', 'aB', 'aCol', 'aPar');
  }

  dispose() {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

// ---------------------------------------------------------------- markings on the road

const MAX_DECALS = 60;

const DECAL_VERT = /* glsl */ `
  attribute vec4 aBox;  // x, z, half width, half length
  attribute vec4 aPar;  // kind, progress, alpha, spin
  attribute vec3 aCol;
  varying vec2 vUv;
  varying vec4 vPar;
  varying vec3 vCol;
  varying vec2 vHalf;
  varying vec3 vW;
  void main() {
    float c = cos(aPar.w), s = sin(aPar.w);
    vec2 p = position.xy * aBox.zw;
    p = mat2(c, s, -s, c) * p;
    vec3 w = vec3(aBox.x + p.x, 0.03, aBox.y + p.y);
    vUv = position.xy; vPar = aPar; vCol = aCol; vHalf = aBox.zw; vW = w;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }
`;

const DECAL_FRAG = /* glsl */ `
  uniform float uTime, uDot;
  varying vec2 vUv;
  varying vec4 vPar;
  varying vec3 vCol;
  varying vec2 vHalf;
  varying vec3 vW;
  const vec3 INK = vec3(${ink});
  float dots(float fill) {
    vec2 cell = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / (uDot * 1.3);
    return 1.0 - smoothstep(fill * 0.72 - 0.08, fill * 0.72 + 0.08, length(fract(cell) - 0.5));
  }
  void main() {
    int k = int(vPar.x + 0.5);
    float t = vPar.y;
    float a = vPar.z;
    vec3 c = vCol;
    float d = length(vUv);
    if (k == 0) {                         // danger strip: stripes, filling up from the far end
      vec2 m = vUv * vHalf;
      vec2 edge = vHalf - abs(m);
      float rim = min(edge.x, edge.y);
      float stripes = step(0.5, fract((m.x + m.y) * 0.55 - uTime * 0.9));
      float filled = step(vUv.y * 0.5 + 0.5, t);
      float body = mix(0.32 + stripes * 0.26, 0.86, filled * 0.75);
      a *= rim < 0.07 ? 1.0 : body;
      c = rim < 0.07 ? INK : rim < 0.17 ? vec3(1.0) : mix(c, vec3(1.0, 0.85, 0.3), filled * stripes * 0.5);
    } else if (k == 1) {                  // incoming shell: closing ring
      if (d > 1.0) discard;
      float ring = mix(0.95, 0.3, t);
      float on = step(abs(d - ring), 0.07) + step(d, 0.14) + step(abs(d - 0.95), 0.05);
      float fill = dots(0.4 + t * 0.35);
      a *= max(min(on, 1.0), fill * 0.55);
      c = on > 0.0 ? c : mix(c, INK, 0.1);
    } else if (k == 2) {                  // shock wave
      float r = t;
      float w = mix(0.3, 0.06, t);
      if (d > r || d < r - w) discard;
      c = d > r - 0.03 || d < r - w + 0.03 ? INK : c;
      a *= 1.0 - smoothstep(0.75, 1.0, t);
    } else if (k == 3) {                  // scorch mark in halftone
      if (d > 1.0) discard;
      a *= dots(1.0 - d) * 0.8;
    } else if (k == 4) {                  // focus brackets
      vec2 q = abs(vUv);
      float m = max(q.x, q.y);
      if (m > 0.98 || m < 0.78 || min(q.x, q.y) < 0.42) discard;
      c = m > 0.94 || m < 0.82 ? INK : c;
    } else if (k == 5) {                  // squad lane: chevrons running up the road
      vec2 m = vUv * vHalf;
      float edge = step(vHalf.x - 0.09, abs(m.x));
      float ch = step(0.72, fract((m.y - abs(m.x) * 0.5) * 0.42 + uTime * 0.9));
      float fade = smoothstep(-1.0, -0.2, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
      a *= max(edge * 0.85, ch * 0.42) * fade;
    } else {                              // puddle
      float wob = 0.8 + 0.12 * sin(atan(vUv.y, vUv.x) * 5.0 + vPar.w) + 0.06 * sin(atan(vUv.y, vUv.x) * 9.0);
      if (d > wob) discard;
      c = d > wob - 0.09 ? INK : d < wob * 0.5 ? mix(c, vec3(1.0), 0.3) : c;
      a *= 1.0 - smoothstep(0.7, 1.0, t);
    }
    if (a < 0.02) discard;
    gl_FragColor = vec4(c, a);
  }
`;

export class Decals {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private box = new Float32Array(MAX_DECALS * 4);
  private par = new Float32Array(MAX_DECALS * 4);
  private col = new Float32Array(MAX_DECALS * 3);
  private n = 0;

  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, -1, 1, 0, 1, 1, 0, 1, -1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.geo.setAttribute('aBox', new THREE.InstancedBufferAttribute(this.box, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aPar', new THREE.InstancedBufferAttribute(this.par, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      vertexShader: DECAL_VERT,
      fragmentShader: DECAL_FRAG,
      uniforms: { uTime: light.uTime, uDot: light.uDot },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  begin() {
    this.n = 0;
  }

  add(kind: number, x: number, z: number, halfW: number, halfL: number, color: string, progress: number, alpha = 1, spin = 0) {
    if (this.n >= MAX_DECALS) return;
    this.box.set([x, z, halfW, halfL], this.n * 4);
    this.par.set([kind, progress, alpha, spin], this.n * 4);
    this.col.set(rgb(color), this.n * 3);
    this.n += 1;
  }

  end() {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) upload(this.geo, 'aBox', 'aPar', 'aCol');
  }

  dispose() {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
