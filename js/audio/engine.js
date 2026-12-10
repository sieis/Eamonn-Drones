// The audio engine: owns the AudioContext, the master chain, and every
// voice, layer and the melody section. The UI never touches Web Audio nodes directly.
//
//  voices ─► voiceBus  ┐
//  layers ─► layerBus  ├─► warmth (lowpass) ─┬─► dry ──────────┐
//  melody ─► melodyBus ┘                     └─► reverb ─► wet ─┴─► master ─► limiter ─► analyser ─► out
import { AUDIO, LAYER_TYPES } from '../config.js';
import { glide, impulse } from './util.js';
import { DroneVoice } from './voice.js';
import { LAYER_ENGINES } from './layers.js';
import { Melody } from './melody.js';

export class Engine {
  constructor() {
    this.ctx = null;
    this.voices = new Map();
    this.layers = new Map();
    this.root = 45;
    this.drift = 1;
    this.volume = 0.7;
    this.playing = false;
  }

  build() {
    const c = (this.ctx = new AudioContext({ latencyHint: 'playback' }));
    this.voiceBus = c.createGain();
    this.layerBus = c.createGain();
    this.melodyBus = c.createGain();
    this.warmth = c.createBiquadFilter(); this.warmth.type = 'lowpass'; this.warmth.Q.value = 0.5;
    this.dry = c.createGain();
    this.wet = c.createGain();
    this.reverb = c.createConvolver(); this.reverb.buffer = impulse(c, AUDIO.reverbSeconds, AUDIO.reverbDecay);
    this.master = c.createGain(); this.master.gain.value = 0;
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -10; this.limiter.ratio.value = 8; this.limiter.attack.value = 0.01; this.limiter.release.value = 0.4;
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = 0.85;

    this.voiceBus.connect(this.warmth); this.layerBus.connect(this.warmth); this.melodyBus.connect(this.warmth);
    this.warmth.connect(this.dry).connect(this.master);
    this.warmth.connect(this.reverb).connect(this.wet).connect(this.master);
    this.master.connect(this.limiter).connect(this.analyser).connect(c.destination);

    this.timer = setInterval(() => this.tick(), 50);
  }

  async start(state) {
    if (!this.ctx) { this.build(); this.load(state); }
    clearTimeout(this.suspendTimer);
    await this.ctx.resume();
    this.playing = true;
    glide(this.master.gain, this.volume, this.ctx, AUDIO.fadeIn / 4);
  }

  stop() {
    if (!this.ctx) return;
    this.playing = false;
    glide(this.master.gain, 0, this.ctx, AUDIO.fadeOut / 4);
    clearTimeout(this.suspendTimer);
    this.suspendTimer = setTimeout(() => !this.playing && this.ctx.suspend(), AUDIO.fadeOut * 1000 + 300);
  }

  // Replace everything with a full state (used for presets).
  load(state) {
    if (!this.ctx) return;
    this.voices.forEach(v => v.dispose(1.5)); this.voices.clear();
    this.layers.forEach(l => l.dispose(1.5)); this.layers.clear();
    this.setRoot(state.rootNote, state.octave);
    Object.entries(state.master).forEach(([k, v]) => this.setMaster(k, v));
    state.voices.forEach(v => this.addVoice(v));
    state.layers.forEach(l => this.addLayer(l));
    this.melody?.dispose();
    this.melody = new Melody(this, state.melody);
  }

  setRoot(note, octave) {
    this.root = 12 * (octave + 1) + note;
    if (!this.ctx) return;
    this.voices.forEach(v => v.sync(0.4, ['root']));
    this.layers.forEach(l => l.retune?.());
    this.melody?.retune();
  }

  setMaster(key, value) {
    if (key === 'volume') this.volume = value;
    if (key === 'drift') this.drift = value;
    if (!this.ctx) return;
    const c = this.ctx;
    if (key === 'volume' && this.playing) glide(this.master.gain, value, c, 0.08);
    if (key === 'warmth') glide(this.warmth.frequency, value, c, 0.08);
    if (key === 'space') { glide(this.wet.gain, value * 0.9, c, 0.1); glide(this.dry.gain, 1 - value * 0.5, c, 0.1); }
    if (key === 'drift') {
      this.voices.forEach(v => v.sync(0.5, ['drift']));
      this.layers.forEach(l => l.apply('drift', 0.5));
    }
  }

  addVoice(cfg) { if (this.ctx) this.voices.set(cfg.id, new DroneVoice(this, cfg)); }
  setVoice(id, key, value) { this.voices.get(id)?.set(key, value); }
  removeVoice(id) { this.voices.get(id)?.dispose(); this.voices.delete(id); }

  addLayer(cfg) {
    if (!this.ctx) return;
    const def = LAYER_TYPES[cfg.type], Cls = LAYER_ENGINES[def.engine];
    this.layers.set(cfg.id, new Cls(this, def, cfg));
  }
  setLayer(id, key, value) { this.layers.get(id)?.set(key, value); }
  removeLayer(id) { this.layers.get(id)?.dispose(); this.layers.delete(id); }

  // section is 'pad', 'lead', or null for shared keys like tempo
  setMelody(section, key, value) { this.melody?.set(section, key, value); }

  tick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.layers.forEach(l => l.tick?.(now, AUDIO.lookahead));
    this.melody?.tick(now, AUDIO.lookahead);
  }
}
