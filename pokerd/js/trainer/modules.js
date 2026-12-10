// Curriculum: spot families ordered by how often they come up x how much money they're worth (80/20).

export const MODULES = [
  {
    id: 'rfi', street: 'pre', title: 'Opening the Pot', sub: 'Folded to you: raise or fold?', icon: '🚪', freq: 1.0,
    why: 'Your most common decision. Getting opening ranges right by position is the single biggest preflop edge.',
    lesson: [
      ['The idea', 'When everyone folds to you, you <b>raise or fold</b>. Open-limping gives the blinds a cheap look and throws away your chance to win the pot right away.'],
      ['Position is everything', 'The later your seat, the fewer players can wake up with a big hand, and the more often you act last after the flop. So your range widens as you move toward the button.'],
      ['Rough opening sizes', 'UTG ~12% · UTG+1 ~14% · UTG+2 ~17% · Lojack ~21% · Hijack ~25% · Cutoff ~32% · Button ~46% · Small blind ~44%.'],
      ['Early position core', 'Pairs 66+ (smaller pairs sometimes), ATs+, A5s, KTs+, QTs+, JTs, AJo+, KQo. Fold KJo, QJo, ATo most of the time.'],
      ['Button core', 'Any pair, any suited ace or king, most suited queens/jacks/connectors, any ace offsuit (weak ones sometimes), K9o+, Q9o+, J9o+, T8o+.'],
      ['Sizing', 'Open to 2.5–3bb. At live $1/$2, $6–$10 is standard; going bigger is fine when the table calls too much.'],
    ],
    mistakes: ['Playing offsuit broadways (KJo, QTo) from early position', 'Folding too much on the button and cutoff', 'Open-limping'],
  },
  {
    id: 'limpers', street: 'pre', title: 'Facing Limpers', sub: 'Isolate, over-limp, or fold', icon: '🐌', freq: 0.9,
    why: 'The live $1/$2 staple. Limpers are usually weak players with weak ranges — this is where a lot of money is made.',
    lesson: [
      ['Who limps?', 'Mostly recreational players with wide, weak ranges — if they had a great hand they would usually raise.'],
      ['Isolate', 'Raise with hands that are ahead of limping ranges and play well heads-up: big pairs, big aces, good broadways. Size it about <b>4bb + 1bb per limper</b> (more out of position) — small raises get several callers.'],
      ['Over-limp', 'Hands that want a cheap, multiway flop: small pairs (set mining), suited connectors, suited aces.'],
      ['Fold', 'Weak offsuit hands like KTo, QJo, A8o from early seats — they make second-best pairs in multiway pots.'],
      ['From the blinds', 'BB: you can check for free — raise only strong hands (you\'ll be out of position). SB: completing is half price — complete wide, raise premiums big.'],
    ],
    mistakes: ['Limping behind with strong hands like AQ or JJ', 'Small iso-raises that invite the whole table', 'Over-limping offsuit trash'],
  },
  {
    id: 'bb_defense', street: 'pre', title: 'Big Blind Defense', sub: 'Defending vs a single raise', icon: '🛡️', freq: 0.75,
    why: 'You\'re in the BB every orbit. Folding too much here quietly bleeds money; defending junk vs early raises does too.',
    lesson: [
      ['The discount', 'You already have 1bb in and you close the action, so you get the best price at the table. Vs a 3bb open (SB folded) you call 2bb to win 6.5bb: you need roughly 24% equity.'],
      ['But you\'re out of position', 'You won\'t realize all of your equity, so prefer hands that play well: suited hands, connected hands, pairs, good aces.'],
      ['Who opened matters', 'Defend ~20% vs early opens and ~55–60% vs a button open.'],
      ['3-betting', 'Value with your best hands; bluff with suited wheel aces (A5s–A2s): they block AA/AK and make straights and nut flushes.'],
      ['Bigger opens = tighter defense', 'Live opens of 5bb+ give you a worse price: fold more of the bottom.'],
    ],
    mistakes: ['Over-folding vs button and cutoff steals', 'Defending weak offsuit hands vs early raisers', 'Never 3-betting'],
  },
  {
    id: 'vs_open', street: 'pre', title: 'Facing a Raise', sub: '3-bet, call, or fold', icon: '⚔️', freq: 0.8,
    why: 'Calling raises with dominated hands is the most expensive habit at low stakes.',
    lesson: [
      ['It takes a better hand to call a raise than to open', 'The raiser has a strong range — especially from early position.'],
      ['3-bet or fold', 'With strong hands prefer 3-betting. From the small blind, almost always 3-bet or fold.'],
      ['When to call', 'In position, with hands that play well: pairs (set mining) and suited broadways. Avoid offsuit hands that get dominated (KJo, QJo, ATo).'],
      ['Sizes', '3-bet to ~3x in position, ~4x out of position.'],
      ['Adjust to the raiser', 'Nit raises → tighten a lot. A Calling Station who raises usually has it. Maniac → 3-bet wider for value.'],
    ],
    mistakes: ['Cold-calling with KJo/QJo/ATo', 'Flatting from the small blind', 'Not 3-betting strong hands for value'],
  },
  {
    id: 'flop_cbet', title: 'Flop: C-Betting', sub: 'You raised preflop and got called', icon: '🎯', freq: 0.7,
    why: 'Continuation bets are the most common postflop decision for the preflop raiser.',
    lesson: [
      ['Range advantage', 'As the preflop raiser you hold more big pairs and big cards. On boards that favor your range you can bet often; on boards that hit the caller, check more.'],
      ['Texture guide', '<b>Dry high-card</b> (K72r): small bet (~⅓) often. <b>Paired</b> (77x): small, often. <b>Wet/connected</b> (JT8, 976): bet less, bigger when you do. <b>Low & connected</b>: check a lot. <b>Monotone</b>: small and careful.'],
      ['Hand classes', 'Value (top pair+): usually bet. Strong draws: great semi-bluffs. Medium hands (second pair, weak top pair): often check for pot control. Air: bluff when the board favors you and they can fold.'],
      ['Position', 'In position you can c-bet more; out of position check more and play a tighter betting range.'],
      ['Opponents', 'Vs Calling Stations: stop bluffing, bet value bigger. Vs Nits: c-bet bluff liberally.'],
    ],
    mistakes: ['Auto c-betting every flop (especially multiway or vs stations)', 'Checking strong hands on wet boards', 'Using one bet size for everything'],
  },
  {
    id: 'flop_defend', title: 'Flop: Facing a Bet', sub: 'You called preflop — now what?', icon: '🧱', freq: 0.7,
    why: 'Folding too much to c-bets (or calling with nothing) is a top leak for the preflop caller.',
    lesson: [
      ['Pot odds', 'Call X into a pot of P (after their bet): you need X / (P + X) equity. ⅓-pot bet → 20%; ½ pot → 25%; pot → 33%.'],
      ['MDF', 'Minimum defense frequency = pot / (pot + bet). Vs ½ pot you should continue with ~67% of your range or they profit by betting any two cards.'],
      ['Who continues', 'Pairs, good draws, and overcards with backdoor draws. Fold no-pair, no-draw hands.'],
      ['Raise', 'Your strongest hands and some strong draws (semi-bluffs that can win immediately or improve).'],
      ['Rule of 2 & 4', 'Approximate equity: outs × 2 for one card, outs × 4 for two cards (when all-in).'],
    ],
    mistakes: ['Folding every miss (overfolding)', 'Calling down with no pair and no draw', 'Never raising draws'],
  },
  {
    id: 'turn', title: 'Turn Play', sub: 'Barrel, check, call or fold', icon: '🔄', freq: 0.55,
    why: 'Pots get big on the turn; this is where solid players separate from the rest.',
    lesson: [
      ['Barrel or give up', 'Keep betting when the turn helps your range or gives you equity (draws, scary overcards); slow down with medium hands; give up pure air on bad cards.'],
      ['Facing turn bets', 'Turn bets are stronger than flop bets. One pair hands need care; draws need a price — use one-card odds (outs × 2) unless you\'re all-in.'],
      ['Pot control', 'With medium hands, checking keeps the pot small and bluffs in their range.'],
      ['Size up for value', 'Strong hands want to build the pot for a river shove: ⅔–¾ pot is typical.'],
    ],
    mistakes: ['Firing the turn with no equity vs a station', 'Calling turn bets with draws without the right price', 'Checking strong hands on scary turns'],
  },
  {
    id: 'river', title: 'River Play', sub: 'Value bets, bluffs and bluff-catchers', icon: '🌊', freq: 0.5,
    why: 'River decisions are pure math and reads. Big pots, big mistakes.',
    lesson: [
      ['Value bet', 'Bet when you beat more than half of the hands that will call. Vs stations, value-bet thinner and bigger.'],
      ['Bluff', 'Bluff with hands that can\'t win at showdown (missed draws) against players who can fold. Don\'t bluff stations.'],
      ['Bluff-catch', 'Call when your chance of winning beats the price. Passive players\' river bets are rarely bluffs; maniacs bluff a lot.'],
      ['Sizing', 'With a polarized range (nuts or air), bet bigger. With thin value, bet smaller.'],
    ],
    mistakes: ['Paying off passive players\' big river bets', 'Missing thin value vs stations', 'Bluffing players who never fold'],
  },
  {
    id: 'vs_3bet', street: 'pre', title: 'Facing a 3-Bet', sub: 'You opened and got re-raised', icon: '🔥', freq: 0.35,
    why: 'Less frequent at live tables, but every 3-bet pot is big.',
    lesson: [
      ['Continue with the top of your range', 'Roughly the top third to half of your opening range continues; folding the rest is fine.'],
      ['4-bet', 'For value with QQ+/AK (KK+/AK vs early tight players) plus a few bluffs with A5s/A4s.'],
      ['Call', 'With pairs and suited broadways, especially in position.'],
      ['Live adjustment', 'Low-stakes 3-bets are value-heavy. Hands like AJo, KQo and small pairs often should fold.'],
    ],
    mistakes: ['Calling 3-bets out of position with weak hands', 'Not folding enough to tight players', 'Never 4-betting for value'],
  },
  {
    id: 'multiway', title: 'Multiway Pots', sub: 'Three or more players see the flop', icon: '👥', freq: 0.45,
    why: 'Live $1/$2 sees lots of multiway pots — and most players play them like heads-up.',
    lesson: [
      ['Someone usually has something', 'With every extra opponent, the chance that at least one of them connected goes up.'],
      ['Bet for value', 'C-bet less, mostly with strong hands and strong draws. Bluffs lose value fast.'],
      ['One pair goes down', 'Top pair weak kicker and middle pairs are worth less. Keep pots smaller.'],
      ['Nut draws go up', 'Draws to the nuts get paid by multiple players.'],
    ],
    mistakes: ['C-bet bluffing into three players', 'Overplaying one pair in big multiway pots'],
  },
  {
    id: 'squeeze', street: 'pre', title: 'Squeezes', sub: 'An open plus callers in front of you', icon: '🗜️', freq: 0.3,
    why: 'Common live: a raise and two callers. Knowing when to squeeze and when to just call is valuable.',
    lesson: [
      ['Callers are capped', 'They would usually 3-bet their best hands, so the opener is the main threat.'],
      ['Size up', 'Squeeze to ~4x the open + 1x per caller. Small 3-bets give everyone a great price.'],
      ['Call for multiway value', 'Pairs and suited connectors play well multiway, especially in position.'],
    ],
    mistakes: ['Small squeezes that get three callers', 'Cold-calling multiway pots with dominated offsuit hands'],
  },
  {
    id: 'bvb', street: 'pre', title: 'Blind vs Blind', sub: 'Small blind vs big blind battles', icon: '🥊', freq: 0.3,
    why: 'Folded to the blinds happens all the time. Ranges are wide and aggression wins.',
    lesson: [
      ['Small blind', 'Raise a wide range (~40–45%): only the BB is left. Fold the junk; avoid limping as a habit.'],
      ['Big blind vs SB raise', 'You have position: defend very wide (~60%) and 3-bet aggressively.'],
      ['Big blind vs SB limp', 'Raise strong and good-playing hands; check the rest — never fold.'],
    ],
    mistakes: ['Folding the SB too often', 'BB folding too much vs SB steals'],
  },
  {
    id: 'vs_4bet', street: 'pre', title: '4-Bet Pots', sub: 'The rare monster-pot spots', icon: '💣', freq: 0.1,
    why: 'Rare, but the pots are huge. Live 4-bets are almost always premiums.',
    lesson: [
      ['Respect the 4-bet', 'At low stakes a 4-bet is very often QQ+/AK.'],
      ['Shove or fold', 'With a low stack-to-pot ratio, continue with hands you\'re happy to get all-in with.'],
    ],
    mistakes: ['Calling 4-bets with hands like AQ/JJ vs tight players'],
  },
];

export const MODULE_BY_ID = Object.fromEntries(MODULES.map((m) => [m.id, m]));

// Mastery tiers
export function masteryTier(stat) {
  if (!stat || stat.n < 5) return { id: 'new', label: 'New', stars: 0 };
  const m = stat.mastery;
  if (stat.n >= 40 && m >= 88) return { id: 'gold', label: 'Gold', stars: 3 };
  if (stat.n >= 25 && m >= 78) return { id: 'silver', label: 'Silver', stars: 2 };
  if (stat.n >= 10 && m >= 65) return { id: 'bronze', label: 'Bronze', stars: 1 };
  return { id: 'learning', label: 'Learning', stars: 0 };
}
