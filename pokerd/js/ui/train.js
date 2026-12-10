// Spot Trainer: one decision at a time, graded instantly.
import { MODULES, MODULE_BY_ID } from '../trainer/modules.js';
import { buildSpot } from '../trainer/scenarios.js';
import { tendencyOf } from '../trainer/progress.js';
import { Game } from '../engine/game.js';
import { PROFILES } from '../strategy/profiles.js';
import { showdownShares } from '../engine/equity.js';
import { describeScore, evaluate } from '../engine/evaluator.js';
import { renderTable, renderLog, actionTags, spotDescription, lineSummary } from './table.js';
import { Controls } from './controls.js';
import { feedbackHTML } from './feedback.js';
import { $, el, esc, sleep, nextFrame, money, signedMoney, cardsText, toast } from './dom.js';

const SPEED = { fast: 140, normal: 330, slow: 650 };

export function replayGames(final) {
  // Rebuild the hand from the start, yielding a Game after each action (for animation)
  const players = final.seats.map((s) => ({ name: s.name, type: s.type, isHero: s.isHero, stack: s.startStack }));
  const g = new Game({ players, sb: final.sbAmt, bb: final.bbAmt });
  const holes = {};
  final.seats.forEach((s, i) => { holes[i] = s.hole; });
  g.startHand({ button: final.button, holes, board: final.fullBoard });
  const steps = [];
  for (const e of final.log) {
    if (e.seat === undefined || e.action === 'post') continue;
    steps.push({ type: e.action === 'bet' ? 'raise' : e.action, to: e.to });
  }
  return { g, steps };
}

export class TrainView {
  constructor(app) {
    this.app = app;
    this.progress = app.progress;
    this.selected = 'smart';
    this.spot = null;
    this.state = 'idle';
    this.token = 0;
    document.addEventListener('keydown', (e) => {
      if (this.app.view !== this) return;
      if (this.state === 'feedback' && (e.key === 'Enter' || e.key === ' ' || e.key === 'n' || e.key === 'N')) { e.preventDefault(); this.next(); }
    });
  }

  mount(root) {
    root.innerHTML = `<div class="layout-train">
      <aside class="left scroll" id="tr-mods"></aside>
      <section class="table-area">
        <div class="banner" id="tr-banner"></div>
        <div class="table-wrap"><div class="table" id="tr-table"></div></div>
        <div class="controls" id="tr-controls"></div>
      </section>
      <aside class="right scroll" id="tr-side"></aside>
    </div>`;
    this.root = root;
    this.controls = new Controls($('#tr-controls', root), { onAction: (a) => this.onHeroAction(a), showOdds: () => this.progress.settings.showOdds });
    this.renderModules();
    // resume an undecided spot; otherwise deal a fresh one
    if (this.spot && (this.state === 'decide' || this.state === 'replay')) this.present(++this.token);
    else this.next();
  }

  leave() { this.token++; if (this.state === 'loading' || this.state === 'analyzing') this.state = 'idle'; }

  renderModules() {
    const box = $('#tr-mods', this.root);
    if (!box) return;
    const rec = this.progress.recommended();
    const items = MODULES.map((m, i) => {
      const st = this.progress.stat(m.id);
      const tier = this.progress.tier(m.id);
      const unlocked = this.progress.isUnlocked(m.id);
      const mast = st ? Math.round(st.mastery) : 0;
      return `<button class="mod ${this.selected === m.id ? 'on' : ''} ${unlocked ? '' : 'locked'}" data-m="${m.id}" title="${esc(m.why)}">
        <span class="ic">${unlocked ? m.icon : '🔒'}</span>
        <span class="txt"><b>${i + 1}. ${m.title}</b><small>${st ? `${st.n} played · ${mast}%` : m.sub}</small> ${tier.stars ? `<span class="stars">${'★'.repeat(tier.stars)}</span>` : ''}
        <div class="bar"><i style="width:${mast}%"></i></div></span>
        ${rec === m.id ? '<span class="rec">NEXT</span>' : ''}
      </button>`;
    }).join('');
    box.innerHTML = `<button class="smart ${this.selected === 'smart' ? 'on' : ''}" data-m="smart"><span class="ic">⭐</span><span class="txt"><b>Smart Practice</b><small>Mixes unlocked spots, weighted to common ones you miss most</small></span></button>
      <div class="side-h"><span>Curriculum</span><small>80/20 order</small></div>${items}`;
    box.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.m;
      if (id !== 'smart' && !this.progress.isUnlocked(id)) {
        if (!confirm(`"${MODULE_BY_ID[id].title}" unlocks when you reach Bronze (★) in the previous module.\n\nSkip ahead anyway?`)) return;
        this.progress.unlock(id);
      }
      this.selected = id;
      this.renderModules();
      this.next();
    }));
  }

  async next() {
    const tok = ++this.token;
    this.state = 'loading';
    this.controls.wait('<span class="spinner"></span> Dealing…');
    let moduleId = this.selected === 'smart' ? this.progress.pickSmart() : this.selected;
    await nextFrame();
    let spot;
    try { spot = buildSpot(moduleId, { focusClose: this.progress.settings.focusClose }); } catch (err) { console.error(err); moduleId = 'rfi'; spot = buildSpot('rfi'); }
    if (tok !== this.token) return;
    this.spot = { ...spot, moduleId, start: spot.runner.clone(), retry: false };
    await this.present(tok);
  }

  retry() {
    if (!this.spot) return;
    const start = this.spot.start;
    this.spot = { ...this.spot, runner: start.clone(), retry: true };
    this.present(++this.token);
  }

  async present(tok) {
    this.winners = []; this.handNames = {};
    const runner = this.spot.runner;
    const g = runner.game;
    const mod = MODULE_BY_ID[this.spot.moduleId];
    $('#tr-banner', this.root).innerHTML = `<span class="chip">${mod.icon} ${mod.title}${this.selected === 'smart' ? ' · Smart' : ''}</span><span class="desc">${spotDescription(g)}</span>${this.spot.retry ? '<span class="chip" style="color:#9fd">Retry — no XP</span>' : ''}`;
    this.renderSideInfo();
    // animate the action leading up to the decision
    const table = $('#tr-table', this.root);
    const speed = SPEED[this.progress.settings.speed] || SPEED.normal;
    const { g: rg, steps } = replayGames(g);
    rg.seats.forEach((s, i) => { s.hole = g.seats[i].hole; });
    renderTable(table, rg, { acting: rg.toAct });
    this.state = 'replay';
    const fast = steps.length > 10 ? speed * 0.6 : speed;
    for (const st of steps) {
      await sleep(fast);
      if (tok !== this.token) return;
      rg.act(st);
      renderTable(table, rg, { tags: actionTags(rg), acting: rg.handOver ? -1 : rg.toAct });
    }
    if (tok !== this.token) return;
    this.redraw();
    this.state = 'decide';
    this.controls.show(g, 0);
  }

  redraw() {
    const g = this.spot.runner.game;
    const reveal = this.state === 'done' ? true : false;
    renderTable($('#tr-table', this.root), g, { tags: actionTags(g), acting: g.handOver ? -1 : g.toAct, reveal, showFolded: reveal, winners: this.winners || [], handNames: this.handNames || {} });
  }

  renderSideInfo() {
    const g = this.spot.runner.game;
    const mod = MODULE_BY_ID[this.spot.moduleId];
    const vill = g.seats.filter((s) => !s.isHero && !s.folded);
    const vlist = vill.slice(0, 6).map((s) => {
      const p = PROFILES[s.type];
      return `<div class="villain" style="--tc:${p.color}"><span class="em">${p.emoji}</span><div><b>${esc(s.name)}</b> · ${s.pos} · ${p.name}<small>${esc(p.blurb)}</small></div></div>`;
    }).join('');
    $('#tr-side', this.root).innerHTML = `
      <div class="panel-h">Your decision</div>
      <div class="card-box"><b>${mod.icon} ${mod.title}</b><div class="muted" style="font-size:12.5px;margin-top:3px">${esc(mod.why)}</div></div>
      <div class="panel-h">Players still in</div>
      <div class="card-box"><div class="villain-list">${vlist || '<span class="muted">Only the blinds behind you.</span>'}</div></div>
      <div class="panel-h">Action</div>
      <div class="card-box">${renderLog(g, { hideFolds: true })}</div>
      <div class="note">Shortcuts: <kbd>F</kbd> fold · <kbd>C</kbd> check/call · <kbd>R</kbd> bet/raise · <kbd>1</kbd>–<kbd>5</kbd> sizes · <kbd>Enter</kbd> next</div>`;
  }

  async onHeroAction(action) {
    const tok = this.token;
    this.state = 'analyzing';
    this.controls.wait('<span class="spinner"></span> Evaluating your decision…');
    const side = $('#tr-side', this.root);
    side.innerHTML = '<div class="card-box"><span class="spinner"></span> Crunching the numbers…</div>';
    await nextFrame();
    const runner = this.spot.runner;
    const g = runner.game;
    const decisionStack = g.seats[0].stack;
    let a;
    try { a = runner.analyze(action); } catch (err) { console.error(err); side.innerHTML = `<div class="card-box">Analysis failed: ${esc(err.message)}</div>`; return; }
    if (tok !== this.token) return;
    const tendency = tendencyOf(a);
    const rec = this.progress.record(a, { mode: 'spot', tendency, retry: this.spot.retry });
    this.app.updateHeader();
    if (rec.levelUp) toast(`🎉 Level up! You're now level ${rec.level}: ${this.progress.title}`);
    this.lastAnalysis = a;
    side.innerHTML = feedbackHTML(a, { gained: rec.gained, streak: rec.streak }) +
      `<div class="card-box" id="tr-result"><div class="panel-h">Run it out</div><span class="spinner"></span> Playing out the hand…</div>
       <div class="btnrow" style="margin-top:4px">
         <button class="btn primary" id="tr-next">Next spot <kbd>Enter</kbd></button>
         ${a.rating !== 'best' ? '<button class="btn" id="tr-retry">↺ Retry this spot</button>' : ''}
         <button class="btn" id="tr-lesson">📖 Lesson</button>
       </div>`;
    side.scrollTop = 0;
    $('#tr-next', side).onclick = () => this.next();
    const rb = $('#tr-retry', side); if (rb) rb.onclick = () => this.retry();
    $('#tr-lesson', side).onclick = () => this.app.go('learn', { module: a.family });
    side.querySelectorAll('[data-open-chart]').forEach((x) => x.addEventListener('click', (e) => { e.preventDefault(); this.app.go('learn', { chart: x.dataset.openChart }); }));
    this.renderModules();
    this.state = 'feedback';
    this.controls.wait('Review the feedback → press <kbd>Enter</kbd> for the next spot');
    // play out the rest of the hand for fun (bots follow their style, you auto-play the best move)
    await this.playOut(action, decisionStack, a, tok);
  }

  async playOut(action, decisionStack, a, tok) {
    const runner = this.spot.runner;
    const g = runner.game;
    const table = $('#tr-table', this.root);
    const speed = (SPEED[this.progress.settings.speed] || SPEED.normal) * 0.8;
    const heroFolded = action.type === 'fold';
    const startIdx = g.log.length + 1; // skip the hero's own decision
    try {
      runner.apply(action);
      renderTable(table, g, { tags: actionTags(g), acting: g.handOver ? -1 : g.toAct });
      let guard = 0;
      while (!g.handOver && guard++ < 60 && !heroFolded) {
        await sleep(speed);
        if (tok !== this.token) return;
        if (runner.heroToAct()) runner.apply(runner.bestAction()); else runner.botAct();
        renderTable(table, g, { tags: actionTags(g), acting: g.handOver ? -1 : g.toAct });
      }
    } catch (err) { console.error(err); }
    if (tok !== this.token) return;
    const box = $('#tr-result', this.root);
    if (!box) return;
    const hero = g.seats[0];
    const vill = g.seats.filter((s) => !s.isHero && !s.folded);
    const fb = g.fullBoard;
    // everything revealed
    this.handNames = {};
    for (const s of g.seats) if (s.hole && (!s.folded || s.isHero)) this.handNames[s.idx] = describeScore(evaluate(s.hole.concat(fb))).replace(/,.*$/, '');
    let html = '';
    if (heroFolded) {
      const hs = showdownShares([hero.hole, ...vill.map((v) => v.hole)], fb);
      const would = hs[0] >= 0.999 ? '<span class="pos">you would have won</span>' : hs[0] > 0 ? 'you would have split' : '<span class="neg">you would have lost</span>';
      html = `<div class="rl">You folded. ${vill.map((v) => `${esc(v.name)} had ${cardsText(v.hole)}`).join(', ')}.</div>
        <div class="rl muted">Board would have run out ${cardsText(fb)} — ${would} at showdown.</div>`;
      this.winners = [];
    } else {
      const net = hero.stack - decisionStack;
      const won = g.results ? g.results.won : [];
      this.winners = g.seats.filter((s) => won[s.idx] > 0).map((s) => s.idx);
      const showdown = g.results && g.results.showdown;
      html = `<div class="rl"><span class="big ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${signedMoney(net)}</span> <span class="muted">from this decision on</span></div>
        ${lineSummary(g, startIdx) ? `<div class="rl muted">${lineSummary(g, startIdx)}</div>` : ''}
        <div class="rl">${vill.length ? vill.map((v) => `${esc(v.name)}: ${cardsText(v.hole)}`).join(' · ') : 'Everyone folded.'}</div>
        ${showdown ? `<div class="rl muted">Showdown on ${cardsText(g.board)} — ${this.winners.includes(0) ? 'you win' : 'you lose'}${g.results.hands[0] ? ' with ' + esc(g.results.hands[0]) : ''}.</div>` : ''}`;
      if (a.street > 0 && Number.isFinite(a.chosenEV)) {
        const luck = net - a.chosenEV;
        html += `<div class="rl muted">EV of your play ≈ ${signedMoney(a.chosenEV)} · luck this time ${signedMoney(luck)}</div>`;
        if (!this.spot.retry) this.progress.recordSpotResult(net, a.chosenEV);
      }
      html += '<div class="note">After your decision, opponents played their style and you auto-played the recommended line.</div>';
    }
    box.innerHTML = `<div class="panel-h">Run it out</div><div class="result-box">${html}</div>`;
    this.state = 'feedback';
    renderTable(table, g, { tags: actionTags(g), reveal: true, showFolded: false, winners: this.winners, handNames: this.handNames, board: g.handOver || heroFolded ? fb : g.board });
    this.app.updateHeader();
  }
}
