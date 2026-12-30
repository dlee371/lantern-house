// The plain HTML around a table: chip count, buttons, labels that follow the
// cards, short messages, and the rules card.
const fmt = (n) => n.toLocaleString('en-US');

export class TableUi {
  constructor({ title, rules, onAction }) {
    this.hud = document.getElementById('hud');
    this.bar = document.getElementById('bar');
    this.hud.innerHTML = `
      <h1>${title}</h1>
      <dl><div><dt>Chips</dt><dd id="chips"></dd></div><div><dt>Bet</dt><dd id="bet"></dd></div></dl>
      <button id="rules-open">How to play</button>`;

    this.rules = document.createElement('dialog');
    this.rules.className = 'rules';
    this.rules.innerHTML = `<h2>${title}</h2>${rules}<form method="dialog"><button autofocus>Got it</button></form>`;
    this.toast = document.createElement('p');
    this.toast.className = 'toast';
    this.toast.setAttribute('role', 'status');
    document.body.append(this.rules, this.toast);
    this.hud.querySelector('#rules-open').addEventListener('click', () => this.rules.showModal());

    this.bar.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      b.blur(); // so Space keeps meaning "skip"
      onAction(b.dataset.do);
    });
    this.shown = {};
  }

  setNumber(id, value) {
    if (this.shown[id] === value) return;
    this.shown[id] = value;
    this.hud.querySelector(`#${id}`).textContent = fmt(value);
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
      at(x, y) { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; },
    };
  }
}
