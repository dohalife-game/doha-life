// Prayer times (Fajr, Dhuhr, Asr, Maghrib, Isha), optional notifications, praying, Ramadan mode (suhoor/iftar)
import { PRAYERS, SUN } from './config.js';
import { fmtTime } from './util.js';

export const QIBLA = Math.atan2(Math.sin(253.6 * Math.PI / 180), -Math.cos(253.6 * Math.PI / 180)); // direction of Makkah from Doha
// one rak'ah with the closing greeting: [posture, seconds]
export const RAKAH = [['takbir', 1.3], ['qiyam', 2.4], ['ruku', 1.9], ['itidal', 1.3], ['sujud', 2.1], ['julus', 1.5], ['sujud', 2.1], ['julus', 2], ['salamR', 1.4], ['salamL', 1.4], ['julus', 0.8]];

export class Prayer {
  constructor(G) { this.G = G; this.lastMin = null; this.praying = null; }
  get S() { return this.G.state; }

  current(min = this.S.time) {
    // the prayer whose time has begun and not yet ended
    let cur = null;
    for (let i = 0; i < PRAYERS.length; i++) {
      const p = PRAYERS[i], end = i < PRAYERS.length - 1 ? PRAYERS[i + 1].t : 24 * 60;
      const realEnd = p.name === 'Fajr' ? SUN.rise : p.name === 'Isha' ? 24 * 60 : end;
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
        if (this.G.cal.ramadan && p.name === 'Maghrib') {
          this.G.ui.toast('🌙 It is Maghrib — time for iftar! Break your fast with dates and water, or eat with everybody at the iftar tent of the Grand Mosque.', 8); this.G.fest?.cannon();
        }
      }
    }
    if (this.G.cal.ramadan) {
      if (crossed(PRAYERS[0].t - 60)) { this.G.ui.toast('🥁 The musaharati drums for suhoor — eat before Fajr to begin your fast (open your inventory with I).', 7); this.G.audio.drumbeat(); }
      if (crossed(PRAYERS[0].t)) { S.fasting = true; this.G.ui.toast('🌙 Fajr has begun — you are now fasting. May Allah accept it. If you are ill or travelling, you can stop in the Prayer times app.', 7); }
      if (crossed(PRAYERS[3].t) && S.fasting) {
        S.fasting = false; S.fastsCompleted = (S.fastsCompleted || 0) + 1;
        this.G.eco.deed(70, 'Completed a day of fasting', 'fasting');
      }
    } else S.fasting = false;
  }

  // Perform the prayer: inMosque gives the congregation reward
  pray(inMosque, mosqueName, yaw) {
    const G = this.G, S = this.S;
    const cur = this.current();
    const P = G.player;
    if (P.state !== 'foot') return;
    if (S.health <= 0) return;
    if (G.mode !== 'inside' && G.world.isRoad(P.pos.x, P.pos.z)) { G.ui.toast('🕌 You are on the road. Step to a safe place first, then pray.', 4); return; }
    let label, pts, name = cur?.name; const t = S.time, there = ' in congregation at ' + mosqueName;
    if (inMosque && G.cal.eid && t >= SUN.rise + 15 && t < PRAYERS[1].t && !this.prayedToday('Eid')) { name = 'Eid'; label = 'Eid prayer' + there; pts = 27; }
    else if (inMosque && G.cal.ramadan && name === 'Isha' && this.prayedToday('Isha') && !this.prayedToday('Taraweeh')) { name = 'Taraweeh'; label = 'Taraweeh prayer' + there; pts = 20; }
    else if (cur && !this.prayedToday(cur.name)) {
      label = `${inMosque && G.cal.friday && name === 'Dhuhr' ? "Jumu'ah" : cur.name} prayer${inMosque ? there : ''}`;
      pts = inMosque ? 27 : 10;
    } else {
      name = null; label = 'Voluntary (nafl) prayer' + (inMosque ? ' at ' + mosqueName : '');
      pts = 2;
    }
    P.state = 'pray'; G.ui.closeAll(); P.vel.set(0, 0, 0); P.speedH = 0;
    P.prayYaw = yaw ?? (inMosque ? Math.PI : QIBLA); P.prayPos = this.roomFor(P, P.prayYaw);
    let k = 0;
    G.ui.toast('🕌 ' + (name ? `Praying ${label.split(' prayer')[0]}…` : 'Praying…'), 3); const place = G.mode === 'inside' ? G.interiors.poi?.id : null;
    const step = () => {
      if (P.state !== 'pray') return; // interrupted: nothing is counted
      if (k >= RAKAH.length) {
        P.state = 'foot'; P.busyMode = 'idle';
        if (name) (S.prayed[S.day] = S.prayed[S.day] || []).push(name);
        G.eco.deed(pts, label, 'prayer');
        if (G.missions) G.missions.onEvent('prayed', { name, place: inMosque ? place : null });
        if (name === 'Isha' && inMosque && G.cal.ramadan) G.ui.toast('🌙 Taraweeh is next. Choose “Pray” again to join it.', 6);
        S.time += 6;
        return;
      }
      const [mode, sec] = RAKAH[k++]; P.busyMode = mode; setTimeout(step, sec * 1000);
    };
    step();
  }
  // a place where the forehead does not go into a wall: checks the floor in front and behind, and steps aside if needed
  roomFor(P, yaw) {
    const col = P.colliders(), p = { x: P.pos.x, z: P.pos.z }, sx = Math.sin(yaw), sz = Math.cos(yaw), t = { x: 0, z: 0 };
    for (let n = 0; n < 4; n++) for (const [d, r] of [[0.85, 0.3], [0.4, 0.3], [-0.45, 0.2], [0, 0.32]]) { t.x = p.x + sx * d; t.z = p.z + sz * d; const x = t.x, z = t.z; col.resolve(t, r, P.pos.y, 1); p.x += t.x - x; p.z += t.z - z; }
    if (Math.hypot(p.x - P.pos.x, p.z - P.pos.z) > 1.8 || (this.G.mode !== 'inside' && !this.G.world.isLand(p.x, p.z))) { p.x = P.pos.x; p.z = P.pos.z; }
    return p;
  }

  hud() {
    const n = this.next(); const c = this.current();
    return { next: n, cur: c, text: c && !this.prayedToday(c.name) ? `🕌 ${c.name} time now` : `Next: ${n.name} ${fmtTime(n.t)}` };
  }
}
