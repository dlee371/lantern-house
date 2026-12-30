// Runs animation scripts. A script is a generator function: it does something,
// then `yield`s how many seconds to wait. `yield CHECKPOINT` marks the end of
// one beat.
//
// Skipping does not jump the animation. It runs time 12x faster until the next
// checkpoint, so skipping can never leave the table in a different state.
export const CHECKPOINT = Symbol('checkpoint');
const RUSH = 12;

export class Director {
  constructor() {
    this.script = null;
    this.wait = 0;
    this.rushing = false;
    this.freeze = 0;
  }

  get busy() { return this.script !== null; }

  play(script) {
    if (this.busy) return false;
    this.script = script;
    this.wait = 0;
    this.rushing = false;
    return true;
  }

  skip() {
    if (!this.busy) return false;
    this.rushing = true;
    this.freeze = 0;
    return true;
  }

  // Freeze everything for a blink. Makes an impact feel heavy.
  hitstop(seconds) { if (!this.rushing) this.freeze = seconds; }

  // Turns real time into game time.
  timeScale(realDt) {
    if (this.freeze > 0) { this.freeze -= realDt; return 0; }
    return this.rushing ? RUSH : 1;
  }

  step(dt) {
    if (!this.script) return;
    this.wait -= dt;
    while (this.script && this.wait <= 1e-9) {
      const { value, done } = this.script.next();
      if (done) { this.script = null; this.rushing = false; return; }
      if (value === CHECKPOINT) this.rushing = false;
      else this.wait += value;
    }
  }
}
