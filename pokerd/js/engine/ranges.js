// Range notation parsing ("22+, A2s+, KTs+, AJo+, T9s:0.5") and helpers.
import {
  RANKS, NUM_CLASSES, NUM_COMBOS, CLASS_BY_NAME, CLASS_COMBOS, CLASS_KIND, CLASS_HI, CLASS_LO,
  CLASS_NAME, COMBO_A, COMBO_B, COMBO_CLASS, classCount,
} from './cards.js';

const R = (ch) => RANKS.indexOf(ch.toUpperCase());

function pairName(r) { return RANKS[r] + RANKS[r]; }
function nonPairName(hi, lo, suf) { return RANKS[hi] + RANKS[lo] + suf; }

// Expand a single token (without weight) into a list of class names.
function expandToken(tok) {
  tok = tok.trim();
  if (!tok) return [];
  const plus = tok.endsWith('+');
  if (plus) tok = tok.slice(0, -1);
  if (tok.includes('-')) {
    const [a, b] = tok.split('-').map((s) => s.trim());
    const ha = R(a[0]), la = R(a[1]), hb = R(b[0]), lb = R(b[1]);
    const suf = a.length > 2 ? a[2].toLowerCase() : '';
    const out = [];
    if (ha === la) { // pairs range e.g. 99-66
      for (let r = Math.min(ha, hb); r <= Math.max(ha, hb); r++) out.push(pairName(r));
      return out;
    }
    // same high card, kicker range e.g. A5s-A2s
    const lo = Math.min(la, lb), hi = Math.max(la, lb);
    for (let k = lo; k <= hi; k++) {
      if (suf) out.push(nonPairName(ha, k, suf));
      else { out.push(nonPairName(ha, k, 's')); out.push(nonPairName(ha, k, 'o')); }
    }
    return out;
  }
  const h = R(tok[0]), l = R(tok[1]);
  const suf = tok.length > 2 ? tok[2].toLowerCase() : '';
  if (h < 0 || l < 0) throw new Error('Bad range token: ' + tok);
  if (h === l) {
    if (plus) { const out = []; for (let r = h; r <= 12; r++) out.push(pairName(r)); return out; }
    return [pairName(h)];
  }
  const hi = Math.max(h, l), lo = Math.min(h, l);
  const sufs = suf ? [suf] : ['s', 'o'];
  const out = [];
  if (plus) { for (let k = lo; k < hi; k++) for (const s of sufs) out.push(nonPairName(hi, k, s)); }
  else for (const s of sufs) out.push(nonPairName(hi, lo, s));
  return out;
}

// Parse notation into Float32Array(169) of weights (0..1). Later tokens override earlier ones.
export function parseRange(str) {
  const w = new Float32Array(NUM_CLASSES);
  if (!str) return w;
  for (let raw of str.split(',')) {
    raw = raw.trim();
    if (!raw) continue;
    let weight = 1;
    const ci = raw.indexOf(':');
    if (ci >= 0) { weight = parseFloat(raw.slice(ci + 1)); raw = raw.slice(0, ci); }
    for (const name of expandToken(raw)) {
      const id = CLASS_BY_NAME[name];
      if (id === undefined) throw new Error('Unknown hand ' + name + ' in ' + raw);
      w[id] = weight;
    }
  }
  return w;
}

// Percent of all 1326 combos covered by a class-weight array
export function rangePercent(classW) {
  let n = 0;
  for (let i = 0; i < NUM_CLASSES; i++) n += classW[i] * classCount(i);
  return (100 * n) / NUM_COMBOS;
}

// Expand class weights to combo weights, zeroing combos that use dead cards.
export function classToCombo(classW, dead = null) {
  const out = new Float64Array(NUM_COMBOS);
  for (let k = 0; k < NUM_COMBOS; k++) {
    if (dead && (dead[COMBO_A[k]] || dead[COMBO_B[k]])) continue;
    out[k] = classW[COMBO_CLASS[k]];
  }
  return out;
}

export function uniformRange(dead = null) {
  const out = new Float64Array(NUM_COMBOS);
  for (let k = 0; k < NUM_COMBOS; k++) {
    if (dead && (dead[COMBO_A[k]] || dead[COMBO_B[k]])) continue;
    out[k] = 1;
  }
  return out;
}

export function removeDead(range, dead) {
  const out = new Float64Array(range);
  for (let k = 0; k < NUM_COMBOS; k++) if (dead[COMBO_A[k]] || dead[COMBO_B[k]]) out[k] = 0;
  return out;
}

export function rangeTotal(range) { let t = 0; for (let k = 0; k < NUM_COMBOS; k++) t += range[k]; return t; }

// Combo weights -> class weights (average weight of live combos)
export function comboToClass(range) {
  const out = new Float32Array(NUM_CLASSES);
  for (let i = 0; i < NUM_CLASSES; i++) {
    let s = 0;
    for (const k of CLASS_COMBOS[i]) s += range[k];
    out[i] = s / classCount(i);
  }
  return out;
}

// Compact notation from class weights (threshold), for display. Groups pairs and kicker runs.
export function rangeToText(classW, threshold = 0.5) {
  const inR = (name) => { const id = CLASS_BY_NAME[name]; return id !== undefined && classW[id] >= threshold; };
  const parts = [];
  // pairs
  let r = 12;
  while (r >= 0) {
    if (inR(pairName(r))) {
      let lo = r;
      while (lo - 1 >= 0 && inR(pairName(lo - 1))) lo--;
      if (r === 12 && lo < 12) parts.push(pairName(lo) + '+');
      else if (lo === r) parts.push(pairName(r));
      else parts.push(pairName(r) + '-' + pairName(lo));
      r = lo - 1;
    } else r--;
  }
  for (const suf of ['s', 'o']) {
    for (let hi = 12; hi >= 1; hi--) {
      let k = hi - 1;
      while (k >= 0) {
        if (inR(nonPairName(hi, k, suf))) {
          let lo = k;
          while (lo - 1 >= 0 && inR(nonPairName(hi, lo - 1, suf))) lo--;
          const top = nonPairName(hi, k, suf);
          if (k === hi - 1 && lo < k) parts.push(nonPairName(hi, lo, suf) + '+');
          else if (lo === k) parts.push(top);
          else parts.push(top + '-' + nonPairName(hi, lo, suf));
          k = lo - 1;
        } else k--;
      }
    }
  }
  return parts.join(', ');
}

// A chart = { raise: Float32Array(169), call: Float32Array(169) } (fold = remainder)
export function makeChart(spec) {
  const raise = parseRange(spec.raise || '');
  const call = parseRange(spec.call || '');
  for (let i = 0; i < NUM_CLASSES; i++) {
    const s = raise[i] + call[i];
    if (s > 1) { raise[i] /= s; call[i] /= s; }
  }
  return { raise, call, label: spec.label || '', note: spec.note || '' };
}
export function chartFreq(chart, id) {
  const r = chart.raise[id], c = chart.call[id];
  return { raise: r, call: c, fold: Math.max(0, 1 - r - c) };
}
export function chartPercents(chart) {
  let r = 0, c = 0;
  for (let i = 0; i < NUM_CLASSES; i++) { r += chart.raise[i] * classCount(i); c += chart.call[i] * classCount(i); }
  return { raise: (100 * r) / NUM_COMBOS, call: (100 * c) / NUM_COMBOS, play: (100 * (r + c)) / NUM_COMBOS };
}

// Grid distance (Chebyshev) from a class to the nearest class where pred(id) is true.
export function gridDistance(id, pred) {
  const i0 = Math.floor(id / 13), j0 = id % 13;
  let best = 99;
  for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) {
    const k = i * 13 + j;
    if (!pred(k)) continue;
    const d = Math.max(Math.abs(i - i0), Math.abs(j - j0));
    if (d < best) best = d;
  }
  return best;
}

export { CLASS_NAME, CLASS_KIND, CLASS_HI, CLASS_LO };
