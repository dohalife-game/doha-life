// Prayer times (Fajr, Dhuhr, Asr, Maghrib, Isha), optional notifications, praying, Ramadan mode (suhoor/iftar)
import { PRAYERS } from './config.js';
import { fmtTime } from './util.js';

export class Prayer {
  constructor(G) { this.G = G; this.lastMin = null; this.praying = null; }
  get S() { return this.G.state; }

  current(min = this.S.time) {
    // the prayer whose time has begun and not yet ended
    let cur = null;
    for (let i = 0; i < PRAYERS.length; i++) {
      const p = PRAYERS[i], end = i < PRAYERS.length - 1 ? PRAYERS[i + 1].t : 24 * 60;
      const realEnd = p.name === 'Fajr' ? 6 * 60 + 5 : p.name === 'Isha' ? 24 * 60 : end;
      if (min >= p.t && min < realEnd) cur = p;
    }
    return cur;
  }
  next(min = this.S.time) {
    for (const p of PRAYERS) if (p.t > min) return p;
    return PRAYERS[0];
  }
  prayedToday(name) { return (this.S.prayed[this.S.day] || []).includes(name); }
  isFastingHours(min = this.S.time) { return min >= PRAYERS[0].t && min < PRAYERS[3].t; }

  update() {
    const S = this.S, m = Math.floor(S.time);
    if (this.lastMin === null) { this.lastMin = m; return; }
    if (m === this.lastMin) return;
    const from = this.lastMin, to = m; this.lastMin = m;
    const crossed = t => (from < to ? (t > from && t <= to) : (t > from || t <= to));
    for (const p of PRAYERS) {
      if (crossed(p.t)) {
        if (S.settings.prayerAlerts) {
          this.G.ui.prayerBanner(p);
          this.G.audio.prayerCall();
        }
        if (S.settings.ramadan && p.name === 'Maghrib') {
          this.G.ui.toast('🌙 It is Maghrib — time for iftar! Break your fast with dates and water. Visit the iftar tent at the Grand Mosque to share iftar.', 8);
        }
      }
    }
    if (S.settings.ramadan) {
      if (crossed(PRAYERS[0].t - 60)) this.G.ui.toast('🌙 Suhoor time — eat before Fajr to begin your fast (open your inventory with I).', 7);
      if (crossed(PRAYERS[0].t)) {
        if (S.suhoorDay === S.day || S.suhoorDay === S.day - 1 || true) { S.fasting = true; this.G.ui.toast('🌙 Fajr has begun — you are now fasting. May Allah accept it.', 6); }
      }
      if (crossed(PRAYERS[3].t) && S.fasting) {
        S.fasting = false; S.fastsCompleted = (S.fastsCompleted || 0) + 1;
        this.G.eco.deed(70, 'Completed a day of fasting', 'fasting');
      }
    } else S.fasting = false;
  }

  // Perform the prayer: inMosque gives the congregation reward
  pray(inMosque, mosqueName) {
    const G = this.G, S = this.S;
    const cur = this.current();
    const P = G.player;
    if (P.state !== 'foot') return;
    if (S.health <= 0) return;
    let label, pts;
    if (cur && !this.prayedToday(cur.name)) {
      label = `${cur.name} prayer${inMosque ? ' in congregation at ' + mosqueName : ''}`;
      pts = inMosque ? 27 : 10;
      (S.prayed[S.day] = S.prayed[S.day] || []).push(cur.name);
    } else {
      label = 'Voluntary (nafl) prayer' + (inMosque ? ' at ' + mosqueName : '');
      pts = 2;
    }
    // simple prayer sequence (qiyam -> ruku -> sujud -> julus -> sujud -> qiyam)
    const seq = ['qiyam', 'qiyam', 'ruku', 'qiyam', 'sujud', 'julus', 'sujud', 'julus'];
    P.state = 'pray'; G.ui.closeAll();
    let k = 0;
    G.ui.toast('🕌 ' + (cur ? `Praying ${cur.name}…` : 'Praying…'), 3);
    const step = () => {
      if (P.state !== 'pray') return;
      if (k >= seq.length) {
        P.state = 'foot'; P.busyMode = 'idle';
        G.eco.deed(pts, label, 'prayer');
        if (G.missions) G.missions.onEvent('prayed');
        S.time += 6;
        return;
      }
      P.busyMode = seq[k++];
      setTimeout(step, 1100);
    };
    step();
  }

  hud() {
    const n = this.next(); const c = this.current();
    return { next: n, cur: c, text: c && !this.prayedToday(c.name) ? `🕌 ${c.name} time now` : `Next: ${n.name} ${fmtTime(n.t)}` };
  }
}
