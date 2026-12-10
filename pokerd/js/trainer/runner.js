// HandRunner: a Game plus per-player range tracking (Bayesian updates from every action).
import { Game } from '../engine/game.js';
import { uniformRange } from '../engine/ranges.js';
import { NUM_COMBOS, COMBO_A, COMBO_B, deadMask } from '../engine/cards.js';
import { RangeSampler } from '../engine/equity.js';
import { preflopSituation, updateRangePreflop, botPreflopDecision, actionCategory, standardRaiseTo } from '../strategy/preflop.js';
import { seatContext, updateRangePostflop, botPostflopDecision, removeBoard } from '../strategy/postflop.js';
import { analyzePreflop, analyzePostflop } from '../strategy/analyzer.js';

export class HandRunner {
  constructor(game, heroIdx, rng = Math.random) {
    this.game = game;
    this.heroIdx = heroIdx;
    this.rng = rng;
    this.ranges = game.seats.map(() => uniformRange());
    this.boardSeen = 0;
  }

  static create(players, heroIdx, startOpts, rng) {
    const g = new Game({ players, sb: 1, bb: 2 });
    g.startHand({ ...startOpts, rng });
    return new HandRunner(g, heroIdx, rng);
  }

  clone() {
    const r = Object.create(HandRunner.prototype);
    r.game = this.game.clone();
    r.heroIdx = this.heroIdx;
    r.rng = this.rng;
    r.ranges = this.ranges.map((x) => new Float64Array(x));
    r.boardSeen = this.boardSeen;
    return r;
  }

  get toAct() { return this.game.toAct; }
  heroToAct() { return !this.game.handOver && this.game.toAct === this.heroIdx; }

  syncBoard() {
    const b = this.game.board;
    if (b.length > this.boardSeen) {
      for (const r of this.ranges) removeBoard(r, b);
      this.boardSeen = b.length;
    }
  }

  // Apply an action for the player to act, updating their range first.
  apply(action) {
    const g = this.game;
    const i = g.toAct;
    const cat = actionCategory(action);
    if (g.street === 0) {
      const sit = preflopSituation(g, i);
      updateRangePreflop(this.ranges[i], g, i, sit, cat);
    } else {
      this.syncBoard();
      const ctx = seatContext(g, i, this.ranges);
      const pcat = action.type === 'fold' ? 'fold' : action.type === 'check' ? 'check' : action.type === 'call' ? 'call' : ctx.facing ? 'raise' : 'bet';
      updateRangePostflop(this.ranges[i], ctx, pcat);
    }
    const entry = g.act(action);
    this.syncBoard();
    return entry;
  }

  botDecision() {
    const g = this.game;
    const i = g.toAct;
    if (g.street === 0) return botPreflopDecision(g, i, this.rng);
    this.syncBoard();
    return botPostflopDecision(g, i, this.ranges, this.rng);
  }

  botAct() {
    const d = this.botDecision();
    return this.apply({ type: d.type, to: d.to });
  }

  analyze(action) {
    this.syncBoard();
    if (this.game.street === 0) return analyzePreflop(this.game, this.heroIdx, action, this.ranges);
    return analyzePostflop(this.game, this.heroIdx, action, this.ranges);
  }

  // Best action according to the analyzer (used for auto-playing the hero after a spot)
  bestAction() {
    const g = this.game;
    const L = g.legal(this.heroIdx);
    this.syncBoard();
    if (g.street === 0) {
      const a = analyzePreflop(g, this.heroIdx, { type: L.toCall ? 'call' : 'check' }, this.ranges);
      const f = a.freqs;
      if (f.raise >= f.call && f.raise >= f.fold && L.canRaise) {
        return { type: 'raise', to: Math.max(L.minTo, Math.min(L.maxTo, stdRaise(g, this.heroIdx))) };
      }
      if (f.call >= f.fold || L.canCheck) return { type: L.toCall ? 'call' : 'check' };
      return { type: 'fold' };
    }
    const a = analyzePostflop(g, this.heroIdx, { type: L.toCall ? 'call' : 'check' }, this.ranges);
    let best = a.options[0];
    for (const o of a.options) if (o.ev > best.ev) best = o;
    if (best.kind === 'fold') return { type: 'fold' };
    if (best.kind === 'check') return { type: 'check' };
    if (best.kind === 'call') return { type: 'call' };
    if (best.kind === 'bet') return { type: 'bet', to: g.seats[this.heroIdx].bet + best.amount };
    return { type: 'raise', to: best.amount };
  }

  // Re-deal hole cards for everyone consistent with their tracked ranges (used by the scenario builder).
  // heroWeights: optional Float64Array of extra weights for the hero's combos.
  resampleHoles(heroWeights = null, rng = this.rng) {
    const g = this.game;
    const used = deadMask(g.fullBoard);
    const order = [this.heroIdx, ...g.seats.filter((s) => !s.folded && s.idx !== this.heroIdx).map((s) => s.idx), ...g.seats.filter((s) => s.folded && s.idx !== this.heroIdx).map((s) => s.idx)];
    for (const i of order) {
      const r = new Float64Array(this.ranges[i]);
      if (i === this.heroIdx && heroWeights) for (let k = 0; k < NUM_COMBOS; k++) r[k] *= heroWeights[k];
      let k = new RangeSampler(r, used).sample(rng);
      if (k < 0) k = new RangeSampler(uniformRange(), used).sample(rng);
      if (k < 0) return false;
      g.seats[i].hole = [COMBO_A[k], COMBO_B[k]];
      used[COMBO_A[k]] = 1; used[COMBO_B[k]] = 1;
    }
    return true;
  }
}

function stdRaise(g, i) { return standardRaiseTo(g, i, preflopSituation(g, i), 'reg'); }
