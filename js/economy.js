// Game state, economy (QAR), Hasanat good-deeds counter, inventory, ownership, save/load.
// Offline: everything is applied locally and saved in this browser.
// Online: every change is *requested* from the server (G.net.act). The screen updates instantly, then the
// server's answer replaces the protected values (money, bank, Hasanat, cars, properties, businesses, missions),
// so editing numbers in the browser has no lasting effect.
import { settingsToSave } from './touch.js';
import { fmtQAR, mulberry32 } from './util.js';
import { PRAYERS } from './config.js';

const SAVE_KEY = 'dohalife_save_v1';

export function defaultState() {
  return {
    version: 2,
    money: 5000, bank: 0, hasanat: 0, health: 100, stamina: 100,
    time: 8 * 60 + 30, day: 1,
    look: { outfit: 'thobe', skin: '#d6a77e', cloth: '#f7f7f2', pants: '#2b2f3a', head: 'ghutra', beard: true, height: 1, hairColor: '#1b1410', female: false },
    wardrobe: ['thobe:#f7f7f2', 'head:ghutra'],
    pos: null, mapv: 0, presets: [], outfits: [],
    vehicles: [{ id: 'car1', model: 'oryx_sedra', color: '#f4f4f2', damage: 0 }],
    carPos: null,
    activeCar: 'car1',
    properties: [], businesses: [], bizData: {}, home: null, furniture: {}, homes: {},
    inventory: { water: 2, dates: 1 },
    goods: {},
    deeds: [], deedCounts: {}, goals: {},
    prayed: {},
    missions: { done: {}, progress: {} },
    q: {}, visited: [],
    hidden: [], photos: [],
    stats: { earned: 0, spent: 0, charity: 0, distance: 0, deliveries: 0, fares: 0, tradeProfit: 0, carsBought: 0, deedsN: 0, tuned: 0, mpDone: 0, mpHelp: 0, shifts: 0 },
    transactions: [],
    settings: { prayerAlerts: true, sound: 0.8, music: 0.5, sensitivity: 1, invertY: false, shadows: true, bloom: true, quality: 'high', traffic: 26, pedestrians: 34, viewDist: 1, lockWeather: false, ramadan: false, timeSpeed: 1 },
    fasting: false,
    taxiTaken: null,
    tutorial: true,
    created: false,
  };
}

export function mergeState(s) {
  const d = defaultState();
  const merged = Object.assign(d, s || {});
  merged.settings = Object.assign(defaultState().settings, (s && s.settings) || {});
  merged.stats = Object.assign(defaultState().stats, (s && s.stats) || {});
  merged.missions = Object.assign({ done: {}, progress: {} }, (s && s.missions) || {});
  for (const k of ['q', 'bizData', 'furniture', 'homes', 'goods', 'inventory', 'prayed', 'deedCounts', 'goals']) if (!merged[k] || typeof merged[k] !== 'object') merged[k] = {};
  for (const k of ['presets', 'outfits', 'visited', 'hidden', 'photos', 'deeds', 'transactions', 'properties', 'businesses', 'wardrobe', 'vehicles']) if (!Array.isArray(merged[k])) merged[k] = [];
  delete merged._t;
  return merged;
}

export const FOOD = {
  water: { name: 'Water bottle', price: 2, heal: 5, stam: 20, icon: '💧' },
  dates: { name: 'Box of dates', price: 15, heal: 10, stam: 30, icon: '🌴' },
  karak: { name: 'Karak tea', price: 3, heal: 4, stam: 40, icon: '☕' },
  shawarma: { name: 'Chicken shawarma', price: 12, heal: 25, stam: 30, icon: '🌯' },
  machboos: { name: 'Lamb machboos', price: 45, heal: 60, stam: 60, icon: '🍛' },
  fish: { name: 'Grilled hammour', price: 70, heal: 70, stam: 60, icon: '🐟' },
  luqaimat: { name: 'Luqaimat (sweet dumplings)', price: 12, heal: 10, stam: 35, icon: '🍯' },
  balaleet: { name: 'Balaleet breakfast', price: 22, heal: 30, stam: 40, icon: '🍳' },
  sandwich: { name: 'Halal sandwich', price: 9, heal: 15, stam: 20, icon: '🥪' },
  juice: { name: 'Fresh mango juice', price: 10, heal: 8, stam: 30, icon: '🥭' },
  iftarbox: { name: 'Iftar meal box', price: 20, heal: 30, stam: 40, icon: '🍱' },
  khubz: { name: 'Arabic bread (khubz)', price: 2, heal: 8, stam: 15, icon: '🫓' },
  laban: { name: 'Laban drink', price: 3, heal: 5, stam: 20, icon: '🥤' },
  milk: { name: 'Fresh milk', price: 6, heal: 6, stam: 15, icon: '🥛' },
  banana: { name: 'Bananas', price: 5, heal: 10, stam: 20, icon: '🍌' },
  apples: { name: 'Apples', price: 7, heal: 10, stam: 15, icon: '🍎' },
  chocolate: { name: 'Chocolate bar', price: 4, heal: 3, stam: 25, icon: '🍫' },
  honey: { name: 'Sidr honey', price: 45, heal: 25, stam: 35, icon: '🍯' },
};
// ingredients from the supermarket: not eaten as they are, cooked at home (js/homes.js)
export const GROCERY = {
  rice: { name: 'Basmati rice (2 kg)', price: 14, icon: '🍚' }, chicken: { name: 'Fresh chicken', price: 18, icon: '🍗' }, lamb: { name: 'Lamb meat (1 kg)', price: 45, icon: '🥩' },
  fishf: { name: 'Fresh hammour (1 kg)', price: 50, icon: '🐟' }, eggs: { name: 'Eggs (12)', price: 9, icon: '🥚' }, flour: { name: 'Flour (2 kg)', price: 6, icon: '🌾' },
  sugar: { name: 'Sugar (1 kg)', price: 4, icon: '🍬' }, vermicelli: { name: 'Vermicelli', price: 4, icon: '🍝' }, spices: { name: 'Machboos spice mix', price: 6, icon: '🧂' }, tea: { name: 'Tea leaves', price: 8, icon: '🍵' },
};
export const ITEMS = { ...FOOD, ...GROCERY };
// what two portions of a dish need: one of each group
export const RECIPES = { machboos: [['rice'], ['lamb'], ['spices']], shawarma: [['chicken'], ['khubz'], ['spices']], fish: [['fishf'], ['rice'], ['spices']], balaleet: [['vermicelli'], ['eggs'], ['sugar']], luqaimat: [['flour'], ['sugar']], karak: [['tea'], ['milk'], ['sugar']] };

export const GOODS = {
  spices: { name: 'Saffron & spices (kg)', base: 120 },
  dates_crate: { name: 'Premium dates crate', base: 180 },
  oud: { name: 'Oud perfume oil', base: 450 },
  pearls: { name: 'Cultured pearls', base: 900 },
  coffee: { name: 'Arabic coffee beans (kg)', base: 90 },
};

export const OUTFITS = [
  { id: 'thobe:#f7f7f2', label: 'White thobe (classic)', price: 0, set: { outfit: 'thobe', cloth: '#f7f7f2' } },
  { id: 'thobe:#ebe6da', label: 'Ivory thobe', price: 250, set: { outfit: 'thobe', cloth: '#ebe6da' } },
  { id: 'thobe:#8b8378', label: 'Winter taupe thobe', price: 320, set: { outfit: 'thobe', cloth: '#8b8378' } },
  { id: 'thobe:#3d4a5c', label: 'Navy winter thobe', price: 320, set: { outfit: 'thobe', cloth: '#3d4a5c' } },
  { id: 'thobe:#5c5f66', label: 'Charcoal thobe', price: 300, set: { outfit: 'thobe', cloth: '#5c5f66' } },
  { id: 'head:ghutra', label: 'White ghutra & agal', price: 0, set: { head: 'ghutra' } },
  { id: 'head:shemagh', label: 'Red shemagh & agal', price: 180, set: { head: 'shemagh' } },
  { id: 'head:taqiyah', label: 'Taqiyah cap', price: 40, set: { head: 'taqiyah' } },
  { id: 'sudani:#f7f7f2', label: 'Sudanese jalabiya', price: 220, set: { outfit: 'thobe', collar: 'sudani', cloth: '#f7f7f2' } },
  { id: 'arragi:#f7f7f2', label: 'Sudanese arragi & sirwal', price: 160, set: { outfit: 'thobe', collar: 'arragi', cloth: '#f7f7f2' } },
  { id: 'head:imma', label: 'Sudanese imma (turban)', price: 90, set: { head: 'imma', headCol: '#fbfbf8' } },
  { id: 'head:taqiya', label: 'Sudanese embroidered taqiya', price: 60, set: { head: 'taqiya' } },
  { id: 'abaya:#121214', label: 'Classic black abaya & shayla', price: 400, set: { outfit: 'abaya', cloth: '#121214', head: 'shayla', female: true, beard: false } },
  { id: 'abaya:#2a1f24', label: 'Embroidered abaya & shayla', price: 650, set: { outfit: 'abaya', cloth: '#2a1f24', head: 'shayla', female: true, beard: false } },
  { id: 'casual:#2d5d8a', label: 'Modest casual (shirt & trousers)', price: 220, set: { outfit: 'casual', cloth: '#2d5d8a', head: 'hair' } },
  { id: 'casual:#e0d8c8', label: 'Linen shirt & trousers', price: 260, set: { outfit: 'casual', cloth: '#e0d8c8', head: 'hair' } },
];

export const FURNITURE = { chandelier: 4500, art: 1800 };
export const TUNING = { paint: 2500, perf: 15000, rims: 3500, tint: 900, cabin: 4000, plate: 500 };
export const BIZ_RULES = { hire: 5000, maxStaff: 5, staffBonus: 0.08, expandFactor: 0.5, maxLevel: 3, levelBonus: 0.4, partnerStake: 0.3 };
// local caps mirror the server so offline play feels the same
const DEED_MAX = { greeting: 1, prayer: 27, fasting: 70, kindness: 20, charity: 25, feeding: 35, helping: 70, honesty: 60, cleaning: 2, elderly: 40, neighbours: 30, volunteering: 60, quran: 5, mosque: 15 };
const QUIET = new Set(['greeting', 'cleaning', 'prayer', 'quran', 'mission', 'goal']);

export class Economy {
  constructor(G) { this.G = G; }
  get S() { return this.G.state; }
  // true for the whole online session, even while reconnecting: online progress must never reach the offline save
  get online() { return !!(this.G.net && this.G.net.session); }
  log(amount, reason) {
    this.S.transactions.unshift({ d: this.S.day, t: Math.floor(this.S.time), a: amount, r: reason });
    if (this.S.transactions.length > 60) this.S.transactions.length = 60;
  }
  // server reply helper: show refusals, keep UI honest
  _send(a, data, quiet = false) {
    return this.G.net.act(a, data).then(r => { if (!r.ok && !quiet && r.err) this.G.ui.toast('⚠ ' + r.err, 4); return r; });
  }

  earn(amount, reason = 'Income', silent = false, key = 'misc') {
    amount = Math.round(amount); if (amount <= 0) return;
    this.S.money += amount; this.S.stats.earned += amount; this.log(amount, reason);
    if (key === 'shift') this.S.stats.shifts = (this.S.stats.shifts || 0) + 1; if (key === 'shift' || key === 'fare') { this.G.goals.bump(key); this.G.goals.bump('earn', amount); }
    if (!silent) { this.G.ui.moneyPop(amount); this.G.audio.cash(); }
    if (this.online) this._send('earn', { amt: amount, key, why: reason }).then(r => { if (r.ok && r.d.amt < amount) this.G.ui.toast(`ℹ Server credited ${fmtQAR(r.d.amt)} (daily job limits apply).`); });
  }
  canAfford(n) { return this.S.money >= n; }
  spend(amount, reason = 'Purchase', deed = null) {
    amount = Math.round(amount);
    if (this.S.money < amount) { this.G.ui.toast(`❌ Not enough money. You need ${fmtQAR(amount)} (cash). Withdraw from the bank if needed.`); this.G.audio.error(); return false; }
    this.S.money -= amount; this.S.stats.spent += amount; this.log(-amount, reason);
    this.G.ui.moneyPop(-amount); this.G.audio.cash();
    if (deed) this._localDeed(Math.min(deed.pts, Math.floor(Math.min(amount * 0.8, 300 + amount * 0.09))), deed.text, deed.cat, true); // the same limit as on the server
    if (this.online) this._send('spend', { amt: amount, why: reason, deed });
    return true;
  }
  // charity / generosity paid with cash: the Hasanat is tied to the payment so it can be verified
  donate(amount, reason, pts, text, cat = 'charity') {
    if (!this.spend(amount, reason, { pts, text, cat })) return false;
    if (cat === 'charity' || cat === 'mosque') { this.S.stats.charity += amount; this.G.goals.bump('give', amount); this.G.quests?.emit('donate', { amt: amount, cat }); this.G.quests?.emit('donate:' + cat, { amt: amount }); }
    return true;
  }
  penalty(amount, reason) {
    const fee = Math.min(this.S.money, Math.round(amount));
    this.S.money -= fee; if (fee) this.log(-fee, reason);
    if (this.online && fee) this._send('penalty', { amt: fee, why: reason }, true);
    return fee;
  }
  deposit(n) {
    n = Math.min(n, this.S.money); if (n <= 0) return;
    this.S.money -= n; this.S.bank += n; this.log(-n, 'Bank deposit'); this.G.ui.toast(`🏦 Deposited ${fmtQAR(n)}`);
    if (this.online) this._send('deposit', { amt: n });
  }
  withdraw(n) {
    n = Math.min(n, this.S.bank); if (n <= 0) return;
    this.S.bank -= n; this.S.money += n; this.log(n, 'Bank withdrawal'); this.G.ui.toast(`🏦 Withdrew ${fmtQAR(n)}`);
    if (this.online) this._send('withdraw', { amt: n });
  }

  // Hasanat: a fictional gameplay counter for good deeds.
  _localDeed(points, text, cat, paid) {
    const S = this.S;
    if (!paid) points = Math.min(points, DEED_MAX[cat] || points);
    this.G.goals.deed(cat, QUIET.has(cat));
    S.hasanat += points;
    S.deeds.unshift({ d: S.day, t: Math.floor(S.time), text, h: points, cat });
    if (S.deeds.length > 80) S.deeds.length = 80;
    S.deedCounts[cat] = (S.deedCounts[cat] || 0) + 1;
    if (!QUIET.has(cat)) S.stats.deedsN = (S.stats.deedsN || 0) + 1;
    this.G.ui.hasanatPop(points, text);
    this.G.audio.chime();
    this.G.quests?.emit('deed:' + cat);
    if (!QUIET.has(cat)) this.G.quests?.emit('deed');
  }
  deed(points, text, cat = 'general') {
    if (cat === 'charity' && this.online) cat = 'charity';
    this._localDeed(points, text, cat);
    if (this.online) this._send('deed', { pts: points, cat, text }, true);
  }
  eat(id, fromInventory = true) {
    const f = FOOD[id]; if (!f) return;
    const S = this.S;
    if (S.fasting && this.G.prayer.isFastingHours()) { this.G.ui.toast('🌙 You are fasting — wait for Maghrib (iftar) to eat.'); return false; }
    if (fromInventory) { if (!S.inventory[id]) return false; S.inventory[id]--; if (!S.inventory[id]) delete S.inventory[id]; }
    S.health = Math.min(100, S.health + f.heal); S.stamina = Math.min(100, S.stamina + f.stam);
    this.G.ui.toast(`${f.icon} Bismillah — you enjoyed ${f.name}. Alhamdulillah!`);
    if (this.G.cal.ramadan) this.ramadanMeal(f.name);
    return true;
  }
  // Ramadan: the first meal after sunset opens the fast, a meal before Fajr is suhoor
  ramadanMeal(what, pts = 5) {
    const S = this.S, t = S.time, f = PRAYERS[0].t, m = PRAYERS[3].t;
    if (t >= m && t < PRAYERS[4].t && S.iftarDay !== S.day) { S.iftarDay = S.day; this.deed(pts, 'Opened the fast with ' + what, 'fasting'); this.G.quests?.emit('iftar'); }
    else if (t >= f - 90 && t < f && S.suhoorDay !== S.day) { S.suhoorDay = S.day; this.deed(pts, 'Ate suhoor before Fajr', 'fasting'); this.G.quests?.emit('suhoor'); }
  }
  addItem(id, n = 1) { this.S.inventory[id] = (this.S.inventory[id] || 0) + n; }

  // ---------- purchases (validated by the server when online) ----------
  _payFunds(price) {
    const S = this.S; if (S.money + S.bank < price) return false;
    const cash = Math.min(S.money, price); S.money -= cash; S.bank -= price - cash; S.stats.spent += price; return true;
  }
  // returns {ok, ...} ; kind: car | property | business | outfit | furniture | tune | hire | expand | tbuy | tsell
  async buy(kind, id, extra = {}) {
    const G = this.G, S = this.S, W = G.world;
    if (this.online) {
      const r = await this._send('buy', { kind, id, ...extra });
      if (r.ok) { G.audio.cash(); this.afterBuy(kind, id, extra, r.d); }
      return r.ok ? { ok: true, ...r.d } : { ok: false, err: r.err };
    }
    const fail = err => { G.ui.toast('❌ ' + err); G.audio.error(); return { ok: false, err }; };
    const poi = W.pois.find(p => p.id === (kind === 'furniture' ? extra.prop : id));
    switch (kind) {
      case 'car': { const c = G.catalog.cars[id]; if (c === undefined) return fail('Unknown car'); if (!this._payFunds(c)) return fail('Not enough funds (cash + bank)'); const vid = 'car' + Date.now(); S.vehicles.push({ id: vid, model: id, color: extra.color, damage: 0 }); S.activeCar = vid; S.stats.carsBought++; this.log(-c, 'Car: ' + id); this.afterBuy(kind, id, extra, { id: vid }); return { ok: true, id: vid }; }
      case 'property': { if (S.properties.includes(id)) return fail('Already yours'); if (!this._payFunds(poi.price)) return fail('Not enough funds (cash + bank)'); S.properties.push(id); this.log(-poi.price, 'Property: ' + poi.name); break; }
      case 'business': { if (S.businesses.includes(id)) return fail('Already yours'); if (!this._payFunds(poi.business.price)) return fail('Not enough funds (cash + bank)'); S.businesses.push(id); delete S.bizData[id]; G.shops.fillIn(poi); this.log(-poi.business.price, 'Business: ' + poi.name); break; }
      case 'outfit': { const o = OUTFITS.find(q => q.id === id); if (S.money < o.price) return fail('Not enough cash'); S.money -= o.price; S.wardrobe.push(id); this.log(-o.price, o.label); break; }
      case 'furniture': { const f = S.furniture[extra.prop] || (S.furniture[extra.prop] = {}); if (f[id]) return fail('Already installed'); if (S.money < FURNITURE[id]) return fail('Not enough cash'); S.money -= FURNITURE[id]; f[id] = true; this.log(-FURNITURE[id], 'Home: ' + id); break; }
      case 'tune': { const car = S.vehicles.find(c => c.id === id); const price = extra.what === 'finish' ? G.life.cars.finish[extra.val] : TUNING[extra.what]; if (extra.what === 'perf' && car.tuned) return fail('Already upgraded'); if (!this._payFunds(price)) return fail('Not enough funds'); if (extra.what === 'perf') car.tuned = true; else if (extra.what === 'paint') car.color = extra.color; else { car.opt = car.opt || {}; if (extra.what === 'rims') [car.opt.rim, car.opt.rimCol] = extra.val.split('|'); else car.opt[extra.what] = extra.val; } S.stats.tuned = (S.stats.tuned || 0) + 1; if (extra.what !== 'plate') car.mods = (car.mods || 0) + price; (car.log ||= []).unshift([Math.floor(Date.now() / 1000), { perf: 'Performance upgrade', rims: 'New rims', tint: 'Window tint', cabin: 'New interior', plate: 'New number plate', finish: 'Paint finish' }[extra.what] || 'Repainted', -price]); this.log(-price, 'Car customisation'); break; }
      case 'hire': case 'expand': {
        const d = G.shops.settle(poi);
        if (kind === 'hire') { if (d.staff >= BIZ_RULES.maxStaff) return fail('Fully staffed'); if (!this._payFunds(BIZ_RULES.hire)) return fail('Not enough funds'); d.crew.push(G.shops.person(poi)); d.staff = d.crew.length; this.log(-BIZ_RULES.hire, 'Hired staff'); }
        else { if (d.level >= BIZ_RULES.maxLevel) return fail('Already at maximum size'); const cost = Math.round(poi.business.price * BIZ_RULES.expandFactor * d.level); if (!this._payFunds(cost)) return fail('Not enough funds'); d.level++; this.log(-cost, 'Business expansion'); }
        break;
      }
      case 'tbuy': case 'tsell': {
        const price = this.goodsPrice(id, extra.market); const g = S.goods[id] || { n: 0, cost: 0 };
        if (kind === 'tbuy') { if (S.money < price) return fail('Not enough cash'); S.money -= price; g.n++; g.cost += price; S.goods[id] = g; }
        else { if (!g.n) return fail('You have none'); const avg = g.cost / g.n; g.n--; g.cost -= avg; if (!g.n) delete S.goods[id]; S.money += price; S.stats.tradeProfit = Math.round((S.stats.tradeProfit || 0) + price - avg); if (price > avg) S.stats.earned += Math.round(price - avg); }
        G.audio.cash(); return { ok: true, price };
      }
      default: return fail('Unknown purchase');
    }
    G.audio.cash(); this.afterBuy(kind, id, extra, {});
    return { ok: true };
  }
  afterBuy(kind, id, extra) {
    const S = this.S;
    if (kind === 'property' && !S.home) S.home = id;
    if (kind === 'tune') this.G.quests?.emit('tune');
    if (kind === 'hire') this.G.quests?.emit('hire');
    this.G.quests?.emit('buy:' + kind);
  }
  async prices(market) {
    if (this.online) { const r = await this._send('prices', {}, true); if (r.ok) return r.d.prices; }
    const out = {}; for (const k in GOODS) out[k] = this.goodsPrice(k, market); return out;
  }
  goodsPrice(id, market) {
    const g = GOODS[id]; const r = mulberry32(this.S.day * 97 + id.length * 13 + (market === 'pearl' ? 5 : 1));
    const k = market === 'souq' ? 0.8 + r() * 0.25 : 1.05 + r() * 0.35;
    return Math.round(g.base * k);
  }

  // ---------- rewards checked by the server ----------
  activity(id, money, hasanat, text) {
    const S = this.S, G = this.G;
    const rule = G.quests?.acts?.[id] || {};
    money = Math.min(money || 0, rule.money ?? money ?? 0); hasanat = Math.min(hasanat || 0, rule.hasanat ?? hasanat ?? 0);
    S.missions.done[id] = (S.missions.done[id] || 0) + 1;
    if (money) { S.money += money; S.stats.earned += money; this.log(money, 'Mission: ' + text); G.goals.bump('earn', money); G.ui.moneyPop(money); G.audio.cash(); }
    if (hasanat) { S.hasanat += hasanat; S.deeds.unshift({ d: S.day, text, h: hasanat, cat: 'community' }); S.stats.deedsN++; G.ui.hasanatPop(hasanat, text); }
    if (id === 'delivery') S.stats.deliveries++;
    if (this.online) this._send('activity', { id, money, hasanat, text });
  }
  photo(lm) {
    const S = this.S, G = this.G;
    S.photos.push(lm.id); S.money += 300; S.stats.earned += 300; this.log(300, 'Photo: ' + lm.name); G.ui.moneyPop(300);
    if (S.photos.length >= G.world.landmarks.length) { S.money += 2000; S.stats.earned += 2000; G.ui.missionBanner('📸 Capture Doha', 'All landmarks photographed! +QAR 2,000', true); }
    if (this.online) this._send('photo', { id: lm.id });
    G.quests?.emit('photo');
  }
  hidden(k) {
    const S = this.S; S.hidden.push(k); S.money += 250; S.stats.earned += 250; this.log(250, 'Hidden gem found'); this.G.ui.moneyPop(250);
    if (this.online) this._send('hidden', { k });
    this.G.quests?.emit('hidden');
  }
  visit(id) {
    const S = this.S; if (S.visited.includes(id)) return; S.visited.push(id);
    if (this.online) this._send('visit', { id }, true);
    this.G.quests?.emit('visit:' + id);
  }

  // called at midnight
  dailyTick() {
    const S = this.S, W = this.G.world, G = this.G;
    if (this.online) {
      this._send('daily', {}, true).then(r => { if (r.ok && r.d.rent + r.d.biz > 0) G.ui.toast(`📈 New day: ${fmtQAR(r.d.rent)} rent + ${fmtQAR(r.d.biz)} business profit deposited to your bank account.`, 7); });
      return;
    }
    let rent = 0, biz = 0;
    for (const id of S.properties) { const p = W.pois.find(q => q.id === id); if (p && S.home !== id) rent += G.homes.rent(id); }
    biz = G.shops.daily();
    if (rent + biz > 0) {
      S.bank += rent + biz; S.stats.earned += rent + biz;
      this.log(rent + biz, 'Rent & business income');
      G.ui.toast(`📈 Day ${S.day}: ${fmtQAR(rent)} rent + ${fmtQAR(biz)} business profit deposited to your bank account (no interest — riba-free).`, 7);
    }
  }

  softState() {
    const S = this.S, P = this.G.player;
    const out = {};
    for (const k of ['phone', 'look', 'presets', 'outfits', 'mapv', 'carPos', 'activeCar', 'home', 'inventory', 'settings', 'day', 'prayed', 'fasting', 'tutorial', 'greetDay', 'greetN', 'cleanDay', 'visitDay', 'learnDay', 'appts', 'rx', 'leftDay', 'majlisDay', 'created', 'health', 'stamina']) out[k] = S[k];
    out.pos = S.pos; out.settings = settingsToSave(this.G);
    void P; return out;
  }
  capturePositions() {
    const P = this.G.player, S = this.S, G = this.G;
    if (P && G.mode !== 'inside' && P.state === 'foot') S.pos = { x: P.pos.x, z: P.pos.z, yaw: P.yaw };
    else if (G.mode === 'inside' && G.interiors.outside) S.pos = { ...G.interiors.outside };
    else if (P && P.state === 'drive' && P.vehicle) { const v = P.vehicle, h = v.heading; S.pos = { x: v.pos.x + 2.2 * Math.cos(h), z: v.pos.z - 2.2 * Math.sin(h), yaw: h }; } // closed while driving: come back beside the car
    const car = G.vehicles.list.find(v => v.recId === S.activeCar);
    if (car) S.carPos = { x: car.pos.x, z: car.pos.z, h: car.heading };
    if (!this.online && G.cars) { const v = G.vehicles.list.find(o => o.recId && o === P?.vehicle); if (v) G.cars.report(v); }
  }
  save(silent = false) {
    try {
      this.capturePositions();
      if (this.online) { const up = this.G.net.online; this.G.net.saveSoft(); if (!silent) this.G.ui.toast(up ? '💾 Progress saved to your online account' : '📡 Not connected — will save after reconnecting'); return up; }
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.S));
      if (!silent) this.G.ui.toast('💾 Game saved');
      return true;
    } catch (e) { console.error(e); this.G.ui.toast('⚠ Could not save'); return false; }
  }
  static load() {
    try { const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null; return mergeState(JSON.parse(raw)); } catch (e) { return null; }
  }
  static hasSave() { return !!localStorage.getItem(SAVE_KEY); }
  static wipe() { localStorage.removeItem(SAVE_KEY); }
}
