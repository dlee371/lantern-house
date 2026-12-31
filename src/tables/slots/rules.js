import { LINES, exactOdds } from '../../engine/slots.js';

const { total, ways, wins, comesBack } = exactOdds();
const fmt = (n) => Math.round(n).toLocaleString('en-US');

export const RULES = `
  <p><strong>Pick a bet and pull the lever. The middle row is the one that counts.</strong></p>
  <table><tr><th>Middle row</th><th>Your bet comes back</th><th>Chance</th></tr>
  ${LINES.map((l) => `<tr><td>${l.name}</td><td>× ${l.pays}</td><td>1 in ${fmt(total / ways[l.id])}</td></tr>`).join('')}</table>
  <p><strong>The honest part.</strong> All three reels are the same, and every stop is equally likely. Around 1 spin in ${fmt(1 / wins)} wins.</p>
  <p>Over a long time, about ${fmt(comesBack * 100)} of every 100 chips come back, so the machine slowly wins. It has no memory: it is never "due", and nothing you do changes the odds.</p>
  <p class="keys">Drag the lever, press Pull, or press Space. Space also hurries the reels.</p>`;
