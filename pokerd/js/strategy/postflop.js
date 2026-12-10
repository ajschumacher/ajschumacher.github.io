// Postflop opponent policy: the same functions drive the bots AND the analyzer's model of villain responses,
// so "best play" in the analysis is a best response to how these opponents actually play.
import { NUM_COMBOS, COMBO_A, COMBO_B, deadMask } from '../engine/cards.js';
import { boardStrength } from '../engine/equity.js';
import { boardTexture } from '../engine/handinfo.js';
import { PROFILES } from './profiles.js';
import { clamp, sigmoid } from '../engine/rng.js';

const SOFT = 0.035;

// Weighted quantile of each combo's strength within a range (0 weakest .. 1 strongest)
export function quantiles(range, s) {
  const idx = [];
  let total = 0;
  for (let k = 0; k < NUM_COMBOS; k++) if (range[k] > 0 && !Number.isNaN(s[k])) { idx.push(k); total += range[k]; }
  idx.sort((a, b) => s[a] - s[b]);
  const q = new Float32Array(NUM_COMBOS).fill(NaN);
  let cum = 0;
  for (const k of idx) { q[k] = (cum + range[k] / 2) / (total || 1); cum += range[k]; }
  return q;
}

export function facingBetProbs(prof, street, s, d, q, mdf, nFacing) {
  const P = prof.post;
  const river = street >= 3;
  // fraction of their range they continue with: scaled from MDF, but people never fold everything to an overbet
  let D = clamp(Math.max(mdf * P.defend[street], P.minDefend), 0.03, 0.97);
  if (nFacing > 1) D = 1 - Math.pow(1 - D, 1 / nFacing);
  let cont = sigmoid((q - (1 - D)) / SOFT);
  // absolute strength: good hands continue regardless of range shape; the bar rises with the price
  const sReq = clamp(P.ceil[street] - 0.2 + 0.35 * (1 - mdf), 0.3, 0.985);
  cont = Math.max(cont, sigmoid((s - sReq) / 0.03));
  if (s < P.floor[street]) cont *= 0.12;
  if (!river && d === 2) cont = Math.max(cont, mdf >= 0.5 ? 0.85 : 0.45);
  if (!river && d === 1) cont = Math.max(cont, mdf >= 0.7 ? 0.3 : 0.08);
  let raise = 0;
  if (q >= 1 - P.raiseTop && s >= 0.8) raise = P.raiseValueProb;
  else if (!river && d === 2) raise = P.raiseBluff;
  else if (river && q < 0.12 && prof.id === 'maniac') raise = 0.1;
  if (nFacing > 1) raise *= 0.7;
  if (raise > cont) cont = raise;
  return { fold: 1 - cont, call: cont - raise, raise };
}

export function noBetProbs(prof, street, s, d, q, situation, wet) {
  const P = prof.post;
  let B = situation === 'cbet' ? P.cbet[street] : situation === 'donk' ? P.donk[street] : P.stab[street];
  if (prof.id === 'reg' && situation === 'cbet' && street === 1) B += wet < 0.3 ? 0.12 : wet > 0.6 ? -0.12 : 0;
  B = clamp(B, 0.02, 0.95);
  const bs = P.bluffShare[street];
  const valueFrac = B * (1 - bs), bluffFrac = B * bs;
  let pv = sigmoid((q - (1 - valueFrac)) / SOFT);
  if (s < P.valueMin[street]) pv *= 0.15;
  if (s >= 0.95) pv *= 1 - P.trap;
  let pb = 0;
  if (q < 0.5) {
    const mult = street < 3 ? (d === 2 ? 1.7 : d === 1 ? 1.2 : 0.6) : (q < 0.3 ? 1.35 : 0.55);
    pb = Math.min(1, (bluffFrac / 0.5) * mult);
  }
  const bet = clamp(pv + pb, 0, 1);
  return { bet, check: 1 - bet };
}

export function betSizeFrac(prof, street, wet, situation) {
  let f = prof.post.size[street];
  if (prof.id === 'reg' && street === 1 && situation === 'cbet') f = wet < 0.3 ? 0.33 : wet > 0.6 ? 0.66 : 0.5;
  return f;
}

// ---- context for a seat's decision -----------------------------------------------------------
export function previousAggressor(game) {
  const st = game.street;
  return st >= 1 ? game.streetAggressor[st - 1] : -1;
}

export function noBetSituation(game, seatIdx) {
  const agg = previousAggressor(game);
  if (agg === seatIdx) return 'cbet';
  if (agg >= 0 && !game.seats[agg].folded && !game.seats[agg].allIn) {
    const acted = game.streetActions().some((e) => e.seat === agg);
    if (!acted) return 'donk';
  }
  return 'stab';
}

// Count players who still have to respond to the current bet (including seat i)
export function playersFacing(game, i) {
  return game.seats.filter((s) => !s.folded && !s.allIn && s.bet < game.currentBet && (s.idx === i || s.idx !== game.lastAggressor)).length;
}

export function seatContext(game, seatIdx, ranges) {
  const board = game.board;
  const bs = boardStrength(board);
  const tex = boardTexture(board);
  const seat = game.seats[seatIdx];
  const prof = PROFILES[seat.type] || PROFILES.reg;
  const pub = ranges[seatIdx];
  const q = quantiles(pub, bs.s);
  const L = game.legal(seatIdx);
  const potNow = game.pot();
  const facing = L.toCall > 0;
  const mdf = facing ? (potNow - L.toCall) / potNow : 1;
  return {
    seat, prof, bs, tex, q, pub, L, potNow, facing, mdf, street: game.street,
    situation: facing ? 'facing' : noBetSituation(game, seatIdx),
    nFacing: facing ? playersFacing(game, seatIdx) : 0,
  };
}

// Per-combo action probabilities for a context. Returns {fold, call, raise} or {check, bet}
export function comboProbs(ctx, k) {
  const s = ctx.bs.s[k], d = ctx.bs.draw[k], q = ctx.q[k];
  if (Number.isNaN(s) || Number.isNaN(q)) return null;
  if (ctx.facing) return facingBetProbs(ctx.prof, ctx.street, s, d, q, ctx.mdf, ctx.nFacing);
  return noBetProbs(ctx.prof, ctx.street, s, d, q, ctx.situation, ctx.tex.wet);
}

// Update a range in place after an observed postflop action category.
export function updateRangePostflop(range, ctx, category) {
  let before = 0, after = 0;
  const next = new Float64Array(NUM_COMBOS);
  for (let k = 0; k < NUM_COMBOS; k++) {
    const w = range[k];
    if (w <= 0) continue;
    before += w;
    const p = comboProbs(ctx, k);
    if (!p) continue;
    let pr;
    if (ctx.facing) pr = category === 'fold' ? p.fold : category === 'raise' ? p.raise : p.call;
    else pr = category === 'bet' || category === 'raise' ? p.bet : p.check;
    next[k] = w * pr;
    after += next[k];
  }
  if (after < before * 0.003) {
    // off-model action (usually the hero): soften instead of emptying the range
    for (let k = 0; k < NUM_COMBOS; k++) {
      const w = range[k];
      if (w <= 0) continue;
      const p = comboProbs(ctx, k);
      if (!p) { next[k] = 0; continue; }
      const pr = ctx.facing ? (category === 'fold' ? p.fold : category === 'raise' ? p.raise : p.call) : (category === 'bet' || category === 'raise' ? p.bet : p.check);
      next[k] = w * (0.3 + 0.7 * pr);
    }
  }
  for (let k = 0; k < NUM_COMBOS; k++) range[k] = next[k];
}

export function removeBoard(range, board) {
  const dead = deadMask(board);
  for (let k = 0; k < NUM_COMBOS; k++) if (dead[COMBO_A[k]] || dead[COMBO_B[k]]) range[k] = 0;
}

// ---- bot decision ------------------------------------------------------------------------------
export function botPostflopDecision(game, seatIdx, ranges, rng = Math.random) {
  const ctx = seatContext(game, seatIdx, ranges);
  const seat = ctx.seat;
  const hole = seat.hole;
  const a = Math.max(hole[0], hole[1]), b = Math.min(hole[0], hole[1]);
  const k = (a * (a - 1)) / 2 + b; // matches COMBO_INDEX ordering
  let p = comboProbs(ctx, k);
  if (!p) p = ctx.facing ? { fold: 0.5, call: 0.5, raise: 0 } : { check: 1, bet: 0 };
  const L = ctx.L;
  const r = rng();
  if (ctx.facing) {
    if (r < p.raise && L.canRaise) return { type: 'raise', to: raiseSize(game, seatIdx, rng), ctx };
    if (r < p.raise + p.call) return { type: 'call', ctx };
    return { type: 'fold', ctx };
  }
  if (r < p.bet && L.canRaise) {
    const frac = betSizeFrac(ctx.prof, ctx.street, ctx.tex.wet, ctx.situation) * (0.9 + 0.2 * rng());
    let to = Math.round(ctx.potNow * frac);
    to = Math.max(to, game.bbAmt);
    if (to >= L.maxTo * 0.7) to = L.maxTo;
    return { type: 'bet', to: Math.min(to, L.maxTo), ctx };
  }
  return { type: 'check', ctx };
}

export function raiseSize(game, seatIdx) {
  const L = game.legal(seatIdx);
  const seat = game.seats[seatIdx];
  let to = Math.round(game.currentBet * 3 + (game.pot() - game.currentBet - seat.bet) * 0.25);
  to = Math.max(to, L.minTo);
  if (to - seat.bet >= seat.stack * 0.45) to = L.maxTo;
  return Math.min(to, L.maxTo);
}

export function comboIndexOf(hole) {
  const a = Math.max(hole[0], hole[1]), b = Math.min(hole[0], hole[1]);
  return (a * (a - 1)) / 2 + b;
}
