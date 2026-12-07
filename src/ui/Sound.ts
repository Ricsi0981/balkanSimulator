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

  /** One mumble syllable. Pitch per character. */
  mumble(pitch: number) {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    const f = pitch * (0.85 + Math.random() * 0.3);
    o.frequency.setValueAtTime(f, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(f * (0.7 + Math.random() * 0.2), c.currentTime + 0.09);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, c.currentTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.1);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 3;
    bp.Q.value = 1.5;
    o.connect(bp).connect(g).connect(this.master);
    o.start();
    o.stop(c.currentTime + 0.12);
  }

  /** Dry, loud impacts that differ per kind (design §8.9). */
  hit(kind: 'hit' | 'block' | 'whoosh' | 'break' | 'bag' | 'gulp' | 'coin') {
    const c = this.ctx;
    if (!c) return;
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
