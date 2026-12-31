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
    music: 0.5,
    openAll: false, // opens every table at once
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

  // The most chips you must have held for each table to open. It then stays open.
  opensAt: { blackjack: 0, slots: 0, roulette: 2000, baccarat: 4000, poker: 8000 },

  // Poker night: the stake each player brings, and how the blinds climb.
  night: {
    stake: 2000,
    handsPerLevel: 5,
    blinds: [[10, 20], [20, 40], [30, 60], [50, 100], [80, 160], [120, 240], [200, 400], [300, 600], [500, 1000]],
  },

  // Looks only. Nothing here changes a card, a bet or the odds.
  shop: {
    keep: 100, // you can't spend your last chips here
    items: [
      { id: 'robe-lake', slot: 'robe', name: 'Lake robe', price: 0, color: '#2f7f8a' },
      { id: 'robe-moss', slot: 'robe', name: 'Moss robe', price: 200, color: '#5a7f3c' },
      { id: 'robe-plum', slot: 'robe', name: 'Plum robe', price: 400, color: '#7a3f6b' },
      { id: 'robe-ember', slot: 'robe', name: 'Ember robe', price: 800, color: '#c4502f' },
      { id: 'robe-night', slot: 'robe', name: 'Midnight robe', price: 1500, color: '#2a2f5c' },
      { id: 'hat-feather', slot: 'hat', name: 'Feather cap', price: 0, color: '#d9643f' },
      { id: 'hat-straw', slot: 'hat', name: 'Straw hat', price: 300, color: '#e3b95c' },
      { id: 'hat-flowers', slot: 'hat', name: 'Flower crown', price: 700, color: '#e88a8a' },
      { id: 'hat-star', slot: 'hat', name: 'Star-gazer hat', price: 2500, color: '#3b3f80' },
      { id: 'lamp-amber', slot: 'lantern', name: 'Amber lantern', price: 0, color: '#ffb347' },
      { id: 'lamp-rose', slot: 'lantern', name: 'Rose lantern', price: 250, color: '#ff6f8b' },
      { id: 'lamp-jade', slot: 'lantern', name: 'Jade lantern', price: 500, color: '#5fe08a' },
      { id: 'lamp-moon', slot: 'lantern', name: 'Moon lantern', price: 1000, color: '#7fb4ff' },
      { id: 'back-ripple', slot: 'back', name: 'Ripple cards', price: 0, color: '#7d1f33' },
      { id: 'back-leaf', slot: 'back', name: 'Leaf cards', price: 400, color: '#2c5a3c' },
      { id: 'back-star', slot: 'back', name: 'Starry cards', price: 900, color: '#232c5e' },
      { id: 'back-sun', slot: 'back', name: 'Sunrise cards', price: 1800, color: '#b0502a' },
    ],
  },

  // Expensive things to show off. Pip buys them back whenever you like.
  // `where`: 'wrist' and 'neck' are worn, the rest stand in the village.
  luxury: {
    sellsFor: 0.5, // the share of the price you get back
    items: [
      { id: 'watch-steel', where: 'wrist', name: 'Merriwick wristwatch', price: 5000, by: 'Pip', remark: 'Very smart. The kettle still takes four minutes.' },
      { id: 'neck-pearls', where: 'neck', name: 'String of pearls', price: 8000, by: 'Pip', remark: 'Lovely. My nan had some just like them. Hers were buttons.' },
      { id: 'watch-gold', where: 'wrist', name: 'Merriwick Moonphase', price: 25000, by: 'Pip', remark: 'It tells you when the moon is out? So does the window.' },
      { id: 'neck-ruby', where: 'neck', name: 'Halloway ruby', price: 40000, by: 'Pip', remark: 'Ooh, red. That will hide the jam.' },
      { id: 'car-runabout', where: 'left', name: 'Bumblewick Runabout', price: 60000, by: 'Marrow', remark: 'There is a car in my hedge.' },
      { id: 'gold-teapot', where: 'mantel', name: 'Solid gold teapot', price: 100000, by: 'Marrow', remark: 'It does not pour. I checked.' },
      { id: 'car-tourer', where: 'right', name: 'Halloway Grand Tourer', price: 250000, by: 'Marrow', remark: 'What a long car. I believe it is longer than the road.' },
      { id: 'neck-ice', where: 'neck', name: 'Diamond fox chain', price: 120000, by: 'Pip', remark: 'Careful near the fire, dear. It looks like it might melt.' },
      { id: 'watch-ice', where: 'wrist', name: 'Merriwick Blizzard', price: 150000, by: 'Pip', remark: 'Is it meant to be that bright? The moths have found you.' },
      { id: 'car-super', where: 'stage', name: 'Volpino Fulmine', price: 750000, by: 'Marrow', remark: 'Three hundred an hour, you say. The lane is forty steps long.' },
    ],
  },

  blackjack: { decks: 6, reshuffleAt: 0.75, betStep: 10 },
  slots: { bets: [10, 50, 100, 500] }, // the pictures and what they pay are in engine/slots.js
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
  chipValues: [1000000, 100000, 25000, 5000, 1000, 500, 100, 50, 10, 5, 1],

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
