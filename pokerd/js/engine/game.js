// No-limit hold'em game state machine: blinds, betting rounds, min-raise rules, all-ins, side pots, showdown.
import { evaluate, describeScore } from './evaluator.js';
import { shuffle } from './rng.js';

export const STREETS = ['preflop', 'flop', 'turn', 'river', 'showdown'];

export function positionNames(n) {
  if (n === 2) return ['BTN', 'BB'];
  const k = n - 3;
  const late = ['LJ', 'HJ', 'CO'];
  const early = ['UTG', 'UTG+1', 'UTG+2', 'UTG+3'];
  const lateUse = late.slice(3 - Math.min(k, 3));
  const earlyUse = early.slice(0, Math.max(0, k - 3));
  return [...earlyUse, ...lateUse, 'BTN', 'SB', 'BB'];
}

export class Game {
  constructor({ players, sb = 1, bb = 2 }) {
    this.sbAmt = sb; this.bbAmt = bb;
    this.seats = players.map((p, i) => ({
      idx: i, name: p.name, type: p.type, isHero: !!p.isHero, stack: p.stack, startStack: p.stack,
      hole: null, folded: false, allIn: false, bet: 0, total: 0, acted: false, fullActed: false, pos: '', order: -1,
    }));
    this.n = this.seats.length;
    this.street = 0; this.board = []; this.fullBoard = []; this.log = [];
    this.currentBet = 0; this.minRaise = bb; this.toAct = -1; this.handOver = false;
    this.lastAggressor = -1; this.streetAggressor = [-1, -1, -1, -1]; this.raisesThisStreet = 0;
    this.button = 0; this.results = null;
  }

  clone() {
    const g = Object.create(Game.prototype);
    for (const k of Object.keys(this)) g[k] = structuredClone(this[k]);
    return g;
  }

  next(i) { return (i + 1) % this.n; }

  // opts: { button, holes: {seat: [c,c]}, board: [5 cards], rng }
  startHand({ button = 0, holes = {}, board = null, rng = Math.random } = {}) {
    this.button = button;
    this.street = 0; this.board = []; this.log = []; this.handOver = false; this.results = null;
    this.currentBet = 0; this.minRaise = this.bbAmt; this.lastAggressor = -1; this.streetAggressor = [-1, -1, -1, -1];
    this.raisesThisStreet = 0;
    const used = new Set();
    for (const s of Object.keys(holes)) for (const c of holes[s]) used.add(c);
    if (board) for (const c of board) used.add(c);
    const deck = shuffle([...Array(52).keys()].filter((c) => !used.has(c)), rng);
    for (const s of this.seats) {
      s.folded = false; s.allIn = false; s.bet = 0; s.total = 0; s.acted = false; s.fullActed = false;
      s.startStack = s.stack;
      s.hole = holes[s.idx] ? holes[s.idx].slice() : [deck.pop(), deck.pop()];
    }
    this.fullBoard = board ? board.slice() : [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()];
    while (this.fullBoard.length < 5) this.fullBoard.push(deck.pop());
    // positions: preflop order starts left of BB
    const names = positionNames(this.n);
    const sbSeat = this.n === 2 ? button : this.next(button);
    const bbSeat = this.next(sbSeat);
    this.sbSeat = sbSeat; this.bbSeat = bbSeat;
    let i = this.next(bbSeat);
    for (let k = 0; k < this.n; k++) {
      const seat = this.seats[(i + k) % this.n];
      seat.order = k; seat.pos = names[k];
    }
    this.post(sbSeat, this.sbAmt, 'SB');
    this.post(bbSeat, this.bbAmt, 'BB');
    this.currentBet = this.bbAmt;
    this.minRaise = this.bbAmt;
    this.toAct = this.next(bbSeat);
    this.skipToActor();
  }

  post(i, amt, what) {
    const s = this.seats[i];
    const a = Math.min(amt, s.stack);
    s.stack -= a; s.bet += a; s.total += a;
    if (s.stack === 0) s.allIn = true;
    this.log.push({ street: 0, seat: i, pos: s.pos, name: s.name, action: 'post', amount: a, to: s.bet, pot: this.pot(), what });
  }

  pot() { let t = 0; for (const s of this.seats) t += s.total; return t; }
  // pot excluding current-street bets
  potBeforeStreet() { let t = 0; for (const s of this.seats) t += s.total - s.bet; return t; }
  active() { return this.seats.filter((s) => !s.folded); }
  canActSeats() { return this.seats.filter((s) => !s.folded && !s.allIn); }

  legal(i = this.toAct) {
    const s = this.seats[i];
    const toCall = Math.min(this.currentBet - s.bet, s.stack);
    const maxTo = s.bet + s.stack;
    const others = this.seats.filter((o) => o.idx !== i && !o.folded && !o.allIn);
    let minTo = this.currentBet === 0 ? Math.min(this.bbAmt, maxTo) : this.currentBet + this.minRaise;
    const canRaise = s.stack > toCall && !s.fullActed && others.length > 0 && maxTo > this.currentBet;
    if (minTo > maxTo) minTo = maxTo;
    return {
      canCheck: this.currentBet === s.bet,
      toCall,
      canRaise,
      minTo: canRaise ? minTo : 0,
      maxTo: canRaise ? maxTo : 0,
      isBet: this.currentBet === 0,
      pot: this.pot(),
      stack: s.stack,
      bet: s.bet,
    };
  }

  // action: { type: 'fold'|'check'|'call'|'raise', to?: number }  ('bet' is accepted as alias of raise)
  act(action) {
    if (this.handOver) throw new Error('Hand is over');
    const i = this.toAct;
    const s = this.seats[i];
    const L = this.legal(i);
    let type = action.type === 'bet' ? 'raise' : action.type;
    if (type === 'check' && !L.canCheck) type = 'call';
    if (type === 'call' && L.toCall === 0) type = 'check';
    if (type === 'raise' && !L.canRaise) type = L.toCall > 0 ? 'call' : 'check';
    const entry = { street: this.street, seat: i, pos: s.pos, name: s.name, action: type, amount: 0, to: s.bet, allIn: false };
    const potBefore = this.pot();
    const prevBet = this.currentBet;
    if (type === 'fold') {
      s.folded = true;
    } else if (type === 'check') {
      // nothing
    } else if (type === 'call') {
      const a = L.toCall;
      s.stack -= a; s.bet += a; s.total += a;
      entry.amount = a; entry.to = s.bet;
      if (s.stack === 0) { s.allIn = true; entry.allIn = true; }
    } else if (type === 'raise') {
      let to = Math.round(action.to);
      if (!(to >= L.minTo)) to = L.minTo;
      if (to > L.maxTo) to = L.maxTo;
      const a = to - s.bet;
      s.stack -= a; s.bet += a; s.total += a;
      entry.amount = a; entry.to = to;
      entry.action = prevBet === 0 ? 'bet' : 'raise';
      if (s.stack === 0) { s.allIn = true; entry.allIn = true; }
      const inc = to - this.currentBet;
      const full = inc >= this.minRaise;
      if (full) this.minRaise = inc;
      this.currentBet = to;
      for (const o of this.seats) {
        if (o.idx === i || o.folded || o.allIn) continue;
        o.acted = false;
        if (full) o.fullActed = false;
      }
      this.lastAggressor = i;
      this.streetAggressor[this.street] = i;
      this.raisesThisStreet++;
    }
    s.acted = true; s.fullActed = true;
    entry.pot = this.pot();
    entry.potBefore = potBefore;
    entry.facing = prevBet - (entry.to - entry.amount); // amount they were facing before acting
    this.log.push(entry);
    this.advance();
    return entry;
  }

  roundComplete() {
    const act = this.canActSeats();
    if (act.length === 0) return true;
    // only one player can still act: done once they've matched the bet (nobody left to bet against)
    if (act.length === 1) return act[0].bet >= this.currentBet;
    return act.every((s) => s.acted && s.bet === this.currentBet);
  }

  advance() {
    if (this.active().length === 1) { this.finish(); return; }
    if (this.roundComplete()) { this.nextStreet(); return; }
    let i = this.next(this.toAct);
    for (let k = 0; k < this.n; k++) {
      const s = this.seats[i];
      if (!s.folded && !s.allIn && (!s.acted || s.bet < this.currentBet)) { this.toAct = i; return; }
      i = this.next(i);
    }
    this.nextStreet();
  }

  skipToActor() {
    // used right after posting blinds in case of all-in blinds
    const s = this.seats[this.toAct];
    if (s.folded || s.allIn) this.advance();
  }

  nextStreet() {
    for (const s of this.seats) { s.bet = 0; s.acted = false; s.fullActed = false; }
    this.currentBet = 0; this.minRaise = this.bbAmt; this.raisesThisStreet = 0;
    if (this.street >= 3) { this.finish(); return; }
    this.street++;
    const nb = this.street === 1 ? 3 : 4 + (this.street - 2);
    this.board = this.fullBoard.slice(0, nb);
    this.log.push({ street: this.street, action: 'deal', board: this.board.slice(), pot: this.pot() });
    // if fewer than two players can act, run it out
    if (this.canActSeats().length < 2) {
      if (this.street < 3) { this.nextStreet(); return; }
      this.finish(); return;
    }
    let i = this.next(this.button);
    for (let k = 0; k < this.n; k++) {
      const s = this.seats[i];
      if (!s.folded && !s.allIn) { this.toAct = i; return; }
      i = this.next(i);
    }
  }

  finish() {
    this.handOver = true;
    this.toAct = -1;
    const act = this.active();
    const showdown = act.length > 1;
    if (showdown) this.board = this.fullBoard.slice(0, 5);
    const scores = {};
    for (const s of act) scores[s.idx] = showdown ? evaluate(s.hole.concat(this.board)) : 0;
    // side pots
    const levels = [...new Set(this.seats.map((s) => s.total).filter((t) => t > 0))].sort((a, b) => a - b);
    let prev = 0;
    const pots = [];
    for (const L of levels) {
      let amount = 0;
      for (const s of this.seats) amount += Math.min(s.total, L) - Math.min(s.total, prev);
      const eligible = act.filter((s) => s.total >= L).map((s) => s.idx);
      const last = pots[pots.length - 1];
      if (last && last.eligible.join() === eligible.join()) last.amount += amount;
      else pots.push({ amount, eligible });
      prev = L;
    }
    const won = new Array(this.n).fill(0);
    const potResults = [];
    for (const p of pots) {
      if (!p.eligible.length) continue;
      let winners;
      if (p.eligible.length === 1) winners = p.eligible;
      else {
        const best = Math.max(...p.eligible.map((i) => scores[i]));
        winners = p.eligible.filter((i) => scores[i] === best);
      }
      const share = Math.floor(p.amount / winners.length);
      let rem = p.amount - share * winners.length;
      // odd chips to first winner left of the button
      const ordered = [...winners].sort((a, b) => ((a - this.button - 1 + this.n) % this.n) - ((b - this.button - 1 + this.n) % this.n));
      for (const w of ordered) { won[w] += share + (rem > 0 ? 1 : 0); if (rem > 0) rem--; }
      potResults.push({ amount: p.amount, winners, eligible: p.eligible });
    }
    for (const s of this.seats) s.stack += won[s.idx];
    this.results = {
      showdown,
      pots: potResults,
      won,
      net: this.seats.map((s) => won[s.idx] - s.total),
      hands: Object.fromEntries(act.map((s) => [s.idx, showdown ? describeScore(scores[s.idx]) : ''])),
      scores,
    };
    this.log.push({ street: 4, action: 'end', results: this.results });
  }

  // ---- helpers for analysis ----
  preflopActions() { return this.log.filter((e) => e.street === 0 && e.action !== 'post'); }
  streetActions(st = this.street) { return this.log.filter((e) => e.street === st && e.seat !== undefined && e.action !== 'post' && e.action !== 'deal'); }
  seatByPos(pos) { return this.seats.find((s) => s.pos === pos); }
  preflopRaiser() {
    let r = -1;
    for (const e of this.log) if (e.street === 0 && e.action === 'raise') r = e.seat;
    return r;
  }
  // Is seat i in position against all other active players postflop?
  isLastToAct(i) {
    const act = this.active().filter((s) => !s.allIn || s.idx === i);
    // postflop order: first seat after button acts first; the button acts last
    const dist = (j) => (j - this.button - 1 + this.n) % this.n;
    return act.every((s) => dist(s.idx) <= dist(i));
  }
}
