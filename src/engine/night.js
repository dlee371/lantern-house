import { CONFIG } from '../config.js';

// Poker night: everyone brings the same chips, the blinds keep rising and
// nobody buys back in. The last one with chips takes everything.
export class PokerNight {
  constructor({ chips, hands = 0, button = -1 } = {}) {
    this.chips = chips ?? Array(CONFIG.poker.villagers.length + 1).fill(CONFIG.night.stake);
    this.hands = hands;
    this.button = button;
  }

  get level() { return Math.min(Math.floor(this.hands / CONFIG.night.handsPerLevel), CONFIG.night.blinds.length - 1); }
  get blinds() { const [smallBlind, bigBlind] = CONFIG.night.blinds[this.level]; return { smallBlind, bigBlind }; }
  get prize() { return this.chips.reduce((a, b) => a + b, 0); }

  // Before each hand. Returns true when the blinds have just gone up.
  begin(game) {
    const before = game.blinds.bigBlind;
    game.setBlinds(this.blinds);
    return this.hands > 0 && this.blinds.bigBlind > before;
  }

  // After each hand: 'won', 'lost', or null while it goes on.
  finish(game) {
    this.hands++;
    this.chips = game.players.map((p) => p.chips);
    this.button = game.button;
    if (!this.chips[0]) return 'lost';
    return this.chips.slice(1).every((n) => !n) ? 'won' : null;
  }

  // What to remember if the page closes right now. In the middle of a hand that
  // counts as folding: the pot goes to a villager who is still in it.
  save(game, playing) {
    if (!playing) return { chips: [...this.chips], hands: this.hands, button: this.button };
    const chips = game.players.map((p) => p.chips);
    if (game.phase === 'betting') {
      const heir = game.players.findIndex((p, s) => s > 0 && p.cards.length && !p.folded);
      chips[heir] += game.pot;
    }
    return { chips, hands: this.hands + 1, button: game.button };
  }
}
