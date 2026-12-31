// Words over the room: chip count, "press E" prompts and conversations.
export class WorldUi {
  constructor({ title, onInteract }) {
    const el = document.createElement('div');
    el.id = 'world-ui';
    el.innerHTML = `
      <div class="corner"><h1></h1><p><span id="purse"></span> chips</p></div>
      <p class="hint" id="hint"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to walk, or click where you want to go</p>
      <button class="prompt" id="prompt" hidden><kbd>E</kbd><span></span></button>
      <section class="talk" id="talk" hidden aria-live="polite"><h2></h2><p></p><button>Next</button></section>
      <section id="ending"><h2></h2><p></p><button></button></section>`;
    document.body.append(el);
    el.querySelector('h1').textContent = title;
    this.$ = (s) => el.querySelector(s);
    this.$('#prompt').addEventListener('click', onInteract);
    this.$('#talk').addEventListener('click', () => this.next());
    if (window.matchMedia?.('(pointer: coarse)').matches) this.$('#hint').textContent = 'Tap where you want to walk';
    document.body.append(this.$('#ending')); // shown when the rest of the village's words are hidden
    this.lines = null;
  }

  // The words over the lantern festival, or null to put them away.
  ending(words, onDone) {
    const el = document.getElementById('ending');
    el.classList.toggle('show', !!words);
    if (!words) return;
    ['h2', 'p', 'button'].forEach((s, i) => { el.querySelector(s).textContent = words[i]; });
    el.querySelector('button').onclick = onDone;
  }

  // Put a conversation away at once.
  close() { if (this.talking) { this.lines = []; this.nextLine(); } }

  setChips(n) { if (this.chips !== n) { this.chips = n; this.$('#purse').textContent = n.toLocaleString('en-US'); } }
  hideHint() { this.$('#hint').classList.add('gone'); }

  prompt(place, at) {
    const p = this.$('#prompt');
    p.hidden = !place;
    if (!place) return;
    if (this.label !== place.label) { this.label = place.label; p.querySelector('span').textContent = place.label; }
    p.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) translate(-50%, -100%)`;
  }

  get talking() { return this.lines !== null; }

  talk(name, lines, { onBlip = () => {}, onDone = () => {} } = {}) {
    Object.assign(this, { lines: [...lines], onBlip, onDone });
    this.$('#talk h2').textContent = name;
    this.$('#talk').hidden = false;
    this.nextLine();
  }

  nextLine() {
    const line = this.lines.shift();
    if (line === undefined) {
      this.lines = null;
      this.$('#talk').hidden = true;
      this.onDone();
      return;
    }
    this.line = line; this.typed = 0;
    this.$('#talk p').textContent = '';
    this.$('#talk button').textContent = this.lines.length ? 'Next' : 'Close';
  }

  // First press finishes the sentence, second moves on.
  next() {
    if (!this.talking) return;
    if (this.typed < this.line.length) { this.typed = this.line.length; this.$('#talk p').textContent = this.line; } else this.nextLine();
  }

  step(dt) {
    if (!this.talking || this.typed >= this.line.length) return;
    const before = Math.floor(this.typed);
    this.typed = Math.min(this.line.length, this.typed + dt * 48);
    const now = Math.floor(this.typed);
    if (now === before) return;
    this.$('#talk p').textContent = this.line.slice(0, now);
    if (now % 3 === 0 && /\w/.test(this.line[now - 1])) this.onBlip();
  }
}
