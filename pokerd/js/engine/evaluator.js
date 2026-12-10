// Fast 5-7 card poker hand evaluator. Returns an integer: higher is better.
// Layout: category << 20 | r0 << 16 | r1 << 12 | r2 << 8 | r3 << 4 | r4
// Categories: 0 high card, 1 pair, 2 two pair, 3 trips, 4 straight, 5 flush, 6 full house, 7 quads, 8 straight flush.

export const CAT_NAMES = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

export const STRAIGHT_HIGH = new Int8Array(8192);
export const POPCNT = new Uint8Array(8192);
export const TOP5 = new Int32Array(8192); // top five ranks of a mask, packed r0<<16|r1<<12|r2<<8|r3<<4|r4

for (let m = 0; m < 8192; m++) {
  let hi = -1;
  for (let top = 12; top >= 4; top--) {
    const w = 0b11111 << (top - 4);
    if ((m & w) === w) { hi = top; break; }
  }
  if (hi < 0 && (m & 0b1000000001111) === 0b1000000001111) hi = 3; // wheel A-2-3-4-5, five-high
  STRAIGHT_HIGH[m] = hi;
  let pc = 0, packed = 0, n = 0;
  for (let r = 12; r >= 0; r--) {
    if (m & (1 << r)) {
      pc++;
      if (n < 5) { packed |= r << (16 - 4 * n); n++; }
    }
  }
  POPCNT[m] = pc;
  TOP5[m] = packed;
}

const cnt = new Uint8Array(13);

// cards: array-like of card ints; n: how many to use (default all)
export function evaluate(cards, n = cards.length) {
  cnt.fill(0);
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, rm = 0;
  for (let i = 0; i < n; i++) {
    const c = cards[i], r = c >> 2, bit = 1 << r;
    cnt[r]++; rm |= bit;
    switch (c & 3) { case 0: s0 |= bit; break; case 1: s1 |= bit; break; case 2: s2 |= bit; break; default: s3 |= bit; }
  }
  let fm = 0;
  if (POPCNT[s0] >= 5) fm = s0; else if (POPCNT[s1] >= 5) fm = s1; else if (POPCNT[s2] >= 5) fm = s2; else if (POPCNT[s3] >= 5) fm = s3;
  if (fm) {
    // With <= 7 cards a flush excludes quads / full house.
    const sh = STRAIGHT_HIGH[fm];
    if (sh >= 0) return (8 << 20) | (sh << 16);
    return (5 << 20) | TOP5[fm];
  }
  let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const k = cnt[r];
    if (k === 4) quad = r;
    else if (k === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (k === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }
  if (quad >= 0) return (7 << 20) | (quad << 16) | ((TOP5[rm & ~(1 << quad)] >> 16) << 12);
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return (6 << 20) | (t1 << 16) | (Math.max(t2, p1) << 12);
  const sh = STRAIGHT_HIGH[rm];
  if (sh >= 0) return (4 << 20) | (sh << 16);
  if (t1 >= 0) return (3 << 20) | (t1 << 16) | ((TOP5[rm & ~(1 << t1)] >> 12) << 8);
  if (p2 >= 0) return (2 << 20) | (p1 << 16) | (p2 << 12) | ((TOP5[rm & ~(1 << p1) & ~(1 << p2)] >> 16) << 8);
  if (p1 >= 0) return (1 << 20) | (p1 << 16) | ((TOP5[rm & ~(1 << p1)] >> 8) << 4);
  return TOP5[rm];
}

export const category = (score) => score >> 20;

const RN = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const RNAME = ['Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];
const RSING = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];

export function describeScore(score) {
  const cat = score >> 20;
  const r0 = (score >> 16) & 15, r1 = (score >> 12) & 15;
  switch (cat) {
    case 8: return r0 === 12 ? 'Royal flush' : `Straight flush, ${RSING[r0]} high`;
    case 7: return `Four ${RNAME[r0]}`;
    case 6: return `Full house, ${RNAME[r0]} full of ${RNAME[r1]}`;
    case 5: return `Flush, ${RSING[r0]} high`;
    case 4: return `Straight, ${RSING[r0]} high`;
    case 3: return `Three ${RNAME[r0]}`;
    case 2: return `Two pair, ${RNAME[r0]} and ${RNAME[r1]}`;
    case 1: return `Pair of ${RNAME[r0]}`;
    default: return `${RSING[r0]} high`;
  }
}
export { RN as RANK_SHORT };
