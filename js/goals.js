// Daily and weekly challenges and the charity campaign of the week. Texts and numbers: data/life.json ("goals").
// Online the server counts the progress and pays (server/goals.py). Offline the same rules run here, and the campaign
// is a personal goal, because there are no other players to count.
import { fmtQAR } from './util.js';

const HELP = new Set(['helping', 'elderly', 'kindness', 'neighbours', 'feeding', 'honesty', 'volunteering']);
const num = n => Math.round(n).toLocaleString('en-US');

export class Goals {
  constructor(G) { this.G = G; this.t = 0; this.told = new Set(); this.camp = null; this.busy = false; }
  get C() { return this.G.life.goals; }
  picks() { const { daily: D, weekly: W } = this.C, d = this.G.cal.day, w = this.G.cal.week; return [[0, 3, 7].map(k => D[(d + k) % D.length]), [0, 3, 5].map(k => W[(w + k) % W.length])]; }
  roll() {
    const S = this.G.state, d = this.G.cal.day, w = this.G.cal.week; let g = S.goals; if (!g || !g.got) g = S.goals = { d, w, p: {}, q: {}, got: [], c: 0 };
    if (g.d !== d) { g.d = d; g.p = {}; g.got = g.got.filter(i => i[0] !== 'd'); } if (g.w !== w) { g.w = w; g.q = {}; g.got = []; g.c = 0; } return g;
  }
  bump(k, n = 1) { if (this.G.eco.online) return; const g = this.roll(); for (const o of [g.p, g.q]) o[k] = (o[k] || 0) + n; }
  deed(cat, quiet) { if (this.G.eco.online || cat === 'mission' || cat === 'community') return; this.bump(cat); if (HELP.has(cat)) this.bump('help'); if (!quiet) this.bump('deeds'); }

  list() { const g = this.roll(), [D, W] = this.picks(); return [D, W].map((L, k) => L.map(q => { const have = Math.min(q.n, (k ? g.q : g.p)[q.k] || 0); return { ...q, have, got: g.got.includes(q.id), done: have >= q.n }; })); }
  get ready() { return this.list().flat().filter(q => q.done && !q.got).length + (this.thanks() ? 1 : 0); }

  // ---------- the campaign ----------
  week() { const C = this.C, w = this.G.cal.week, H = Object.values(C.hijri); for (let d = w * 7 - 4; d < w * 7 + 3; d++) if (H.some(([a, b]) => d >= a && d < b)) return C.campRamadan; return C.camps[w % C.camps.length]; }
  state() { const on = this.G.eco.online, g = this.roll(); if (!on) return { sum: g.c || 0, n: 0, me: g.c || 0, goal: this.C.campSolo }; return this.camp && this.camp.w === this.G.cal.week ? { ...this.camp, goal: this.C.campGoal } : null; }
  thanks() { const c = this.state(); return !!c && c.me > 0 && c.sum >= c.goal && !this.roll().got.includes('w:camp'); }
  async load() { if (!this.G.net?.online) return; const r = await this.G.net.act('campinfo'); if (r.ok) { this.camp = r.d.camp; this.show(); } }
  onEvent(m) { if (this.camp && this.camp.w === m.w) { this.camp.sum = m.sum; this.camp.n = m.n; this.show(); } }
  show() { const c = this.G.cell; if (c?.on && ['goals', 'camp'].includes(c.app)) c.render(true); c?.badges(); }
  async give(amt) {
    const G = this.G, S = G.state, C = this.week(); amt = Math.floor(amt); if (!(amt >= 10)) { G.ui.toast('🤲 Write an amount of at least QAR 10.'); return; } if (this.busy) return;
    if (S.money < amt) { G.ui.toast(`❌ You have ${fmtQAR(S.money)} in cash. Take money out of the bank first.`); G.audio.error(); return; }
    let pts = Math.min(5000, Math.floor(Math.min(amt * 0.8, 300 + amt * 0.09)));
    if (G.eco.online) { this.busy = true; const r = await G.net.act('campgive', { amt }); this.busy = false; if (!r.ok) { G.ui.toast('⚠ ' + r.err); return; } this.camp = r.d.camp; pts = r.d.pts; G.ui.moneyPop(-amt); G.audio.cash(); G.ui.hasanatPop(pts, C.t); }
    else { const g = this.roll(); if (!G.eco.spend(amt, 'Charity: ' + C.t)) return; G.eco._localDeed(pts, 'Gave to the campaign: ' + C.t, 'charity', true); S.stats.charity += amt; this.bump('give', amt); g.c = (g.c || 0) + amt; }
    G.quests?.emit('donate', { amt, cat: 'charity' }); G.quests?.emit('donate:charity', { amt }); G.ui.toast(`${C.ic} ${fmtQAR(amt)} for “${C.t}”. Jazak Allahu khayran!`, 4); G.eco.save(true); this.show();
  }

  // ---------- rewards ----------
  async get(id) {
    const G = this.G, S = G.state, g = this.roll(), c = id === 'w:camp', q = c ? { t: this.week().t, m: 0, h: this.C.campPts } : this.list().flat().find(q => q.id === id); if (this.busy || !q || g.got.includes(id)) return;
    if (G.eco.online) { this.busy = true; const r = await G.net.act('goalget', { id }); this.busy = false; if (!r.ok) { G.ui.toast('⚠ ' + r.err); this.show(); return; } }
    else { if (c ? !this.thanks() : !q.done) return; g.got.push(id); if (q.m) { S.money += q.m; S.stats.earned += q.m; G.eco.log(q.m, 'Challenge: ' + q.t); } if (q.h) { S.hasanat += q.h; S.deeds.unshift({ d: S.day, text: 'Challenge: ' + q.t, h: q.h, cat: 'goal' }); } }
    if (q.m) G.ui.moneyPop(q.m); if (q.h) G.ui.hasanatPop(q.h, q.t); G.audio.success(); G.eco.save(true); this.show();
  }
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = 1; const G = this.G; if (G.eco.online && G.net.online && this.camp?.w !== G.cal.week && !this.asked) { this.asked = true; this.load().finally(() => setTimeout(() => { this.asked = false; }, 20000)); }
    for (const q of this.list().flat()) { const k = q.id + (q.id[0] === 'd' ? G.cal.day : G.cal.week); if (q.done && !q.got && !this.told.has(k)) { this.told.add(k); G.cell.alert('🏅', 'Challenge finished', q.t + '. Collect your reward.', () => G.cell.open('goals')); } }
  }

  // ---------- pages of the phone ----------
  prize(q) { return [q.m ? fmtQAR(q.m) : '', q.h ? `+${q.h} Hasanat` : ''].filter(Boolean).join(' · '); }
  page() {
    const G = this.G, [D, W] = this.list(), c = this.state(), C = this.week();
    const line = q => `<div class="goal ${q.got ? 'got' : q.done ? 'done' : ''}"><i>${q.ic}</i><div><b>${q.t}</b><small>${this.prize(q)}</small><div class="qbar"><i style="width:${q.have / q.n * 100}%"></i></div></div>${q.got ? '<span class="ok">✅</span>' : q.done ? `<button class="btn sm" data-do="goal|${q.id}">Collect</button>` : `<span>${num(q.have)}/${num(q.n)}</span>`}</div>`;
    return { t: '🏅 Challenges', h: `<h3>Today <small>new ones in ${G.cal.left()}</small></h3>${D.map(line).join('')}<h3>This week <small>new ones in ${G.cal.left('week')}</small></h3>${W.map(line).join('')}
      <h3>Charity campaign of the week</h3><div class="cr" data-go="camp" role="button" tabindex="0"><i>${C.ic}</i><div><b>${C.t}</b><small>${c ? `${fmtQAR(c.sum)} of ${fmtQAR(c.goal)}` : 'Loading…'}</small>${c ? `<div class="qbar"><i style="width:${Math.min(100, c.sum / c.goal * 100)}%"></i></div>` : ''}</div>${this.thanks() ? '<em class="dot">1</em>' : '›'}</div>
      <p class="sub">Challenges follow the real date in Doha${G.eco.online ? ' and are the same for every player' : ''}. Hasanat is a counter of this game. It does not measure a real reward.</p>` };
  }
  campPage() {
    const G = this.G, C = this.week(), c = this.state(), on = G.eco.online;
    return { t: '🤲 Charity campaign', h: `<div class="pn camp"><div class="big">${C.ic}</div><b>${C.t}</b><small>${C.d}</small></div>${c ? `<div class="qbar wide"><i style="width:${Math.min(100, c.sum / c.goal * 100)}%"></i></div><p><b>${fmtQAR(c.sum)}</b> of ${fmtQAR(c.goal)}${on ? ` · ${c.n === 1 ? '1 player has' : num(c.n) + ' players have'} given` : ' · your own goal'}<br>You gave ${fmtQAR(c.me)} this week. The next campaign starts in ${G.cal.left('week')}.</p>` : '<p class="sub">Loading…</p>'}
      ${this.thanks() ? `<div class="card"><h3>🎉 Goal reached, alhamdulillah!</h3><p>Thank you for helping.</p><button class="btn" data-do="goal|w:camp">Collect +${this.C.campPts} Hasanat</button></div>` : this.roll().got.includes('w:camp') ? '<p class="ok">✅ The goal is reached and you have your thank-you. You can still give.</p>' : ''}
      <div class="btns">${[50, 100, 1000, 10000].map(a => `<button class="btn sm" data-do="camp|${a}">${fmtQAR(a)}</button>`).join('')}</div><div class="copyrow"><input data-k="ca" inputmode="numeric" maxlength="7" placeholder="Another amount" data-enter="camp"><button class="btn sm" data-do="camp">Give</button></div>
      <p class="sub">You have ${fmtQAR(G.state.money)} in cash. ${on ? 'Only gifts of real players are counted.' : 'Online, all players collect for one big goal together.'} This is money of the game: Al Khair Charity is invented and no real money is collected.</p>` };
  }
}
