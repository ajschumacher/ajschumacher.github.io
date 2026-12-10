import { buildSpot, BUILDER_IDS } from '../js/trainer/scenarios.js';
import { makeRng } from '../js/engine/rng.js';
import { cardsStr } from '../js/engine/cards.js';
const strip = (s) => String(s).replace(/<[^>]+>/g, '');
const rng = makeRng(12345);
const only = typeof scriptArgs !== 'undefined' && scriptArgs.length ? scriptArgs : BUILDER_IDS;
for (const id of only) {
  for (let rep = 0; rep < 3; rep++) {
    const t0 = Date.now();
    const spot = buildSpot(id, { rng });
    const t1 = Date.now();
    const r = spot.runner;
    const g = r.game;
    const hero = g.seats[0];
    const L = g.legal(0);
    const act = L.toCall > 0 ? { type: 'call' } : { type: 'check' };
    const a = r.analyze(act);
    const t2 = Date.now();
    const log = g.log.filter(e => e.action !== 'post' && e.action !== 'deal' && e.action !== 'fold').map(e => `${e.pos}:${e.action}${e.to ? ' ' + e.to : ''}`).join(', ');
    print(`\n[${id}] build ${t1 - t0}ms (tries ${spot.attempts}) analyze ${t2 - t1}ms | hero ${hero.pos} ${cardsStr(hero.hole)} | board ${cardsStr(g.board)} | pot ${g.pot()} | ${log}`);
    print('  ' + strip(a.title) + ' => best: ' + a.best + ' | chosen(' + a.chosen + ') rating ' + a.rating);
    if (a.options) for (const o of a.options) print(`     ${o.label.padEnd(22)} EV ${o.ev.toFixed(2).padStart(7)}  ${strip(o.detail)}`);
    else print('     freqs ' + JSON.stringify(a.freqs) + ' chart ' + a.chartKey);
    for (const n of a.numbers) print('     # ' + n.label + ': ' + strip(n.value));
    if (rep === 0) for (const l of a.lines) print('     > ' + strip(l));
    const vill = g.seats.filter(s => !s.folded && !s.isHero).map(s => `${s.pos}(${s.type}) ${cardsStr(s.hole)}`).join('; ');
    print('     villains: ' + vill);
  }
}
