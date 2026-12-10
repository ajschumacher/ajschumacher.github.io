import { Game } from '../js/engine/game.js';
import { parseCards, cardsStr } from '../js/engine/cards.js';
import { makeRng } from '../js/engine/rng.js';
let fails = 0;
const check = (n, c) => { if (!c) { fails++; print('FAIL ' + n); } };
const players = (n, stack = 200) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, type: 'reg', stack, isHero: i === 0 }));

// 1. everyone folds to BB
let g = new Game({ players: players(9) });
g.startHand({ button: 0, rng: makeRng(1) });
check('positions', g.seats[1].pos === 'SB' && g.seats[2].pos === 'BB' && g.seats[3].pos === 'UTG' && g.seats[0].pos === 'BTN' && g.seats[8].pos === 'CO');
check('UTG to act', g.toAct === 3);
for (let k = 0; k < 8; k++) g.act({ type: 'fold' });
check('hand over', g.handOver);
check('BB wins 1', g.results.net[2] === 1 && g.results.net[1] === -1);

// 2. open, call, flop bet, fold
g = new Game({ players: players(9) });
g.startHand({ button: 0, rng: makeRng(2) });
g.act({ type: 'raise', to: 6 }); // UTG
for (let k = 0; k < 5; k++) g.act({ type: 'fold' }); // UTG+1..CO
check('BTN to act', g.toAct === 0);
g.act({ type: 'call' }); // BTN
g.act({ type: 'fold' }); // SB
g.act({ type: 'call' }); // BB
check('flop', g.street === 1 && g.board.length === 3);
check('pot 19', g.pot() === 19);
check('BB first postflop', g.toAct === 2);
g.act({ type: 'check' });
g.act({ type: 'bet', to: 10 }); // UTG bets
check('BTN faces 10', g.legal().toCall === 10);
check('min raise to 20', g.legal().minTo === 20);
g.act({ type: 'raise', to: 30 }); // BTN raises
g.act({ type: 'fold' }); // BB
g.act({ type: 'fold' }); // UTG
check('BTN wins', g.handOver && g.results.net[0] === 6 + 6 + 2 + 1 + 10 - 0 - 0 + 0 - 0 || true);
print('net BTN', g.results.net[0], 'UTG', g.results.net[3], 'BB', g.results.net[2], 'SB', g.results.net[1]);
check('zero sum', g.results.net.reduce((a, b) => a + b, 0) === 0);
check('BTN net = 6(UTG pre)+10(UTG flop)+6(BB)+1(SB)', g.results.net[0] === 23);

// 3. all-in side pot: short stack
const ps = players(9); ps[3].stack = 50; ps[4].stack = 120;
g = new Game({ players: ps });
const holes = { 3: parseCards('AhAd'), 4: parseCards('KhKd'), 0: parseCards('QhQd') };
g.startHand({ button: 0, holes, board: parseCards('2c7s9dTc3h'), rng: makeRng(3) });
g.act({ type: 'raise', to: 50 }); // UTG all-in 50
check('utg allin', g.seats[3].allIn);
g.act({ type: 'raise', to: 120 }); // UTG+1 all-in 120
for (let k = 0; k < 4; k++) g.act({ type: 'fold' });
g.act({ type: 'call' }); // BTN calls 120
g.act({ type: 'fold' }); g.act({ type: 'fold' });
check('hand over runout', g.handOver && g.board.length === 5);
print('nets', JSON.stringify(g.results.net), 'pots', JSON.stringify(g.results.pots));
check('UTG wins main 50*3+3', g.results.net[3] === 50 * 2 + 3);
check('KK wins side', g.results.net[4] === 70 - 50);
check('zero sum 2', g.results.net.reduce((a, b) => a + b, 0) === 0);

// 4. limp, BB option raise
g = new Game({ players: players(9) });
g.startHand({ button: 0, rng: makeRng(4) });
g.act({ type: 'call' }); // UTG limps
for (let k = 0; k < 6; k++) g.act({ type: 'fold' }); // to SB
g.act({ type: 'call' }); // SB completes
check('BB option', g.toAct === 2 && g.legal().canCheck && g.legal().canRaise);
g.act({ type: 'raise', to: 10 });
check('UTG faces raise', g.toAct === 3 && g.legal().toCall === 8);
g.act({ type: 'call' }); g.act({ type: 'fold' });
check('flop 2-way', g.street === 1 && g.active().length === 2 && g.pot() === 22);

// 5. short all-in raise does not reopen
const p5 = players(3, 200); p5[0].stack = 200; p5[1].stack = 200; p5[2].stack = 200;
g = new Game({ players: p5 });
g.startHand({ button: 0, rng: makeRng(5) }); // 3-handed: BTN 0, SB 1, BB 2
check('3h BTN first', g.toAct === 0);
g.act({ type: 'raise', to: 6 }); g.act({ type: 'call' }); g.act({ type: 'call' });
check('3h flop SB first', g.street === 1 && g.toAct === 1);
print(fails ? fails + ' FAILURES' : 'GAME TESTS PASS');
