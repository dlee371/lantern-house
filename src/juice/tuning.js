import { CONFIG } from '../config.js';

const KEY = 'lantern-house.tuning';

// One shared object. The sliders write to it and every effect reads from it,
// so a change is felt on the very next frame.
export const tuning = { ...CONFIG.tuning };

export function loadTuning() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) tuning.reducedMotion = true;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    for (const k of Object.keys(CONFIG.tuning)) {
      if (typeof saved[k] === typeof CONFIG.tuning[k]) tuning[k] = saved[k];
    }
  } catch { /* unreadable save: keep the defaults */ }
}

export function saveTuning() {
  try { localStorage.setItem(KEY, JSON.stringify(tuning)); } catch { /* private mode */ }
}

export function resetTuning() {
  Object.assign(tuning, CONFIG.tuning);
  saveTuning();
}
