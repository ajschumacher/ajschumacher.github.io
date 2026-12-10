// Progress dashboard: level, accuracy, mastery per module, leaks, luck vs skill, settings.
import { MODULES, MODULE_BY_ID } from '../trainer/modules.js';
import { TENDENCY_TEXT } from '../trainer/progress.js';
import { RATINGS } from '../strategy/preflop.js';
import { RATING_COLOR } from './feedback.js';
import { $, esc, money, signedMoney } from './dom.js';

export class ProgressView {
  constructor(app) { this.app = app; }

  mount(root) {
    this.root = root;
    const P = this.app.progress;
    const s = P.s;
    const lp = P.levelProgress();
    const total = Object.values(s.modules).reduce((a, m) => a + m.n, 0);
    const acc = P.accuracy(() => true, 100);
    const r = s.results;
    const luck = r.spotNet - r.spotEV;
    const rows = MODULES.map((m, i) => {
      const st = s.modules[m.id];
      const tier = P.tier(m.id);
      const c = st ? st.counts : {};
      const n = st ? st.n : 0;
      const dist = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'].map((k) => `<i style="width:${n ? (100 * (c[k] || 0)) / n : 0}%;background:${RATING_COLOR[k]}" title="${RATINGS[k].label}: ${c[k] || 0}"></i>`).join('');
      return `<tr><td>${m.icon} ${i + 1}. ${m.title}${P.isUnlocked(m.id) ? '' : ' <span class="muted">🔒</span>'}</td><td>${n}</td>
        <td><span class="mbar"><i style="width:${st ? st.mastery : 0}%"></i></span> ${st ? Math.round(st.mastery) + '%' : '—'}</td>
        <td><span style="color:var(--accent)">${'★'.repeat(tier.stars)}${'☆'.repeat(3 - tier.stars)}</span> <span class="muted">${tier.label}</span></td>
        <td>${n ? `<span class="dist">${dist}</span>` : '—'}</td>
        <td>${st && n && m.street !== 'pre' ? (st.evLoss / n).toFixed(2) + 'bb' : '<span class="muted" title="Preflop spots are graded against charts">chart</span>'}</td>
        <td><button class="btn small" data-train="${m.id}">Practice</button></td></tr>`;
    }).join('');
    const leaks = P.leaks();
    const leakHTML = leaks.length ? leaks.map((l) => {
      const m = MODULE_BY_ID[l.module];
      return `<div class="leak"><span style="font-size:18px">${m ? m.icon : '•'}</span><div><b>${m ? m.title : l.module}</b><br><span class="muted">${TENDENCY_TEXT[l.tendency] || l.tendency}</span></div><span class="n">${l.n}× · ${l.loss.toFixed(1)}bb</span><button class="btn small" data-train="${l.module}">Drill</button></div>`;
    }).join('') : '<div class="empty">No clear leaks yet — keep playing. Leaks appear after a few repeated mistakes of the same kind.</div>';
    const recent = s.history.slice(-14).reverse().map((h) => `<div class="hist-row"><span class="rtext-${h.rating}" style="font-weight:800">${RATINGS[h.rating].icon}</span><span>${esc(h.title)}<br><span class="muted">${esc(h.hand || '')} · you: ${esc(h.chosen || '')}${h.rating !== 'best' ? ` · best: ${esc(h.best || '')}` : ''}</span></span><span class="muted">${h.mode === 'hand' ? 'hand' : 'spot'}</span></div>`).join('') || '<div class="empty">No decisions yet.</div>';
    root.innerHTML = `<div class="prog-main scroll">
      <h1 style="margin:0">Your progress</h1>
      <div class="kpis">
        <div class="kpi"><small>Level</small><b>${lp.level}</b><span>${esc(lp.title)} · ${s.xp} XP (${lp.need - lp.into} to next)</span></div>
        <div class="kpi"><small>Decisions</small><b>${total}</b><span>${P.todayCount()} today</span></div>
        <div class="kpi"><small>Accuracy (last 100)</small><b>${acc === null ? '—' : Math.round(acc) + '%'}</b><span>like chess accuracy: 100 = always best</span></div>
        <div class="kpi"><small>Best streak</small><b>${s.bestStreak}</b><span>current 🔥 ${s.streak}</span></div>
        <div class="kpi"><small>Hands played</small><b>${r.hands}</b><span>net ${signedMoney(r.handNet)}</span></div>
      </div>
      <h2>Curriculum mastery</h2>
      <div class="card-box" style="padding:4px 10px"><table class="mtable"><tr><th>Module</th><th>Played</th><th>Mastery</th><th>Tier</th><th>Ratings</th><th>EV lost / decision</th><th></th></tr>${rows}</table></div>
      <div class="two-col">
        <div><h2>Leaks to fix</h2><div class="card-box">${leakHTML}</div>
          <h2>Luck vs. skill (postflop spots)</h2><div class="card-box">${this.curve(r)}
            <div class="kv" style="margin-top:8px"><div>Actual results</div><div>${signedMoney(r.spotNet)}</div><div>Expected (EV of your decisions)</div><div>${signedMoney(r.spotEV)}</div><div>Luck</div><div class="${luck >= 0 ? 'pos' : 'neg'}">${signedMoney(luck)}</div></div>
            <div class="note">Gold = what actually happened; green = what your decisions were worth on average. Over time, they converge.</div></div></div>
        <div><h2>Recent decisions</h2><div class="card-box">${recent}</div>
          <h2>Settings</h2><div class="card-box">
            ${this.toggle('fourColor', 'Four-color deck (♦ blue, ♣ green)')}
            ${this.toggle('focusClose', 'Preflop drills focus on close decisions (fewer obvious folds)')}
            ${this.toggle('showOdds', 'Show pot odds / SPR helper while deciding')}
            ${this.toggle('unlockAll', 'Unlock all modules')}
            <div class="toggle"><span>Animation speed</span><select id="pg-speed" style="margin-left:auto;background:var(--panel3);color:var(--text);border:1px solid var(--border2);border-radius:6px;padding:4px">${['fast', 'normal', 'slow'].map((x) => `<option ${P.settings.speed === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
            <div class="btnrow" style="margin-top:12px"><button class="btn small" id="pg-reset">Reset all progress</button></div>
          </div></div>
      </div></div>`;
    root.querySelectorAll('[data-train]').forEach((b) => b.addEventListener('click', () => this.app.go('train', { module: b.dataset.train })));
    root.querySelectorAll('[data-set]').forEach((c) => c.addEventListener('change', () => { P.setSetting(c.dataset.set, c.checked); this.app.applySettings(); this.mount(root); }));
    $('#pg-speed', root).onchange = (e) => P.setSetting('speed', e.target.value);
    $('#pg-reset', root).onclick = () => { if (confirm('Reset all XP, stats and history? Settings are kept.')) { P.reset(); this.app.updateHeader(); this.mount(root); } };
  }

  toggle(key, label) {
    return `<div class="toggle"><input type="checkbox" id="set-${key}" data-set="${key}" ${this.app.progress.settings[key] ? 'checked' : ''}><label for="set-${key}">${label}</label></div>`;
  }

  curve(r) {
    const c = r.curve;
    if (c.length < 2) return '<div class="empty">Play some postflop spots to see your luck curve.</div>';
    const W = 600, H = 180, pad = 24;
    const all = c.flat().concat([0]);
    const lo = Math.min(...all), hi = Math.max(...all);
    const span = hi - lo || 1;
    const X = (i) => pad + (i / (c.length - 1)) * (W - 2 * pad);
    const Y = (v) => H - pad - ((v - lo) / span) * (H - 2 * pad);
    const line = (k) => c.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[k]).toFixed(1)}`).join(' ');
    return `<svg class="curve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <line x1="${pad}" x2="${W - pad}" y1="${Y(0)}" y2="${Y(0)}" stroke="#33445a" stroke-dasharray="4 4"/>
      <path d="${line(1)}" fill="none" stroke="#27c26c" stroke-width="2.2"/>
      <path d="${line(0)}" fill="none" stroke="#f5c451" stroke-width="2.2"/>
      <text x="${pad}" y="14" fill="#8d9db1" font-size="11">${money(hi)}</text><text x="${pad}" y="${H - 6}" fill="#8d9db1" font-size="11">${money(lo)}</text>
    </svg>`;
  }
}
