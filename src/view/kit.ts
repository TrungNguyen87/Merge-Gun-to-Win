/**
 * Modelling + shading kit.
 *
 * Every asset in the game (heroes, guns, villains, scenery, UI icons) is built from primitives
 * with vertex colours and drawn by three tiny shaders:
 *   fill   – flat comic colour, one crisp shadow step, halftone dots in the transition
 *   ink    – inverted-hull outline, thickness tied to distance
 *   shadow – geometry flattened onto the ground along the sun direction (no shadow maps)
 *
 * A character is a single mesh. Its limbs are "bones" addressed by a vertex attribute, so a whole
 * villain costs three draw calls and can still walk, recoil and burst into pieces.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Colours are authored and displayed as plain sRGB: what is typed here is what reaches the screen.
THREE.ColorManagement.enabled = false;

export type Vec3 = [number, number, number];

export const INK = '#1a1423';

// ---------------------------------------------------------------- colour helpers

export function rgb(hex: string): Vec3 {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function mix(a: string, b: string, t: number): string {
  const ca = rgb(a);
  const cb = rgb(b);
  const part = (i: number) =>
    Math.round((ca[i] + (cb[i] - ca[i]) * t) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${part(0)}${part(1)}${part(2)}`;
}

export const lighten = (c: string, t: number) => mix(c, '#ffffff', t);
export const darken = (c: string, t: number) => mix(c, '#120d1c', t);

/** Brightens a colour until it can hold its own against ink outlines, keeping its hue. */
export function lift(c: string, minLuma: number): string {
  const [r, g, b] = rgb(c);
  const luma = r * 0.3 + g * 0.59 + b * 0.11;
  if (luma >= minLuma) return c;
  const peak = Math.max(r, g, b, 0.02);
  const vivid = `#${[r, g, b].map((v) => Math.round((v / peak) * 235).toString(16).padStart(2, '0')).join('')}`;
  let t = 0;
  let out = c;
  while (t < 1) {
    t += 0.05;
    out = mix(c, vivid, t);
    const [r2, g2, b2] = rgb(out);
    if (r2 * 0.3 + g2 * 0.59 + b2 * 0.11 >= minLuma) break;
  }
  return out;
}

/** Deterministic pseudo random generator so scenery is identical between visits. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- shared lighting state

export const light = {
  uSun: { value: new THREE.Vector3(-0.42, 0.82, 0.5).normalize() },
  uSunCol: { value: new THREE.Color('#ffffff') },
  uShade: { value: new THREE.Color('#8f7fc4') },
  uRim: { value: new THREE.Color('#ffffff') },
  uFog: { value: new THREE.Color('#ffd9a0') },
  uFogRange: { value: new THREE.Vector2(26, 62) },
  uRes: { value: new THREE.Vector2(800, 600) },
  uDot: { value: 5 },
  uInkPx: { value: 1 },
  uShadowCol: { value: new THREE.Color('#8a78b8') },
  uBlast: { value: new THREE.Vector4(0, 0, 0, 0) },
  uBlastCol: { value: new THREE.Color('#ffb347') },
  uTime: { value: 0 },
};

const VERT_HEAD = /* glsl */ `
  attribute vec3 aCol;
  attribute float aGlow;
  attribute vec3 aHull;
  #ifdef RIG
    attribute float aBone;
    uniform mat4 uBones[RIG];
    #define WORLD uBones[int(aBone + 0.5)]
  #else
    #define WORLD modelMatrix
  #endif
  #ifdef POP
    // Pop-up book: every piece unfolds around its own spot on the ground, and lies down flat again
    // once the squad has reached it.
    attribute vec3 aSpot; // x, z, a random number
    uniform vec2 uPop;    // seconds since the page was opened, 0..1 how far it has been closed again
    vec3 unfold() {
      float z = (modelMatrix * vec4(aSpot.x, 0.0, aSpot.y, 1.0)).z;
      float t = clamp((uPop.x - aSpot.z * 0.14 - max(0.0, -z - 8.0) * 0.013) * 2.7, 0.0, 1.0);
      float up = 1.0 + 2.7 * pow(t - 1.0, 3.0) + 1.7 * pow(t - 1.0, 2.0);
      up *= 1.0 - smoothstep(-6.5, -5.1, z);
      up *= 1.0 - smoothstep(0.0, 0.6, uPop.y * 1.6 - aSpot.z);
      float wide = 0.45 + 0.55 * min(up, 1.0);
      vec3 at = vec3(mix(aSpot.x, position.x, wide), position.y * up, mix(aSpot.y, position.z, wide));
      at.y -= step(up, 0.015) * 4.0;
      return at;
    }
    #define PLACE unfold()
  #else
    #define PLACE position
  #endif
`;

const FILL_VERT = /* glsl */ `
  ${VERT_HEAD}
  varying vec3 vCol;
  varying vec3 vN;
  varying vec3 vW;
  varying float vGlow;
  void main() {
    mat4 m = WORLD;
    vec4 w = m * vec4(PLACE, 1.0);
    vW = w.xyz;
    vN = mat3(m) * normal;
    vCol = aCol;
    vGlow = aGlow;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FILL_FRAG = /* glsl */ `
  uniform vec3 uSun, uSunCol, uShade, uRim, uFog, uTint, uBlastCol;
  uniform vec4 uBlast;
  uniform vec2 uFogRange;
  uniform float uDot, uFlash, uMono, uTintAmt, uTime;
  varying vec3 vCol;
  varying vec3 vN;
  varying vec3 vW;
  varying float vGlow;

  void main() {
    vec3 N = normalize(vN);
    vec3 toCam = cameraPosition - vW;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    float d = dot(N, uSun);

    // Solid shadow on the far side, halftone dots that shrink as the surface turns to the light.
    vec2 cell = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / uDot;
    float r = length(fract(cell) - 0.5);
    float level = 1.0 - smoothstep(-0.02, 0.5, d);
    float radius = level * 0.62;
    float dots = 1.0 - smoothstep(radius - 0.1, radius + 0.1, r);
    float solid = 1.0 - smoothstep(-0.03, 0.03, d);
    float shade = max(solid, dots * step(0.02, level) * 0.72);

    vec3 c = mix(vCol * uSunCol, vCol * uShade, shade);

    // Glossy parts (negative glow) get a hard comic highlight.
    float spec = dot(N, normalize(uSun + V));
    float gloss = step(vGlow, -0.5);
    c = mix(c, vec3(1.0), gloss * smoothstep(0.945, 0.96, spec) * 0.78);

    float rim = smoothstep(0.66, 0.74, 1.0 - max(dot(N, V), 0.0)) * smoothstep(-0.25, 0.25, d + N.y * 0.4);
    c += uRim * rim * 0.2;

    // One moving comic "blast" light shared by muzzle flashes and explosions.
    vec3 bl = uBlast.xyz - vW;
    float bd = length(bl);
    float bi = uBlast.w * max(0.0, 1.0 - bd / 7.0) * (0.45 + 0.55 * max(dot(N, bl / max(bd, 0.001)), 0.0));
    c += (vCol * 0.7 + 0.12) * uBlastCol * (step(0.16, bi) * 0.34 + step(0.42, bi) * 0.4);

    float g = max(vGlow, 0.0);
    c = mix(c, vCol * (1.0 + 0.08 * sin(uTime * 5.0 + vW.x * 2.0 + vW.z)), g);

    c = mix(c, uTint, uTintAmt);
    float luma = dot(c, vec3(0.3, 0.59, 0.11));
    vec3 ink = mix(vec3(0.16, 0.14, 0.22), vec3(0.97, 0.96, 0.93), smoothstep(0.2, 0.62, luma));
    c = mix(c, ink, uMono);
    c = mix(c, uFog, smoothstep(uFogRange.x, uFogRange.y, dist));
    c = mix(c, vec3(1.0), uFlash);
    gl_FragColor = vec4(c, 1.0);
  }
`;

const INK_VERT = /* glsl */ `
  ${VERT_HEAD}
  uniform vec2 uRes;
  uniform float uInkPx, uInkScale;
  varying float vDist;
  void main() {
    mat4 m = WORLD;
    vec4 w = m * vec4(PLACE, 1.0);
    vec4 clip = projectionMatrix * viewMatrix * w;
    vec3 n = mat3(viewMatrix) * (mat3(m) * aHull);
    vec2 dir = n.xy / max(length(n), 0.0001);
    vDist = clip.w;
    float px = clamp(34.0 / clip.w, 0.7, 3.4) * uInkPx * uInkScale;
    clip.xy += dir * px * 2.0 / uRes * clip.w;
    clip.z += 0.0006 * clip.w;
    gl_Position = clip;
  }
`;

const INK_FRAG = /* glsl */ `
  uniform vec3 uInkCol, uFog;
  uniform vec2 uFogRange;
  uniform float uFlash;
  varying float vDist;
  void main() {
    vec3 c = mix(uInkCol, uFog, smoothstep(uFogRange.x * 0.8, uFogRange.y, vDist) * 0.92);
    gl_FragColor = vec4(c, 1.0);
  }
`;

const SHADOW_VERT = /* glsl */ `
  ${VERT_HEAD}
  uniform vec3 uSun;
  varying float vDist;
  void main() {
    vec4 w = WORLD * vec4(PLACE, 1.0);
    float y = max(w.y, 0.0);
    w.xz -= uSun.xz * (y / max(uSun.y, 0.2));
    w.y = 0.015;
    vDist = distance(cameraPosition, w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const SHADOW_FRAG = /* glsl */ `
  uniform vec3 uShadowCol;
  uniform vec2 uFogRange;
  varying float vDist;
  // White leaves the ground as it is.
  void main() { gl_FragColor = vec4(mix(uShadowCol, vec3(1.0), smoothstep(uFogRange.x, uFogRange.y, vDist)), 1.0); }
`;

export interface LookUniforms {
  uFlash: { value: number };
  uMono: { value: number };
  uTint: { value: THREE.Color };
  uTintAmt: { value: number };
}

/** Switches in the vertex shaders: number of bones, or 1 for a page of a pop-up book. */
type Defines = { RIG?: number; POP?: number };

function fillMaterial(defines: Defines, own: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FILL_VERT,
    fragmentShader: FILL_FRAG,
    uniforms: { ...light, ...own },
    defines,
  });
}

function inkMaterial(defines: Defines, own: Record<string, THREE.IUniform>, scale: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: INK_VERT,
    fragmentShader: INK_FRAG,
    uniforms: { ...light, ...own, uInkCol: { value: new THREE.Color(INK) }, uInkScale: { value: scale } },
    defines,
    side: THREE.BackSide,
  });
}

function shadowMaterial(defines: Defines, own: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SHADOW_VERT,
    fragmentShader: SHADOW_FRAG,
    uniforms: { ...light, ...own },
    defines,
    // Multiply onto the ground; the stencil stops overlapping limbs from darkening twice.
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    stencilWrite: true,
    stencilRef: 0,
    stencilFunc: THREE.EqualStencilFunc,
    stencilZPass: THREE.IncrementStencilOp,
  });
}

function lookUniforms(): LookUniforms {
  return {
    uFlash: { value: 0 },
    uMono: { value: 0 },
    uTint: { value: new THREE.Color('#ffffff') },
    uTintAmt: { value: 0 },
  };
}

// ---------------------------------------------------------------- geometry builder

export interface BoneDef {
  name: string;
  parent: number;
  at: Vec3;
}

export interface Model {
  geo: THREE.BufferGeometry;
  bones: BoneDef[];
}

export interface Opt {
  /** rotation in radians */
  r?: Vec3;
  /** scale */
  s?: Vec3 | number;
  /** 0 matte · -1 glossy · 0..1 self-lit */
  g?: number;
  /** corner rounding for boxes */
  round?: number;
  seg?: number;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpN = new THREE.Matrix3();

export class Build {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private glow: number[] = [];
  private hull: number[] = [];
  private bon: number[] = [];
  private idx: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private cur = 0;
  bones: BoneDef[] = [{ name: 'root', parent: -1, at: [0, 0, 0] }];

  /** Declares a bone (position is relative to its parent) and makes it current. */
  bone(name: string, parent: string, at: Vec3): this {
    const parentIdx = this.bones.findIndex((b) => b.name === parent);
    this.bones.push({ name, parent: Math.max(0, parentIdx), at });
    this.cur = this.bones.length - 1;
    return this;
  }

  use(name: string): this {
    this.cur = Math.max(0, this.bones.findIndex((b) => b.name === name));
    return this;
  }

  /** Runs `fn` with every part offset/rotated/scaled by the given transform. */
  group(at: Vec3, fn: () => void, r: Vec3 = [0, 0, 0], s: Vec3 | number = 1): this {
    const m = new THREE.Matrix4();
    const sc = typeof s === 'number' ? ([s, s, s] as Vec3) : s;
    m.compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      new THREE.Vector3(...sc)
    );
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn();
    this.stack.pop();
    return this;
  }

  /** Calls `fn` for the left (-1) and right (+1) side. */
  both(fn: (side: number) => void): this {
    fn(-1);
    fn(1);
    return this;
  }

  add(geo: THREE.BufferGeometry, color: string, at: Vec3, o: Opt = {}): this {
    const s = o.s === undefined ? 1 : o.s;
    const sc: Vec3 = typeof s === 'number' ? [s, s, s] : s;
    tmpQ.setFromEuler(tmpE.set(...(o.r ?? [0, 0, 0])));
    tmpM.compose(tmpV.set(...at), tmpQ, tmpS.set(...sc));
    const m = this.stack[this.stack.length - 1].clone().multiply(tmpM);
    tmpN.getNormalMatrix(m);
    const flip = m.determinant() < 0;

    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    const index = geo.getIndex();
    const count = p.count;
    const c = rgb(color);
    const g = o.g ?? 0;
    const base = this.pos.length / 3;

    // Average normals of coincident vertices so the ink hull stays closed on hard edges.
    const keys: string[] = new Array(count);
    const sums = new Map<string, THREE.Vector3>();
    for (let i = 0; i < count; i++) {
      const key = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`;
      keys[i] = key;
      const sum = sums.get(key);
      if (sum) sum.add(tmpV.set(n.getX(i), n.getY(i), n.getZ(i)));
      else sums.set(key, new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)));
    }

    for (let i = 0; i < count; i++) {
      tmpV.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m);
      this.pos.push(tmpV.x, tmpV.y, tmpV.z);
      tmpV.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(tmpN).normalize();
      this.nor.push(tmpV.x, tmpV.y, tmpV.z);
      tmpV.copy(sums.get(keys[i])!).applyMatrix3(tmpN).normalize();
      this.hull.push(tmpV.x, tmpV.y, tmpV.z);
      this.col.push(c[0], c[1], c[2]);
      this.glow.push(g);
      this.bon.push(this.cur);
    }

    const tri = index ? index.count : count;
    for (let i = 0; i < tri; i += 3) {
      const a = base + (index ? index.getX(i) : i);
      const b = base + (index ? index.getX(i + 1) : i + 1);
      const d = base + (index ? index.getX(i + 2) : i + 2);
      if (flip) this.idx.push(a, d, b);
      else this.idx.push(a, b, d);
    }
    geo.dispose();
    return this;
  }

  // ---- primitives (all centred on `at`)

  box(size: Vec3, color: string, at: Vec3, o: Opt = {}): this {
    const min = Math.min(...size);
    const round = Math.min(o.round ?? min * 0.22, min * 0.499);
    const seg = o.seg ?? (Math.max(...size) > 0.5 ? 2 : 1);
    return this.add(new RoundedBoxGeometry(size[0], size[1], size[2], seg, round), color, at, o);
  }

  /** Sharp-edged box: cheap, for scenery. */
  block(size: Vec3, color: string, at: Vec3, o: Opt = {}): this {
    // Long pieces are split so their ink hull stays true where they pass behind the camera.
    const cut = (v: number) => (v > 9 ? Math.ceil(v / 4) : 1);
    return this.add(new THREE.BoxGeometry(size[0], size[1], size[2], cut(size[0]), 1, cut(size[2])), color, at, o);
  }

  ball(radius: number, color: string, at: Vec3, o: Opt = {}): this {
    const seg = o.seg ?? (radius > 0.2 ? 18 : 10);
    return this.add(new THREE.SphereGeometry(radius, seg, Math.ceil(seg * 0.7)), color, at, o);
  }

  /** Part of a sphere from the top down to `cut` radians, for caps, hoods and domes. */
  dome(radius: number, color: string, at: Vec3, cut = Math.PI / 2, o: Opt = {}): this {
    const geo = new THREE.SphereGeometry(radius, o.seg ?? 18, 9, 0, Math.PI * 2, 0, cut);
    return this.add(geo, color, at, o);
  }

  cyl(top: number, bottom: number, height: number, color: string, at: Vec3, o: Opt = {}): this {
    const seg = o.seg ?? (Math.max(top, bottom) > 0.25 ? 18 : 10);
    return this.add(new THREE.CylinderGeometry(top, bottom, height, seg), color, at, o);
  }

  /** Cylinder lying along Z, the direction barrels point. */
  rod(front: number, back: number, length: number, color: string, at: Vec3, o: Opt = {}): this {
    const seg = o.seg ?? (Math.max(front, back) > 0.16 ? 16 : 10);
    const geo = new THREE.CylinderGeometry(front, back, length, seg);
    geo.rotateX(Math.PI / 2);
    return this.add(geo, color, at, o);
  }

  /** Cylinder lying along X. */
  axle(radius: number, length: number, color: string, at: Vec3, o: Opt = {}): this {
    const geo = new THREE.CylinderGeometry(radius, radius, length, o.seg ?? 14);
    geo.rotateZ(Math.PI / 2);
    return this.add(geo, color, at, o);
  }

  cone(radius: number, height: number, color: string, at: Vec3, o: Opt = {}): this {
    return this.add(new THREE.ConeGeometry(radius, height, o.seg ?? 12), color, at, o);
  }

  pill(radius: number, length: number, color: string, at: Vec3, o: Opt = {}): this {
    return this.add(new THREE.CapsuleGeometry(radius, length, 4, o.seg ?? 12), color, at, o);
  }

  ring(radius: number, tube: number, color: string, at: Vec3, o: Opt & { arc?: number } = {}): this {
    const geo = new THREE.TorusGeometry(radius, tube, 8, o.seg ?? 24, o.arc ?? Math.PI * 2);
    return this.add(geo, color, at, o);
  }

  gemstone(radius: number, color: string, at: Vec3, o: Opt = {}): this {
    const geo = new THREE.OctahedronGeometry(radius, 0);
    return this.add(geo, color, at, o);
  }

  rock(radius: number, color: string, at: Vec3, o: Opt = {}): this {
    const geo = new THREE.IcosahedronGeometry(radius, 0);
    return this.add(geo, color, at, o);
  }

  /** Spins a half profile around Y. The profile may be listed top-down or bottom-up. */
  lathe(profile: Array<[number, number]>, color: string, at: Vec3, o: Opt = {}): this {
    let area = 0;
    profile.forEach(([x, y], i) => {
      const [nx, ny] = profile[(i + 1) % profile.length];
      area += x * ny - nx * y;
    });
    const pts = profile.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x), y));
    // LatheGeometry only faces outward when the outline runs counter-clockwise.
    if (area < 0) pts.reverse();
    const geo = new THREE.LatheGeometry(pts, o.seg ?? 20);
    return this.add(geo, color, at, o);
  }

  /** Extrudes a closed 2D outline (XY plane) along Z, centred on `at`. */
  slab(outline: Array<[number, number]>, depth: number, color: string, at: Vec3, o: Opt & { bevel?: number } = {}): this {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const bevel = o.bevel ?? Math.min(0.03, depth * 0.25);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, depth - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -(depth - bevel * 2) / 2);
    return this.add(geo, color, at, o);
  }

  /** Tapered tube through a list of points: horns, tails, hoses, scarves. */
  horn(points: Vec3[], r0: number, r1: number, color: string, at: Vec3 = [0, 0, 0], o: Opt = {}): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const rows = o.seg ?? 9;
    const sides = 9;
    const geo = new THREE.TubeGeometry(curve, rows, 1, sides, false);
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    const centre = new THREE.Vector3();
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      curve.getPointAt(t, centre);
      const rad = r0 + (r1 - r0) * t;
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        tmpV.fromBufferAttribute(p, k).sub(centre).multiplyScalar(rad).add(centre);
        p.setXYZ(k, tmpV.x, tmpV.y, tmpV.z);
      }
    }
    this.add(geo, color, at, o);
    const start = points[0];
    this.ball(r0 * 0.99, color, [at[0] + start[0], at[1] + start[1], at[2] + start[2]], { seg: 9, g: o.g });
    if (r1 > 0.015) {
      const end = points[points.length - 1];
      this.ball(r1 * 0.99, color, [at[0] + end[0], at[1] + end[1], at[2] + end[2]], { seg: 9, g: o.g });
    }
    return this;
  }

  star(outer: number, inner: number, tips: number, depth: number, color: string, at: Vec3, o: Opt = {}): this {
    return this.slab(starOutline(outer, inner, tips), depth, color, at, o);
  }

  done(): Model {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1));
    geo.setAttribute('aHull', new THREE.Float32BufferAttribute(this.hull, 3));
    geo.setAttribute('aBone', new THREE.Float32BufferAttribute(this.bon, 1));
    geo.setIndex(this.idx);
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return { geo, bones: this.bones };
  }
}

/** Copies many small models into one geometry, each with its own spot to unfold from. */
export class Pages {
  private list: Array<{ geo: THREE.BufferGeometry; x: number; y: number; z: number; yaw: number; sx: number; sy: number; sz: number; phase: number }> = [];

  get size(): number {
    return this.list.length;
  }

  put(geo: THREE.BufferGeometry, x: number, z: number, phase: number, yaw = 0, sx = 1, sy = sx, sz = sx, y = 0) {
    this.list.push({ geo, x, y, z, yaw, sx, sy, sz, phase });
  }

  /** Nearest first, so that whoever has been left behind can be skipped: see `skip`. */
  done(): THREE.BufferGeometry {
    let points = 0;
    let corners = 0;
    this.list.sort((a, b) => b.z - a.z);
    for (const p of this.list) {
      points += p.geo.getAttribute('position').count;
      corners += p.geo.getIndex()!.count;
    }
    const pos = new Float32Array(points * 3);
    const nor = new Float32Array(points * 3);
    const hull = new Float32Array(points * 3);
    const col = new Float32Array(points * 3);
    const glow = new Float32Array(points);
    const spot = new Float32Array(points * 3);
    const idx = new Uint32Array(corners);
    const starts: Array<[number, number]> = [];
    let at = 0;
    let to = 0;
    for (const p of this.list) {
      starts.push([p.z, to]);
      const of = (name: string) => p.geo.getAttribute(name).array as Float32Array;
      const c = Math.cos(p.yaw);
      const s = Math.sin(p.yaw);
      const [srcP, srcN, srcH] = [of('position'), of('normal'), of('aHull')];
      const n = srcP.length / 3;
      col.set(of('aCol'), at * 3);
      glow.set(of('aGlow'), at);
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        const d = (at + i) * 3;
        const x = srcP[k] * p.sx;
        const z = srcP[k + 2] * p.sz;
        pos[d] = p.x + x * c + z * s;
        pos[d + 1] = p.y + srcP[k + 1] * p.sy;
        pos[d + 2] = p.z - x * s + z * c;
        nor[d] = srcN[k] * c + srcN[k + 2] * s;
        nor[d + 1] = srcN[k + 1];
        nor[d + 2] = -srcN[k] * s + srcN[k + 2] * c;
        hull[d] = srcH[k] * c + srcH[k + 2] * s;
        hull[d + 1] = srcH[k + 1];
        hull[d + 2] = -srcH[k] * s + srcH[k + 2] * c;
        spot[d] = p.x;
        spot[d + 1] = p.z;
        spot[d + 2] = p.phase;
      }
      const src = p.geo.getIndex()!.array;
      for (let i = 0; i < src.length; i++) idx[to + i] = src[i] + at;
      at += n;
      to += src.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('aHull', new THREE.BufferAttribute(hull, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    geo.setAttribute('aSpot', new THREE.BufferAttribute(spot, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.userData.starts = starts;
    return geo;
  }

  /** Leaves out all the pieces nearer than `z`. */
  static skip(geo: THREE.BufferGeometry, z: number) {
    const starts = geo.userData.starts as Array<[number, number]>;
    const first = starts.findIndex(([at]) => at < z);
    const from = first < 0 ? geo.getIndex()!.count : starts[first][1];
    if (from !== geo.drawRange.start) geo.setDrawRange(from, Infinity);
  }
}

export function starOutline(outer: number, inner: number, tips: number, phase = Math.PI / 2): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < tips * 2; i++) {
    const a = phase + (i * Math.PI) / tips;
    const r = i % 2 === 0 ? outer : inner;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

// ---------------------------------------------------------------- drawables

export const ORDER = { backdrop: -20, ground: -10, shadow: -6, decal: -4 };

export interface DrawOpts {
  shadow?: boolean;
  ink?: number;
  /** the geometry is a page of a pop-up book: see `Pages` */
  pop?: { value: THREE.Vector2 };
}

/** Animated character: one mesh, many bones. */
export class Rig {
  readonly root = new THREE.Object3D();
  readonly group = new THREE.Group();
  readonly look: LookUniforms = lookUniforms();
  readonly bones: THREE.Object3D[] = [];
  private byName = new Map<string, THREE.Object3D>();
  private rest: Vec3[] = [];
  private matrices: THREE.Matrix4[] = [];
  private mats: THREE.ShaderMaterial[] = [];
  private shadowMesh: THREE.Mesh | null = null;

  constructor(readonly model: Model, opts: DrawOpts = {}) {
    // Bone arrays come in two sizes, so every character shares the same few shader programs.
    const n = model.bones.length <= 4 ? 4 : model.bones.length <= 20 ? 20 : 32;
    model.bones.forEach((def, i) => {
      const bone = i === 0 ? this.root : new THREE.Object3D();
      if (i > 0) {
        bone.position.set(...def.at);
        this.bones[def.parent].add(bone);
      }
      this.bones.push(bone);
      this.byName.set(def.name, bone);
      this.rest.push(def.at);
      this.matrices.push(new THREE.Matrix4());
    });

    while (this.matrices.length < n) this.matrices.push(new THREE.Matrix4());

    const own = { uBones: { value: this.matrices }, ...this.look };
    const fill = new THREE.Mesh(model.geo, fillMaterial({ RIG: n }, own));
    const ink = new THREE.Mesh(model.geo, inkMaterial({ RIG: n }, own, opts.ink ?? 1));
    this.mats.push(fill.material, ink.material);
    this.group.add(fill, ink);
    if (opts.shadow !== false) {
      const sh = new THREE.Mesh(model.geo, shadowMaterial({ RIG: n }, own));
      sh.renderOrder = ORDER.shadow;
      this.mats.push(sh.material);
      this.shadowMesh = sh;
      this.group.add(sh);
    }
    for (const child of this.group.children) {
      child.frustumCulled = false;
      child.matrixAutoUpdate = false;
    }
  }

  get(name: string): THREE.Object3D | undefined {
    return this.byName.get(name);
  }

  set shadow(on: boolean) {
    if (this.shadowMesh) this.shadowMesh.visible = on;
  }

  /** Puts every bone back to its modelled pose. */
  resetPose() {
    for (let i = 1; i < this.bones.length; i++) {
      const b = this.bones[i];
      b.position.set(...this.rest[i]);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
  }

  restOf(index: number): Vec3 {
    return this.rest[index];
  }

  /** Uploads the current pose. Call once per frame after animating. */
  sync() {
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < this.bones.length; i++) this.matrices[i].copy(this.bones[i].matrixWorld);
  }

  /** Directly drives a bone matrix (used when a character bursts into pieces). */
  setMatrix(index: number, m: THREE.Matrix4) {
    this.matrices[index].copy(m);
  }

  matrixOf(index: number): THREE.Matrix4 {
    return this.matrices[index];
  }

  dispose() {
    for (const m of this.mats) m.dispose();
  }
}

/** Rigid object (gun, crate, scenery) drawn with its ordinary transform. */
export class Prop {
  readonly group = new THREE.Group();
  readonly look: LookUniforms = lookUniforms();
  private mats: THREE.ShaderMaterial[] = [];

  constructor(geo: THREE.BufferGeometry, opts: DrawOpts = {}) {
    const own = opts.pop ? { ...this.look, uPop: opts.pop } : { ...this.look };
    const defines: Defines = opts.pop ? { POP: 1 } : {};
    const fill = new THREE.Mesh(geo, fillMaterial(defines, own));
    this.mats.push(fill.material);
    this.group.add(fill);
    if (opts.ink !== 0) {
      const ink = new THREE.Mesh(geo, inkMaterial(defines, own, opts.ink ?? 1));
      this.mats.push(ink.material);
      this.group.add(ink);
    }
    if (opts.shadow) {
      const sh = new THREE.Mesh(geo, shadowMaterial(defines, own));
      sh.renderOrder = ORDER.shadow;
      this.mats.push(sh.material);
      this.group.add(sh);
    }
    for (const child of this.group.children) child.frustumCulled = false;
  }

  dispose() {
    for (const m of this.mats) m.dispose();
  }
}

// ---------------------------------------------------------------- small maths

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Frame-rate independent smoothing factor. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const backOut = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
