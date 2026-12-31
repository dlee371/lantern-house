import { CONFIG } from '../config.js';
import { drawCardBack } from '../juice/cardFace.js';

const TITLES = { robe: 'Robes', hat: 'Hats', lantern: 'Lantern light', back: 'Card backs' };
const fmt = (n) => n.toLocaleString('en-US');

// The counter: buy something once, then wear it whenever you like.
export class Shop {
  constructor({ progress, onChange, onRefuse }) {
    Object.assign(this, { progress, onChange });
    this.el = document.createElement('dialog');
    this.el.className = 'rules shop';
    this.el.innerHTML = `<header><h2>The Counter</h2><p><strong id="shop-chips"></strong> chips</p></header>
      <p class="note" role="status"></p><div class="shelves"></div><form method="dialog"><button autofocus>Done</button></form>`;
    document.body.append(this.el);
    this.shelves = this.el.querySelector('.shelves'); this.note = this.el.querySelector('.note');
    this.shelves.innerHTML = Object.entries(TITLES).map(([slot, title]) => `<h3>${title}</h3><ul>${CONFIG.shop.items.filter((i) => i.slot === slot)
      .map((i) => `<li data-id="${i.id}">${slot === 'back' ? '<canvas></canvas>' : `<i class="${slot}" style="--c:${i.color}"></i>`}<span>${i.name}</span><button></button></li>`).join('')}</ul>`).join('');
    this.shelves.onclick = (e) => {
      const li = e.target.closest('button')?.closest('li');
      if (!li) return;
      const { id } = li.dataset; const item = CONFIG.shop.items.find((i) => i.id === id);
      if (progress.wear(id)) this.say(`${item.name}: on.`);
      else if (progress.buy(id)) this.say(`${item.name} is yours, and you have it on.`);
      else { this.say(`You need ${fmt(item.price + CONFIG.shop.keep)} chips for that. The last ${CONFIG.shop.keep} are always kept for the tables.`); onRefuse?.(); return; }
      this.refresh(); onChange(item);
    };
  }

  say(text) { this.note.textContent = text; }

  open() {
    if (!this.painted) { // card backs are drawn the first time you look
      this.painted = true;
      const big = Object.assign(document.createElement('canvas'), { width: 512, height: 716 });
      for (const li of this.shelves.querySelectorAll('li')) {
        const small = li.querySelector('canvas');
        if (!small) continue;
        drawCardBack(big.getContext('2d'), li.dataset.id);
        small.width = 88; small.height = 123;
        small.getContext('2d').drawImage(big, 0, 0, 88, 123);
      }
    }
    this.say('Looks only. Nothing here changes your luck.');
    this.refresh();
    this.el.showModal(); this.el.scrollTop = 0;
  }

  refresh() {
    const { progress } = this;
    this.el.querySelector('#shop-chips').textContent = fmt(progress.bank.chips);
    for (const li of this.shelves.querySelectorAll('li')) {
      const { id } = li.dataset; const { price, slot, name } = CONFIG.shop.items.find((i) => i.id === id);
      const on = progress.wearing[slot] === id; const owned = progress.owned.has(id);
      const b = li.querySelector('button');
      b.textContent = on ? 'On' : owned ? 'Put on' : fmt(price);
      b.disabled = on; b.className = on || owned ? '' : 'main';
      b.classList.toggle('far', !owned && progress.problem(id) === 'chips');
      b.setAttribute('aria-label', on ? `${name}, on` : owned ? `Put on ${name}` : `Buy ${name} for ${fmt(price)} chips`);
    }
  }
}
