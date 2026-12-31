import { CONFIG } from '../config.js';

const whole = (n) => { if (!Number.isInteger(n) || n < 0) throw new Error(`Bad chip amount: ${n}`); };

// The player's chips. The only place where they are added or removed.
export class Bank {
  // `best` is the most chips ever held. It decides which tables are open.
  constructor(chips = CONFIG.bank.start, best = chips) { whole(chips); whole(best); this.chips = chips; this.best = Math.max(chips, best); }

  take(n) {
    whole(n);
    if (n > this.chips) throw new Error(`Tried to take ${n} from ${this.chips}`);
    this.chips -= n;
  }

  give(n) { whole(n); this.chips += n; this.best = Math.max(this.best, this.chips); }
  get broke() { return this.chips < CONFIG.bank.brokeBelow; }

  // Too few chips to bet with? The host tops you up. Returns how many were given.
  rescue() {
    if (!this.broke) return 0;
    this.give(CONFIG.bank.gift);
    return CONFIG.bank.gift;
  }
}
