// Spot generator: scripts realistic action up to a hero decision for each training module.
// Villain hands (and the hero's) are sampled from the ranges implied by the scripted actions, and boards are
// accepted in proportion to how plausible the scripted postflop line is (rejection sampling).
import { HandRunner } from './runner.js';
import { LIVE_MIX, BOT_NAMES, PROFILES } from '../strategy/profiles.js';
import { positionNames } from '../engine/game.js';
import { makeRng, shuffle, pick, weightedPick } from '../engine/rng.js';
import { preflopSituation, baselineChartKey, standardRaiseTo, classProbs } from '../strategy/preflop.js';
import { CHARTS } from '../strategy/charts.js';
import { seatContext, comboProbs, betSizeFrac, raiseSize } from '../strategy/postflop.js';
import { NUM_COMBOS, COMBO_CLASS } from '../engine/cards.js';

const N = 9;
export const POS9 = positionNames(9); // UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB, BB
const idx = (p) => POS9.indexOf(p);
const between = (a, b) => POS9.slice(idx(a) + 1, idx(b)); // positions strictly between a and b in preflop order
const nonBlind = (arr) => arr.filter((p) => p !== 'SB' && p !== 'BB');
const W = (pairs, rng) => weightedPick(pairs, rng);

const OPENER_MIX = { reg: 0.4, maniac: 0.22, nit: 0.22, station: 0.16 };
const CALLER_MIX = { station: 0.5, reg: 0.25, nit: 0.15, maniac: 0.1 };

export function setupPlayers(heroPos, types, rng, stack = 200) {
  const kHero = idx(heroPos);
  const button = (((-3 - kHero) % N) + N) % N;
  const names = shuffle(BOT_NAMES.slice(), rng);
  const players = [];
  for (let seat = 0; seat < N; seat++) {
    const k = (((seat - button - 3) % N) + N) % N;
    const pos = POS9[k];
    if (seat === 0) players.push({ name: 'You', type: 'hero', isHero: true, stack });
    else players.push({ name: names[seat], type: types[pos] || weightedPick(LIVE_MIX, rng), stack });
  }
  return { players, button };
}

// ---- module scripts -------------------------------------------------------------------------
const BUILDERS = {
  rfi(rng) {
    return { heroPos: pick(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN'], rng), types: {}, plan: {}, street: 0 };
  },

  limpers(rng) {
    const heroPos = W([['UTG+1', 0.4], ['UTG+2', 0.6], ['LJ', 0.9], ['HJ', 1], ['CO', 1.2], ['BTN', 1.3], ['SB', 0.9], ['BB', 1]], rng);
    const cands = nonBlind(POS9.slice(0, idx(heroPos)));
    shuffle(cands, rng);
    const nl = Math.min(cands.length, W([[1, 0.55], [2, 0.3], [3, 0.15]], rng));
    const limpers = cands.slice(0, nl).sort((a, b) => idx(a) - idx(b));
    const types = {}, pre = {};
    limpers.forEach((p, i) => {
      types[p] = i === 0 ? W({ station: 0.8, nit: 0.2 }, rng) : W({ station: 0.6, reg: 0.15, nit: 0.15, maniac: 0.1 }, rng);
      pre[p] = ['c'];
    });
    if (heroPos === 'BB' && rng() < 0.5) { pre.SB = ['c']; types.SB = W({ station: 0.6, reg: 0.25, nit: 0.15 }, rng); }
    return { heroPos, types, plan: { pre }, street: 0 };
  },

  bb_defense(rng) {
    const op = W([['UTG', 0.6], ['UTG+1', 0.6], ['UTG+2', 0.7], ['LJ', 0.8], ['HJ', 1], ['CO', 1.3], ['BTN', 1.6]], rng);
    return { heroPos: 'BB', types: { [op]: W(OPENER_MIX, rng) }, plan: { pre: { [op]: ['r'] } }, street: 0 };
  },

  vs_open(rng) {
    const heroPos = W([['UTG+1', 0.35], ['UTG+2', 0.45], ['LJ', 0.7], ['HJ', 0.9], ['CO', 1.1], ['BTN', 1.5], ['SB', 1.0]], rng);
    const openers = nonBlind(POS9.slice(0, idx(heroPos)));
    const op = W(openers.map((p, i) => [p, 0.6 + i * 0.25]), rng);
    return { heroPos, types: { [op]: W(OPENER_MIX, rng) }, plan: { pre: { [op]: ['r'] } }, street: 0 };
  },

  flop_cbet(rng) {
    const heroPos = W([['UTG', 0.5], ['UTG+1', 0.5], ['UTG+2', 0.6], ['LJ', 0.8], ['HJ', 1], ['CO', 1.2], ['BTN', 1.5]], rng);
    const ip = nonBlind(POS9.slice(idx(heroPos) + 1));
    const caller = ip.length && rng() < 0.4 ? pick(ip, rng) : 'BB';
    const pre = { [heroPos]: ['r'], [caller]: ['c'] };
    return { heroPos, types: { [caller]: W(CALLER_MIX, rng) }, plan: { pre, flop: caller === 'BB' ? { BB: ['x'] } : {} }, street: 1 };
  },

  flop_defend(rng) {
    if (rng() < 0.62) {
      const op = W([['UTG', 0.5], ['UTG+1', 0.5], ['UTG+2', 0.6], ['LJ', 0.8], ['HJ', 1], ['CO', 1.3], ['BTN', 1.6]], rng);
      return { heroPos: 'BB', types: { [op]: W(OPENER_MIX, rng) }, plan: { pre: { [op]: ['r'], BB: ['c'] }, flop: { BB: ['x'], [op]: ['b'] } }, street: 1 };
    }
    const heroPos = W([['CO', 0.35], ['BTN', 1]], rng);
    const op = pick(nonBlind(POS9.slice(0, idx(heroPos))), rng);
    return { heroPos, types: { [op]: W(OPENER_MIX, rng) }, plan: { pre: { [op]: ['r'], [heroPos]: ['c'] }, flop: { [op]: ['b'] } }, street: 1 };
  },

  turn(rng) {
    if (rng() < 0.55) {
      const heroPos = W([['UTG', 0.5], ['UTG+2', 0.6], ['LJ', 0.8], ['HJ', 1], ['CO', 1.2], ['BTN', 1.4]], rng);
      const ip = nonBlind(POS9.slice(idx(heroPos) + 1));
      const caller = ip.length && rng() < 0.35 ? pick(ip, rng) : 'BB';
      const types = { [caller]: W(CALLER_MIX, rng) };
      const pre = { [heroPos]: ['r'], [caller]: ['c'] };
      if (caller === 'BB') return { heroPos, types, plan: { pre, flop: { BB: ['x', 'c'], [heroPos]: ['b:0.5'] }, turn: { BB: ['x'] } }, street: 2 };
      return { heroPos, types, plan: { pre, flop: { [heroPos]: ['b:0.5'], [caller]: ['c'] } }, street: 2 };
    }
    const op = W([['UTG', 0.5], ['UTG+2', 0.6], ['LJ', 0.8], ['HJ', 1], ['CO', 1.3], ['BTN', 1.6]], rng);
    return { heroPos: 'BB', types: { [op]: W(OPENER_MIX, rng) }, plan: { pre: { [op]: ['r'], BB: ['c'] }, flop: { BB: ['x', 'c'], [op]: ['b'] }, turn: { BB: ['x'], [op]: ['b'] } }, street: 2 };
  },

  river(rng) {
    const r = rng();
    if (r < 0.4) {
      const heroPos = W([['UTG+2', 0.6], ['LJ', 0.8], ['HJ', 1], ['CO', 1.2], ['BTN', 1.4]], rng);
      const types = { BB: W(CALLER_MIX, rng) };
      return {
        heroPos, types, street: 3,
        plan: { pre: { [heroPos]: ['r'], BB: ['c'] }, flop: { BB: ['x', 'c'], [heroPos]: ['b:0.5'] }, turn: { BB: ['x', 'c'], [heroPos]: ['b:0.66'] }, river: { BB: ['x'] } },
      };
    }
    const op = W([['UTG', 0.5], ['UTG+2', 0.6], ['LJ', 0.8], ['HJ', 1], ['CO', 1.3], ['BTN', 1.6]], rng);
    const types = { [op]: W(OPENER_MIX, rng) };
    if (r < 0.8) {
      return { heroPos: 'BB', types, street: 3, plan: { pre: { [op]: ['r'], BB: ['c'] }, flop: { BB: ['x', 'c'], [op]: ['b'] }, turn: { BB: ['x', 'c'], [op]: ['b'] }, river: { BB: ['x'], [op]: ['b'] } } };
    }
    return { heroPos: 'BB', types, street: 3, plan: { pre: { [op]: ['r'], BB: ['c'] }, flop: { BB: ['x', 'c'], [op]: ['b'] }, turn: { BB: ['x'], [op]: ['x'] }, river: {} } };
  },

  vs_3bet(rng) {
    const heroPos = W([['UTG', 0.5], ['UTG+1', 0.5], ['UTG+2', 0.6], ['LJ', 0.8], ['HJ', 0.9], ['CO', 1.3], ['BTN', 1.5], ['SB', 1.0]], rng);
    const after = POS9.slice(idx(heroPos) + 1);
    const tb = W(after.map((p) => [p, p === 'SB' || p === 'BB' ? 1.3 : 1]), rng);
    return { heroPos, types: { [tb]: W({ reg: 0.4, maniac: 0.3, nit: 0.15, station: 0.15 }, rng) }, plan: { pre: { [heroPos]: ['r'], [tb]: ['r'] } }, street: 0 };
  },

  multiway(rng) {
    if (rng() < 0.6) {
      const heroPos = W([['UTG+2', 0.5], ['LJ', 0.8], ['HJ', 1], ['CO', 1.2], ['BTN', 1.0]], rng);
      const later = POS9.slice(idx(heroPos) + 1);
      shuffle(later, rng);
      const callers = later.slice(0, 2);
      const types = {}, pre = { [heroPos]: ['r'] };
      for (const c of callers) { types[c] = W(CALLER_MIX, rng); pre[c] = ['c']; }
      return { heroPos, types, plan: { pre }, street: 1 };
    }
    const op = W([['UTG+2', 0.6], ['LJ', 0.8], ['HJ', 1], ['CO', 1.2]], rng);
    const caller = pick(nonBlind(POS9.slice(idx(op) + 1)), rng);
    return {
      heroPos: 'BB', types: { [op]: W(OPENER_MIX, rng), [caller]: W(CALLER_MIX, rng) }, street: 1,
      plan: { pre: { [op]: ['r'], [caller]: ['c'], BB: ['c'] }, flop: { BB: ['x'], [op]: ['b'], [caller]: ['c'] } },
    };
  },

  squeeze(rng) {
    const heroPos = W([['HJ', 0.5], ['CO', 0.8], ['BTN', 1.2], ['SB', 0.9], ['BB', 1.1]], rng);
    const before = nonBlind(POS9.slice(0, idx(heroPos)));
    if (before.length < 2) return BUILDERS.squeeze(rng);
    const op = pick(before.slice(0, before.length - 1), rng);
    let mid = before.slice(before.indexOf(op) + 1);
    if (heroPos === 'BB') mid = mid.concat(['SB']);
    shuffle(mid, rng);
    const callers = mid.slice(0, Math.min(mid.length, rng() < 0.7 ? 1 : 2));
    const types = { [op]: W(OPENER_MIX, rng) }, pre = { [op]: ['r'] };
    for (const c of callers) { types[c] = W(CALLER_MIX, rng); pre[c] = ['c']; }
    return { heroPos, types, plan: { pre }, street: 0 };
  },

  bvb(rng) {
    const r = rng();
    if (r < 0.4) return { heroPos: 'SB', types: {}, plan: {}, street: 0 };
    if (r < 0.8) return { heroPos: 'BB', types: { SB: W({ reg: 0.45, maniac: 0.25, nit: 0.15, station: 0.15 }, rng) }, plan: { pre: { SB: ['r'] } }, street: 0 };
    return { heroPos: 'BB', types: { SB: W({ station: 0.75, nit: 0.25 }, rng) }, plan: { pre: { SB: ['c'] } }, street: 0 };
  },

  vs_4bet(rng) {
    if (rng() < 0.7) {
      const heroPos = W([['CO', 0.6], ['BTN', 1.2], ['SB', 1], ['BB', 1]], rng);
      const op = pick(nonBlind(POS9.slice(0, idx(heroPos))), rng);
      return { heroPos, types: { [op]: W({ reg: 0.4, maniac: 0.3, nit: 0.2, station: 0.1 }, rng) }, plan: { pre: { [op]: ['r', 'r'], [heroPos]: ['r'] } }, street: 0 };
    }
    const heroPos = W([['BTN', 1], ['SB', 0.8], ['BB', 0.8]], rng);
    const before = nonBlind(POS9.slice(0, idx(heroPos)));
    const op = pick(before.slice(0, Math.max(1, before.length - 1)), rng);
    const tb = pick(between(op, heroPos).filter((p) => p !== 'SB' || heroPos === 'BB').length ? between(op, heroPos) : [heroPos === 'BB' ? 'SB' : op], rng);
    if (tb === op) return BUILDERS.vs_4bet(rng);
    return { heroPos, types: { [op]: W(OPENER_MIX, rng), [tb]: W({ reg: 0.5, maniac: 0.3, nit: 0.2 }, rng) }, plan: { pre: { [op]: ['r'], [tb]: ['r'] } }, street: 0 };
  },
};

export const BUILDER_IDS = Object.keys(BUILDERS);

// ---- script execution -------------------------------------------------------------------------
function toAction(runner, i, code) {
  const g = runner.game;
  const seat = g.seats[i];
  const L = g.legal(i);
  const [c, arg] = code.split(':');
  if (c === 'f') return L.canCheck ? { type: 'check' } : { type: 'fold' };
  if (c === 'x') return L.canCheck ? { type: 'check' } : { type: 'fold' };
  if (c === 'c') return L.toCall > 0 ? { type: 'call' } : { type: 'check' };
  const type = seat.type === 'hero' ? 'reg' : seat.type;
  if (g.street === 0) {
    if (!L.canRaise) return L.toCall > 0 ? { type: 'call' } : { type: 'check' };
    const sit = preflopSituation(g, i);
    return { type: 'raise', to: standardRaiseTo(g, i, sit, type) };
  }
  if (!L.canRaise) return L.toCall > 0 ? { type: 'call' } : { type: 'check' };
  if (L.toCall > 0) return { type: 'raise', to: raiseSize(g, i) };
  let frac = arg ? parseFloat(arg) : null;
  if (frac === null) {
    runner.syncBoard();
    const ctx = seatContext(g, i, runner.ranges);
    frac = betSizeFrac(PROFILES[type] || PROFILES.reg, g.street, ctx.tex.wet, ctx.situation);
  }
  let to = Math.max(g.bbAmt, Math.round(g.pot() * frac));
  if (to >= L.maxTo * 0.75) to = L.maxTo;
  return { type: 'bet', to: Math.min(to, L.maxTo) };
}

function aggregateProb(runner, i, action) {
  runner.syncBoard();
  const g = runner.game;
  const ctx = seatContext(g, i, runner.ranges);
  const r = runner.ranges[i];
  let tot = 0, acc = 0;
  for (let k = 0; k < NUM_COMBOS; k++) {
    const w = r[k];
    if (w <= 0) continue;
    const p = comboProbs(ctx, k);
    if (!p) continue;
    tot += w;
    let pr;
    if (ctx.facing) pr = action.type === 'fold' ? p.fold : action.type === 'call' ? p.call : p.raise;
    else pr = action.type === 'check' ? p.check : p.bet;
    acc += w * pr;
  }
  return tot ? acc / tot : 0;
}

function runScript(runner, plan, decisionStreet, rng, acceptAll) {
  const g = runner.game;
  const queues = [plan.pre, plan.flop, plan.turn, plan.river].map((q) => Object.fromEntries(Object.entries(q || {}).map(([k, v]) => [k, v.slice()])));
  for (let guard = 0; guard < 120 && !g.handOver; guard++) {
    const i = g.toAct, seat = g.seats[i], st = g.street;
    const q = queues[st][seat.pos];
    if (i === runner.heroIdx && (!q || !q.length)) return st === decisionStreet ? 'ok' : 'bad';
    const code = q && q.length ? q.shift() : st === 0 ? 'f' : 'x';
    const action = toAction(runner, i, code);
    if (st > 0 && !acceptAll) {
      const p = aggregateProb(runner, i, action);
      const accept = i === runner.heroIdx ? Math.pow(p, 0.3) : Math.pow(p, 0.6);
      if (rng() > accept) return 'reject';
    }
    runner.apply(action);
  }
  return 'bad';
}

// Hero hand emphasis for preflop spots: favour hands near the boundaries of the chart (close decisions).
function preflopEmphasis(runner) {
  const g = runner.game;
  const sit = preflopSituation(g, runner.heroIdx);
  const chart = CHARTS[baselineChartKey(sit, g).key];
  const best = new Int8Array(169), mixed = new Uint8Array(169);
  for (let id = 0; id < 169; id++) {
    const p = classProbs(chart, id, sit);
    const arr = [p.raise, p.call, p.fold];
    let b = 0; for (let t = 1; t < 3; t++) if (arr[t] > arr[b]) b = t;
    best[id] = b; mixed[id] = arr[b] < 0.8 ? 1 : 0;
  }
  const boundary = new Uint8Array(169);
  for (let id = 0; id < 169; id++) {
    const i0 = Math.floor(id / 13), j0 = id % 13;
    let bd = mixed[id];
    for (let di = -1; di <= 1 && !bd; di++) for (let dj = -1; dj <= 1; dj++) {
      const i = i0 + di, j = j0 + dj;
      if (i < 0 || j < 0 || i > 12 || j > 12) continue;
      if (best[i * 13 + j] !== best[id]) { bd = 1; break; }
    }
    boundary[id] = bd;
  }
  const dist = new Float32Array(169);
  for (let id = 0; id < 169; id++) {
    if (boundary[id]) { dist[id] = 0; continue; }
    const i0 = Math.floor(id / 13), j0 = id % 13;
    let d = 99;
    for (let o = 0; o < 169; o++) if (boundary[o]) d = Math.min(d, Math.max(Math.abs(Math.floor(o / 13) - i0), Math.abs((o % 13) - j0)));
    dist[id] = d;
  }
  const cw = new Float32Array(169);
  for (let id = 0; id < 169; id++) {
    cw[id] = dist[id] === 0 ? 5 : dist[id] === 1 ? 1.6 : dist[id] === 2 ? 0.6 : 0.15;
    if (best[id] !== 2 && !sit.canCheck) cw[id] *= 1.8; // practice what to play, not only what to fold
  }
  const w = new Float64Array(NUM_COMBOS);
  for (let k = 0; k < NUM_COMBOS; k++) w[k] = cw[COMBO_CLASS[k]];
  return w;
}

export function buildSpot(moduleId, { rng = makeRng(), focusClose = true, maxTries = 30 } = {}) {
  const builder = BUILDERS[moduleId];
  if (!builder) throw new Error('Unknown module ' + moduleId);
  for (let attempt = 0; attempt <= maxTries; attempt++) {
    const acceptAll = attempt === maxTries;
    const def = builder(rng);
    const { players, button } = setupPlayers(def.heroPos, def.types || {}, rng);
    const runner = HandRunner.create(players, 0, { button }, rng);
    const status = runScript(runner, def.plan || {}, def.street, rng, acceptAll);
    if (status !== 'ok') continue;
    const heroW = def.street === 0 && focusClose ? preflopEmphasis(runner) : null;
    if (!runner.resampleHoles(heroW, rng)) continue;
    return { runner, moduleId, def, attempts: attempt + 1 };
  }
  throw new Error('Could not build spot for ' + moduleId);
}
