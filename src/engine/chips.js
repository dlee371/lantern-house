import { CONFIG } from '../config.js';

// Turn an amount into chip values. If that gives fewer than minCount chips,
// break big ones into smaller ones so there is more to throw around.
// The total never changes.
export function chipsFor(amount, minCount = 1) {
  if (!Number.isInteger(amount) || amount < 0) throw new Error(`Bad chip amount: ${amount}`);
  const change = (value, allowed) => {
    const out = [];
    for (const v of allowed) while (value >= v) { out.push(v); value -= v; }
    return out;
  };
  let chips = change(amount, CONFIG.chipValues);
  while (chips.length < minCount) {
    const biggest = Math.max(...chips);
    if (!(biggest > 1)) break;
    chips.splice(chips.indexOf(biggest), 1);
    chips.push(...change(biggest, CONFIG.chipValues.filter((v) => v < biggest)));
  }
  return chips.sort((a, b) => b - a);
}
