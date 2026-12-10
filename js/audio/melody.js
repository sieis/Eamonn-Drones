// The melodic section: a chord pad and a generative melody line,
// sharing one clock. Both read their sounds, chords and scales from config.js.
import { CHORDS, PROGRESSIONS, PAD_SOUNDS, SCALES, LEAD_SOUNDS, NOTE_NAMES } from '../config.js';
import { midiToHz, glide } from './util.js';

const PAD_GAIN = 0.07, LEAD_GAIN = 0.22;
const pick = a => a[Math.floor(Math.random() * a.length)];

export class Melody {
  constructor(engine, cfg) {
    this.engine = engine;
    this.cfg = structuredClone(cfg);
    const c = engine.ctx;

    // pad chain: notes → padFilter → padOut
    this.padFilter = c.createBiquadFilter(); this.padFilter.type = 'lowpass';
    this.padOut = c.createGain(); this.padOut.gain.value = 0;
    this.padFilter.connect(this.padOut).connect(engine.melodyBus);
    this.vib = c.createOscillator(); this.vibAmt = c.createGain(); this.vibAmt.gain.value = 0; // vibrato in cents
    this.vib.connect(this.vibAmt); this.vib.start();

    // lead chain: notes → leadIn → (dry + echo) → leadOut
    this.leadIn = c.createGain();
    this.leadOut = c.createGain(); this.leadOut.gain.value = 0;
    this.delay = c.createDelay(4); this.feedback = c.createGain(); this.echoTone = c.createBiquadFilter();
    this.echoTone.type = 'lowpass'; this.echoTone.frequency.value = 2500;
    this.leadIn.connect(this.leadOut);
    this.leadIn.connect(this.delay).connect(this.echoTone).connect(this.feedback).connect(this.delay);
    this.echoTone.connect(this.leadOut);
    this.leadOut.connect(engine.melodyBus);

    this.padNotes = [];
    this.step = 0;               // eighth-note counter
    this.next = c.currentTime + 0.3;
    this.chordIndex = -1;
    this.degree = 0;
    this.applyAll(0.01);
  }

  get beat() { return 60 / this.cfg.tempo; }

  set(section, key, value) {
    if (section) this.cfg[section][key] = value; else this.cfg[key] = value;
    this.apply(section, key);
  }

  applyAll(tc) {
    ['volume', 'brightness', 'sound', 'on'].forEach(k => this.apply('pad', k, tc));
    ['volume', 'echo', 'on'].forEach(k => this.apply('lead', k, tc));
  }

  apply(section, key, tc = 0.08) {
    const c = this.engine.ctx, p = this.cfg.pad, l = this.cfg.lead;
    if (section === 'pad') {
      if (key === 'volume' || key === 'on') glide(this.padOut.gain, p.on ? p.volume * PAD_GAIN : 0, c, key === 'on' ? 0.8 : tc);
      if (key === 'brightness' || key === 'sound') {
        const s = PAD_SOUNDS[p.sound];
        glide(this.padFilter.frequency, Math.min(16000, s.cutoff * p.brightness), c, tc);
        glide(this.padFilter.Q, s.q, c, tc);
        this.vib.frequency.value = 0.18;
        glide(this.vibAmt.gain, s.vibrato || 0, c, tc);
      }
      // changing what the chord is made of restarts it on the next beat
      if (['sound', 'chord', 'progression', 'octave', 'width', 'on'].includes(key)) this.restartChord = true;
      if (key === 'progression') this.chordIndex = -1;
    }
    if (section === 'lead') {
      if (key === 'volume' || key === 'on') glide(this.leadOut.gain, l.on ? l.volume * LEAD_GAIN : 0, c, tc);
      if (key === 'echo' || key === 'tempo') {
        glide(this.feedback.gain, l.echo, c, tc);
        glide(this.delay.delayTime, Math.min(3.9, this.beat * 0.75), c, 0.2);
      }
    }
    if (!section && key === 'tempo') this.apply('lead', 'echo', tc);
  }

  retune() { this.restartChord = true; }

  // Current chord as midi notes plus a name for the UI.
  chord() {
    const p = this.cfg.pad, prog = PROGRESSIONS[p.progression];
    const [offset, shape] = prog[Math.max(0, this.chordIndex) % prog.length];
    const kind = shape === '*' ? p.chord : shape;
    const base = this.engine.root + 12 * (p.octave + 1) + (offset > 6 ? offset - 12 : offset);
    return { notes: CHORDS[kind].map(i => base + i), base, kind, name: NOTE_NAMES[((base % 12) + 12) % 12] + ' ' + kind.toLowerCase() };
  }

  playChord(t) {
    const c = this.engine.ctx, p = this.cfg.pad, s = PAD_SOUNDS[p.sound];
    const atk = s.attack * p.softness, rel = s.release * p.softness;
    // release the old chord
    this.padNotes.forEach(n => {
      n.env.gain.cancelScheduledValues(t);
      n.env.gain.setValueAtTime(n.env.gain.value, t);
      n.env.gain.setTargetAtTime(0, t, rel / 4);
      n.oscs.forEach(o => o.stop(t + rel * 1.5));
    });
    this.padNotes = [];
    const ch = this.chord();
    ch.notes.forEach((note, i) => {
      const env = c.createGain(), pan = c.createStereoPanner();
      env.gain.setValueAtTime(0, t);
      env.gain.setTargetAtTime(1 / Math.sqrt(ch.notes.length), t, atk / 3);
      pan.pan.value = ch.notes.length > 1 ? (i / (ch.notes.length - 1) * 2 - 1) * p.width : 0;
      env.connect(pan).connect(this.padFilter);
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
      this.padNotes.push({ env, oscs });
    });
    this.current = ch;
    this.engine.onChord?.(ch.name);
  }

  scaleNotes() {
    const sc = SCALES[this.cfg.lead.scale];
    if (!sc) { const ch = this.current ?? this.chord(), r = this.engine.root; return [...new Set(ch.notes.map(n => (((n - r) % 12) + 12) % 12))].sort((a, b) => a - b); }
    return sc;
  }

  playNote(t, dur) {
    const c = this.engine.ctx, l = this.cfg.lead, s = LEAD_SOUNDS[l.sound], sc = this.scaleNotes();
    const span = sc.length * 2;
    this.degree += Math.round((Math.random() * 2 - 1) * l.wander);
    if (this.degree < 0) this.degree = -this.degree;                 // bounce off the floor
    if (this.degree > span) this.degree = 2 * span - this.degree;    // and the ceiling
    if (Math.random() < 0.12) this.degree = pick([0, sc.length, span]); // come home now and then
    const midi = this.engine.root + 12 * (l.octave + 1) + sc[this.degree % sc.length] + 12 * Math.floor(this.degree / sc.length);
    const f = midiToHz(midi);
    const env = c.createGain(), pan = c.createStereoPanner(), peak = 0.6 + Math.random() * 0.4;
    pan.pan.value = Math.random() * 0.8 - 0.4;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + s.attack);
    let end;
    if (s.sustain) {
      env.gain.setValueAtTime(peak, t + Math.max(s.attack, dur));
      env.gain.setTargetAtTime(0, t + Math.max(s.attack, dur), s.decay / 4);
      end = t + dur + s.decay * 1.5;
    } else {
      env.gain.setTargetAtTime(0, t + s.attack, s.decay / 5);
      end = t + s.decay * 1.3;
    }
    env.connect(pan).connect(this.leadIn);
    let vib;
    if (s.vibrato) {
      vib = c.createOscillator(); const va = c.createGain();
      vib.frequency.value = s.vibrato; va.gain.setValueAtTime(0, t); va.gain.linearRampToValueAtTime(8, t + 0.6);
      vib.connect(va); vib.start(t); vib.stop(end);
      vib.va = va;
    }
    s.partials.forEach(([ratio, level, wave], i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = wave; o.frequency.value = f * ratio; g.gain.value = level;
      if (vib) vib.va.connect(o.detune);
      o.connect(g).connect(env);
      o.start(t); o.stop(end);
      if (i === 0) o.onended = () => pan.disconnect();
    });
  }

  tick(now, ahead) {
    const p = this.cfg.pad, l = this.cfg.lead, eighth = this.beat / 2;
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + ahead) {
      const t = this.next, barSteps = 8 * p.bars;
      // pad: new chord at the start of each chord-length, or on the next beat after a change
      if (this.step % barSteps === 0 || (this.restartChord && this.step % 2 === 0)) {
        if (!this.restartChord || this.chordIndex < 0) this.chordIndex++;
        this.restartChord = false;
        if (p.on) this.playChord(t); else { this.current = this.chord(); this.releasePad(t); }
      }
      // lead: maybe play on this eighth note; rests come in phrase-length gaps
      if (l.on && this.step % 16 === 0) this.resting = Math.random() < l.rest * 0.6;
      if (l.on && !this.resting && Math.random() < l.density) {
        const len = pick([1, 2, 2, 3, 4]) * eighth;
        this.playNote(t + (Math.random() - 0.5) * 0.02, len);
      }
      this.step++;
      this.next += eighth;
    }
  }

  releasePad(t) {
    this.padNotes.forEach(n => { n.env.gain.setTargetAtTime(0, t, 0.6); n.oscs.forEach(o => o.stop(t + 4)); });
    this.padNotes = [];
  }

  dispose() {
    const t = this.engine.ctx.currentTime;
    this.releasePad(t);
    this.padOut.gain.setTargetAtTime(0, t, 0.3); this.leadOut.gain.setTargetAtTime(0, t, 0.3);
    setTimeout(() => { this.vib.stop(); this.padOut.disconnect(); this.leadOut.disconnect(); }, 2000);
  }
}
