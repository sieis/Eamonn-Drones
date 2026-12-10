// Loop layers. Each class takes (engine, typeDef, cfg) and exposes
// set(key, value), optional tick(now, ahead) for scheduled sounds,
// optional retune() when the root changes, and dispose().
// Register new classes in LAYER_ENGINES at the bottom.
import { AUDIO } from '../config.js';
import { midiToHz, glide, noiseBuffer, grainBuffer, randGap } from './util.js';

class Layer {
  constructor(engine, def, cfg) {
    this.engine = engine; this.def = def; this.cfg = { ...cfg };
    const c = engine.ctx;
    this.out = c.createGain(); this.out.gain.value = 0;
    this.out.connect(engine.layerBus);
  }
  get ctx() { return this.engine.ctx; }
  level(tc = 0.08) { glide(this.out.gain, this.cfg.volume * AUDIO.layerGain, this.ctx, tc); }
  set(key, value) { this.cfg[key] = value; this.apply(key); }
  apply(key) { if (key === 'volume') this.level(); }
  dispose(fade = 1.2) {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, fade / 4);
    this.disposed = true;
    setTimeout(() => { this.stopSources?.(); this.out.disconnect(); }, (fade + 0.3) * 1000);
  }
}

// Looping noise through a filter, with a slow swell.
class NoiseLayer extends Layer {
  constructor(engine, def, cfg) {
    super(engine, def, cfg);
    const c = this.ctx;
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.Q.value = 0.7;
    this.swellGain = c.createGain(); this.swellGain.gain.value = 0.6;
    this.lfo = c.createOscillator(); this.lfoAmt = c.createGain(); this.lfoAmt.gain.value = 0.4;
    this.panner = c.createStereoPanner();
    this.filter.connect(this.swellGain).connect(this.panner).connect(this.out);
    this.lfo.connect(this.lfoAmt).connect(this.swellGain.gain);
    this.lfo.start();
    this.startSource();
    ['tone', 'swell', 'pan'].forEach(k => this.apply(k, 0.01));
    this.level(0.8);
  }
  startSource() {
    const old = this.src, c = this.ctx;
    this.src = c.createBufferSource();
    this.src.buffer = noiseBuffer(c, this.cfg.color);
    this.src.loop = true;
    this.src.connect(this.filter);
    this.src.start(c.currentTime, Math.random() * 4);
    if (old) old.stop(c.currentTime + 0.05);
  }
  apply(key, tc = 0.08) {
    const c = this.ctx;
    if (key === 'volume') this.level();
    if (key === 'color') this.startSource();
    if (key === 'tone') glide(this.filter.frequency, this.cfg.tone, c, tc);
    if (key === 'swell' || key === 'drift') glide(this.lfo.frequency, this.cfg.swell * this.engine.drift, c, tc);
    if (key === 'pan') glide(this.panner.pan, this.cfg.pan, c, tc);
  }
  stopSources() { this.src.stop(); this.lfo.stop(); }
}

// Random short grains: crackle, rain, anything percussive and textural.
class GrainLayer extends Layer {
  constructor(engine, def, cfg) {
    super(engine, def, cfg);
    const c = this.ctx, g = def.grain;
    this.buf = grainBuffer(c, g.length);
    this.filter = c.createBiquadFilter(); this.filter.type = g.filter; this.filter.Q.value = 0.8;
    this.filter.connect(this.out);
    this.next = c.currentTime + 0.1;
    this.apply('tone', 0.01);
    this.level(0.5);
  }
  apply(key, tc = 0.08) {
    if (key === 'volume') this.level();
    if (key === 'tone') glide(this.filter.frequency, this.cfg.tone, this.ctx, tc);
  }
  tick(now, ahead) {
    if (this.disposed) return;
    const c = this.ctx, g = this.def.grain;
    if (this.next < now) this.next = now;
    while (this.next < now + ahead) {
      const t = this.next;
      const s = c.createBufferSource(), amp = c.createGain(), p = c.createStereoPanner();
      s.buffer = this.buf;
      s.playbackRate.value = g.rate[0] + Math.random() * (g.rate[1] - g.rate[0]);
      amp.gain.value = 0.15 + 0.85 * Math.random() ** g.loudPow;
      p.pan.value = Math.random() * 1.6 - 0.8;
      s.connect(amp).connect(p).connect(this.filter);
      s.start(t);
      s.onended = () => p.disconnect();
      this.next += randGap(this.cfg.density);
    }
  }
}

// Bell-like notes from a scale on the current root.
class ChimeLayer extends Layer {
  constructor(engine, def, cfg) {
    super(engine, def, cfg);
    this.next = this.ctx.currentTime + 1;
    this.level(0.5);
  }
  tick(now, ahead) {
    if (this.disposed) return;
    const c = this.ctx, v = this.cfg, scale = this.def.scale;
    if (this.next < now) this.next = now;
    while (this.next < now + ahead) {
      const t = this.next;
      const note = this.engine.root + 12 * v.octave + scale[Math.floor(Math.random() * scale.length)];
      const f = midiToHz(note);
      const env = c.createGain(), p = c.createStereoPanner();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.5 + Math.random() * 0.5, t + 0.015);
      env.gain.setTargetAtTime(0, t + 0.015, v.decay / 5);
      p.pan.value = Math.random() * 1.4 - 0.7;
      env.connect(p).connect(this.out);
      [[1, 1], [2.76, 0.18], [5.4, 0.06]].forEach(([ratio, g]) => {   // inharmonic partials = bell
        const o = c.createOscillator(), og = c.createGain();
        o.type = ratio === 1 ? v.wave : 'sine';
        o.frequency.value = f * ratio; og.gain.value = g;
        o.connect(og).connect(env);
        o.start(t); o.stop(t + v.decay * 1.2 + 0.1);
        if (ratio === 1) o.onended = () => p.disconnect();
      });
      this.next += randGap(v.density / 60);
    }
  }
}

// A low tone that breathes in and out, with two oscillators beating.
class SwellLayer extends Layer {
  constructor(engine, def, cfg) {
    super(engine, def, cfg);
    const c = this.ctx;
    this.oscs = [c.createOscillator(), c.createOscillator()];
    this.breath = c.createGain(); this.breath.gain.value = 0.5;
    this.lfo = c.createOscillator(); this.lfoAmt = c.createGain(); this.lfoAmt.gain.value = 0.5;
    this.oscs.forEach(o => { o.type = 'sine'; o.connect(this.breath); o.start(); });
    this.breath.connect(this.out);
    this.lfo.connect(this.lfoAmt).connect(this.breath.gain);
    this.lfo.start();
    this.retune(0.01); this.apply('rate', 0.01);
    this.level(1);
  }
  retune(tc = 0.4) {
    const f = midiToHz(this.engine.root + 12 * this.cfg.octave);
    glide(this.oscs[0].frequency, f, this.ctx, tc);
    glide(this.oscs[1].frequency, f + this.cfg.beat, this.ctx, tc);
  }
  apply(key, tc = 0.08) {
    if (key === 'volume') this.level();
    if (key === 'octave' || key === 'beat') this.retune(tc);
    if (key === 'rate' || key === 'drift') glide(this.lfo.frequency, this.cfg.rate * this.engine.drift, this.ctx, tc);
  }
  stopSources() { [...this.oscs, this.lfo].forEach(o => o.stop()); }
}

export const LAYER_ENGINES = { noise: NoiseLayer, grain: GrainLayer, chimes: ChimeLayer, swell: SwellLayer };
