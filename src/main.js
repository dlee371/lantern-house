import { CONFIG } from './config.js';
import { Game } from './game.js';
import { installBend } from './juice/bend.js';
import { Stage } from './juice/stage.js';
import { loadTuning } from './juice/tuning.js';
import { Lab } from './tables/lab/lab.js';
import { buildSettings } from './ui/settings.js';
import { buildTuningPanel } from './ui/tuningPanel.js';

document.title = CONFIG.title;
loadTuning();
installBend();

function start() {
  const query = new URLSearchParams(location.search);
  const inLab = query.has('lab');
  const stage = new Stage(document.getElementById('game'), { position: [0, 9.6, 7.1], look: [0, 0, 0.55] });
  stage.addLights();
  // ?rich lends you plenty of chips to try things with. Nothing is loaded or saved.
  const seed = query.has('seed') ? Number(query.get('seed')) >>> 0 : undefined;
  const game = inLab ? new Lab(stage) : new Game(stage, { seed, tryOut: query.has('rich') });
  stage.onFrame = (dt) => game.update(dt);

  const panel = document.getElementById('panel');
  const toggle = document.getElementById('settings');
  const showPanel = (on) => { panel.hidden = !on; toggle.setAttribute('aria-expanded', on); };
  showPanel(inLab);
  toggle.addEventListener('click', () => { toggle.blur(); showPanel(panel.hidden); });
  if (inLab) buildTuningPanel(panel, { onQualityChange: () => stage.governor.reset(), getStats: () => stage, link: ['./', 'Back to the village'] });
  else buildSettings(panel, {
    onChange: (what) => {
      if (what === 'effects' || what === 'all') stage.governor.reset();
      if ((what === 'openAll' || what === 'all') && game.mode === 'world') game.refreshTables();
    },
    onStartOver: () => game.startOver(),
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stage.sound.sleep(); else if (stage.sound.ctx) stage.sound.wake(); });

  // ?table=roulette sits you straight down, which is handy without a keyboard
  if (!inLab) game.startAt(query.get('table'));

  // Phones only allow sound once a finger lifts, so listen for that as well
  for (const name of ['pointerdown', 'pointerup']) window.addEventListener(name, () => stage.sound.wake(), true);
  window.addEventListener('keydown', (e) => {
    stage.sound.wake();
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.target.matches?.('input')) return;
    if (e.code === 'KeyT') showPanel(panel.hidden);
    if (e.code === 'Space') {
      if (e.target.closest?.('button, a')) return;
      e.preventDefault();
      if (stage.director.skip()) return;
    }
    if (e.code.startsWith('Arrow')) e.preventDefault();
    game.onKey(e.code);
  });
  window.addEventListener('keyup', (e) => game.onKeyUp?.(e.code));
  window.addEventListener('blur', () => game.onBlur?.());
  stage.start();
  if (import.meta.env.DEV) window.lantern = { stage, game, table: game.table ?? game };
}

try { start(); } catch (error) {
  console.error(error);
  const p = document.createElement('p');
  p.className = 'oops';
  p.textContent = 'The 3D village could not start. This game needs WebGL 2, so try an up-to-date browser with graphics acceleration turned on.';
  document.body.append(p);
}
