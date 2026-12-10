// Equity computations: per-board combo strength ("s"), hero-vs-combo equity, multiway Monte Carlo.
import { NUM_COMBOS, COMBO_A, COMBO_B, deadMask } from './cards.js';
import { evaluate } from './evaluator.js';
import { drawInfo } from './handinfo.js';
import { makeRng, hashString } from './rng.js';

const buf = new Int32Array(7);

function remainingDeck(dead) { const d = []; for (let c = 0; c < 52; c++) if (!dead[c]) d.push(c); return d; }

// ---- Board strength cache ---------------------------------------------------
// s[k] = equity of combo k vs a uniformly random hand on this board, run to the river (approx; ignores
// card removal between the two hands). Used by villain policies to rank their range.
const strengthCache = new Map();

export function boardStrength(board) {
  const key = board.slice().sort((a, b) => a - b).join(',');
  let hit = strengthCache.get(key);
  if (hit) return hit;
  const dead = deadMask(board);
  const s = new Float32Array(NUM_COMBOS).fill(NaN);
  const draw = new Uint8Array(NUM_COMBOS);
  const valid = [];
  for (let k = 0; k < NUM_COMBOS; k++) if (!dead[COMBO_A[k]] && !dead[COMBO_B[k]]) valid.push(k);

  const runouts = [];
  const need = 5 - board.length;
  const deck = remainingDeck(dead);
  if (need === 0) runouts.push([]);
  else if (need === 1) for (const c of deck) runouts.push([c]);
  else {
    const rng = makeRng(hashString('bs' + key));
    const M = 60;
    for (let i = 0; i < M; i++) {
      const a = Math.floor(rng() * deck.length);
      let b = Math.floor(rng() * (deck.length - 1)); if (b >= a) b++;
      runouts.push([deck[a], deck[b]]);
    }
  }
  const sum = new Float64Array(NUM_COMBOS), cnt = new Float64Array(NUM_COMBOS);
  const keys = new Float64Array(valid.length);
  const ranks = new Int32Array(NUM_COMBOS);
  for (const ro of runouts) {
    const full = board.concat(ro);
    for (let i = 0; i < 5; i++) buf[i] = full[i];
    const rd = deadMask(ro);
    let n = 0;
    for (const k of valid) {
      if (rd[COMBO_A[k]] || rd[COMBO_B[k]]) continue;
      buf[5] = COMBO_A[k]; buf[6] = COMBO_B[k];
      const r = evaluate(buf, 7);
      ranks[k] = r;
      keys[n++] = r * 2048 + k;
    }
    const sorted = keys.subarray(0, n).sort();
    // percentile with ties counted half
    let i = 0;
    while (i < n) {
      let j = i;
      const r = Math.floor(sorted[i] / 2048);
      while (j + 1 < n && Math.floor(sorted[j + 1] / 2048) === r) j++;
      const pct = (i + (j - i) / 2) / Math.max(1, n - 1);
      for (let t = i; t <= j; t++) { const k = sorted[t] % 2048; sum[k] += pct; cnt[k] += 1; }
      i = j + 1;
    }
  }
  for (const k of valid) {
    s[k] = cnt[k] ? sum[k] / cnt[k] : 0.5;
    if (board.length < 5) {
      const d = drawInfo([COMBO_A[k], COMBO_B[k]], board);
      draw[k] = d.strength;
    }
  }
  hit = { s, draw, board: board.slice() };
  if (strengthCache.size > 64) strengthCache.delete(strengthCache.keys().next().value);
  strengthCache.set(key, hit);
  return hit;
}

// ---- Hero vs each villain combo -------------------------------------------------
// Returns Float32Array(1326) of hero's share (win=1, tie=0.5) vs each combo, NaN for impossible combos.
export function heroVsCombos(hero, board, rngSeed = 1, samplesFlop = 64) {
  const dead = deadMask(hero.concat(board));
  const deck = remainingDeck(dead);
  const need = 5 - board.length;
  const runouts = [];
  if (need === 0) runouts.push([]);
  else if (need === 1) for (const c of deck) runouts.push([c]);
  else if (need === 2) {
    const rng = makeRng(rngSeed);
    for (let i = 0; i < samplesFlop; i++) {
      const a = Math.floor(rng() * deck.length);
      let b = Math.floor(rng() * (deck.length - 1)); if (b >= a) b++;
      runouts.push([deck[a], deck[b]]);
    }
  } else throw new Error('heroVsCombos needs a flop');
  // hero rank per runout
  const heroRank = new Int32Array(runouts.length);
  const roDead = runouts.map((ro) => ro);
  for (let i = 0; i < runouts.length; i++) {
    const full = board.concat(runouts[i]);
    for (let t = 0; t < 5; t++) buf[t] = full[t];
    buf[5] = hero[0]; buf[6] = hero[1];
    heroRank[i] = evaluate(buf, 7);
  }
  const out = new Float32Array(NUM_COMBOS).fill(NaN);
  for (let k = 0; k < NUM_COMBOS; k++) {
    const a = COMBO_A[k], b = COMBO_B[k];
    if (dead[a] || dead[b]) continue;
    let w = 0, n = 0;
    for (let i = 0; i < runouts.length; i++) {
      const ro = roDead[i];
      if (ro.length && (ro[0] === a || ro[0] === b || (ro.length > 1 && (ro[1] === a || ro[1] === b)))) continue;
      const full = board.concat(ro);
      for (let t = 0; t < 5; t++) buf[t] = full[t];
      buf[5] = a; buf[6] = b;
      const vr = evaluate(buf, 7);
      const hr = heroRank[i];
      w += hr > vr ? 1 : hr === vr ? 0.5 : 0;
      n++;
    }
    out[k] = n ? w / n : 0.5;
  }
  return out;
}

// ---- Weighted sampler over a combo range -------------------------------------
export class RangeSampler {
  constructor(range, dead) {
    this.idx = []; this.cdf = [];
    let t = 0;
    for (let k = 0; k < NUM_COMBOS; k++) {
      const w = range[k];
      if (w <= 0) continue;
      if (dead && (dead[COMBO_A[k]] || dead[COMBO_B[k]])) continue;
      t += w; this.idx.push(k); this.cdf.push(t);
    }
    this.total = t;
  }
  sample(rng) {
    if (!this.idx.length) return -1;
    const r = rng() * this.total;
    let lo = 0, hi = this.cdf.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.cdf[mid] < r) lo = mid + 1; else hi = mid; }
    return this.idx[lo];
  }
}

// ---- Multiway / preflop Monte Carlo equity -------------------------------------
// hero: [c1,c2]; board: 0..5 cards; ranges: array of Float64Array(1326); returns hero share (0..1)
export function equityVsRanges(hero, board, ranges, N = 3000, seed = 7) {
  const rng = makeRng(seed);
  const dead = deadMask(hero.concat(board));
  const samplers = ranges.map((r) => new RangeSampler(r, dead));
  if (samplers.some((s) => s.total <= 0)) return NaN;
  const used = new Uint8Array(52);
  const vc = new Int32Array(ranges.length);
  const deck = remainingDeck(dead);
  const need = 5 - board.length;
  const vb = new Int32Array(7);
  let share = 0, n = 0;
  for (let it = 0; it < N; it++) {
    used.fill(0);
    let ok = true;
    for (let v = 0; v < samplers.length; v++) {
      let k = -1;
      for (let tries = 0; tries < 20; tries++) {
        const kk = samplers[v].sample(rng);
        if (!used[COMBO_A[kk]] && !used[COMBO_B[kk]]) { k = kk; break; }
      }
      if (k < 0) { ok = false; break; }
      vc[v] = k; used[COMBO_A[k]] = 1; used[COMBO_B[k]] = 1;
    }
    if (!ok) continue;
    // runout
    const full = board.slice();
    let guard = 0;
    while (full.length < 5 && guard++ < 200) {
      const c = deck[Math.floor(rng() * deck.length)];
      if (used[c]) continue;
      used[c] = 1; full.push(c);
    }
    for (let t = 0; t < 5; t++) buf[t] = full[t];
    buf[5] = hero[0]; buf[6] = hero[1];
    const hr = evaluate(buf, 7);
    let best = 0, ties = 0, lose = false;
    for (let v = 0; v < samplers.length; v++) {
      for (let t = 0; t < 5; t++) vb[t] = full[t];
      vb[5] = COMBO_A[vc[v]]; vb[6] = COMBO_B[vc[v]];
      const r = evaluate(vb, 7);
      if (r > hr) { lose = true; break; }
      if (r === hr) ties++;
      best = Math.max(best, r);
    }
    if (!lose) share += 1 / (1 + ties);
    n++;
  }
  void need;
  return n ? share / n : NaN;
}

// Range vs range equity (A's share), Monte Carlo
export function rangeVsRange(rangeA, rangeB, board, N = 2500, seed = 11) {
  const rng = makeRng(seed);
  const dead = deadMask(board);
  const sa = new RangeSampler(rangeA, dead), sb = new RangeSampler(rangeB, dead);
  if (sa.total <= 0 || sb.total <= 0) return NaN;
  const deck = remainingDeck(dead);
  const used = new Uint8Array(52);
  const vb = new Int32Array(7);
  let share = 0, n = 0;
  for (let it = 0; it < N; it++) {
    const a = sa.sample(rng), b = sb.sample(rng);
    const a1 = COMBO_A[a], a2 = COMBO_B[a], b1 = COMBO_A[b], b2 = COMBO_B[b];
    if (a1 === b1 || a1 === b2 || a2 === b1 || a2 === b2) continue;
    used.fill(0); used[a1] = used[a2] = used[b1] = used[b2] = 1;
    const full = board.slice();
    while (full.length < 5) { const c = deck[Math.floor(rng() * deck.length)]; if (!used[c]) { used[c] = 1; full.push(c); } }
    for (let t = 0; t < 5; t++) { buf[t] = full[t]; vb[t] = full[t]; }
    buf[5] = a1; buf[6] = a2; vb[5] = b1; vb[6] = b2;
    const ra = evaluate(buf, 7), rb = evaluate(vb, 7);
    share += ra > rb ? 1 : ra === rb ? 0.5 : 0;
    n++;
  }
  return n ? share / n : NaN;
}

// Exact-ish showdown share for a fixed set of hands with a fixed full board
export function showdownShares(holes, board5) {
  const scores = holes.map((h) => { for (let t = 0; t < 5; t++) buf[t] = board5[t]; buf[5] = h[0]; buf[6] = h[1]; return evaluate(buf, 7); });
  const best = Math.max(...scores);
  const winners = scores.filter((s) => s === best).length;
  return scores.map((s) => (s === best ? 1 / winners : 0));
}
