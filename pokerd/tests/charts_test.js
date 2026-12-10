import { CHARTS, CHART_SPECS } from '../js/strategy/charts.js';
import { parseRange, chartPercents, rangeToText } from '../js/engine/ranges.js';
import { CLASS_NAME } from '../js/engine/cards.js';
let bad = 0;
for (const [k, spec] of Object.entries(CHART_SPECS)) {
  if (spec.callRest) { const p = chartPercents(CHARTS[k]); print(k.padEnd(16), 'raise', p.raise.toFixed(1)); continue; }
  const r = parseRange(spec.raise || ''), c = parseRange(spec.call || '');
  const over = [];
  for (let i = 0; i < 169; i++) if (r[i] + c[i] > 1.001) over.push(CLASS_NAME[i] + '(' + r[i] + '+' + c[i] + ')');
  if (over.length) { bad++; print('OVERLAP', k, over.join(' ')); }
  const p = chartPercents(CHARTS[k]);
  print(k.padEnd(16), 'raise', p.raise.toFixed(1).padStart(5), 'call', p.call.toFixed(1).padStart(5), 'play', p.play.toFixed(1).padStart(5));
}
print(bad ? 'OVERLAPS: ' + bad : 'no overlaps');
