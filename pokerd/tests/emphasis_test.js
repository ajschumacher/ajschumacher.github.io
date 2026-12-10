import { buildSpot } from '../js/trainer/scenarios.js';
import { makeRng } from '../js/engine/rng.js';
const rng = makeRng(4242);
for (const id of ['rfi', 'bb_defense', 'vs_open']) {
  const cnt = { clear: 0, mixed: 0, nearBoundary: 0 };
  const names = [];
  let best = { raise: 0, call: 0, fold: 0 };
  for (let i = 0; i < 200; i++) {
    const s = buildSpot(id, { rng });
    const a = s.runner.analyze({ type: 'fold' });
    const f = a.freqs;
    const mx = Math.max(f.raise, f.call, f.fold);
    if (mx < 0.8) cnt.mixed++; else cnt.clear++;
    best[a.best === 'Fold' ? 'fold' : f.raise >= f.call ? 'raise' : 'call']++;
    if (i < 24) names.push(a.handName);
  }
  print(id, JSON.stringify(cnt), 'best action mix', JSON.stringify(best));
  print('   sample hands:', names.join(' '));
}
