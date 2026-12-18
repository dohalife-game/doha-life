// The lesson slides: one short presentation for each worksheet (data/slides.json, the same ids as data/lessons.json).
// The same drawing is used for the big screen in the classroom and for the slides you read on your own screen.
// Slides of Arabic, Islamic education, maths, science and history are in Arabic, English slides in English, like the
// worksheets. Kinds: t title, p points, r table, x examples (*word* is coloured), q quiz (the answer shows after a
// moment), e the last slide, added here: now do the worksheet.
export const REVEAL = 6; // seconds before the answer of a quiz slide shows
const COL = { arabic: '#1f6f8b', islamic: '#2f7d4f', maths: '#6a3fa0', science: '#c2571a', history: '#8a1538', english: '#2563a8', seerah: '#1d6b5c' };
const FONT = '"Segoe UI", Tahoma, "Noto Sans Arabic", "Noto Naskh Arabic", Arial, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const WORDS = {
  ar: { end: 'أحسنتم! 👏', go: 'انتهى العرض. الآن حلّوا ورقة العمل على طاولاتكم ✏️', quiz: 'اختبر نفسك 🤔', think: 'فكّر… ستظهر الإجابة بعد قليل', abc: ['أ', 'ب', 'ج', 'د'] },
  en: { end: 'Well done! 👏', go: 'The slides are finished. Now do the worksheet on your desk ✏️', quiz: 'Quick quiz 🤔', think: 'Think… the answer will show in a moment', abc: ['A', 'B', 'C', 'D'] },
};
const AR = /[؀-ۿ]/;

// the slides of a lesson, with the last slide added; null when there are none
export function deckOf(S, les) {
  const d = les && S?.lessons?.[les.id]; if (!d?.slides?.length) return null;
  return { lang: d.lang === 'ar' ? 'ar' : 'en', rtl: d.lang === 'ar', color: COL[les.subject] || '#16324f', list: [...d.slides, { k: 'e' }] };
}
export const words = s => (s.k === 't' ? [s.t, s.s] : s.k === 'p' ? [s.t, ...s.b] : s.k === 'r' ? [s.t, ...s.r.flat()] : s.k === 'x' ? [s.t, ...s.x, s.n] : s.k === 'q' ? [s.q, ...s.o] : ['']).join(' ').split(/\s+/).filter(Boolean).length;
export const title = (deck, s) => s.k === 'e' ? WORDS[deck.lang].end : s.k === 'q' ? (s.t || WORDS[deck.lang].quiz) : s.t || '';

// draw slide i of the deck. o: { shown: seconds since the slide came up, foot: words for the bottom line, num: 'n / N' }
export function drawSlide(x, W, H, deck, i, o = {}) {
  const s = deck.list[Math.max(0, Math.min(deck.list.length - 1, i))], rtl = deck.rtl, Wd = WORDS[deck.lang], C = deck.color, k = W / 1280;
  const font = (px, w = 600) => { x.font = `${w} ${Math.round(px * k)}px ${FONT}`; };
  const dirOf = t => rtl || AR.test(t) ? 'rtl' : 'ltr';
  // one line at a place; align is 'start', 'end' or 'center', measured in the direction of the slide
  const text = (t, px, y, align = 'start', col = '#1d2530', w = 600, X0 = 60 * k, X1 = W - 60 * k) => {
    font(px, w); x.fillStyle = col; x.direction = dirOf(t); x.textBaseline = 'middle';
    if (align === 'center') { x.textAlign = 'center'; x.fillText(t, (X0 + X1) / 2, y); return; }
    const right = (align === 'start') === rtl; x.textAlign = right ? 'right' : 'left'; x.fillText(t, right ? X1 : X0, y);
  };
  const wrap = (t, maxW) => { const out = []; let l = ''; for (const w of String(t).split(/\s+/)) { const n = l ? l + ' ' + w : w; if (l && x.measureText(n).width > maxW) { out.push(l); l = w; } else l = n; } if (l) out.push(l); return out; };
  // a line with *coloured* words: pieces laid out in reading order
  const rich = (t, px, y, X0, X1, col = '#1d2530', hl = C, w = 600) => {
    const parts = String(t).split('*').map((p, j) => ({ p, hl: j % 2 === 1 })).filter(q => q.p); let size = px;
    const width = () => parts.reduce((a, q) => { font(size, q.hl ? 800 : w); return a + x.measureText(q.p).width; }, 0);
    while (width() > X1 - X0 && size > 22) size -= 2;
    const d = dirOf(t), tot = width(); let at = d === 'rtl' ? (X0 + X1 + tot) / 2 : (X0 + X1 - tot) / 2;
    for (const q of parts) { font(size, q.hl ? 800 : w); x.fillStyle = q.hl ? hl : col; x.direction = d; x.textBaseline = 'middle'; const pw = x.measureText(q.p).width;
      if (d === 'rtl') { x.textAlign = 'right'; x.fillText(q.p, at, y); at -= pw; } else { x.textAlign = 'left'; x.fillText(q.p, at, y); at += pw; } }
  };
  const box = (x0, y0, w, h, r, fill, stroke) => { x.beginPath(); x.roundRect(x0, y0, w, h, r); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = 2 * k; x.stroke(); } };
  x.save(); x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, W, H);
  // the bottom line: who is teaching, and the number of the slide
  x.fillStyle = '#e9edf2'; x.fillRect(0, H - 50 * k, W, 50 * k); x.fillStyle = C; x.fillRect(0, H - 50 * k, W, 4 * k);
  if (o.foot) text(o.foot, 24, H - 24 * k, 'start', '#4a5562', 600);
  if (o.num) { font(24, 700); x.fillStyle = '#4a5562'; x.direction = 'ltr'; x.textAlign = rtl ? 'left' : 'right'; x.fillText(o.num, rtl ? 40 * k : W - 40 * k, H - 24 * k); }
  const top = 130 * k, bot = H - 70 * k;
  const band = t => { x.fillStyle = C; x.fillRect(0, 0, W, 108 * k); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, 100 * k, W, 8 * k); let px = 50; font(px, 700); while (x.measureText(t).width > W - 120 * k && px > 26) font(px -= 2, 700); text(t, px, 52 * k, 'start', '#ffffff', 700); };
  const note = n => { if (!n) return bot; font(28, 600); const ls = wrap(n, W - 200 * k).slice(0, 2), h = (ls.length * 38 + 26) * k, y0 = bot - h; box(70 * k, y0, W - 140 * k, h, 16 * k, '#fff4d6', '#e8c46a'); ls.forEach((l, j) => text(l, 28, y0 + (32 + j * 38) * k, 'center', '#5a4510', 600)); return y0 - 16 * k; };

  if (s.k === 't' || s.k === 'e') {
    x.fillStyle = C; x.fillRect(0, 0, W, 18 * k); x.fillRect(W * 0.3, 470 * k, W * 0.4, 6 * k);
    const big = s.k === 'e' ? '✏️' : s.i || '📘'; font(130, 400); x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'ltr'; x.fillStyle = '#000'; x.fillText(big, W / 2, 200 * k);
    const t = s.k === 'e' ? Wd.end : s.t; let px = 76; font(px, 800); while (x.measureText(t).width > W - 140 * k && px > 34) font(px -= 2, 800); text(t, px, 370 * k, 'center', C, 800);
    const sub = s.k === 'e' ? Wd.go : s.s; if (sub) { font(38, 600); wrap(sub, W - 220 * k).slice(0, 2).forEach((l, j) => text(l, 38, (540 + j * 52) * k, 'center', '#4a5562', 600)); }
  } else if (s.k === 'p') {
    band(s.t); const area = bot - top, X0 = 70 * k, X1 = W - 70 * k, ind = 56 * k; let px = 42, lines;
    for (; ; px -= 2) { font(px); lines = s.b.map(b => wrap(b, X1 - X0 - ind)); const h = lines.reduce((a, l) => a + l.length * px * 1.32 + px * 0.55, 0) * k; if (h <= area || px <= 24) break; }
    let y = top + (px * 0.7) * k; const tot = lines.reduce((a, l) => a + l.length * px * 1.32 + px * 0.55, 0) * k; y += Math.max(0, (area - tot) / 2 - 10 * k);
    lines.forEach(ls => { const dx = rtl ? X1 - 16 * k : X0 + 16 * k; x.fillStyle = C; x.beginPath(); x.arc(dx, y, 9 * k, 0, Math.PI * 2); x.fill();
      ls.forEach((l, j) => text(l, px, y + j * px * 1.32 * k, 'start', '#1d2530', 600, X0 + (rtl ? 0 : ind), X1 - (rtl ? ind : 0))); y += (ls.length * px * 1.32 + px * 0.55) * k; });
    if (s.i) { font(90, 400); x.globalAlpha = 0.9; x.textAlign = 'center'; x.direction = 'ltr'; x.fillText(s.i, rtl ? 110 * k : W - 110 * k, bot - 70 * k); x.globalAlpha = 1; }
  } else if (s.k === 'r') {
    band(s.t); const end = note(s.n), X0 = 60 * k, X1 = W - 60 * k, tw = X1 - X0, c0 = tw * 0.4, rows = [s.h, ...s.r];
    let px = 36, cells, rh;
    for (; ; px -= 2) { font(px); cells = rows.map(r => [wrap(r[0], c0 - 30 * k).slice(0, 3), wrap(r[1], tw - c0 - 30 * k).slice(0, 3)]); rh = cells.map(c => (Math.max(c[0].length, c[1].length, 1) * px * 1.25 + px * 0.6) * k); if (rh.reduce((a, b) => a + b, 0) <= end - top || px <= 20) break; }
    let y = top; cells.forEach((c, j) => {
      const h = rh[j], head = j === 0; x.fillStyle = head ? C : j % 2 ? '#ffffff' : '#f1f4f8'; x.fillRect(X0, y, tw, h); x.strokeStyle = '#d5dbe2'; x.lineWidth = 1.5 * k; x.strokeRect(X0, y, tw, h);
      const a0 = rtl ? X1 - c0 : X0, a1 = rtl ? X1 : X0 + c0, b0 = rtl ? X0 : X0 + c0, b1 = rtl ? X1 - c0 : X1; x.beginPath(); x.moveTo(rtl ? X1 - c0 : X0 + c0, y); x.lineTo(rtl ? X1 - c0 : X0 + c0, y + h); x.stroke();
      const put = (ls, l0, l1, w, col) => ls.forEach((l, q) => text(l, px, y + h / 2 + (q - (ls.length - 1) / 2) * px * 1.25 * k, 'center', col, w, l0, l1));
      put(c[0], a0, a1, head ? 700 : 700, head ? '#ffffff' : C); put(c[1], b0, b1, head ? 700 : 500, head ? '#ffffff' : '#1d2530'); y += h;
    });
  } else if (s.k === 'x') {
    band(s.t); const end = note(s.n), n = s.x.length; let px = 46; font(px);
    const gap = Math.min(92, (end - top) / k / Math.max(1, n)); px = Math.min(px, gap * 0.62); const y0 = top + ((end - top) - n * gap * k) / 2 + gap * k / 2;
    s.x.forEach((l, j) => rich(l, px, y0 + j * gap * k, 80 * k, W - 80 * k));
  } else if (s.k === 'q') {
    band(title(deck, s)); const open = (o.shown || 0) >= REVEAL; let px = 44; font(px, 700); let ql = wrap(s.q, W - 160 * k); while (ql.length > 2 && px > 28) { font(px -= 2, 700); ql = wrap(s.q, W - 160 * k); }
    ql.forEach((l, j) => text(l, px, (175 + j * px * 1.25) * k, 'center', '#1d2530', 700));
    const n = s.o.length, bh = Math.min(84, 330 / n), y0 = 270 + (330 - n * bh) / 2, bw = Math.min(860, W / k - 220);
    s.o.forEach((t, j) => { const ok = open && j === s.a, dim = open && !ok, yy = (y0 + j * bh) * k, xx = (W - bw * k) / 2;
      box(xx, yy + 6 * k, bw * k, (bh - 14) * k, 18 * k, ok ? '#d8f5e1' : dim ? '#f1f3f5' : '#ffffff', ok ? '#1f9d55' : '#c9d1da');
      const lab = Wd.abc[j] + ' ', lx0 = xx + 30 * k, lx1 = xx + bw * k - 30 * k, cy = yy + bh * k / 2;
      text(lab, 34, cy, 'start', ok ? '#1f9d55' : C, 800, lx0, lx1); text(t + (ok ? '  ✓' : ''), 34, cy, 'center', dim ? '#9aa4ae' : '#1d2530', ok ? 800 : 600, lx0, lx1); });
    if (!open) text(Wd.think, 26, bot - 4 * k, 'center', '#8a929a', 500);
  }
  x.restore();
}
