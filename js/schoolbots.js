// The offline school: without the online game there are no other players, so every classroom has a bot teacher and bot
// classmates (classrooms 1 and 2 boys, 3 and 4 girls). Sit at a desk and the bot teacher starts a class: the lesson slides
// move on by themselves (you can also turn them), then everybody does the worksheet and hands it in. When you are the
// teacher, the bots are your students: they listen, put up their hands at the quiz slides and hand in their worksheets.
// Online the school has real players only, so none of this is built there.
import { Character, randomLook } from './character.js';
import { REVEAL, title as slideTitle } from './slides.js';

const PI = Math.PI;
const BOYS = ['Yousef', 'Ali', 'Salem', 'Khalid', 'Omar', 'Saad', 'Jassim', 'Hamad', 'Abdullah', 'Fahad', 'Nasser', 'Majid', 'Tamim', 'Ahmed'];
const GIRLS = ['Maryam', 'Fatima', 'Aisha', 'Noor', 'Hessa', 'Sara', 'Reem', 'Latifa', 'Amna', 'Dana', 'Shaikha', 'Moza', 'Lulwa', 'Asma'];
export const TEACHERS = { c1: 'Mr. Hamad', c2: 'Mr. Faisal', c3: 'Ms. Noura', c4: 'Ms. Latifa' };
// what the bots say, in the language of the lesson (Arabic lessons in Arabic, English lessons in English)
const SAY = {
  ar: { hi: 'السلام عليكم جميعًا! درس اليوم: {}', quiz: 'من يعرف الإجابة؟', yes: 'أحسنتم! 👏', go: 'أحسنتم! الآن حلّوا ورقة العمل على طاولاتكم ✏️',
    keep: ['خذوا وقتكم، واكتبوا بخط جميل.', 'اقرؤوا كل سؤال جيدًا قبل الإجابة.', 'من ينتهي يسلّم ورقته.'], thanks: ['شكرًا لك يا {}، أحسنت! ⭐', 'شكرًا لكِ يا {}، أحسنتِ! ⭐'], bye: 'انتهت الحصة. إلى اللقاء غدًا إن شاء الله!',
    me: ['أنا! أنا!', 'أعرف الإجابة!'], ok: ['صح! 👏', 'فهمت!'], chat: ['ما درس اليوم؟', 'هل حللت الواجب؟', 'سنلعب في الفسحة!', 'أحب مدرستي!'], done: ['انتهيت يا أستاذ!', 'انتهيت يا أستاذة!'], you: ['يا بطل', 'يا بطلة'] },
  en: { hi: 'Good morning, class! Today’s lesson: {}', quiz: 'Who knows the answer?', yes: 'Well done! 👏', go: 'Well done! Now do the worksheet on your desk ✏️',
    keep: ['Take your time and write neatly.', 'Read each question carefully.', 'When you finish, hand in your worksheet.'], thanks: ['Thank you, {}! Well done! ⭐', 'Thank you, {}! Well done! ⭐'], bye: 'Class is over. See you tomorrow!',
    me: ['Me! Me!', 'I know!'], ok: ['Yes! 👏', 'Oh, I see!'], chat: ['What’s the lesson today?', 'Did you do your homework?', 'Let’s play at break!', 'I like our school!'], done: ['I’ve finished, teacher!', 'I’ve finished, teacher!'], you: ['star', 'star'] },
};
const pick = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };

export class SchoolBots {
  constructor(S) { this.S = S; this.G = S.G; this.rooms = {}; this.q = []; this.wait = 0; }
  clear() { this.rooms = {}; this.q = []; this.wait = 0; }
  get ready() { return !this.q.length; }
  // the bots of one classroom: info = { c, cx, z0, screen: [x, z], seats: the chairs at the students' desks }
  build(I, rng, list) {
    this.clear(); this.g = I.group;
    for (const R of list) {
      const girls = R.c === 'c3' || R.c === 'c4', names = [...(girls ? GIRLS : BOYS)], r = this.rooms[R.c] = { ...R, girls, kids: [], t: 0, last: -1, said: 0 };
      // the teacher stands beside the slides screen, facing the class
      this.q.push(() => { const L = randomLook(rng, girls ? 'abaya' : 'thobe'); Object.assign(L, girls ? { head: 'shayla', veil: 'none' } : { head: 'ghutra' }, { age: 'adult' });
        r.teacher = this.person(L, R.cx + 5.9, 0, R.z0 + 1.4, 0, 'move', 1); r.teacher.name = TEACHERS[R.c]; });
      // nine pupils at desks picked by chance; the others are free for real people
      const seats = [...R.seats].sort(() => rng() - 0.5).slice(0, 9);
      seats.forEach((s, k) => this.q.push(() => {
        const L = randomLook(rng, girls ? 'abaya' : 'thobe');
        if (girls) Object.assign(L, { head: 'hijab', headCol: '#f2f2ee', cloth: rng() < 0.5 ? '#25406e' : '#5b1f2e', veil: 'none', kohl: 0, bracelet: 'none', ring: 'none' });
        else Object.assign(L, { head: rng() < 0.5 ? 'taqiyah' : 'none', cloth: '#f7f7f2', beardSt: 'none', stache: 'none', hair: rng() < 0.5 ? 'short' : 'buzz', agal: 'none', vest: undefined, pen: undefined, misbaha: undefined });
        Object.assign(L, { height: 0.88, age: 'adult', glasses: rng() < 0.06 ? 'clear' : 'none', watch: 'none', wrinkle: 0 });
        const o = this.person(L, s.x, 0.12, s.z, s.yaw, 'sit', 0.85); o.name = names.splice(Math.floor(rng() * names.length), 1)[0]; o.id = 'b' + R.c + k; o.seat = s; s.who = o; o.t = rnd(0, 6); r.kids.push(o);
      }));
    }
  }
  person(look, x, y, z, yaw, mode, scale) {
    const ch = new Character(look); ch.root.position.set(x, y, z); ch.root.rotation.y = yaw; ch.root.scale.setScalar(scale); for (let k = 0; k < 30; k++) ch.update(0.1, { mode, speed: 0 });
    this.g.add(ch.root); return { ch, yaw, x, z, mode, bub: { pos: ch.root.position, root: ch.root } };
  }
  say(o, t, secs = 3.5) { if (o?.ch.root.visible) this.G.ui.bubble(o.bub, t, secs, true); }
  lang(c) { return this.S.deck(c)?.lang || 'en'; }

  update(dt) {
    const S = this.S, G = this.G; if (S.online || !S.here) return;
    for (let n = 0; n < 2 && this.q.length; n++) this.q.shift()();
    if (this.q.length) return;
    // a bot class starts when you sit at a desk where nobody teaches
    const seat = G.social.seat?.s, sc = seat?.desk;
    if (sc && S.myRole !== 'teacher' && !S.cls(sc) && this.rooms[sc]) { if ((this.wait += dt) > 2.5) { this.wait = 0; S.local('botstart', { c: sc }); } } else this.wait = 0;
    const here = S.zoneAt(G.player.pos.x, G.player.pos.z);
    for (const c in this.rooms) this.room(this.rooms[c], dt, here === c);
  }

  room(r, dt, near) {
    const S = this.S, G = this.G, c = r.c, cl = S.cls(c), dk = S.deck(c), L = SAY[this.lang(c)], T = r.teacher, now = performance.now() / 1000;
    const phase = !cl ? 'idle' : cl.done ? 'work' : 'show', mine = cl && !cl.bot; // mine: you are the teacher of this class
    if (T) T.ch.root.visible = !mine;
    // a new slide: the teacher points at the screen and says its title, a few pupils put up their hands at a quiz
    const si = cl ? cl.slide || 0 : -1;
    if (phase !== r.phase || si !== r.last) {
      const was = r.phase; r.phase = phase; r.last = si; r.t = 0; r.at = now; const s = dk?.list[si];
      if (phase === 'show' && near) { if (cl.bot && !si && was !== 'show') { const les = S.lessonFor(c); this.say(T, L.hi.replace('{}', les[dk.lang] || les.en), 5); } else if (s && !mine) this.say(T, s.k === 'q' ? L.quiz : slideTitle(dk, s), 4); if (T && !mine) { T.point = 2.2; } }
      for (const k of r.kids) { k.hand = phase === 'show' && s?.k === 'q' && Math.random() < 0.45; k.ok = false; }
      const h = r.kids.filter(k => k.hand); if (near && h.length) setTimeout(() => this.say(pick(h), pick(L.me), 2.5), 900);
      if (phase === 'work') { for (const k of r.kids) { k.due = rnd(35, 150); k.done = false; } if (near && was === 'show' && !mine) this.say(T, L.go, 5); }
      if (phase === 'idle') for (const k of r.kids) k.done = false;
    }
    r.t += dt; const shown = now - (r.at || now), s = dk?.list[si];
    // the bot class goes on by itself
    if (cl?.bot) {
      if (phase === 'show') { const dur = s ? (s.k === 't' ? 9 : s.k === 'q' ? REVEAL + 6 : Math.min(26, 9 + 0.32 * this.wordsOf(s))) : 10; if (r.t > dur && dk) S.local('botslide', { c, slide: Math.min(dk.list.length - 1, si + 1) }); }
      if (phase === 'work') {
        if (near && (r.keep = (r.keep || 0) + dt) > 40) { r.keep = 0; this.say(T, pick(L.keep), 4); }
        const me = cl.handed?.some(q => q[0] === 'me');
        if (me && !r.thanked) { r.thanked = now; const f = this.G.state.look?.female ? 1 : 0; this.say(T, L.thanks[f].replace('{}', L.you[f]), 5); }
        if ((r.thanked && now - r.thanked > 25) || r.t > 900) { this.say(T, L.bye, 5); r.thanked = 0; S.local('botend', { c }); return; }
      }
      // you went away: after a minute the class ends
      r.away = near || G.social.seat?.s?.desk === c ? 0 : (r.away || 0) + dt; if (r.away > 60) { r.away = 0; r.thanked = 0; S.local('botend', { c }); return; }
    } else if (!cl) r.thanked = 0;
    if (phase === 'show' && s?.k === 'q' && shown > REVEAL && !r.okSaid) { r.okSaid = true; const h = r.kids.filter(k => k.hand); for (const k of r.kids) k.hand = false; if (near && h.length) this.say(pick(h), pick(L.ok), 2.5); if (near && !mine) setTimeout(() => this.say(T, L.yes, 2.5), 1200); }
    if (si !== r.okAt) { r.okAt = si; r.okSaid = false; }
    // pupils hand in their worksheets one after another
    if (phase === 'work') for (const k of r.kids) if (!k.done && r.t > k.due) { k.done = true; k.handT = 2.5; if (near) this.say(k, L.done[r.girls ? 1 : 0], 2.5); if (mine) S.local('bothand', { c, id: k.id, name: k.name }); }
    if (!near) return; // only the classroom you are in moves, the others stay as they are
    const [sx, sz] = r.screen;
    for (const k of r.kids) {
      k.t -= dt; if (k.handT) k.handT = Math.max(0, k.handT - dt);
      let mode = 'sit', tx = sx, tz = sz;
      if (phase === 'idle') { if (k.t < 0) { k.t = rnd(4, 12); k.talk = Math.random() < 0.35; if (k.talk && Math.random() < 0.25) this.say(k, pick(L.chat), 3); } if (k.talk) { mode = 'sittalk'; tx = k.x + (k.x < r.cx ? 1 : -1); tz = k.z; } }
      else if (phase === 'show') mode = k.hand ? 'sithand' : 'sit';
      else mode = k.handT ? 'sithand' : k.done ? 'sit' : 'sitwrite';
      const look = Math.max(-0.8, Math.min(0.8, wrap(Math.atan2(tx - k.x, tz - k.z) - k.yaw)));
      k.ch.update(dt, { mode, speed: 0, lookYaw: phase === 'work' && !k.done ? 0 : look });
    }
    if (T && T.ch.root.visible) {
      if (T.point) T.point = Math.max(0, T.point - dt);
      const want = T.point ? Math.atan2(sx - T.x, sz - T.z) : 0; T.yaw += wrap(want - T.yaw) * Math.min(1, dt * 5); T.ch.root.rotation.y = T.yaw;
      T.ch.update(dt, { mode: T.point ? 'point' : phase === 'show' ? 'talk' : 'move', speed: 0 });
    }
  }
  wordsOf(s) { return (s.k === 'p' ? s.b.join(' ') : s.k === 'r' ? s.r.flat().join(' ') : s.k === 'x' ? s.x.join(' ') : '').split(/\s+/).length; }
}
