// Glue: one state object is the source of truth. UI edits state,
// then tells the engine. State autosaves to this browser.
import {
  NOTE_NAMES, OCTAVES, MASTER_PARAMS, VOICE_PARAMS, VOICE_DEFAULT, LAYER_TYPES,
  PRESETS, DEFAULT_PRESET, STORAGE_KEY, THEME_KEY,
  MELODY_DEFAULT, PAD_PARAMS, LEAD_PARAMS, TEMPO_PARAM, PROGRESSIONS,
} from './config.js';
import { Engine } from './audio/engine.js';
import { createVisualizer } from './visualizer.js';
import { h, control, choice, icon } from './ui.js';

const $ = s => document.querySelector(s);
const engine = new Engine();
let n = 0;
const uid = p => `${p}${Date.now().toString(36)}${(n++).toString(36)}`;
const MAX_VOICES = 8, MAX_LAYERS = 8;

// ── state ──────────────────────────────────────────────
function fromPreset(name) {
  const p = structuredClone(PRESETS[name]);
  return {
    preset: name, rootNote: p.rootNote, octave: p.octave, master: p.master,
    voices: p.voices.map(v => ({ ...VOICE_DEFAULT, ...v, id: uid('v') })),
    layers: p.layers.map(l => ({ ...LAYER_TYPES[l.type].defaults, ...l, id: uid('l') })),
    melody: withMelodyDefaults(p.melody),
  };
}
// Fill any melody settings a preset or an older save leaves out.
function withMelodyDefaults(m = {}) {
  const d = structuredClone(MELODY_DEFAULT);
  return { tempo: m.tempo ?? d.tempo, pad: { ...d.pad, ...m.pad }, lead: { ...d.lead, ...m.lead } };
}
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (s?.voices && s.layers && s.master) { s.layers = s.layers.filter(l => LAYER_TYPES[l.type]); s.melody = withMelodyDefaults(s.melody); return s; }
  } catch {}
  return fromPreset(DEFAULT_PRESET);
}
let state = restore();
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {} }, 300); };
const edited = () => { if (state.preset) { state.preset = null; renderPresets(); } save(); };

// ── transport ─────────────────────────────────────────
const playBtns = [$('#play'), $('#play-bar')];
function renderTransport() {
  const on = engine.playing;
  playBtns.forEach(b => { b.innerHTML = on ? icon.stop : icon.play; b.setAttribute('aria-label', on ? 'Stop' : 'Play'); b.classList.toggle('on', on); });
  $('#play-bar').append(h('span', {}, on ? 'Stop' : 'Play'));
  document.body.classList.toggle('playing', on);
  $('#status').textContent = on ? 'Playing' : 'Resting';
}
async function toggle() {
  try { engine.playing ? engine.stop() : await engine.start(state); }
  catch (e) { $('#status').textContent = 'Audio could not start in this browser'; console.error(e); }
  renderTransport();
}
playBtns.forEach(b => b.addEventListener('click', toggle));
document.addEventListener('keydown', e => {
  if (e.code === 'Space' && (e.target === document.body || e.target.type === 'range')) { e.preventDefault(); toggle(); }
});

// ── root + presets + master ──────────────────────────
const rootLabel = () => NOTE_NAMES[state.rootNote] + state.octave;
function renderRoot() {
  $('#root-name').textContent = rootLabel();
  const notes = $('#notes'); notes.replaceChildren();
  NOTE_NAMES.forEach((name, i) => {
    const id = `root-${i}`;
    notes.append(
      h('input', { type: 'radio', name: 'root', id, checked: i === state.rootNote, onchange: () => { state.rootNote = i; engine.setRoot(i, state.octave); $('#root-name').textContent = rootLabel(); edited(); } }),
      h('label', { for: id, class: name.length > 1 ? 'sharp' : '' }, name),
    );
  });
  $('#octave').replaceChildren(choice({ key: 'octave', label: 'Octave', options: OCTAVES, names: OCTAVES.map(String) }, state.octave, 'root', v => {
    state.octave = +v; engine.setRoot(state.rootNote, state.octave); $('#root-name').textContent = rootLabel(); edited();
  }));
}
function renderPresets() {
  const box = $('#presets'); box.replaceChildren();
  Object.keys(PRESETS).forEach(name => box.append(h('button', {
    type: 'button', class: 'chip' + (state.preset === name ? ' active' : ''), 'aria-pressed': String(state.preset === name),
    onclick: () => { state = fromPreset(name); engine.load(state); renderAll(); save(); },
  }, name)));
  $('#preset-note').textContent = state.preset ? '' : 'Custom mix, saved in this browser';
}
function renderMaster() {
  $('#master').replaceChildren(...MASTER_PARAMS.map(p => control(p, state.master[p.key], 'master', v => {
    state.master[p.key] = v; engine.setMaster(p.key, v); edited();
  })));
}

// ── drones ────────────────────────────────────────────
function voiceCard(v, i) {
  const idBase = `voice-${v.id}`;
  const set = k => val => { v[k] = val; engine.setVoice(v.id, k, val); edited(); };
  const main = VOICE_PARAMS.filter(p => !p.more).map(p => control(p, v[p.key], idBase, set(p.key)));
  const more = VOICE_PARAMS.filter(p => p.more).map(p => control(p, v[p.key], idBase, set(p.key)));
  const card = h('article', { class: 'card voice' + (v.on ? '' : ' muted'), style: `--i:${i}` },
    h('header', {},
      h('h3', {}, `Drone ${i + 1}`),
      h('label', { class: 'switch', title: 'On or off' },
        h('input', { type: 'checkbox', id: `${idBase}-on`, checked: v.on, onchange: e => { set('on')(e.target.checked); card.classList.toggle('muted', !e.target.checked); } }),
        h('span', { class: 'sr' }, `Drone ${i + 1} on`)),
      h('button', { type: 'button', class: 'x', 'aria-label': `Remove drone ${i + 1}`, onclick: () => { state.voices = state.voices.filter(x => x !== v); engine.removeVoice(v.id); renderVoices(); edited(); } }),
    ),
    h('div', { class: 'ctls' }, main),
    h('details', {}, h('summary', {}, 'Shape and stereo'), h('div', { class: 'ctls' }, more)),
  );
  card.querySelector('.x').innerHTML = icon.close;
  return card;
}
function renderVoices() {
  const list = $('#voices');
  list.replaceChildren(...state.voices.map(voiceCard));
  if (!state.voices.length) list.append(h('p', { class: 'empty' }, 'No drones yet. Add one to start the bed.'));
  $('#add-voice').disabled = state.voices.length >= MAX_VOICES;
}
$('#add-voice').addEventListener('click', () => {
  const steps = [0, 7, 12, 4, 19, -12, 14, 10], interval = steps[state.voices.length % steps.length];
  const v = { ...VOICE_DEFAULT, interval, pan: +(Math.random() * 0.8 - 0.4).toFixed(2), lfoRate: +(0.03 + Math.random() * 0.08).toFixed(3), id: uid('v') };
  state.voices.push(v); engine.addVoice(v); renderVoices(); edited();
});

// ── melody: pad + melody line ─────────────────────────
function melodyCard(section, title, params) {
  const m = state.melody[section], idBase = `melody-${section}`;
  const set = k => val => { m[k] = val; engine.setMelody(section, k, val); edited(); if (k === 'progression') syncChordPicker(); };
  const main = params.filter(p => !p.more).map(p => control(p, m[p.key], idBase, set(p.key)));
  const more = params.filter(p => p.more).map(p => control(p, m[p.key], idBase, set(p.key)));
  const card = h('article', { class: 'card melodic' + (m.on ? '' : ' muted') },
    h('header', {},
      h('h3', {}, title),
      section === 'pad' ? h('span', { class: 'chord', id: 'chord-name', 'aria-live': 'polite' }) : null,
      h('label', { class: 'switch', title: 'On or off' },
        h('input', { type: 'checkbox', id: `${idBase}-on`, checked: m.on, onchange: e => { set('on')(e.target.checked); card.classList.toggle('muted', !e.target.checked); } }),
        h('span', { class: 'sr' }, `${title} on`)),
    ),
    h('div', { class: 'ctls' }, main),
    h('details', {}, h('summary', {}, 'More'), h('div', { class: 'ctls' }, more)),
  );
  return card;
}
function renderMelody() {
  $('#tempo').replaceChildren(control(TEMPO_PARAM, state.melody.tempo, 'melody', v => { state.melody.tempo = v; engine.setMelody(null, 'tempo', v); edited(); }));
  $('#melody').replaceChildren(melodyCard('pad', 'Pad', PAD_PARAMS), melodyCard('lead', 'Melody line', LEAD_PARAMS));
  $('#chord-name').textContent = engine.playing ? lastChord : '';
  syncChordPicker();
}
// The Chord picker only matters for progressions that use it ('*').
function syncChordPicker() {
  const sel = $('#melody-pad-chord');
  if (sel) sel.disabled = !PROGRESSIONS[state.melody.pad.progression].some(([, c]) => c === '*');
}
let lastChord = '';
engine.onChord = name => { lastChord = name; const el = $('#chord-name'); if (el) el.textContent = name; };

// ── loops ─────────────────────────────────────────────
function layerCard(l) {
  const def = LAYER_TYPES[l.type], idBase = `layer-${l.id}`;
  const card = h('article', { class: `card layer t-${l.type}` },
    h('header', {},
      h('h3', {}, def.label),
      h('button', { type: 'button', class: 'x', 'aria-label': `Remove ${def.label}`, onclick: () => { state.layers = state.layers.filter(x => x !== l); engine.removeLayer(l.id); renderLayers(); edited(); } }),
    ),
    h('p', { class: 'blurb' }, def.blurb),
    h('div', { class: 'ctls' }, def.params.map(p => control(p, l[p.key], idBase, val => { l[p.key] = val; engine.setLayer(l.id, p.key, val); edited(); }))),
  );
  card.querySelector('.x').innerHTML = icon.close;
  return card;
}
function renderLayers() {
  const list = $('#layers');
  list.replaceChildren(...state.layers.map(layerCard));
  if (!state.layers.length) list.append(h('p', { class: 'empty' }, 'No loops running. Pick one above to lay it over the drones.'));
  document.querySelectorAll('#add-layer button').forEach(b => (b.disabled = state.layers.length >= MAX_LAYERS));
}
$('#add-layer').append(...Object.entries(LAYER_TYPES).map(([type, def]) => {
  const b = h('button', { type: 'button', class: 'chip add', onclick: () => {
    const l = { ...def.defaults, type, id: uid('l') };
    state.layers.push(l); engine.addLayer(l); renderLayers(); edited();
  } }, def.label);
  b.insertAdjacentHTML('afterbegin', icon.plus);
  return b;
}));

// ── theme ─────────────────────────────────────────────
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  const b = $('#theme');
  b.innerHTML = t === 'dark' ? icon.sun : icon.moon;
  b.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
}
let theme = 'dark';
try { theme = localStorage.getItem(THEME_KEY) || 'dark'; } catch {}
applyTheme(theme);
$('#theme').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark'; applyTheme(theme);
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
});

// ── copy settings ────────────────────────────────────
$('#copy').addEventListener('click', async () => {
  const { preset, ...rest } = state;
  try { await navigator.clipboard.writeText(JSON.stringify(rest, null, 2)); $('#copy-note').textContent = 'Copied. Paste it into config.js as a new preset.'; }
  catch { $('#copy-note').textContent = 'Copy was blocked by the browser.'; }
});

function renderAll() { renderRoot(); renderPresets(); renderMaster(); renderVoices(); renderMelody(); renderLayers(); renderTransport(); }
renderAll();
createVisualizer($('#hearth'), engine);
