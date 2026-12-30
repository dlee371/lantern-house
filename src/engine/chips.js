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

// Pick chips out of a pile to pay an exact amount. `values` is what the pile
// holds. If the pile cannot make the amount exactly, one chip gets changed.
// Returns which chips to hand over, and how to break the changed one.
export function payFrom(values, amount) {
  const total = values.reduce((a, b) => a + b, 0);
  if (!Number.isInteger(amount) || amount < 0 || amount > total) throw new Error(`Cannot pay ${amount} from ${total}`);
  // Biggest first always works, because every chip divides into the next one up.
  const order = values.map((_, i) => i).sort((a, b) => values[b] - values[a] || b - a);
  const pay = [];
  let left = amount;
  for (const i of order) if (values[i] <= left) { pay.push(i); left -= values[i]; }
  if (left === 0) return { pay, change: null };
  const index = order.filter((i) => !pay.includes(i)).at(-1); // smallest chip left
  return { pay, change: { index, hand: chipsFor(left), keep: chipsFor(values[index] - left) } };
}
