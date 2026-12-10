// A chord pad. The engine keeps one shared eighth-note clock and calls
// onStep() on every pad, so all pads stay in time however many there are.
// Sounds, chords and progressions come from config.js.
import { CHORDS, PROGRESSIONS, PAD_SOUNDS, NOTE_NAMES } from '../config.js';
import { midiToHz, glide } from './util.js';

const PAD_GAIN = 0.07;

export class Pad {
  constructor(engine, cfg) {
    this.engine = engine;
    this.cfg = { ...cfg };
    const c = engine.ctx;
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass';
    this.out = c.createGain(); this.out.gain.value = 0;
    this.filter.connect(this.out).connect(engine.padBus);
    this.vib = c.createOscillator(); this.vibAmt = c.createGain(); this.vibAmt.gain.value = 0; // slow pitch drift, in cents
    this.vib.frequency.value = 0.15 + Math.random() * 0.1;
    this.vib.connect(this.vibAmt); this.vib.start();
    this.notes = [];
    this.chordIndex = -1;
    this.restart = true;   // start sounding on the next beat
    ['volume', 'sound'].forEach(k => this.apply(k, 0.01));
  }

  set(key, value) { this.cfg[key] = value; this.apply(key); }

  apply(key, tc = 0.08) {
    const c = this.engine.ctx, p = this.cfg;
    if (key === 'volume' || key === 'on') glide(this.out.gain, p.on ? p.volume * PAD_GAIN : 0, c, key === 'on' ? 0.8 : tc);
    if (key === 'brightness' || key === 'sound') {
      const s = PAD_SOUNDS[p.sound];
      glide(this.filter.frequency, Math.min(16000, s.cutoff * p.brightness), c, tc);
      glide(this.filter.Q, s.q, c, tc);
      glide(this.vibAmt.gain, s.vibrato || 0, c, tc);
    }
    // changing what the chord is made of restarts it on the next beat
    if (['sound', 'chord', 'progression', 'octave', 'width', 'on'].includes(key)) this.restart = true;
    if (key === 'progression') this.chordIndex = -1;
  }

  retune() { this.restart = true; }

  // Current chord as midi notes plus a readable name.
  chord() {
    const p = this.cfg, prog = PROGRESSIONS[p.progression];
    const [offset, shape] = prog[Math.max(0, this.chordIndex) % prog.length];
    const kind = shape === '*' ? p.chord : shape;
    const base = this.engine.root + 12 * (p.octave + 1) + (offset > 6 ? offset - 12 : offset);
    return { notes: CHORDS[kind].map(i => base + i), name: NOTE_NAMES[((base % 12) + 12) % 12] + ' ' + kind.toLowerCase() };
  }

  // step = shared eighth-note count, t = its time in the AudioContext
  onStep(step, t) {
    const due = step % (8 * this.cfg.bars) === 0;
    if (!due && !(this.restart && step % 2 === 0)) return;
    if (due && !this.restart) this.chordIndex++;
    if (this.chordIndex < 0) this.chordIndex = 0;
    this.restart = false;
    if (this.cfg.on) this.play(t); else this.release(t, 0.6);
  }

  play(t) {
    const c = this.engine.ctx, p = this.cfg, s = PAD_SOUNDS[p.sound];
    const atk = s.attack * p.softness;
    this.release(t, s.release * p.softness);
    const ch = this.chord();
    ch.notes.forEach((note, i) => {
      const env = c.createGain(), pan = c.createStereoPanner();
      env.gain.setValueAtTime(0, t);
      env.gain.setTargetAtTime(1 / Math.sqrt(ch.notes.length), t, atk / 3);
      pan.pan.value = ch.notes.length > 1 ? (i / (ch.notes.length - 1) * 2 - 1) * p.width : 0;
      env.connect(pan).connect(this.filter);
      const oscs = s.layers.map(([wave, cents, oct, level]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = wave; o.frequency.value = midiToHz(note + 12 * oct);
        o.detune.value = cents + (Math.random() - 0.5) * 4;
        this.vibAmt.connect(o.detune);
        g.gain.value = level;
        o.connect(g).connect(env);
        o.start(t);
        return o;
      });
      oscs[0].onended = () => pan.disconnect();
      this.notes.push({ env, oscs });
    });
    this.chordName = ch.name;
    this.onChord?.(ch.name);
  }

  release(t, rel) {
    this.notes.forEach(n => {
      n.env.gain.cancelScheduledValues(t);
      n.env.gain.setValueAtTime(n.env.gain.value, t);
      n.env.gain.setTargetAtTime(0, t, rel / 4);
      n.oscs.forEach(o => o.stop(t + rel * 1.5));
    });
    this.notes = [];
  }

  dispose() {
    const t = this.engine.ctx.currentTime;
    this.release(t, 1.5);
    this.out.gain.setTargetAtTime(0, t, 0.4);
    setTimeout(() => { this.vib.stop(); this.out.disconnect(); }, 2500);
  }
}
