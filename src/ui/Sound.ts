/**
 * Placeholder audio, all synthesized: NPC mumbles under subtitles (design §15: subtitles with
 * mumbles and grunts at first), hit sounds, the lamp buzz. Real recordings come with step 3.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buzz: OscillatorNode | null = null;
  private buzzGain!: GainNode;

  /** Must be called from a user gesture. */
  init() {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Constant low hum of the estate: distant traffic + a lamp.
    this.buzz = this.ctx.createOscillator();
    this.buzz.type = 'sawtooth';
    this.buzz.frequency.value = 100;
    this.buzzGain = this.ctx.createGain();
    this.buzzGain.gain.value = 0;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    this.buzz.connect(lp).connect(this.buzzGain).connect(this.master);
    this.buzz.start();
  }

  setLampBuzz(v: number) {
    if (this.ctx) this.buzzGain.gain.setTargetAtTime(v * 0.015, this.ctx.currentTime, 0.3);
  }

  /** One mumble syllable: a voiced buzz through two vowel formants, so it sounds like talking. */
  mumble(pitch: number) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const VOWELS: [number, number][] = [[800, 1200], [400, 2000], [300, 2300], [450, 800], [350, 700], [600, 1000]];
    const [f1, f2] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const f = pitch * (0.85 + Math.random() * 0.3);
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * (0.85 + Math.random() * 0.25), t + 0.1);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    const out = c.createGain();
    out.gain.value = 0.8;
    for (const [ff, q, a] of [[f1, 6, 1], [f2, 8, 0.6]] as const) {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = ff * (pitch > 250 ? 1.15 : 1);
      bp.Q.value = q;
      const ga = c.createGain();
      ga.gain.value = a * 3;
      o.connect(bp).connect(ga).connect(g);
    }
    g.connect(out).connect(this.master);
    o.start(t);
    o.stop(t + 0.13);
  }

  /** One footstep. Surface changes the color. */
  step(surface: 'concrete' | 'grass' | 'tile', run: boolean) {
    const c = this.ctx;
    if (!c) return;
    const dur = surface === 'grass' ? 0.14 : 0.07;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const k = i / d.length;
      const env = surface === 'grass' ? Math.sin(k * Math.PI) * (1 - k) : Math.pow(1 - k, 5);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = c.createBiquadFilter();
    f.type = surface === 'grass' ? 'highpass' : 'lowpass';
    f.frequency.value = surface === 'grass' ? 2200 : surface === 'tile' ? 2600 : 1300;
    const g = c.createGain();
    g.gain.value = (surface === 'grass' ? 0.12 : 0.28) * (run ? 1.4 : 1);
    src.connect(f).connect(g).connect(this.master);
    src.start();
  }

  // ---------- Ambience: the estate breathes ----------
  private amb: { traffic: GainNode; ac: AudioContext } | null = null;
  private ambT = { bird: 2, cricket: 0, dog: 20, far: 12 };

  private startAmbience() {
    const c = this.ctx!;
    // Distant traffic: brown noise, low-passed, slowly breathing.
    const len = c.sampleRate * 4;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = c.createGain();
    g.gain.value = 0.25;
    src.connect(lp).connect(g).connect(this.master);
    src.start();
    this.amb = { traffic: g, ac: c };
  }

  private chirp(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', delay = 0) {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Call every frame. night 0..1, indoor muffles the outside. */
  ambience(dt: number, night: number, indoor: boolean) {
    if (!this.ctx) return;
    if (!this.amb) this.startAmbience();
    const out = indoor ? 0.35 : 1;
    this.amb!.traffic.gain.setTargetAtTime((0.22 - night * 0.12) * out, this.ctx.currentTime, 0.5);
    const T = this.ambT;
    T.bird -= dt; T.cricket -= dt; T.dog -= dt; T.far -= dt;
    // Sparrows by day
    if (night < 0.5 && T.bird <= 0 && !indoor) {
      T.bird = 1.5 + Math.random() * 5;
      const n = 2 + Math.floor(Math.random() * 4);
      const base = 3200 + Math.random() * 1500;
      for (let k = 0; k < n; k++) this.chirp(base, base * (0.7 + Math.random() * 0.6), 0.07, 0.025, 'sine', k * 0.11);
    }
    // Crickets at night
    if (night > 0.5 && T.cricket <= 0) {
      T.cricket = 0.35 + Math.random() * 0.5;
      for (let k = 0; k < 3; k++) this.chirp(4400, 4300, 0.03, 0.012 * out, 'square', k * 0.05);
    }
    // A dog three blocks away, more at night
    if (T.dog <= 0) {
      T.dog = (night > 0.5 ? 12 : 35) + Math.random() * 30;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) this.chirp(520, 300, 0.16, 0.05 * out, 'sawtooth', k * 0.32);
    }
    // Far-off: a car door, a horn, somebody's carpet getting beaten
    if (T.far <= 0) {
      T.far = 18 + Math.random() * 40;
      const r = Math.random();
      if (r < 0.35) this.chirp(400, 395, 0.35, 0.03 * out, 'square');
      else if (r < 0.7) for (let k = 0; k < 6; k++) setTimeout(() => this.thud(0.12 * out), k * 420);
      else this.thud(0.2 * out);
    }
  }

  private thud(vol: number) {
    const c = this.ctx!;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * 0.12), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 500;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start();
  }

  private small(kind: 'pop' | 'click' | 'flame' | 'inhale') {
    const c = this.ctx!;
    const dur = { pop: 0.09, click: 0.04, flame: 0.5, inhale: 0.9 }[kind];
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length;
      const env = kind === 'inhale' ? Math.sin(t * Math.PI) : kind === 'flame' ? Math.min(1, t * 20) * (1 - t) : Math.pow(1 - t, 6);
      // Crackle: sparse spikes on top of breath noise
      const crackle = kind === 'inhale' && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 3 : 0;
      d[i] = ((Math.random() * 2 - 1) * env * (kind === 'inhale' ? 0.25 : 1)) + crackle * env;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = kind === 'pop' ? 'bandpass' : kind === 'click' ? 'highpass' : kind === 'flame' ? 'bandpass' : 'bandpass';
    f.frequency.value = { pop: 1400, click: 3000, flame: 700, inhale: 1800 }[kind];
    f.Q.value = kind === 'pop' ? 4 : 0.8;
    const g = c.createGain();
    g.gain.value = { pop: 1.2, click: 0.6, flame: 0.35, inhale: 0.5 }[kind];
    src.connect(f).connect(g).connect(this.master);
    src.start();
  }

  /** Dry, loud impacts that differ per kind (design §8.9). */
  hit(kind: 'hit' | 'block' | 'whoosh' | 'break' | 'bag' | 'gulp' | 'coin' | 'pop' | 'click' | 'flame' | 'inhale') {
    const c = this.ctx;
    if (!c) return;
    if (kind === 'pop' || kind === 'click' || kind === 'flame' || kind === 'inhale') { this.small(kind); return; }
    const dur = { hit: 0.12, block: 0.08, whoosh: 0.2, break: 0.35, bag: 0.18, gulp: 0.15, coin: 0.12 }[kind];
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, kind === 'break' ? 1.5 : 3);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = kind === 'whoosh' ? 'bandpass' : kind === 'break' ? 'highpass' : 'lowpass';
    f.frequency.value = { hit: 900, block: 2500, whoosh: 1200, break: 2000, bag: 400, gulp: 300, coin: 4000 }[kind];
    const g = c.createGain();
    g.gain.value = kind === 'whoosh' ? 0.25 : kind === 'gulp' ? 0.4 : 0.9;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    if (kind === 'coin') {
      const o = c.createOscillator();
      const og = c.createGain();
      o.frequency.value = 2400;
      og.gain.setValueAtTime(0.08, c.currentTime);
      og.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.2);
      o.connect(og).connect(this.master);
      o.start();
      o.stop(c.currentTime + 0.2);
    }
  }
}
