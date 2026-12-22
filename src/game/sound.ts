/**
 * All audio is synthesised: no files to load. Effects are layered from tones and filtered noise,
 * the score is a tiny step sequencer that changes key, tempo and feel with every sector.
 */
import type { FireStyle } from './types';

interface ToneOpt {
  type?: OscillatorType;
  /** start and end pitch in Hz */
  f: number;
  to?: number;
  at?: number;
  dur: number;
  gain: number;
  attack?: number;
  detune?: number;
  cut?: number;
  bus?: AudioNode;
}

interface NoiseOpt {
  f: number;
  to?: number;
  q?: number;
  kind?: BiquadFilterType;
  at?: number;
  dur: number;
  gain: number;
  attack?: number;
  bus?: AudioNode;
}

const semi = (n: number) => 2 ** (n / 12);
const midi = (n: number) => 440 * semi(n - 69);

// ---------------------------------------------------------------- score

interface Tune {
  /** MIDI root of the bass */
  root: number;
  scale: number[];
  bpm: number;
  /** 0 straight .. 0.33 full shuffle */
  swing: number;
  /** chord roots as scale steps, one per bar */
  bars: number[];
  bass: Array<number | null>;
  lead: Array<number | null>;
  voice: 'vibes' | 'pluck' | 'reed' | 'bell' | 'saw';
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const SPICE = [0, 1, 4, 5, 7, 8, 10];
const HARMONIC = [0, 2, 3, 5, 7, 8, 11];
const _ = null;

/** Sixteen steps per bar; numbers are scale steps above the bar's chord root. */
const TUNES: Tune[] = [
  { root: 38, scale: DORIAN, bpm: 116, swing: 0.3, bars: [0, 0, 3, 4], voice: 'vibes', bass: [0, _, _, _, 2, _, _, _, 4, _, _, _, 5, _, 4, _], lead: [_, _, 4, _, _, 6, _, 4, _, _, _, _, 2, _, _, _] },
  { root: 43, scale: MINOR, bpm: 108, swing: 0.28, bars: [0, 5, 3, 4], voice: 'pluck', bass: [0, _, _, 0, _, _, 4, _, 0, _, _, 0, _, 4, 6, _], lead: [7, _, _, _, 4, _, _, 6, _, _, 4, _, _, _, _, _] },
  { root: 40, scale: DORIAN, bpm: 100, swing: 0.12, bars: [0, 0, 3, 0], voice: 'reed', bass: [0, _, 0, _, _, _, 6, _, 0, _, _, 4, _, _, 6, 7], lead: [_, _, _, _, 4, 5, 4, _, _, _, 2, _, 0, _, _, _] },
  { root: 45, scale: MINOR, bpm: 122, swing: 0, bars: [0, 5, 2, 6], voice: 'saw', bass: [0, _, 0, 0, _, _, 0, _, 0, _, 0, 0, _, _, 7, _], lead: [7, _, 4, _, 9, _, 4, _, 8, _, 4, _, 9, _, 7, _] },
  { root: 36, scale: HARMONIC, bpm: 112, swing: 0, bars: [0, 0, 5, 4], voice: 'reed', bass: [0, _, _, 0, _, _, 0, _, 1, _, _, 0, _, _, _, _], lead: [_, _, _, _, 4, _, _, _, 5, _, 4, _, 2, _, _, _] },
  { root: 42, scale: MINOR, bpm: 104, swing: 0.08, bars: [0, 2, 5, 4], voice: 'bell', bass: [0, _, _, _, _, _, 4, _, _, _, 7, _, _, _, 4, _], lead: [7, _, _, 9, _, _, 11, _, _, _, 9, _, _, 7, _, _] },
  { root: 38, scale: DORIAN, bpm: 126, swing: 0.33, bars: [0, 6, 0, 4], voice: 'reed', bass: [0, _, _, 4, _, _, 0, _, 0, _, _, 4, _, _, 6, _], lead: [4, _, 4, 5, _, 4, 2, _, 0, _, _, 2, _, _, _, _] },
  { root: 40, scale: SPICE, bpm: 106, swing: 0.05, bars: [0, 0, 1, 0], voice: 'pluck', bass: [0, _, _, 0, _, 0, _, _, 4, _, _, 0, _, _, 1, _], lead: [4, _, 5, 4, _, 2, 1, _, 2, _, _, _, 0, _, 1, _] },
  { root: 35, scale: MINOR, bpm: 114, swing: 0, bars: [0, 5, 3, 6], voice: 'saw', bass: [0, _, _, _, 0, _, _, 0, _, _, 4, _, _, _, 0, _], lead: [7, 9, 11, 9, 7, 9, 11, 13, 7, 9, 11, 9, 7, 6, 4, 6] },
  { root: 36, scale: HARMONIC, bpm: 128, swing: 0, bars: [0, 5, 0, 4], voice: 'bell', bass: [0, _, 0, _, 0, _, 0, 4, 0, _, 0, _, 1, _, 0, _], lead: [7, _, _, _, 8, _, _, 7, _, _, 4, _, 6, _, _, _] },
];

/** Semitones each world is played above or below the first one; higher also means a little faster. */
const LIFTS = [0, 2, 1, -2, 3, -1, -4, 4, -3, 5];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private fx!: GainNode;
  private band!: GainNode;
  private bandTone!: BiquadFilterNode;
  private room!: ConvolverNode;
  private hiss!: AudioBuffer;
  private muted = false;
  private musicOn = true;
  private ducked = false;
  private last = new Map<string, number>();

  private tune = TUNES[0];
  private lift = 0;
  private fight = false;
  private step = 0;
  private nextAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  setMuted(muted: boolean) {
    this.muted = muted;
    this.applyLevels();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    this.applyLevels();
    if (on) this.startBand();
  }

  /** Muffles everything while the game is paused. */
  duck(on: boolean) {
    this.ducked = on;
    this.applyLevels();
  }

  /** Browsers only allow audio after a gesture, so this runs on the first tap or key. */
  unlock() {
    if (this.muted || typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.build(new Ctor());
    }
    if (this.ctx!.state === 'suspended') this.ctx!.resume().catch(() => {});
    this.startBand();
  }

  private build(ctx: AudioContext) {
    this.ctx = ctx;
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -16;
    squash.ratio.value = 5;
    squash.attack.value = 0.004;
    squash.release.value = 0.14;
    squash.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(squash);
    this.fx = ctx.createGain();
    this.fx.gain.value = 0.9;
    this.fx.connect(this.master);
    this.bandTone = ctx.createBiquadFilter();
    this.bandTone.type = 'lowpass';
    this.bandTone.frequency.value = 5200;
    this.bandTone.connect(this.master);
    this.band = ctx.createGain();
    this.band.connect(this.bandTone);

    const rate = ctx.sampleRate;
    this.hiss = ctx.createBuffer(1, rate, rate);
    const h = this.hiss.getChannelData(0);
    for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;

    // A short, bright room so dry synth sounds sit in the same space.
    const tail = ctx.createBuffer(2, Math.floor(rate * 0.45), rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = tail.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2;
    }
    this.room = ctx.createConvolver();
    this.room.buffer = tail;
    const wet = ctx.createGain();
    wet.gain.value = 0.16;
    this.fx.connect(this.room);
    this.band.connect(this.room);
    this.room.connect(wet);
    wet.connect(this.master);
    this.applyLevels();
  }

  private applyLevels() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, t, 0.03);
    this.band.gain.setTargetAtTime(this.musicOn ? (this.ducked ? 0.16 : 0.34) : 0, t, 0.12);
    this.bandTone.frequency.setTargetAtTime(this.ducked ? 700 : 5200, t, 0.12);
  }

  private get now(): number | null {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return null;
    return this.ctx.currentTime;
  }

  /** True at most once per `ms` for each name; keeps busy fights from turning into mush. */
  private gate(name: string, ms: number): boolean {
    const t = performance.now();
    if (t - (this.last.get(name) ?? -1e9) < ms) return false;
    this.last.set(name, t);
    return true;
  }

  private tone(o: ToneOpt) {
    const { ctx } = this;
    const now = this.now;
    if (!ctx || now === null) return;
    const t = Math.max(now, (o.at ?? 0) > 1e3 ? 0 : now + (o.at ?? 0));
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(20, o.f), t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + o.dur);
    if (o.detune) osc.detune.value = o.detune;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? 0.004));
    amp.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let out: AudioNode = osc;
    if (o.cut) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(o.cut, t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(120, o.cut * 0.3), t + o.dur);
      osc.connect(lp);
      out = lp;
    }
    out.connect(amp);
    amp.connect(o.bus ?? this.fx);
    osc.start(t);
    osc.stop(t + o.dur + 0.02);
  }

  private noise(o: NoiseOpt) {
    const { ctx } = this;
    const now = this.now;
    if (!ctx || now === null) return;
    const t = now + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.hiss;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.kind ?? 'bandpass';
    filter.Q.value = o.q ?? 0.8;
    filter.frequency.setValueAtTime(o.f, t);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t + o.dur);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? 0.003));
    amp.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(o.bus ?? this.fx);
    src.start(t, Math.random() * 0.8);
    src.stop(t + o.dur + 0.02);
  }

  // ---- guns

  shot(style: FireStyle, tier: number) {
    if (this.now === null || !this.gate('shot', 38) || !this.gate(`shot-${style}`, style === 'beam' ? 105 : 62)) return;
    const wob = 0.94 + Math.random() * 0.12;
    const p = wob * (1 + Math.min(0.5, tier * 0.012));
    switch (style) {
      case 'single':
        this.noise({ f: 2100 * p, to: 420, dur: 0.075, gain: 0.2 });
        this.tone({ type: 'square', f: 210 * p, to: 58, dur: 0.08, gain: 0.11, cut: 1400 });
        break;
      case 'burst':
        this.noise({ f: 2600 * p, to: 700, dur: 0.045, gain: 0.15 });
        this.tone({ type: 'square', f: 260 * p, to: 90, dur: 0.05, gain: 0.07, cut: 1600 });
        break;
      case 'auto':
        this.noise({ f: 3000 * p, to: 900, dur: 0.035, gain: 0.12 });
        this.tone({ type: 'triangle', f: 230 * p, to: 80, dur: 0.05, gain: 0.12 });
        break;
      case 'spread':
        this.noise({ kind: 'lowpass', f: 3200 * p, to: 260, dur: 0.17, gain: 0.26 });
        this.tone({ type: 'triangle', f: 150 * p, to: 42, dur: 0.14, gain: 0.24 });
        break;
      case 'rail':
        this.tone({ type: 'sawtooth', f: 1900 * p, to: 110, dur: 0.2, gain: 0.09, cut: 5200 });
        this.tone({ type: 'sine', f: 120, to: 44, dur: 0.18, gain: 0.22 });
        this.noise({ kind: 'highpass', f: 3800, dur: 0.12, gain: 0.05 });
        break;
      case 'arc':
        for (let i = 0; i < 4; i++) this.tone({ type: 'square', f: (500 + Math.random() * 1900) * p, at: i * 0.026, dur: 0.03, gain: 0.05, cut: 5000 });
        this.noise({ kind: 'highpass', f: 5200, dur: 0.13, gain: 0.07 });
        break;
      case 'beam':
        this.tone({ type: 'sawtooth', f: 196 * p, dur: 0.2, gain: 0.035, attack: 0.05, cut: 2400 });
        this.tone({ type: 'sine', f: 784 * p, dur: 0.18, gain: 0.03, attack: 0.05 });
        break;
      case 'rocket':
        this.noise({ f: 420, to: 1700, q: 1.2, dur: 0.3, gain: 0.16, attack: 0.03 });
        this.tone({ type: 'triangle', f: 130, to: 60, dur: 0.12, gain: 0.18 });
        break;
      case 'void':
        this.tone({ type: 'sine', f: 70, to: 330, dur: 0.32, gain: 0.2, attack: 0.16 });
        this.tone({ type: 'triangle', f: 74, to: 312, dur: 0.32, gain: 0.08, attack: 0.16 });
        break;
    }
  }

  tap() {
    if (!this.gate('tap', 45)) return;
    this.tone({ type: 'triangle', f: 760, to: 190, dur: 0.075, gain: 0.2 });
    this.noise({ f: 3400, to: 1200, dur: 0.04, gain: 0.12 });
  }

  hit(crit: boolean) {
    if (crit) {
      if (!this.gate('crit', 70)) return;
      this.tone({ type: 'square', f: 1320, to: 900, dur: 0.07, gain: 0.045 });
      this.tone({ type: 'sine', f: 1980, dur: 0.14, gain: 0.05 });
      return;
    }
    if (!this.gate('hit', 60)) return;
    this.noise({ f: 1500 + Math.random() * 700, to: 500, dur: 0.035, gain: 0.07 });
  }

  /** Cartoon pop. Pitch climbs with the combo, so a streak plays its own scale. */
  kill(kind: 'minion' | 'elite' | 'boss', combo: number) {
    if (kind === 'boss') {
      this.boom(1.3, false);
      [0, 7, 12, 16, 19].forEach((n, i) => {
        this.tone({ type: 'sawtooth', f: midi(50 + n), at: 0.12 + i * 0.075, dur: 0.42, gain: 0.07, cut: 3600 });
        this.tone({ type: 'triangle', f: midi(62 + n), at: 0.12 + i * 0.075, dur: 0.5, gain: 0.08 });
      });
      return;
    }
    if (!this.gate('kill', 40)) return;
    const steps = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const up = semi(steps[Math.min(steps.length - 1, Math.floor(combo / 2))]);
    if (kind === 'elite') {
      this.tone({ type: 'triangle', f: 170, to: 52, dur: 0.2, gain: 0.3 });
      this.noise({ kind: 'lowpass', f: 1800, to: 200, dur: 0.2, gain: 0.2 });
    }
    this.tone({ type: 'sine', f: 250 * Math.sqrt(up), to: 780 * Math.sqrt(up), dur: 0.07, gain: 0.2 });
    this.noise({ f: 900, to: 2600, dur: 0.06, gain: 0.1 });
    this.tone({ type: 'sine', f: 988 * up * 0.75, at: 0.05, dur: 0.07, gain: 0.055 });
    this.tone({ type: 'sine', f: 1319 * up * 0.75, at: 0.095, dur: 0.2, gain: 0.06 });
  }

  boom(size: number, cold: boolean) {
    if (!this.gate('boom', 60)) return;
    this.tone({ type: 'sine', f: 130, to: 32, dur: 0.4 * size + 0.1, gain: 0.5 * Math.min(1, size) });
    this.noise({ kind: 'lowpass', f: 2400, to: 90, dur: 0.42 * size + 0.12, gain: 0.34 * Math.min(1, size) });
    if (cold) this.chime([1568, 2093, 2637], 0.05, 0.05);
  }

  clank() {
    if (!this.gate('clank', 70)) return;
    this.tone({ type: 'square', f: 820 + Math.random() * 120, dur: 0.05, gain: 0.035 });
    this.tone({ type: 'sine', f: 2430, dur: 0.09, gain: 0.04 });
  }

  shieldBreak() {
    this.noise({ kind: 'highpass', f: 2600, to: 900, dur: 0.26, gain: 0.2 });
    [1180, 1710, 2390].forEach((f, i) => this.tone({ type: 'square', f, to: f * 0.7, at: i * 0.03, dur: 0.16, gain: 0.045 }));
  }

  // ---- the street

  wall(heavy: boolean) {
    if (!this.gate('wall', 70)) return;
    this.tone({ type: 'triangle', f: heavy ? 120 : 180, to: heavy ? 40 : 70, dur: heavy ? 0.24 : 0.12, gain: heavy ? 0.4 : 0.22 });
    this.noise({ f: 700, to: 200, dur: 0.1, gain: heavy ? 0.26 : 0.13 });
  }

  /** A bullet in a wooden crate. */
  knock() {
    if (!this.gate('knock', 80)) return;
    this.tone({ type: 'triangle', f: 330 + Math.random() * 60, to: 210, dur: 0.05, gain: 0.14 });
    this.noise({ f: 1100, to: 500, dur: 0.035, gain: 0.1 });
  }

  /** The crate gives in. */
  smash() {
    if (!this.gate('smash', 60)) return;
    [420, 310, 240, 180].forEach((f, i) => this.tone({ type: 'triangle', f, to: f * 0.6, at: i * 0.028, dur: 0.07, gain: 0.16 }));
    this.noise({ f: 1900, to: 500, dur: 0.16, gain: 0.2 });
  }

  heroHit(freeze: boolean) {
    if (freeze) {
      this.chime([2093, 1760, 1397, 1047], 0.045, 0.09);
      return;
    }
    // bonk, then a slide whistle down
    this.tone({ type: 'triangle', f: 520, to: 180, dur: 0.09, gain: 0.32 });
    this.tone({ type: 'sine', f: 1250, to: 320, at: 0.06, dur: 0.42, gain: 0.08 });
  }

  thaw() {
    this.noise({ kind: 'highpass', f: 3600, dur: 0.18, gain: 0.16 });
    this.chime([1397, 1760, 2349], 0.03, 0.07);
  }

  heal() {
    if (!this.gate('heal', 250)) return;
    this.tone({ f: 660, at: 0, dur: 0.14, gain: 0.05 });
    this.tone({ f: 880, at: 0.07, dur: 0.18, gain: 0.05 });
  }

  /** Two blasts on the captain's whistle. */
  charge() {
    if (!this.gate('charge', 400)) return;
    for (const at of [0, 0.13]) {
      this.tone({ type: 'square', f: 2050, to: 2350, at, dur: at ? 0.26 : 0.09, gain: 0.045 });
      this.tone({ type: 'sine', f: 2090, to: 2390, at, dur: at ? 0.26 : 0.09, gain: 0.06 });
    }
  }

  panic() {
    this.tone({ type: 'triangle', f: 880, to: 220, dur: 0.36, gain: 0.16 });
    this.tone({ type: 'square', f: 440, to: 110, at: 0.05, dur: 0.34, gain: 0.03 });
  }

  aim() {
    [0, 0.5, 0.95, 1.15, 1.35].forEach((at) => this.tone({ type: 'sine', f: at < 0.9 ? 1480 : 1975, at, dur: 0.05, gain: 0.06 }));
  }

  snipe() {
    this.noise({ kind: 'highpass', f: 1800, to: 500, dur: 0.16, gain: 0.32 });
    this.tone({ type: 'triangle', f: 240, to: 46, dur: 0.2, gain: 0.34 });
    this.noise({ kind: 'lowpass', f: 900, to: 160, at: 0.09, dur: 0.5, gain: 0.08 });
  }

  dodge() {
    this.noise({ f: 700, to: 3200, q: 1.4, dur: 0.2, gain: 0.15, attack: 0.05 });
    this.chime([988, 1319, 1568], 0.05, 0.08);
  }

  pop() {
    this.tone({ type: 'sine', f: 380, to: 1250, dur: 0.06, gain: 0.26 });
    this.noise({ f: 1800, to: 3600, dur: 0.05, gain: 0.12 });
  }

  windup(dur: number) {
    this.tone({ type: 'sawtooth', f: 110, to: 440, dur, gain: 0.07, attack: dur * 0.7, cut: 1500 });
    this.tone({ type: 'square', f: 880, dur: 0.09, gain: 0.05 });
    this.tone({ type: 'square', f: 880, at: 0.16, dur: 0.09, gain: 0.05 });
  }

  weak(left: number) {
    const f = 784 * semi(Math.max(0, 5 - left) * 2);
    this.tone({ type: 'square', f, dur: 0.1, gain: 0.07 });
    this.tone({ type: 'sine', f: f * 2, dur: 0.22, gain: 0.09 });
  }

  stagger() {
    this.boom(0.9, false);
    this.tone({ type: 'sine', f: 196, to: 180, dur: 1.1, gain: 0.22 });
    this.chime([784, 988, 1175, 1568, 1976], 0.05, 0.1);
  }

  bossAlert() {
    [0, 0.24, 0.48].forEach((at, i) => {
      const n = [38, 37, 32][i];
      for (const d of [-7, 7]) this.tone({ type: 'sawtooth', f: midi(n + 12), detune: d, at, dur: i === 2 ? 0.7 : 0.2, gain: 0.1, cut: 1900 });
      this.tone({ type: 'sine', f: midi(n), at, dur: 0.34, gain: 0.34 });
    });
  }

  // ---- progress

  private chime(notes: number[], gap: number, gain: number) {
    notes.forEach((f, i) => {
      this.tone({ f, at: i * gap, dur: 0.26, gain });
      this.tone({ f: f * 2.01, at: i * gap, dur: 0.12, gain: gain * 0.4 });
    });
  }

  waveClear() {
    this.chime([587, 880], 0.07, 0.09);
  }

  stageClear(big: boolean) {
    const notes = big ? [55, 62, 67, 71, 74, 79] : [62, 67, 71, 74];
    notes.forEach((n, i) => {
      const at = i * (big ? 0.095 : 0.07);
      const dur = i === notes.length - 1 ? 0.62 : 0.2;
      this.tone({ type: 'sawtooth', f: midi(n), at, dur, gain: 0.07, cut: 3400 });
      this.tone({ type: 'triangle', f: midi(n + 12), at, dur, gain: 0.1 });
    });
  }

  /** Womp womp. */
  fail() {
    [58, 57, 56, 55].forEach((n, i) => {
      const last = i === 3;
      this.tone({ type: 'sawtooth', f: midi(n), to: midi(n - (last ? 3 : 0.4)), at: i * 0.24, dur: last ? 0.85 : 0.22, gain: 0.13, cut: 1500, attack: 0.03 });
    });
  }

  merge(tier: number) {
    const scale = [0, 2, 4, 7, 9];
    const n = Math.min(19, tier - 1);
    const root = 60 + 12 * Math.floor(n / 5) * 0.5 + scale[n % 5];
    this.noise({ f: 2400, to: 900, dur: 0.05, gain: 0.18 });
    this.tone({ type: 'triangle', f: 190, to: 95, dur: 0.09, gain: 0.26 });
    [0, 4, 7, 12].forEach((k, i) => {
      this.tone({ type: 'triangle', f: midi(root + k), at: 0.03 + i * 0.045, dur: 0.24, gain: 0.13 });
      this.tone({ type: 'sine', f: midi(root + k + 12), at: 0.03 + i * 0.045, dur: 0.16, gain: 0.05 });
    });
  }

  buy() {
    if (!this.gate('buy', 40)) return;
    // cock, clack
    this.noise({ f: 1500, dur: 0.03, gain: 0.2 });
    this.noise({ f: 2700, at: 0.055, dur: 0.04, gain: 0.2 });
    this.tone({ type: 'triangle', f: 330, to: 520, at: 0.05, dur: 0.09, gain: 0.15 });
  }

  sell() {
    this.chime([1319, 1760, 2093], 0.045, 0.08);
  }

  upgrade() {
    this.chime([523, 659, 784, 1047, 1319], 0.045, 0.1);
    this.tone({ type: 'sawtooth', f: 130, to: 523, dur: 0.26, gain: 0.05, cut: 2600 });
  }

  join() {
    [62, 66, 69, 74].forEach((n, i) => this.tone({ type: 'sawtooth', f: midi(n), at: i * 0.08, dur: i === 3 ? 0.42 : 0.12, gain: 0.08, cut: 3000 }));
  }

  crate() {
    this.tone({ type: 'sine', f: 1500, to: 700, dur: 0.7, gain: 0.06, attack: 0.1 });
    this.noise({ f: 500, to: 900, dur: 0.6, gain: 0.05, attack: 0.2 });
  }

  crateOpen() {
    this.noise({ f: 900, to: 300, dur: 0.1, gain: 0.22 });
    this.chime([784, 988, 1175, 1568, 1976, 2349], 0.04, 0.08);
  }

  skill(id: number) {
    if (id === 0) {
      // jets passing overhead
      this.noise({ f: 300, to: 2600, q: 1.1, dur: 0.6, gain: 0.3, attack: 0.4 });
      this.noise({ f: 2600, to: 240, q: 1.1, at: 0.55, dur: 0.8, gain: 0.24 });
    } else if (id === 1) {
      this.tone({ type: 'sawtooth', f: 90, to: 420, dur: 0.55, gain: 0.12, attack: 0.3, cut: 2600 });
      this.tone({ type: 'sawtooth', f: 91, to: 428, dur: 0.55, gain: 0.12, attack: 0.3, cut: 2600 });
      this.join();
    } else {
      // camera shutter, then time stops
      this.noise({ kind: 'highpass', f: 4200, dur: 0.03, gain: 0.3 });
      this.noise({ kind: 'highpass', f: 3000, at: 0.07, dur: 0.05, gain: 0.26 });
      this.tone({ type: 'sine', f: 880, to: 110, at: 0.06, dur: 0.7, gain: 0.16 });
    }
  }

  // ---- interface

  click() {
    this.noise({ f: 2600, dur: 0.022, gain: 0.14 });
    this.tone({ type: 'triangle', f: 620, to: 500, dur: 0.035, gain: 0.08 });
  }

  place() {
    this.noise({ f: 1500, dur: 0.03, gain: 0.14 });
    this.tone({ type: 'triangle', f: 260, to: 170, dur: 0.06, gain: 0.14 });
  }

  page() {
    this.noise({ f: 1200, to: 5200, q: 0.6, dur: 0.24, gain: 0.16, attack: 0.09 });
    this.noise({ f: 4200, to: 900, q: 0.6, at: 0.2, dur: 0.2, gain: 0.1 });
  }

  error() {
    if (!this.gate('error', 120)) return;
    this.tone({ type: 'square', f: 196, dur: 0.07, gain: 0.08, cut: 1200 });
    this.tone({ type: 'square', f: 147, at: 0.085, dur: 0.12, gain: 0.08, cut: 1200 });
  }

  // ---- the band

  /** Picks the tune for a sector, in the key and tempo of its world; bosses play it faster with brass on top. */
  setScene(sector: number, world: number, boss: boolean) {
    this.tune = TUNES[(Math.max(1, sector) - 1) % TUNES.length];
    this.lift = LIFTS[(world - 1) % LIFTS.length];
    this.fight = boss;
  }

  private startBand() {
    if (this.timer !== null || !this.ctx) return;
    this.nextAt = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.playAhead(), 60);
  }

  private playAhead() {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    // After a sleep the clock has run on: skip what was missed instead of playing it all at once.
    if (this.nextAt < ctx.currentTime - 0.2) this.nextAt = ctx.currentTime + 0.05;
    while (this.nextAt < ctx.currentTime + 0.16) {
      if (this.musicOn && !this.muted) this.playStep(this.nextAt - ctx.currentTime, this.step);
      const bpm = this.tune.bpm + (this.fight ? 16 : 0) + this.lift * 3;
      const base = 60 / bpm / 4;
      const sw = this.tune.swing;
      this.nextAt += base * (this.step % 2 === 0 ? 1 + sw : 1 - sw);
      this.step = (this.step + 1) % 128;
    }
  }

  private note(degree: number, octave: number): number {
    const { scale, root } = this.tune;
    const n = scale.length;
    return midi(root + this.lift + octave * 12 + Math.floor(degree / n) * 12 + scale[((degree % n) + n) % n]);
  }

  private playStep(at: number, step: number) {
    const t = this.tune;
    const bus = this.band;
    const when = Math.max(0, at);
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const chord = t.bars[bar % t.bars.length];

    // rhythm section
    if (s === 0 || s === 8 || (this.fight && s % 4 === 0)) this.tone({ type: 'sine', f: 118, to: 44, at: when, dur: 0.16, gain: 0.5, bus });
    if (s === 4 || s === 12) {
      // finger snaps when strolling, a snare when it gets serious
      if (this.fight) this.noise({ f: 1900, to: 900, q: 0.5, at: when, dur: 0.13, gain: 0.3, bus });
      else {
        this.noise({ f: 2300, q: 3, at: when, dur: 0.05, gain: 0.42, bus });
        this.noise({ f: 1700, q: 3, at: when + 0.014, dur: 0.05, gain: 0.24, bus });
      }
    }
    if (s % 4 === 2 || (this.fight && s % 2 === 0) || (t.swing > 0.2 && s % 4 === 3)) this.noise({ kind: 'highpass', f: 7600, at: when, dur: 0.035, gain: 0.07, bus });

    const b = this.fight && s % 2 === 0 ? (t.bass[s] ?? 0) : t.bass[s];
    if (b !== null && b !== undefined) {
      const f = this.note(chord + b, 0);
      this.tone({ type: 'triangle', f, at: when, dur: 0.26, gain: 0.42, bus });
      this.tone({ type: 'sawtooth', f, at: when, dur: 0.18, gain: 0.1, cut: 900, bus });
    }

    // the tune sits out every fourth pair of bars so it never nags
    const resting = bar % 8 >= 6;
    const l = t.lead[s % 16];
    if (l !== null && !resting) this.lead(this.note(chord + l, 2), when, bus);

    if (this.fight && (s === 0 || s === 6 || s === 10) && bar % 2 === 0) {
      for (const k of [0, 2, 4]) this.tone({ type: 'sawtooth', f: this.note(chord + k, 1), at: when, dur: 0.16, gain: 0.1, cut: 2200, bus });
    }
  }

  private lead(f: number, at: number, bus: AudioNode) {
    switch (this.tune.voice) {
      case 'vibes':
        this.tone({ type: 'sine', f, at, dur: 0.6, gain: 0.2, bus });
        this.tone({ type: 'sine', f: f * 4, at, dur: 0.12, gain: 0.05, bus });
        break;
      case 'pluck':
        this.tone({ type: 'triangle', f, at, dur: 0.22, gain: 0.24, bus });
        this.tone({ type: 'square', f, at, dur: 0.07, gain: 0.05, cut: 2600, bus });
        break;
      case 'reed':
        this.tone({ type: 'square', f: f / 2, at, dur: 0.24, gain: 0.1, attack: 0.02, cut: 1700, bus });
        break;
      case 'bell':
        this.tone({ type: 'sine', f, at, dur: 0.9, gain: 0.16, bus });
        this.tone({ type: 'sine', f: f * 2.76, at, dur: 0.34, gain: 0.05, bus });
        break;
      case 'saw':
        this.tone({ type: 'sawtooth', f: f / 2, at, dur: 0.18, gain: 0.1, cut: 2800, bus });
        this.tone({ type: 'sawtooth', f: f / 2, detune: 9, at, dur: 0.18, gain: 0.08, cut: 2800, bus });
        break;
    }
  }
}

export const sound = new SoundEngine();
