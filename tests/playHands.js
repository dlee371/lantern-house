// Plays automatic poker hands and counts what everyone did. Used by the tests
// and by `npm run villagers`.
import { Poker } from '../src/engine/poker.js';
import { createRng } from '../src/engine/rng.js';
import { Notes, decide } from '../src/engine/villagers.js';

export const villager = (who) => (view, rng, notes) => decide(view, who, rng, notes);
export const check = (view) => ({ type: view.legal.canCheck ? 'check' : 'call' });
export const shove = (view) => (view.legal.canRaise ? { type: 'raise', to: view.legal.maxTo } : check(view));

// Plays many hands and counts what each player did. Everyone starts each hand
// with the same chips, so results can be compared.
export function play(players, hands, seed, stack = 2000) {
  const cardRng = createRng(seed); const mindRng = createRng(seed + 1);
  const game = new Poker({ rng: cardRng, chips: players.map(() => stack) });
  const notes = new Notes(players.length);
  const stats = players.map(() => ({ played: 0, raised: 0, bets: 0, calls: 0, folds: 0, faced: 0, saw: 0, showdowns: 0, net: 0, size: 0, sized: 0 }));
  for (let h = 0; h < hands; h++) {
    players.forEach((_, s) => game.setChips(s, stack));
    game.startHand();
    const joined = new Set(); const raisers = new Set(); let result;
    while (game.phase === 'betting') {
      const seat = game.turn; const view = game.view(seat); const st = stats[seat];
      const action = players[seat](view, mindRng, notes);
      if (view.street === 'preflop') {
        if (action.type === 'call' || action.type === 'raise') joined.add(seat);
        if (action.type === 'raise') raisers.add(seat);
      } else {
        if (action.type === 'raise') { st.bets++; if (view.legal.canCheck && action.to < view.legal.maxTo) { st.size += action.to / view.pot; st.sized++; } }
        if (action.type === 'call') st.calls++;
        if (!view.legal.canCheck) { st.faced++; if (action.type === 'fold') st.folds++; }
      }
      result = game.act(action).at(-1);
    }
    notes.record(game.history);
    stats.forEach((st, s) => {
      st.played += joined.has(s); st.raised += raisers.has(s); st.net += result.won[s] - result.put[s];
      if (result.contested && result.hands[s]) st.showdowns++;
    });
  }
  return stats.map((s) => ({
    played: s.played / hands, raised: s.raised / hands, foldsToBet: s.folds / s.faced, betsPerCall: s.bets / s.calls,
    betSize: s.size / s.sized, showdowns: s.showdowns / hands, net: s.net / hands,
  }));
}
