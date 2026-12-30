import { CONFIG } from '../config.js';

// bet = what you put in, returned = what came back, stake included.
// Only a real profit gets a tier, so a loss can never be dressed up as a win.
export function classifyPayout(bet, returned) {
  const profit = returned - bet;
  if (profit < 0) return { outcome: 'loss', profit, tier: null };
  if (profit === 0) return { outcome: 'push', profit, tier: null };
  const ratio = profit / bet;
  const tier = CONFIG.payoutTiers.findLast((t) => ratio >= t.from);
  return { outcome: 'win', profit, tier: tier.name };
}

// The numbers shown while counting up: whole, rising, ending exactly on amount.
export function countSteps(amount, steps) {
  const out = [];
  for (let i = 1; i <= steps; i++) {
    const n = i === steps ? amount : Math.round(amount * (i / steps) ** 1.6);
    if (n > (out.at(-1) ?? 0)) out.push(n);
  }
  return out;
}
