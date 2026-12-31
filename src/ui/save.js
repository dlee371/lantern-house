const KEY = 'lantern-house.save';

// The save lives in this browser only. If storage is blocked, the game still
// runs and simply forgets.
export function readSave() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
export function writeSave(text) { try { localStorage.setItem(KEY, text); } catch { /* private mode or full */ } }
export function eraseSave() { try { localStorage.removeItem(KEY); } catch { /* nothing to erase */ } }
