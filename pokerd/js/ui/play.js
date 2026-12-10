// Play mode: full hands vs. a table of bots; every hero decision is graded; review at the end of the hand.
import { HandRunner } from '../trainer/runner.js';
import { tendencyOf } from '../trainer/progress.js';
import { PROFILES, LIVE_MIX, BOT_NAMES } from '../strategy/profiles.js';
import { RATINGS } from '../strategy/preflop.js';
import { weightedPick, shuffle, makeRng } from '../engine/rng.js';
import { describeScore, evaluate } from '../engine/evaluator.js';
import { renderTable, renderLog, actionTags, actionText } from './table.js';
import { Controls } from './controls.js';
import { feedbackHTML, ratingBadge, RATING_COLOR } from './feedback.js';
import { $, el, esc, sleep, nextFrame, money, signedMoney, cardsText, cardHTML, toast, pct } from './dom.js';

const SPEED = { fast: 220, normal: 520, slow: 900 };

export class PlayView {
  constructor(app) {
    this.app = app;
    this.progress = app.progress;
    this.rng = makeRng();
    this.lineup = null;
    this.button = Math.floor(Math.random() * 9);
    this.session = { hands: 0, net: 0, decisions: 0, points: 0 };
    this.handNo = 0;
    this.token = 0;
    this.heroResolve = null;
    this.reviewOpen = false;
    document.addEventListener('keydown', (e) => {
      if (this.app.view !== this) return;
      if (this.reviewOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.closeReview(true); }
      else if (this.state === 'between' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.newHand(); }
    });
  }

  newLineup() {
    const names = shuffle(BOT_NAMES.slice(), this.rng);
    this.lineup = Array.from({ length: 9 }, (_, i) => (i === 0
      ? { name: 'You', type: 'hero', isHero: true, stack: 200 }
      : { name: names[i], type: weightedPick(LIVE_MIX, this.rng), stack: 200 }));
  }

  mount(root) {
    root.innerHTML = `<div class="layout-play">
      <section class="table-area">
        <div class="banner" id="pl-banner"></div>
        <div class="table-wrap"><div class="table" id="pl-table"></div></div>
        <div class="controls" id="pl-controls"></div>
      </section>
      <aside class="right scroll" id="pl-side"></aside>
    </div>`;
    this.root = root;
    this.controls = new Controls($('#pl-controls', root), { onAction: (a) => this.heroResolve && this.heroResolve(a), showOdds: () => this.progress.settings.showOdds });
    if (!this.lineup) this.newLineup();
    if (this.runner && !this.runner.game.handOver) {
      // resume the hand in progress
      this.renderBanner(); this.redraw(); this.renderSide();
      this.loop(++this.token);
    } else this.newHand();
  }

  leave() { this.token++; this.closeReview(false); }

  speed() { return SPEED[this.progress.settings.speed] || SPEED.normal; }

  async newHand() {
    const tok = ++this.token;
    this.state = 'playing';
    this.closeReview(false);
    this.handNo++;
    this.button = (this.button + 1) % 9;
    const players = this.lineup.map((p) => ({ ...p, stack: 200 }));
    this.runner = HandRunner.create(players, 0, { button: this.button }, this.rng);
    this.decisions = []; // {logIndex, analysis, street}
    this.ratings = new Map();
    this.heroFolded = false;
    this.renderBanner();
    this.redraw();
    this.renderSide();
    await this.loop(tok);
  }

  renderBanner() {
    const g = this.runner.game;
    $('#pl-banner', this.root).innerHTML = `<span class="chip">🃏 Hand #${this.handNo}</span><span class="desc">You're in the <b>${g.seats[0].pos}</b>. Stacks reset to $200 (100bb) every hand.</span>
      <span style="margin-left:auto;display:flex;gap:6px"><button class="btn small" id="pl-newtable" title="Seat a new lineup of opponents">New table</button></span>`;
    $('#pl-newtable', this.root).onclick = () => { if (confirm('Seat a new lineup of opponents? (current hand is abandoned)')) { this.newLineup(); this.newHand(); } };
  }

  redraw(extra = {}) {
    const g = this.runner.game;
    renderTable($('#pl-table', this.root), g, { tags: actionTags(g), acting: g.handOver ? -1 : g.toAct, ...extra });
  }

  renderSide() {
    const g = this.runner.game;
    const s = this.session;
    const acc = s.decisions ? Math.round(s.points / s.decisions) + '%' : '—';
    const lineup = g.seats.filter((x) => !x.isHero).map((x) => {
      const p = PROFILES[x.type];
      return `<div class="villain" style="--tc:${p.color}"><span class="em">${p.emoji}</span><div><b>${esc(x.name)}</b> <span class="muted">· ${x.pos}</span><small>${p.name}</small></div></div>`;
    }).join('');
    const live = this.decisions.map((d) => `<div class="hist-row"><span>${RATINGS[d.analysis.rating].icon}</span><span>${['Pre', 'Flop', 'Turn', 'River'][d.street]}: ${esc(d.analysis.chosen)}</span><span class="rtext-${d.analysis.rating}" style="font-weight:800">${RATINGS[d.analysis.rating].label}</span></div>`).join('');
    $('#pl-side', this.root).innerHTML = `
      <div class="session"><div><small>Hands</small><b>${s.hands}</b></div><div><small>Session</small><b class="${s.net > 0 ? 'pos' : s.net < 0 ? 'neg' : ''}">${signedMoney(s.net)}</b></div><div><small>Accuracy</small><b>${acc}</b></div></div>
      ${this.progress.settings.liveRatings !== false && this.decisions.length ? `<div class="panel-h">Your decisions this hand</div><div class="card-box">${live}</div>` : ''}
      <div class="panel-h">Hand log</div>
      <div class="card-box">${renderLog(g, { hideFolds: true, ratings: this.progress.settings.liveRatings !== false ? this.ratings : null })}</div>
      <div class="panel-h">Table</div>
      <div class="card-box"><div class="villain-list">${lineup}</div></div>
      <div class="toggle"><input type="checkbox" id="pl-auto" ${this.progress.settings.autoDeal !== false ? 'checked' : ''}><label for="pl-auto">Auto-deal the next hand after a correct preflop fold</label></div>
      <div class="toggle"><input type="checkbox" id="pl-live" ${this.progress.settings.liveRatings !== false ? 'checked' : ''}><label for="pl-live">Show ratings during the hand</label></div>`;
    $('#pl-auto', this.root).onchange = (e) => this.progress.setSetting('autoDeal', e.target.checked);
    $('#pl-live', this.root).onchange = (e) => { this.progress.setSetting('liveRatings', e.target.checked); this.renderSide(); };
  }

  async loop(tok) {
    const r = this.runner, g = r.game;
    let guard = 0;
    while (!g.handOver && guard++ < 200) {
      if (tok !== this.token) return;
      if (r.heroToAct()) {
        this.redraw();
        this.controls.show(g, 0);
        const action = await new Promise((res) => { this.heroResolve = res; });
        this.heroResolve = null;
        if (tok !== this.token) return;
        this.controls.wait('<span class="spinner"></span>');
        await nextFrame();
        // grade the decision on a snapshot taken before acting
        let a = null;
        try { a = r.analyze(action); } catch (err) { console.error(err); }
        const logIndex = g.log.length;
        r.apply(action);
        if (a) {
          const rec = this.progress.record(a, { mode: 'hand', tendency: tendencyOf(a) });
          this.session.decisions++; this.session.points += a.points;
          this.decisions.push({ logIndex, analysis: a, street: a.street, gained: rec.gained });
          this.ratings.set(logIndex, a.rating);
          if (rec.levelUp) toast(`🎉 Level up! Level ${rec.level}: ${this.progress.title}`);
          this.app.updateHeader();
        }
        if (action.type === 'fold') this.heroFolded = true;
        this.renderSide();
        this.redraw();
      } else {
        this.controls.wait(`${esc(g.seats[g.toAct].name)} is thinking…`);
        await sleep(this.heroFolded ? Math.min(90, this.speed() / 4) : this.speed());
        if (tok !== this.token) return;
        r.botAct();
        this.redraw();
        this.renderSide();
      }
    }
    if (tok !== this.token) return;
    await this.endHand(tok);
  }

  async endHand(tok) {
    const r = this.runner, g = r.game;
    const net = g.results.net[0];
    this.session.hands++; this.session.net += net;
    this.progress.recordHand(net);
    const fb = g.fullBoard;
    const handNames = {};
    for (const s of g.seats) if (!s.folded) handNames[s.idx] = g.results.showdown ? describeScore(evaluate(s.hole.concat(g.board))).replace(/,.*$/, '') : '';
    const winners = g.seats.filter((s) => g.results.won[s.idx] > 0).map((s) => s.idx);
    this.redraw({ reveal: g.results.showdown ? new Set(g.seats.filter((s) => !s.folded).map((s) => s.idx)) : new Set(), winners, handNames });
    this.renderSide();
    this.state = 'between';
    const onlyGoodFold = this.decisions.length === 1 && this.decisions[0].street === 0 && this.heroFolded && ['best', 'good'].includes(this.decisions[0].analysis.rating);
    const noDecision = this.decisions.length === 0;
    if ((onlyGoodFold || noDecision) && this.progress.settings.autoDeal !== false) {
      this.controls.wait(`${onlyGoodFold ? `<span class="rtext-best">✓ ${esc(this.decisions[0].analysis.chosen)} — ${RATINGS[this.decisions[0].analysis.rating].label}.</span> ` : ''}${winners.map((w) => esc(g.seats[w].name)).join(' & ')} won ${money(g.results.pots.reduce((a, p) => a + p.amount, 0))}. Next hand… <button class="btn small" id="pl-review">Review</button> <button class="btn small" id="pl-hold">Pause</button>`);
      let held = false;
      $('#pl-hold', this.root).onclick = () => { held = true; this.controls.wait('Paused. <button class="btn small primary" id="pl-go">Deal next hand <kbd>Enter</kbd></button> <button class="btn small" id="pl-review2">Review</button>'); $('#pl-go', this.root).onclick = () => this.newHand(); $('#pl-review2', this.root).onclick = () => this.openReview(); };
      $('#pl-review', this.root).onclick = () => { held = true; this.openReview(); };
      await sleep(1500);
      if (tok !== this.token || held || this.reviewOpen) return;
      this.newHand();
      return;
    }
    this.controls.wait(`Hand over: <b class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${signedMoney(net)}</b> · <button class="btn small primary" id="pl-next">Deal next hand <kbd>Enter</kbd></button> <button class="btn small" id="pl-review">Review hand</button>`);
    $('#pl-next', this.root).onclick = () => this.newHand();
    $('#pl-review', this.root).onclick = () => this.openReview();
    await sleep(500);
    if (tok === this.token && this.decisions.length) this.openReview();
  }

  closeReview(dealNext) {
    const m = document.getElementById('review-modal');
    if (m) m.remove();
    const was = this.reviewOpen;
    this.reviewOpen = false;
    if (dealNext && was) this.newHand();
  }

  openReview() {
    const g = this.runner.game;
    const res = g.results;
    const net = res.net[0];
    const ds = this.decisions;
    const acc = ds.length ? Math.round(ds.reduce((a, d) => a + d.analysis.points, 0) / ds.length) : null;
    const evLost = ds.reduce((a, d) => a + (d.analysis.evLossBB || 0), 0);
    const worst = ds.slice().sort((x, y) => (x.analysis.points - y.analysis.points) || ((y.analysis.evLossBB || 0) - (x.analysis.evLossBB || 0)))[0];
    // all hands revealed
    const fb = g.fullBoard;
    const won = res.won;
    const hands = g.seats.map((s) => {
      const p = PROFILES[s.type];
      const desc = describeScore(evaluate(s.hole.concat(fb))).replace(/,.*$/, '');
      return `<div class="ph ${s.isHero ? 'hero' : ''} ${won[s.idx] > 0 ? 'win' : ''} ${s.folded ? 'out' : ''}">${cardHTML(s.hole[0], 'mini')}${cardHTML(s.hole[1], 'mini')}<div><b>${s.isHero ? 'You' : esc(s.name)}</b> <span class="muted">${s.pos}${p ? ' · ' + p.emoji : ''}</span><br><span class="muted" style="font-size:11px">${s.folded ? 'folded' : desc}${won[s.idx] > 0 ? ' · won ' + money(won[s.idx]) : ''}</span></div></div>`;
    }).join('');
    // timeline
    const names = ['Preflop', 'Flop', 'Turn', 'River'];
    const blocks = [];
    for (let st = 0; st <= 3; st++) {
      const entries = g.log.map((e, i) => ({ e, i })).filter(({ e }) => e.street === st && e.seat !== undefined && e.action !== 'post');
      if (!entries.length && st > 0 && !(g.board.length >= [0, 3, 4, 5][st])) continue;
      const boardNow = st === 0 ? [] : g.board.slice(0, [0, 3, 4, 5][st]);
      if (st > 0 && boardNow.length < [0, 3, 4, 5][st]) continue;
      const acts = entries.filter(({ e }) => !(e.action === 'fold' && !g.seats[e.seat].isHero)).map(({ e, i }) => {
        const d = ds.find((x) => x.logIndex === i);
        const seat = g.seats[e.seat];
        const who = seat.isHero ? '<b>You</b>' : esc(seat.name) + ' ' + (PROFILES[seat.type] ? PROFILES[seat.type].emoji : '');
        if (!d) return `<div class="ln"><span class="who">${e.pos}</span><span>${who} ${actionText(e, seat.isHero)}</span></div>`;
        const a = d.analysis;
        return `<div class="decision" style="--rc:${RATING_COLOR[a.rating]}">
          <div class="dh"><span class="tag" style="background:${RATING_COLOR[a.rating]}">${RATINGS[a.rating].icon} ${RATINGS[a.rating].label}</span><b>You ${actionText(e, true)}</b><span class="muted">${esc(a.title.replace(/<[^>]+>/g, ''))}</span><span class="more">details ▾</span></div>
          <div class="db"><div>${feedbackHTML(a)}</div><div></div></div>
        </div>`;
      }).join('');
      blocks.push(`<div class="street-blk"><h3>${names[st]} ${boardNow.length ? cardsText(boardNow) : ''}</h3><div class="log">${acts || '<span class="muted">No action.</span>'}</div></div>`);
    }
    const takeaway = worst && worst.analysis.rating !== 'best' && worst.analysis.rating !== 'good'
      ? `<div class="card-box" style="border-color:#5b4a1c;background:#231d0e"><div class="panel-h" style="color:var(--accent2)">Key takeaway</div><b>${names[worst.street]}: ${esc(worst.analysis.verdict.replace(/<[^>]+>/g, ''))}</b><div style="margin-top:6px">${(worst.analysis.tips || [])[0] || ''}</div></div>`
      : ds.length ? '<div class="card-box" style="border-color:#1f5a3a;background:#0f2219"><b class="rtext-best">Clean hand — every decision was solid.</b> Results come and go; decisions are what you control.</div>' : '';
    const modal = el(`<div class="modal-bg" id="review-modal"><div class="modal">
      <h2>Hand #${this.handNo} review</h2>
      <div class="sub">You were in the ${g.seats[0].pos} with ${cardsText(g.seats[0].hole)}. Board: ${cardsText(g.board.length ? g.board : [])}${g.board.length < 5 ? ` <span class="muted">(would have run out ${cardsText(fb)})</span>` : ''}</div>
      <div class="review-sum">
        <div><small>Result</small><b class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${signedMoney(net)}</b></div>
        <div><small>Decisions</small><b>${ds.length}</b></div>
        <div><small>Accuracy</small><b>${acc === null ? '—' : acc + '%'}</b></div>
        <div><small>Est. EV lost</small><b>${evLost.toFixed(1)}bb</b></div>
      </div>
      ${takeaway}
      <div class="panel-h">Everyone's cards</div>
      <div class="hands-row">${hands}</div>
      ${blocks.join('')}
      <div class="btnrow" style="margin-top:14px"><button class="btn primary" id="rv-next">Deal next hand <kbd>Enter</kbd></button><button class="btn" id="rv-close">Close</button></div>
    </div></div>`);
    document.body.appendChild(modal);
    this.reviewOpen = true;
    modal.querySelectorAll('.decision .dh').forEach((h) => h.addEventListener('click', () => h.parentElement.classList.toggle('open')));
    const firstBad = modal.querySelector('.decision');
    const decEls = [...modal.querySelectorAll('.decision')];
    decEls.forEach((d, i) => { const a = ds[i] && ds[i].analysis; if (a && !['best', 'good'].includes(a.rating)) d.classList.add('open'); });
    if (firstBad && !decEls.some((d) => d.classList.contains('open'))) firstBad.classList.add('open');
    modal.querySelectorAll('.decision .db').forEach((db) => {
      // move tips/lines into second column for readability
      const left = db.children[0], right = db.children[1];
      [...left.querySelectorAll('.card-box')].filter((n) => n.classList.contains('lines') || n.querySelector('.tips')).forEach((n) => right.appendChild(n));
    });
    modal.querySelectorAll('[data-open-chart]').forEach((x) => x.addEventListener('click', (e) => { e.preventDefault(); this.closeReview(false); this.app.go('learn', { chart: x.dataset.openChart }); }));
    $('#rv-next', modal).onclick = () => this.closeReview(true);
    $('#rv-close', modal).onclick = () => this.closeReview(false);
    modal.addEventListener('click', (e) => { if (e.target === modal) this.closeReview(false); });
  }
}
