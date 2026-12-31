import { CONFIG } from '../config.js';
import { Bank } from './bank.js';

const isChips = (n) => Number.isInteger(n) && n >= 0 && n < 1e12;
const known = new Map([...CONFIG.shop.items, ...CONFIG.luxury.items].map((item) => [item.id, item]));
const WORN = ['wrist', 'neck']; // luxury you wear: one of each, or nothing
export const SLOTS = [...new Set(CONFIG.shop.items.map((item) => item.slot))];
const starter = (slot) => CONFIG.shop.items.find((item) => item.slot === slot && item.price === 0).id;

// Everything the game remembers between visits. No graphics and no browser
// storage in here: it turns into plain data and back.
export class Progress {
  // `saved` may be missing, old or damaged. Anything that makes no sense is
  // replaced by the starting value, so a bad save can never stop the game.
  constructor(saved) {
    const s = saved && typeof saved === 'object' ? saved : {};
    const chips = isChips(s.chips) ? s.chips : CONFIG.bank.start;
    this.bank = new Bank(chips, isChips(s.best) ? s.best : chips);
    this.owned = new Set(CONFIG.shop.items.filter((i) => i.price === 0).map((i) => i.id));
    for (const id of Array.isArray(s.owned) ? s.owned : []) if (known.has(id)) this.owned.add(id);
    this.wearing = Object.fromEntries(SLOTS.map((slot) => {
      const id = s.wearing?.[slot];
      return [slot, this.owned.has(id) && known.get(id).slot === slot ? id : starter(slot)];
    }));
    for (const place of WORN) {
      const id = s.wearing?.[place];
      this.wearing[place] = this.owned.has(id) && known.get(id).where === place ? id : null;
    }
    this.met = s.met === true; // has talked to the host
    this.won = s.won === true; // has won a poker night
    this.shown = new Set((Array.isArray(s.shown) ? s.shown : []).filter((id) => Object.hasOwn(CONFIG.opensAt, id))); // tables whose cloth has come off
    const n = s.night;
    const whole = CONFIG.night.stake * (CONFIG.poker.villagers.length + 1);
    this.night = n && Array.isArray(n.chips) && n.chips.length === CONFIG.poker.villagers.length + 1 && n.chips.every(isChips)
      && n.chips[0] > 0 && n.chips.reduce((a, b) => a + b, 0) === whole && isChips(n.hands) && Number.isInteger(n.button) && n.button >= -1 && n.button < n.chips.length
      ? { chips: [...n.chips], hands: n.hands, button: n.button } : null;
  }

  // Tables stay open once your best total has reached them.
  isOpen(table) { return this.bank.best >= CONFIG.opensAt[table]; }

  // Why an item can't be bought, or null if it can.
  problem(id) {
    const item = known.get(id);
    if (!item) return 'unknown';
    if (this.owned.has(id)) return 'owned';
    return this.bank.chips - item.price < CONFIG.shop.keep ? 'chips' : null;
  }

  buy(id) {
    if (this.problem(id)) return false;
    this.bank.take(known.get(id).price);
    this.owned.add(id);
    this.wear(id);
    return true;
  }

  wear(id) {
    if (!this.owned.has(id)) return false;
    const { slot, where } = known.get(id);
    if (slot || WORN.includes(where)) this.wearing[slot ?? where] = id;
    return true;
  }

  // Watches and necklaces can come off again. Clothes are only swapped.
  takeOff(id) {
    const { where } = known.get(id) ?? {};
    if (!where || this.wearing[where] !== id) return false;
    this.wearing[where] = null;
    return true;
  }

  // What Pip pays for something you own, or 0 if it can't be sold.
  worth(id) {
    const item = known.get(id);
    return item?.where && this.owned.has(id) ? Math.floor(item.price * CONFIG.luxury.sellsFor) : 0;
  }

  // Returns the chips you got.
  sell(id) {
    const chips = this.worth(id);
    if (!chips) return 0;
    this.takeOff(id);
    this.owned.delete(id);
    this.bank.give(chips);
    return chips;
  }

  item(slot) { return known.get(this.wearing[slot]); }

  // `chips` can be lower than the bank says when a bet is still on the table.
  toJSON(chips = this.bank.chips) {
    return {
      version: 1, chips, best: this.bank.best, owned: [...this.owned], wearing: { ...this.wearing },
      met: this.met, won: this.won, shown: [...this.shown], night: this.night,
    };
  }
}
