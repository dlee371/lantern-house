// The plain HTML around a table: chip count, buttons, labels that follow the
// cards, short messages, and the rules card.
const fmt = (n) => n.toLocaleString('en-US');

export class TableUi {
  constructor({ title, rules, onAction, onStand, extra = '' }) {
    this.hud = document.getElementById('hud');
    this.bar = document.getElementById('bar');
    Object.assign(this, { title, extra, onAction, onStand });

    this.rules = document.createElement('dialog');
    this.rules.className = 'rules';
    this.rules.innerHTML = `<h2>${title}</h2>${rules}<form method="dialog"><button autofocus>Got it</button></form>`;
    this.toast = document.createElement('p');
    this.toast.className = 'toast';
    this.toast.setAttribute('role', 'status');
    this.leave = document.createElement('dialog');
    this.leave.className = 'rules';
    this.leave.innerHTML = `<h2>Leave this hand?</h2><p></p>
      <form method="dialog"><button value="stay" class="main" autofocus>Keep playing</button> <button value="go">Leave and lose the bet</button></form>`;
    document.body.append(this.rules, this.leave, this.toast);
    this.shown = {};
  }

  // Tables share one set of buttons. The one being sat at takes them over.
  mount() {
    this.shown = {};
    this.hud.innerHTML = `
      <h1>${this.title}</h1>
      <dl><div><dt>Chips</dt><dd id="chips"></dd></div><div><dt>Bet</dt><dd id="bet"></dd></div></dl>
      <button id="rules-open">How to play</button> <button id="stand-up">Stand up</button>${this.extra}`;
    this.hud.querySelector('#stand-up').onclick = (e) => { e.currentTarget.blur(); this.onStand(); };
    this.hud.querySelector('#rules-open').onclick = (e) => { e.currentTarget.blur(); this.rules.showModal(); this.rules.scrollTop = 0; };
    this.bar.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      b.blur(); // so Space keeps meaning "skip"
      this.onAction(b.dataset.do);
    };
  }

  setNumber(id, value) {
    if (this.shown[id] === value) return;
    this.shown[id] = value;
    this.hud.querySelector(`#${id}`).textContent = fmt(value);
  }

  confirmLeave(stake, onLeave) {
    this.leave.querySelector('p').textContent = `The hand isn't finished. If you stand up now, you lose the ${fmt(stake)} chips you bet.`;
    this.leave.returnValue = 'stay';
    this.leave.onclose = () => { if (this.leave.returnValue === 'go') onLeave(); };
    this.leave.showModal();
  }

  // Only touches the page when something really changed.
  setBar(html) {
    if (this.shown.bar === html) return;
    this.shown.bar = html;
    this.bar.innerHTML = html;
  }

  say(text, seconds = 3) {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.classList.remove('show'), seconds * 1000);
  }

  quiet() { clearTimeout(this.toastTimer); this.toast.classList.remove('show'); }

  // For screen readers: the result in words, without covering the table.
  announce(text) {
    this.live ??= document.body.appendChild(Object.assign(document.createElement('p'), { className: 'sr-only', ariaLive: 'polite' }));
    this.live.textContent = text;
  }

  createBadge() {
    const el = document.createElement('div');
    el.className = 'badge';
    el.hidden = true;
    document.body.append(el);
    let last = '';
    return {
      set(text, kind = '') {
        const next = `${kind}|${text}`;
        if (next === last) return;
        last = next;
        el.textContent = text; el.className = `badge ${kind}`; el.hidden = !text;
      },
      // Centred on the point, or ending there when `anchor` is 100
      at(x, y, anchor = 50) { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-${anchor}%, -50%)`; },
    };
  }
}
