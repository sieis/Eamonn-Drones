// Control builders. Every control is generated from a param schema in
// config.js: { key, label, min, max, step, log?, fmt?, type?: 'choice' | 'select', options, names }.

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}

const RAW = 1000;
const toRaw = (p, v) => (p.log ? (RAW * Math.log(v / p.min)) / Math.log(p.max / p.min) : v);
const fromRaw = (p, r) => {
  const v = p.log ? p.min * (p.max / p.min) ** (r / RAW) : r;
  const snapped = Math.round(v / p.step) * p.step;
  return +Math.min(p.max, Math.max(p.min, snapped)).toFixed(4);
};
const show = (p, v) => (p.fmt ? p.fmt(v) : String(v));

// A labelled range slider with a live readout and a warm fill.
export function slider(p, value, idBase, onChange) {
  const id = `${idBase}-${p.key}`;
  const out = h('output', { for: id }, show(p, value));
  const input = h('input', {
    type: 'range', id, name: p.key,
    min: p.log ? 0 : p.min, max: p.log ? RAW : p.max, step: p.log ? 1 : p.step,
  });
  input.value = toRaw(p, value);
  const fill = () => {
    const lo = +input.min, hi = +input.max;
    input.style.setProperty('--p', ((+input.value - lo) / (hi - lo)) * 100 + '%');
  };
  input.addEventListener('input', () => {
    const v = fromRaw(p, +input.value);
    out.textContent = show(p, v); fill(); onChange(v);
  });
  fill();
  return h('div', { class: 'ctl' }, h('div', { class: 'ctl-head' }, h('label', { for: id }, p.label), out), input);
}

// Segmented buttons for a small set of choices.
export function choice(p, value, idBase, onChange) {
  const name = `${idBase}-${p.key}`;
  const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': p.label });
  p.options.forEach((opt, i) => {
    const id = `${name}-${opt}`;
    const input = h('input', { type: 'radio', name, id, value: opt, checked: opt === value, onchange: () => onChange(opt) });
    group.append(input, h('label', { for: id }, p.names?.[i] ?? opt));
  });
  return h('div', { class: 'ctl' }, h('div', { class: 'ctl-head' }, h('span', {}, p.label)), group);
}

// Dropdown for longer lists of choices.
export function select(p, value, idBase, onChange) {
  const id = `${idBase}-${p.key}`;
  const sel = h('select', { id, name: p.key, onchange: e => onChange(e.target.value) },
    p.options.map((opt, i) => h('option', { value: opt, selected: opt === value }, p.names?.[i] ?? opt)));
  return h('div', { class: 'ctl' }, h('div', { class: 'ctl-head' }, h('label', { for: id }, p.label)), h('div', { class: 'select' }, sel));
}

export function control(p, value, idBase, onChange) {
  if (p.type === 'choice') return choice(p, value, idBase, onChange);
  if (p.type === 'select') return select(p, value, idBase, onChange);
  return slider(p, value, idBase, onChange);
}

export const icon = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="currentColor"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></g></svg>',
  palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.7 1.7-1.7H16a5 5 0 0 0 5-5C21 6.3 17 3 12 3z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7.5" cy="11.5" r="1.5" fill="currentColor"/><circle cx="10.5" cy="7.5" r="1.5" fill="currentColor"/><circle cx="15" cy="8" r="1.5" fill="currentColor"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};
