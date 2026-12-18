// The hospital: reception with a queue screen and a waiting area, an emergency department, a pharmacy, a ward with
// patients, clinics with their own doctors, a laboratory, an X-ray room and a prayer room (the clinic in Al Wakra is
// smaller). Appointments work like in a real hospital: book a clinic, a day, a time and a doctor at reception; on the
// day check in (from an hour before, at most 15 minutes late) and pay; wait for your number on the screen; see the
// doctor, who may send you for a blood test or an X-ray first; then take the prescription to the pharmacy.
import * as THREE from 'three';
import { Character, randomLook } from './character.js';
import { fmtQAR, mulberry32 } from './util.js';

const PI = Math.PI;
const hhmm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const hash = (...a) => { let h = 2166136261; for (const v of a) { h ^= v | 0; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const OPEN = [[420, 780], [960, 1260]]; // clinics: 07:00–13:00 and 16:00–21:00

// clinics, their doctors (fictional people) and what patients come for
export const CLINICS = {
  gp: { icon: '🩺', en: 'Family medicine', ar: 'طب الأسرة', q: 'A', fee: 50, step: 15, docs: [['Dr. Khalid Al-Marri', 0], ['Dr. Sara Haddad', 1]], why: ['Fever and a cold', 'A cough that does not stop', 'Stomach ache', 'Headache', 'A general check-up'] },
  kids: { icon: '🧸', en: 'Children’s clinic', ar: 'عيادة الأطفال', q: 'B', fee: 50, step: 20, docs: [['Dr. Mariam Al-Sada', 1]], why: ['Vaccination for a child', 'A child with a fever', 'Growth check-up'] },
  dental: { icon: '🦷', en: 'Dental clinic', ar: 'عيادة الأسنان', q: 'C', fee: 80, step: 30, docs: [['Dr. Omar Nasser', 0]], why: ['Toothache', 'Cleaning and polishing', 'Dental check-up'] },
  eye: { icon: '👁', en: 'Eye clinic', ar: 'عيادة العيون', q: 'D', fee: 70, step: 20, docs: [['Dr. Aisha Rahman', 1]], why: ['Blurry vision', 'Eye test for glasses', 'Red, itchy eyes'] },
  bones: { icon: '🦴', en: 'Bones and joints', ar: 'العظام والمفاصل', q: 'E', fee: 80, step: 20, docs: [['Dr. Yousef Al-Hajri', 0]], why: ['Back pain', 'Knee pain', 'A sports injury'] },
};
const ROOMS = { lab: ['🧪', 'Laboratory', 'المختبر'], xray: ['☢', 'X-ray', 'الأشعة'], pray: ['🕌', 'Prayer room', 'المصلى'] };
const CASES = {
  'Fever and a cold': { exam: 'The doctor takes your temperature (38.1 °C), listens to your chest and looks at your throat.', dx: 'It is a common cold. A virus causes it, so antibiotics will not help.', adv: 'Rest, drink plenty of water and take paracetamol for the fever. Come back if it lasts more than a week.', rx: ['Paracetamol 500 mg'], price: 12 },
  'A cough that does not stop': { exam: 'The doctor listens to your chest and asks how long you have been coughing.', test: 'xray', dx: 'Your chest X-ray is clear, Alhamdulillah. The airways are irritated after a cold.', adv: 'Drink warm water with honey, keep away from smoke and take the cough syrup at night.', rx: ['Cough syrup'], price: 18, follow: 7 },
  'Stomach ache': { exam: 'The doctor presses gently on your stomach and asks what you ate.', test: 'lab', dx: 'Your blood test is normal. It is a mild stomach infection.', adv: 'Eat light food, drink oral rehydration salts and wash your hands well before meals.', rx: ['Oral rehydration salts', 'Antacid tablets'], price: 20 },
  'Headache': { exam: 'The doctor measures your blood pressure (118/76) and checks your eyes with a small light.', dx: 'Your blood pressure is normal. The headache comes from too little water and too much screen time.', adv: 'Drink two litres of water a day, take breaks from screens and sleep well.', rx: ['Paracetamol 500 mg'], price: 12 },
  'A general check-up': { exam: 'The doctor measures your weight, height and blood pressure.', test: 'lab', dx: 'Your blood sugar, cholesterol and blood count are all normal, Alhamdulillah.', adv: 'Keep walking thirty minutes a day and eat fruit and vegetables. See you for a check-up next year.' },
  'Vaccination for a child': { exam: 'The nurse checks the vaccination card and the doctor gives the vaccine in the arm.', dx: 'The vaccine is done. A small fever tomorrow is normal.', adv: 'Give the paracetamol syrup if the fever comes, and bring the card to the next vaccination.', rx: ['Children’s paracetamol syrup'], price: 10, follow: 30 },
  'A child with a fever': { exam: 'The doctor takes the temperature (38.4 °C) and looks into the ears with a small light.', dx: 'It is an ear infection.', adv: 'Give the antibiotic syrup for seven days, even when the child feels better.', rx: ['Antibiotic syrup'], price: 25, follow: 7 },
  'Growth check-up': { exam: 'The nurse measures height and weight, and the doctor marks them on the growth chart.', dx: 'The child is growing well, Masha\'Allah.', adv: 'A balanced diet, enough sleep and active play every day.' },
  'Toothache': { exam: 'The dentist looks at your teeth and takes a small X-ray of the painful tooth.', dx: 'There is a cavity in one tooth. The dentist cleans it and puts in a filling today.', adv: 'Brush twice a day, use dental floss and eat fewer sweets.', rx: ['Pain relief tablets'], price: 12 },
  'Cleaning and polishing': { exam: 'The dentist removes the hard plaque and polishes your teeth.', dx: 'Your teeth are clean and healthy.', adv: 'Come back for a check-up every six months.' },
  'Dental check-up': { exam: 'The dentist checks every tooth and your gums.', dx: 'Your teeth are healthy, Masha\'Allah.', adv: 'Brush twice a day and come back in six months.' },
  'Blurry vision': { exam: 'You read the letters on the chart, and the doctor checks your eyes with a bright light.', dx: 'You are a little short-sighted.', adv: 'Glasses will help. Take this glasses prescription to an optician.' },
  'Eye test for glasses': { exam: 'You read the chart line by line while the doctor changes the lenses.', dx: 'You need slightly stronger lenses.', adv: 'Take this glasses prescription to an optician.' },
  'Red, itchy eyes': { exam: 'The doctor looks at your eyes with a bright light.', dx: 'It is an allergy, probably from dust.', adv: 'Do not rub your eyes, and use the eye drops twice a day.', rx: ['Allergy eye drops'], price: 22 },
  'Back pain': { exam: 'The doctor asks you to bend and checks the muscles of your back.', test: 'xray', dx: 'The X-ray of your back is normal. A muscle is strained from lifting.', adv: 'Walk gently, use a warm compress and lift with your knees, not your back.', rx: ['Anti-inflammatory gel'], price: 20, follow: 14 },
  'Knee pain': { exam: 'The doctor moves your knee carefully and checks for swelling.', test: 'xray', dx: 'The X-ray shows no broken bone. The knee is sprained.', adv: 'Rest it, put ice on it and keep it raised for two days.', rx: ['Knee support', 'Anti-inflammatory gel'], price: 45, follow: 14 },
  'A sports injury': { exam: 'The doctor checks your ankle and how you walk.', test: 'xray', dx: 'No broken bone, Alhamdulillah. It is a sprained ankle.', adv: 'Rest, ice, a firm bandage, and keep the foot up.', rx: ['Elastic bandage', 'Pain relief tablets'], price: 25, follow: 7 },
};
const STATUS = { booked: 'Booked', in: 'Checked in, waiting for your number', called: 'Called: go to the room', test: 'Go for the test first', back: 'Waiting for the results', done: 'Done', missed: 'Missed' };
const ACTIVE = ['booked', 'in', 'called', 'test', 'back'];

function mats(I) {
  const M = I.mats, std = o => new THREE.MeshStandardMaterial(o);
  M.hwall ||= std({ color: 0xf3f6f5, roughness: 0.9 }); M.hdado ||= std({ color: 0x86c5bb, roughness: 0.7 }); M.hvinyl ||= std({ color: 0xdde5e8, roughness: 0.45 }); M.hlobby ||= std({ color: 0xeef0ee, roughness: 0.2 });
  M.hbed ||= std({ color: 0xf6f8f9, roughness: 0.6 }); M.hsheet ||= std({ color: 0xcfe3f2, roughness: 0.9 }); M.hcurtain ||= std({ color: 0x8fc0dc, roughness: 0.9, side: THREE.DoubleSide });
  M.hred ||= std({ color: 0xc8202a, roughness: 0.5 }); M.hgreen ||= std({ color: 0x15955a, roughness: 0.5, emissive: 0x0b5a33, emissiveIntensity: 0.5 }); M.hyellow ||= std({ color: 0xf2c230, roughness: 0.5 });
  M.hwin ||= std({ color: 0x9cc8e0, roughness: 0.05, metalness: 0.3, emissive: 0x6a95ad, emissiveIntensity: 0.6 }); M.hrail ||= std({ color: 0xc9d2d6, metalness: 0.6, roughness: 0.3 });
  M.hseat ||= std({ color: 0x2f7fa8, roughness: 0.6 }); M.hkids ||= std({ color: 0xffb84d, roughness: 0.8 }); M.hkids2 ||= std({ color: 0x4db6ff, roughness: 0.8 }); M.hmat ||= std({ color: 0x2f6f5a, roughness: 1 });
}
// a texture drawn on a canvas, kept for the next visit
function canvasMat(I, key, w, h, draw, glow = 0.45) {
  const M = I.mats; if (M[key]) return key; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; M[key] = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow, roughness: 0.6 }); return key;
}
const fit = (x, s, px, max, weight = 700, fam = '"Segoe UI", Tahoma, Arial') => { let p = px; do { x.font = `${weight} ${p}px ${fam}`; p -= 2; } while (x.measureText(s).width > max && p > 10); };

export class Hospital {
  constructor(G) { this.G = G; this.here = null; this.calls = []; this.t = 0; this.qT = 0; this.ring = null; this.tex = null; this.doors = {}; }
  get S() { return this.G.state; }
  list() { return this.S.appts ||= []; }
  big(poi) { return (poi.w || 0) >= 50; }
  size(poi) { return this.big(poi) ? [64, 36, 4.2] : [40, 30, 4.2]; }
  kinds(poi) { return this.big(poi) ? ['gp', 'kids', 'dental', 'eye', 'bones', 'lab', 'xray', 'pray'] : ['gp', 'kids', 'dental', 'lab', 'pray']; }
  room(poi, k) { return this.kinds(poi).indexOf(k) + 1; }
  clear() { this.here = null; this.ring = null; this.doors = {}; this.screenMat = null; }
  abs(a) { return a.day * 1440 + a.t; }
  now() { return this.S.day * 1440 + this.S.time; }
  dayName(day) { const d = day - this.S.day; return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : d < 0 ? `${-d} days ago` : `In ${d} days`; }

  // ---------------------------------------------------------------- the building
  build(I, poi, c) {
    const { A, w, d, h } = c, G = this.G, col = I.col, g = I.group, rng = mulberry32(Math.round(poi.x * 3 + poi.z * 7)), big = this.big(poi); mats(I);
    this.here = poi; this.calls = []; this.ring = null; this.qT = 0;
    const W2 = w / 2, D2 = d / 2, zr = big ? -6 : -5, zc = zr + 4, L = big ? 14 : 8, R = L, zm = big ? 8 : null, kinds = this.kinds(poi), zd = zc + (big ? 4.5 : 4.5), seats = [], desks = [];
    const box = (k, x0, y0, z0, x1, y1, z1) => A(k).box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
    const panel = (key, x, y, z, sw, sh, face) => { const nx = Math.sin(face), nz = Math.cos(face), tx = Math.cos(face), tz = -Math.sin(face), q = (a, b) => [x + tx * a * sw / 2 + nx * 0.03, y + b * sh / 2, z + tz * a * sw / 2 + nz * 0.03]; A(key).quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [0, 0], [1, 0], [1, 1], [0, 1]); };
    const person = (look, x, z, yaw, mode = 'move', y = 0) => { const ch = new Character(look); ch.root.position.set(x, y, z); ch.root.rotation.y = yaw; for (let k = 0; k < 40; k++) ch.update(0.1, { mode, speed: 0 }); g.add(ch.root); I.staff.push(ch); return ch; };
    const dress = (female, top, cloth, pants) => { const l = randomLook(rng, 'casual'); Object.assign(l, { female, top, cloth, bottom: 'trousers', pants, shoes: 'dress', shoeCol: '#1c1c1c', bag: 'none', age: 'adult' }); if (female) Object.assign(l, { head: 'hijab', hair: 'bun', beardSt: 'none', stache: 'none' }); else Object.assign(l, { head: 'none', hair: rng() < 0.5 ? 'short' : 'side' }); return l; };
    const doctorLook = female => { const l = dress(female, 'jacket', '#f6f8f9', female ? '#2c2f3a' : '#2e3640'); l.glasses = rng() < 0.4 ? 'clear' : 'none'; return l; };
    const nurseLook = female => dress(female, 'shirt', '#5fb3b3', '#5fb3b3');
    // floors over the base tiles: the lobby shines, rooms have soft vinyl, the prayer room a carpet
    const e = 0.015; A('hwall').quad([-W2, h - 0.02, -D2], [W2, h - 0.02, -D2], [W2, h - 0.02, D2], [-W2, h - 0.02, D2]); // a white ceiling, white outer walls with the mint band, and more light
    A('hwall').quad([-W2, 0, -D2 + e], [W2, 0, -D2 + e], [W2, h, -D2 + e], [-W2, h, -D2 + e]); A('hwall').quad([W2, 0, D2 - e], [-W2, 0, D2 - e], [-W2, h, D2 - e], [W2, h, D2 - e]);
    A('hwall').quad([-W2 + e, 0, D2], [-W2 + e, 0, -D2], [-W2 + e, h, -D2], [-W2 + e, h, D2]); A('hwall').quad([W2 - e, 0, -D2], [W2 - e, 0, D2], [W2 - e, h, D2], [W2 - e, h, -D2]);
    box('hdado', -W2, 0, -D2, W2, 1.1, -D2 + 0.03); box('hdado', -W2, 0, D2 - 0.03, W2, 1.1, D2); box('hdado', -W2, 0, -D2, -W2 + 0.03, 1.1, D2); box('hdado', W2 - 0.03, 0, -D2, W2, 1.1, D2);
    g.add(new THREE.HemisphereLight(0xffffff, 0xb8c2c6, 0.75));
    A('hlobby').flat(-L, zc, L, D2, 0.004, 1); A('hvinyl').flat(-W2, zr, W2, zc, 0.004, 1); A('hvinyl').flat(-W2, zc, -L, D2, 0.004, 1); if (big) A('hvinyl').flat(R, zc, W2, zm, 0.004, 1);
    // walls: a mint lower part, white above, door openings with a lintel
    const seg = (ax, az, bx, bz) => { if (Math.abs(bx - ax) + Math.abs(bz - az) < 0.05) return; if (az === bz) { box('hdado', ax, 0, az - 0.12, bx, 1.1, az + 0.12); box('hwall', ax, 1.1, az - 0.1, bx, h, az + 0.1); col.box(ax, az - 0.1, bx, az + 0.1, 10); } else { box('hdado', ax - 0.12, 0, az, ax + 0.12, 1.1, bz); box('hwall', ax - 0.1, 1.1, az, ax + 0.1, h, bz); col.box(ax - 0.1, az, ax + 0.1, bz, 10); } };
    const wall = (ax, az, bx, bz, gaps = [], gw = 1.5) => { const alongX = az === bz, b = alongX ? bx : bz, cuts = gaps.map(q => Array.isArray(q) ? q : [q - gw / 2, q + gw / 2]).sort((p, q) => p[0] - q[0]); let s = alongX ? ax : az;
      for (const [g0, g1] of cuts) { if (alongX) { seg(s, az, g0, az); box('hwall', g0, 2.4, az - 0.1, g1, h, az + 0.1); } else { seg(ax, s, ax, g0); box('hwall', ax - 0.1, 2.4, g0, ax + 0.1, h, g1); } s = g1; }
      if (alongX) seg(s, az, b, az); else seg(ax, s, ax, b); };
    const n = kinds.length, cx = k => -W2 + 4 + 8 * k;
    wall(-W2, zr, W2, zr, kinds.map((_, k) => cx(k))); for (let k = 1; k < n; k++) wall(-W2 + 8 * k, -D2, -W2 + 8 * k, zr);
    wall(-W2, zc, -L, zc, [(-W2 - L) / 2]); wall(R, zc, W2, zc, big ? [] : [(R + W2) / 2]);
    const erOpen = zc + (D2 - zc) * 0.55; wall(-L, zc, -L, D2, [[erOpen - 1.4, erOpen + 1.4]]);
    if (big) { wall(R, zc, R, zm, [zm - 2.2]); wall(R, zm, W2, zm); wall(R, zm, R, D2, [[zm + 1.5, D2 - 1.5]]); } else wall(R, zc, R, D2, [[zc + 3, D2 - 1.5]]);
    // handrails along the corridor
    for (let k = 0; k < n; k++) { const x0 = -W2 + 8 * k; box('hrail', x0 + 0.3, 0.88, zr + 0.13, cx(k) - 1, 0.93, zr + 0.18); box('hrail', cx(k) + 1, 0.88, zr + 0.13, x0 + 7.7, 0.93, zr + 0.18); }
    // windows to the street in the lobby
    for (const s of [-1, 1]) { box('hwin', s * 2.2, 0.9, D2 - 0.06, s * (L - 1), 2.8, D2 - 0.03); box('dark', s * 2.2, 2.8, D2 - 0.1, s * (L - 1), 2.9, D2 - 0.02); }

    // -------- reception, queue screen, waiting area
    const dl = big ? 7 : 5; box('wood', -dl / 2, 0, zd - 0.4, dl / 2, 1.05, zd + 0.4); box('white', -dl / 2 - 0.05, 1.05, zd - 0.45, dl / 2 + 0.05, 1.1, zd + 0.45); col.box(-dl / 2, zd - 0.4, dl / 2, zd + 0.4, 1.2);
    for (const x of big ? [-2.2, 0, 2.2] : [-1.2, 1.2]) { box('screen', x - 0.3, 1.12, zd - 0.25, x + 0.3, 1.5, zd - 0.22); desks.push({ x, z: zd + 0.95, yaw: PI, who: null }); }
    panel(canvasMat(I, 'hp:reception', 1024, 160, (x, W, H) => { x.fillStyle = '#0f5c7a'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, 'Reception · الاستقبال', 92, 960); x.fillText('Reception · الاستقبال', W / 2, H / 2 + 4); }), 0, 0.6, zd + 0.4, Math.min(dl - 0.4, 4.4), 0.7, 0);
    person(nurseLook(true), big ? -2.2 : -1.2, zd - 0.95, 0); person(Object.assign(randomLook(rng, 'thobe'), { age: 'adult' }), big ? 2.2 : 1.2, zd - 0.95, 0);
    I.spot(0, zd + 1.3, 2.2, () => this.receptionLabel(), () => this.reception());
    // the queue screen hangs above the desk
    const sk = 'hq:' + poi.id; this.screenMat = I.mats[sk] ||= (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 576; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.8, roughness: 0.4 }); })();
    box('dark', -1.95, 2.45, zd - 1.5, 1.95, 3.65, zd - 1.42); panel(sk, 0, 3.05, zd - 1.42, 3.8, 1.14, 0); for (const s of [-1.4, 1.4]) box('hrail', s - 0.02, 3.65, zd - 1.48, s + 0.02, h, zd - 1.44);
    this.drawScreen();
    // rows of seats, facing the screen; people reach them from the aisles
    const rows = []; for (let z = zd + 3.4; z <= D2 - 4; z += 2) rows.push(z); const bx = big ? 8 : 5.2;
    for (const z of rows) for (const s of [-1, 1]) { const xs = []; for (let x = 1.9; x <= bx; x += 0.64) xs.push(s * x); const x0 = Math.min(...xs) - 0.32, x1 = Math.max(...xs) + 0.32; box('metal', x0, 0.22, z - 0.03, x1, 0.27, z + 0.03); col.box(x0, z - 0.28, x1, z + 0.3, 1);
      for (const x of xs) { box('hseat', x - 0.26, 0.42, z - 0.24, x + 0.26, 0.48, z + 0.22); box('hseat', x - 0.26, 0.48, z + 0.18, x + 0.26, 0.92, z + 0.24); box('metal', x - 0.02, 0.25, z - 0.02, x + 0.02, 0.42, z + 0.02); seats.push({ x, z, yaw: PI, p: [x, z - 0.75], ax: Math.abs(x) < (1.9 + bx) / 2 ? 0 : s * (bx + 0.9), t: null, wait: true, who: null }); } }
    // a self check-in machine, water, plants and a map of the hospital
    { const kx = L - 0.45, kz = zd + 0.2; box('white', kx - 0.25, 0, kz - 0.3, kx + 0.25, 1.2, kz + 0.3); box('screen', kx - 0.28, 1.0, kz - 0.24, kx - 0.25, 1.5, kz + 0.24); col.box(kx - 0.25, kz - 0.3, kx + 0.25, kz + 0.3, 1.5); I.spot(kx - 0.9, kz, 1.1, 'Self check-in', () => this.checkIn()); }
    box('white', -L + 0.4, 0, D2 - 2.4, -L + 1.0, 1.1, D2 - 1.8); A('glass').place(new THREE.CylinderGeometry(0.15, 0.15, 0.45, 12), -L + 0.7, 1.32, D2 - 2.1); col.box(-L + 0.4, D2 - 2.4, -L + 1.0, D2 - 1.8, 1.4);
    for (const [x, z] of [[-L + 0.8, zc + 0.8], [L - 0.8, D2 - 0.8], [-L + 0.8, D2 - 0.8], [L - 0.8, zc + 0.8]]) c.plant(x, z);
    const dir = [...kinds.map((k, i) => [`${i + 1}`, CLINICS[k] ? CLINICS[k].en : ROOMS[k][1], CLINICS[k] ? CLINICS[k].ar : ROOMS[k][2]]), ['', 'Emergency', 'الطوارئ'], ['', 'Pharmacy', 'الصيدلية'], ...(big ? [['', 'Ward', 'الأجنحة']] : [])];
    panel(canvasMat(I, 'hp:dir' + n, 768, 72 + dir.length * 56, (x, W, H) => { x.fillStyle = '#123f57'; x.fillRect(0, 0, W, H); x.fillStyle = '#7fd6c8'; x.fillRect(0, 0, W, 60); x.fillStyle = '#06303f'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.font = '700 36px "Segoe UI", Tahoma'; x.fillText('Hospital guide · دليل المستشفى', W / 2, 32);
      dir.forEach(([no, en, ar], i) => { const y = 96 + i * 56; x.fillStyle = '#ffd35a'; x.textAlign = 'left'; x.font = '700 34px "Segoe UI"'; x.fillText(no, 24, y); x.fillStyle = '#fff'; x.font = '600 32px "Segoe UI"'; x.fillText(en, 80, y); x.textAlign = 'right'; x.fillText(ar, W - 24, y); }); }, 0.5), -L + 0.12, 2.0, zc + 3.5, 2.0, 2.0 * (72 + dir.length * 56) / 768, PI / 2);

    // -------- emergency department
    { const x0 = -W2, x1 = -L; panel(canvasMat(I, 'hp:er', 1024, 200, (x, W, H) => { x.fillStyle = '#c8202a'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, 'EMERGENCY · الطوارئ', 120, 980, 800); x.fillText('EMERGENCY · الطوارئ', W / 2, H / 2 + 6); }, 0.9), -L + 0.12, 3.0, erOpen, 3.2, 0.62, PI / 2);
      let k = 0; for (let z = zc + 2; z < D2 - 2; z += 3.2, k++) { this.bed(A, col, x0 + 1.25, z, true); box('hcurtain', x0, 0.35, z + 1.55, x0 + 2.9, 2.25, z + 1.58); box('hrail', x0, 2.3, z + 1.5, x0 + 2.9, 2.34, z + 1.62); box('dark', x0 + 0.15, 0.9, z - 0.75, x0 + 0.45, 1.4, z - 0.45); box('screen', x0 + 0.18, 1.45, z - 0.72, x0 + 0.42, 1.65, z - 0.48);
        if (k === 1 || k === 3) { person(randomLook(rng), x0 + 1.35, z, PI / 2, 'bed', 0.47); box('hsheet', x0 + 1.4, 0.5, z - 0.44, x0 + 2.26, 0.7, z + 0.44); } }
      const tz = Math.min(erOpen + 3.4, D2 - 2); box('wood', x1 - 3.4, 0, tz - 1.2, x1 - 2.6, 1.05, tz + 1.2); box('white', x1 - 3.45, 1.05, tz - 1.25, x1 - 2.55, 1.1, tz + 1.25); col.box(x1 - 3.4, tz - 1.2, x1 - 2.6, tz + 1.2, 1.2); box('screen', x1 - 3.3, 1.12, tz - 0.3, x1 - 3.27, 1.45, tz + 0.3);
      person(nurseLook(true), x1 - 3.9, tz, PI / 2); person(nurseLook(false), x0 + 3.4, zc + 5.2 + 3.2, -PI / 2);
      I.spot(x1 - 2.0, tz, 1.6, 'Emergency: see the triage nurse', () => this.triage()); }

    // -------- pharmacy (and the ward in the big hospital)
    { const pz0 = big ? zm : zc, cxp = R + 4, pm = pz0 / 2 + D2 / 2, za = Math.max(pz0 + 2, pm - 3), zb = Math.min(D2 - 2, pm + 3); box('wood', cxp - 0.4, 0, za, cxp + 0.4, 1.05, zb); box('white', cxp - 0.45, 1.05, za - 0.05, cxp + 0.45, 1.1, zb + 0.05); box('glass', cxp - 0.03, 1.1, za, cxp + 0.03, 1.9, zb); col.box(cxp - 0.4, za, cxp + 0.4, zb, 1.2);
      for (let lv = 0; lv < 5; lv++) { box('white', W2 - 0.55, 0.3 + lv * 0.45, za - 1, W2 - 0.05, 0.33 + lv * 0.45, zb + 1); for (let z = za - 0.85; z < zb + 0.9; z += 0.22) A('prod' + (Math.floor(z * 7 + lv * 3) % 9 + 9) % 9).box(W2 - 0.3, 0.42 + lv * 0.45, z, 0.3, 0.18, 0.16); } col.box(W2 - 0.6, za - 1, W2, zb + 1, 2.4);
      person(doctorLook(rng() < 0.5), cxp + 0.9, (za + zb) / 2, -PI / 2);
      panel(canvasMat(I, 'hp:ph', 1024, 200, (x, W, H) => { x.fillStyle = '#15955a'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.fillRect(40, 78, 120, 44); x.fillRect(78, 40, 44, 120); x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, 'Pharmacy · الصيدلية', 110, 820, 800); x.fillText('Pharmacy · الصيدلية', W / 2 + 60, H / 2 + 6); }, 0.9), R - 0.12, 3.0, (big ? (zm + 1.5 + D2 - 1.5) / 2 : (zc + 3 + D2 - 1.5) / 2), 3.2, 0.62, -PI / 2);
      for (const z of [(za + zb) / 2 - 1.3, (za + zb) / 2 + 1.3]) desks.push({ x: cxp - 1.0, z, yaw: PI / 2, who: null, ph: 1 });
      I.spot(cxp - 1.1, (za + zb) / 2, 1.8, 'Pharmacy', () => this.pharmacy());
      if (big) { for (let k = 0; k < 5; k++) { const x = R + 2 + 3.2 * k; this.bed(A, col, x, zc + 1.2, false); box('hcurtain', x + 1.55, 0.35, zc + 0.1, x + 1.58, 2.25, zc + 2.6); box('wood', x - 1.0, 0, zc + 0.15, x - 0.6, 0.75, zc + 0.55); box('hseat', x + 0.75, 0.42, zc + 2.2, x + 1.25, 0.48, zc + 2.7); box('hseat', x + 0.75, 0.48, zc + 2.64, x + 1.25, 0.9, zc + 2.7);
          if (k !== 1 && k !== 4) { person(randomLook(rng), x, zc + 1.15, 0, 'bed', 0.47); box('hsheet', x - 0.44, 0.5, zc + 1.2, x + 0.44, 0.7, zc + 2.21); I.spot(x, zc + 3.1, 1.2, 'Visit the patient', () => this.visit()); } }
        person(nurseLook(false), R + 3, zm - 1.4, PI / 2);
        panel(canvasMat(I, 'hp:ward', 1024, 160, (x, W, H) => { x.fillStyle = '#0f5c7a'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, 'Ward · الأجنحة', 96, 960); x.fillText('Ward · الأجنحة', W / 2, H / 2 + 4); }), R - 0.12, 2.75, zm - 2.2, 1.9, 0.3, -PI / 2); } }

    // -------- clinics and rooms along the corridor
    kinds.forEach((k, i) => {
      const x0 = -W2 + 8 * i, x1 = x0 + 8, mx = cx(i), zb = -D2, C = CLINICS[k], R2 = ROOMS[k], no = i + 1, title = C ? C.en : R2[1], ar = C ? C.ar : R2[2];
      if (k === 'pray') A('carpet').flat(x0, zb, x1, zr, 0.006, 1); else A('hvinyl').flat(x0, zb, x1, zr, 0.006, 1);
      panel(canvasMat(I, 'hp:door' + k + no, 1024, 280, (x, W, H) => { x.fillStyle = '#f7faf9'; x.fillRect(0, 0, W, H); x.fillStyle = k === 'xray' ? '#f2c230' : '#0f5c7a'; x.fillRect(0, 0, 220, H); x.fillStyle = k === 'xray' ? '#222' : '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 150px "Segoe UI"'; x.fillText(String(no), 110, H / 2 + 6);
        x.fillStyle = '#123f57'; fit(x, title, 84, 760); x.fillText(title, 620, 92); fit(x, ar, 84, 760); x.fillText(ar, 620, 200); }), mx, 2.85, zr + 0.11, 1.9, 0.52, 0);
      this.doors[k] = { x: mx, z: zr + 0.9 };
      if (C) { // desk, the doctor, the patient's chair, an examination bed behind a curtain, a sink
        const dx = mx + 1.5, dz = zb + 3.0, doc = C.docs[0]; box('wood', dx - 0.9, 0.72, dz - 0.4, dx + 0.9, 0.77, dz + 0.4); box('dark', dx - 0.85, 0, dz - 0.35, dx - 0.75, 0.72, dz + 0.35); box('dark', dx + 0.75, 0, dz - 0.35, dx + 0.85, 0.72, dz + 0.35); col.box(dx - 0.9, dz - 0.4, dx + 0.9, dz + 0.4, 0.8);
        box('screen', dx + 0.3, 0.84, dz - 0.32, dx + 0.8, 1.17, dz - 0.29); box('dark', dx + 0.53, 0.77, dz - 0.34, dx + 0.57, 0.86, dz - 0.27); box('white', dx - 0.6, 0.77, dz - 0.1, dx - 0.2, 0.79, dz + 0.2); // the screen to one side, a notepad
        box('hseat', dx - 0.25, 0.42, dz - 1.05, dx + 0.25, 0.48, dz - 0.6); box('hseat', dx - 0.25, 0.48, dz - 1.08, dx + 0.25, 0.95, dz - 1.02);
        person(doctorLook(!!doc[1]), dx, dz - 0.8, 0, 'sit', 0.04);
        box('hseat', dx - 0.25, 0.42, dz + 0.65, dx + 0.25, 0.48, dz + 1.1); box('hseat', dx - 0.25, 0.48, dz + 1.04, dx + 0.25, 0.92, dz + 1.1); col.box(dx - 0.25, dz + 0.65, dx + 0.25, dz + 1.1, 0.5);
        I.spot(dx, dz + 1.6, 1.3, () => this.roomLabel(k), () => this.consult(k));
        if (k === 'dental') { // a dental chair with its lamp
          const cxd = x0 + 2.4, czd = zb + 4.2; box('white', cxd - 0.3, 0, czd - 0.3, cxd + 0.3, 0.45, czd + 0.3); box('hseat', cxd - 0.35, 0.45, czd - 0.9, cxd + 0.35, 0.6, czd + 0.5); box('hseat', cxd - 0.35, 0.6, czd - 1.3, cxd + 0.35, 0.95, czd - 0.85); box('metal', cxd + 0.6, 0, czd - 1.3, cxd + 0.66, 2.0, czd - 1.24); box('metal', cxd, 1.95, czd - 1.3, cxd + 0.66, 2.0, czd - 1.24); box('light', cxd - 0.18, 1.8, czd - 1.4, cxd + 0.18, 1.9, czd - 1.1); col.box(cxd - 0.4, czd - 1.3, cxd + 0.7, czd + 0.5, 1);
        } else { this.bed(A, col, x0 + 0.75, zb + 3.2, false); box('hcurtain', x0 + 1.6, 0.35, zb + 1.6, x0 + 1.63, 2.25, zb + 4.0); box('hrail', x0, 2.3, zb + 3.98, x0 + 1.65, 2.34, zb + 4.02); }
        box('white', x1 - 2.6, 0, zb + 0.05, x1 - 1.2, 1.9, zb + 0.45); box('glass', x1 - 2.55, 0.9, zb + 0.46, x1 - 1.25, 1.85, zb + 0.48); for (let j = 0; j < 6; j++) A('prod' + (j * 4 % 9)).box(x1 - 2.4 + j * 0.2, 1.42, zb + 0.25, 0.12, 0.18, 0.12); col.box(x1 - 2.6, zb, x1 - 1.2, zb + 0.45, 2); // a medicine cabinet
        panel(canvasMat(I, 'hp:poster' + (i % 3), 512, 720, (x, W, H) => { const P = [['Wash your hands', 'اغسل يديك', '#2a8bd0', '🧼'], ['Drink water every day', 'اشرب الماء كل يوم', '#15955a', '💧'], ['Move 30 minutes a day', 'تحرّك ٣٠ دقيقة يوميًا', '#e08e10', '🚶']][i % 3]; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = P[2]; x.fillRect(0, 0, W, 130); x.fillRect(0, H - 40, W, 40); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '200px "Segoe UI Emoji"'; x.fillText(P[3], W / 2, 330); x.fillStyle = '#fff'; fit(x, P[0], 54, 470); x.fillText(P[0], W / 2, 66); x.fillStyle = '#123f57'; fit(x, P[1], 56, 470); x.fillText(P[1], W / 2, 560); }, 0.35), mx - 1.6, 1.75, zb + 0.11, 0.7, 0.98, 0);
        box('white', x1 - 0.7, 0, zr - 1.9, x1 - 0.1, 0.85, zr - 1.1); box('metal', x1 - 0.6, 0.85, zr - 1.8, x1 - 0.2, 0.9, zr - 1.2); col.box(x1 - 0.7, zr - 1.9, x1 - 0.1, zr - 1.1, 1);
        if (k === 'eye') panel(canvasMat(I, 'hp:eyechart', 400, 640, (x, W, H) => { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle'; ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P', 'F E L O P Z D'].forEach((s, j) => { x.font = `700 ${Math.round(120 * Math.pow(0.72, j))}px Arial`; x.fillText(s, W / 2, 70 + j * 84); }); }, 0.35), x1 - 0.12, 1.6, zb + 4.6, 0.9, 1.44, -PI / 2);
        if (k === 'bones') { box('dark', x1 - 0.14, 1.2, zb + 3.6, x1 - 0.1, 2.2, zb + 5.2); panel(canvasMat(I, 'hp:xrayfilm', 512, 320, (x, W, H) => { x.fillStyle = '#0b1218'; x.fillRect(0, 0, W, H); x.strokeStyle = '#dfe9f0'; x.lineCap = 'round'; x.lineWidth = 34; x.beginPath(); x.moveTo(60, 160); x.lineTo(450, 150); x.stroke(); x.lineWidth = 60; x.beginPath(); x.moveTo(40, 160); x.lineTo(70, 160); x.moveTo(430, 150); x.lineTo(470, 150); x.stroke(); x.globalAlpha = 0.25; x.lineWidth = 120; x.beginPath(); x.moveTo(40, 160); x.lineTo(470, 150); x.stroke(); }, 0.9), x1 - 0.14, 1.7, zb + 4.4, 1.5, 0.94, -PI / 2); }
        if (k === 'kids') { A('hkids').flat(mx - 2.6, zr - 3.4, mx - 0.6, zr - 1.4, 0.012, 1); for (let j = 0; j < 6; j++) box(j % 2 ? 'hkids2' : 'hkids', mx - 2.3 + (j % 3) * 0.5, 0.012, zr - 3.0 + Math.floor(j / 3) * 0.6, mx - 2.0 + (j % 3) * 0.5, 0.3, zr - 2.7 + Math.floor(j / 3) * 0.6); box('hkids2', x1 - 0.12, 0.2, zb + 5.6, x1 - 0.1, 1.9, zb + 5.9); }
        if (k === 'gp') { box('white', x0 + 0.3, 0, zr - 1.1, x0 + 0.8, 0.08, zr - 0.6); box('metal', x0 + 0.5, 0.08, zr - 1.0, x0 + 0.6, 1.2, zr - 0.9); }
      } else if (k === 'lab') { // benches with microscopes and a chair for blood tests
        box('white', x0 + 0.4, 0, zb + 0.1, x1 - 0.4, 0.9, zb + 0.8); box('white', x0 + 0.35, 0.9, zb + 0.05, x1 - 0.35, 0.95, zb + 0.85); col.box(x0 + 0.4, zb + 0.1, x1 - 0.4, zb + 0.8, 1);
        for (const x of [x0 + 1.4, x0 + 3.2]) { box('dark', x - 0.12, 0.95, zb + 0.35, x + 0.12, 1.0, zb + 0.6); box('dark', x - 0.03, 1.0, zb + 0.4, x + 0.03, 1.35, zb + 0.46); box('dark', x - 0.04, 1.3, zb + 0.4, x + 0.04, 1.42, zb + 0.6); }
        A('white').place(new THREE.CylinderGeometry(0.22, 0.24, 0.3, 16), x1 - 2, 1.1, zb + 0.45); for (let j = 0; j < 8; j++) A('prod' + (j % 3)).place(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), x0 + 4.6 + j * 0.1, 1.02, zb + 0.5);
        box('hseat', mx - 0.35, 0.42, zb + 4.0, mx + 0.35, 0.5, zb + 4.6); box('hseat', mx - 0.35, 0.5, zb + 4.55, mx + 0.35, 1.1, zb + 4.65); box('hseat', mx + 0.35, 0.6, zb + 3.9, mx + 0.75, 0.68, zb + 4.6); col.box(mx - 0.4, zb + 3.9, mx + 0.8, zb + 4.65, 1);
        person(nurseLook(rng() < 0.5), mx + 1.2, zb + 3.6, -PI / 2); I.spot(mx, zb + 3.2, 1.4, 'Laboratory: blood test', () => this.test('lab'));
      } else if (k === 'xray') { // the X-ray table, the tube over it, a glass booth for the radiographer
        box('white', x0 + 1.2, 0, zb + 2.2, x0 + 2.0, 0.75, zb + 4.6); box('hsheet', x0 + 1.15, 0.75, zb + 2.15, x0 + 2.05, 0.8, zb + 4.65); col.box(x0 + 1.2, zb + 2.2, x0 + 2.0, zb + 4.6, 1);
        box('metal', x0 + 0.25, 0, zb + 3.2, x0 + 0.45, h - 0.2, zb + 3.4); box('metal', x0 + 0.45, 2.1, zb + 3.25, x0 + 1.6, 2.25, zb + 3.35); box('white', x0 + 1.3, 1.75, zb + 3.0, x0 + 1.9, 2.1, zb + 3.6); col.box(x0 + 0.2, zb + 3.15, x0 + 0.5, zb + 3.45, 3);
        box('glass', x1 - 2.4, 0, zb + 0.8, x1 - 2.35, 2.2, zb + 4.4); box('dark', x1 - 2.45, 0, zb + 4.4, x1 - 2.3, 2.2, zb + 4.5); col.box(x1 - 2.45, zb + 0.8, x1 - 2.3, zb + 4.5, 3); box('wood', x1 - 1.6, 0.72, zb + 1.0, x1 - 0.3, 0.77, zb + 2.0); box('screen', x1 - 1.4, 0.8, zb + 1.1, x1 - 0.8, 1.15, zb + 1.13);
        person(nurseLook(false), x1 - 1.0, zb + 2.6, -PI / 2); I.spot(mx - 1.6, zb + 5.6, 1.4, 'X-ray', () => this.test('xray'));
        panel(canvasMat(I, 'hp:rad', 256, 256, (x, W) => { x.fillStyle = '#f2c230'; x.fillRect(0, 0, W, W); x.fillStyle = '#111'; x.beginPath(); x.arc(128, 128, 22, 0, 7); x.fill(); for (let j = 0; j < 3; j++) { x.beginPath(); x.moveTo(128, 128); x.arc(128, 128, 100, j * 2.094 - 0.52 - PI / 2 + 1.05, j * 2.094 + 0.52 - PI / 2 + 1.05); x.closePath(); x.fill(); } }, 0.5), mx + 1.3, 1.6, zr + 0.11, 0.4, 0.4, 0);
      } else if (k === 'pray') { // shoes by the door, a carpet, a Qur'an stand
        box('wood', x0 + 0.3, 0, zr - 1.4, x0 + 0.7, 0.6, zr - 0.3); col.box(x0 + 0.3, zr - 1.4, x0 + 0.7, zr - 0.3, 0.7); box('wood', mx - 0.25, 0, zb + 0.5, mx + 0.25, 0.4, zb + 0.9); box('pattern', x0 + 0.5, 1.2, zb + 0.06, x1 - 0.5, 2.6, zb + 0.08);
        I.spot(mx, zb + 4, 2.2, 'Pray (salah)', () => G.prayer.pray(false, null, PI));
      }
    });
    // a sign over the corridor
    panel(canvasMat(I, 'hp:corr', 1024, 128, (x, W, H) => { x.fillStyle = '#123f57'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, '← Clinics · العيادات →', 70, 980); x.fillText('← Clinics · العيادات →', W / 2, H / 2 + 4); }), 0, 3.5, (zr + zc) / 2, 3.2, 0.4, 0);
    I.lay.hosp = { seats, desks, front: D2 - 2.2, mid: zd + 1.6, ox: bx + 0.9, max: big ? 14 : 8 };
    const S = this.S, on = this.list().find(a => a.h === poi.id && a.day === S.day && a.st === 'called'); if (on) { this.calls.unshift([on.q, on.room]); this.drawScreen(); this.showRing(on); } // called while you were outside: the screen and the ring still show it
  }
  bed(A, col, x, z, alongX) { // a hospital bed: frame, mattress, sheet, pillow and side rails; the head is at -x or -z
    const sx = alongX ? 2.05 : 0.95, sz = alongX ? 0.95 : 2.05, b = (k, x0, y0, z0, x1, y1, z1) => A(k).box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
    b('metal', x - sx / 2, 0, z - sz / 2, x + sx / 2, 0.3, z + sz / 2); b('hbed', x - sx / 2, 0.3, z - sz / 2, x + sx / 2, 0.47, z + sz / 2); b('hsheet', x - sx / 2 + (alongX ? 0.6 : 0), 0.47, z - sz / 2 + (alongX ? 0 : 0.6), x + sx / 2, 0.5, z + sz / 2);
    if (alongX) { b('white', x - sx / 2 + 0.05, 0.47, z - 0.3, x - sx / 2 + 0.45, 0.58, z + 0.3); b('metal', x - sx / 2 - 0.04, 0.3, z - sz / 2, x - sx / 2, 0.9, z + sz / 2); } else { b('white', x - 0.3, 0.47, z - sz / 2 + 0.05, x + 0.3, 0.58, z - sz / 2 + 0.45); b('metal', x - sx / 2, 0.3, z - sz / 2 - 0.04, x + sx / 2, 0.9, z - sz / 2); }
    col.box(x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2, 0.6);
  }

  // ---------------------------------------------------------------- the queue screen
  drawScreen() {
    const m = this.screenMat; if (!m) return; const c = m.map.image, x = c.getContext('2d'), W = c.width, H = c.height, S = this.S, me = this.list().find(a => a.h === this.here?.id && a.q && ['in', 'called'].includes(a.st));
    x.fillStyle = '#0b2433'; x.fillRect(0, 0, W, H); x.fillStyle = '#0f5c7a'; x.fillRect(0, 0, W, 92); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = '700 46px "Segoe UI", Tahoma'; x.fillText('Now serving', 28, 48); x.textAlign = 'right'; x.fillText('يتم الآن خدمة', W - 28, 48);
    x.font = '600 30px "Segoe UI"'; x.fillStyle = '#9fd6e8'; x.textAlign = 'left'; x.fillText('Number · الرقم', 60, 128); x.textAlign = 'right'; x.fillText('Room · الغرفة', W - 60, 128);
    this.calls.slice(0, 4).forEach(([q, room], i) => { const y = 192 + i * 84, mine = me && q === me.q; x.fillStyle = mine ? '#1f8f52' : i ? '#12364a' : '#174a63'; x.fillRect(30, y - 36, W - 60, 72); x.fillStyle = mine ? '#fff' : '#ffd35a'; x.font = '800 54px Consolas, "Segoe UI", monospace'; x.textAlign = 'left'; x.fillText(q, 60, y + 2); x.font = '700 50px "Segoe UI"'; x.textAlign = 'right'; x.fillStyle = '#fff'; x.fillText('→ ' + room, W - 60, y + 2); });
    x.fillStyle = '#9fd6e8'; x.font = '600 28px "Segoe UI"'; x.textAlign = 'left'; x.fillText(hhmm(S.time), 30, H - 26); x.textAlign = 'right'; x.fillText(this.here?.ar || '', W - 30, H - 26);
    m.map.needsUpdate = true;
  }
  fakeCall() { // the other patients: a number every few minutes
    const ks = this.kinds(this.here).filter(k => CLINICS[k]), k = ks[Math.floor(Math.random() * ks.length)], base = 10 + Math.max(0, Math.floor((this.S.time - 420) / 9));
    this.calls.unshift([CLINICS[k].q + '-' + String(base + Math.floor(Math.random() * 4)).padStart(3, '0'), this.room(this.here, k)]); this.calls.length = Math.min(this.calls.length, 6); this.drawScreen();
  }

  // ---------------------------------------------------------------- appointments
  slots(poi, k, day) { // free times of one clinic on one day: [time, doctor]
    const C = CLINICS[k], S = this.S, out = [], from = day === S.day ? S.time + 30 : 0, id = [...poi.id].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7);
    for (const [a, b] of OPEN) for (let t = a; t + C.step <= b; t += C.step) { if (t < from) continue; C.docs.forEach((doc, i) => { if (hash(day, t, i, id, k.length) > 0.6 && !this.list().some(q => ACTIVE.includes(q.st) && q.day === day && q.t === t)) out.push([t, i]); }); }
    return out;
  }
  receptionLabel() { const a = this.todayHere(); return a && a.st === 'booked' ? 'Reception: check in' : 'Reception: appointments'; }
  todayHere() { const S = this.S; return this.list().find(a => a.h === this.here?.id && a.day === S.day && ACTIVE.includes(a.st)); }
  reception() {
    const G = this.G, a = this.todayHere(), items = [];
    if (a && a.st === 'booked') items.push({ label: '✅ Check in for my appointment', sub: `${CLINICS[a.c].en} · ${hhmm(a.t)}`, action: () => this.checkIn() });
    items.push({ label: '📅 Book an appointment', action: () => this.book() }, { label: '🗂 My appointments', action: () => this.mine() }, { label: 'ℹ Opening hours and visiting', action: () => G.ui.menu({ title: '🏥 ' + this.here.name, subtitle: 'Clinics are open 07:00–13:00 and 16:00–21:00. The emergency department is open day and night. Visiting hours in the ward are 16:00–20:00.', items: [{ label: 'OK', action: () => G.ui.closeAll() }] }) });
    G.ui.menu({ title: '🏥 ' + this.here.name, subtitle: a && a.st !== 'booked' ? STATUS[a.st] : 'As-salamu alaykum. How can we help you?', items });
  }
  // booking: at the reception of a hospital, or from the phone (choose the hospital first)
  book(poi = this.here) {
    const G = this.G, up = this.list().filter(a => ACTIVE.includes(a.st));
    if (up.length >= 3) { G.ui.menu({ title: '📅 Book an appointment', subtitle: 'You already have three appointments. Cancel one first.', items: [{ label: '🗂 My appointments', action: () => this.mine() }] }); return; }
    if (!poi) { const P = G.player.pos, hs = G.world.pois.filter(p => p.type === 'hospital').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)); G.ui.menu({ title: '📅 Book an appointment', subtitle: 'Which hospital?', items: hs.map(p => ({ label: '🏥 ' + p.name, sub: `${(Math.hypot(p.x - P.x, p.z - P.z) / 1000).toFixed(1)} km`, action: () => this.book(p) })) }); return; }
    this.bk = poi;
    G.ui.menu({ title: '📅 ' + poi.name, subtitle: 'Choose a clinic. The fee is paid when you check in.', items: this.kinds(poi).filter(k => CLINICS[k]).map(k => ({ label: `${CLINICS[k].icon} ${CLINICS[k].en}`, sub: `${fmtQAR(CLINICS[k].fee)} · ${CLINICS[k].docs.map(q => q[0]).join(' · ')}`, action: () => this.pickDay(k) })) });
  }
  pickDay(k) {
    const G = this.G, S = this.S, C = CLINICS[k];
    G.ui.menu({ title: `${C.icon} ${C.en}`, subtitle: 'Which day?', items: [0, 1, 2, 3].map(dd => { const n = this.slots(this.bk, k, S.day + dd).length; return { label: this.dayName(S.day + dd), sub: n ? `${n} free times` : 'Fully booked', disabled: !n, action: () => this.pickTime(k, S.day + dd) }; }) });
  }
  pickTime(k, day) {
    const G = this.G, C = CLINICS[k], L = this.slots(this.bk, k, day).slice(0, 12);
    G.ui.menu({ title: `${C.icon} ${C.en} · ${this.dayName(day)}`, subtitle: 'Choose a time.', items: L.map(([t, i]) => ({ label: hhmm(t), sub: C.docs[i][0], action: () => this.confirm(k, day, t, i) })) });
  }
  confirm(k, day, t, i) {
    const G = this.G, poi = this.bk, C = CLINICS[k];
    if (this.list().some(a => ACTIVE.includes(a.st) && a.c === k && a.day === day)) { G.ui.toast('You already have an appointment at this clinic on that day.'); return; }
    const a = { id: Date.now().toString(36), h: poi.id, hn: poi.name, room: this.room(poi, k), c: k, doc: i, day, t, st: 'booked' }; this.list().push(a); this.trim(); G.eco.save?.(true); G.audio.success();
    G.ui.menu({ title: '✅ Appointment booked', subtitle: `${C.en} · ${C.docs[i][0]} · ${this.dayName(day)} ${hhmm(t)} · ${poi.name}, room ${a.room}. Please come 15 minutes early and check in at reception. If you are more than 15 minutes late, the time goes to another patient.`, items: [{ label: 'OK', action: () => G.ui.closeAll() }] });
  }
  mine() {
    const G = this.G, L = this.list().slice().sort((a, b) => this.abs(a) - this.abs(b));
    if (!L.length) { G.ui.menu({ title: '🗂 My appointments', subtitle: 'You have no appointments.', items: [{ label: '📅 Book an appointment', action: () => this.book() }] }); return; }
    G.ui.menu({ title: '🗂 My appointments', items: [...L.map(a => { const C = CLINICS[a.c]; return { label: `${C.icon} ${C.en} · ${this.dayName(a.day)} ${hhmm(a.t)}`, sub: `${a.hn} · ${C.docs[a.doc][0]} · ${STATUS[a.st]}${a.q ? ' · ' + a.q : ''}`, action: () => this.one(a) }; }), ...(L.filter(a => ACTIVE.includes(a.st)).length < 3 ? [{ label: '📅 Book an appointment', action: () => this.book() }] : [])] });
  }
  one(a) { // one appointment: the way there, or cancel it
    const G = this.G, C = CLINICS[a.c], h = G.world.pois.find(p => p.id === a.h), items = [];
    if (h && ACTIVE.includes(a.st) && G.interiors.poi !== h) items.push({ label: '🧭 Show the way', sub: h.name, action: () => { G.ui.closeAll(); G.ui.setWaypoint(h.x, h.z, h.name); } });
    if (a.st === 'booked') items.push({ label: '❌ Cancel the appointment', action: () => G.ui.confirm('Cancel this appointment?', `${C.en} · ${this.dayName(a.day)} ${hhmm(a.t)}`, () => { this.list().splice(this.list().indexOf(a), 1); G.eco.save?.(true); G.ui.toast('The appointment was cancelled.'); G.ui.closeAll(); }) });
    items.push({ label: '⬅ Back', action: () => this.mine() });
    G.ui.menu({ title: `${C.icon} ${C.en}`, subtitle: `${a.hn} · room ${a.room ?? this.room(h || {}, a.c)} · ${C.docs[a.doc][0]} · ${this.dayName(a.day)} ${hhmm(a.t)} · ${STATUS[a.st]}${a.q ? ' · ' + a.q : ''}`, items });
  }
  trim() { const L = this.list(); while (L.length > 8) { const i = L.findIndex(a => !ACTIVE.includes(a.st)); if (i < 0) break; L.splice(i, 1); } }
  checkIn() {
    const G = this.G, S = this.S, a = this.list().find(q => q.h === this.here?.id && q.day === S.day && q.st === 'booked');
    if (!a) { const b = this.list().find(q => q.h === this.here?.id && q.day === S.day && ACTIVE.includes(q.st)); G.ui.menu({ title: '🏥 ' + this.here.name, subtitle: b ? STATUS[b.st] : 'There is no appointment for you here today. You can book one at reception.', items: [{ label: 'OK', action: () => G.ui.closeAll() }] }); return; }
    const C = CLINICS[a.c], left = a.t - S.time;
    if (left > 60) { G.ui.menu({ title: '🕐 Too early', subtitle: `Check-in opens one hour before your appointment, at ${hhmm(a.t - 60)}.`, items: [{ label: 'OK', action: () => G.ui.closeAll() }] }); return; }
    if (!G.eco.spend(C.fee, 'Hospital appointment')) return;
    const base = 10 + Math.max(0, Math.floor((S.time - 420) / 9)); a.q = C.q + '-' + String(base + 3 + Math.floor(Math.random() * 3)).padStart(3, '0'); a.st = 'in'; a.call = this.abs(a) + Math.floor(Math.random() * 5) + (left < 4 ? 4 - left : 0); G.eco.save?.(true);
    G.ui.menu({ title: '🎫 ' + a.q, subtitle: `Your number is ${a.q}. Please take a seat in the waiting area and watch the screen. You will be called to room ${a.room}.`, items: [{ label: 'OK', action: () => G.ui.closeAll() }] });
  }
  roomLabel(k) { const S = this.S, a = this.list().find(q => q.h === this.here?.id && q.c === k && q.day === S.day && ['called', 'test', 'back'].includes(q.st)); return a ? `Talk to ${CLINICS[k].docs[a.doc][0]}` : `${CLINICS[k].en}: ${CLINICS[k].docs[0][0]}`; }
  consult(k) {
    const G = this.G, S = this.S, C = CLINICS[k], L = this.list().filter(q => q.h === this.here?.id && q.c === k && q.day === S.day), a = L.find(q => ['called', 'test', 'back'].includes(q.st)), b = L.find(q => ['booked', 'in'].includes(q.st)), doc = C.docs[(a || b)?.doc || 0][0];
    const say = (text, more = []) => G.ui.menu({ title: `${C.icon} ${doc}`, subtitle: text, items: more.length ? more : [{ label: 'OK', action: () => G.ui.closeAll() }] });
    if (!a) { say(!b ? 'As-salamu alaykum. To see a doctor, please book an appointment at reception first.' : b.st === 'booked' ? 'Wa alaykum as-salam. Please check in at reception first, then wait for your number on the screen.' : 'Please wait in the waiting area until your number is called on the screen.'); return; }
    if (a.st === 'test') { say(a.test === 'lab' ? `Please go to the laboratory (room ${this.room(this.here, 'lab')}) for your blood test first, then come back to me.` : `Please go to the X-ray room (room ${this.room(this.here, 'xray')}) first, then come back to me.`); return; }
    if (a.st === 'back') { if (this.now() < a.ready) { say(`Your results are not ready yet. They will be ready at ${hhmm(a.ready % 1440)}. Please wait outside.`); return; } this.result(a); return; }
    this.clearRing(); G.audio.door?.();
    say('As-salamu alaykum, please sit down. What brings you here today?', C.why.map(w => ({ label: w, action: () => { a.why = w; G.ui.closeAll(); G.ui.fade(() => say(CASES[w].exam, [{ label: 'Continue', action: () => CASES[w].test ? this.sendTest(a) : this.result(a) }]), 1.2); } })));
  }
  sendTest(a) {
    const G = this.G, K = CASES[a.why], C = CLINICS[a.c]; a.st = 'test'; a.test = K.test; G.eco.save?.(true);
    G.ui.menu({ title: `${C.icon} ${C.docs[a.doc][0]}`, subtitle: K.test === 'lab' ? `Before I decide, I need a blood test. Please go to the laboratory (room ${this.room(this.here, 'lab')}), then come back to me.` : `Before I decide, I need an X-ray. Please go to the X-ray room (room ${this.room(this.here, 'xray')}), then come back to me.`, items: [{ label: 'OK', action: () => G.ui.closeAll() }] });
  }
  test(kind) {
    const G = this.G, S = this.S, a = this.list().find(q => q.h === this.here?.id && q.day === S.day && q.st === 'test' && q.test === kind);
    if (!a) { G.ui.menu({ title: kind === 'lab' ? '🧪 Laboratory' : '☢ X-ray', subtitle: 'This room is for patients sent by a doctor. Please see a doctor first.', items: [{ label: 'OK', action: () => G.ui.closeAll() }] }); return; }
    G.ui.closeAll(); G.ui.fade(() => { a.st = 'back'; a.ready = this.now() + 10; G.eco.save?.(true); G.ui.menu({ title: kind === 'lab' ? '🧪 Laboratory' : '☢ X-ray', subtitle: (kind === 'lab' ? 'The nurse takes a small blood sample from your arm. It only stings a little.' : 'Stand still and hold your breath… the X-ray picture is taken.') + ' ' + `Your results will be ready in about ten minutes. Then go back to room ${a.room}.`, items: [{ label: 'OK', action: () => G.ui.closeAll() }] }); }, 1.5);
  }
  result(a) {
    const G = this.G, S = this.S, K = CASES[a.why], C = CLINICS[a.c], doc = C.docs[a.doc][0];
    G.ui.menu({ title: `${C.icon} ${doc}`, subtitle: K.dx + '\n' + K.adv, items: [{ label: K.rx ? '💊 Take the prescription' : '🤝 Thank you, doctor', action: () => this.finish(a) }] });
    void S;
  }
  finish(a) {
    const G = this.G, S = this.S, K = CASES[a.why], C = CLINICS[a.c]; a.st = 'done'; S.health = 100; if (K.rx) S.rx = { items: K.rx, price: K.price, h: a.h, day: S.day };
    G.eco.save?.(true); G.ui.closeAll(); G.ui.toast(K.rx ? '💊 Your prescription is waiting at the pharmacy.' : '❤ Get well soon!', 4);
    if (K.follow) setTimeout(() => G.ui.menu({ title: `${C.icon} ${C.docs[a.doc][0]}`, subtitle: `I would like to see you again in ${K.follow} days.`, items: [{ label: '📅 Book the follow-up', sub: `${hhmm(a.t)} · ${this.dayName(a.day + K.follow)}`, action: () => { if (!this.list().some(q => ACTIVE.includes(q.st) && q.day === a.day + K.follow && q.t === a.t)) { this.list().push({ id: Date.now().toString(36), h: a.h, hn: a.hn, room: a.room, c: a.c, doc: a.doc, day: a.day + K.follow, t: a.t, st: 'booked' }); this.trim(); G.eco.save?.(true); G.ui.toast('📅 The follow-up appointment is booked.'); } G.ui.closeAll(); } }, { label: 'Not now', action: () => G.ui.closeAll() }] }), 400);
  }
  pharmacy() {
    const G = this.G, S = this.S, rx = S.rx;
    const otc = [['Paracetamol 500 mg', 8, 15], ['Plasters and antiseptic', 6, 8], ['Vitamin C', 15, 5]].map(([n, p, hp]) => ({ label: '💊 ' + n, sub: fmtQAR(p), action: () => { if (G.eco.spend(p, 'Pharmacy')) { S.health = Math.min(100, (S.health ?? 100) + hp); G.ui.toast('Here you are. Read the leaflet in the box before you use it.'); G.ui.closeAll(); } } }));
    if (!rx) { G.ui.menu({ title: '💊 Pharmacy', subtitle: 'Medicines from a doctor’s prescription are given here. Without a prescription you can buy these:', items: otc }); return; }
    G.ui.menu({ title: '💊 Pharmacy', subtitle: 'Your prescription: ' + rx.items.join(', '), items: [{ label: '💳 Pay and collect', sub: fmtQAR(rx.price), action: () => { if (G.eco.spend(rx.price, 'Pharmacy')) { S.rx = null; S.health = 100; G.eco.save?.(true); G.ui.toast('💊 Here is your medicine. Follow the instructions on the box.', 4); G.ui.closeAll(); } } }, ...otc] });
  }
  triage() {
    const G = this.G, S = this.S;
    if ((S.health ?? 100) >= 60) { G.ui.menu({ title: '🚑 Emergency', subtitle: 'You are not in danger, Alhamdulillah. The emergency department is for urgent cases; for other problems please book a clinic appointment at reception.', items: [{ label: 'OK', action: () => G.ui.closeAll() }] }); return; }
    G.ui.menu({ title: '🚑 Emergency', subtitle: 'The triage nurse checks you and takes you straight to a bed.', items: [{ label: 'Get treated', sub: fmtQAR(100), action: () => { const paid = G.eco.spend(100, 'Emergency care'); G.ui.closeAll(); G.ui.fade(() => { S.health = 100; S.stamina = Math.max(S.stamina ?? 100, 60); G.ui.toast(paid ? '🚑 The emergency team treated you. Get well soon.' : '🚑 The emergency team treated you. No one is turned away in an emergency.', 5); }, 2); } }] });
  }
  visit() {
    const G = this.G, S = this.S;
    if (S.visitDay === S.day) { G.ui.toast('You already visited patients today.'); return; }
    S.visitDay = S.day; G.eco.deed(20, 'Visited the sick at the hospital', 'kindness'); G.ui.menu({ title: '🤲 Visiting the sick', subtitle: 'You sit with the patient for a while and say: “Salamtak, may Allah heal you.” The patient smiles.', items: [{ label: 'OK', action: () => G.ui.closeAll() }] });
  }
  // a green ring in front of the room you are called to
  showRing(a) {
    const I = this.G.interiors, p = this.doors[a.c]; if (!p || !I.group) return; this.clearRing();
    const m = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.68, 40), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.85, depthWrite: false })); m.rotation.x = -PI / 2; m.position.set(p.x, 0.03, p.z); I.group.add(m); this.ring = m;
  }
  clearRing() { if (this.ring) { this.ring.removeFromParent(); this.ring.geometry.dispose(); this.ring.material.dispose(); this.ring = null; } }

  update(dt) {
    const G = this.G, S = this.S, inside = G.mode === 'inside' && G.interiors.poi?.type === 'hospital' && G.interiors.poi === this.here;
    if (!inside && this.here && G.interiors.poi !== this.here) this.clear();
    if (this.ring) { const k = 1 + Math.sin(performance.now() / 260) * 0.08; this.ring.scale.set(k, k, k); }
    if ((this.t += dt) < 0.5) return; this.t = 0; if (!S.appts?.length && !inside) return; const now = this.now();
    for (const a of S.appts || []) {
      const C = CLINICS[a.c]; if (!C) continue;
      if (a.st === 'booked') { const left = this.abs(a) - now; if (left < -15) { a.st = 'missed'; G.ui.toast(`📅 You missed your appointment: ${C.en}, ${hhmm(a.t)}.`, 5); } else if (left <= 60 && left > 15 && !a.r1) { a.r1 = 1; G.ui.toast(`📅 Reminder: ${C.en} at ${hhmm(a.t)}, ${a.hn}. Please come 15 minutes early.`, 6); } }
      else if (a.st === 'in' && now >= a.call) { a.st = 'called'; const room = a.room, here = inside && a.h === this.here.id; if (here) { this.calls.unshift([a.q, room]); this.drawScreen(); this.showRing(a); } G.audio.chime?.(); G.ui.missionBanner('🔔 ' + a.q, here ? `Please go to room ${room}: ${C.en}.` : `Your number was called at ${a.hn}. Go to room ${room}: ${C.en}.`, true); }
      else if (ACTIVE.includes(a.st) && a.day < S.day) a.st = 'missed';
    }
    if (inside && (this.qT -= 0.5) < 0) { this.qT = 4 + Math.random() * 5; this.fakeCall(); }
  }
}
