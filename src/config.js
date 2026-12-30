// Every number you might want to change lives here.
export const CONFIG = {
  title: 'Lantern House',

  // Starting values for the tuning panel. Use "Copy values" in the panel,
  // then paste over this block to make your favourites permanent.
  tuning: {
    bounce: 0.5, // 0 = no overshoot, 1 = very springy
    speed: 1, // 1 = normal, 2 = twice as fast
    shake: 0.6, // camera shake and kick
    glow: 0.6, // light bloom
    heat: 0.15, // stands in for bet size until there is real betting
    sound: 0.6,
    effects: 'high', // 'high' or 'low'
    reducedMotion: false,
  },

  cards: {
    dealGap: 0.08, // seconds between dealt cards
    flightTime: 0.4,
    sway: 0.016, // idle sway, in radians
    hoverLift: 0.28,
  },

  bank: {
    start: 1000,
    gift: 500, // from the host when you go broke
    brokeBelow: 10, // fewer chips than the smallest bet
  },

  blackjack: { decks: 6, reshuffleAt: 0.75, betStep: 10 },
  roulette: { betStep: 10, history: 10 },
  baccarat: { decks: 8, reshuffleAt: 0.9, betStep: 20, commission: 5 }, // percent taken from Banker wins
  poker: { smallBlind: 10, bigBlind: 20, buyIn: 2000 }, // buyIn is the most you can sit down with

  // Highest first. 1 and 5 exist because baccarat commission leaves odd amounts.
  chipValues: [1000, 500, 100, 50, 10, 5, 1],

  // Tier = profit divided by bet. The highest tier reached wins.
  payoutTiers: [
    { name: 'small', from: 0, steps: 6 },
    { name: 'medium', from: 1.5, steps: 10 },
    { name: 'big', from: 5, steps: 16 },
    { name: 'huge', from: 20, steps: 24 },
  ],

  graphics: {
    maxPixelRatio: 1.25, // 1.5 is a touch sharper but drops frames on a 2020 Intel MacBook Pro
    slowFrameMs: 19.5, // average above this means we are missing 60 fps
  },
};
