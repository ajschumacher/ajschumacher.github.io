// Board-relative hand descriptions, draw detection and board texture.
import { evaluate, STRAIGHT_HIGH, POPCNT } from './evaluator.js';
import { RANKS, RANK_NAME } from './cards.js';

const RP = ['Deuces', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];

function rankMask(cards) { let m = 0; for (const c of cards) m |= 1 << (c >> 2); return m; }

// ---- Draws ---------------------------------------------------------------
// Returns { fd, nfd, bdfd, oesd, gutshot, straightOuts, overcards, outs, strength: 0 none / 1 weak / 2 strong, label }
export function drawInfo(hole, board) {
  const res = { fd: false, nfd: false, bdfd: false, oesd: false, gutshot: false, straightOuts: 0, overcards: 0, outs: 0, strength: 0, label: '' };
  if (board.length >= 5 || board.length < 3) return res;
  const all = hole.concat(board);
  // flush draws
  for (let s = 0; s < 4; s++) {
    let n = 0, nh = 0, bm = 0;
    for (const c of all) if ((c & 3) === s) { n++; bm |= 1 << (c >> 2); }
    for (const c of hole) if ((c & 3) === s) nh++;
    if (nh === 0) continue;
    if (n === 4) {
      res.fd = true;
      // nut flush draw: we hold the highest rank of this suit not already on board
      let top = -1;
      for (let r = 12; r >= 0; r--) {
        const onBoard = board.some((c) => (c & 3) === s && (c >> 2) === r);
        if (!onBoard) { top = r; break; }
      }
      if (hole.some((c) => (c & 3) === s && (c >> 2) === top)) res.nfd = true;
    } else if (n === 3 && board.length === 3 && nh >= 1) {
      // a backdoor flush draw counts when at least one of our cards contributes (two-suited board + 1, or one board card + 2)
      res.bdfd = true;
    }
  }
  // straight draws: ranks x that complete a straight using at least one hole card
  const allM = rankMask(all), boardM = rankMask(board);
  if (STRAIGHT_HIGH[allM] < 0) {
    let n = 0;
    for (let x = 0; x < 13; x++) {
      if (allM & (1 << x)) continue;
      const sh = STRAIGHT_HIGH[allM | (1 << x)];
      if (sh >= 0 && STRAIGHT_HIGH[boardM | (1 << x)] < 0) n++;
    }
    res.straightOuts = n * 4;
    if (n >= 2) res.oesd = true; else if (n === 1) res.gutshot = true;
  }
  // overcards to the board (only meaningful without a pair)
  const boardHigh = Math.max(...board.map((c) => c >> 2));
  const holeRanks = hole.map((c) => c >> 2);
  const paired = holeRanks[0] === holeRanks[1] || holeRanks.some((r) => board.some((c) => c >> 2 === r));
  if (!paired) res.overcards = holeRanks.filter((r) => r > boardHigh).length;

  let outs = 0;
  if (res.fd) outs += 9;
  if (res.oesd) outs += res.fd ? 6 : 8;
  else if (res.gutshot) outs += res.fd ? 3 : 4;
  if (!res.fd && !res.oesd && res.overcards) outs += res.overcards * 3;
  res.outs = outs;
  if (res.fd || res.oesd) res.strength = 2;
  else if (res.gutshot || res.bdfd || res.overcards === 2) res.strength = 1;

  const parts = [];
  if (res.fd && (res.oesd || res.gutshot)) parts.push(res.oesd ? 'combo draw (flush + open-ender)' : 'flush draw + gutshot');
  else {
    if (res.fd) parts.push(res.nfd ? 'nut flush draw' : 'flush draw');
    if (res.oesd) parts.push(res.straightOuts >= 8 ? 'open-ended straight draw' : 'straight draw');
    if (res.gutshot) parts.push('gutshot');
  }
  if (!res.fd && res.bdfd && board.length === 3) parts.push('backdoor flush draw');
  if (res.overcards === 2 && !res.fd && !res.oesd) parts.push('two overcards');
  res.label = parts.join(', ');
  return res;
}

// ---- Made hands ----------------------------------------------------------
// tiers: 'monster' | 'strong' | 'medium' | 'weak' | 'air'
export function madeHand(hole, board) {
  const all = hole.concat(board);
  const score = evaluate(all);
  const cat = score >> 20;
  const bScore = board.length >= 5 ? evaluate(board) : -1;
  const br = board.map((c) => c >> 2).sort((a, b) => b - a);
  const uniq = [...new Set(br)];
  const [h1, h2] = hole.map((c) => c >> 2).sort((a, b) => b - a);
  const pocket = h1 === h2;
  const boardCounts = {};
  for (const r of br) boardCounts[r] = (boardCounts[r] || 0) + 1;
  const boardPaired = uniq.length < br.length;
  const out = { score, cat, label: '', tier: 'air', short: '' };

  const playsBoard = bScore >= 0 && bScore === score;
  if (playsBoard) { out.label = 'Playing the board'; out.tier = 'weak'; out.short = 'board'; return out; }

  if (cat >= 4) {
    if (cat === 8) { out.label = 'Straight flush'; out.tier = 'monster'; }
    else if (cat === 7) { out.label = 'Quads'; out.tier = 'monster'; }
    else if (cat === 6) {
      out.label = 'Full house'; out.tier = 'monster';
      // full house mostly from board trips with weak pair can be vulnerable, keep monster for simplicity
    } else if (cat === 5) {
      const flushSuit = [0, 1, 2, 3].find((s) => all.filter((c) => (c & 3) === s).length >= 5);
      const hs = hole.filter((c) => (c & 3) === flushSuit).map((c) => c >> 2);
      const top = Math.max(...hs);
      let nut = 12;
      while (board.some((c) => (c & 3) === flushSuit && (c >> 2) === nut)) nut--;
      out.label = top === nut ? 'Nut flush' : (top >= 9 ? 'Flush (high)' : 'Flush');
      out.tier = top >= 9 || top === nut ? 'monster' : 'strong';
    } else {
      out.label = 'Straight'; out.tier = 'monster';
      if (board.length >= 4 && POPCNT[rankMask(board)] >= 4) out.tier = 'strong';
    }
    out.short = out.label.toLowerCase();
    return out;
  }
  if (cat === 3) {
    if (pocket) { out.label = 'Set of ' + RP[h1]; out.tier = 'monster'; out.short = 'set'; }
    else if (boardCounts[(score >> 16) & 15] === 3) { out.label = 'Trips on board'; out.tier = 'weak'; out.short = 'board trips'; }
    else { const k = (score >> 16 & 15) === h1 ? h2 : h1; out.label = 'Trips (' + RP[(score >> 16) & 15] + ')'; out.tier = k >= 9 ? 'monster' : 'strong'; out.short = 'trips'; }
    return out;
  }
  if (cat === 2) {
    const p1 = (score >> 16) & 15, p2 = (score >> 12) & 15;
    const holeMakes = (r) => (pocket && h1 === r) || (!pocket && (h1 === r || h2 === r) && boardCounts[r] === 1);
    const both = holeMakes(p1) && holeMakes(p2);
    if (both && !pocket) {
      out.label = p1 === uniq[0] && p2 === uniq[1] ? 'Top two pair' : (p1 === uniq[0] ? 'Two pair (top and bottom)' : 'Two pair (bottom two)');
      out.tier = p1 === uniq[0] && p2 === uniq[1] ? 'monster' : 'strong';
      out.short = 'two pair';
      return out;
    }
    // one of the pairs is the board pair
    if (pocket) {
      if (h1 > uniq[0]) { out.label = 'Overpair (' + RP[h1] + ')'; out.tier = 'strong'; out.short = 'overpair'; }
      else { out.label = 'Pocket ' + RP[h1] + ' (paired board)'; out.tier = h1 > uniq[1] ? 'medium' : 'weak'; out.short = 'pocket pair'; }
      return out;
    }
    const mine = holeMakes(p1) ? p1 : holeMakes(p2) ? p2 : -1;
    if (mine < 0) { out.label = 'Board two pair'; out.tier = 'weak'; out.short = 'board'; return out; }
    const nonBoardPair = uniq.filter((r) => boardCounts[r] === 1);
    if (mine === nonBoardPair[0]) { out.label = 'Top pair (paired board)'; out.tier = 'medium'; out.short = 'top pair'; }
    else { out.label = 'Pair (paired board)'; out.tier = 'weak'; out.short = 'pair'; }
    return out;
  }
  if (cat === 1) {
    const p = (score >> 16) & 15;
    if (pocket) {
      if (h1 > uniq[0]) { out.label = 'Overpair (' + RP[h1] + ')'; out.tier = h1 >= 10 || board.length === 3 ? 'strong' : 'medium'; out.short = 'overpair'; }
      else if (h1 > uniq[1]) { out.label = 'Pocket ' + RP[h1] + ' (below top card)'; out.tier = 'medium'; out.short = 'second pair'; }
      else { out.label = 'Underpair (' + RP[h1] + ')'; out.tier = 'weak'; out.short = 'underpair'; }
      return out;
    }
    if (boardCounts[p] >= 2) { // board pair, we have high cards only
      const ah = h1 === 12 ? 'ace high' : 'no pair';
      out.label = 'No pair (' + ah + ')'; out.tier = 'air'; out.short = ah; return out;
    }
    const kicker = p === h1 ? h2 : h1;
    if (p === uniq[0]) {
      // top pair: kicker quality relative to best possible kicker
      const possible = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].filter((r) => r !== p && !uniq.includes(r));
      const kIdx = possible.indexOf(kicker);
      const good = kIdx >= 0 && kIdx <= 2;
      out.label = 'Top pair, ' + (good ? 'good kicker' : kIdx <= 5 ? 'decent kicker' : 'weak kicker');
      out.tier = good ? 'strong' : 'medium';
      if (p <= 7 && !good) out.tier = 'medium';
      out.short = 'top pair';
    } else if (p === uniq[1]) { out.label = 'Second pair'; out.tier = 'medium'; out.short = 'second pair'; }
    else { out.label = 'Bottom pair'; out.tier = 'weak'; out.short = 'weak pair'; }
    return out;
  }
  out.label = h1 === 12 ? 'Ace high' : RANK_NAME[h1] + ' high';
  out.short = 'no pair';
  out.tier = 'air';
  return out;
}

// Combined classification used for teaching + realization factors.
export function handClass(hole, board) {
  const m = madeHand(hole, board);
  const d = board.length < 5 ? drawInfo(hole, board) : null;
  let label = m.label;
  if (d && d.label && (m.tier === 'air' || m.tier === 'weak' || m.tier === 'medium')) label += ' + ' + d.label;
  let group;
  if (m.tier === 'monster') group = 'monster';
  else if (m.tier === 'strong') group = 'strong';
  else if (d && d.strength === 2) group = m.tier === 'medium' ? 'medium+draw' : 'draw';
  else if (m.tier === 'medium') group = 'medium';
  else if (m.tier === 'weak') group = d && d.strength === 1 ? 'weak' : 'weak';
  else group = d && d.strength === 1 ? 'weakdraw' : 'air';
  return { made: m, draw: d, label, group };
}

// ---- Board texture ----------------------------------------------------------
export function boardTexture(board) {
  const ranks = board.map((c) => c >> 2).sort((a, b) => b - a);
  const suits = [0, 0, 0, 0];
  for (const c of board) suits[c & 3]++;
  const maxSuit = Math.max(...suits);
  const uniq = [...new Set(ranks)];
  const paired = uniq.length < ranks.length;
  const m = rankMask(board);
  // connectivity: max number of distinct board ranks inside any 5-rank straight window
  let maxIn = 0;
  for (let top = 12; top >= 4; top--) {
    let win = 0;
    for (let r = top - 4; r <= top; r++) if (m & (1 << r)) win++;
    maxIn = Math.max(maxIn, win);
  }
  // wheel window (A-2-3-4-5) counts one less: those straights need two specific low cards
  { let win = 0; for (const r of [12, 0, 1, 2, 3]) if (m & (1 << r)) win++; maxIn = Math.max(maxIn, win - 1); }
  const high = ranks[0];
  const flop = board.slice(0, 3);
  const flopSuits = [0, 0, 0, 0];
  for (const c of flop) flopSuits[c & 3]++;
  const flopMax = Math.max(...flopSuits);
  let wet = 0;
  if (maxSuit >= 3) wet += 0.45; else if (maxSuit === 2) wet += 0.2;
  if (maxIn >= 3) wet += 0.4; else if (maxIn === 2) wet += 0.15;
  if (paired) wet -= 0.15;
  if (high >= 8 && ranks.filter((r) => r >= 8).length >= 2) wet += 0.1; // two+ broadway-ish cards
  wet = Math.max(0, Math.min(1, wet));

  let cls, name;
  if (flopMax >= 3) { cls = 'monotone'; name = 'Monotone'; }
  else if (paired) { cls = 'paired'; name = 'Paired'; }
  else if (high <= 7 && maxIn >= 3) { cls = 'low-connected'; name = 'Low & connected'; }
  else if (maxIn >= 3 || (wet >= 0.5)) { cls = 'wet'; name = 'Wet & connected'; }
  else if (high >= 10) { cls = 'dry-high'; name = 'Dry, high card'; }
  else { cls = 'dry-low'; name = 'Dry, middling'; }
  const suitWord = flopMax >= 3 ? 'monotone' : flopMax === 2 ? 'two-tone' : 'rainbow';
  return { cls, name, wet, paired, maxSuit, suitWord, connected: maxIn, high, highName: RANK_NAME[high] };
}

export function boardString(board) { return board.map((c) => RANKS[c >> 2]).join(''); }
