import { CONFIG } from '../config.js';
import { drawLuxury } from './luxuryIcons.js';
import { drawCardBack } from '../juice/cardFace.js';

const TITLES = { robe: 'Robes', hat: 'Hats', lantern: 'Lantern light', back: 'Card backs' };
const fmt = (n) => n.toLocaleString('en-US');

// The counter: buy something once, then wear it whenever you like.
export class Shop {
  constructor({ progress, onChange, onRefuse, onLuxury, onClose }) {
    Object.assign(this, { progress, onChange });
    this.el = document.createElement('dialog');
    this.el.className = 'rules shop';
    this.el.innerHTML = `<header><h2>The Counter</h2><p><strong id="shop-chips"></strong> chips</p></header>
      <div class="tabs"><button data-tab="shelves">Everyday</button><button data-tab="fancy">Fancy things</button></div>
      <p class="note" role="status"></p><div class="shelves"></div><div class="fancy" hidden><ul></ul></div><form method="dialog"><button autofocus>Done</button></form>`;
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
      else { this.refuse(item); onRefuse?.(); return; }
      this.refresh(); onChange(item);
    };
    this.buildFancy(onLuxury, onRefuse);
    this.el.addEventListener('close', () => onClose());
  }

  // The fancy shelf. Selling asks once more, because half the price is gone.
  buildFancy(onLuxury, onRefuse) {
    const { progress } = this; const items = [...CONFIG.luxury.items].sort((a, b) => a.price - b.price);
    this.fancy = this.el.querySelector('.fancy');
    const list = this.fancy.querySelector('ul');
    list.innerHTML = items.map((i) => `<li data-id="${i.id}"><canvas></canvas><span>${i.name}</span><button data-do="main"></button><button data-do="sell"></button></li>`).join('');
    for (const li of list.children) drawLuxury(li.querySelector('canvas'), li.dataset.id);
    list.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const { id } = b.closest('li').dataset; const item = items.find((i) => i.id === id);
      const sure = this.asking === id; this.asking = null;
      if (b.dataset.do === 'sell') {
        if (!sure) { this.asking = id; this.say(`Pip offers ${fmt(progress.worth(id))} chips for it. Press again to sell.`); this.refresh(); return; }
        this.say(`Sold for ${fmt(progress.sell(id))} chips. Pip wraps it in newspaper.`); onLuxury(item, 'sold');
      } else if (progress.takeOff(id)) { this.say(`${item.name}: off.`); onLuxury(item, 'off'); } else if (progress.wear(id)) { this.say(`${item.name}: on.`); onLuxury(item, 'on'); } else if (progress.buy(id)) { this.say(`${item.name} is yours. Press Done to see it.`); onLuxury(item, 'bought'); } else { this.refuse(item); onRefuse?.(); }
      this.refresh();
    };
    this.el.querySelector('.tabs').onclick = (e) => { const { tab } = e.target.dataset; if (tab) this.show(tab); };
  }

  show(tab) {
    this.asking = null;
    this.shelves.hidden = tab !== 'shelves'; this.fancy.hidden = tab !== 'fancy';
    for (const b of this.el.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === tab);
    this.say(tab === 'fancy' ? 'Pure showing off. Pip buys any of it back for half, whenever you like.' : 'Looks only. Nothing here changes your luck.');
    this.refresh(); this.el.scrollTop = 0;
  }

  refuse(item) { this.say(`You need ${fmt(item.price + CONFIG.shop.keep)} chips for that. The last ${CONFIG.shop.keep} are always kept for the tables.`); }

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
    this.show('shelves');
    this.el.showModal(); this.el.scrollTop = 0;
  }

  refresh() {
    const { progress } = this;
    this.el.querySelector('#shop-chips').textContent = fmt(progress.bank.chips);
    for (const li of this.fancy.querySelectorAll('li')) {
      const { id } = li.dataset; const { price, name, where } = CONFIG.luxury.items.find((i) => i.id === id);
      const [main, sell] = li.querySelectorAll('button'); const owned = progress.owned.has(id); const worn = where === 'wrist' || where === 'neck';
      const on = progress.wearing[where] === id;
      main.textContent = !owned ? fmt(price) : !worn ? 'Yours' : on ? 'Take off' : 'Put on';
      main.disabled = owned && !worn; main.className = owned ? '' : 'main';
      main.classList.toggle('far', !owned && progress.problem(id) === 'chips');
      main.setAttribute('aria-label', owned ? `${name}: ${main.textContent}` : `Buy ${name} for ${fmt(price)} chips`);
      sell.hidden = !owned; sell.className = this.asking === id ? 'sell sure' : 'sell';
      sell.textContent = this.asking === id ? 'Sure?' : `Sell ${fmt(progress.worth(id))}`;
    }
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
