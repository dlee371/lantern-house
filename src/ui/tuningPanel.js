import { CONFIG } from '../config.js';
import { resetTuning, saveTuning, tuning } from '../juice/tuning.js';

const SLIDERS = [
  ['bounce', 'Bounce', 0, 1], ['speed', 'Speed', 0.5, 2], ['shake', 'Shake', 0, 1],
  ['glow', 'Glow', 0, 1], ['heat', 'Heat', 0, 1], ['sound', 'Sound', 0, 1],
];

export function buildTuningPanel(root, { onQualityChange, getStats, link }) {
  root.innerHTML = `
    <header><h2>Settings</h2><span id="fps"></span></header>
    ${SLIDERS.map(([k, label, min, max]) => `
      <label class="slider"><span>${label}</span><output id="out-${k}"></output>
      <input type="range" id="in-${k}" min="${min}" max="${max}" step="0.05"></label>`).join('')}
    <label class="check"><input type="checkbox" id="in-effects"> High effects</label>
    <label class="check"><input type="checkbox" id="in-reducedMotion"> Reduced motion</label>
    <div class="row"><button id="copy">Copy values</button><button id="reset">Reset</button></div>
    <p class="note" role="status" id="note">Saved in this browser as you go. T hides this.</p>
    <a href="${link[0]}">${link[1]}</a>`;
  const $ = (id) => root.querySelector(`#${id}`);

  const refresh = () => {
    for (const [k] of SLIDERS) {
      $(`in-${k}`).value = tuning[k];
      $(`out-${k}`).textContent = Number(tuning[k]).toFixed(2);
    }
    $('in-effects').checked = tuning.effects === 'high';
    $('in-reducedMotion').checked = tuning.reducedMotion;
  };
  for (const [k] of SLIDERS) {
    $(`in-${k}`).addEventListener('input', (e) => { tuning[k] = Number(e.target.value); saveTuning(); refresh(); });
  }
  $('in-effects').addEventListener('change', (e) => { tuning.effects = e.target.checked ? 'high' : 'low'; saveTuning(); onQualityChange(); });
  $('in-reducedMotion').addEventListener('change', (e) => { tuning.reducedMotion = e.target.checked; saveTuning(); });
  $('reset').addEventListener('click', () => { resetTuning(); refresh(); onQualityChange(); $('note').textContent = 'Back to the starting values.'; });
  $('copy').addEventListener('click', async () => {
    const values = Object.fromEntries(Object.keys(CONFIG.tuning).map((k) => [k, tuning[k]]));
    const text = JSON.stringify(values, null, 2);
    try { await navigator.clipboard.writeText(text); $('note').textContent = 'Copied. Paste them to me in chat.'; }
    catch { $('note').textContent = text; }
  });
  // A click on a button should not leave Space stuck on that button.
  root.addEventListener('click', (e) => { if (e.target.closest('button')) e.target.closest('button').blur(); });

  setInterval(() => {
    const { fps, level } = getStats();
    $('fps').textContent = `${Math.round(fps)} fps${level ? ` · quality −${level}` : ''}`;
  }, 400);
  refresh();
}
