// The admin menu: an app of the phone that only one account sees. The server decides which account that is (its ADMIN
// setting), says so after the login and checks every request again (server/admin.py), so changing this file gives nobody power.
// Managers, chosen by the admin, see a smaller menu with the rights that the admin switched on.
import { fmtQAR, fmtTime } from './util.js';
import { esc } from './net.js';
import { keep } from './i18n.js';
import { PRAYERS, SUN } from './config.js';
import { CATALOG, PAINTS } from './vehicles.js';
import { WEATHERS } from './sky.js';

const POWERS = [
  ['god', '🛡', 'Cannot be hurt', 'Crashes and cars do you no harm'],
  ['run', '🏃', 'Super speed', 'Run four times faster, never get tired, jump higher'],
  ['fly', '🕊', 'Fly', 'Jump to take off. Walk forward to fly where you look. Look down to land'],
  ['car', '🔧', 'Perfect cars', 'No dents, and the tank stays full'],
  ['turbo', '🚀', 'Turbo', 'Every car you drive is much faster'],
  ['hide', '👻', 'Invisible', 'Players in your session cannot see you. Friends still see that you are online'],
];
const FUN = ['god', 'run']; // the powers a manager may have
const RIGHTS = [
  ['out', '🚪', 'Send players out', 'They can come back and lose nothing'],
  ['say', '📢', 'Messages', 'In big letters, only to their own session'],
  ['world', '🌤', 'Time and weather', 'For everybody in their session'],
  ['move', '📍', 'Go to players and bring them', 'Never into private sessions of others'],
  ['fun', '🏃', 'Super speed, no injuries', 'For themselves'],
  ['ban', '🚫', 'Close accounts', 'For one day, at most 5 accounts a day. Only for people you trust'],
];
const DID = { // what a manager did, for the admin
  kick: l => ['🚪', `Sent ${esc(l.name)} out`], ban: l => ['🚫', `Closed the account ${esc(l.name)} for one day`], unban: l => ['✅', `Opened the account ${esc(l.name)} again`], pull: l => ['🧲', `Brought ${esc(l.name)} to them`],
  say: () => ['📢', 'Wrote a message'], clock: l => ['🕐', `Set the time to ${fmtTime(l.x)}`], weather: l => ['🌤', `Changed the weather: ${WEATHERS[l.note]?.label || ''}`],
};
const when = t => new Date(t * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const COINS = [['money', '💵', 'Cash'], ['bank', '🏦', 'Bank'], ['hasanat', '💚', 'Hasanat']];
const row = (icon, title, sub, right = '', go = '') => `<div class="cr"${go ? ` data-${go} role="button" tabindex="0"` : ''}><i>${icon}</i><div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>${right}</div>`;
const btn = (what, label, cls = '') => `<button class="btn sm ${cls}" data-do="adm|${what}">${label}</button>`;
const num = n => Math.round(n).toLocaleString('en-US');

export class Admin {
  constructor(G) { this.G = G; this.who = []; this.hold = false; this.bans = []; this.mgrs = []; this.log = []; this.info = null; this.paint = PAINTS[0]; this.find = ''; }
  get ok() { const n = this.G.net; return !!(n && n.session && n.admin); }
  get mgr() { const n = this.G.net; return n && n.session && !n.admin && n.mgr || null; } // the rights of a manager
  get any() { return this.ok || !!this.mgr; }
  get mark() { return this.ok ? '👑' : '🛡'; }
  can(right) { return this.ok || !!this.mgr?.includes(right); }
  has(k) { return !!this.G.state.adm?.[k] && (this.ok || FUN.includes(k) && this.can('fun')); }
  async ask(d, msg) {
    const G = this.G, r = await G.net.act('admin', d); if (!r.ok) { G.ui.toast('⚠ ' + r.err, 5); return null; }
    if (msg) { this.tell(typeof msg === 'function' ? msg(r.d) : msg); G.audio.success(); } return r.d;
  }
  show() { this.G.cell.refresh('admin'); }
  tell(text, secs = 3) { const ui = this.G.ui; ui.toastQ.unshift({ text: `${this.mark} ${text}`, secs }); ui.nextToast(); } // at once, before other news

  // ---------- pages ----------
  async enter(arg) {
    const [p, id] = arg.split(':'); let d = null;
    if (['', 'world', 'players'].includes(p)) { d = await this.ask({ do: 'who' }); if (d) { this.who = d.list; this.hold = d.hold; } }
    if (p === 'player') { this.info = null; d = await this.ask({ do: 'see', id: +id }); this.info = d; }
    if (p === 'managers' || p === 'manager') { d = await this.ask({ do: 'managers' }); this.took(d); }
    if (p === 'bans') { d = await this.ask({ do: 'bans' }); if (d) this.bans = d.bans; }
    if (p === 'reports') { d = await this.ask({ do: 'reports' }); if (d) this.reports = d.reports; }
    if (d && this.G.cell.arg === arg) this.show();
  }
  took(d) { if (d?.managers) { this.mgrs = d.managers; this.log = d.log; } }
  page(arg) {
    const [p, id] = arg.split(':'), need = { '': 'any', players: 'any', player: 'any', world: 'world', say: 'say', bans: 'ban' }[p], open = this.ok || this.mgr && need && (need === 'any' || this.can(need));
    if (!open) return { t: `${this.mark} ${this.mgr ? 'Game manager' : 'Admin'}`, h: '<p class="sub">This menu belongs to the admin.</p>' }; const f = this['p_' + (p || (this.ok ? 'main' : 'mine'))]; return f ? f.call(this, id) : null;
  }
  powers(L) { return L.map(([k, ic, t, s]) => row(ic, t, s, btn(`power|${k}`, this.has(k) ? 'On' : 'Off', this.has(k) ? '' : 'ghost'))).join(''); }
  // the menu of a manager
  p_mine() {
    const n = this.who.length; return { t: '🛡 Game manager', h: `<p class="sub">The admin chose you as a manager. Be fair and kind: the admin can read what you do here.</p>${this.can('fun') ? `<h3>My powers</h3>${this.powers(POWERS.filter(p => FUN.includes(p[0])))}` : ''}
      <h3>Other players</h3>${row('👥', 'Players', n ? `${n} online besides you` : 'Nobody else is online', '›', 'go="admin|players"')}${this.can('say') ? row('📢', 'Message to this session', '', '›', 'go="admin|say"') : ''}${this.can('ban') ? row('🚫', 'Closed accounts', 'Who may not play online', '›', 'go="admin|bans"') : ''}
      ${this.can('world') ? `<h3>The city</h3>${row('🌤', 'Time and weather', 'For everybody in this session', '›', 'go="admin|world"')}` : ''}` };
  }
  p_managers() {
    return { t: '🛡 Managers', h: `<p class="sub">Managers help you to look after the game. You choose what each one may do. They never get money, free things, flying or invisibility, and they can do nothing to you or to each other.</p>
      ${this.mgrs.map(m => row('🛡', esc(m.name), `${m.rights.length} of ${RIGHTS.length} rights · ${m.on ? 'online' : 'offline'}`, '›', `go="admin|manager:${m.id}"`)).join('') || '<p class="sub">You have no managers yet.</p>'}
      <h3>Add a manager</h3><input class="find" data-k="mn" maxlength="16" placeholder="Player name" autocomplete="off"><div class="acts">${btn('mgradd|', 'Make manager')}</div>
      <h3>What the managers did</h3>${this.log.map(l => { const [ic, t] = DID[l.act]?.(l) || ['•', esc(l.act)]; return row(ic, t, `<bdi>${esc(l.by)}</bdi> · ${when(l.t)}${l.note && l.act !== 'weather' ? ` · <span translate="no" dir="auto">${esc(l.note)}</span>` : ''}`); }).join('') || '<p class="sub">Nothing yet.</p>'}` };
  }
  p_manager(id) {
    const m = this.mgrs.find(q => q.id === +id); if (!m) return { t: '🛡 Game manager', h: '<p class="sub">This player is not a manager.</p>' };
    return { t: '🛡 ' + m.name, h: `<p class="sub">Manager since ${new Date(m.t * 1000).toLocaleDateString('en-GB')}</p><h3>What this manager may do</h3>${RIGHTS.map(([k, ic, t, s]) => { const on = m.rights.includes(k); return row(ic, t, s, btn(`mgrset|${m.id}|${k}`, on ? 'On' : 'Off', on ? '' : 'ghost')); }).join('')}
      <div class="acts">${btn(`mgrdel|${m.id}`, 'Remove this manager', 'danger')}</div>` };
  }
  p_main() {
    const S = this.G.state;
    return { t: '👑 Admin', h: `<p class="sub">Only your account has this menu.</p><h3>My powers</h3>${this.powers(POWERS)}
      <h3>For me</h3>${row('💰', 'Money and Hasanat', `${fmtQAR(S.money + S.bank)} · ${num(S.hasanat)} Hasanat`, '›', 'go="admin|money"')}${row('🚗', 'Cars', `You own ${S.vehicles.length}`, '›', 'go="admin|cars"')}${row('🏠', 'Homes', `You own ${S.properties.length}`, '›', 'go="admin|homes"')}${row('🏪', 'Businesses', `You own ${S.businesses.length}`, '›', 'go="admin|shops"')}${row('🎯', 'Missions', `${this.G.quests.totalDone()} of ${this.G.quests.list.length} completed`, '›', 'go="admin|missions"')}${row('👔', 'Clothes', 'Everything from the tailors', btn('clothes', 'Get all'))}
      <h3>The city</h3>${row('📍', 'Go anywhere', 'Arrive in a moment, with your car', '›', 'go="admin|go"')}${row('🌤', 'Time and weather', 'For everybody in this session', '›', 'go="admin|world"')}
      <h3>Other players</h3>${row('👥', 'Players', this.who.length ? `${this.who.length} online besides you` : 'Nobody else is online', '›', 'go="admin|players"')}${row('🛡', 'Managers', 'Players who help you, with fewer powers', '›', 'go="admin|managers"')}${row('📢', 'Message to everybody', '', '›', 'go="admin|say"')}${row('🚫', 'Closed accounts', 'Who may not play online', '›', 'go="admin|bans"')}${row('⚑', 'Voice chat reports', 'What players reported', '›', 'go="admin|reports"')}` };
  }
  p_money() {
    const S = this.G.state; return { t: '💰 Money and Hasanat', h: COINS.map(([k, ic, t]) => { const q = k !== 'hasanat', U = q ? [[1e4, '+10,000'], [1e6, '+1 million'], [1e8, '+100 million']] : [[100, '+100'], [1000, '+1,000'], [10000, '+10,000']];
      return `<div class="card"><h3>${ic} ${t}: ${q ? fmtQAR(S[k]) : num(S[k])}</h3><div class="acts">${U.map(([n, l]) => btn(`coin|${k}|${n}`, l)).join('')}</div><div class="acts"><input data-k="am_${k}" inputmode="numeric" placeholder="Exact amount" aria-label="${t}: exact amount" style="width:140px" autocomplete="off">${btn(`exact|${k}`, 'Set', 'ghost')}</div></div>`; }).join('') + '<p class="sub">Hasanat is a counter of this game. It does not measure a real reward.</p>' };
  }
  p_cars() {
    return { t: '🚗 Cars', h: `<h3>Colour</h3><div class="walls adcol">${PAINTS.map(c => `<button data-do="adm|paint|${c}" aria-label="Colour ${c}" class="${c === this.paint ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>
      <h3>Get a new car</h3>${CATALOG.filter(c => !c.hidden).map(c => row(c.type === 'moto' ? '🏍' : '🚗', `${c.brand} ${c.name}`, c.desc, btn(`car|${c.id}`, 'Get it'))).join('')}<h3>My cars</h3>${row('🔧', 'Repair and fill up', 'All your cars at once', btn('fix', 'Do it'))}${row('🔑', 'Bring, look at or sell', 'In the Vehicles app', '›', 'go="vehicles"')}` };
  }
  places(home) {
    const G = this.G, S = G.state, L = G.world.pois.filter(p => home ? p.type === 'property' : p.business), mine = home ? S.properties : S.businesses;
    return `${row('✨', home ? 'All homes' : 'All businesses', `You own ${mine.length} of ${L.length}`, mine.length < L.length ? btn(`place|${home ? 'homes' : 'shops'}`, 'Get all') : '<span class="ok">✅</span>')}${L.map(p => row(home ? '🏠' : '🏪', esc(p.name), G.world.areaName(p.x, p.z).split(' (')[0], (mine.includes(p.id) ? '<span class="ok">✅</span>' : btn(`place|${p.id}`, 'Get it')) + btn(`go|${p.x}|${p.z}|${esc(p.name)}`, 'Go', 'ghost'))).join('')}`;
  }
  p_homes() { return { t: '🏠 Homes', h: this.places(true) }; }
  p_shops() { return { t: '🏪 Businesses', h: this.places(false) }; }
  p_missions() {
    const Q = this.G.quests, line = m => `<div class="adm-m" data-n="${esc((m.id + ' ' + m.title).toLowerCase())}">${row(Q.isDone(m.id) ? '✅' : '🎯', `${m.id}. ${esc(m.title)}`, [m.money ? fmtQAR(m.money) : '', m.hasanat ? `+${m.hasanat} Hasanat` : ''].filter(Boolean).join(' · '), Q.isDone(m.id) ? btn(`mis|${m.id}|0`, 'Play again', 'ghost') : btn(`mis|${m.id}|1`, 'Complete'))}</div>`;
    return { t: '🎯 Missions', h: `<div class="acts">${btn('mis|all|1', 'Complete all')}${btn('mis|all|0', 'Start all again', 'danger')}</div><input class="find" data-k="mq" type="search" placeholder="Search" value="${esc(this.find)}" autocomplete="off">${Q.list.map(line).join('')}`,
      b: m => { const i = m.querySelector('[data-k=mq]'), f = () => { this.find = i.value; const q = i.value.trim().toLowerCase(); m.querySelectorAll('.adm-m').forEach(e => { e.hidden = !e.dataset.n.includes(q); }); }; i.addEventListener('input', f); f(); } };
  }
  p_go() {
    const G = this.G, S = G.state, w = G.ui.waypoint, m = [...G.quests.markers(), ...G.missions.markers()][0], home = S.home && G.homes.poiOf(S.home), go = (ic, t, s, p) => row(ic, esc(t), s, btn(`go|${p.x}|${p.z}|${esc(t)}`, 'Go'));
    return { t: '📍 Go anywhere', h: `${w ? go('🧭', w.name || 'Destination on the map', 'Your GPS destination', w) : row('🧭', 'Any place on the map', 'Tap it in the City map, then come back here', '›', 'go="map"')}${m ? go('🎯', 'My mission', esc(m.name || ''), m) : ''}${home ? go('🏠', home.name, 'Home', home) : ''}<h3>Sights</h3>${G.world.landmarks.map(l => go('📷', l.name, '', l)).join('')}` };
  }
  p_world() {
    const S = this.G.state, pr = PRAYERS.map(p => [p.name, p.t]), T = [...pr, ['Sunrise', SUN.rise], ['Sunset', SUN.set], ['Morning', 540], ['Midday', 720], ['Evening', 1170], ['Night', 1380]].map(([n, t]) => [n, Math.round(t)]).filter(([, t], i, a) => a.findIndex(q => q[1] === t) === i).sort((a, b) => a[1] - b[1]);
    return { t: '🌤 Time and weather', h: `<p class="sub">Everybody in this session sees the change.</p><h3>Time: ${fmtTime(S.time)}</h3><div class="chips">${T.map(([n, t]) => `<button class="chip" data-do="adm|clock|${t}">${n} ${fmtTime(t)}</button>`).join('')}</div><div class="acts"><input type="time" data-k="at" aria-label="Time">${btn('clockset', 'Set', 'ghost')}</div>
      <h3>Weather</h3><div class="chips">${Object.entries(WEATHERS).map(([k, w]) => `<button class="chip${this.G.sky.target === k ? ' on' : ''}" data-do="adm|sky|${k}">${w.icon} ${w.label}</button>`).join('')}</div>${this.ok ? row('📌', 'Keep this weather', this.hold ? 'It stays until you change it' : 'It changes by itself after some minutes', btn('hold', this.hold ? 'On' : 'Off', this.hold ? '' : 'ghost')) : ''}` };
  }
  p_players() { return { t: '👥 Players', h: this.who.map(p => row('👤', esc(p.name), p.here ? 'In your session' : esc(p.room || 'On the way in'), '›', `go="admin|player:${p.id}"`)).join('') || '<p class="sub">Nobody else is online right now.</p>' }; }
  p_player() {
    const p = this.info, boss = this.ok, act = boss || !p?.safe; if (!p) return { t: '👤 Player', h: '<p class="sub">Loading…</p>' };
    return { t: '👤 ' + p.name, h: `${row('📍', p.inside ? esc(p.inside) : esc(this.G.world.areaName(p.x, p.z)), p.here ? 'In your session' : esc(p.room))}${boss ? row('💰', fmtQAR(p.money + p.bank), `${num(p.hasanat)} Hasanat · ${p.missions} missions · homes ${p.homes} · cars ${p.cars} · businesses ${p.shops}`) : ''}
      ${this.can('move') ? `<div class="acts">${btn(`visit|${p.id}`, '📍 Go there')}${p.here && act ? btn(`pull|${p.id}`, '🧲 Bring here') : ''}</div>` : ''}${boss ? `<h3>Give cash</h3><div class="acts"><input data-k="gv" inputmode="numeric" placeholder="Amount" aria-label="Amount" style="width:120px" autocomplete="off">${btn(`give|${p.id}`, 'Give')}</div><h3>Game manager</h3>${p.mgr ? row('🛡', 'This player is a manager', 'Choose what they may do', '›', `go="admin|manager:${p.id}"`) : row('🛡', 'Not a manager', 'A manager helps you, with fewer powers', btn(`mgradd|${p.name}`, 'Make manager'))}` : ''}${act ? '' : `<p class="sub">${p.mgr ? 'This player is a manager too.' : 'This player is the admin.'} You cannot bring them, send them out or close their account.</p>`}
      ${act && (this.can('out') || this.can('ban')) ? `<h3>Bad behaviour</h3><input class="find" data-k="why" maxlength="80" placeholder="Reason (the player reads it)" autocomplete="off"><div class="acts">${this.can('out') ? btn(`kick|${p.id}`, 'Send out', 'danger') : ''}${this.can('ban') ? btn(`ban|${p.name}|1`, 'Close 1 day', 'danger') : ''}${boss ? btn(`ban|${p.name}|7`, '7 days', 'danger') + btn(`ban|${p.name}|0`, 'For ever', 'danger') : ''}</div><p class="sub">“Send out” ends the visit; they can come back. A closed account cannot play online.</p>` : ''}` };
  }
  p_say() { return { t: '📢 Message', h: `<p class="sub">${this.ok ? 'It appears in big letters on the screen of every player.' : 'It appears in big letters on the screen of every player in this session, with your name.'}</p><input class="find" data-k="sy" maxlength="200" placeholder="Your message" autocomplete="off"><div class="acts">${this.ok ? btn('say|1', 'To everybody online') : ''}${btn('say|0', 'Only this session', this.ok ? 'ghost' : '')}</div>` }; }
  p_reports() {
    const W = { words: 'Bad words', noise: 'Shouting or loud noise', bully: 'Bullying or insults', other: 'Something else' };
    return { t: '⚑ Voice chat reports', h: (this.reports || []).map(r => row('⚑', `<span translate="no">${esc(r.name)}</span>`, `${W[r.why] || r.why} · <span translate="no">${esc(r.byName)}</span> · ${new Date(r.t * 1000).toLocaleString('en-GB')}`, `<button class="btn sm" data-go="admin|player:${r.who}">›</button>`)).join('') || '<p class="sub">Nobody has reported anything.</p>' };
  }
  p_bans() {
    return { t: '🚫 Closed accounts', h: `${this.bans.map(b => row('🚫', esc(b.name), (b.until ? 'Until ' + new Date(b.until * 1000).toLocaleDateString('en-GB') : 'For ever') + (b.why ? ' · ' + esc(b.why) : ''), btn(`unban|${b.id}`, 'Open again'))).join('') || `<p class="sub">${this.ok ? 'No account is closed.' : 'You have not closed any account.'}</p>`}
      <h3>Close an account</h3><input class="find" data-k="bn" maxlength="16" placeholder="Player name" autocomplete="off"><input class="find" data-k="why" maxlength="80" placeholder="Reason (the player reads it)" autocomplete="off"><div class="acts">${[[1, '1 day'], [7, '7 days'], [0, 'For ever']].slice(0, this.ok ? 3 : 1).map(([d, l]) => btn(`ban||${d}`, l, 'danger')).join('')}</div>` };
  }

  // ---------- what the buttons do ----------
  async todo(A) {
    const G = this.G, S = G.state, C = G.cell, [a, x, y] = A, amount = k => { const v = C.val(k).replace(/[^\d]/g, ''); return v ? +v : null; }; if (!this.any || this.busy) return; this.busy = true;
    try {
      switch (a) {
        case 'power': { const on = !this.has(x), d = await this.ask({ do: 'power', k: x, on }); if (d) { S.adm = d.adm; if (x === 'car' && on) this.freshCars(); this.tell(`${POWERS.find(p => p[0] === x)[2]}: ${on ? 'on' : 'off'}`, 2); } break; }
        case 'coin': await this.ask({ do: 'money', k: x, amt: +y }, d => x === 'hasanat' ? `${num(d.amt)} Hasanat added.` : `${fmtQAR(d.amt)} added.`); break;
        case 'exact': { const v = amount('am_' + x); if (v === null) { G.ui.toast('Write an amount first.'); break; } if (await this.ask({ do: 'money', k: x, amt: v, set: 1 }, `${COINS.find(c => c[0] === x)[2]}: ${num(v)}`)) C.cb.querySelector(`[data-k=am_${x}]`).value = ''; break; }
        case 'paint': this.paint = x; break;
        case 'car': { const d = await this.ask({ do: 'car', model: x, color: this.paint }); if (!d) break; const r = G.cars.rec(d.id); G.cars.fillIn(r, 0); this.tell(`The ${G.cars.name(r)} is yours.`); G.audio.success(); G.eco.afterBuy('car', x, {}); if (G.mode !== 'inside' && !G.player.vehicle) await G.callCar(d.id, true); break; }
        case 'fix': if (await this.ask({ do: 'fix' }, 'All your cars are like new, with a full tank.')) this.freshCars(); break;
        case 'place': await this.ask({ do: 'place', id: x }, d => d.n > 1 ? `${d.n} new places are yours.` : 'It is yours now.'); G.homes.sync(); if (!S.home) S.home = S.properties[0] || null; break;
        case 'clothes': await this.ask({ do: 'clothes' }, 'All clothes are in your wardrobe. Choose them in the app My look.'); break;
        case 'mis': {
          const go = async () => { const R = G.quests.active; if (R && (x === 'all' || +x === R.m.id)) G.quests.abort(true); await this.ask({ do: 'mission', id: x === 'all' ? x : +x, on: +y }, d => +y ? `Completed: ${d.n}. Reward: ${fmtQAR(d.money)} and ${num(d.hasanat)} Hasanat.` : x === 'all' ? 'All missions are new again.' : 'You can play this mission again.'); this.show(); };
          if (x === 'all') G.ui.confirm(+y ? 'Complete all missions?' : 'Start all missions again?', +y ? 'You get every reward that you do not have yet.' : 'You keep your money and Hasanat. Goals that you have already reached, such as owning a home, are completed again at once.', () => { G.ui.closeAll(); go(); }); else await go(); break;
        }
        case 'go': this.jump(+x, +y, A.slice(3).join('|')); break;
        case 'clock': await this.ask({ do: 'clock', h: +x }, `It is ${fmtTime(+x)} now.`); break;
        case 'clockset': { const m = /^(\d\d):(\d\d)/.exec(C.val('at')); if (!m) { G.ui.toast('Choose a time first.'); break; } const h = +m[1] * 60 + +m[2]; await this.ask({ do: 'clock', h }, `It is ${fmtTime(h)} now.`); break; }
        case 'sky': await this.ask({ do: 'weather', w: x, hold: this.ok && this.hold }, WEATHERS[x].label + '. The sky changes slowly.'); break;
        case 'hold': if (await this.ask({ do: 'weather', hold: !this.hold })) this.hold = !this.hold; break;
        case 'visit': {
          const p = await this.ask({ do: 'see', id: +x }); if (!p) break; if (!p.here && p.code) { G.net.join(p.code); for (let k = 0; k < 40 && G.net.room?.code !== p.code; k++) await new Promise(r => setTimeout(r, 200)); if (G.net.room?.code !== p.code) break; }
          this.jump(p.x, p.z, p.name); break;
        }
        case 'pull': await this.ask({ do: 'pull', id: +x }, `${this.info?.name || 'The player'} comes to you.`); break;
        case 'give': { const v = amount('gv'); if (!v) { G.ui.toast('Write an amount first.'); break; } if (await this.ask({ do: 'give', id: +x, amt: v }, `You gave ${fmtQAR(v)} to ${this.info?.name}.`)) { C.cb.querySelector('[data-k=gv]').value = ''; this.info = await this.ask({ do: 'see', id: +x }) || this.info; } break; }
        case 'kick': { const why = C.val('why'), n = this.info?.name || ''; G.ui.confirm(`Send ${esc(n)} out?`, 'They can come back.', async () => { G.ui.closeAll(); if (await this.ask({ do: 'kick', id: +x, why }, `${n} was sent out.`)) C.back(); }); break; }
        case 'ban': {
          const n = x || C.val('bn'), why = C.val('why'), d = +y; if (!n) { G.ui.toast('Write the name of the player first.'); break; }
          G.ui.confirm(`Close the account ${esc(n)}?`, d ? `It opens again after ${d === 1 ? 'one day' : d + ' days'}.` : 'It stays closed until you open it again.', async () => { G.ui.closeAll(); if (await this.ask({ do: 'ban', name: n, days: d, why }, q => `The account ${q.name} is closed.`)) { if (x) C.back(); else this.enter('bans'); } }); break;
        }
        case 'mgradd': {
          const n = x || C.val('mn'); if (!n) { G.ui.toast('Write the name of the player first.'); break; }
          G.ui.confirm(`Make ${esc(n)} a manager?`, 'They can send players out, write messages, change time and weather, and go to players. You can switch each right on or off.', async () => { G.ui.closeAll(); const d = await this.ask({ do: 'mgr_add', name: n }, q => `${q.name} is a manager now.`); if (d) { this.took(d); C.open('admin', 'manager:' + d.id); } }); break;
        }
        case 'mgrset': { const m = this.mgrs.find(q => q.id === +x); if (m) this.took(await this.ask({ do: 'mgr_set', id: +x, k: y, on: !m.rights.includes(y) })); break; }
        case 'mgrdel': { const m = this.mgrs.find(q => q.id === +x); if (m) G.ui.confirm(`Remove the manager ${esc(m.name)}?`, 'They lose all rights at once and play on as a normal player.', async () => { G.ui.closeAll(); const d = await this.ask({ do: 'mgr_del', id: +x }, `${m.name} is not a manager any more.`); if (d) { this.took(d); C.back(); } }); break; }
        case 'unban': { const d = await this.ask({ do: 'unban', id: +x }, 'The account is open again.'); if (d) this.bans = d.bans; break; }
        case 'say': { const t = C.val('sy'); if (!t) { G.ui.toast('Write a message first.'); break; } if (await this.ask({ do: 'say', text: t, all: +x }, d => `Your message reached ${d.n} player${d.n === 1 ? '' : 's'}, with you.`)) C.cb.querySelector('[data-k=sy]').value = ''; break; }
      }
    } finally { this.busy = false; }
    this.show();
  }
  freshCars() { for (const r of this.G.state.vehicles) { const v = this.G.cars.live(r.id); if (v) { v.fuel = r.fuel; v.damage = 0; v.fix?.(); v.dry = v.wreck = false; } } }

  // appear somewhere else; the car you drive comes along
  jump(x, z, name, text = `${this.mark} ${name}`) {
    const G = this.G, P = G.player; if (this.going || G.fading || P.state === 'down') return; this.going = true; G.cell.close(); G.ui.closeAll();
    const go = async () => {
      try {
        const rec = P.state === 'drive' && P.vehicle?.recId; if (P.state === 'ride') P.stopRide(); if (P.vehicle) P.exitVehicle(true); P.state = 'foot'; P.flying = false;
        await G.travel(x, z, text); if (rec && G.cars.rec(rec)) await G.callCar(rec, true);
      } finally { this.going = false; }
    };
    if (G.mode === 'inside') G.interiors.exit(go); else go();
  }
  // what the other players notice
  onEvent(m) {
    const G = this.G; if (m.kind === 'pull') { this.jump(m.x, m.z, '', m.mgr ? `🛡 The manager ${m.name} brought you here.` : `👑 The admin ${m.name} brought you here.`); return; }
    if (m.kind === 'mgr') {
      const was = G.net.mgr; G.net.mgr = Array.isArray(m.m) ? m.m : null; if (G.net.admin) return;
      if (!was && G.net.mgr) { G.ui.missionBanner('🛡 You are a manager now', 'The admin chose you. Open the app Game manager in your phone.', true); G.audio.success(); } else G.ui.toast(G.net.mgr ? '🛡 The admin changed your rights as a manager.' : '🛡 You are not a manager any more.', 5);
      G.cell.refresh('home'); G.cell.refresh('admin'); return;
    }
    if (/\s/.test(m.text)) keep(m.text); // written by a person: never translated
    G.ui.missionBanner(m.by ? `📢 Message from the manager ${esc(m.by)}` : '📢 Message from the admin', esc(m.text), true); G.net.chatSys(`📢 ${m.by || 'Admin'}: ${m.text}`); G.audio.chime(0.6);
  }
}
