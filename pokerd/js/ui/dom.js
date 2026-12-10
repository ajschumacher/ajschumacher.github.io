// Small DOM + formatting helpers shared by the views.
import { RANKS, SUITS, SUIT_SYMBOL } from '../engine/cards.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export const money = (x) => {
  const v = Math.round(x * 100) / 100;
  const a = Math.abs(v);
  const s = Number.isInteger(a) ? String(a) : a.toFixed(a < 10 ? 2 : 1);
  return (v < 0 ? '−$' : '$') + s;
};
export const signedMoney = (x) => (x > 0 ? '+' : '') + money(x);
export const bbs = (x, bb = 2) => (Math.round((x / bb) * 10) / 10).toString() + 'bb';
export const pct = (x) => (100 * x).toFixed(0) + '%';

// ---- cards ----
export function cardHTML(c, size = '', extra = '') {
  if (c === null || c === undefined) return `<div class="card back ${size}"></div>`;
  const r = RANKS[c >> 2], s = SUITS[c & 3];
  const rk = r === 'T' ? '10' : r;
  return `<div class="card s-${s} ${size} ${extra}"><span class="rk">${rk}</span><span class="st2">${SUIT_SYMBOL[c & 3]}</span><span class="st">${SUIT_SYMBOL[c & 3]}</span></div>`;
}
export function backHTML(size = '') { return `<div class="card back ${size}"></div>`; }
export function miniCards(cs) { return cs.map((c) => cardHTML(c, 'mini')).join(''); }
// inline text form: A♠ K♥ with suit colors
export function cardText(c) {
  const r = RANKS[c >> 2], s = SUITS[c & 3];
  return `<span class="suit-${s}">${r === 'T' ? '10' : r}${SUIT_SYMBOL[c & 3]}</span>`;
}
export function cardsText(cs) { return `<span class="cards-inline">${cs.map(cardText).join(' ')}</span>`; }

// Replace "A♠"-style text produced by the analyzer with colored spans
export function colorizeCards(html) {
  return String(html).replace(/(10|[2-9JQKA])([♣♦♥♠])/g, (m, r, s) => {
    const k = { '♣': 'c', '♦': 'd', '♥': 'h', '♠': 's' }[s];
    return `<span class="suit-${k}">${r}${s}</span>`;
  });
}

export function toast(text) {
  const n = el(`<div class="xp-pop">${text}</div>`);
  document.body.appendChild(n);
  setTimeout(() => n.remove(), 1700);
}
