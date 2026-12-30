import { CONFIG } from './config.js';
import { Stage } from './juice/stage.js';
import { loadTuning } from './juice/tuning.js';
import { BlackjackTable } from './tables/blackjack/blackjack.js';
import { Lab } from './tables/lab/lab.js';
import { buildTuningPanel } from './ui/tuningPanel.js';

document.title = CONFIG.title;
loadTuning();

function start() {
  const query = new URLSearchParams(location.search);
  const stage = new Stage(document.getElementById('game'), { position: [0, 9.6, 7.1], look: [0, 0, 0.55] });
  stage.addLights();
  const seed = query.has('seed') ? Number(query.get('seed')) >>> 0 : undefined;
  const table = query.has('lab') ? new Lab(stage) : new BlackjackTable(stage, { seed });
  stage.onFrame = () => table.update();

  const panel = document.getElementById('panel');
  buildTuningPanel(panel, {
    onQualityChange: () => stage.governor.reset(),
    getStats: () => stage,
    link: query.has('lab') ? ['./', 'Back to blackjack'] : ['?lab', 'Open the playground'],
  });

  window.addEventListener('pointerdown', () => stage.sound.wake(), true);
  window.addEventListener('keydown', (e) => {
    stage.sound.wake();
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.code === 'KeyT') panel.hidden = !panel.hidden;
    if (e.code === 'Space') {
      if (e.target.closest?.('button, input, a')) return;
      e.preventDefault();
      if (stage.director.skip()) return;
    }
    table.onKey(e.code);
  });
  stage.start();
  if (import.meta.env.DEV) window.lantern = { stage, table };
}

try { start(); } catch (error) {
  console.error(error);
  const p = document.createElement('p');
  p.className = 'oops';
  p.textContent = 'The 3D table could not start. This game needs WebGL 2, so try an up-to-date browser with graphics acceleration turned on.';
  document.body.append(p);
}
