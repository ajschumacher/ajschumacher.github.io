// Opponent archetypes common at live low stakes. Each has preflop tendencies and postflop policy parameters.
// The "reg" uses the baseline charts preflop and plays a roughly balanced style postflop.
import { makeChart } from '../engine/ranges.js';

export const PROFILES = {
  station: {
    id: 'station', name: 'Calling Station', short: 'Station', emoji: '🐟', color: '#4aa3df',
    blurb: 'Loose-passive. Plays lots of hands, limps, calls too much, rarely raises without a monster.',
    exploit: [
      'Value-bet thinner and bigger — they call with second pair and worse.',
      'Bluff much less: they rarely fold a pair.',
      'When they suddenly bet or raise big, believe them.',
    ],
    stats: 'VPIP ~45%, PFR ~8%',
    preflop: {
      rfi: { raise: 'TT+, AQs+, AKo', call: '22-99, A2s-AJs, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, A9o-AJo, AQo, KTo+, QTo+, JTo, A2o-A8o:0.5, K9o:0.5, Q9o:0.5, J9o:0.5, T9o:0.5' },
      limpers: { raise: 'QQ+, AK', call: '22-JJ, A2s-AQs, K7s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 64s+, 53s+, A2o-AQo, K9o+, Q9o+, J9o+, T9o, 98o:0.5' },
      vs_open: { raise: 'QQ+, AKs', call: '22-JJ, A2s-AQs, AKo, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, A8o-AQo, A2o-A7o:0.25, KTo+, QTo+, JTo, K9o:0.5' },
      bb_vs_open: { raise: 'QQ+, AKs', call: '22-JJ, A2s-AQs, AKo, K2s+, Q5s+, J7s+, T7s+, 96s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o-AQo, K8o+, Q9o+, J9o+, T8o+, 98o, 87o' },
      squeeze: { raise: 'KK+', call: '22-QQ, A2s-AKs, AKo, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, A9o-AQo, KTo+, QTo+, JTo' },
      vs3: { raise: 'KK+', call: '66-QQ, AJs+, KQs, AQo-AKo, AJo:0.5, KJs:0.5, QJs:0.5, JTs:0.5, 22-55:0.5' },
      cold3: { raise: 'KK+', call: 'JJ-QQ, AK, AQs:0.5' },
      vs4: { raise: 'KK+', call: 'QQ, AK' },
      vs5: { raise: '', call: 'QQ+, AK' },
      vs_iso: { raise: 'KK+', call: '22-QQ, A2s+, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, A7o+, KTo+, QTo+, JTo' },
      bb_limped: { raise: 'QQ+, AK' },
      sb_limpers: { raise: 'QQ+, AK', call: '22-JJ, A2s-AQs, K2s+, Q2s+, J5s+, T6s+, 96s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o-AQo, K8o+, Q9o+, J9o+, T9o, 98o, 87o' },
    },
    sizing: { open: 4, perLimper: 1, threeBetIP: 3, threeBetOOP: 3.5, fourBet: 2.5 },
    post: {
      defend: [0, 1.35, 1.25, 1.1], floor: [0, 0.34, 0.38, 0.3], ceil: [0, 0.66, 0.7, 0.68], minDefend: 0.35,
      raiseTop: 0.05, raiseValueProb: 0.4, raiseBluff: 0.03,
      cbet: [0, 0.45, 0.35, 0.3], stab: [0, 0.3, 0.3, 0.25], donk: [0, 0.14, 0.12, 0.12],
      bluffShare: [0, 0.15, 0.08, 0.05], valueMin: [0, 0.7, 0.72, 0.72], trap: 0.3,
      size: [0, 0.5, 0.5, 0.55], payoff: 0.14,
    },
  },
  nit: {
    id: 'nit', name: 'Nit / Rock', short: 'Nit', emoji: '🪨', color: '#a0a7b4',
    blurb: 'Tight-passive. Waits for big hands, folds to pressure, bets only with strong holdings.',
    exploit: [
      'Steal their blinds and fold out their marginal hands — they fold too much.',
      'When a nit raises or bets big, fold your medium-strength hands.',
      'Don\'t pay them off on the river: their bets are rarely bluffs.',
    ],
    stats: 'VPIP ~13%, PFR ~9%',
    preflop: {
      rfi: { raise: '88+, ATs+, KQs, AQo+, AJo:0.5, KJs:0.5, QJs:0.5, 77:0.5', call: '22-66:0.4, 77:0.25' },
      rfi_late: { raise: '66+, A9s+, A5s:0.5, KTs+, QJs, JTs, ATo+, KQo, KJo:0.5', call: '22-55:0.5' },
      limpers: { raise: 'TT+, AQs+, AKo, AQo:0.5', call: '22-99, ATs-AJs, KQs, KJs:0.5, QJs:0.5, JTs:0.5, AJo:0.25' },
      vs_open: { raise: 'QQ+, AK', call: '66-JJ, 55:0.5, 44:0.25, AQs, AJs, KQs, AQo:0.5' },
      bb_vs_open: { raise: 'QQ+, AK', call: '22-JJ, A9s-AQs, KTs+, QTs+, JTs, AJo+, KQo, A5s:0.5, T9s:0.5' },
      squeeze: { raise: 'QQ+, AK', call: '22-JJ, AJs+, KQs' },
      vs3: { raise: 'KK+', call: 'QQ, JJ, AKs, AKo:0.5, TT:0.5' },
      cold3: { raise: 'KK+, AKs:0.5', call: 'QQ:0.5' },
      vs4: { raise: 'KK+', call: 'QQ:0.25, AKs:0.5' },
      vs5: { raise: '', call: 'KK+' },
      vs_iso: { raise: 'JJ+, AK', call: '22-TT, AJs+, KQs' },
      bb_limped: { raise: 'JJ+, AK' },
      sb_limpers: { raise: 'JJ+, AK', call: '22-TT, A2s-AQs, KTs+, QTs+, JTs, T9s, AJo-AQo, KQo' },
    },
    sizing: { open: 3, perLimper: 1, threeBetIP: 3.5, threeBetOOP: 4, fourBet: 2.3 },
    post: {
      defend: [0, 0.78, 0.7, 0.62], floor: [0, 0.45, 0.5, 0.45], ceil: [0, 0.9, 0.92, 0.92], minDefend: 0.12,
      raiseTop: 0.06, raiseValueProb: 0.5, raiseBluff: 0.02,
      cbet: [0, 0.5, 0.33, 0.25], stab: [0, 0.18, 0.15, 0.12], donk: [0, 0.05, 0.05, 0.06],
      bluffShare: [0, 0.22, 0.1, 0.05], valueMin: [0, 0.78, 0.8, 0.8], trap: 0.2,
      size: [0, 0.6, 0.66, 0.72], payoff: 0.05,
    },
  },
  reg: {
    id: 'reg', name: 'Solid Regular', short: 'Reg', emoji: '🦈', color: '#7bd389',
    blurb: 'Tight-aggressive and fairly balanced. Plays close to the baseline charts and fights back.',
    exploit: [
      'Few big exploits — play solid, baseline poker.',
      'Mix in bluffs: they can fold good-but-not-great hands.',
      'Their bets are balanced: use pot odds and MDF to decide when to call.',
    ],
    stats: 'VPIP ~22%, PFR ~18%',
    preflop: null, // uses baseline charts
    sizing: { open: 3, perLimper: 1, threeBetIP: 3, threeBetOOP: 4, fourBet: 2.3 },
    post: {
      defend: [0, 0.97, 0.92, 0.88], floor: [0, 0.3, 0.34, 0.25], ceil: [0, 0.88, 0.9, 0.9], minDefend: 0.2,
      raiseTop: 0.1, raiseValueProb: 0.55, raiseBluff: 0.22,
      cbet: [0, 0.62, 0.48, 0.4], stab: [0, 0.38, 0.36, 0.32], donk: [0, 0.07, 0.08, 0.08],
      bluffShare: [0, 0.45, 0.38, 0.33], valueMin: [0, 0.55, 0.6, 0.62], trap: 0.12,
      size: [0, 0.5, 0.66, 0.72], payoff: 0.08,
    },
  },
  maniac: {
    id: 'maniac', name: 'Maniac', short: 'Maniac', emoji: '🔥', color: '#ff7a59',
    blurb: 'Loose-aggressive. Raises constantly, bluffs a lot, hates to fold.',
    exploit: [
      'Call down lighter: their bets are often bluffs.',
      'Let them bluff into you with strong hands instead of raising.',
      'Tighten up preflop and play strong hands for big pots.',
    ],
    stats: 'VPIP ~50%, PFR ~35%',
    preflop: {
      rfi: { raise: '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o' },
      limpers: { raise: '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, A7o+, K9o+, QTo+, JTo', call: 'A2o-A6o, K8o, Q9o, J9o, T9o, K2s-K4s, Q2s-Q7s, J5s-J7s' },
      vs_open: { raise: '88+, A9s+, A2s-A5s, KTs+, QJs, ATo+, KJo+, 76s:0.5, 65s:0.5, 87s:0.5, 98s:0.5', call: '22-77, A6s-A8s, K5s-K9s, Q8s-QTs, J8s-JTs, T8s+, 97s, 98s:0.5, 86s, 87s:0.5, 75s, 76s:0.5, 64s, 65s:0.5, 54s, A7o-A9o, KTo, QTo+, JTo, T9o' },
      bb_vs_open: { raise: '88+, A9s+, A2s-A5s, KTs+, QJs, ATo+, KJo+, 76s:0.5, 65s:0.5', call: '22-77, A6s-A8s, K2s-K9s, Q5s-QTs, J7s-JTs, T7s+, 96s+, 85s+, 75s, 76s:0.5, 64s, 65s:0.5, 54s, A2o-A9o, K8o-KTo, Q9o+, J9o+, T9o, 98o' },
      squeeze: { raise: 'TT+, AJs+, KQs, AQo+, A2s-A5s:0.5, 76s:0.5, 65s:0.5', call: '22-99, ATs, KJs, QJs, JTs, T9s, 98s, 87s, AJo, KQo' },
      vs3: { raise: 'TT+, AQs+, AKo, A5s:0.5, A4s:0.5, KQs:0.5', call: '22-99, A9s-AJs, KTs-KJs, KQs:0.5, QTs+, JTs, T9s, 98s, 87s, AJo-AQo, KQo, ATo:0.5, KJo:0.5' },
      cold3: { raise: 'QQ+, AK, A5s:0.5', call: '88-JJ, AQs, AJs, KQs' },
      vs4: { raise: 'QQ+, AK, JJ:0.5', call: 'TT:0.5, AQs:0.5' },
      vs5: { raise: '', call: 'TT+, AQ+' },
      vs_iso: { raise: 'TT+, AQ+', call: '22-99, A2s-AJs, KTs+, QTs+, JTs, T9s, 98s, 87s, ATo-AJo, KJo+' },
      bb_limped: { raise: '66+, A7s+, A2s-A5s, KTs+, QTs+, JTs, T9s, 98s, ATo+, KJo+' },
      sb_limpers: { raise: '77+, A9s+, KTs+, QJs, ATo+, KQo', call: '22-66, A2s-A8s, K2s-K9s, Q5s+, J7s+, T7s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o-A9o, K8o-KJo, Q9o+, J9o+, T9o' },
    },
    sizing: { open: 5, perLimper: 1, threeBetIP: 3.5, threeBetOOP: 4, fourBet: 2.5 },
    post: {
      defend: [0, 1.15, 1.05, 1.0], floor: [0, 0.22, 0.25, 0.12], ceil: [0, 0.75, 0.78, 0.8], minDefend: 0.3,
      raiseTop: 0.12, raiseValueProb: 0.7, raiseBluff: 0.4,
      cbet: [0, 0.85, 0.7, 0.6], stab: [0, 0.62, 0.55, 0.5], donk: [0, 0.25, 0.25, 0.25],
      bluffShare: [0, 0.6, 0.55, 0.5], valueMin: [0, 0.45, 0.5, 0.5], trap: 0.05,
      size: [0, 0.75, 0.85, 1.0], payoff: 0.1,
    },
  },
};

export const PROFILE_IDS = Object.keys(PROFILES);

// Typical live $1/$2 lineup weights
export const LIVE_MIX = { station: 0.42, nit: 0.2, reg: 0.25, maniac: 0.13 };

// Pre-build type charts
for (const p of Object.values(PROFILES)) {
  if (!p.preflop) continue;
  p.charts = {};
  for (const [k, spec] of Object.entries(p.preflop)) {
    const c = makeChart(spec);
    if (k === 'bb_limped') for (let i = 0; i < 169; i++) c.call[i] = Math.max(0, 1 - c.raise[i]);
    p.charts[k] = c;
  }
}

export const BOT_NAMES = [
  'Earl', 'Dottie', 'Vince', 'Marisol', 'Tex', 'Rosie', 'Hank', 'Lou', 'Priya', 'Gus', 'Mags', 'Jules', 'Benny',
  'Sal', 'Nina', 'Dmitri', 'Ollie', 'Kiki', 'Ray', 'Bea', 'Moe', 'Tash', 'Viv', 'Otis', 'Lena', 'Rico', 'June', 'Abe',
  'Fran', 'Wes', 'Ida', 'Kai', 'Pearl', 'Sonny', 'Gwen', 'Iggy',
];
