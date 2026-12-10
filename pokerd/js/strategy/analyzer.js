// Decision analysis: grades the hero's decision and explains it.
// Preflop: chart-based. Postflop: EV model = equity vs villain's tracked range + villain response policy
// (fold equity, calls, raises) + equity-realization factors for future streets.
import { NUM_COMBOS, COMBO_A, COMBO_B, deadMask, classOf, CLASS_NAME, cardPretty, sortHole } from '../engine/cards.js';
import { boardStrength, heroVsCombos, equityVsRanges, RangeSampler, rangeVsRange } from '../engine/equity.js';
import { handClass, boardTexture } from '../engine/handinfo.js';
import { evaluate } from '../engine/evaluator.js';
import { removeDead } from '../engine/ranges.js';
import { makeRng, hashString } from '../engine/rng.js';
import { PROFILES } from './profiles.js';
import { CHARTS } from './charts.js';
import {
  preflopSituation, baselineChartKey, gradePreflop, standardRaiseTo, handTypeNote, chartSummary, RATINGS, POS_LONG, actionCategory,
} from './preflop.js';
import { quantiles, facingBetProbs, noBetProbs, betSizeFrac, previousAggressor, noBetSituation } from './postflop.js';

const rangePct = (r) => { let t = 0; for (let k = 0; k < NUM_COMBOS; k++) t += r[k]; return (100 * t) / NUM_COMBOS; };
const fmt$ = (x) => (x < 0 ? '−$' : '$') + Math.abs(x).toFixed(Math.abs(x) < 10 && Math.round(x) !== x ? 1 : 0);
const pct = (x) => (100 * x).toFixed(0) + '%';
const bbStr = (x, bb) => (x / bb).toFixed(1) + 'bb';
export const RATING_ORDER = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];

// ============================================================================================
// PREFLOP
// ============================================================================================
export function analyzePreflop(game, heroIdx, action, ranges) {
  const hero = game.seats[heroIdx];
  const sit = preflopSituation(game, heroIdx);
  const ck = baselineChartKey(sit, game);
  const chart = CHARTS[ck.key];
  const cls = classOf(hero.hole[0], hero.hole[1]);
  const heroCat = actionCategory(action);
  const stdTo = standardRaiseTo(game, heroIdx, sit, 'reg');
  const g = gradePreflop(chart, cls, sit, heroCat, action.to || 0, stdTo, sit.family);
  const bb = game.bbAmt;
  const handName = CLASS_NAME[cls];
  const hole = sortHole(hero.hole).map(cardPretty).join(' ');
  const summary = chartSummary(chart);
  const L = game.legal(heroIdx);
  const potNow = game.pot();

  // Numbers: price + equity vs the aggressor's (or limpers') tracked range
  const numbers = [];
  let eqVs = null, req = null;
  const aggressor = sit.lastRaiser >= 0 ? sit.lastRaiser : -1;
  if (L.toCall > 0 && aggressor >= 0) {
    req = L.toCall / (potNow + L.toCall);
    const dead = deadMask(hero.hole);
    const r = removeDead(ranges[aggressor], dead);
    eqVs = equityVsRanges(hero.hole, [], [r], 2500, hashString('pf' + hero.hole.join()));
    numbers.push({ label: 'To call', value: `${fmt$(L.toCall)} (${bbStr(L.toCall, bb)})` });
    numbers.push({ label: 'Pot odds: equity needed', value: pct(req) });
    numbers.push({ label: `Your equity vs ${game.seats[aggressor].pos}'s range`, value: pct(eqVs) });
  }
  numbers.push({ label: 'Chart for this spot', value: `${summary.play.toFixed(0)}% of hands play` + (summary.raise > 0.5 && summary.call > 0.5 ? ` (${summary.raise.toFixed(0)}% raise)` : '') });

  const freqStr = (c) => (g.freqs[c] >= 0.995 ? 'always' : g.freqs[c] <= 0.005 ? 'never' : pct(g.freqs[c]));
  const actWord = { raise: raiseWord(sit), call: callWord(sit), fold: 'Fold' };
  const lines = [];
  const tips = [];
  const n = game.seats.filter((s) => s.order > hero.order && !s.folded).length;
  const opener = sit.opener >= 0 ? game.seats[sit.opener] : null;

  // ---------- situation-specific narrative ----------
  let title;
  switch (sit.family) {
    case 'rfi': {
      title = `Folded to you in the ${POS_LONG[sit.pos]}`;
      lines.push(`${n} player${n === 1 ? '' : 's'} left to act behind you. The ${sit.pos} opening range is about <b>${summary.raise.toFixed(0)}%</b> of hands.`);
      lines.push(rfiVerdict(handName, sit.pos, g.freqs.raise));
      tips.push(rfiPositionTip(sit.pos));
      if (heroCat === 'call') tips.push('<b>Don\'t open-limp.</b> Raising can win the blinds right away, builds a pot with your good hands and gives you the initiative. If a hand is worth playing first in, it\'s worth a raise.');
      tips.push(`Sizing: open to 2.5–3bb. At live $1/$2, ${fmt$(6)}–${fmt$(10)} is standard; bigger is OK when the players behind call too much.`);
      break;
    }
    case 'limpers': {
      const k = sit.limpers.length;
      title = sit.pos === 'BB' ? `${k} limper${k > 1 ? 's' : ''} — you're in the Big Blind` : `${k} limper${k > 1 ? 's' : ''} to you in the ${POS_LONG[sit.pos]}`;
      if (sit.pos === 'BB') {
        lines.push('You can see a flop for free. Raise only hands that are clearly ahead of the limpers — you\'ll be out of position the whole hand.');
      } else if (sit.pos === 'SB') {
        lines.push(`Completing costs only ${fmt$(L.toCall)} into a pot of ${fmt$(potNow)} — a great price. Complete wide; raise your premiums big.`);
      } else {
        lines.push('Limpers usually hold wide, weak ranges (they would have raised their good hands). <b>Isolate</b> with hands that are ahead of those ranges; <b>over-limp</b> hands that want a cheap multiway flop; fold the rest.');
      }
      lines.push(`Chart: raise ${freqStr('raise')}, ${sit.pos === 'BB' ? 'check' : 'call'} ${freqStr('call')}${sit.pos === 'BB' ? '' : `, fold ${freqStr('fold')}`} with ${handName}.`);
      tips.push(`Iso-raise size: about ${fmt$(stdTo)} (${bbStr(stdTo, bb)}): 4bb + 1bb per limper, a bit more out of position. Too small and you'll get several callers.`);
      tips.push('Over-limp small pairs and suited connectors: they want many players and cheap flops (implied odds). Offsuit hands like KTo/QJo hate multiway pots — fold or raise them, don\'t limp.');
      break;
    }
    case 'bb_vs_sblimp': {
      title = 'The Small Blind limps — you\'re in the Big Blind';
      lines.push('You have position on the SB for the rest of the hand. Raise your strong and good-playing hands for value, check the rest (never fold — it\'s free).');
      lines.push(`Chart: raise ${freqStr('raise')} with ${handName}.`);
      break;
    }
    case 'vs_open': {
      const t = PROFILES[opener.type];
      title = sit.pos === 'BB' ? `Big Blind vs a ${opener.pos} open` : `Facing a ${opener.pos} open in the ${POS_LONG[sit.pos]}`;
      lines.push(`${opener.name} (${t.emoji} ${t.short}) opened to ${fmt$(sit.lastRaiseTo)} (${bbStr(sit.lastRaiseTo, bb)}) from the ${opener.pos}.` + (sit.pos !== 'BB' ? ` ${n} player${n === 1 ? '' : 's'} still to act behind you.` : ''));
      if (sit.pos === 'BB') {
        lines.push(`You already have 1bb in, so you're getting a discount: you need ${pct(req)} equity, and ${handName} has <b>${pct(eqVs)}</b> against their range. Out of position you won't realize all of it, so you need some margin — but the BB still defends wider than any other seat.`);
        tips.push('3-bet for value with your best hands, and use suited wheel aces (A5s–A2s) as bluffs: they block AA/AK and can make straights and nut flushes.');
        tips.push('If the open is large (live opens of 5bb+), tighten up: your price is worse.');
      } else if (sit.pos === 'SB') {
        lines.push('From the small blind, mostly <b>3-bet or fold</b>. Flatting invites the BB to squeeze and you play the rest of the hand out of position.');
        tips.push(`3-bet to about ${fmt$(stdTo)} (~4x out of position).`);
      } else {
        lines.push(`Their opening range here is about ${rangePct(ranges[sit.opener]).toFixed(0)}% of hands${opener.type !== 'reg' ? ` (a ${PROFILES[opener.type].short}'s range, not the standard chart)` : ''}. Your equity vs that range: <b>${pct(eqVs)}</b>.`);
        tips.push('The #1 live leak: calling raises with dominated offsuit hands (KJo, QJo, ATo). When you both hit top pair, they often have the better kicker.');
        tips.push(`Prefer 3-bet or fold with strong hands; call with hands that play well in position (pairs, suited broadways). 3-bet to about ${fmt$(stdTo)} (~3x in position).`);
      }
      lines.push(`Chart: 3-bet ${freqStr('raise')}, call ${freqStr('call')}, fold ${freqStr('fold')} with ${handName}.`);
      break;
    }
    case 'squeeze': {
      const k = sit.callers.length;
      title = `Open + ${k} caller${k > 1 ? 's' : ''} — you're in the ${POS_LONG[sit.pos]}`;
      lines.push(`${opener.name} opened to ${fmt$(sit.lastRaiseTo)} and ${k} player${k > 1 ? 's' : ''} called. The callers' ranges are capped (they would usually 3-bet their best hands), so the opener is the main threat.`);
      lines.push(`Chart: squeeze ${freqStr('raise')}, call ${freqStr('call')}, fold ${freqStr('fold')} with ${handName}.`);
      tips.push(`Squeeze big: ~4x the open + 1x per caller (≈${fmt$(stdTo)}). A small 3-bet gives everyone great odds to call.`);
      tips.push('Calling is best with hands that love multiway pots: pairs (set mining) and suited connectors/aces — especially in position.');
      if (req !== null) numbers.push({ label: 'Players in the pot', value: String(1 + k) });
      break;
    }
    case 'vs_iso': {
      title = 'You limped and got raised';
      lines.push(`${game.seats[sit.lastRaiser].name} raised to ${fmt$(sit.lastRaiseTo)}. Continue with hands that flop well; re-raise premiums.`);
      tips.push('Open-limping creates exactly this awkward spot. Raising first in avoids it.');
      break;
    }
    case 'vs3': {
      const tb = game.seats[sit.lastRaiser];
      const t = PROFILES[tb.type];
      title = `Your ${sit.pos} open got 3-bet`;
      lines.push(`${tb.name} (${t.emoji} ${t.short}) re-raised to ${fmt$(sit.lastRaiseTo)} from the ${tb.pos}. You need ${pct(req)} equity to call; ${handName} has <b>${pct(eqVs)}</b> vs their 3-bet range.`);
      lines.push(`Chart: 4-bet ${freqStr('raise')}, call ${freqStr('call')}, fold ${freqStr('fold')}.`);
      tips.push('Continue with roughly the top third to half of your opening range. Folding the bottom of your range to a 3-bet is normal — don\'t "protect" every open.');
      tips.push('At live low stakes, 3-bets are value-heavy (QQ+/AK). Hands like AJo, KQo and small pairs are often in bad shape.');
      break;
    }
    case 'cold3': title = 'An open and a 3-bet in front of you'; lines.push('Two players have shown strength. Continue only with premiums.'); break;
    case 'vs4': title = 'Your 3-bet got 4-bet'; lines.push('A 4-bet at live stakes is very strong — mostly QQ+/AK. Shove or call with the top, fold the rest.'); break;
    default: title = 'A huge preflop pot'; lines.push('With this much action, only the very best hands continue.');
  }
  for (const note of ck.notes) tips.unshift('🎯 ' + note);
  tips.push(handTypeNote(cls));
  if (g.sizeNote) tips.unshift('📏 ' + g.sizeNote);

  const bestAction = actWord[g.best];
  const heroWord = actWord[heroCat];
  const rating = g.rating;
  const mixed = g.freqs[g.best] < 0.75 && (g.freqs.raise > 0.2 ? 1 : 0) + (g.freqs.call > 0.2 ? 1 : 0) + (g.freqs.fold > 0.2 ? 1 : 0) >= 2;
  const verdict = rating === 'best' ? (mixed ? `${heroWord} — a fine choice in a mixed spot.` : `${heroWord} is right.`)
    : rating === 'good' ? `${heroWord} is acceptable (mixed strategy); ${bestAction.toLowerCase()} is slightly more common.`
      : `${bestAction} is better here.`;

  return {
    street: 0, family: preflopModule(sit), subKey: sit.family + ':' + sit.pos, title, hole, handName,
    rating, points: RATINGS[rating].points, verdict, best: bestAction, chosen: heroWord + (heroCat === 'raise' && action.to ? ` to ${fmt$(action.to)}` : ''),
    freqs: g.freqs, chartKey: ck.key, cls, lines, tips, numbers, evLossBB: null, actWord,
  };
}

function raiseWord(sit) {
  return { rfi: 'Raise', limpers: 'Raise', bb_vs_sblimp: 'Raise', vs_open: '3-bet', squeeze: 'Squeeze', vs_iso: 'Re-raise', vs3: '4-bet', cold3: '4-bet', vs4: '5-bet jam' }[sit.family] || 'Raise';
}
function callWord(sit) {
  if (sit.canCheck) return 'Check';
  if (sit.family === 'rfi') return 'Limp';
  if (sit.family === 'limpers') return sit.pos === 'SB' ? 'Complete' : 'Over-limp';
  return 'Call';
}
export function preflopModule(sit) {
  switch (sit.family) {
    case 'rfi': return sit.pos === 'SB' ? 'bvb' : 'rfi';
    case 'limpers': case 'vs_iso': return 'limpers';
    case 'bb_vs_sblimp': return 'bvb';
    case 'vs_open': return sit.pos === 'BB' ? 'bb_defense' : 'vs_open';
    case 'squeeze': return 'squeeze';
    case 'vs3': return 'vs_3bet';
    default: return 'vs_4bet';
  }
}

function rfiVerdict(hand, pos, r) {
  if (r >= 0.75) return `<b>${hand}</b> is a standard open from the ${pos}.`;
  if (r >= 0.25) return `<b>${hand}</b> is a borderline hand from the ${pos} — opening and folding are both fine.`;
  if (r > 0) return `<b>${hand}</b> is just outside the core ${pos} range: folding is standard, an occasional open is OK.`;
  return `<b>${hand}</b> is too weak to open from the ${pos}.`;
}
function rfiPositionTip(pos) {
  if (['UTG', 'UTG+1', 'UTG+2'].includes(pos)) return 'Early position: with many players behind, someone often wakes up with a strong hand, and you\'ll play most pots out of position. Open strong pairs, big aces and the best suited broadways; fold offsuit hands like KJo/QJo that get dominated.';
  if (pos === 'LJ' || pos === 'HJ') return 'Middle position: widen a little — all suited aces, more suited connectors, KJo/QJo — but still respect the players behind.';
  if (pos === 'CO') return 'Cutoff: only three players behind and you\'ll usually have position. Open about a third of hands, including weaker suited kings, suited connectors and offsuit broadways.';
  if (pos === 'BTN') return 'Button: you\'re guaranteed position after the flop and only the blinds can stop you. Open almost half your hands — any pair, any suited ace or king, most suited hands, and decent offsuit cards.';
  return 'Small blind: only the BB is left, but you\'ll be out of position. Raise a wide range (~40%) and fold the junk. Completing (limping) as a habit makes the BB\'s life easy.';
}

// ============================================================================================
// POSTFLOP
// ============================================================================================
export function realization(group, ip, street, prof, multiway) {
  if (street >= 3) return 1;
  let R = ip ? 0.95 : 0.85;
  R += { monster: 0.12, strong: 0.05, 'medium+draw': 0.05, medium: -0.06, draw: 0.04, weak: -0.15, weakdraw: -0.2, air: -0.3 }[group] || 0;
  const payoff = prof ? prof.post.payoff : 0.08;
  if (group === 'draw' || group === 'medium+draw' || group === 'weakdraw') R += payoff;
  if (group === 'monster') R += payoff * 0.5;
  if (multiway && group !== 'monster') R -= 0.06;
  if (street === 2) R = 1 - (1 - R) * 0.6;
  return Math.max(0.45, Math.min(1.25, R));
}

export function postflopModule(game, heroIdx) {
  if (game.active().length > 2) return 'multiway';
  if (game.street === 2) return 'turn';
  if (game.street === 3) return 'river';
  const agg = previousAggressor(game);
  const L = game.legal(heroIdx);
  if (agg === heroIdx) return L.toCall > 0 ? 'flop_cbet' : 'flop_cbet';
  return 'flop_defend';
}

function rangeComposition(w, board) {
  const g = { strong: 0, medium: 0, draw: 0, weak: 0, air: 0 };
  let tot = 0;
  for (let k = 0; k < NUM_COMBOS; k++) {
    const x = w[k];
    if (x <= 1e-6) continue;
    const hc = handClass([COMBO_A[k], COMBO_B[k]], board).group;
    const b = hc === 'monster' || hc === 'strong' ? 'strong' : hc === 'medium' || hc === 'medium+draw' ? 'medium' : hc === 'draw' ? 'draw' : hc === 'weak' ? 'weak' : 'air';
    g[b] += x; tot += x;
  }
  for (const k of Object.keys(g)) g[k] = tot ? g[k] / tot : 0;
  return g;
}

// sizes as fraction of pot for bets; raise sizes as multiples of the bet faced
const BET_FRACS = [0.33, 0.5, 0.75, 1.0];
const RAISE_MULTS = [2.5, 3.5];

export function analyzePostflop(game, heroIdx, action, ranges) {
  const hero = game.seats[heroIdx];
  const board = game.board;
  const street = game.street;
  const bb = game.bbAmt;
  const bs = boardStrength(board);
  const tex = boardTexture(board);
  const dead = deadMask(hero.hole.concat(board));
  const villains = game.active().filter((s) => s.idx !== heroIdx).map((s) => {
    const pub = ranges[s.idx];
    const w = removeDead(pub, dead);
    for (let k = 0; k < NUM_COMBOS; k++) if (Number.isNaN(bs.s[k])) w[k] = 0;
    return { seat: s, prof: PROFILES[s.type] || PROFILES.reg, pub, w, q: quantiles(pub, bs.s) };
  });
  const L = game.legal(heroIdx);
  const potNow = game.pot();
  const ip = game.isLastToAct(heroIdx);
  const hc = handClass(hero.hole, board);
  const multiway = villains.length > 1;
  const R = realization(hc.group, ip, street, villains[0].prof, multiway);
  const seed = hashString(hero.hole.join() + '|' + board.join() + '|' + potNow);

  // when a bet/raise gets called, a medium or weak hand plays a bigger pot and realizes less of its equity
  const Rb = ['medium', 'weak', 'air', 'weakdraw'].includes(hc.group) && street < 3 ? Math.max(0.4, R - 0.08) : R;
  const res = villains.length === 1
    ? evHeadsUp(game, hero, villains[0], L, potNow, R, Rb, ip, bs, tex, seed)
    : evMultiway(game, hero, villains, L, potNow, R, Rb, bs, tex, seed);

  // the hero's actual action, evaluated exactly
  const chosen = evalChosen(res, action, L, game, hero);
  const opts = res.options;
  let best = opts[0];
  for (const o of opts) if (o.ev > best.ev) best = o;
  const loss = Math.max(0, best.ev - chosen.ev);
  const lossPot = loss / potNow;
  const sameKind = chosen.kind === best.kind;
  let rating;
  if (chosen.key === best.key || loss <= 0.012 * potNow) rating = 'best';
  else if (lossPot <= 0.05 || loss <= 0.25 * bb) rating = 'good';
  else if (lossPot <= 0.13 || loss <= 0.6 * bb) rating = 'inaccuracy';
  else if (lossPot <= 0.3) rating = 'mistake';
  else rating = 'blunder';
  const isShove = (o) => o.amount && o.amount >= hero.stack + hero.bet - 0.5;
  if (sameKind && rating !== 'best' && RATING_ORDER.indexOf(rating) > 2 && !isShove(chosen) && !isShove(best)) rating = 'inaccuracy'; // right action, wrong size

  // explanation
  const v0 = villains[0];
  const comp = rangeComposition(v0.w, board);
  const eq = res.eq;
  const numbers = [];
  numbers.push({ label: 'Pot', value: `${fmt$(potNow)} (${bbStr(potNow, bb)})` });
  numbers.push({ label: multiway ? 'Your equity vs all ranges' : `Your equity vs ${v0.seat.name}'s range`, value: pct(eq) });
  if (L.toCall > 0) {
    const req = L.toCall / (potNow + L.toCall);
    numbers.push({ label: 'Pot odds: equity needed', value: pct(req) });
  }
  numbers.push({ label: 'Equity realization (est.)', value: street === 3 ? 'n/a (river)' : `${(R * 100).toFixed(0)}% (${ip ? 'in' : 'out of'} position)` });
  if (hc.draw && hc.draw.outs && (hc.draw.strength >= 1)) numbers.push({ label: 'Outs (approx.)', value: `${hc.draw.outs} → ~${Math.min(100, hc.draw.outs * 2)}% next card, ~${Math.min(100, street === 1 ? hc.draw.outs * 4 - Math.max(0, hc.draw.outs - 8) : hc.draw.outs * 2)}% by the river` });

  const lines = [];
  const tips = [];
  const streetName = ['Preflop', 'Flop', 'Turn', 'River'][street];
  const boardStr = board.map(cardPretty).join(' ');
  const facingText = L.toCall > 0 ? facingDescription(game, heroIdx) : (ip ? 'Checked to you.' : 'You are first to act.');
  lines.push(`${streetName} <span class="cards-inline">${boardStr}</span> — <i>${tex.name.toLowerCase()}</i>, ${tex.suitWord}. ${facingText}`);
  lines.push(`You have <b>${sortHole(hero.hole).map(cardPretty).join(' ')}</b>: ${hc.label.toLowerCase()}.`);
  lines.push(`${multiway ? `${v0.seat.name}'s` : 'Their'} range now: ${compText(comp)}.`);
  for (const o of opts) {
    if (o.why) o.whyText = o.why;
  }
  const familyKey = postflopModule(game, heroIdx);
  // range advantage: the core idea behind c-betting
  if (street === 1 && !multiway && previousAggressor(game) === heroIdx && L.toCall === 0) {
    const ra = rangeVsRange(ranges[heroIdx], v0.pub, board, 1600, seed & 0xffff);
    const hcomp = rangeComposition(ranges[heroIdx], board);
    numbers.push({ label: 'Range vs range equity', value: `you ${pct(ra)} · them ${pct(1 - ra)}` });
    numbers.push({ label: 'Strong hands in each range', value: `you ${pct(hcomp.strong)} · them ${pct(comp.strong)}` });
    lines.push(ra >= 0.56 || hcomp.strong > comp.strong * 1.5
      ? '<b>Range advantage: you.</b> Your preflop-raising range hits this board better than their calling range, so you can bet often (and small).'
      : ra <= 0.5
        ? '<b>Range advantage: them.</b> This board connects with their calling range — check more often and bet mainly your strong hands and good draws.'
        : 'Ranges are fairly close on this board: bet your good hands and best draws, check more of the middle.');
  }
  tips.push(...postflopTips(familyKey, game, heroIdx, hc, tex, v0, L, potNow, best, comp, multiway));

  const verdict = rating === 'best' ? `${chosen.label} is the best play here.`
    : rating === 'good' ? `${chosen.label} is close to best (${best.label} is slightly better).`
      : `${best.label} is better: your choice costs about ${fmt$(loss)} (${bbStr(loss, bb)}).`;

  return {
    street, family: familyKey, subKey: familyKey + ':' + hc.group, title: `${streetName}: ${heroSituationTitle(game, heroIdx, familyKey)}`,
    hole: sortHole(hero.hole).map(cardPretty).join(' '), rating, points: RATINGS[rating].points, verdict,
    best: best.label, chosen: chosen.label, options: opts.map((o) => ({ label: o.label, ev: o.ev, key: o.key, kind: o.kind, amount: o.amount || 0, detail: o.detail || '', fold: o.fold })),
    chosenKey: chosen.key, bestKey: best.key, chosenKind: chosen.kind, bestKind: best.kind,
    chosenEV: chosen.ev, bestEV: best.ev, evLoss: loss, evLossBB: loss / bb, lines, tips, numbers, eq, comp, handLabel: hc.label, group: hc.group, texture: tex.name,
  };
}

function compText(c) {
  const parts = [];
  if (c.strong > 0.005) parts.push(`<b>${pct(c.strong)}</b> strong`);
  if (c.medium > 0.005) parts.push(`${pct(c.medium)} medium pairs`);
  if (c.draw > 0.005) parts.push(`${pct(c.draw)} draws`);
  if (c.weak > 0.005) parts.push(`${pct(c.weak)} weak pairs`);
  if (c.air > 0.005) parts.push(`${pct(c.air)} air`);
  return parts.join(' · ');
}

function facingDescription(game, heroIdx) {
  const last = [...game.streetActions()].reverse().find((e) => e.action === 'bet' || e.action === 'raise');
  if (!last) return '';
  const s = game.seats[last.seat];
  const p = PROFILES[s.type];
  const potBefore = last.potBefore;
  const frac = last.amount / Math.max(1, potBefore);
  return `${s.name} (${p ? p.emoji + ' ' + p.short : 'Hero'}) ${last.action === 'raise' ? 'raises' : 'bets'} ${fmt$(last.to)} (${(frac * 100).toFixed(0)}% pot).`;
}

function heroSituationTitle(game, heroIdx, fam) {
  const L = game.legal(heroIdx);
  if (fam === 'multiway') return `multiway pot (${game.active().length} players)`;
  if (L.toCall > 0) return game.streetActions().some((e) => e.seat === heroIdx && (e.action === 'bet' || e.action === 'raise')) ? 'facing a raise' : 'facing a bet';
  if (previousAggressor(game) === heroIdx) return game.street === 1 ? 'c-bet or check?' : 'keep betting or check?';
  return game.isLastToAct(heroIdx) ? 'checked to you' : 'first to act';
}

// ---- EV: heads-up (exact sums over villain combos) ---------------------------------------------
function evHeadsUp(game, hero, v, L, potNow, R, Rb, ip, bs, tex, seed) {
  const street = game.street, board = game.board, bb = game.bbAmt;
  const e = heroVsCombos(hero.hole, board, seed, 72);
  const w = v.w, vs = v.seat, prof = v.prof;
  let W = 0, EW = 0;
  for (let k = 0; k < NUM_COMBOS; k++) { if (w[k] > 0 && !Number.isNaN(e[k])) { W += w[k]; EW += w[k] * e[k]; } else w[k] = 0; }
  if (W <= 0) W = 1e-9;
  const eq = EW / W;
  const heroTotal = hero.bet + hero.stack;
  const villTotal = vs.bet + vs.stack;
  const effTotal = Math.min(heroTotal, villTotal);
  const options = [];
  const Rai = 1;

  // villain response to a bet/raise making them call `vToCall` into a pot of `potAfter`
  const respond = (potAfter, vToCall) => {
    const mdf = (potAfter - vToCall) / potAfter;
    let F = 0, C = 0, EC = 0, Rr = 0, ER = 0;
    for (let k = 0; k < NUM_COMBOS; k++) {
      const x = w[k];
      if (x <= 0) continue;
      const p = facingBetProbs(prof, street, bs.s[k], bs.draw[k], v.q[k], mdf, 1);
      F += x * p.fold; C += x * p.call; EC += x * p.call * e[k]; Rr += x * p.raise; ER += x * p.raise * e[k];
    }
    return { F, C, EC, Rr, ER };
  };

  if (L.toCall === 0) {
    // CHECK
    const villainToAct = !game.streetActions().some((x) => x.seat === vs.idx) && !vs.allIn;
    if (villainToAct) {
      const sit = previousAggressor(game) === vs.idx ? 'cbet' : 'stab';
      let vb = Math.round(potNow * betSizeFrac(prof, street, tex.wet, sit));
      vb = Math.max(bb, Math.min(vb, effTotal - hero.bet));
      let Wb = 0, EWb = 0, EWk = 0;
      for (let k = 0; k < NUM_COMBOS; k++) {
        const x = w[k]; if (x <= 0) continue;
        const p = noBetProbs(prof, street, bs.s[k], bs.draw[k], v.q[k], sit, tex.wet);
        Wb += x * p.bet; EWb += x * p.bet * e[k]; EWk += x * p.check * e[k];
      }
      const allInCall = vb >= hero.stack;
      const callEV = Wb > 0 ? (allInCall ? 1 : R) * (EWb / Wb) * (potNow + 2 * vb) - vb : 0;
      const ev = (R * EWk * potNow + Wb * Math.max(0, callEV)) / W;
      options.push({
        key: 'check', kind: 'check', label: 'Check', ev,
        detail: `They bet ~${pct(Wb / W)} of the time when you check (~${fmt$(vb)}); you'd then ${callEV > 0 ? 'call' : 'fold'} (${pct(Wb > 0 ? EWb / Wb : 0)} equity vs that betting range).`,
      });
    } else {
      options.push({ key: 'check', kind: 'check', label: 'Check', ev: R * eq * potNow, detail: street === 3 ? `Showdown: you win ${pct(eq)} of the time.` : `Take a free card and realize your ${pct(eq)} equity.` });
    }
    // BETS
    const maxBet = effTotal - hero.bet;
    const sizes = [];
    for (const f of BET_FRACS) sizes.push(Math.max(bb, Math.round(potNow * f)));
    if (maxBet <= potNow * 1.6) sizes.push(maxBet); // only list a shove when stacks are short relative to the pot
    const seen = new Set();
    for (let b of sizes) {
      if (b >= maxBet * 0.85) b = maxBet;
      if (b <= 0 || seen.has(b)) continue;
      seen.add(b);
      options.push(evBetHU(b, true));
    }
  } else {
    // FOLD / CALL / RAISE
    options.push({ key: 'fold', kind: 'fold', label: 'Fold', ev: 0, detail: 'Give up the pot; no further risk.' });
    const c = L.toCall;
    const allIn = c >= hero.stack;
    const evCall = (allIn ? 1 : R) * eq * (potNow + c) - c;
    options.push({ key: 'call', kind: 'call', label: `Call ${fmt$(c)}`, ev: evCall, detail: `You need ${pct(c / (potNow + c))}; you have ${pct(eq)} vs their betting range${allIn ? '' : ` (realizing ~${(R * 100).toFixed(0)}% of it)`}.` });
    if (L.canRaise) {
      const seen = new Set();
      const tos = RAISE_MULTS.map((m) => Math.round(game.currentBet * m + (potNow - game.currentBet - hero.bet) * 0.1));
      if (Math.min(effTotal, L.maxTo) - hero.bet <= potNow * 2.2) tos.push(Math.min(effTotal, L.maxTo));
      for (let to of tos) {
        to = Math.max(L.minTo, Math.min(to, effTotal, L.maxTo));
        if (to >= Math.min(effTotal, L.maxTo) * 0.8) to = Math.min(effTotal, L.maxTo);
        if (seen.has(to)) continue;
        seen.add(to);
        options.push(evRaiseHU(to));
      }
    }
  }

  function evBetHU(b, isBet) {
    void isBet;
    const r = respond(potNow + b, b);
    const allIn = b >= hero.stack || b >= vs.stack;
    // villain raise size: ~3x our bet or all-in
    let rTo = Math.round(b * 3 + potNow * 0.25);
    if (rTo - b >= (effTotal - b) * 0.45) rTo = effTotal;
    rTo = Math.min(rTo, effTotal);
    const calledEV = r.C > 0 ? (allIn ? 1 : Rb) * (r.EC / r.C) * (potNow + 2 * b) - b : 0;
    let raiseNode = -b, callRaise = false;
    if (r.Rr > 0 && !allIn) {
      const allInR = rTo >= effTotal;
      const cr = (allInR ? Rai : R) * (r.ER / r.Rr) * (potNow + 2 * rTo) - rTo;
      if (cr > -b) { raiseNode = cr; callRaise = true; }
    }
    const ev = (r.F * potNow + r.C * calledEV + r.Rr * raiseNode) / W;
    const label = b >= effTotal - hero.bet ? `All-in ${fmt$(b)}` : `Bet ${fmt$(b)} (${Math.round((100 * b) / potNow)}%)`;
    const parts = [`Folds ${pct(r.F / W)}`, `calls ${pct(r.C / W)} (you have ${pct(r.C > 0 ? r.EC / r.C : 0)} vs calls)`];
    if (r.Rr / W > 0.01) parts.push(`raises ${pct(r.Rr / W)} (you'd ${callRaise ? 'call' : 'fold'})`);
    return { key: 'bet' + b, kind: 'bet', amount: b, label, ev, detail: parts.join(', ') + '.', fold: r.F / W };
  }

  function evRaiseHU(to) {
    const heroAdd = to - hero.bet;
    const vToCall = Math.min(to, villTotal) - vs.bet;
    const potAfter = potNow + heroAdd;
    const r = respond(potAfter, vToCall);
    const allIn = to >= effTotal;
    const calledEV = r.C > 0 ? (allIn ? 1 : Rb) * (r.EC / r.C) * (potAfter + vToCall) - heroAdd : 0;
    let jamNode = -heroAdd, callJam = false;
    let C = r.C, EC = r.EC;
    if (allIn) { C += r.Rr; EC += r.ER; }
    const calledEV2 = C > 0 ? (allIn ? 1 : Rb) * (EC / C) * (potAfter + vToCall) - heroAdd : 0;
    if (!allIn && r.Rr > 0) {
      const jamTo = effTotal;
      const cj = (r.ER / r.Rr) * (potNow + (jamTo - hero.bet) + (jamTo - vs.bet)) - (jamTo - hero.bet);
      if (cj > -heroAdd) { jamNode = cj; callJam = true; }
    }
    const ev = allIn ? (r.F * potNow + C * calledEV2) / W : (r.F * potNow + r.C * calledEV + r.Rr * jamNode) / W;
    const label = allIn ? `All-in ${fmt$(to)}` : `Raise to ${fmt$(to)}`;
    const parts = [`Folds ${pct(r.F / W)}`, `calls ${pct((allIn ? C : r.C) / W)} (you have ${pct((allIn ? C : r.C) > 0 ? (allIn ? EC / C : r.EC / r.C) : 0)} vs calls)`];
    if (!allIn && r.Rr / W > 0.01) parts.push(`re-raises ${pct(r.Rr / W)} (you'd ${callJam ? 'call' : 'fold'})`);
    return { key: 'raise' + to, kind: 'raise', amount: to, label, ev, detail: parts.join(', ') + '.', fold: r.F / W };
  }

  return { options, eq, evBet: evBetHU, evRaise: evRaiseHU, W };
}

// ---- EV: multiway (Monte Carlo) --------------------------------------------------------------
function evMultiway(game, hero, villains, L, potNow, R, Rb, bs, tex, seed) {
  const street = game.street, board = game.board, bb = game.bbAmt;
  const rng = makeRng(seed);
  const N = 2200;
  const dead = deadMask(hero.hole.concat(board));
  const samplers = villains.map((v) => new RangeSampler(v.w, dead));
  const nV = villains.length;
  const samples = []; // {k: [], hr, vr: []}
  const deck = []; for (let c = 0; c < 52; c++) if (!dead[c]) deck.push(c);
  const used = new Uint8Array(52);
  const b7 = new Int32Array(7);
  for (let it = 0; it < N; it++) {
    used.fill(0);
    const ks = [];
    let ok = true;
    for (let v = 0; v < nV; v++) {
      let k = -1;
      for (let t = 0; t < 15; t++) { const kk = samplers[v].sample(rng); if (kk >= 0 && !used[COMBO_A[kk]] && !used[COMBO_B[kk]]) { k = kk; break; } }
      if (k < 0) { ok = false; break; }
      ks.push(k); used[COMBO_A[k]] = used[COMBO_B[k]] = 1;
    }
    if (!ok) continue;
    const full = board.slice();
    while (full.length < 5) { const c = deck[Math.floor(rng() * deck.length)]; if (!used[c]) { used[c] = 1; full.push(c); } }
    for (let t = 0; t < 5; t++) b7[t] = full[t];
    b7[5] = hero.hole[0]; b7[6] = hero.hole[1];
    const hr = evaluate(b7, 7);
    const vr = ks.map((k) => { b7[5] = COMBO_A[k]; b7[6] = COMBO_B[k]; return evaluate(b7, 7); });
    samples.push({ ks, hr, vr, u: ks.map(() => rng()) });
  }
  const shareVs = (smp, mask) => {
    let ties = 0;
    for (let v = 0; v < nV; v++) {
      if (!(mask & (1 << v))) continue;
      if (smp.vr[v] > smp.hr) return 0;
      if (smp.vr[v] === smp.hr) ties++;
    }
    return 1 / (1 + ties);
  };
  const ALL = (1 << nV) - 1;
  let eqSum = 0;
  for (const s of samples) eqSum += shareVs(s, ALL);
  const NS = Math.max(1, samples.length);
  const eq = eqSum / NS;
  const options = [];
  const heroTotal = hero.bet + hero.stack;
  const strongHero = R >= 1.0; // monsters/strong hands call raises

  const evBetMW = (b, potBase, heroAdd) => {
    // each villain responds to a bet that costs them (b) more; sampled with common random numbers
    let tot = 0, foldAll = 0, raised = 0;
    for (const s of samples) {
      let mask = 0, anyRaise = false;
      for (let v = 0; v < nV; v++) {
        const vv = villains[v];
        const vCall = Math.min(b, vv.seat.stack + vv.seat.bet);
        const mdf = (potBase + heroAdd) / (potBase + heroAdd + vCall);
        const p = facingBetProbs(vv.prof, street, bs.s[s.ks[v]], bs.draw[s.ks[v]], vv.q[s.ks[v]], mdf, nV);
        const u = s.u[v];
        if (u < p.raise) { anyRaise = true; mask |= 1 << v; } else if (u < p.raise + p.call) mask |= 1 << v;
      }
      if (anyRaise) {
        raised++;
        tot += strongHero ? R * shareVs(s, mask) * (potBase + heroAdd * 3) - heroAdd * 2 : -heroAdd;
      } else if (mask === 0) { foldAll++; tot += potBase; } else {
        let callers = 0; for (let v = 0; v < nV; v++) if (mask & (1 << v)) callers++;
        const finalPot = potBase + heroAdd + b * callers;
        tot += Rb * shareVs(s, mask) * finalPot - heroAdd;
      }
    }
    return { ev: tot / NS, fold: foldAll / NS, raise: raised / NS };
  };

  if (L.toCall === 0) {
    options.push({ key: 'check', kind: 'check', label: 'Check', ev: R * eq * potNow, detail: `Multiway: you win ~${pct(eq)} at showdown vs everyone.` });
    const maxBet = heroTotal - hero.bet;
    const seen = new Set();
    for (const f of [0.33, 0.5, 0.75, 1.0, 99]) {
      if (f === 99 && maxBet > potNow * 1.6) continue;
      let b = f === 99 ? maxBet : Math.max(bb, Math.round(potNow * f));
      if (b >= maxBet * 0.85) b = maxBet;
      if (seen.has(b)) continue; seen.add(b);
      const r = evBetMW(b, potNow, b);
      options.push({ key: 'bet' + b, kind: 'bet', amount: b, label: b === maxBet ? `All-in ${fmt$(b)}` : `Bet ${fmt$(b)} (${Math.round((100 * b) / potNow)}%)`, ev: r.ev, fold: r.fold, detail: `Everyone folds ${pct(r.fold)}; someone raises ${pct(r.raise)}.` });
    }
  } else {
    options.push({ key: 'fold', kind: 'fold', label: 'Fold', ev: 0, detail: 'Give up the pot.' });
    const c = L.toCall;
    const allIn = c >= hero.stack;
    options.push({ key: 'call', kind: 'call', label: `Call ${fmt$(c)}`, ev: (allIn ? 1 : R) * eq * (potNow + c) - c, detail: `You need ${pct(c / (potNow + c))}; you have ${pct(eq)} vs all ranges.` });
    if (L.canRaise) {
      const to = Math.min(L.maxTo, Math.max(L.minTo, Math.round(game.currentBet * 3)));
      const heroAdd = to - hero.bet;
      const r = evBetMW(to - game.currentBet, potNow, heroAdd);
      options.push({ key: 'raise' + to, kind: 'raise', amount: to, label: to >= L.maxTo ? `All-in ${fmt$(to)}` : `Raise to ${fmt$(to)}`, ev: r.ev, fold: r.fold, detail: `Everyone folds ${pct(r.fold)}.` });
    }
  }
  return { options, eq, evBet: (b) => { const r = evBetMW(b, potNow, b); return { key: 'bet' + b, kind: 'bet', amount: b, label: `Bet ${fmt$(b)}`, ev: r.ev, detail: '' }; }, evRaise: (to) => { const r = evBetMW(to - game.currentBet, potNow, to - hero.bet); return { key: 'raise' + to, kind: 'raise', amount: to, label: `Raise to ${fmt$(to)}`, ev: r.ev, detail: '' }; } };
}

function evalChosen(res, action, L, game, hero) {
  const t = action.type;
  if (t === 'fold') return res.options.find((o) => o.kind === 'fold') || { key: 'fold', kind: 'fold', label: 'Fold', ev: 0 };
  if (t === 'check') return res.options.find((o) => o.kind === 'check');
  if (t === 'call') return res.options.find((o) => o.kind === 'call') || res.options.find((o) => o.kind === 'check');
  // bet / raise with specific amount
  if (L.toCall === 0) {
    const b = Math.min(action.to - hero.bet, L.maxTo - hero.bet);
    const ex = res.options.find((o) => o.kind === 'bet' && o.amount === b);
    if (ex) return ex;
    const o = res.evBet(b);
    o.label = b >= hero.stack ? `All-in ${fmt$(b)}` : `Bet ${fmt$(b)} (${Math.round((100 * b) / game.pot())}%)`;
    return o;
  }
  const to = Math.min(action.to, L.maxTo);
  const ex = res.options.find((o) => o.kind === 'raise' && o.amount === to);
  if (ex) return ex;
  const o = res.evRaise(to);
  o.label = to >= L.maxTo ? `All-in ${fmt$(to)}` : `Raise to ${fmt$(to)}`;
  return o;
}

// ---- rules of thumb ---------------------------------------------------------------------------
function postflopTips(fam, game, heroIdx, hc, tex, v0, L, potNow, best, comp, multiway) {
  const tips = [];
  const prof = v0.prof;
  const ip = game.isLastToAct(heroIdx);
  const street = game.street;
  const g = hc.group;
  const facing = L.toCall > 0;
  if (multiway) {
    tips.push('Multiway pots: someone usually has a piece of the board. Bet mostly for value and with strong draws; bluffs and thin value bets lose value fast with every extra opponent.');
    if (g === 'medium' || g === 'weak') tips.push('Top pair weak kicker / middle pair goes down in value multiway — pot control and avoid big pots.');
  }
  if (fam === 'flop_cbet' && !facing) {
    const t = {
      'dry-high': 'Dry, high-card boards favor the preflop raiser (more big pairs and top-pair hands). C-bet small (~⅓ pot) with a wide range — especially in position.',
      paired: 'Paired boards rarely hit anyone. Small c-bets with a wide range work well; the caller has few strong hands.',
      wet: 'Wet, connected boards hit the caller\'s range. C-bet less often; when you bet, size up (⅔ pot+) with strong hands and good draws, and check many medium hands.',
      'low-connected': 'Low, connected boards favor the caller (they have more 65s/76s/small pairs; you have more AK/AQ). Check more as the raiser; bet strong hands and good draws.',
      monotone: 'Monotone boards: bet small and less often. Holding the ace (or king) of the suit is a big deal for bluffs and medium hands.',
      'dry-low': 'Dry middling boards still favor the raiser\'s overpairs: c-bet small fairly often.',
    }[tex.cls];
    if (t) tips.push(t);
    if (!ip) tips.push('Out of position, c-bet less and check more medium-strength hands: you\'ll realize less equity and face more pressure.');
  }
  if (fam === 'flop_defend' && facing) {
    const req = L.toCall / (potNow + L.toCall);
    const mdf = (potNow - L.toCall) / potNow;
    tips.push(`Pot odds: you need ${pct(req)} equity. Minimum defense frequency vs this size is ~${pct(mdf)} of your range — fold more than that and any two cards profit as a bluff.`);
    tips.push('Continue with pairs, good draws and overcards with backdoors; fold hands with no pair and no draw. Raise your strongest hands plus some strong draws as semi-bluffs.');
  }
  if (street === 2) {
    if (!facing) tips.push('Turn: keep betting when the card helps your range or gives you more equity (draws, scare cards); slow down with medium hands; give up pure air on bad cards.');
    else tips.push('Turn bets are stronger than flop bets. One-pair hands need care; draws need the right price — use one-card odds (outs × 2) unless you\'re getting all-in.');
  }
  if (street === 3) {
    if (!facing) {
      if (g === 'monster' || g === 'strong' || g === 'medium') tips.push('River value bet rule: bet when you beat more than half of the hands that will call you. Against Calling Stations, value-bet thinner and bigger.');
      else tips.push('River bluffs work best with hands that can\'t win at showdown (missed draws) — and against players who can fold. Don\'t bluff stations.');
    } else {
      tips.push(`Bluff-catching: call when your chance of winning beats the price (${pct(L.toCall / (potNow + L.toCall))} here). Passive players' river bets are value-heavy; maniacs bluff a lot.`);
    }
  }
  if (g === 'draw' || g === 'medium+draw') {
    if (facing) tips.push('Drawing: compare outs to the price. Rule of 2 & 4: one card to come ≈ outs × 2%; two cards (if all-in) ≈ outs × 4%. Implied odds matter: stations pay off when you hit.');
    else if (street < 3) tips.push('Strong draws make great semi-bluffs: you win when they fold and still have outs when called.');
  }
  // villain type
  if (prof.id === 'station') tips.push('🐟 vs a Calling Station: bluff less, value-bet more (even second pair can be thin value). Their bets and raises mean strength.');
  else if (prof.id === 'nit') tips.push('🪨 vs a Nit: they fold too much to aggression — bluff more. But when they bet or raise, believe them.');
  else if (prof.id === 'maniac') tips.push('🔥 vs a Maniac: they bluff and call too much — call down lighter with medium hands, value-bet/raise your strong hands, and skip the bluffs.');
  return tips.slice(0, 5);
}

export function rangeAdvantage(game, heroIdx, ranges) {
  const vill = game.active().filter((s) => s.idx !== heroIdx);
  if (vill.length !== 1) return null;
  const hr = ranges[heroIdx], vr = ranges[vill[0].idx];
  const eq = rangeVsRange(hr, vr, game.board, 1800, 3);
  return eq;
}
