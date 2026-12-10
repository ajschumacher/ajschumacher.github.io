// Action buttons: fold / check-call / bet-raise with size presets, slider and keyboard shortcuts.
import { money, bbs, pct } from './dom.js';
import { preflopSituation, standardRaiseTo } from '../strategy/preflop.js';

export class Controls {
  constructor(container, { onAction, showOdds = () => true }) {
    this.el = container;
    this.onAction = onAction;
    this.showOdds = showOdds;
    this.active = false;
    this.amount = 0;
    this.presets = [];
    document.addEventListener('keydown', (e) => this.key(e));
  }

  wait(text = 'Waiting…') {
    this.active = false;
    this.el.innerHTML = `<div class="wait">${text}</div>`;
  }

  show(game, heroIdx = 0) {
    this.game = game; this.heroIdx = heroIdx;
    const L = game.legal(heroIdx);
    this.L = L;
    const hero = game.seats[heroIdx];
    const bb = game.bbAmt;
    const potNow = game.pot();
    this.presets = [];
    if (L.canRaise) {
      const clampTo = (x) => Math.max(L.minTo, Math.min(L.maxTo, Math.round(x)));
      if (game.street === 0) {
        const sit = preflopSituation(game, heroIdx);
        const std = standardRaiseTo(game, heroIdx, sit, 'reg');
        const mults = sit.family === 'rfi' || sit.family === 'limpers' || sit.family === 'bb_vs_sblimp' ? [0.84, 1, 1.34] : [0.85, 1, 1.25];
        for (const m of mults) { const to = clampTo(std * m); this.presets.push({ label: bbs(to, bb), to }); }
      } else if (L.toCall === 0) {
        for (const [lab, f] of [['⅓', 0.33], ['½', 0.5], ['¾', 0.75], ['Pot', 1]]) this.presets.push({ label: lab, to: clampTo(hero.bet + potNow * f) });
      } else {
        for (const m of [2.5, 3.5]) this.presets.push({ label: m + 'x', to: clampTo(game.currentBet * m) });
        this.presets.push({ label: 'Pot', to: clampTo(game.currentBet + potNow + L.toCall) });
      }
      this.presets.push({ label: 'All-in', to: L.maxTo });
      // de-duplicate
      const seen = new Set();
      this.presets = this.presets.filter((p) => (seen.has(p.to) ? false : (seen.add(p.to), true)));
      const def = game.street === 0 ? this.presets[Math.min(1, this.presets.length - 1)] : this.presets[L.toCall === 0 ? 1 : 0];
      this.amount = def ? def.to : L.minTo;
    }
    this.render();
    this.active = true;
  }

  render() {
    const g = this.game, L = this.L, bb = g.bbAmt;
    const potNow = g.pot();
    const raiseWord = L.toCall === 0 && g.street > 0 ? 'Bet' : L.isBet ? 'Bet' : 'Raise to';
    const isAllIn = this.amount >= L.maxTo;
    let odds = '';
    if (this.showOdds()) {
      if (L.toCall > 0 && (g.street > 0 || g.currentBet > bb)) {
        const need = L.toCall / (potNow + L.toCall);
        odds = `<div class="odds-help">Pot ${money(potNow)} · to call <b>${money(L.toCall)}</b> · pot odds: need <b>${pct(need)}</b> equity</div>`;
      } else if (g.street > 0) {
        const eff = Math.min(...g.active().map((s) => s.stack));
        odds = `<div class="odds-help">Pot <b>${money(potNow)}</b> · effective stack ${money(eff)} · SPR <b>${(eff / potNow).toFixed(1)}</b></div>`;
      }
    }
    this.el.innerHTML = `
      ${L.canRaise ? `<div class="row sizes">${this.presets.map((p, i) => `<button data-i="${i}" class="${p.to === this.amount ? 'on' : ''}" title="${money(p.to)} — key ${i + 1}">${p.label}</button>`).join('')}
        <input type="range" min="${L.minTo}" max="${L.maxTo}" step="1" value="${this.amount}">
        <input type="number" min="${L.minTo}" max="${L.maxTo}" step="1" value="${this.amount}"></div>` : ''}
      <div class="row">
        ${L.toCall > 0 ? `<button class="abtn fold" data-a="fold">Fold <small><kbd>F</kbd></small></button>` : ''}
        ${L.toCall > 0
          ? `<button class="abtn call" data-a="call">Call ${money(L.toCall)} <small>${bbs(L.toCall, bb)} · <kbd>C</kbd></small></button>`
          : `<button class="abtn check" data-a="check">Check <small><kbd>C</kbd></small></button>`}
        ${L.canRaise ? `<button class="abtn raise" data-a="raise">${isAllIn ? 'All-in' : raiseWord} ${money(this.amount)} <small>${bbs(this.amount, bb)} · <kbd>R</kbd></small></button>` : ''}
      </div>
      ${odds}`;
    this.el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => this.fire(b.dataset.a)));
    this.el.querySelectorAll('.sizes button').forEach((b) => b.addEventListener('click', () => { this.amount = this.presets[+b.dataset.i].to; this.render(); }));
    const rng = this.el.querySelector('input[type=range]');
    const num = this.el.querySelector('input[type=number]');
    if (rng) {
      rng.addEventListener('input', () => { this.amount = +rng.value; num.value = rng.value; this.updateRaiseLabel(); });
      num.addEventListener('change', () => { this.amount = Math.max(L.minTo, Math.min(L.maxTo, Math.round(+num.value || L.minTo))); this.render(); });
    }
  }

  updateRaiseLabel() {
    const b = this.el.querySelector('[data-a=raise]');
    if (!b) return;
    const L = this.L, g = this.game;
    const raiseWord = L.toCall === 0 && g.street > 0 ? 'Bet' : L.isBet ? 'Bet' : 'Raise to';
    b.innerHTML = `${this.amount >= L.maxTo ? 'All-in' : raiseWord} ${money(this.amount)} <small>${bbs(this.amount, g.bbAmt)} · <kbd>R</kbd></small>`;
    this.el.querySelectorAll('.sizes button').forEach((x) => x.classList.toggle('on', this.presets[+x.dataset.i].to === this.amount));
  }

  fire(a) {
    if (!this.active) return;
    const L = this.L;
    let action;
    if (a === 'fold') action = L.toCall > 0 ? { type: 'fold' } : { type: 'check' };
    else if (a === 'check' || a === 'call') action = L.toCall > 0 ? { type: 'call' } : { type: 'check' };
    else if (a === 'raise' && L.canRaise) action = { type: L.toCall === 0 && this.game.street > 0 ? 'bet' : 'raise', to: this.amount };
    if (!action) return;
    this.active = false;
    this.onAction(action);
  }

  key(e) {
    if (!this.active || !this.el.isConnected || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.getElementById('review-modal')) return;
    if (e.target && (e.target.tagName === 'INPUT' && e.target.type === 'number')) return;
    const k = e.key.toLowerCase();
    if (k === 'f') { e.preventDefault(); if (this.L.toCall > 0) this.fire('fold'); }
    else if (k === 'c' || k === 'x' || k === 'k') { e.preventDefault(); this.fire('call'); }
    else if (k === 'r' || k === 'b') { e.preventDefault(); this.fire('raise'); }
    else if (/^[1-5]$/.test(k) && this.presets[+k - 1]) { e.preventDefault(); this.amount = this.presets[+k - 1].to; this.render(); }
  }
}
