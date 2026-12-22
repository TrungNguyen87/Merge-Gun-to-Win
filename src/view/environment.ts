/** Turns a sector set into scene objects: sky, ground, scrolling scenery and drifting particles. */
import * as THREE from 'three';
import type { BiomeDef } from '../game/types';
import { AmbientKind, CHUNK, Palette, ROAD_W, SETS } from './biomes';
import { Grade } from './grade';
import { Build, ORDER, Prop, lerp, light, lighten, seeded } from './kit';
import { halftone, makeCanvas, toTexture } from './paint';

const SKY_W = 2048;
const SKY_H = 512;
/** The painted backdrop stands on the ground where the road ends, like a stage flat. */
const SKY_SPAN = 150;
const SKY_Z = -62;
const HORIZON = 420;
const SKY_STRETCH = 1.7;
/** Fog hides the seam between road and backdrop. */
const FOG_NEAR = 34;
const FOG_FAR = 76;
/** Levels in thick fog: it closes right behind the farthest villain the squad can shoot at. */
const MIST_NEAR = 19;
const MIST_FAR = 33;

const MONO = /* glsl */ `
  vec3 inkwash(vec3 c, float amount) {
    float luma = dot(c, vec3(0.3, 0.59, 0.11));
    vec3 bw = mix(vec3(0.2, 0.18, 0.27), vec3(0.97, 0.96, 0.93), smoothstep(0.25, 0.7, luma));
    return mix(c, bw, amount);
  }
`;

const SKY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const SKY_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 uFog;
  uniform float uMono, uMist;
  varying vec2 vUv;
  ${MONO}
  void main() { gl_FragColor = vec4(mix(inkwash(texture2D(map, vUv).rgb, uMono), uFog, uMist), 1.0); }
`;

const GROUND_VERT = /* glsl */ `
  uniform vec2 uRepeat;
  uniform float uScroll;
  varying vec2 vUv;
  varying vec3 vW;
  void main() {
    vUv = uv * uRepeat + vec2(0.0, uScroll);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const GROUND_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 uFog, uBlastCol;
  uniform vec4 uBlast;
  uniform vec2 uFogRange;
  uniform float uMono;
  varying vec2 vUv;
  varying vec3 vW;
  ${MONO}
  void main() {
    vec3 c = texture2D(map, vUv).rgb;
    float bd = distance(uBlast.xyz, vW);
    float bi = uBlast.w * max(0.0, 1.0 - bd / 7.0);
    c += (c * 0.5 + 0.1) * uBlastCol * (step(0.2, bi) * 0.3 + step(0.5, bi) * 0.34);
    c = inkwash(c, uMono);
    c = mix(c, uFog, smoothstep(uFogRange.x, uFogRange.y, distance(cameraPosition, vW)));
    gl_FragColor = vec4(c, 1.0);
  }
`;

const AMBIENT_VERT = /* glsl */ `
  attribute vec3 aSeed;
  attribute vec3 aTint;
  uniform float uTime, uTravel, uPx, uSize;
  uniform vec3 uVel;
  uniform float uSway;
  varying vec3 vTint;
  varying float vSpin;
  varying float vTwinkle;
  const vec3 BOX = vec3(30.0, 11.0, 38.0);
  void main() {
    vec3 speed = uVel * (0.6 + aSeed.x * 0.8);
    vec3 p = position + speed * uTime;
    p.x += sin(uTime * (0.7 + aSeed.y) + aSeed.z * 20.0) * uSway;
    p.z += uTravel;
    p = mod(p, BOX) - vec3(BOX.x * 0.5, 0.2, 30.0);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.55 + aSeed.x * 0.9) * uPx / max(1.0, -mv.z);
    vTint = aTint;
    vSpin = aSeed.z * 6.28 + uTime * (aSeed.y * 5.0 - 2.5);
    vTwinkle = 0.55 + 0.45 * sin(uTime * (3.0 + aSeed.y * 5.0) + aSeed.z * 30.0);
  }
`;

const AMBIENT_FRAG = /* glsl */ `
  uniform float uMono;
  uniform int uShape;
  varying vec3 vTint;
  varying float vSpin;
  varying float vTwinkle;
  ${MONO}
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float a;
    if (uShape == 0) {            // tumbling paper
      float c = cos(vSpin), s = sin(vSpin);
      vec2 r = mat2(c, -s, s, c) * q;
      a = step(abs(r.x), 0.34) * step(abs(r.y), 0.34 * abs(cos(vSpin * 1.7)) + 0.05);
    } else if (uShape == 1) {     // dot
      a = 1.0 - smoothstep(0.42, 0.48, length(q));
    } else if (uShape == 2) {     // bubble
      float d = length(q);
      a = (1.0 - smoothstep(0.44, 0.49, d)) * max(smoothstep(0.3, 0.36, d), 1.0 - smoothstep(0.06, 0.1, length(q + vec2(0.13, 0.13))));
    } else if (uShape == 3) {     // four-point sparkle
      vec2 k = abs(q) / (0.5 * vTwinkle);
      a = 1.0 - smoothstep(0.9, 1.0, pow(k.x, 0.5) + pow(k.y, 0.5));
    } else if (uShape == 4) {     // falling streak
      a = step(abs(q.x + q.y * 0.12), 0.035) * step(abs(q.y), 0.48);
    } else {                      // blown streak
      a = step(abs(q.y), 0.03) * step(abs(q.x), 0.48);
    }
    if (a < 0.5) discard;
    gl_FragColor = vec4(inkwash(vTint, uMono), 1.0);
  }
`;

const DRIFT: Record<AmbientKind, { vel: [number, number, number]; sway: number; size: number; shape: number; count: number }> = {
  litter: { vel: [0.6, -0.5, 0.5], sway: 1.1, size: 0.17, shape: 0, count: 46 },
  glitter: { vel: [0.1, 0.35, 0.2], sway: 0.4, size: 0.34, shape: 3, count: 80 },
  bubbles: { vel: [0.1, 0.8, 0.1], sway: 0.4, size: 0.24, shape: 2, count: 70 },
  rain: { vel: [-1.2, -13, 0], sway: 0, size: 0.6, shape: 4, count: 130 },
  embers: { vel: [0.4, 1.5, 0.4], sway: 0.9, size: 0.12, shape: 1, count: 90 },
  snow: { vel: [0.5, -1.3, 0.3], sway: 0.8, size: 0.15, shape: 1, count: 120 },
  feathers: { vel: [2.6, 0.1, 0.6], sway: 0.6, size: 0.5, shape: 5, count: 36 },
  sand: { vel: [6.5, -0.2, 1], sway: 0.5, size: 0.5, shape: 5, count: 80 },
  stars: { vel: [0.1, 0.12, 0.2], sway: 0.3, size: 0.3, shape: 3, count: 80 },
  ash: { vel: [0.4, -0.8, 0.4], sway: 0.9, size: 0.15, shape: 0, count: 80 },
  petals: { vel: [1.1, -0.8, 0.5], sway: 1.1, size: 0.18, shape: 0, count: 64 },
  fireflies: { vel: [0.15, 0.08, 0.15], sway: 1.3, size: 0.36, shape: 3, count: 64 },
};

const GROUND_NEAR = 16;
const GROUND_LEN = GROUND_NEAR - SKY_Z;

export class Environment {
  readonly group = new THREE.Group();
  readonly palette: Palette;
  private readonly grade: Grade;
  private mono = { value: 0 };
  private mist = { value: 0 };
  private scroll = { value: 0 };
  private roadScroll = { value: 0 };
  private travel = { value: 0 };
  private px = { value: 600 };
  private chunks: Array<{ holder: THREE.Group; props: Prop[] }> = [];
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private sky: THREE.Mesh;

  constructor(readonly def: BiomeDef) {
    const set = SETS[def.headgear];
    // Everything is painted in the sector's own colours and then graded for the world it lies in.
    const grade = new Grade(def.world);
    this.grade = grade;
    const p = set.palette(def.alt);
    this.palette = grade.palette(p);

    // sky
    const [skyC, sctx] = makeCanvas(SKY_W, SKY_H);
    sctx.fillStyle = p.fog;
    sctx.fillRect(0, 0, SKY_W, SKY_H);
    set.sky(sctx, SKY_W, HORIZON, p);
    grade.paint(sctx, SKY_W, SKY_H);
    if (this.palette.fog !== p.fog) halftone(sctx, 0, HORIZON - 110, SKY_W, 118, this.palette.fog, 13, 'up', 0.72);
    sctx.fillStyle = this.palette.fog;
    sctx.fillRect(0, HORIZON + 6, SKY_W, SKY_H);
    // Taller than the painting: past the top edge its last row of colour simply carries on.
    const skyH = (SKY_H / SKY_W) * SKY_SPAN;
    const skyGeo = new THREE.PlaneGeometry(SKY_SPAN, skyH * SKY_STRETCH);
    const uv = skyGeo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * SKY_STRETCH);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: { map: { value: this.keep(toTexture(skyC)) }, uMono: this.mono, uMist: this.mist, uFog: light.uFog },
      depthTest: false,
      depthWrite: false,
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.sky.position.set(0, (HORIZON / SKY_H - 1 + SKY_STRETCH / 2) * skyH, SKY_Z);
    this.sky.renderOrder = ORDER.backdrop;
    this.geos.push(skyGeo);
    this.mats.push(skyMat);
    this.group.add(this.sky);

    // ground
    const [gc, gctx] = makeCanvas(1024, 1024);
    set.ground(gctx, 1024, p);
    grade.paint(gctx, 1024, 1024);
    this.plane(gc, 150, p.groundY - 0.04, [150 / CHUNK, GROUND_LEN / CHUNK], this.scroll, ORDER.ground - 1);
    const [rc, rctx] = makeCanvas(1024, 2240);
    set.road(rctx, 1024, 2240, p);
    grade.paint(rctx, 1024, 2240);
    this.plane(rc, ROAD_W, 0, [1, GROUND_LEN / CHUNK], this.roadScroll, ORDER.ground);

    // scenery
    const lit = new Build();
    const plain = new Build();
    set.props(lit, plain, p, seeded(def.stageStart * 7 + 13));
    grade.roadside(lit, plain, CHUNK, seeded(def.stageStart * 3 + 5));
    const litGeo = lit.done().geo;
    const plainGeo = plain.done().geo;
    grade.geo(litGeo);
    grade.geo(plainGeo);
    this.geos.push(litGeo, plainGeo);
    for (let i = 0; i < 3; i++) {
      const holder = new THREE.Group();
      const props = [new Prop(litGeo, { shadow: true })];
      if (plainGeo.getAttribute('position').count > 0) props.push(new Prop(plainGeo));
      for (const pr of props) holder.add(pr.group);
      // The middle stretch is turned round so the repeat is harder to spot.
      if (i === 1) holder.rotation.y = Math.PI;
      this.chunks.push({ holder, props });
      this.group.add(holder);
    }

    this.addAmbient(this.palette);
    this.update(0, 0, 0);
  }

  private keep(t: THREE.Texture) {
    this.textures.push(t);
    return t;
  }

  private plane(c: HTMLCanvasElement, width: number, y: number, repeat: [number, number], scroll: { value: number }, order: number) {
    const geo = new THREE.PlaneGeometry(width, GROUND_LEN);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: GROUND_VERT,
      fragmentShader: GROUND_FRAG,
      uniforms: {
        map: { value: this.keep(toTexture(c, true)) },
        uRepeat: { value: new THREE.Vector2(...repeat) },
        uScroll: scroll,
        uMono: this.mono,
        uFog: light.uFog,
        uFogRange: light.uFogRange,
        uBlast: light.uBlast,
        uBlastCol: light.uBlastCol,
      },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, y, GROUND_NEAR - GROUND_LEN / 2);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    this.geos.push(geo);
    this.mats.push(mat);
    this.group.add(mesh);
  }

  private addAmbient(p: Palette) {
    const d = DRIFT[p.ambient];
    const rnd = seeded(99);
    const geo = new THREE.BufferGeometry();
    const pos: number[] = [];
    const seed: number[] = [];
    const tint: number[] = [];
    const col = new THREE.Color();
    for (let i = 0; i < d.count; i++) {
      pos.push(rnd() * 30, rnd() * 11, rnd() * 38);
      seed.push(rnd(), rnd(), rnd());
      col.set(p.ambientColors[i % p.ambientColors.length]);
      tint.push(col.r, col.g, col.b);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3));
    geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 3));
    const mat = new THREE.ShaderMaterial({
      vertexShader: AMBIENT_VERT,
      fragmentShader: AMBIENT_FRAG,
      uniforms: {
        uTime: light.uTime,
        uTravel: this.travel,
        uPx: this.px,
        uSize: { value: d.size },
        uVel: { value: new THREE.Vector3(...d.vel) },
        uSway: { value: d.sway },
        uShape: { value: d.shape },
        uMono: this.mono,
      },
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.geos.push(geo);
    this.mats.push(mat);
    this.group.add(pts);
  }

  /** Makes this sector's light the active one. */
  applyLight() {
    const p = this.palette;
    light.uFog.value.set(p.fog);
    light.uSunCol.value.set(p.sun);
    light.uShade.value.set(p.shade);
    this.grade.rim(light.uRim.value);
    light.uShadowCol.value.set(lighten(p.shadow, 0.2));
    this.setMist(0);
  }

  /** 0 is a clear day, 1 is a level in thick fog. */
  setMist(k: number) {
    this.mist.value = k * 0.88;
    light.uFogRange.value.set(lerp(FOG_NEAR, MIST_NEAR, k), lerp(FOG_FAR, MIST_FAR, k));
  }

  /** Drawing-buffer pixels per world unit at distance 1, for particle sizes. */
  setPixelScale(v: number) {
    this.px.value = v;
  }

  update(travel: number, camX: number, mono: number) {
    this.travel.value = travel;
    this.mono.value = mono;
    this.scroll.value = (travel / CHUNK) % 1;
    this.roadScroll.value = (travel / CHUNK) % 1;
    this.sky.position.x = camX * 0.7;
    const span = CHUNK * 3;
    this.chunks.forEach((c, i) => {
      const z = (((i * CHUNK + travel + 62) % span) + span) % span;
      c.holder.position.z = z - 62;
      for (const pr of c.props) pr.look.uMono.value = mono;
    });
  }

  dispose() {
    for (const c of this.chunks) for (const p of c.props) p.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.textures) t.dispose();
    this.group.removeFromParent();
  }
}
