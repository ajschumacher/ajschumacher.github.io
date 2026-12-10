import { parseCards, CLASS_NAME, CLASS_COMBOS, classOf, NUM_COMBOS } from '../js/engine/cards.js';
import { evaluate, describeScore } from '../js/engine/evaluator.js';
import { parseRange, rangePercent, rangeToText, classToCombo } from '../js/engine/ranges.js';
import { madeHand, drawInfo, boardTexture } from '../js/engine/handinfo.js';
import { boardStrength, heroVsCombos, equityVsRanges, rangeVsRange } from '../js/engine/equity.js';

let fails = 0;
function check(name, cond) { if (!cond) { fails++; print('FAIL: ' + name); } }
const ev = (s) => evaluate(parseCards(s));

// Category checks
const cases = [
  ['AsKsQsJsTs 2c 3d', 8], ['9h9d9s9c 2d 3c 4h', 7], ['KhKdKs 2c 2d 7h 8s', 6], ['Ah 9h 4h 2h 7h Kd Qc', 5],
  ['5c 4d 3h 2s Ad Kc Qh', 4], ['Td 9c 8h 7s 6d 2c 2h', 4], ['7h 7d 7s Kc 2d 9h 4s', 3], ['Ah Ad Kc Kd 2s 3h 9c', 2],
  ['Ah Ad 7c 5d 2s 3h 9c', 1], ['Ah Jd 7c 5d 2s 3h 9c', 0],
];
for (const [s, cat] of cases) check(s + ' cat ' + (ev(s) >> 20), (ev(s) >> 20) === cat);
// ordering checks
check('wheel < 6-high straight', ev('5c 4d 3h 2s Ad') < ev('6c 5d 4h 3s 2d'));
check('flush beats straight', ev('Ah 9h 4h 2h 7h') > ev('Td 9c 8h 7s 6d'));
check('kicker', ev('Ah Ad Kc 5d 2s') > ev('Ah Ad Qc 5d 2s'));
check('two pair kicker from 3rd pair', ev('Ah Ad Kc Kd Qs Qh 2c') > ev('Ah Ad Kc Kd Js Jh Tc'));
check('FH trips over trips', ev('Kh Kd Ks Qc Qd Qh 2c') > ev('Qh Qd Qs Kc Kd 2h 3c'));
check('board straight both play', ev('Ah 2c Td 9c 8h 7s 6d') === ev('Kh 3c Td 9c 8h 7s 6d'));
check('straight flush vs quads', ev('9h 8h 7h 6h 5h') > ev('Ah Ad Ac As Kh'));
print(describeScore(ev('Kh Kd Ks 2c 2d 7h 8s')));
print(describeScore(ev('Ah 9h 4h 2h 7h Kd Qc')));

// classes
check('169 classes', CLASS_NAME.length === 169);
check('AKs combos 4', CLASS_COMBOS[classOf(parseCards('As')[0], parseCards('Ks')[0])].length === 4);
let tot = 0; for (const c of CLASS_COMBOS) tot += c.length; check('1326 combos', tot === NUM_COMBOS);
print('AhKd class', CLASS_NAME[classOf(...parseCards('AhKd'))], 'Ah Kh', CLASS_NAME[classOf(...parseCards('AhKh'))], '7c7d', CLASS_NAME[classOf(...parseCards('7c7d'))]);

// ranges
const r = parseRange('22+, A2s+, KTs+, QTs+, JTs, AJo+, KQo, T9s:0.5');
print('range %', rangePercent(r).toFixed(1), ' text:', rangeToText(r));
check('A5s-A2s', rangeToText(parseRange('A5s-A2s')) === 'A5s-A2s');
check('99-66', rangeToText(parseRange('99-66')) === '99-66');
print(rangeToText(parseRange('K9o+, QJo, ATs-A8s, 77-44, AK')));

// hand info
const show = (h, b) => { const m = madeHand(parseCards(h), parseCards(b)); const d = drawInfo(parseCards(h), parseCards(b)); print(h, '|', b, '=>', m.label, '/', m.tier, '| draws:', d.label, 'outs', d.outs); };
show('AhKd', 'Kc7s2d'); show('AhQh', 'Kh7h2d'); show('9s8s', 'Th7d2c'); show('QcQd', 'Jh7s2c'); show('7c7d', 'Kh7s2c');
show('KdJd', 'Kc7s2d'); show('Kd3d', 'Kc7s2d'); show('7h6h', 'Kc7s2d'); show('Ac5c', 'Jc8c2d'); show('JhTh', 'Qd9c3s');
show('5h5d', 'Kc7s2d'); show('AdKd', 'AsKc5h'); show('Ah2h', '8h9hTc'); show('6c5c', '7d8h2s');
for (const b of ['Kc7s2d', 'JhTh8c', '7s7d2c', '6s5s4d', 'AhKh5h', '9c5d2h', 'QsJd4c']) { const t = boardTexture(parseCards(b)); print(b, t.name, t.cls, 'wet', t.wet.toFixed(2), t.suitWord); }

// equity
let t0 = Date.now();
const bs = boardStrength(parseCards('Kc7s2d'));
print('boardStrength flop ms', Date.now() - t0);
const showS = (h) => { const [a, b] = parseCards(h); const k = (a > b) ? (a * (a - 1) / 2 + b) : (b * (b - 1) / 2 + a); print('  s', h, bs.s[k].toFixed(3), 'draw', bs.draw[k]); };
['KhKd', 'AhKd', 'Qh7h', 'AhQh', '9h8h', '5h4h', '2h2s', 'AhJd'].forEach(showS);
t0 = Date.now(); boardStrength(parseCards('Kc7s2d5h')); print('boardStrength turn ms', Date.now() - t0);
t0 = Date.now(); boardStrength(parseCards('Kc7s2d5hJc')); print('boardStrength river ms', Date.now() - t0);
t0 = Date.now();
const hv = heroVsCombos(parseCards('AhKd'), parseCards('Kc7s2d'), 3, 64);
print('heroVsCombos flop ms', Date.now() - t0);
t0 = Date.now();
const e1 = equityVsRanges(parseCards('AhAd'), [], [classToCombo(parseRange('22+,A2+,K2+,Q2+,J2+,T2+,92+,82+,72+,62+,52+,42+,32'))], 20000);
print('AA vs random', e1.toFixed(3), 'ms', Date.now() - t0, '(expect ~0.85)');
const e2 = equityVsRanges(parseCards('AhKd'), [], [classToCombo(parseRange('QQ'))], 20000);
print('AKo vs QQ', e2.toFixed(3), '(expect ~0.43)');
const e3 = equityVsRanges(parseCards('7h6h'), [], [classToCombo(parseRange('AKo')), classToCombo(parseRange('QQ'))], 20000);
print('76s vs AKo & QQ (3-way)', e3.toFixed(3));
const e4 = equityVsRanges(parseCards('AhQh'), parseCards('Kh7h2d'), [classToCombo(parseRange('KK,77,22,AK,KQ,KJ,KT,QQ,JJ'))], 20000);
print('AhQh nut FD vs strong range on Kh7h2d', e4.toFixed(3));
print('rvr', rangeVsRange(classToCombo(parseRange('22+,A2s+,KTs+,AJo+')), classToCombo(parseRange('22-99,A2s-AJs,K9s+,98s,ATo-AQo')), parseCards('Kc7s2d')).toFixed(3));

// speed
t0 = Date.now(); const cards = parseCards('AhKdQc7s2d9h3c'); let x = 0; for (let i = 0; i < 1e6; i++) x += evaluate(cards, 7);
print('1M evals ms', Date.now() - t0);
print(fails ? fails + ' FAILURES' : 'ALL PASS');
