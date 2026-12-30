import { CONFIG } from './config.js';
import { Stage } from './juice/stage.js';
import { loadTuning } from './juice/tuning.js';
import { Lab } from './tables/lab/lab.js';
import { buildTuningPanel } from './ui/tuningPanel.js';

document.title = CONFIG.title;
document.getElementById('title').textContent = CONFIG.title;
loadTuning();

function start() {
  const stage = new Stage(document.getElementById('game'), { position: [0, 9.6, 7.1], look: [0, 0, 0.55] });
  stage.addLights();
  const lab = new Lab(stage);
  stage.onFrame = () => lab.update();

  const actions = {
    deal: () => lab.deal(1),
    deal5: () => lab.deal(5),
    reveal: () => lab.reveal(),
    toss: () => lab.tossBet(),
    gather: () => lab.gather(),
    // Every button is "bet 100, get this much back".
    small: () => lab.result(100, 200),
    medium: () => lab.result(100, 350),
    big: () => lab.result(100, 1300),
    huge: () => lab.result(100, 3600),
    lose: () => lab.result(100, 0),
  };
  document.querySelector('.bar').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    button.blur();
    stage.run(actions[button.dataset.do]);
  });

  const panel = document.getElementById('panel');
  buildTuningPanel(panel, { onQualityChange: () => stage.governor.reset(), getStats: () => stage });

  window.addEventListener('pointerdown', () => stage.sound.wake(), true);
  window.addEventListener('keydown', (e) => {
    stage.sound.wake();
    if (e.repeat || e.metaKey || e.ctrlKey) return;
    if (e.code === 'KeyH') panel.hidden = !panel.hidden;
    if (e.code === 'Space' && !e.target.closest('button, input')) {
      e.preventDefault();
      if (!stage.director.skip()) stage.run(actions.deal);
    }
  });
  stage.start();
  if (import.meta.env.DEV) window.lantern = { stage, lab, actions };
}

try { start(); } catch (error) {
  console.error(error);
  const p = document.createElement('p');
  p.className = 'oops';
  p.textContent = 'The 3D table could not start. This game needs WebGL 2, so try an up-to-date browser with graphics acceleration turned on.';
  document.body.append(p);
}
