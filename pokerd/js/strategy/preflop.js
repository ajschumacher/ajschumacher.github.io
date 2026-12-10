// Preflop: situation detection, chart lookup (baseline + type adjustments), bot decisions,
// range tracking updates and grading of the hero's decision.
import { CHARTS, openerGroup, limpGroup, tighterGroup, looserGroup } from './charts.js';
import { PROFILES } from './profiles.js';
import { chartFreq, gridDistance, chartPercents, rangeToText } from '../engine/ranges.js';
import { classOf, CLASS_NAME, CLASS_KIND, CLASS_HI, CLASS_LO, COMBO_CLASS, NUM_COMBOS, classLongName } from '../engine/cards.js';

export const POS_LONG = {
  UTG: 'Under the Gun', 'UTG+1': 'UTG+1', 'UTG+2': 'UTG+2', LJ: 'Lojack', HJ: 'Hijack', CO: 'Cutoff', BTN: 'Button', SB: 'Small Blind', BB: 'Big Blind',
};

// ---------------------------------------------------------------------------------------------
export function preflopSituation(game, i) {
  const me = game.seats[i];
  const acts = game.log.filter((e) => e.street === 0 && e.action !== 'post' && e.seat !== undefined);
  let raises = 0, myPrev = null, opener = -1, lastRaiseTo = game.bbAmt, prevRaiseTo = game.bbAmt;
  const limpers = [], raisers = [];
  let callers = [];
  for (const e of acts) {
    if (e.action === 'raise' || e.action === 'bet') {
      raises++; raisers.push(e.seat); prevRaiseTo = lastRaiseTo; lastRaiseTo = e.to; callers = [];
      if (raises === 1) opener = e.seat;
      if (e.seat === i) myPrev = 'raise';
    } else if (e.action === 'call') {
      if (raises === 0) limpers.push(e.seat); else callers.push(e.seat);
      if (e.seat === i) myPrev = raises === 0 ? 'limp' : 'call';
    } else if (e.action === 'check' && e.seat === i) myPrev = 'check';
  }
  let family;
  if (raises === 0) {
    if (me.pos === 'BB') family = limpers.length === 1 && game.seats[limpers[0]].pos === 'SB' ? 'bb_vs_sblimp' : 'limpers';
    else family = limpers.length ? 'limpers' : 'rfi';
  } else if (raises === 1) {
    if (myPrev === 'limp') family = 'vs_iso';
    else if (myPrev === null) family = callers.length ? 'squeeze' : 'vs_open';
    else family = 'vs_iso';
  } else if (raises === 2) {
    family = raisers[0] === i ? 'vs3' : 'cold3';
  } else if (raises === 3) {
    family = raisers[1] === i ? 'vs4' : 'vs5';
  } else family = 'vs5';
  const bb = game.bbAmt;
  const L = game.legal(i);
  const lastRaiser = raisers.length ? raisers[raisers.length - 1] : -1;
  return {
    family, raises, limpers, callers, raisers, opener, lastRaiser, myPrev,
    pos: me.pos, openSize: opener >= 0 ? acts.find((e) => e.seat === opener && (e.action === 'raise' || e.action === 'bet')).to / bb : 0,
    lastRaiseTo, prevRaiseTo, toCall: L.toCall, pot: game.pot(), canCheck: L.canCheck,
    stack: me.stack + me.bet,
  };
}

// ---------------------------------------------------------------------------------------------
// Baseline chart for a situation (used for the hero and for 'reg' bots), with exploit adjustments.
export function baselineChartKey(sit, game) {
  const notes = [];
  const typeOf = (seat) => game.seats[seat].type;
  const bbs = (x) => x / game.bbAmt;
  switch (sit.family) {
    case 'rfi': return { key: 'rfi_' + (sit.pos === 'BB' ? 'SB' : sit.pos), notes };
    case 'limpers': {
      const g = limpGroup(sit.pos);
      if (sit.limpers.every((s) => typeOf(s) === 'station')) notes.push('The limpers are Calling Stations: isolate your value hands and plan to bet for value postflop.');
      return { key: 'limp_' + g, notes };
    }
    case 'bb_vs_sblimp': return { key: 'bb_vs_sblimp', notes };
    case 'vs_open': {
      const op = game.seats[sit.opener];
      let g = openerGroup(op.pos);
      const base = g;
      const t = op.type;
      if (t === 'nit') { g = tighterGroup(tighterGroup(g)); notes.push(`The raiser is a Nit — their opening range is much tighter than the ${op.pos} chart, so we defend as if they opened from early position.`); }
      else if (t === 'station') { g = 'EP'; notes.push('A Calling Station who raises preflop usually has a big hand (they limp everything else). Play tight.'); }
      else if (t === 'maniac') { g = looserGroup(looserGroup(g)); notes.push('The raiser is a Maniac with a very wide range — defend wider and 3-bet more for value.'); }
      if (sit.openSize >= 4.5 && t !== 'maniac') { g = tighterGroup(g); notes.push(`The open is big (${sit.openSize.toFixed(1)}bb): your price is worse, so tighten up a notch.`); }
      if (sit.pos === 'BB') return { key: 'bb_vs_' + (g === 'SB' ? 'SB' : g), notes, baseGroup: base, group: g };
      if (sit.pos === 'SB') return { key: 'sb_vs_' + (g === 'SB' ? 'BTN' : g), notes, baseGroup: base, group: g };
      if (sit.pos === 'BTN') {
        const k = g === 'EP' ? 'cold_vs_EP_btn' : g === 'MP' ? 'cold_vs_MP_btn' : 'cold_vs_CO_btn';
        return { key: k, notes, baseGroup: base, group: g };
      }
      return { key: g === 'EP' ? 'cold_vs_EP' : g === 'MP' ? 'cold_vs_MP' : 'cold_vs_MP_btn', notes, baseGroup: base, group: g };
    }
    case 'squeeze': return { key: sit.pos === 'BB' ? 'sqz_BB' : sit.pos === 'SB' ? 'sqz_SB' : 'sqz_IP', notes };
    case 'vs_iso': return { key: 'vs_iso', notes };
    case 'vs3': {
      let g = openerGroup(sit.pos);
      let key = g === 'EP' ? 'vs3_EP' : g === 'MP' ? 'vs3_MP' : g === 'SB' ? 'vs3_SB' : 'vs3_LP';
      const t = typeOf(sit.lastRaiser);
      if (t === 'nit' || t === 'station') {
        key = key === 'vs3_LP' || key === 'vs3_SB' ? 'vs3_MP' : 'vs3_EP';
        notes.push(`A 3-bet from a ${PROFILES[t].name} is almost always a premium hand (QQ+/AK). Fold more of your range.`);
      } else if (t === 'maniac') {
        key = key === 'vs3_EP' ? 'vs3_MP' : 'vs3_LP';
        notes.push('Maniacs 3-bet light: continue wider than usual.');
      }
      if (bbs(sit.lastRaiseTo) > 14) notes.push('The 3-bet is large: that improves your hands\' pot odds less — tighten slightly.');
      return { key, notes };
    }
    case 'cold3': return { key: 'cold3', notes };
    case 'vs4': return { key: 'vs4', notes };
    default: return { key: 'vs5', notes };
  }
}

function typeChartKey(sit, type) {
  const f = sit.family;
  if (f === 'rfi') return type === 'nit' && ['CO', 'BTN', 'SB'].includes(sit.pos) ? 'rfi_late' : 'rfi';
  if (f === 'limpers') return sit.pos === 'BB' ? 'bb_limped' : sit.pos === 'SB' ? 'sb_limpers' : 'limpers';
  if (f === 'bb_vs_sblimp') return 'bb_limped';
  if (f === 'vs_open') return sit.pos === 'BB' ? 'bb_vs_open' : 'vs_open';
  return f; // squeeze, vs_iso, vs3, cold3, vs4, vs5
}

export function chartFor(game, seatIdx, sit = preflopSituation(game, seatIdx), typeOverride = null) {
  const type = typeOverride || game.seats[seatIdx].type;
  const prof = PROFILES[type];
  if (!prof || !prof.charts) {
    const r = baselineChartKey(sit, game);
    return { chart: CHARTS[r.key], key: r.key, notes: r.notes, baseline: true };
  }
  const k = typeChartKey(sit, type);
  return { chart: prof.charts[k] || prof.charts.vs_open, key: k, notes: [], baseline: false };
}

// probabilities {fold, call, raise} for a class; 'call' means check where checking is possible
export function classProbs(chart, classId, sit) {
  const f = chartFreq(chart, classId);
  if (sit.canCheck) return { fold: 0, call: f.call + f.fold, raise: f.raise };
  return f;
}

// ---------------------------------------------------------------------------------------------
// Sizing: total raise-to amount in chips
export function standardRaiseTo(game, seatIdx, sit, type = 'reg') {
  const prof = PROFILES[type] || PROFILES.reg;
  const sz = prof.sizing;
  const bb = game.bbAmt;
  const seat = game.seats[seatIdx];
  const maxTo = seat.bet + seat.stack;
  let to;
  switch (sit.family) {
    case 'rfi': to = sz.open * bb; break;
    case 'limpers': case 'bb_vs_sblimp':
      to = (sz.open + 1 + sz.perLimper * sit.limpers.length) * bb;
      if (sit.pos === 'BB' || sit.pos === 'SB') to += bb; // out of position: a bit bigger
      break;
    case 'vs_open': case 'squeeze': {
      const ip = !(sit.pos === 'SB' || sit.pos === 'BB');
      const mult = ip ? sz.threeBetIP : sz.threeBetOOP;
      to = sit.lastRaiseTo * mult + sit.lastRaiseTo * sit.callers.length;
      break;
    }
    case 'vs_iso': to = sit.lastRaiseTo * 3; break;
    case 'vs3': case 'cold3': to = sit.lastRaiseTo * sz.fourBet; break;
    default: to = maxTo;
  }
  to = Math.round(to);
  if (to > maxTo * 0.4 && sit.family !== 'rfi' && sit.family !== 'limpers') to = maxTo; // commit: just jam
  return Math.min(Math.max(to, sit.lastRaiseTo + Math.max(bb, sit.lastRaiseTo - sit.prevRaiseTo)), maxTo);
}

// ---------------------------------------------------------------------------------------------
export function botPreflopDecision(game, seatIdx, rng = Math.random) {
  const seat = game.seats[seatIdx];
  const sit = preflopSituation(game, seatIdx);
  const { chart } = chartFor(game, seatIdx, sit);
  const p = classProbs(chart, classOf(seat.hole[0], seat.hole[1]), sit);
  const L = game.legal(seatIdx);
  let r = rng();
  if (r < p.raise && L.canRaise) return { type: 'raise', to: standardRaiseTo(game, seatIdx, sit, seat.type), sit };
  r -= p.raise;
  if (r < p.call || L.canCheck) return { type: L.toCall > 0 ? 'call' : 'check', sit };
  return { type: 'fold', sit };
}

// Bayesian range update after a preflop action. range: Float64Array(1326) (modified in place)
export function updateRangePreflop(range, game, seatIdx, sit, category) {
  const { chart } = chartFor(game, seatIdx, sit);
  const pc = new Float32Array(169);
  for (let id = 0; id < 169; id++) {
    const p = classProbs(chart, id, sit);
    pc[id] = category === 'raise' ? p.raise : category === 'fold' ? p.fold : p.call;
  }
  let before = 0, after = 0;
  for (let k = 0; k < NUM_COMBOS; k++) before += range[k];
  const next = new Float64Array(NUM_COMBOS);
  for (let k = 0; k < NUM_COMBOS; k++) { next[k] = range[k] * pc[COMBO_CLASS[k]]; after += next[k]; }
  if (after < before * 0.002) {
    // Off-model action (e.g. a hero limp the baseline never makes): keep a softened range instead of an empty one
    for (let k = 0; k < NUM_COMBOS; k++) next[k] = range[k] * (0.25 + 0.75 * pc[COMBO_CLASS[k]]);
  }
  for (let k = 0; k < NUM_COMBOS; k++) range[k] = next[k];
}

export function actionCategory(a) {
  if (a.type === 'raise' || a.type === 'bet') return 'raise';
  if (a.type === 'fold') return 'fold';
  return 'call';
}

// ---------------------------------------------------------------------------------------------
// Grading
export const RATINGS = {
  best: { label: 'Best', points: 100, icon: '★', cls: 'r-best' },
  good: { label: 'Good', points: 85, icon: '✓', cls: 'r-good' },
  inaccuracy: { label: 'Inaccuracy', points: 55, icon: '?!', cls: 'r-inacc' },
  mistake: { label: 'Mistake', points: 25, icon: '?', cls: 'r-mistake' },
  blunder: { label: 'Blunder', points: 0, icon: '??', cls: 'r-blunder' },
};
const ORDER = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
export const worseOf = (a, b) => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b);

const ACT_WORD = { raise: 'Raise', call: 'Call', fold: 'Fold' };

export function gradePreflop(chart, classId, sit, heroCat, heroTo, stdTo, family) {
  const f = classProbs(chart, classId, sit);
  const cats = ['raise', 'call', 'fold'].filter((c) => !(c === 'fold' && sit.canCheck));
  let best = cats[0];
  for (const c of cats) if (f[c] > f[best] + 1e-9) best = c;
  const fh = f[heroCat] || 0;
  let rating;
  if (fh >= f[best] - 1e-9) { rating = 'best'; best = heroCat; }
  else if (fh >= 0.25) rating = 'good';
  else if (fh > 0.02) rating = 'inaccuracy';
  else {
    // distance in the 13x13 grid to the nearest hand where this action is a real option
    const d = gridDistance(classId, (id) => (classProbs(chart, id, sit)[heroCat] || 0) >= 0.25);
    if (heroCat === 'call' && family === 'rfi') {
      rating = f.raise >= 0.5 ? 'inaccuracy' : gridDistance(classId, (id) => chart.raise[id] >= 0.25) <= 1 ? 'inaccuracy' : 'mistake';
    } else rating = d <= 1 ? 'inaccuracy' : d === 2 ? 'mistake' : 'blunder';
    // a cheap wrong call (≤ 2.5bb, e.g. big blind defense) can't cost much: cap at Mistake
    if (heroCat === 'call' && rating === 'blunder' && sit.toCall <= 5) rating = 'mistake';
    if (heroCat === 'fold' && f.raise >= 0.9 && isPremium(classId)) rating = 'blunder';
  }
  // sizing check
  let sizeNote = null;
  if (heroCat === 'raise' && stdTo > 0 && heroTo > 0) {
    const ratio = heroTo / stdTo;
    if (ratio < 0.6 || ratio > 2.2) {
      const isJam = heroTo >= sit.stack - 0.5;
      sizeNote = isJam && family !== 'vs4' && family !== 'vs5'
        ? 'Shoving 100bb here is a big overbet: it only gets called by hands that beat you. A normal raise size wins the same when they fold and keeps you in control.'
        : `Your size (${(heroTo / 2).toFixed(1)}bb) is far from the standard ~${(stdTo / 2).toFixed(1)}bb.`;
      rating = worseOf(rating, ratio > 3 ? 'inaccuracy' : 'good');
    } else if (ratio < 0.8 || ratio > 1.5) {
      sizeNote = `Standard sizing here is about ${(stdTo / 2).toFixed(1)}bb ($${stdTo}); yours was ${(heroTo / 2).toFixed(1)}bb. Fine, but stay consistent.`;
    }
  }
  return { rating, best, freqs: f, sizeNote };
}

function isPremium(id) { const n = CLASS_NAME[id]; return ['AA', 'KK', 'QQ', 'AKs', 'AKo', 'JJ'].includes(n); }

// ---------------------------------------------------------------------------------------------
// Hand-type teaching notes
export function handTypeNote(id) {
  const k = CLASS_KIND[id], hi = CLASS_HI[id], lo = CLASS_LO[id];
  const n = CLASS_NAME[id];
  if (k === 'pair') {
    if (hi >= 10) return `${n} is a premium pair — play it fast for value.`;
    if (hi >= 6) return `${n} is a solid pair: strong preflop, but vulnerable to overcards on the flop.`;
    return `${n} mostly wins by flopping a set (about 1 time in 8.5). Small pairs need cheap prices or deep stacks to pay off.`;
  }
  if (hi === 12) {
    if (lo >= 10) return `${n} is a big ace: strong high-card value that dominates weaker aces.`;
    if (k === 'suited') return lo <= 3
      ? `${n} (a suited wheel ace) has nut-flush and straight potential and blocks AA/AK — a great 3-bet bluff candidate.`
      : `${n} has nut-flush potential, but top pair with a weak kicker can be trouble.`;
    return lo >= 8 ? `${n} makes top pair often but is dominated by AJ+/AQ+ in tight spots.` : `${n} is a weak offsuit ace — often dominated; mainly a late-position or blind-defense hand.`;
  }
  if (hi >= 9 && lo >= 8) {
    return k === 'suited' ? `${n} is a suited broadway hand: plays great (straights, flushes, strong top pairs).`
      : `${n} is an offsuit broadway: it makes top pair but gets dominated by better kickers — tighten up from early seats.`;
  }
  if (k === 'suited' && hi - lo <= 2 && hi <= 9) return `${n} is a suited connector/gapper: it rarely makes top pair but flops straights and flushes — best in position, in late seats or multiway pots.`;
  if (k === 'suited') return `${n} is suited but has a weak kicker — playable as a late-position steal or BB defense, not from early seats.`;
  if (hi - lo <= 1 && lo >= 4) return `${n} is an offsuit connector: low playability, mostly a button/blind hand.`;
  return `${n} is weak — unsuited, unconnected and low. Fold it unless the price is tiny.`;
}

// ---------------------------------------------------------------------------------------------
export function chartSummary(chart) {
  const p = chartPercents(chart);
  return { ...p, raiseText: rangeToText(chart.raise, 0.5), callText: rangeToText(chart.call, 0.5) };
}

export { classLongName };
