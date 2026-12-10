// Learn: lessons, range charts, cheat sheets, opponent profiles, and how grading works.
import { MODULES, MODULE_BY_ID } from '../trainer/modules.js';
import { CHARTS } from '../strategy/charts.js';
import { PROFILES } from '../strategy/profiles.js';
import { chartPercents, rangeToText, classToCombo, parseRange } from '../engine/ranges.js';
import { equityVsRanges } from '../engine/equity.js';
import { parseCards } from '../engine/cards.js';
import { chartGridHTML, legendHTML } from './feedback.js';
import { $, esc, colorizeCards } from './dom.js';

const CHART_GROUPS = [
  { title: 'Opening (folded to you)', labels: { raise: 'Raise', call: 'Limp', fold: 'Fold' }, items: [['UTG', 'rfi_UTG'], ['UTG+1', 'rfi_UTG+1'], ['UTG+2', 'rfi_UTG+2'], ['Lojack', 'rfi_LJ'], ['Hijack', 'rfi_HJ'], ['Cutoff', 'rfi_CO'], ['Button', 'rfi_BTN'], ['Small blind', 'rfi_SB']] },
  { title: 'Facing limpers', labels: { raise: 'Isolate (raise)', call: 'Over-limp', fold: 'Fold' }, items: [['Early', 'limp_EP'], ['Middle', 'limp_MP'], ['Late (CO/BTN)', 'limp_LP'], ['Small blind', 'limp_SB'], ['Big blind', 'limp_BB'], ['BB vs SB limp', 'bb_vs_sblimp']] },
  { title: 'Big blind vs a raise', labels: { raise: '3-bet', call: 'Call', fold: 'Fold' }, items: [['vs Early', 'bb_vs_EP'], ['vs Middle', 'bb_vs_MP'], ['vs Cutoff', 'bb_vs_CO'], ['vs Button', 'bb_vs_BTN'], ['vs Small blind', 'bb_vs_SB']] },
  { title: 'Small blind vs a raise', labels: { raise: '3-bet', call: 'Call', fold: 'Fold' }, items: [['vs Early', 'sb_vs_EP'], ['vs Middle', 'sb_vs_MP'], ['vs Cutoff', 'sb_vs_CO'], ['vs Button', 'sb_vs_BTN']] },
  { title: 'Facing a raise (not in the blinds)', labels: { raise: '3-bet', call: 'Call', fold: 'Fold' }, items: [['vs Early', 'cold_vs_EP'], ['BTN vs Early', 'cold_vs_EP_btn'], ['vs Middle', 'cold_vs_MP'], ['BTN vs Middle', 'cold_vs_MP_btn'], ['BTN vs Cutoff', 'cold_vs_CO_btn']] },
  { title: 'Your open got 3-bet', labels: { raise: '4-bet', call: 'Call', fold: 'Fold' }, items: [['Opened early', 'vs3_EP'], ['Opened middle', 'vs3_MP'], ['Opened late', 'vs3_LP'], ['Opened SB', 'vs3_SB']] },
  { title: 'Squeeze spots (open + callers)', labels: { raise: 'Squeeze', call: 'Call', fold: 'Fold' }, items: [['In position', 'sqz_IP'], ['Small blind', 'sqz_SB'], ['Big blind', 'sqz_BB']] },
  { title: 'Big pots', labels: { raise: 'Re-raise', call: 'Call', fold: 'Fold' }, items: [['Open + 3-bet in front', 'cold3'], ['Your 3-bet got 4-bet', 'vs4'], ['Limped, then raised', 'vs_iso']] },
];
const GROUP_OF = {};
for (const g of CHART_GROUPS) for (const [, k] of g.items) GROUP_OF[k] = g;

let matchupCache = null;
function matchups() {
  if (matchupCache) return matchupCache;
  const M = [
    ['AA vs KK', 'AsAh', 'KK'], ['AKs vs QQ', 'AsKs', 'QQ'], ['AKo vs QQ', 'AsKd', 'QQ'], ['AKo vs 22', 'AsKd', '22'],
    ['JTs vs 22', 'JsTs', '22'], ['QQ vs 77', 'QsQh', '77'], ['AKo vs AQo (dominated)', 'AsKd', 'AQo'], ['KQo vs AJo', 'KsQd', 'AJo'],
    ['87s vs AA', '8s7s', 'AA'], ['76s vs AKo', '7s6s', 'AKo'], ['72o vs random hand', '7s2d', null], ['AA vs random hand', 'AsAh', null],
  ];
  const ALL = classToCombo(parseRange('22+, A2+, K2+, Q2+, J2+, T2+, 92+, 82+, 72+, 62+, 52+, 42+, 32'));
  matchupCache = M.map(([name, a, b], i) => {
    const hero = parseCards(a);
    const r = b ? classToCombo(parseRange(b)) : ALL;
    const eq = equityVsRanges(hero, [], [r], 6000, 99 + i);
    return [name, eq];
  });
  return matchupCache;
}

export class LearnView {
  constructor(app) { this.app = app; this.page = 'welcome'; this.chartKey = 'rfi_UTG'; }

  open(opts = {}) {
    if (opts.module) this.page = 'lesson:' + opts.module;
    if (opts.chart) { this.page = 'charts'; this.chartKey = opts.chart; }
  }

  mount(root) {
    this.root = root;
    root.innerHTML = `<div class="layout-learn"><aside class="left scroll" id="ln-nav"></aside><section class="learn-main scroll" id="ln-main"></section></div>`;
    this.renderNav();
    this.renderPage();
  }

  renderNav() {
    const item = (id, ic, label, sub = '') => `<button class="mod ${this.page === id ? 'on' : ''}" data-p="${id}"><span class="ic">${ic}</span><span class="txt"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
    $('#ln-nav', this.root).innerHTML = `
      ${item('welcome', '👋', 'Start here', 'How pokerd works')}
      ${item('charts', '🟥', 'Preflop charts', 'Every preflop spot')}
      ${item('math', '🧮', 'Poker math', 'Pot odds, outs, MDF')}
      ${item('opponents', '🎭', 'Opponent types', 'Spot them, exploit them')}
      ${item('grading', '⚖️', 'How grading works', 'Ratings & EV model')}
      <div class="side-h"><span>Lessons</span></div>
      ${MODULES.map((m, i) => item('lesson:' + m.id, m.icon, `${i + 1}. ${m.title}`)).join('')}`;
    $('#ln-nav', this.root).querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { this.page = b.dataset.p; this.renderNav(); this.renderPage(); }));
  }

  renderPage() {
    const main = $('#ln-main', this.root);
    main.scrollTop = 0;
    if (this.page === 'welcome') main.innerHTML = this.welcome();
    else if (this.page === 'charts') main.innerHTML = this.charts();
    else if (this.page === 'math') { main.innerHTML = '<div class="empty"><span class="spinner"></span> Running the numbers…</div>'; setTimeout(() => { main.innerHTML = this.math(); }, 20); }
    else if (this.page === 'opponents') main.innerHTML = this.opponents();
    else if (this.page === 'grading') main.innerHTML = this.grading();
    else if (this.page.startsWith('lesson:')) main.innerHTML = this.lesson(this.page.slice(7));
    main.querySelectorAll('[data-chart]').forEach((b) => b.addEventListener('click', () => { this.chartKey = b.dataset.chart; this.page = 'charts'; this.renderNav(); this.renderPage(); }));
    main.querySelectorAll('[data-train]').forEach((b) => b.addEventListener('click', () => this.app.go('train', { module: b.dataset.train })));
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => this.app.go(b.dataset.go)));
  }

  welcome() {
    return `<div class="welcome"><h1>Welcome to pokerd ♠</h1>
      <div class="lead">A trainer for no-limit hold'em cash games — built around the situations that come up most at a 7–10 handed $1/$2 table. You're graded on the <b>quality of your decisions</b>, not on whether the cards cooperated.</div>
      <div class="steps">
        <div><b>1 · Train spots</b>One decision at a time, graded instantly with the math and a rule of thumb. Start with <i>Opening the Pot</i> and work down the curriculum — it's ordered 80/20: most common and most costly spots first.</div>
        <div><b>2 · Play hands</b>Full hands against a table of bots with distinct personalities. Every decision you make is graded, and you get a full review with everyone's cards at the end.</div>
        <div><b>3 · Learn & look up</b>Preflop charts for every spot, a poker-math cheat sheet and opponent profiles. Charts are linked from the feedback whenever you need them.</div>
      </div>
      <h2>How a "spot" is defined</h2>
      <div class="lesson-sec"><p>Preflop spots are defined by <b>what happened before you</b> (folded to you, limpers, a raise, a raise + callers, a 3-bet) and <b>your position</b>, adjusted for <b>who raised</b> (a Nit's raise is not a Maniac's raise) and the raise size. Postflop spots are grouped by <b>street</b> and <b>role</b> (you were the preflop raiser or the caller, heads-up or multiway), then explained using board texture, your hand class (value / medium / draw / air) and the opponent type.</p></div>
      <h2>The four opponent types you'll face</h2>
      <div class="lesson-sec"><p>${Object.values(PROFILES).map((p) => `${p.emoji} <b>${p.name}</b> — ${esc(p.blurb)}`).join('<br>')}</p></div>
      <h2>Ratings</h2>
      <div class="lesson-sec"><p><span class="rtext-best">★ Best</span> · <span class="rtext-good">✓ Good</span> (close to best, or a mixed-strategy spot) · <span class="rtext-inaccuracy">?! Inaccuracy</span> (small loss) · <span class="rtext-mistake">? Mistake</span> · <span class="rtext-blunder">?? Blunder</span> (costly). Good decisions earn XP and build your streak; your results (win/loss) are tracked separately so you can see luck vs. skill.</p></div>
      <h2>Keyboard</h2>
      <div class="lesson-sec"><p><kbd>F</kbd> fold · <kbd>C</kbd> check / call · <kbd>R</kbd> bet / raise · <kbd>1</kbd>–<kbd>5</kbd> pick a size · <kbd>Enter</kbd> next spot / next hand</p></div>
      <div class="btnrow" style="margin-top:18px"><button class="btn primary" data-train="rfi">Start training: Opening the Pot →</button><button class="btn" data-go="play">Play a few hands</button></div></div>`;
  }

  charts() {
    const key = this.chartKey in CHARTS ? this.chartKey : 'rfi_UTG';
    const chart = CHARTS[key];
    const grp = GROUP_OF[key] || CHART_GROUPS[0];
    const p = chartPercents(chart);
    const callIsCheck = !!chart.callRest;
    const labels = callIsCheck ? { raise: 'Raise', call: 'Check', fold: null } : grp.labels;
    const picks = CHART_GROUPS.map((g) => `<div class="panel-h" style="margin-top:12px">${g.title}</div><div class="chart-pick">${g.items.map(([lab, k]) => `<button class="${k === key ? 'on' : ''}" data-chart="${k}">${lab}</button>`).join('')}</div>`).join('');
    const rText = rangeToText(chart.raise, 0.5), cText = callIsCheck ? '' : rangeToText(chart.call, 0.5);
    return `<h1>Preflop charts</h1><div class="lead">Baseline ranges for 9-handed cash games, 100bb deep, ~3bb opens. Simplified from solver solutions and adjusted for live play (rake, multiway pots, tighter 3-betting). Split cells are mixed: either action is fine.</div>
      <div class="chart-wrap">
        <div>
          <h2 style="margin-top:0">${esc(chart.label)}</h2>
          ${chartGridHTML(chart, { size: 'big', callIsCheck })}
          ${legendHTML(labels, callIsCheck)}
        </div>
        <div>
          <div class="card-box"><div class="kv">
            <div>${labels.raise}</div><div>${p.raise.toFixed(1)}% of hands</div>
            ${callIsCheck ? '' : `<div>${labels.call}</div><div>${p.call.toFixed(1)}% of hands</div>`}
            <div>Total played</div><div>${callIsCheck ? '100% (checking is free)' : p.play.toFixed(1) + '%'}</div>
          </div></div>
          <div class="card-box"><b>Why:</b> ${esc(chart.note)}</div>
          <div class="card-box"><div class="panel-h">${labels.raise} (≥50%)</div><div style="font-size:12.5px">${rText || '—'}</div>${cText ? `<div class="panel-h" style="margin-top:10px">${labels.call} (≥50%)</div><div style="font-size:12.5px">${cText}</div>` : ''}</div>
          ${picks}
        </div>
      </div>`;
  }

  math() {
    const sizes = [[0.25, '¼ pot'], [0.33, '⅓ pot'], [0.5, '½ pot'], [0.66, '⅔ pot'], [0.75, '¾ pot'], [1, 'Pot'], [1.5, '1.5x pot'], [2, '2x pot']];
    const potRows = sizes.map(([b, lab]) => `<tr><td>${lab}</td><td>${(100 * b / (1 + 2 * b)).toFixed(0)}%</td><td>${(100 / (1 + b)).toFixed(0)}%</td><td>${(100 * b / (1 + b)).toFixed(0)}%</td></tr>`).join('');
    const outs = [[4, 'Gutshot'], [6, 'Two overcards'], [8, 'Open-ended straight draw'], [9, 'Flush draw'], [12, 'Flush draw + gutshot'], [15, 'Flush draw + open-ender']];
    const outsRows = outs.map(([o, lab]) => {
      const t = o / 47, rv = o / 46, both = 1 - ((47 - o) / 47) * ((46 - o) / 46);
      return `<tr><td>${o}</td><td>${lab}</td><td>${(100 * t).toFixed(0)}%</td><td>${(100 * rv).toFixed(0)}%</td><td>${(100 * both).toFixed(0)}%</td><td class="muted">${o * 2}% / ${o * 4 - (o > 8 ? o - 8 : 0)}%</td></tr>`;
    }).join('');
    const mu = matchups().map(([n, e]) => `<tr><td>${n}</td><td>${(100 * e).toFixed(0)}%</td><td>${(100 * (1 - e)).toFixed(0)}%</td></tr>`).join('');
    return `<h1>Poker math cheat sheet</h1><div class="lead">The handful of numbers that decide most spots. You don't need to be exact at the table — learn the shapes.</div>
      <h2>Pot odds, MDF and bluffing math</h2>
      <table class="cheat"><tr><th>Bet size</th><th>Caller needs equity</th><th>MDF (defend at least)</th><th>Bluff works if they fold</th></tr>${potRows}</table>
      <div class="lesson-sec"><p><b>Pot odds:</b> need = call ÷ (pot after their bet + your call). <b>MDF</b> = pot ÷ (pot + bet): fold more than this and they can profitably bet any two cards. <b>A pure bluff</b> breaks even if they fold bet ÷ (pot + bet) of the time.</p></div>
      <h2>Outs → equity</h2>
      <table class="cheat"><tr><th>Outs</th><th>Typical draw</th><th>Turn (1 card)</th><th>River (1 card)</th><th>Flop → river</th><th>Rule of 2 / 4</th></tr>${outsRows}</table>
      <div class="lesson-sec"><p><b>Rule of 2 &amp; 4:</b> one card to come ≈ outs × 2%; two cards to come (only if you're all-in or will see both cards) ≈ outs × 4% (subtract a bit above 8 outs). Facing a bet with more streets to come, use the one-card number plus your implied odds.</p></div>
      <h2>Preflop matchups (computed by the engine)</h2>
      <table class="cheat"><tr><th>Matchup</th><th>First hand</th><th>Second</th></tr>${mu}</table>
      <h2>Handy facts</h2>
      <div class="lesson-sec"><p>
        • Flopping a set (or better) with a pocket pair: <b>~12%</b> (1 in 8.5). Set-mining needs stacks ≥ 15–20x the call.<br>
        • An unpaired hand flops at least a pair <b>~32%</b> of the time — you miss two-thirds of flops.<br>
        • Suited vs. offsuit adds only <b>~2–4%</b> equity. Suitedness matters, but less than people think.<br>
        • Being dealt AA: 1 in 221 · any pocket pair: 1 in 17 · AK: 1 in 83.<br>
        • Two suited cards flop a flush draw ~11%, a made flush &lt;1%.<br>
        • <b>SPR</b> (stack-to-pot ratio) on the flop: under ~3, top pair is usually good enough to get it all in; over ~10, you want two pair or better to play for stacks.</p></div>`;
  }

  opponents() {
    return `<h1>Opponent types</h1><div class="lead">At low stakes, adjusting to the player matters as much as the theory. Every bot in pokerd plays one of these styles consistently — and the grading accounts for it.</div>
      ${Object.values(PROFILES).map((p) => `<div class="prof-card" style="--tc:${p.color}"><div class="em">${p.emoji}</div><div><b style="font-size:16px">${p.name}</b> <span class="muted">· ${p.stats}</span><div style="margin-top:4px">${esc(p.blurb)}</div><ul>${p.exploit.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>`).join('')}
      <div class="lesson-sec"><h4>Spotting them live</h4><p>🐟 limps a lot, calls raises with weak hands and shows down second pair · 🪨 folds almost everything, then shows up with AA/KK when they play · 🦈 raises or folds preflop, c-bets thoughtfully, sizes sensibly · 🔥 raises constantly, bets big on scary cards, shows up with air. When you don't know a player yet, treat them as a typical loose-passive live player: value-bet a lot and bluff less.</p></div>`;
  }

  grading() {
    return `<h1>How grading works</h1><div class="lead">Every decision is compared against a model of good play. The model is an approximation — think of it as a strong coach, not an oracle.</div>
      <div class="lesson-sec"><h4>Preflop: charts</h4><p>Your hand is looked up in the chart for the exact spot (position, action in front, who raised and how big). Charts contain mixed strategies: if the chart plays a hand both ways, either choice is rated Best/Good. Deviations are rated by how far your hand is from where that action is normal — a borderline error is an Inaccuracy; folding AA is a Blunder.</p></div>
      <div class="lesson-sec"><h4>Postflop: estimated EV</h4><p>For each option (check, bet sizes, call, raise, fold) pokerd estimates the expected value in dollars:<br>
        1. <b>Their range</b> is tracked through the hand — every action they took narrows it, according to their player type.<br>
        2. <b>Your equity</b> against every hand in that range is computed exactly (river) or by simulation (flop/turn).<br>
        3. <b>Their response</b> to a bet or raise (fold / call / raise) comes from the same model that drives the bots, so fold equity reflects that player's style.<br>
        4. With cards to come, your equity is scaled by an <b>equity-realization</b> factor (position, hand type, implied odds vs. this opponent).<br>
        The rating is based on how much EV you gave up relative to the pot: ≤5% Good, ≤13% Inaccuracy, ≤30% Mistake, more = Blunder.</p></div>
      <div class="lesson-sec"><h4>Results vs. decisions</h4><p>After each spot the hand is played out (opponents play their style; you auto-play the recommended line) so you can see how it went. Your <b>Progress</b> page tracks actual results against EV — over hundreds of hands the luck washes out.</p></div>
      <div class="lesson-sec"><h4>Limits</h4><p>Stacks are 100bb, the game is 9-handed $1/$2. The postflop model looks one street ahead and approximates the rest; multiway spots are simplified further. Treat close calls (Good vs. Best) as "both fine" and focus on the Mistakes and Blunders.</p></div>`;
  }

  lesson(id) {
    const m = MODULE_BY_ID[id];
    if (!m) return '';
    const idx = MODULES.indexOf(m) + 1;
    const charts = {
      rfi: ['rfi_UTG', 'rfi_HJ', 'rfi_CO', 'rfi_BTN'], limpers: ['limp_EP', 'limp_LP', 'limp_BB'], bb_defense: ['bb_vs_EP', 'bb_vs_CO', 'bb_vs_BTN'],
      vs_open: ['cold_vs_EP', 'cold_vs_MP_btn', 'sb_vs_CO'], vs_3bet: ['vs3_EP', 'vs3_LP'], squeeze: ['sqz_IP', 'sqz_BB'], bvb: ['rfi_SB', 'bb_vs_SB', 'bb_vs_sblimp'], vs_4bet: ['vs4', 'cold3'],
    }[id] || [];
    const st = this.app.progress.stat(id);
    return `<h1>${m.icon} ${idx}. ${m.title}</h1><div class="lead">${esc(m.why)}</div>
      ${m.lesson.map(([h, t]) => `<div class="lesson-sec"><h4>${h}</h4><p>${colorizeCards(t)}</p></div>`).join('')}
      <h2>Common mistakes</h2><ul class="mistakes">${m.mistakes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      ${charts.length ? `<h2>Related charts</h2><div class="chart-pick">${charts.map((k) => `<button data-chart="${k}">${esc(CHARTS[k].label)}</button>`).join('')}</div>` : ''}
      <div class="btnrow" style="margin-top:18px"><button class="btn primary" data-train="${id}">Practice this module →</button>${st ? `<span class="muted" style="align-self:center">${st.n} decisions · mastery ${Math.round(st.mastery)}%</span>` : ''}</div>`;
  }
}

export { CHART_GROUPS };
