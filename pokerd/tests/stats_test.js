import { buildSpot } from '../js/trainer/scenarios.js';
import { makeRng } from '../js/engine/rng.js';
import { HandRunner } from '../js/trainer/runner.js';
import { setupPlayers } from '../js/trainer/scenarios.js';
const rng = makeRng(777);
const mods = ['flop_cbet', 'flop_defend', 'turn', 'river', 'multiway'];
for (const id of mods) {
  const counts = {}; const byGroup = {}; let tb = 0, ta = 0; const n = 40;
  for (let i = 0; i < n; i++) {
    const t0 = Date.now();
    const spot = buildSpot(id, { rng });
    const t1 = Date.now();
    const r = spot.runner; const L = r.game.legal(0);
    const a = r.analyze(L.toCall > 0 ? { type: 'call' } : { type: 'check' });
    ta += Date.now() - t1; tb += t1 - t0;
    let best = a.options[0]; for (const o of a.options) if (o.ev > best.ev) best = o;
    const k = best.kind + (best.kind === 'bet' || best.kind === 'raise' ? (best.label.startsWith('All-in') ? '-allin' : '') : '');
    counts[k] = (counts[k] || 0) + 1;
    const gk = a.group + (L.toCall > 0 ? '/facing' : '/nobet');
    byGroup[gk] = byGroup[gk] || {}; byGroup[gk][k] = (byGroup[gk][k] || 0) + 1;
  }
  print(`\n== ${id}: avg build ${(tb / n).toFixed(0)}ms, analyze ${(ta / n).toFixed(0)}ms`);
  print('   best actions: ' + JSON.stringify(counts));
  for (const [g, c] of Object.entries(byGroup)) print('     ' + g.padEnd(22) + JSON.stringify(c));
}
// Full hands with bots (hero auto-plays best action)
let t0 = Date.now(); let hands = 0, heroNet = 0;
for (let h = 0; h < 60; h++) {
  const { players } = setupPlayers('BTN', {}, rng);
  const r = HandRunner.create(players, 0, { button: h % 9 }, rng);
  let guard = 0;
  while (!r.game.handOver && guard++ < 200) {
    if (r.heroToAct()) r.apply(r.bestAction()); else r.botAct();
  }
  if (!r.game.handOver) { print('HAND STUCK'); break; }
  const net = r.game.results.net; const sum = net.reduce((a, b) => a + b, 0);
  if (sum !== 0) print('NOT ZERO SUM', JSON.stringify(net));
  heroNet += net[0]; hands++;
}
print(`\n${hands} full hands in ${Date.now() - t0}ms, hero net ${heroNet}`);
