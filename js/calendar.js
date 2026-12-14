// The real date in Doha: prayer times worked out from the position of the sun, the Islamic date, Ramadan, the Eids,
// Fridays and National Day. Ramadan and Eid dates for the coming years are in data/life.json ("goals.hijri"), because
// the server needs them too. The prayer times of today replace the numbers in config.js (PRAYERS, SUN).
import { PRAYERS, SUN } from './config.js';
import { fmtTime } from './util.js';

const LAT = 25.2854, LNG = 51.531, ZONE = 3, R = Math.PI / 180;
const sin = a => Math.sin(a * R), cos = a => Math.cos(a * R), tan = a => Math.tan(a * R);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HIJRI = ['Muharram', 'Safar', "Rabi' al-Awwal", "Rabi' al-Thani", 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qa'dah", 'Dhu al-Hijjah'];

// Minutes after midnight for a day (days since 1 January 1970). Fajr: sun 18° below the horizon; Asr: shadow as long as the
// object; Isha: 90 minutes after Maghrib, as it is done in Qatar.
export function sunTimes(day) {
  const D = day + 2440587.5 + (12 - ZONE) / 24 - 2451545, g = 357.529 + 0.98560028 * D, q = 280.459 + 0.98564736 * D;
  const L = q + 1.915 * sin(g) + 0.02 * sin(2 * g), e = 23.439 - 0.00000036 * D, dec = Math.asin(sin(e) * sin(L)) / R;
  let eq = q / 15 - Math.atan2(cos(e) * sin(L), cos(L)) / R / 15; eq -= Math.round(eq / 24) * 24;
  const noon = 12 + ZONE - LNG / 15 - eq, arc = alt => Math.acos((sin(alt) - sin(dec) * sin(LAT)) / (cos(dec) * cos(LAT))) / R / 15;
  const asr = Math.atan(1 / (1 + tan(Math.abs(LAT - dec)))) / R, m = h => Math.round(h * 60), set = m(noon + arc(-0.833));
  return { Fajr: m(noon - arc(-18)), rise: m(noon - arc(-0.833)), Dhuhr: m(noon) + 1, Asr: m(noon + arc(asr)), Maghrib: set, Isha: set + 90 };
}

export class Calendar {
  constructor(G) {
    this.G = G; this.shift = 0; this.last = null;
    try { this.f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' }); if (this.f.resolvedOptions().calendar !== 'islamic-umalqura') this.f = null; } catch (e) { this.f = null; }
    this.check(); setInterval(() => this.check(), 15000);
  }
  now() { return Date.now() + 108e5 + this.shift * 864e5; } // the clock of Doha
  get day() { return Math.floor(this.now() / 864e5); }
  get week() { return Math.floor((this.day + 4) / 7); } // weeks start on Sunday
  // the server knows the right day, also when the clock of this device is wrong
  sync(day) { if (Number.isInteger(day) && day !== this.day) { this.shift += day - this.day; this.check(); } }

  check() {
    const d = this.day; if (d === this.last) return; const first = this.last === null; this.last = d;
    const t = this.times = sunTimes(d); for (const p of PRAYERS) p.t = t[p.name]; SUN.rise = t.rise; SUN.set = t.Maghrib;
    const u = new Date(d * 864e5), H = this.G.life.goals, w = (d + 4) % 7; this.friday = w === 5;
    this.date = `${DAYS[w]}, ${u.getUTCDate()} ${MONTHS[u.getUTCMonth()]} ${u.getUTCFullYear()}`; this.hijri = this.islamic(d);
    this.real = false; this.eid = null; this.ramDay = 0; this.nextRam = null; this.nextEid = null;
    for (const [a, b, c] of Object.values(H.hijri)) {
      if (d >= a && d < b) { this.real = true; this.ramDay = d - a + 1; } if (d >= b && d < b + 3) this.eid = 'al-Fitr'; if (d >= c && d < c + 4) this.eid = 'al-Adha';
      if (a > d && !this.nextRam) this.nextRam = a; for (const e of [b, c]) if (e > d && !this.nextEid) this.nextEid = e;
    }
    this.national = u.getUTCMonth() + 1 === H.national[0] && u.getUTCDate() === H.national[1];
    if (!first) { this.G.ui?.toast('📅 ' + this.date + (this.hijri ? ' · ' + this.hijri : ''), 6); this.G.fest?.sync(); }
  }
  islamic(d) { if (!this.f) return ''; const o = {}; for (const p of this.f.formatToParts(new Date(d * 864e5))) o[p.type] = p.value; return `${o.day} ${HIJRI[o.month - 1]} ${parseInt(o.year)}`; }
  short(d) { const u = new Date(d * 864e5); return `${u.getUTCDate()} ${MONTHS[u.getUTCMonth()]} ${u.getUTCFullYear()}`; }

  // Ramadan by the calendar, or practised at another time (a choice of the player)
  get ramadan() { return this.real || !!this.G.state.settings.ramadan; }
  season(k) { return k === 'eid' ? !!this.eid : k === 'national' ? this.national : true; } // when a mission is open
  when(k) { return k === 'eid' ? `Opens on Eid, about ${this.short(this.nextEid)}` : 'Opens on National Day, 18 December'; }
  get greeting() { return this.eid ? 'Eid Mubarak!' : this.national ? 'Happy National Day!' : this.real ? 'Ramadan Mubarak!' : ''; }
  left(k) { const n = this.now(), end = k === 'week' ? ((this.week + 1) * 7 - 4) * 864e5 : (this.day + 1) * 864e5, m = Math.ceil((end - n) / 6e4); return m < 60 ? m + ' min' : m < 2880 ? `${Math.floor(m / 60)} h ${m % 60} min` : Math.ceil(m / 1440) + ' days'; }

  // what is special today, for the prayer app
  card() {
    const G = this.G, S = G.state, b = (d, l) => `<button class="btn sm" data-do="${d}">${l}</button>`, F = G.fest, out = [];
    if (this.eid) out.push(`<h3>🎉 Eid ${this.eid}</h3><p>Eid Mubarak! The Eid prayer is in every mosque from ${fmtTime(SUN.rise + 15)} until Dhuhr.</p>`);
    if (this.friday) out.push("<h3>🕌 Friday</h3><p>Today the midday prayer at the mosque is Jumu'ah.</p>");
    if (this.ramadan) {
      out.push(`<h3>🌙 ${this.real ? `Day ${this.ramDay} of Ramadan` : 'You are practising Ramadan'}</h3><p>Fast from Fajr (${fmtTime(PRAYERS[0].t)}) until Maghrib (${fmtTime(PRAYERS[3].t)}). Eat suhoor before Fajr, break the fast with dates at sunset and pray Taraweeh at a mosque after Isha.</p><div class="btns">${F ? b(`wp|${F.tentAt.x}|${F.tentAt.z}|Iftar tent`, '🧭 Iftar tent') + b(`wp|${F.gunAt.x}|${F.gunAt.z}|Iftar cannon`, '🧭 Iftar cannon') : ''}${S.fasting ? b('fast', 'I cannot fast today (ill or travelling)') : ''}</div>`);
    }
    if (!this.real) out.push(`<h3>🌙 Next Ramadan</h3><p>About ${this.short(this.nextRam)}, in ${this.nextRam - this.day} days. The exact day depends on the new moon. The game changes by itself on that day.</p><label class="set"><input type="checkbox" data-set="ramadan" ${S.settings.ramadan ? 'checked' : ''}> Practise Ramadan now</label>`);
    return out.map(h => `<div class="card">${h}</div>`).join('');
  }
}
