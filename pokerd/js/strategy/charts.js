// Baseline preflop strategy: solver-inspired ranges simplified for 9-handed live cash games, 100bb deep,
// ~3bb opens. "raise" = open / iso-raise / 3-bet / 4-bet depending on the spot; "call" = call / limp / check.
// Frequencies below 1 mark mixed / borderline hands where either action is fine.
import { makeChart } from '../engine/ranges.js';

const ALL = '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 92s+, 82s+, 72s+, 62s+, 52s+, 42s+, 32s, A2o+, K2o+, Q2o+, J2o+, T2o+, 92o+, 82o+, 72o+, 62o+, 52o+, 42o+, 32o';

const SPEC = {
  // ---------------- Raise first in (folded to you) ----------------
  rfi_UTG: {
    raise: '66+, 55:0.5, 44:0.5, 33:0.25, 22:0.25, ATs+, A5s, A4s:0.5, KTs+, QTs+, JTs, T9s:0.25, AJo+, ATo:0.25, KQo, KJo:0.25',
    label: 'Open from UTG', note: 'Tightest seat at the table: 8 players still to act.',
  },
  'rfi_UTG+1': {
    raise: '55+, 44:0.5, 33:0.5, 22:0.5, A9s+, A5s, A4s, A3s:0.5, KTs+, K9s:0.5, QTs+, JTs, T9s:0.5, 98s:0.25, AJo+, ATo:0.5, KQo, KJo:0.5',
    label: 'Open from UTG+1', note: 'Still early: 7 players behind.',
  },
  'rfi_UTG+2': {
    raise: '44+, 33:0.5, 22:0.5, A8s+, A5s-A3s, A2s:0.5, K9s+, QTs+, Q9s:0.5, JTs, J9s:0.5, T9s, 98s:0.5, ATo+, KJo+, KTo:0.25, QJo:0.5',
    label: 'Open from UTG+2', note: 'Early-middle: 6 players behind.',
  },
  rfi_LJ: {
    raise: '33+, 22:0.5, A2s+, K8s+, K7s:0.25, Q9s+, J9s+, T9s, 98s, 87s:0.5, 76s:0.25, ATo+, A9o:0.25, KJo+, KTo:0.5, QJo, QTo:0.25, JTo:0.25',
    label: 'Open from the Lojack', note: 'Middle position: 5 players behind.',
  },
  rfi_HJ: {
    raise: '22+, A2s+, K6s+, K5s:0.25, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s:0.5, 54s:0.25, ATo+, A9o:0.5, A8o:0.25, KTo+, K9o:0.25, QJo, QTo:0.5, JTo:0.5',
    label: 'Open from the Hijack', note: '4 players behind; ranges start widening.',
  },
  rfi_CO: {
    raise: '22+, A2s+, K5s+, K4s:0.5, K3s:0.25, Q7s+, Q6s:0.5, J7s+, T7s+, 96s+, 86s+, 75s+, 64s:0.25, 65s, 54s, A8o+, A7o:0.5, A5o:0.5, KTo+, K9o:0.5, QTo+, Q9o:0.25, JTo, J9o:0.25, T9o:0.5',
    label: 'Open from the Cutoff', note: 'Late position: only BTN and blinds behind.',
  },
  rfi_BTN: {
    raise: '22+, A2s+, K2s+, Q2s+, J4s+, J3s:0.5, T6s+, T5s:0.5, 95s+, 85s+, 74s+, 64s+, 53s+, 43s:0.5, A5o+, A4o:0.5, A3o:0.5, A2o:0.5, K9o+, K8o:0.5, K7o:0.25, Q9o+, Q8o:0.25, J9o+, J8o:0.25, T8o+, 98o, 97o:0.25, 87o:0.5, 76o:0.25',
    label: 'Open from the Button', note: 'Best seat: guaranteed position postflop. Open nearly half your hands.',
  },
  rfi_SB: {
    raise: '22+, A2s+, K2s+, Q4s+, Q3s:0.5, J6s+, J5s:0.5, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, 53s:0.5, A2o+, K8o+, K7o:0.5, Q9o+, Q8o:0.5, J9o+, T9o, T8o:0.5, 98o:0.5',
    label: 'Open from the Small Blind', note: 'Only the BB left, but you will be out of position. Raise or fold.',
  },

  // ---------------- Facing limpers (raise = isolate, call = over-limp) ----------------
  limp_EP: {
    raise: '99+, 88:0.5, AJs+, ATs:0.5, KQs, KJs:0.5, AQo+, AJo:0.25',
    call: '22-77, 88:0.5, A2s-A9s, ATs:0.5, KTs, KJs:0.5, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5',
    label: 'Limpers, you are early', note: 'Many players still behind you: isolate with strong hands, over-limp speculative hands.',
  },
  limp_MP: {
    raise: '88+, 77:0.5, ATs+, A9s:0.25, KJs+, QJs:0.5, AJo+, KQo',
    call: '22-66, 77:0.5, A2s-A8s, A9s:0.75, KTs, K9s:0.5, QTs, QJs:0.5, J9s+, T8s+, 98s, 87s, 76s, 65s:0.5, 54s:0.25, KJo:0.25',
    label: 'Limpers, you are in middle position', note: 'Isolate your strong hands; over-limp suited and connected hands.',
  },
  limp_LP: {
    raise: '77+, 66:0.5, A9s+, A5s:0.5, KTs+, QTs+, JTs, T9s:0.25, ATo+, KJo+, QJo:0.5',
    call: '22-55, 66:0.5, A6s-A8s, A2s-A4s, A5s:0.5, K6s-K9s, Q8s-Q9s, J8s-J9s, T8s, T9s:0.75, 97s+, 86s+, 75s+, 64s+, 54s, QJo:0.25, KTo:0.5, QTo:0.25, JTo:0.25',
    label: 'Limpers, you are in late position', note: 'Position + weak limpers = raise wide for value; over-limp the speculative stuff.',
  },
  limp_SB: {
    raise: 'TT+, AJs+, KQs, AQo+',
    call: '22-99, A2s-ATs, K2s-KJs, Q5s+, J7s+, T7s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o-AJo, K9o:0.5, KTo+, QTo+, JTo, T9o, 98o:0.5',
    label: 'Limpers, you are in the small blind', note: 'Completing is only half a bet: call wide, raise your premiums big.',
  },
  limp_BB: {
    raise: 'TT+, AQs+, AKo, AJs:0.5, KQs:0.5, AQo:0.5, A5s:0.25',
    callRest: true,
    label: 'Limpers, you are in the big blind', note: 'Checking is free. Raise for value only — you will be out of position.',
  },
  bb_vs_sblimp: {
    raise: '88+, A8s+, A5s-A2s:0.5, KTs+, K9s:0.5, QTs+, JTs, T9s:0.5, ATo+, KJo+, QJo:0.5',
    callRest: true,
    label: 'BB vs SB limp', note: 'You have position: raise strong and good-playing hands, check the rest.',
  },

  // ---------------- Big blind vs a single open ----------------
  bb_vs_EP: {
    raise: 'QQ+, AKs, AKo, JJ:0.25, AQs:0.25, A5s:0.5, A4s:0.25',
    call: '22-TT, JJ:0.75, A2s-AJs, A5s:0.5, A4s:0.75, AQs:0.75, KTs+, K9s, QTs+, Q9s:0.5, J9s+, T8s+, 98s, 97s:0.5, 87s, 76s, 65s, 54s:0.5, AJo, AQo, ATo:0.5, KQo, KJo:0.5',
    label: 'BB vs early-position open', note: 'Their range is strong. Defend hands that play well; 3-bet mostly for value.',
  },
  bb_vs_MP: {
    raise: 'JJ+, AQs+, AKo, KQs:0.5, A5s, A4s:0.5, AQo:0.25',
    call: '22-TT, A2s-AJs, A4s:0.5, A5s:0, K7s+, KQs:0.5, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, 53s:0.5, ATo+, AQo:0.75, AKo:0, A9o:0.5, KTo+, K9o:0.25, QTo+, JTo',
    label: 'BB vs middle-position open', note: 'Wider defense: suited hands and connected hands play fine.',
  },
  bb_vs_CO: {
    raise: 'TT+, AJs+, AQo+, KQs, A5s-A2s:0.5, K9s:0.25, QJs:0.25, JTs:0.25, 76s:0.25, 65s:0.25, AJo:0.25, KJo:0.25',
    call: '22-99, A2s-ATs, A5s:0.5, A4s:0.5, A3s:0.5, A2s:0.5, K2s-KJs, K9s:0.75, Q5s-QJs, QJs:0.75, J6s-JTs, JTs:0.75, T6s+, 95s+, 85s+, 74s+, 76s:0.75, 63s+, 65s:0.75, 53s+, 43s, A2o-ATo, AJo:0.75, KTo+, KJo:0.75, K8o:0.5, K9o, Q9o+, J9o+, T8o+, 98o, 87o:0.5',
    label: 'BB vs cutoff open', note: 'Late opens are wide: defend wide and 3-bet more.',
  },
  bb_vs_BTN: {
    raise: '99+, ATs+, AJo+, KJs+, A5s-A2s, K9s:0.5, KTs:0.5, Q9s:0.25, QTs:0.25, J9s:0.25, T8s:0.25, 97s:0.25, 86s:0.25, 75s:0.25, 65s:0.5, 54s:0.5, KQo:0.5, ATo:0.25, K5s:0.25',
    call: '22-88, A6s-A9s, K2s-KTs, K9s:0.5, KTs:0.5, K5s:0.75, Q2s+, Q9s:0.75, QTs:0.75, J4s+, J9s:0.75, T5s+, T8s:0.75, 95s+, 97s:0.75, 84s+, 86s:0.75, 74s+, 75s:0.75, 63s+, 65s:0.5, 52s+, 54s:0.5, 42s+, 32s:0.5, A2o-ATo, ATo:0.75, K5o+, KQo:0.5, Q7o+, J7o+, T7o+, 97o+, 86o+, 76o, 65o:0.5',
    label: 'BB vs button open', note: 'Widest defense: you close the action and get a great price.',
  },
  bb_vs_SB: {
    raise: '88+, A8s+, A7s:0.5, A5s-A2s, ATo+, KTs+, K9s:0.5, QTs+, JTs, T9s:0.5, 98s:0.5, 87s:0.5, 76s:0.5, KJo+, QJo:0.5',
    call: '22-77, A6s, A7s:0.5, K2s-K9s, K9s:0.5, Q2s-Q9s, J4s-J9s, T5s-T8s, T9s:0.5, 95s+, 98s:0.5, 84s+, 87s:0.5, 74s+, 76s:0.5, 63s+, 52s+, 42s+, 32s, A2o-A9o, K5o-KTo, QJo:0.5, Q7o-QTo, J7o+, T7o+, 97o+, 86o+, 75o+, 65o, 54o:0.5',
    label: 'BB vs small blind open', note: 'You have position on the SB: defend very wide, 3-bet aggressively.',
  },

  // ---------------- Small blind vs a single open (3-bet or fold) ----------------
  sb_vs_EP: {
    raise: 'QQ+, AK, JJ:0.5, AQs:0.5, A5s:0.25',
    call: 'JJ:0.5, TT:0.5, 99:0.25, AQs:0.25',
    label: 'SB vs early open', note: 'Out of position with the BB behind: tight. 3-bet or fold, a few calls.',
  },
  sb_vs_MP: {
    raise: 'JJ+, AQs+, AKo, TT:0.5, AJs:0.5, KQs:0.5, A5s:0.5, A4s:0.25, AQo:0.5',
    call: 'TT:0.5, 99:0.5, 88:0.25, KQs:0.25, AJs:0.25',
    label: 'SB vs middle open', note: 'Mostly 3-bet or fold.',
  },
  sb_vs_CO: {
    raise: 'TT+, 99:0.5, ATs+, KJs+, QJs:0.5, JTs:0.5, K9s:0.25, A5s-A3s, AQo+, AJo:0.5, KQo:0.5',
    call: '99:0.5, 88:0.5, 77:0.25, KTs:0.25, QJs:0.25',
    label: 'SB vs cutoff open', note: '3-bet a solid, linear range; fold the junk.',
  },
  sb_vs_BTN: {
    raise: '88+, 77:0.5, A8s+, A7s:0.5, A5s-A2s, KTs+, K9s:0.5, QTs+, JTs, T9s:0.5, 98s:0.5, ATo+, KJo+, QJo:0.5',
    call: '77:0.5, 66:0.5, 55:0.25',
    label: 'SB vs button open', note: 'Button steals a lot: 3-bet wide, but rarely flat.',
  },

  // ---------------- Cold: facing a single open, not in the blinds ----------------
  cold_vs_EP: {
    raise: 'QQ+, AKs, AKo, JJ:0.25, A5s:0.25',
    call: 'JJ:0.75, TT, 99, 88:0.5, 77:0.5, 66:0.25, AQs, AJs:0.5, KQs:0.5',
    label: 'Facing an early-position open', note: 'Respect early opens: 3-bet premiums, call a few strong hands, fold the rest.',
  },
  cold_vs_EP_btn: {
    raise: 'QQ+, AK, JJ:0.25, A5s:0.5',
    call: 'JJ:0.75, 22-TT, AJs-AQs, ATs:0.5, KJs+, QJs, JTs, T9s:0.5, AQo:0.5',
    label: 'Button vs early-position open', note: 'Position lets you call a bit wider with pairs and suited broadways.',
  },
  cold_vs_MP: {
    raise: 'JJ+, AQs+, AKo, A5s:0.5, A4s:0.25, KQs:0.5',
    call: 'TT, 99, 88:0.5, 77:0.5, AJs, ATs:0.5, KQs:0.5, KJs:0.5, QJs:0.5, JTs:0.5, AQo:0.5',
    label: 'Facing a middle-position open', note: '3-bet strong hands; call pairs and suited broadways.',
  },
  cold_vs_MP_btn: {
    raise: 'JJ+, AQs+, AKo, AQo:0.25, KQs:0.5, A5s, A4s:0.5, 76s:0.25',
    call: '22-TT, ATs-AJs, KTs+, KQs:0.5, QTs+, J9s+, T9s, 98s, 87s:0.5, 76s:0.5, AJo:0.5, AQo:0.75, KQo:0.5',
    label: 'Button vs middle-position open', note: 'Position: call more suited/connected hands, 3-bet value + suited-ace bluffs.',
  },
  cold_vs_CO_btn: {
    raise: 'TT+, ATs+, AJo+, KJs+, A5s-A2s, K9s:0.5, QJs:0.5, JTs:0.5, 76s:0.5, 65s:0.5, KQo:0.5',
    call: '22-99, A6s-A9s:0.5, KTs, K9s:0.5, QTs, QJs:0.5, J9s, JTs:0.5, T9s, 98s, 87s, 76s:0.5, 65s:0.5, KQo:0.5',
    label: 'Button vs cutoff open', note: 'A classic battle: 3-bet a lot, call pairs and suited hands in position.',
  },

  // ---------------- You opened and face a 3-bet ----------------
  vs3_EP: {
    raise: 'KK+, AKs, QQ:0.5, AKo:0.5, A5s:0.25',
    call: 'QQ:0.5, JJ, TT, 99:0.5, 88:0.25, AKo:0.5, AQs, AJs:0.5, KQs:0.5',
    label: 'Your early open got 3-bet', note: 'Your range is strong, but so is theirs: 4-bet the top, call good pairs/AQs, fold the bottom.',
  },
  vs3_MP: {
    raise: 'QQ+, AKs, AKo:0.75, A5s:0.5, A4s:0.25',
    call: 'JJ, TT, 99, 88:0.5, 77:0.25, AKo:0.25, AQs, AJs, ATs:0.5, KQs, KJs:0.5, QJs:0.5, JTs:0.5, AQo:0.5',
    label: 'Your middle-position open got 3-bet', note: 'Continue with roughly the top half of your opening range.',
  },
  vs3_LP: {
    raise: 'QQ+, AK, A5s, A4s:0.5, KQs:0.25, AQs:0.25',
    call: '66-JJ, 22:0.5, 33:0.5, 44:0.5, 55:0.5, A9s-AJs, AQs:0.75, KTs+, KQs:0.75, QTs+, J9s+, T9s, 98s, 87s:0.5, 76s:0.5, AJo, AQo, KQo:0.5',
    label: 'Your late-position open got 3-bet', note: 'Blinds 3-bet wide vs late opens: defend more, but fold the weakest steals.',
  },
  vs3_SB: {
    raise: 'QQ+, AK, A5s:0.5',
    call: '22-JJ, A6s-AQs, A5s:0.5, A4s, K9s+, QTs+, JTs, T9s, 98s, AJo, AQo, KQo:0.5, ATo:0.25',
    label: 'Your SB open got 3-bet by the BB', note: 'Blind battles are wide: continue fairly often.',
  },

  // ---------------- Squeeze spots: open + caller(s) in front of you ----------------
  sqz_IP: {
    raise: 'QQ+, AK, JJ:0.5, AQs:0.5, A5s:0.25, KQs:0.25',
    call: 'JJ:0.5, 22-TT, AJs, AQs:0.5, ATs:0.5, KQs:0.75, KJs:0.5, QJs, JTs, T9s, 98s, 87s:0.5, 76s:0.5',
    label: 'Open + caller, you are in position', note: 'Squeeze big for value; call hands that love multiway pots (pairs, suited connectors).',
  },
  sqz_SB: {
    raise: 'QQ+, AK, JJ:0.5, AQs:0.5, A5s:0.25',
    call: 'JJ:0.5, TT, 99:0.5, 88:0.5, 77:0.25',
    label: 'Open + caller, you are in the small blind', note: 'Out of position in a multiway pot: squeeze or fold, a few pairs call.',
  },
  sqz_BB: {
    raise: 'QQ+, AK, JJ:0.5, AQs:0.5, A5s:0.25',
    call: 'JJ:0.5, 22-TT, A2s-AJs, A5s:0.75, AQs:0.5, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, ATo+, AKo:0, KTo+, QTo+, JTo',
    label: 'Open + caller, you are in the big blind', note: 'Great price: call wide with suited/connected hands, squeeze premiums.',
  },

  // ---------------- Rarer big-pot spots ----------------
  cold3: {
    raise: 'KK+, AKs, QQ:0.5, AKo:0.5',
    call: 'QQ:0.5, JJ:0.5, AKo:0.25, AQs:0.25',
    label: 'Facing an open and a 3-bet', note: 'Two players have shown strength: continue only with premiums.',
  },
  vs4: {
    raise: 'KK+, AKs, QQ:0.5, AKo:0.5',
    call: 'QQ:0.5, JJ:0.5, AKo:0.5, AQs:0.25',
    label: 'Your 3-bet got 4-bet', note: 'A 4-bet is very strong at live stakes: shove or call with premiums only.',
  },
  vs5: {
    raise: '', call: 'QQ+, AK',
    label: 'Facing a 5-bet shove', note: 'Call with the very top.',
  },
  vs_iso: {
    raise: 'QQ+, AK',
    call: '22-JJ, A9s-AQs, A5s-A2s:0.5, KTs+, QTs+, JTs, T9s, 98s, 87s, 76s, AQo, AJo:0.5, KQo:0.5',
    label: 'You limped and someone raised', note: 'Call with hands that flop well; re-raise premiums.',
  },
};

export const CHARTS = {};
for (const [key, spec] of Object.entries(SPEC)) {
  const c = makeChart(spec.callRest ? { ...spec, call: '' } : spec);
  if (spec.callRest) for (let i = 0; i < 169; i++) c.call[i] = Math.max(0, 1 - c.raise[i]);
  c.key = key; c.callRest = !!spec.callRest;
  CHARTS[key] = c;
}
export const CHART_SPECS = SPEC;
export const ALL_HANDS = ALL;

export const RFI_POSITIONS = ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB'];

export function openerGroup(pos) {
  if (pos === 'UTG' || pos === 'UTG+1' || pos === 'UTG+2' || pos === 'UTG+3') return 'EP';
  if (pos === 'LJ' || pos === 'HJ') return 'MP';
  return pos; // CO, BTN, SB
}
export function limpGroup(pos) {
  if (pos === 'SB' || pos === 'BB') return pos;
  if (pos === 'CO' || pos === 'BTN') return 'LP';
  if (pos === 'LJ' || pos === 'HJ') return 'MP';
  return 'EP';
}
// Tighten a group by one step (used for big opens / tight openers)
export function tighterGroup(g) { return { SB: 'BTN', BTN: 'CO', CO: 'MP', MP: 'EP', EP: 'EP' }[g] || g; }
export function looserGroup(g) { return { EP: 'MP', MP: 'CO', CO: 'BTN', BTN: 'BTN', SB: 'SB' }[g] || g; }
