// Cards, combos and the 169 starting-hand classes.
// A card is an int 0..51: rank * 4 + suit. Rank 0 = deuce ... 12 = ace. Suit: 0 c, 1 d, 2 h, 3 s.

export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';
export const SUIT_SYMBOL = ['♣', '♦', '♥', '♠'];
export const SUIT_NAME = ['clubs', 'diamonds', 'hearts', 'spades'];
export const RANK_NAME = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
export const RANK_PLURAL = ['Deuces', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];

export const rankOf = (c) => c >> 2;
export const suitOf = (c) => c & 3;

export function parseCard(s) {
  const r = RANKS.indexOf(s[0].toUpperCase());
  const u = SUITS.indexOf(s[1].toLowerCase());
  if (r < 0 || u < 0) throw new Error('Bad card ' + s);
  return r * 4 + u;
}
export function parseCards(s) {
  const t = s.replace(/[\s,]+/g, '');
  const out = [];
  for (let i = 0; i + 1 < t.length; i += 2) out.push(parseCard(t.slice(i, i + 2)));
  return out;
}
export const cardStr = (c) => RANKS[c >> 2] + SUITS[c & 3];
export const cardsStr = (cs) => cs.map(cardStr).join(' ');
export const cardPretty = (c) => RANKS[c >> 2].replace('T', '10') + SUIT_SYMBOL[c & 3];

// ---- 1326 two-card combos ------------------------------------------------
export const NUM_COMBOS = 1326;
export const COMBO_A = new Uint8Array(NUM_COMBOS); // higher card
export const COMBO_B = new Uint8Array(NUM_COMBOS); // lower card
export const COMBO_INDEX = new Int16Array(52 * 52).fill(-1);
{
  let k = 0;
  for (let a = 1; a < 52; a++) {
    for (let b = 0; b < a; b++) {
      COMBO_A[k] = a; COMBO_B[k] = b;
      COMBO_INDEX[a * 52 + b] = k; COMBO_INDEX[b * 52 + a] = k;
      k++;
    }
  }
}
export const comboIndex = (c1, c2) => COMBO_INDEX[c1 * 52 + c2];
export const comboCards = (k) => [COMBO_A[k], COMBO_B[k]];
export const comboHasCard = (k, c) => COMBO_A[k] === c || COMBO_B[k] === c;
// Bitmask (as two 26-bit halves would be awkward) -> use a dead-card Uint8Array(52) lookup instead.
export function comboConflicts(k, dead) { return dead[COMBO_A[k]] === 1 || dead[COMBO_B[k]] === 1; }
export function deadMask(cards) { const d = new Uint8Array(52); for (const c of cards) d[c] = 1; return d; }

// ---- 169 hand classes (13x13 grid) --------------------------------------
// Grid row/col 0 = Ace ... 12 = Deuce. Upper-right triangle (row < col) = suited, lower-left = offsuit.
export const NUM_CLASSES = 169;
export const CLASS_NAME = new Array(NUM_CLASSES);
export const CLASS_COMBOS = Array.from({ length: NUM_CLASSES }, () => []);
export const COMBO_CLASS = new Uint8Array(NUM_COMBOS);
export const CLASS_KIND = new Array(NUM_CLASSES); // 'pair' | 'suited' | 'offsuit'
export const CLASS_HI = new Uint8Array(NUM_CLASSES); // rank (0..12) of the higher card
export const CLASS_LO = new Uint8Array(NUM_CLASSES);

for (let i = 0; i < 13; i++) {
  for (let j = 0; j < 13; j++) {
    const id = i * 13 + j;
    const ri = 12 - i, rj = 12 - j;
    if (i === j) { CLASS_NAME[id] = RANKS[ri] + RANKS[ri]; CLASS_KIND[id] = 'pair'; CLASS_HI[id] = ri; CLASS_LO[id] = ri; }
    else if (i < j) { CLASS_NAME[id] = RANKS[ri] + RANKS[rj] + 's'; CLASS_KIND[id] = 'suited'; CLASS_HI[id] = ri; CLASS_LO[id] = rj; }
    else { CLASS_NAME[id] = RANKS[rj] + RANKS[ri] + 'o'; CLASS_KIND[id] = 'offsuit'; CLASS_HI[id] = rj; CLASS_LO[id] = ri; }
  }
}
export function classOf(c1, c2) {
  const r1 = c1 >> 2, r2 = c2 >> 2;
  const hi = Math.max(r1, r2), lo = Math.min(r1, r2);
  if (r1 === r2) return (12 - hi) * 13 + (12 - hi);
  if ((c1 & 3) === (c2 & 3)) return (12 - hi) * 13 + (12 - lo);
  return (12 - lo) * 13 + (12 - hi);
}
for (let k = 0; k < NUM_COMBOS; k++) {
  const cl = classOf(COMBO_A[k], COMBO_B[k]);
  COMBO_CLASS[k] = cl;
  CLASS_COMBOS[cl].push(k);
}
export const CLASS_BY_NAME = Object.fromEntries(CLASS_NAME.map((n, i) => [n, i]));
export const classCount = (id) => CLASS_COMBOS[id].length; // 6, 4 or 12

export function className(c1, c2) { return CLASS_NAME[classOf(c1, c2)]; }

// Sort two hole cards high-first for display
export function sortHole(h) { return [...h].sort((a, b) => (b >> 2) - (a >> 2) || (b & 3) - (a & 3)); }

// Human-friendly class description: "Ace-King suited", "pocket Sevens"
export function classLongName(id) {
  const k = CLASS_KIND[id];
  if (k === 'pair') return 'pocket ' + RANK_PLURAL[CLASS_HI[id]];
  return RANK_NAME[CLASS_HI[id]] + '-' + RANK_NAME[CLASS_LO[id]] + (k === 'suited' ? ' suited' : ' offsuit');
}

export function fullDeck() { return Array.from({ length: 52 }, (_, i) => i); }
