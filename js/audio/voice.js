// A drone voice: two detuned oscillators → lowpass → amp → pan.
// One slow LFO moves both the filter and the loudness.
import { AUDIO } from '../config.js';
import { midiToHz, glide } from './util.js';

export class DroneVoice {
  constructor(engine, cfg) {
    const c = engine.ctx;
    this.engine = engine;
    this.cfg = { ...cfg };
    this.oscs = [c.createOscillator(), c.createOscillator()];
    this.mix = c.createGain(); this.mix.gain.value = 0.5;
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass';
    this.amp = c.createGain(); this.amp.gain.value = 0;
    this.panner = c.createStereoPanner();
    this.lfo = c.createOscillator();
    this.lfoToFilter = c.createGain();
    this.lfoToAmp = c.createGain();

    this.oscs.forEach(o => o.connect(this.mix));
    this.mix.connect(this.filter).connect(this.amp).connect(this.panner).connect(engine.voiceBus);
    this.lfo.connect(this.lfoToFilter).connect(this.filter.frequency);
    this.lfo.connect(this.lfoToAmp).connect(this.amp.gain);

    this.sync(0.01);
    this.sync(0.8, ['volume']); // soft entrance
    const t = c.currentTime;
    this.oscs.forEach(o => o.start(t));
    this.lfo.start(t + Math.random() * 3); // random phase so voices don't move in lockstep
  }

  set(key, value) {
    this.cfg[key] = value;
    this.sync(key === 'interval' ? 0.35 : 0.06, [key]);
  }

  // Push cfg into the audio graph. `keys` limits what is touched.
  sync(tc = 0.06, keys = null) {
    const c = this.engine.ctx, v = this.cfg, has = k => !keys || keys.includes(k);
    if (has('interval') || has('detune') || has('root')) {
      const f = midiToHz(this.engine.root + v.interval);
      this.oscs.forEach((o, i) => { glide(o.frequency, f, c, tc); glide(o.detune, (i ? 1 : -1) * v.detune / 2, c, tc); });
    }
    if (has('wave')) this.oscs.forEach(o => (o.type = v.wave));
    if (has('volume') || has('on') || has('lfoDepth')) {
      const g = v.on ? v.volume * AUDIO.voiceGain : 0;
      glide(this.amp.gain, g, c, keys?.includes('on') ? 0.4 : tc);
      glide(this.lfoToAmp.gain, g * v.lfoDepth * 0.5, c, tc);
    }
    if (has('cutoff') || has('lfoDepth')) {
      glide(this.filter.frequency, v.cutoff, c, tc);
      glide(this.lfoToFilter.gain, v.cutoff * v.lfoDepth * 0.7, c, tc);
    }
    if (has('resonance')) glide(this.filter.Q, v.resonance, c, tc);
    if (has('lfoRate') || has('drift')) glide(this.lfo.frequency, v.lfoRate * this.engine.drift, c, tc);
    if (has('pan')) glide(this.panner.pan, v.pan, c, tc);
  }

  dispose(fade = 1.2) {
    const c = this.engine.ctx, t = c.currentTime;
    this.amp.gain.cancelScheduledValues(t);
    this.amp.gain.setTargetAtTime(0, t, fade / 4);
    this.lfoToAmp.gain.setTargetAtTime(0, t, fade / 4);
    [...this.oscs, this.lfo].forEach(o => o.stop(t + fade + 0.1));
    setTimeout(() => this.panner.disconnect(), (fade + 0.3) * 1000);
  }
}
