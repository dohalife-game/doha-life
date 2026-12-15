// Shopping cart: take one at the entrance of a supermarket, push it through the aisles, put products in it at the
// shelves (they appear in the basket), see the list and the total on screen, put things back, and pay at a till.
// Paid products go to your inventory: ready food to eat, ingredients to cook at home. Leaving the store with
// products you have not paid for is not possible: the cart stays inside the store.
import * as THREE from 'three';
import { hold } from './npcs.js';
import { ITEMS, FOOD } from './economy.js';
import { LOOK } from './bigplaces.js';
import { fmtQAR } from './util.js';

const MAX = 40;
export class Cart {
  constructor(G) { this.G = G; this.on = false; this.items = {}; this.rect = null; this.store = ''; this.el = null; this.box = null; this.warnT = 0; }
  get count() { let n = 0; for (const k in this.items) n += this.items[k]; return n; }
  get total() { let t = 0; for (const k in this.items) t += ITEMS[k].price * this.items[k]; return t; }

  take(rect, store) {
    const G = this.G, P = G.player; if (this.on) return; if (P.state !== 'foot') return;
    this.on = true; this.items = {}; this.rect = rect; this.store = store; hold(P, 'cart'); this.fill(); this.draw();
    G.ui.toast('🛒 You took a cart. Walk to the shelves and press E to put products in it.', 4); G.audio.click();
  }
  put(id) {
    const G = this.G, it = ITEMS[id]; if (!it) return;
    if (!this.on) { G.ui.toast('🛒 Take a cart at the entrance first.'); G.audio.error(); return; }
    if (this.count >= MAX) { G.ui.toast(`🛒 The cart is full (${MAX} items). Pay at a till first.`); G.audio.error(); return; }
    this.items[id] = (this.items[id] || 0) + 1; this.fill(); this.draw(id); G.audio.click();
  }
  less(id) { if (!this.items[id]) return; if (!--this.items[id]) delete this.items[id]; this.fill(); this.draw(); }
  // put everything back and leave the cart where it belongs
  drop(quiet) {
    const G = this.G; if (!this.on) return; const had = this.count;
    this.on = false; this.items = {}; this.rect = null; G.player.cartOn = false; if (G.player.held === 'cart') hold(G.player, null); this.box = null; this.el?.remove(); this.el = null;
    if (!quiet) G.ui.toast(had ? '🛒 You put the products back on the shelves and returned the cart.' : '🛒 You returned the cart.');
  }
  // the receipt at the till: take things off, or pay for all of it
  pay(store) {
    const G = this.G, n = this.count; if (!this.on) { G.ui.toast('🛒 Take a cart at the entrance, put products in it, then pay here.', 4); return; }
    if (!n) { G.ui.toast('🛒 Your cart is empty.'); return; }
    const L = Object.entries(this.items);
    G.ui.menu({ title: '🧾 ' + (store || this.store), subtitle: `${n} items · total ${fmtQAR(this.total)}. Tap a product to put one back.`, items: [
      ...L.map(([k, q]) => ({ label: `${ITEMS[k].icon} ${ITEMS[k].name}`, sub: `×${q} · ${fmtQAR(ITEMS[k].price * q)}`, action: () => { this.less(k); this.count ? this.pay(store) : G.ui.closeAll(); } })),
      { label: `💵 Pay ${fmtQAR(this.total)} in cash`, sub: G.state.money < this.total ? `You have ${fmtQAR(G.state.money)} in cash. Withdraw at a bank or ATM.` : 'The products go into your bag (I).', action: () => this.checkout(store) },
    ] });
  }
  checkout(store) {
    const G = this.G, t = this.total, n = this.count, L = Object.entries(this.items); if (!n) return;
    if (!G.eco.spend(t, `Shopping at ${store || this.store}`)) return;
    for (const [k, q] of L) { G.eco.addItem(k, q); if (FOOD[k]) for (let i = 0; i < q; i++) G.missions.onEvent('buy:' + k); }
    G.quests?.emit('buyfood'); this.items = {}; this.fill(); this.draw(); G.ui.closeAll();
    G.ui.toast(`🧾 Paid ${fmtQAR(t)} for ${n} items. Everything is in your bag (I): food to eat, ingredients to cook at home.`, 5);
  }
  // leaving by the door: pay first, or put it all back
  leave(then) {
    const G = this.G; if (!this.on) { then(); return; }
    if (!this.count) { this.drop(true); then(); return; }
    G.ui.menu({ title: '🛒 You still have products in your cart', subtitle: `${this.count} items, ${fmtQAR(this.total)}, not paid yet.`, items: [
      { label: '🧾 Go and pay at a till', action: () => G.ui.closeAll() },
      { label: '↩ Put everything back and leave', action: () => { G.ui.closeAll(); this.drop(); then(); } },
    ] });
  }

  update(dt) {
    const G = this.G, P = G.player; if (!this.on) return;
    if (G.mode !== 'inside') { this.drop(true); return; }
    const out = P.state !== 'foot'; P.cartOn = !out; if (!out && P.held !== 'cart') hold(P, 'cart'); if (P.held === 'cart' && P.prop && this.box?.parent !== P.prop) this.fill();
    const r = this.rect; if (!r || out) return; const x = P.pos.x, z = P.pos.z;
    if (x < r[0] - 0.3 || x > r[2] + 0.3 || z < r[1] - 0.3 || z > r[3] + 0.3) { // walking out of the store
      if (this.count) { P.pos.x = Math.min(r[2] - 0.2, Math.max(r[0] + 0.2, x)); P.pos.z = Math.min(r[3] - 0.2, Math.max(r[1] + 0.2, z)); P.vel?.set(0, 0, 0); if ((this.warnT -= dt) <= 0) { this.warnT = 3; G.ui.toast('🛒 Please pay at a till first, or put the products back.', 3); G.audio.error(); } }
      else this.drop();
    }
  }
  // the products you picked, piled in the basket
  fill() {
    const P = this.G.player, m = P.held === 'cart' ? P.prop : null; if (!m) return;
    if (this.box) this.box.removeFromParent(); const g = this.box = new THREE.Group(); m.add(g); let i = 0;
    for (const [k, q] of Object.entries(this.items)) { const mat = Cart.mat(LOOK[k]?.[0] || '#cccccc'); for (let n = 0; n < q && i < MAX; n++, i++) { const b = new THREE.Mesh(Cart.geo, mat); b.userData.keepGeo = true; b.position.set(-0.17 + (i % 4) * 0.115, 0.6 + Math.floor(i / 16) * 0.11, 0.62 + (Math.floor(i / 4) % 4) * 0.16); b.rotation.y = (i * 0.7) % 0.5; g.add(b); } }
  }
  static mat(hex) { const M = Cart.M ||= {}; return M[hex] ||= new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6 }); }
  // the list on screen, with a button to put one back
  draw(added) {
    if (!this.on) return; const G = this.G;
    if (!this.el) { const e = this.el = document.createElement('div'); e.id = 'cartbox'; e.innerHTML = '<div class="cbh">🛒 <b>Your cart</b><span id="cbN"></span></div><div id="cbL"></div><div class="cbt"><span>Total</span><b id="cbT"></b></div><small>Pay at a till before you leave.</small><button class="btn sm ghost" data-leave>Return the cart</button>'; document.body.appendChild(e);
      e.querySelector('[data-leave]').onclick = () => this.count ? G.ui.confirm('Return the cart?', 'The products go back on the shelves.', () => this.drop()) : this.drop();
      e.addEventListener('click', ev => { const b = ev.target.closest('[data-less]'); if (b) this.less(b.dataset.less); else if (ev.target.closest('.cbh')) e.classList.toggle('open'); }); }
    const L = Object.entries(this.items), e = this.el;
    e.querySelector('#cbN').textContent = `${this.count}/${MAX} · ${fmtQAR(this.total)}`; e.querySelector('#cbT').textContent = fmtQAR(this.total);
    e.querySelector('#cbL').innerHTML = L.length ? L.map(([k, q]) => `<div class="cbr${k === added ? ' new' : ''}"><span>${ITEMS[k].icon} <span>${ITEMS[k].name}</span> ×${q}</span><b>${fmtQAR(ITEMS[k].price * q)}</b><button data-less="${k}" aria-label="Put one back">−</button></div>`).join('') : '<i>Empty. Walk to a shelf and press E.</i>';
  }
}
Cart.geo = new THREE.BoxGeometry(0.1, 0.1, 0.14);
