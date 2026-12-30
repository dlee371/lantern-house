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
  poker: {
    smallBlind: 10, bigBlind: 20, buyIn: 2000, // buyIn is the most you can sit down with
    deals: 120, // how many possible endings a villager imagines before deciding after the flop
    // play: share of starting hands worth playing. raise: how many of those they raise with.
    // bluff: chance to bet with nothing. bet: usual bet as a share of the pot.
    // stubborn: how far they call past what the price is worth. fear: how much a big bet scares them.
    // value: how far ahead they want to be before betting. reads: guesses what others hold from their bets.
    villagers: [
      { id: 'careful', name: 'Tilda', style: 'Careful', play: 0.15, raise: 0.4, bluff: 0.02, bet: 0.5, stubborn: -0.04, fear: 0.2, value: 0.2, reads: false,
        habit: 'Folds most hands. When Tilda bets, believe it.' },
      { id: 'bold', name: 'Rollo', style: 'Bold', play: 0.42, raise: 0.7, bluff: 0.3, bet: 0.9, stubborn: 0.02, fear: 0.03, value: 0.05, reads: false,
        habit: 'Raises a lot, bets big, and often has nothing.' },
      { id: 'curious', name: 'Fenn', style: 'Curious', play: 0.6, raise: 0.08, bluff: 0.03, bet: 0.4, stubborn: 0.13, fear: 0, value: 0.3, reads: false,
        habit: 'Calls to see what happens. Hard to bluff.' },
      { id: 'sharp', name: 'Isolde', style: 'Sharp', play: 0.27, raise: 0.75, bluff: 0.12, bet: 0.65, stubborn: 0, fear: 0.05, value: 0.1, reads: true,
        habit: 'Weighs the price of every call, and notices how you bet.' },
    ],
  },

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
