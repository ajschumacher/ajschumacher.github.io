// Persistent progress: XP/levels, streaks, per-module mastery, leak detection, results vs EV.
import { MODULES, masteryTier } from './modules.js';

const KEY = 'pokerd.v1';

export const LEVEL_TITLES = [
  [1, 'Fish'], [2, 'Donkey'], [3, 'Tourist'], [4, 'Weekend Warrior'], [5, 'Rounder'], [7, 'Grinder'],
  [9, 'Regular'], [12, 'Shark'], [15, 'Crusher'], [19, 'High Roller'], [24, 'Legend'],
];

function fresh() {
  return {
    version: 1,
    settings: { fourColor: true, focusClose: true, showOdds: true, speed: 'normal', unlockAll: false },
    xp: 0, streak: 0, bestStreak: 0,
    modules: {},
    history: [],
    results: { spotNet: 0, spotEV: 0, spotN: 0, handNet: 0, hands: 0, curve: [] },
    created: Date.now(),
  };
}

export class Progress {
  constructor() {
    this.listeners = [];
    try { this.s = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { this.s = fresh(); }
    const f = fresh();
    for (const k of Object.keys(f)) if (this.s[k] === undefined) this.s[k] = f[k];
    this.s.settings = { ...f.settings, ...this.s.settings };
    this.s.results = { ...f.results, ...this.s.results };
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* storage full or disabled */ } this.listeners.forEach((fn) => fn()); }
  onChange(fn) { this.listeners.push(fn); }
  get settings() { return this.s.settings; }
  setSetting(k, v) { this.s.settings[k] = v; this.save(); }
  reset() { const st = this.s.settings; this.s = fresh(); this.s.settings = st; this.save(); }

  // ---- levels ----
  static xpForLevel(n) { return 40 * n * (n - 1); }
  get level() { let n = 1; while (Progress.xpForLevel(n + 1) <= this.s.xp) n++; return n; }
  get title() { let t = LEVEL_TITLES[0][1]; for (const [lv, name] of LEVEL_TITLES) if (this.level >= lv) t = name; return t; }
  levelProgress() {
    const n = this.level, a = Progress.xpForLevel(n), b = Progress.xpForLevel(n + 1);
    return { level: n, title: this.title, into: this.s.xp - a, need: b - a, frac: (this.s.xp - a) / (b - a) };
  }

  // ---- recording ----
  // a = analysis result; extra = { mode: 'spot'|'hand', tendency, result, ev }
  record(a, extra = {}) {
    const before = this.level;
    const m = (this.s.modules[a.family] ||= { n: 0, mastery: 0, counts: {}, evLoss: 0, sub: {} });
    m.n++;
    const alpha = Math.max(0.1, 1 / m.n);
    m.mastery = m.n === 1 ? a.points : m.mastery * (1 - alpha) + a.points * alpha;
    m.counts[a.rating] = (m.counts[a.rating] || 0) + 1;
    if (a.evLossBB) m.evLoss += a.evLossBB;
    const sk = a.subKey || 'other';
    const sub = (m.sub[sk] ||= { n: 0, mastery: 0 });
    sub.n++;
    const sa = Math.max(0.15, 1 / sub.n);
    sub.mastery = sub.n === 1 ? a.points : sub.mastery * (1 - sa) + a.points * sa;

    const good = a.rating === 'best' || a.rating === 'good';
    let gained = Math.round(a.points / 10);
    if (good) { this.s.streak++; if (this.s.streak % 5 === 0) gained += 5; } else this.s.streak = 0;
    this.s.bestStreak = Math.max(this.s.bestStreak, this.s.streak);
    if (extra.retry) gained = 0;
    this.s.xp += gained;
    this.s.history.push({
      t: Date.now(), module: a.family, subKey: sk, rating: a.rating, points: a.points, evLossBB: a.evLossBB || 0,
      mode: extra.mode || 'spot', tendency: extra.tendency || null, title: stripTags(a.title), hand: a.hole, chosen: a.chosen, best: a.best,
    });
    if (this.s.history.length > 600) this.s.history.splice(0, this.s.history.length - 600);
    this.save();
    return { gained, levelUp: this.level > before, level: this.level, streak: this.s.streak };
  }

  recordSpotResult(net, ev) {
    const r = this.s.results;
    r.spotNet += net; r.spotN++;
    if (Number.isFinite(ev)) r.spotEV += ev;
    r.curve.push([Math.round(r.spotNet * 100) / 100, Math.round(r.spotEV * 100) / 100]);
    if (r.curve.length > 400) r.curve.splice(0, r.curve.length - 400);
    this.save();
  }
  recordHand(net) { this.s.results.handNet += net; this.s.results.hands++; this.save(); }

  // ---- module access ----
  stat(id) { return this.s.modules[id]; }
  tier(id) { return masteryTier(this.s.modules[id]); }
  isUnlocked(id) {
    if (this.s.settings.unlockAll) return true;
    const i = MODULES.findIndex((m) => m.id === id);
    if (i <= 0) return true;
    if (this.s.modules[id] && this.s.modules[id].n > 0) return true;
    if (this.s.unlocked && this.s.unlocked[id]) return true;
    const prev = MODULES[i - 1];
    return this.tier(prev.id).stars >= 1;
  }
  unlock(id) { (this.s.unlocked ||= {})[id] = true; this.save(); }
  recommended() {
    for (const m of MODULES) if (this.isUnlocked(m.id) && this.tier(m.id).stars < 1) return m.id;
    return null;
  }
  // Smart practice: frequent spots where you're weakest
  pickSmart(rng = Math.random) {
    const opts = MODULES.filter((m) => this.isUnlocked(m.id));
    let tot = 0;
    const ws = opts.map((m) => {
      const st = this.s.modules[m.id];
      const mastery = st ? st.mastery : 50;
      let w = m.freq * Math.pow(1.25 - mastery / 100, 2);
      if (!st || st.n < 8) w *= 1.6;
      tot += w;
      return w;
    });
    let r = rng() * tot;
    for (let i = 0; i < opts.length; i++) { r -= ws[i]; if (r <= 0) return opts[i].id; }
    return opts[0].id;
  }

  // ---- stats ----
  accuracy(filter = () => true, last = 200) {
    const h = this.s.history.filter(filter).slice(-last);
    if (!h.length) return null;
    return h.reduce((a, x) => a + x.points, 0) / h.length;
  }
  todayCount() {
    const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    return this.s.history.filter((x) => x.t >= d0.getTime()).length;
  }
  leaks() {
    const out = [];
    const byKey = {};
    for (const x of this.s.history.slice(-300)) {
      if (!x.tendency) continue;
      const k = x.module + '|' + x.tendency;
      (byKey[k] ||= { module: x.module, tendency: x.tendency, n: 0, loss: 0 }).n++;
      byKey[k].loss += x.evLossBB || 0;
    }
    const totals = {};
    for (const x of this.s.history.slice(-300)) totals[x.module] = (totals[x.module] || 0) + 1;
    for (const v of Object.values(byKey)) {
      if (v.n < 3) continue;
      out.push({ ...v, rate: v.n / (totals[v.module] || 1) });
    }
    out.sort((a, b) => b.n * (1 + b.rate) - a.n * (1 + a.rate));
    return out.slice(0, 5);
  }
}

function stripTags(s) { return String(s || '').replace(/<[^>]+>/g, ''); }

// How did the hero deviate? (for leak detection)
export function tendencyOf(a) {
  if (a.rating === 'best' || a.rating === 'good') return null;
  const ch = (a.chosenKind || catOf(a.chosen)), be = (a.bestKind || catOf(a.best));
  const aggr = (k) => k === 'bet' || k === 'raise';
  if (ch === 'fold' && be !== 'fold') return 'tight';
  if (be === 'fold' && ch !== 'fold') return 'loose';
  if (!aggr(ch) && aggr(be)) return 'passive';
  if (aggr(ch) && !aggr(be)) return 'aggressive';
  if (aggr(ch) && aggr(be)) return 'sizing';
  return null;
}
function catOf(label) {
  const l = String(label || '').toLowerCase();
  if (l.startsWith('fold')) return 'fold';
  if (l.startsWith('check')) return 'check';
  if (l.startsWith('call') || l.startsWith('limp') || l.startsWith('over-limp') || l.startsWith('complete')) return 'call';
  if (l.startsWith('bet') || l.startsWith('all-in')) return 'bet';
  return 'raise';
}

export const TENDENCY_TEXT = {
  tight: 'Folding too much', loose: 'Continuing too light', passive: 'Too passive (missing bets/raises)',
  aggressive: 'Too aggressive (betting/raising when you should check/call)', sizing: 'Bet sizing',
};
