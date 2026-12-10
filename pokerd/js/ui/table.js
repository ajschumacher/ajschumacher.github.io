// Renders a Game onto the oval table, plus the action log.
import { PROFILES } from '../strategy/profiles.js';
import { cardHTML, backHTML, money, esc, cardsText } from './dom.js';
import { RATINGS } from '../strategy/preflop.js';

const SLOT_ANGLES = [90, 130, 170, 210, 250, 290, 330, 10, 50];
const rad = (d) => (d * Math.PI) / 180;

export function seatXY(slot) {
  const t = rad(SLOT_ANGLES[slot]);
  return { x: 50 + 45 * Math.cos(t), y: 50 + 41 * Math.sin(t) };
}
function betXY(slot) {
  const t = rad(SLOT_ANGLES[slot]);
  return { x: 50 + 29 * Math.cos(t), y: 49 + 24.5 * Math.sin(t) };
}
function dealerXY(slot) {
  const t = rad(SLOT_ANGLES[slot] + 17);
  return { x: 50 + 35 * Math.cos(t), y: 50 + 31 * Math.sin(t) };
}

function chipClass(amount) { return amount >= 100 ? 'black' : amount >= 20 ? 'blue' : ''; }

// opts: { heroIdx, reveal (bool|Set of seats), tags: {seat: {text, cls}}, winners: [], handNames: {}, showFolded, acting }
export function renderTable(container, game, opts = {}) {
  if (!container) return;
  const heroIdx = opts.heroIdx ?? 0;
  const n = game.n;
  const revealAll = opts.reveal === true;
  const revealSet = opts.reveal instanceof Set ? opts.reveal : null;
  const winners = new Set(opts.winners || []);
  const parts = [];
  parts.push('<div class="felt"><div class="felt-logo">pokerd · $1/$2 NL</div></div>');
  // center
  const collected = game.handOver ? game.pot() : game.potBeforeStreet();
  const total = game.pot();
  const board = opts.board || game.board;
  const slots = [];
  for (let i = 0; i < 5; i++) slots.push(board[i] !== undefined ? cardHTML(board[i]) : '<div class="slot"></div>');
  parts.push(`<div class="center"><div class="pot">Pot ${money(total)}${total !== collected && collected > 0 ? ` <small>· ${money(collected)} + bets</small>` : ''}</div><div class="board">${slots.join('')}</div></div>`);
  for (let s = 0; s < n; s++) {
    const seat = game.seats[s];
    const slot = (s - heroIdx + n) % n;
    const { x, y } = seatXY(slot);
    const prof = PROFILES[seat.type];
    const isHero = s === heroIdx;
    const showCards = isHero || revealAll || (revealSet && revealSet.has(s));
    let hole = '';
    if (seat.hole) {
      if (seat.folded && !isHero && !(opts.showFolded && showCards)) hole = '';
      else if (showCards) hole = seat.hole.map((c) => cardHTML(c, isHero ? '' : 'sm', seat.folded ? 'dim' : '')).join('');
      else hole = backHTML('sm') + backHTML('sm');
    }
    const tag = opts.tags && opts.tags[s];
    const cls = ['seat', isHero ? 'hero' : '', seat.folded ? 'folded' : '', opts.acting === s ? 'acting' : '', winners.has(s) ? 'winner' : ''].join(' ');
    const avatar = isHero ? '🙂' : prof ? prof.emoji : '👤';
    const title = isHero ? 'You' : prof ? `${prof.name}: ${prof.blurb}` : '';
    parts.push(`<div class="${cls}" style="left:${x}%;top:${y}%;--tc:${isHero ? '#c9a646' : prof ? prof.color : '#3b4b60'}" title="${esc(title)}">
      <div class="hole">${hole}</div>
      <div class="pbox">
        <div class="avatar">${avatar}</div>
        <div class="nm">${esc(seat.name)}</div>
        <div class="stk">${seat.allIn && !game.handOver ? 'ALL-IN' : money(seat.stack)}<span class="ty">${!isHero && prof ? prof.short : ''}</span></div>
        <div class="postag ${seat.pos === 'BTN' ? 'btn' : ''}">${seat.pos}</div>
        ${tag ? `<div class="act-tag ${tag.cls || ''}">${esc(tag.text)}</div>` : ''}
      </div>
      ${opts.handNames && opts.handNames[s] ? `<div class="handname">${esc(opts.handNames[s])}</div>` : ''}
    </div>`);
    if (seat.bet > 0 && !game.handOver) {
      const b = betXY(slot);
      parts.push(`<div class="bet" style="left:${b.x}%;top:${b.y}%"><span class="chipstack ${chipClass(seat.bet)}"></span>${money(seat.bet)}</div>`);
    }
    if (s === game.button) {
      const d = dealerXY(slot);
      parts.push(`<div class="dealer" style="left:${d.x}%;top:${d.y}%">D</div>`);
    }
  }
  container.innerHTML = parts.join('');
}

// Last action of each seat on the current street -> small tag
export function actionTags(game) {
  const tags = {};
  for (const e of game.log) {
    if (e.seat === undefined || e.action === 'post') continue;
    if (e.street !== game.street && !(game.handOver)) continue;
    tags[e.seat] = { text: actionShort(e), cls: 'a-' + e.action };
  }
  if (game.handOver) for (const k of Object.keys(tags)) if (game.seats[k].folded) tags[k] = { text: 'Fold', cls: 'a-fold' };
  return tags;
}
function actionShort(e) {
  switch (e.action) {
    case 'fold': return 'Fold';
    case 'check': return 'Check';
    case 'call': return e.allIn ? 'All-in' : 'Call';
    case 'bet': return e.allIn ? 'All-in' : 'Bet';
    case 'raise': return e.allIn ? 'All-in' : 'Raise';
    default: return e.action;
  }
}

export function actionText(e, you = false) {
  const ai = e.allIn ? ' (all-in)' : '';
  const s = you ? '' : 's';
  switch (e.action) {
    case 'post': return `post${s} ${e.what} ${money(e.amount)}`;
    case 'fold': return `fold${s}`;
    case 'check': return `check${s}`;
    case 'call': return `call${s} ${money(e.amount)}${ai}`;
    case 'bet': return `bet${s} ${money(e.to)}${ai}`;
    case 'raise': return `raise${s} to ${money(e.to)}${ai}`;
    default: return e.action;
  }
}

// Human summary of the action after a given log index: "Turn 7♦: Ida checks, you check · River A♠: ..."
export function lineSummary(game, fromIdx) {
  const names = ['Preflop', 'Flop', 'Turn', 'River'];
  const parts = [];
  let cur = null;
  for (let i = fromIdx; i < game.log.length; i++) {
    const e = game.log[i];
    if (e.action === 'deal') { cur = { head: `${names[e.street]} ${cardsText(e.board.slice(e.street === 1 ? 0 : -1))}`, acts: [] }; parts.push(cur); continue; }
    if (e.seat === undefined || e.action === 'post' || e.action === 'end') continue;
    if (!cur) { cur = { head: '', acts: [] }; parts.push(cur); }
    const seat = game.seats[e.seat];
    if (e.action === 'fold' && !seat.isHero) {
      const last = cur.acts[cur.acts.length - 1];
      if (last && last.folds) { last.folds++; continue; }
      cur.acts.push({ folds: 1, name: esc(seat.name), toString() { return this.folds > 1 ? `${this.folds} players fold` : `${this.name} folds`; } });
      continue;
    }
    cur.acts.push(`${seat.isHero ? 'you' : esc(seat.name)} ${actionText(e, seat.isHero)}`);
  }
  return parts.filter((p) => p.acts.length || p.head).map((p) => (p.head ? p.head + ': ' : '') + (p.acts.join(', ') || 'no action')).join(' · ');
}

// ratings: Map(logIndex -> rating id)
export function renderLog(game, opts = {}) {
  const out = [];
  const names = ['Preflop', 'Flop', 'Turn', 'River'];
  let st = -1;
  game.log.forEach((e, i) => {
    if (e.action === 'end') return;
    if (e.action === 'deal') {
      st = e.street;
      out.push(`<div class="st-h">${names[st]} ${cardsText(e.board.slice(st === 1 ? 0 : e.board.length - 1))} <span class="muted" style="text-transform:none;letter-spacing:0">pot ${money(e.pot)}</span></div>`);
      return;
    }
    if (st === -1) { st = 0; out.push('<div class="st-h">Preflop</div>'); }
    if (e.action === 'post' && !opts.showPosts) return;
    if (e.action === 'fold' && opts.hideFolds && !game.seats[e.seat].isHero) {
      const last = out[out.length - 1];
      if (last && last.startsWith('<div class="ln fold-run"')) {
        const m = last.match(/data-n="(\d+)" data-p="([^"]*)"/);
        const n = +m[1] + 1, ps = m[2] + ', ' + e.pos;
        out[out.length - 1] = `<div class="ln fold-run" data-n="${n}" data-p="${ps}"><span class="who">${n} fold</span><span class="what f">${ps}</span></div>`;
      } else out.push(`<div class="ln fold-run" data-n="1" data-p="${e.pos}"><span class="who">${e.pos}</span><span class="what f">${esc(game.seats[e.seat].name)} folds</span></div>`);
      return;
    }
    const seat = game.seats[e.seat];
    const prof = PROFILES[seat.type];
    const r = opts.ratings && opts.ratings.get(i);
    const rt = r ? `<span class="rt rtext-${r}">${RATINGS[r].icon} ${RATINGS[r].label}</span>` : '';
    const wcls = e.action === 'raise' || e.action === 'bet' ? 'r' : e.action === 'fold' ? 'f' : '';
    out.push(`<div class="ln ${seat.isHero ? 'hero' : ''}"><span class="who">${e.pos}</span><span>${seat.isHero ? '<b>You</b>' : esc(seat.name) + (prof ? ' ' + prof.emoji : '')} <span class="what ${wcls}">${actionText(e, seat.isHero)}</span></span>${rt}</div>`);
  });
  if (game.handOver && game.results) {
    const res = game.results;
    out.push('<div class="st-h">Result</div>');
    for (const p of res.pots) {
      const w = p.winners.map((i) => (game.seats[i].isHero ? '<b>You</b>' : esc(game.seats[i].name))).join(' & ');
      out.push(`<div class="ln"><span>${w} win${p.winners.length > 1 ? '' : 's'} ${money(p.amount)}${res.showdown && res.hands[p.winners[0]] ? ' with ' + esc(res.hands[p.winners[0]]) : ''}</span></div>`);
    }
  }
  return `<div class="log">${out.join('')}</div>`;
}

// One-line description of how we got here (for the banner)
export function spotDescription(game, heroIdx = 0) {
  const hero = game.seats[heroIdx];
  const pre = game.log.filter((e) => e.street === 0 && e.seat !== undefined && e.action !== 'post' && e.action !== 'fold');
  const bits = pre.map((e) => `${e.seat === heroIdx ? 'you' : e.pos} ${e.action === 'raise' ? (e === pre.find((x) => x.action === 'raise') ? 'raise' : 're-raise') : e.action === 'call' ? (pre.slice(0, pre.indexOf(e)).some((x) => x.action === 'raise') ? 'call' : 'limp') : e.action}`);
  let s = `You're in the <b>${hero.pos}</b>. `;
  if (game.street === 0) s += bits.length ? bits.join(', ') + '.' : 'Folded to you.';
  else {
    const names = ['', 'Flop', 'Turn', 'River'];
    s += `${names[game.street]}, ${game.active().length} players, pot ${money(game.pot())}.`;
  }
  return s;
}
