export const RULES = `
  <p><strong>Bet on which hand ends closer to 9.</strong></p>
  <p>Two hands are dealt, called Player and Banker. They are only names: you can bet on either one, or on a tie.</p>
  <p>Aces count 1. Tens, jacks, queens and kings count 0. Only the last digit matters, so 7 and 8 make 15, which counts as 5.</p>
  <dl>
    <dt>Player</dt><dd>Pays 1 to 1.</dd>
    <dt>Banker</dt><dd>Pays 1 to 1, less 5%, because it wins a little more often.</dd>
    <dt>Tie</dt><dd>Pays 8 to 1. On a tie, Player and Banker bets come back.</dd>
  </dl>
  <p>An 8 or 9 in the first two cards ends the round. If not, a hand may get a third card. Fixed rules decide that, so there is nothing for you to choose.</p>
  <p><strong>The squeeze:</strong> drag a corner of the glowing card to see its number and suit. Keep pulling to turn it over.</p>
  <p class="keys">Keys: Space deal, or turn the card over. R repeat, Z undo. Right-click takes a bet back.</p>`;
