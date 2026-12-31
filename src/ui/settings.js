import { resetTuning, saveTuning, tuning } from '../juice/tuning.js';

const percent = (n) => `${Math.round(n * 100)}%`;
const SLIDERS = [['music', 'Music', 0, 1, percent], ['sound', 'Sounds', 0, 1, percent], ['speed', 'Game speed', 0.5, 2, (n) => `${Number(n.toFixed(2))}×`]];
const CHECKS = [
  ['effects', 'High effects', (on) => (on ? 'high' : 'low'), (v) => v === 'high'],
  ['reducedMotion', 'Reduced motion', Boolean, Boolean],
  ['openAll', 'Open every table', Boolean, Boolean],
];

// The player's settings. The feel sliders live in the playground (?lab).
export function buildSettings(root, { onChange, onStartOver }) {
  root.innerHTML = `
    <header><h2>Settings</h2></header>
    ${SLIDERS.map(([k, label, min, max]) => `<label class="slider"><span>${label}</span><output id="out-${k}"></output>
      <input type="range" id="in-${k}" min="${min}" max="${max}" step="0.05"></label>`).join('')}
    ${CHECKS.map(([k, label]) => `<label class="check"><input type="checkbox" id="in-${k}"> ${label}</label>`).join('')}
    <p class="note">Reduced motion turns off shake, sway, flashes, scanlines and the flying camera.</p>
    <div class="row"><button id="reset">Reset settings</button><button id="start-over">Start over</button></div>`;
  const $ = (id) => root.querySelector(`#${id}`);
  const ask = document.createElement('dialog');
  ask.className = 'rules';
  ask.innerHTML = `<h2>Start over?</h2><p>This erases your chips, your shop items and your open tables in this browser. It can't be undone.</p>
    <form method="dialog"><button value="stay" class="main" autofocus>Keep playing</button> <button value="go">Erase and start over</button></form>`;
  ask.onclose = () => { if (ask.returnValue === 'go') onStartOver(); };
  document.body.append(ask);

  const refresh = () => {
    for (const [k, , , , show] of SLIDERS) { $(`in-${k}`).value = tuning[k]; $(`out-${k}`).textContent = show(tuning[k]); }
    for (const [k, , , read] of CHECKS) $(`in-${k}`).checked = read(tuning[k]);
  };
  const changed = (k) => { saveTuning(); refresh(); onChange(k); };
  for (const [k] of SLIDERS) $(`in-${k}`).addEventListener('input', (e) => { tuning[k] = Number(e.target.value); changed(k); });
  for (const [k, , write] of CHECKS) $(`in-${k}`).addEventListener('change', (e) => { tuning[k] = write(e.target.checked); changed(k); });
  $('reset').addEventListener('click', () => { resetTuning(); refresh(); onChange('all'); });
  $('start-over').addEventListener('click', () => { ask.returnValue = 'stay'; ask.showModal(); });
  root.addEventListener('click', (e) => { e.target.closest('button')?.blur(); });
  root.addEventListener('change', (e) => e.target.blur()); // so the arrow keys walk again
  refresh();
}
