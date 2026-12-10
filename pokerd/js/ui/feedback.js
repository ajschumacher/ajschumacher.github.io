// Feedback / review rendering: rating, EV comparison, chart frequencies, numbers, explanations, tips.
import { CHARTS } from '../strategy/charts.js';
import { RATINGS } from '../strategy/preflop.js';
import { CLASS_NAME } from '../engine/cards.js';
import { money, pct, colorizeCards, esc } from './dom.js';

export const RATING_COLOR = { best: 'var(--best)', good: 'var(--good)', inaccuracy: 'var(--inacc)', mistake: 'var(--mistake)', blunder: 'var(--blunder)' };

export function cellBackground(r, c, callIsCheck = false) {
  const f = Math.max(0, 1 - r - c);
  const R = 'var(--raise)', C = callIsCheck ? 'var(--check)' : 'var(--call)', F = 'var(--fold)';
  const a = r * 100, b = (r + c) * 100;
  if (f >= 0.999) return F;
  if (r >= 0.999) return R;
  if (c >= 0.999) return C;
  return `linear-gradient(90deg, ${R} 0 ${a}%, ${C} ${a}% ${b}%, ${F} ${b}% 100%)`;
}

export function chartGridHTML(chart, { highlight = -1, size = '', callIsCheck = false } = {}) {
  const cells = [];
  for (let id = 0; id < 169; id++) {
    const r = chart.raise[id], c = chart.call[id];
    const tip = `${CLASS_NAME[id]}: raise ${pct(r)}, ${callIsCheck ? 'check' : 'call'} ${pct(c)}, fold ${pct(Math.max(0, 1 - r - c))}`;
    cells.push(`<div class="c ${id === highlight ? 'hl' : ''}" style="background:${cellBackground(r, c, callIsCheck)}" title="${tip}">${size === 'mini' ? '' : CLASS_NAME[id]}</div>`);
  }
  return `<div class="grid13 ${size}">${cells.join('')}</div>`;
}

export function legendHTML(labels = { raise: 'Raise', call: 'Call', fold: 'Fold' }, callIsCheck = false) {
  return `<div class="legend"><span><i style="background:var(--raise)"></i>${labels.raise}</span><span><i style="background:${callIsCheck ? 'var(--check)' : 'var(--call)'}"></i>${labels.call}</span>${labels.fold ? `<span><i style="background:var(--fold)"></i>${labels.fold}</span>` : ''}<span class="muted">Split cells = mixed: either action is fine.</span></div>`;
}

export function ratingBadge(r, big = true) {
  const R = RATINGS[r];
  return `<span class="rbadge ${R.cls}" ${big ? '' : 'style="font-size:13px;padding:4px 9px"'}><span class="ic">${R.icon}</span>${R.label}</span>`;
}

function evRows(a, bb) {
  const opts = a.options || [];
  const evs = opts.map((o) => o.ev);
  const lo = Math.min(0, ...evs), hi = Math.max(0, ...evs);
  const span = hi - lo || 1;
  const z = ((0 - lo) / span) * 100;
  const bestKey = a.bestKey;
  return opts.slice().sort((x, y) => y.ev - x.ev).map((o) => {
    const v = ((o.ev - lo) / span) * 100;
    const left = Math.min(z, v), w = Math.max(1.5, Math.abs(v - z));
    const isBest = o.key === bestKey, isChosen = o.key === a.chosenKey;
    const col = isBest ? 'var(--best)' : o.ev < 0 ? 'var(--blunder)' : isChosen ? 'var(--inacc)' : '#5b7089';
    return `<div class="evrow ${isBest ? 'best' : ''} ${isChosen ? 'chosen' : ''}">
      <span class="lab">${isBest ? '★ ' : ''}${esc(o.label)}${isChosen ? ' <span class="muted">(you)</span>' : ''}</span>
      <span class="track"><i style="left:${left}%;width:${w}%;background:${col}"></i></span>
      <span class="val" title="${(o.ev / bb).toFixed(2)}bb">${o.ev >= 0 ? '+' : ''}${money(o.ev)}</span>
      <span class="detail">${esc(o.detail || '')}</span>
    </div>`;
  }).join('');
}

// a: analysis; extra: { gained, streak, levelUp, compact }
export function feedbackHTML(a, extra = {}) {
  const parts = [];
  const bb = 2;
  parts.push(`<div class="fb-head">${ratingBadge(a.rating)}${extra.gained !== undefined ? `<div class="xp"><b>+${extra.gained} XP</b><br>${extra.streak ? `🔥 ${extra.streak} streak` : ''}</div>` : ''}</div>`);
  parts.push(`<div class="verdict">${colorizeCards(a.verdict)}</div>`);
  parts.push(`<div class="cmp"><div><small>You</small><b>${esc(a.chosen)}</b></div><div><small>Best</small><b>${esc(a.best)}</b></div></div>`);
  if (a.street === 0) {
    const f = a.freqs;
    const chart = CHARTS[a.chartKey];
    const lab = a.actWord || { raise: 'Raise', call: 'Call', fold: 'Fold' };
    const callIsCheck = lab.call === 'Check';
    parts.push(`<div class="card-box"><div class="panel-h">Chart for ${a.handName} here <span>${esc(chart.label || '')}</span></div>
      <div class="freqbar">${f.raise > 0.001 ? `<div class="fr" style="width:${f.raise * 100}%">${f.raise >= 0.12 ? lab.raise + ' ' + pct(f.raise) : ''}</div>` : ''}${f.call > 0.001 ? `<div class="fc" style="width:${f.call * 100}%;${callIsCheck ? 'background:var(--check)' : ''}">${f.call >= 0.12 ? lab.call + ' ' + pct(f.call) : ''}</div>` : ''}${f.fold > 0.001 ? `<div class="ff" style="width:${f.fold * 100}%">${f.fold >= 0.12 ? 'Fold ' + pct(f.fold) : ''}</div>` : ''}</div>
      <div style="display:grid;grid-template-columns:150px 1fr;gap:12px;align-items:center;margin-top:8px">
        ${chartGridHTML(chart, { highlight: a.cls, size: 'mini', callIsCheck })}
        <div class="note" style="margin:0">Your hand is outlined. ${esc(chart.note || '')}<br><a href="#" data-open-chart="${a.chartKey}">Open full chart →</a></div>
      </div></div>`);
  } else {
    parts.push(`<div class="card-box"><div class="panel-h">Estimated value of each option <span title="EV = average chips you win from this point compared with folding (0)">EV ⓘ</span></div><div class="evrows">${evRows(a, bb)}</div>
      <div class="note">EV = average $ won from here vs. folding, using their likely range and how this player type responds. Estimates — close options are both fine.</div></div>`);
  }
  if (a.numbers && a.numbers.length) parts.push(`<div class="card-box"><div class="panel-h">Key numbers</div><div class="kv">${a.numbers.map((n) => `<div>${esc(n.label)}</div><div>${colorizeCards(n.value)}</div>`).join('')}</div></div>`);
  if (a.lines && a.lines.length) parts.push(`<div class="card-box lines">${a.lines.map((l) => `<p>${colorizeCards(l)}</p>`).join('')}</div>`);
  if (a.tips && a.tips.length) parts.push(`<div class="card-box"><div class="panel-h">Rules of thumb</div><ul class="tips">${a.tips.map((t) => `<li>${colorizeCards(t)}</li>`).join('')}</ul></div>`);
  return parts.join('');
}
