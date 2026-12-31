# Lantern House

![Sitting down at the poker table and winning an all-in hand](docs/clip.gif)

A small, cozy 3D card house that runs in the browser. Walk around a lantern-lit room, sit down, and the evening turns into a card table with weight, sparks and a heartbeat.

**Play:** https://dlee371.github.io/lantern-house/

It uses play chips only. There is no real money, no purchases, no ads, no accounts and no timers.

## What's inside

- **Blackjack**, **roulette**, **baccarat** with a card you peel yourself, and **no-limit Texas hold'em** against four villagers with their own habits.
- A **slot machine** with a lever you pull. Its reels are fair, and its rules card shows the exact chance of every win.
- **Fancy things** to waste your chips on: watches, diamonds, a gold teapot, two vintage cars and a supercar on a spinning stage. They stand around the village, and the shop buys them back for half.
- Tables open as your best chip total grows: roulette at 2,000, baccarat at 4,000 and poker at 8,000. Settings can open them all at once.
- A counter with robes, hats, lantern lights and card backs. They change how things look, never the odds.
- A poker night with rising blinds and no buying back in. Win it to see the ending.
- Music that follows you from the room to the table, made in code like every other sound.

Walk with WASD, the arrow keys, or by clicking the floor. E interacts and Esc stands up. Everything at a table works with the mouse, and Space or a click hurries any animation.

## Run it

You need Node 20.19 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the tests, and `npm run build` makes the static site in `dist`. Add `?lab` to the address for the playground, where sliders change how everything feels, or `?rich` to borrow 3,000,000 chips without touching your save.

## How it's built

Plain JavaScript, [Three.js](https://threejs.org) for 3D, Vite for building and Vitest for tests.

| Folder | What lives there |
| --- | --- |
| `src/engine` | The rules, the villagers' decisions, the bank and the saved progress. No graphics. |
| `src/juice` | Movement, cards, chips, camera, sound, music and effects. |
| `src/tables` | What each game looks like and how you play it. |
| `src/world` | The room, the villagers and walking. |
| `src/ui` | Words, buttons, settings and the shop. |

One rule holds it together: **the engine decides, then the animation shows it.** By the time a card starts to turn, the result is already fixed. Skipping an animation can't change it, and nothing adjusts the odds. The numbers worth changing, from payouts to blinds, are in `src/config.js`.

Progress is saved in your browser only. Closing the page in the middle of a hand counts as leaving it, so the bet is lost.

## How it's tested

- Every one of the 2,598,960 five-card poker hands is sorted into its category and counted.
- 10,000 automatic poker hands, with side pots and split pots, must neither gain nor lose a chip. A second, slower calculation has to agree on who gets what.
- 60 whole poker nights are played by villagers, to check that a night always ends and can be won.
- Damaged save data must never stop the game.
- During development, hundreds of fast hands were also played in the browser, comparing the chips on the table with the engine.

## Who made what

**What AI built:** Claude wrote the code, the tests, the drawings, the sounds and the music, working from my brief one phase at a time.

**What I decided:** the idea and the rules of the project, and what was good enough to keep. Readable, classic cards came first. I sent the chip movement back until it felt right, asked for the baccarat peel to show the number and suit in the corner, chose a separate poker night for the ending, and held the game back from going online until it was finished.

**One real bug testing caught:** for a while, nobody could walk to the shop. The gaps on both sides of the blackjack table were blocked, partly by two signs. The shop itself had been checked, but only by opening it directly, never by walking there. It came to light when the slot machine was added at the back of the room: a test that explores the floor from the front door reported that the new machine couldn't be reached. The shop, in the same corner, had been cut off all along, and that test had never included it. The signs and the roulette table moved, and the test now has to reach the shop too.
