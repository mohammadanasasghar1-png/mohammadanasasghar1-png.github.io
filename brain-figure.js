// The three figures of "Inside an AI's Brain": the brain over 22 days, one request step by step, and how a model forgets.
// Each figure sits in its own shadow root, so the website's styles and the figures' styles cannot touch each other.
// This script reads brain-data.json. That file works in whole days: every time in it is midnight, Eastern time, at the start
// of a calendar day, and no working turn and no clock time is in it. What a thread wrote, and what each model wrote on a day,
// is rounded to the nearest 5,000 tokens, and a desk reading to the nearest 1,000. Exact token totals exist only for the
// whole 22 days (D.facts), and thinking is counted there only: no thread and no day has a thinking count.
// Besides numbers, the file holds words written for this page: a letter for each AI model, the Covalent website's own headlines,
// short labels for nine rules and plain descriptions of tool calls.
(async function () {
'use strict';
// where a browser did not open the shadow roots while reading the page, open them here
document.querySelectorAll('[data-brain-figure]').forEach(h => { if (h.shadowRoot) return; const t = h.querySelector(':scope > template'); if (t) { h.attachShadow({mode: 'open'}).appendChild(t.content); t.remove(); } });
const ROOTS = [...document.querySelectorAll('[data-brain-figure]')].map(h => h.shadowRoot).filter(Boolean);
if (ROOTS.length < 3) return;
// $ and $$ look inside the figures only: first match in any figure, or all matches across the figures
const $ = (s, r) => { if (r) return r.querySelector(s); for (const x of ROOTS) { const e = x.querySelector(s); if (e) return e; } return null; };
const $$ = (s, r) => r ? [...r.querySelectorAll(s)] : ROOTS.flatMap(x => [...x.querySelectorAll(s)]);
// Covalent palette roles (every colour below is a palette colour)
const C = {ground: '#070707', plate: '#0a0d12', card: '#151a22', line: '#2a3340', line2: '#1d2630', ink: '#ffffff', soft: '#bfc6ce', mute: '#8d98a6',
  faint: '#6f7984', g700: '#4a5563', blue: '#5da1e6', amber: '#c98420', grey: '#8d98a6', loss: '#d64550', paper: '#e9edf1', accent: '#acd0f4', deep: '#0e2a4a', deep2: '#081a2e'};
const A = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; };
const FAMCOL = [C.blue, C.amber, C.grey];      // one colour for each group of models: A and D, B and C, and the small model E
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const fmt = n => Math.round(n).toLocaleString('en-US');
function words(n) {                      // 541 million, 21.3 million, 3.9 million, 377,037
  if (n >= 1e9) return (n / 1e9).toFixed(2) + ' billion';
  if (n >= 1e8) return Math.round(n / 1e6) + ' million';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + ' million';
  return fmt(n);
}
const SVGNS = 'http://www.w3.org/2000/svg';
function el(name, attrs, parent, text) {
  const e = document.createElementNS(SVGNS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
const esc = s => String(s).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

let D;
try { D = await (await fetch('brain-data.json')).json(); }
catch (e) {
  $$('.brainwrap, #tl, #rp, #saw, #cut, #birth').forEach(n => { const d = document.createElement('p'); d.className = 'err'; d.textContent = 'The data file did not load, so this figure is empty. The text and the numbers on this page do not depend on it.'; n.replaceWith(d); });
  return;
}
const TH = D.threads, WK = D.work, DL = D.daily, RD = D.reads, NO = D.notes, CH = D.chats, RU = D.rules, CP = D.comp, DY = D.days, M = D.meta, F = D.facts;
// the clock counts seconds from midnight, Eastern time, at the start of the first day on record, and runs to the last second of the last day
const DAY = 86400, T_FIRST = M.first, T_LAST = M.last + DAY - 1, LIMIT = M.limit, THRESH = M.threshold, CUT = M.cut;
const fam = m => D.models[m].group;        // 0, 1 or 2: the colour group of a model
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayNo = iso => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(+M.day0.slice(0, 4), +M.day0.slice(5, 7) - 1, +M.day0.slice(8, 10))) / 864e5);   // whole days from the first day on record to a date
const dayOf = t => Math.floor(t / DAY) * DAY, endOfDay = t => dayOf(t) + DAY - 1;
const dOf = t => new Date(Date.UTC(+M.day0.slice(0, 4), +M.day0.slice(5, 7) - 1, +M.day0.slice(8, 10)) + dayOf(t) * 1000);
const fDate = t => { const d = dOf(t); return MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); };   // the date only: no time in the file is finer than a day
const fWeek = t => WEEK[dOf(t).getUTCDay()];
// a thread's token count as the file gives it: rounded to the nearest 5,000, with 0 standing for "under 5,000"
const some = v => v === 0 ? 'under ' + fmt(M.band) : 'about ' + words(v);
const tab = v => v === 0 ? 'under ' + fmt(M.band) : fmt(v);

// ---------------------------------------------------------------- index the data
// A row of D.work is [thread, day, model, finished, cut-off]: what one thread wrote on one day, and the model that ran it that day.
// "finished" was written in turns that finished; "cut-off" in stretches of turns that were cut off, of which only a total is on record.
// Both are rounded (see `some`), and null where the thread wrote nothing of that kind that day. A turn counts, whole, on the day it began.
TH.forEach((t, i) => { t.i = i; t.rows = []; t.cp = []; t.pts = []; t.ev = new Map(); });
// The file does not say which main-chat session started which thread, and holds no count of threads per session.
// A session carries no size of its own either (tokens written or re-read, clearings) and no model: only the day it began.
// What the sessions wrote is one total for all of them, F.out_chats.
// D.daily is [day, [[model, finished, cut-off], ...]]: counts over ALL threads for one day, model by model. They are rounded
// like a thread's own counts (nearest 5,000; 0 = under 5,000; null = none of that kind), and a model is listed only on a day it wrote on.
// A day's total here (o.out) is the sum of those rounded counts, which is what a bar of the timeline shows.
const DAYS = DL.map(r => { const o = {t: r[0], fin: [0, 0, 0], cut: [0, 0, 0], out: 0, models: []};
  for (const m of r[1]) { o.fin[fam(m[0])] += m[1] || 0; o.cut[fam(m[0])] += m[2] || 0; o.out += (m[1] || 0) + (m[2] || 0); o.models.push(m[0]); } return o; });
const ALL_OUT = F.out_by_model.reduce((a, b) => a + b, 0);       // exact, for the whole record: every token written in threads
const DAT = new Map(DAYS.map(d => [d.t, d]));          // day -> that day's totals
const AT = new Map();                     // day -> that day's rows
// beat and amp are for the playback only. beat: when in its day a thread's pulse is drawn (the file does not say when in a day anything happened).
// amp: how strong the pulse is, from how much the thread wrote that day (its rounded count, on a scale that grows by steps of ten:
// weakest under 5,000 tokens, full strength from a million). It says nothing about thinking, which the file counts for the whole 22 days only.
const ROWS = WK.map(r => { const o = {t: r[1], th: TH[r[0]], model: r[2], fam: fam(r[2]), fin: r[3], cut: r[4], out: (r[3] || 0) + (r[4] || 0), cutOnly: r[3] == null};
  o.beat = Math.floor(DAY * (0.06 + 0.86 * ((r[0] * 0.6180339887 + r[1] / DAY * 0.37) % 1))); o.amp = clamp(Math.log10(o.out / M.band + 1) / Math.log10(1e6 / M.band + 1), 0.08, 1);
  o.th.rows.push(o); if (!AT.has(o.t)) AT.set(o.t, []); AT.get(o.t).push(o); return o; });
// what a thread wrote on one day, in words
const wroteOn = r => r.cutOnly ? 'wrote ' + some(r.cut) + ' tokens on this day, all in cut-off turns' : 'wrote ' + some(r.fin) + ' tokens on this day' + (r.cut == null ? '' : ' in finished turns and ' + some(r.cut) + ' in cut-off turns');
// what is on record about a desk on one day: its clearings, [thread, day, before, after, 1 if inside a cut-off stretch], then at most one reading, [thread, day, tokens]
const evOf = (t, h) => { if (!t.ev.has(h)) t.ev.set(h, []); return t.ev.get(h); };
CP.forEach(c => { const t = TH[c[0]]; t.cp.push(c); evOf(t, c[1]).push(c); });
RD.forEach(r => evOf(TH[r[0]], r[1]).push(r));
// The desk over time. A point is [time, tokens, kind, hold, marker]:
// kind 0 = the last reading of a day (rounded to the nearest 1,000), 2 = count just before a clearing, 3 = count just after it,
// 4 = drawn only (the last value, carried to a moment that has no count of its own). hold 1 = the value stays flat up to this point.
// Inside a day the file gives only the order "clearings, then the last reading", so the picture spaces them evenly through the day.
TH.forEach(t => {
  const days = [...new Set([...t.rows.map(r => r.t), ...t.ev.keys()])].sort((a, b) => a - b); let last = null, prev = null;
  for (const h of days) { const E = t.ev.get(h) || [], cl = E.filter(e => e.length > 3), rd = E.find(e => e.length === 3);
    if (E.length && last == null) t.pts.push([h, 0, 4, 0]);                                // a new desk is drawn filling from empty through its first day
    else if (E.length && prev !== h - DAY) t.pts.push([h, last, 4, 1]);                   // quiet before this day: flat up to its start
    cl.forEach((c, k) => { c.at = h + Math.round(DAY * (k + 1) / (cl.length + 1)); t.pts.push([c.at, c[2], 2, 0, c], [c.at, c[3], 3, 0, c]); last = c[3]; });
    if (rd) { t.pts.push([h + DAY - 1, rd[2], 0, 0]); last = rd[2]; }
    prev = h; }
  t.fam = t.model == null ? 0 : fam(t.model);
});
function ctxAt(t, now) {                 // draw = value for the picture, read = the last reading or clearing count on record
  const p = t.pts;
  if (!p.length) return now >= t.created && t.ctx != null ? {draw: t.ctx, read: t.ctx} : {draw: 0, read: null};
  if (now < p[0][0]) return {draw: 0, read: null};
  let lo = 0, hi = p.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p[m][0] <= now) lo = m; else hi = m - 1; }
  const a = p[lo], b = p[lo + 1]; let v = a[1];
  if (b && !b[3] && b[0] > a[0]) v = a[1] + (b[1] - a[1]) * (now - a[0]) / (b[0] - a[0]);
  let read = null;
  for (let k = lo; k >= 0; k--) if (p[k][2] < 4) { read = p[k][1]; break; }
  return {draw: v, read};
}
function rowAt(t, now) { let r = null; for (const x of t.rows) { if (x.t > now) break; r = x; } return r; }   // the thread's latest day with tokens on record, at or before now
const inDay = (r, now) => !!r && r.t === dayOf(now);
const share = (r, now) => clamp((now + 1 - r.t) / DAY, 0, 1);       // how far the clock is through that day: the file does not say when in a day a token was written
function lastAct(t, now) { const r = rowAt(t, now); return r ? Math.min(now, r.t + DAY) : t.created; }
const noteSave = (n, now) => { let r = n.sz[0]; for (const x of n.sz) if (x[0] <= now) r = x; return r; };   // the latest save on record at or before now: [time, bytes]
const noteLinks = (n, now) => n.l0 && now < n.upd ? n.l0 : n.links;
const frontAt = now => { for (let k = 0; k < DY.length; k++) if (DY[k].t0 <= now && now < DY[k].t1) return k; return -1; };   // DY = Covalent's public front pages, one per day that had one
const dayName = di => 'Dec ' + (+DY[di].date.slice(8));

// ---------------------------------------------------------------- state
const S = {now: T_LAST, playing: false, speed: 1, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, focus: null, follow: true,
  hover: null, pulses: [], flashes: [], lastTs: 0, focusAt: -1e9};
$('#calm').checked = S.calm;
const FIGS = $$('.fig');
const motionClass = () => FIGS.forEach(f => { f.classList.toggle('calm', S.calm); f.classList.toggle('motion', !S.calm); });
motionClass();
// one tooltip for all three figures, in a small shadow root of its own at the end of the page
const tipHost = document.createElement('div'); tipHost.setAttribute('data-brain-tip', ''); document.body.appendChild(tipHost);
const tipRoot = tipHost.attachShadow({mode: 'open'});
tipRoot.innerHTML = '<style>.tip{position:fixed;z-index:9999;pointer-events:none;background:#151a22;border:1px solid #2a3340;border-radius:10px;padding:10px 12px;font:400 14px/1.4 "Source Sans 3","Segoe UI",system-ui,sans-serif;color:#bfc6ce;text-align:left;width:max-content;max-width:min(300px,78vw);box-shadow:0 8px 28px rgba(7,7,7,.6)}.tip b{color:#ffffff;font-weight:600;display:block;margin-bottom:2px}.tip .num{color:#ffffff;font-family:"Roboto Flex","Source Sans 3",system-ui,sans-serif;font-variant-numeric:tabular-nums}.tip q{font-style:italic}.tip .mute{color:#8d98a6}</style><div class="tip" hidden></div>';
const tipEl = tipRoot.querySelector('.tip');
function showTip(html, x, y) {
  tipEl.innerHTML = html; tipEl.hidden = false;
  const r = tipEl.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  let lx = x + 14, ly = y + 14;
  if (lx + r.width > vw - 8) lx = Math.max(8, x - r.width - 14);
  if (ly + r.height > vh - 8) ly = Math.max(8, y - r.height - 14);
  tipEl.style.left = lx + 'px'; tipEl.style.top = ly + 'px';
}
const hideTip = () => { tipEl.hidden = true; };
let focusTip = null;   // while a front-page dot has the keyboard focus: the function that places its tip again

// ---------------------------------------------------------------- Fig. 1 geometry
const cv = $('#brain'), cx = cv.getContext('2d'); let W = 0, H = 0, DPR = 1, G = null;
if (!cx.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
const sp = x => x > 0 ? x : 0;
function fshape(u, v) {                   // u > 0 is the outer side of a hemisphere, v < 0 is the front
  const w = 1 - 0.2 * sp(-v) * sp(-v) - 0.07 * sp(v) * sp(v), p = u < 0 ? 3.4 : 2.25;
  return Math.pow(Math.abs(u) / w, p) + Math.pow(Math.abs(v), 2.25);
}
function rim(th) { let lo = 0, hi = 1.7; const c = Math.cos(th), s = Math.sin(th); for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (fshape(m * c, m * s) < 1) lo = m; else hi = m; } return lo; }
let UVAREA = 0; { let n = 0; const K = 160; for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const u = -1.2 + 2.4 * (i + .5) / K, v = -1.2 + 2.4 * (j + .5) / K; if (fshape(u, v) <= 1) n++; } UVAREA = n * (2.4 / K) * (2.4 / K); }
// rows of the unit hemisphere, used to spread items evenly over its area in front-to-back order
const PROFILE = (() => { const K = 240, rows = []; let acc = 0;
  for (let j = 0; j < K; j++) { const v = -1 + 2 * (j + .5) / K; if (fshape(0, v) >= 1) { rows.push([v, 0, 0, acc]); continue; }
    let lo = 0, hi = 1.6; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (fshape(m, v) < 1) lo = m; else hi = m; } const umax = lo;
    lo = 0; hi = 1.6; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (fshape(-m, v) < 1) lo = m; else hi = m; } const umin = -lo;
    acc += umax - umin; rows.push([v, umin, umax, acc]); }
  return {rows, total: acc}; })();
function anchorAt(frac, k) {             // frac = share of the area already used by earlier items, k = item number
  const R = PROFILE.rows, want = frac * PROFILE.total; let j = 0; while (j < R.length - 1 && R[j][3] < want) j++;
  const [v, umin, umax] = R[j], q = (k * 0.6180339887) % 1;
  return [umin + (umax - umin) * (0.1 + 0.8 * q), v * 0.93];
}
function pack(h, items, gap) {            // items: {r}; spreads them over hemisphere h in order, then pushes overlapping ones apart
  const n = items.length, tot = items.reduce((s, p) => s + p.r * p.r, 0); let acc = 0;
  items.forEach((p, k) => { const a = anchorAt((acc + p.r * p.r / 2) / tot, k); acc += p.r * p.r; p.xa = h.cx + h.sign * a[0] * h.rx; p.ya = h.cy + a[1] * h.ry; p.x = p.xa; p.y = p.ya; });
  const inside = p => { const m = 1 + (p.r + 2) / Math.min(h.rx, h.ry); return fshape(h.sign * (p.x - h.cx) / h.rx * m, (p.y - h.cy) / h.ry * m) <= 1; };
  const IT = 520;
  for (let it = 0; it < IT; it++) {
    const pull = it < IT * 0.6 ? 0.03 : it < IT * 0.85 ? 0.008 : 0;
    for (let i = 0; i < n; i++) { const a = items[i];
      for (let j = i + 1; j < n; j++) { const b = items[j]; let dx = b.x - a.x, dy = b.y - a.y; const min = a.r + b.r + gap;
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        let d = Math.hypot(dx, dy); if (d >= min) continue;
        if (d < 1e-6) { dx = ((i * 7 + j * 13) % 11) / 11 - 0.5 + 0.01; dy = ((i * 5 + j * 3) % 7) / 7 - 0.5 + 0.01; d = Math.hypot(dx, dy); }
        const wa = b.r * b.r / (a.r * a.r + b.r * b.r), push = (min - d) / d; a.x -= dx * push * wa; a.y -= dy * push * wa; b.x += dx * push * (1 - wa); b.y += dy * push * (1 - wa); } }
    for (const p of items) { if (pull) { p.x += (p.xa - p.x) * pull; p.y += (p.ya - p.y) * pull * 1.6; } let g = 0; while (!inside(p) && g++ < 40) { p.x = h.cx + (p.x - h.cx) * 0.985; p.y = h.cy + (p.y - h.cy) * 0.985; } }
  }
}
function layout() {
  const small = W < 560, pad = small ? 6 : 10, gapc = small ? 22 : Math.max(34, W * 0.05);
  const top = H * (small ? 0.118 : 0.125), bot = H * 0.842, rx = (W / 2 - gapc / 2 - pad) / 2, ry = (bot - top) / 2, cy = (top + bot) / 2;
  const Lh = {cx: pad + rx, cy, rx, ry, sign: -1}, Rh = {cx: W - pad - rx, cy, rx, ry, sign: 1};
  for (const h of [Lh, Rh]) {
    h.out = []; const K = 150;
    for (let k = 0; k < K; k++) { const th = k / K * Math.PI * 2, c = Math.cos(th), bump = 1 + 0.02 * Math.sin(9 * th + 1.1) * Math.sqrt(sp(c)) + 0.008 * Math.sin(23 * th) * sp(c);
      const r = rim(th) * bump; h.out.push([h.cx + h.sign * r * c * h.rx, h.cy + r * Math.sin(th) * h.ry]); }
  }
  const area = UVAREA * rx * ry, gap = small ? 1 : 1.6;
  // desks: every ring the same size, because every desk holds the same number of tokens
  const rT = Math.sqrt(0.6 * area / (Math.PI * TH.length));
  const tn = TH.map(() => ({r: rT}));
  pack(Rh, tn, gap);
  // notes: area by bytes
  const kb = Math.sqrt(0.46 * area / (Math.PI * NO.reduce((s, n) => s + n.bytes, 0)));
  const nn = NO.map(n => ({r: Math.max(small ? 1.8 : 2.6, kb * Math.sqrt(n.bytes)), kb}));
  pack(Lh, nn, gap);
  // main-chat chain: each session sits level with the desks of the threads that started on the day it began (a drawn
  // place: by date only). On a day when no thread started, it sits between the days before and after.
  const lvl = new Map(); TH.forEach((t, i) => { const a = lvl.get(t.created) || [0, 0]; a[0] += tn[i].y; a[1]++; lvl.set(t.created, a); });
  const lv = [...lvl.entries()].map(([d, a]) => [d, a[0] / a[1]]).sort((a, b) => a[0] - b[0]);
  const levelOf = d => { let lo = null, hi = null; for (const e of lv) { if (e[0] <= d) lo = e; if (e[0] >= d && !hi) hi = e; }
    if (lo && hi) return lo[0] === hi[0] ? lo[1] : lo[1] + (hi[1] - lo[1]) * (d - lo[0]) / (hi[0] - lo[0]); return (lo || hi || [0, (top + bot) / 2])[1]; };
  const cl = CH.map(c => levelOf(c.created)), cn = cl.map(y => ({x: W / 2, y}));     // cl: the level its date gives a session, before the diamonds are spaced apart
  const minGap = small ? 9 : 13, yLo = top + ry * 0.16, yHi = bot - ry * 0.12;
  for (let it = 0; it < 200; it++) {
    for (let k = 1; k < cn.length; k++) { const d = cn[k].y - cn[k - 1].y; if (d < minGap) { const m = (minGap - d) / 2; cn[k - 1].y -= m; cn[k].y += m; } }
    cn[0].y = Math.max(cn[0].y, yLo); cn[cn.length - 1].y = Math.min(cn[cn.length - 1].y, yHi);
  }
  const dialR = small ? Math.max(30, H * 0.058) : Math.min(W * 0.07, H * 0.072), dial = {x: W / 2, y: top + dialR * 0.2, R: dialR};
  const bedW = small ? W * 0.36 : W * 0.44, bed = {x0: W / 2 - bedW / 2, x1: W / 2 + bedW / 2, y0: H * 0.882, y1: H * 0.978};
  return {small, top, bot, L: Lh, R: Rh, rT, tn, nn, cn, cl, dial, bed, kb};
}
function placeLabels() {
  const g = G, put = (part, css) => { const b = $('.co[data-part="' + part + '"]'); b.style.cssText = ''; for (const k in css) b.style[k] = css[k]; };
  put('memory', {left: '1%', top: g.small ? '1%' : '2%'});
  put('context', {right: '1%', top: g.small ? '1%' : '2%'});
  put('instructions', {left: '50%', top: '0.4%'});
  put('threads', {left: '1%', bottom: g.small ? '3%' : '4%'});
  put('weights', {right: '1%', bottom: g.small ? '3%' : '4%'});
  $$('.co i').forEach(i => { i.style.display = g.small && !i.closest('[data-part="weights"]') ? 'none' : ''; });
}
function leaders() {                     // thin lines from the labels to the parts they name, as on an atlas plate
  const g = G, cr = cv.getBoundingClientRect(), L = [];
  const rc = part => { const r = $('.co[data-part="' + part + '"]').getBoundingClientRect(); return {l: r.left - cr.left, r: r.right - cr.left, t: r.top - cr.top, b: r.bottom - cr.top}; };
  const inward = (h, k, f) => { const p = h.out[k]; return [h.cx + (p[0] - h.cx) * f, h.cy + (p[1] - h.cy) * f]; };
  const m = rc('memory'), c = rc('context'), t = rc('threads'), w = rc('weights');
  L.push([m.l + 14, m.b + 2, ...inward(g.L, 128, 0.97)]);
  L.push([c.r - 14, c.b + 2, ...inward(g.R, 128, 0.97)]);
  L.push([t.r + 4, t.t + 10, W / 2 - 7, g.cn[g.cn.length - 2].y]);
  L.push([w.l - 4, (w.t + w.b) / 2, g.bed.x1 + 3, (w.t + w.b) / 2 > g.bed.y1 - 6 ? g.bed.y1 - 6 : Math.max(g.bed.y0 + 6, (w.t + w.b) / 2)]);
  g.leaders = L;
}
function resize() {
  const r = cv.getBoundingClientRect(); if (r.width < 10) return;
  DPR = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  G = layout(); placeLabels(); leaders(); draw();
}

// ---------------------------------------------------------------- Fig. 1 drawing
function blob(pts, sc, h) {
  cx.beginPath();
  const P = sc === 1 ? pts : pts.map(p => [h.cx + (p[0] - h.cx) * sc, h.cy + (p[1] - h.cy) * sc]), n = P.length;
  cx.moveTo((P[n - 1][0] + P[0][0]) / 2, (P[n - 1][1] + P[0][1]) / 2);
  for (let k = 0; k < n; k++) { const a = P[k], b = P[(k + 1) % n]; cx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  cx.closePath();
}
function diamond(x, y, r) { cx.beginPath(); cx.moveTo(x, y - r); cx.lineTo(x + r, y); cx.lineTo(x, y + r); cx.lineTo(x - r, y); cx.closePath(); }
function draw() {
  const g = G; if (!g) return; const now = S.now, c = cx, tnow = performance.now();
  c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, W, H); c.lineCap = 'round';
  // bedrock and stem (illustration)
  const b = g.bed, sx = W / 2;
  c.beginPath(); c.moveTo(sx - g.rT * 1.6, g.bot - g.L.ry * 0.1); c.lineTo(sx + g.rT * 1.6, g.bot - g.L.ry * 0.1); c.lineTo(sx + g.rT * 0.9, b.y0); c.lineTo(sx - g.rT * 0.9, b.y0); c.closePath();
  c.fillStyle = A(C.line2, 0.9); c.fill();
  c.beginPath(); c.roundRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 8); c.fillStyle = C.card; c.fill(); c.strokeStyle = C.line; c.lineWidth = 1; c.stroke();
  c.save(); c.clip(); c.strokeStyle = A(C.g700, 0.55); c.lineWidth = 1;
  for (let k = 1; k < 6; k++) { const yy = b.y0 + (b.y1 - b.y0) * k / 6; c.beginPath(); for (let x = b.x0; x <= b.x1; x += 6) { const y = yy + Math.sin(x * 0.05 + k * 1.7) * 1.6; x === b.x0 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
  c.restore();
  // which models wrote on this day (measured), drawn as lit letters on the slab
  const lit = new Set((DAT.get(dayOf(now)) || {models: []}).models);
  S.lit = [...lit].sort();
  c.font = '500 ' + (g.small ? 9.5 : 12) + 'px "Roboto Flex", sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'center';
  const names = D.models.map(m => m.name), rows = g.small ? [[0, 3], [1, 2], [4]] : [[0, 1, 2, 3, 4]];
  g.chips = [];
  rows.forEach((row, ri) => { const yy = b.y0 + (b.y1 - b.y0) * (ri + .5) / rows.length, step = (b.x1 - b.x0) / row.length;
    row.forEach((mi, k) => { const x = b.x0 + step * (k + .5), on = lit.has(mi);
      c.fillStyle = on ? FAMCOL[fam(mi)] : C.mute; if (on) { c.shadowColor = FAMCOL[fam(mi)]; c.shadowBlur = 10; }
      c.fillText(names[mi], x, yy); c.shadowBlur = 0; g.chips.push({x, y: yy, w: step, h: (b.y1 - b.y0) / rows.length, mi}); }); });
  // hemispheres
  for (const h of [g.L, g.R]) {
    blob(h.out, 1, h);
    const gr = c.createRadialGradient(h.cx, h.cy, 10, h.cx, h.cy, Math.max(h.rx, h.ry));
    gr.addColorStop(0, A(C.deep2, 0.95)); gr.addColorStop(1, A(C.plate, 0.6));
    c.fillStyle = gr; c.fill(); c.strokeStyle = A(C.blue, 0.42); c.lineWidth = 1.2; c.stroke();
    c.strokeStyle = A(C.blue, 0.09); c.lineWidth = 1; blob(h.out, 0.9, h); c.stroke(); blob(h.out, 0.78, h); c.stroke();
  }
  c.strokeStyle = A(C.mute, 0.5); c.fillStyle = A(C.mute, 0.9); c.lineWidth = 1;
  for (const l of g.leaders || []) { c.beginPath(); c.moveTo(l[0], l[1]); c.lineTo(l[2], l[3]); c.stroke(); c.beginPath(); c.arc(l[2], l[3], 2, 0, 7); c.fill(); }
  // fissure and its two date ends
  c.strokeStyle = A(C.mute, 0.28); c.setLineDash([2, 5]); c.beginPath(); c.moveTo(W / 2, g.cn[0].y - 10); c.lineTo(W / 2, g.cn[g.cn.length - 1].y + 10); c.stroke(); c.setLineDash([]);
  c.fillStyle = C.faint; c.font = (g.small ? 9 : 10.5) + 'px "Roboto Flex", sans-serif';
  c.fillText('DEC 4', W / 2, g.cn[0].y - (g.small ? 13 : 16)); c.fillText('DEC 26', W / 2, g.cn[g.cn.length - 1].y + (g.small ? 14 : 17));
  // compass dial: one tick per rule, the needle points at the newest
  const d = g.dial; let newest = -1;
  c.strokeStyle = A(C.mute, 0.5); c.lineWidth = 1; c.beginPath(); c.arc(d.x, d.y, d.R, Math.PI, Math.PI * 2); c.stroke();
  RU.forEach((r, k) => { const a = Math.PI + (k + .5) / RU.length * Math.PI, vis = r.t <= now; if (vis) newest = k;
    const r0 = d.R + 2, r1 = d.R + (vis ? (g.small ? 6 : 9) : 3);
    c.strokeStyle = vis ? A(C.ink, S.hover && S.hover.type === 'rule' && S.hover.i === k ? 1 : 0.8) : A(C.mute, 0.25); c.lineWidth = vis ? 1.2 : 1;
    c.beginPath(); c.moveTo(d.x + Math.cos(a) * r0, d.y + Math.sin(a) * r0); c.lineTo(d.x + Math.cos(a) * r1, d.y + Math.sin(a) * r1); c.stroke(); });
  if (newest >= 0) { const a = Math.PI + (newest + .5) / RU.length * Math.PI; c.strokeStyle = C.accent; c.lineWidth = 2; c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x + Math.cos(a) * (d.R - 4), d.y + Math.sin(a) * (d.R - 4)); c.stroke(); }
  c.fillStyle = C.accent; c.beginPath(); c.arc(d.x, d.y, 2.6, 0, 7); c.fill();
  // library: links, then notes (size, links and brightness as of the latest save on record at this moment)
  c.lineWidth = 0.8;
  NO.forEach((n, i) => { if (n.first > now) return; const p = g.nn[i];
    for (const j of noteLinks(n, now)) { if (NO[j].first > now) continue; const q = g.nn[j]; const hot = S.hover && S.hover.type === 'note' && (S.hover.i === i || S.hover.i === j);
      c.strokeStyle = A(C.paper, hot ? 0.7 : 0.13); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); } });
  NO.forEach((n, i) => { if (n.first > now) return; const p = g.nn[i], sv = noteSave(n, now);
    const bytes = sv[1], rf = Math.max(p.r > 3 ? 2.6 : 1.8, p.kb * Math.sqrt(bytes)), rc = Math.min(rf, p.kb * Math.sqrt(Math.min(bytes, CUT)));
    const fresh = Math.exp(-Math.max(0, now - sv[0]) / 86400 / 1.5), hot = S.hover && S.hover.type === 'note' && S.hover.i === i;
    if (rf > rc + 0.3) { c.beginPath(); c.arc(p.x, p.y, rf, 0, 7); c.fillStyle = A(C.loss, 0.2); c.fill(); c.strokeStyle = A(C.loss, 0.75); c.lineWidth = 1; c.stroke(); }
    c.beginPath(); c.arc(p.x, p.y, Math.max(1.2, rc), 0, 7); c.fillStyle = A(C.paper, hot ? 1 : 0.5 + 0.42 * fresh); c.fill();
    if (hot) { c.strokeStyle = C.ink; c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, rf + 2.5, 0, 7); c.stroke(); } });
  // main-chat chain: the sessions ran one after another, and the file gives the day each began, so the newest one begun is the lit one
  S.chatOn = -1;
  CH.forEach((co, k) => { if (co.created > now) return; const p = g.cn[k], on = k === CH.length - 1 || CH[k + 1].created > now, hot = S.hover && S.hover.type === 'chat' && S.hover.i === k, col = C.ink;
    if (on) S.chatOn = k;
    diamond(p.x, p.y, g.small ? 3.4 : 4.6); c.fillStyle = A(col, on ? 1 : 0.55); if (on) { c.shadowColor = col; c.shadowBlur = 9; } c.fill(); c.shadowBlur = 0;
    if (hot) { c.strokeStyle = C.ink; c.lineWidth = 1.5; diamond(p.x, p.y, (g.small ? 3.4 : 4.6) + 3); c.stroke(); } });
  // while playing, a white ring opens around a desk on the day its thread starts
  S.flashes = S.flashes.filter(f => tnow - f.t0 < 1300);
  for (const f of S.flashes) { const k = (tnow - f.t0) / 1300, q = g.tn[f.i]; c.strokeStyle = A(C.ink, 0.75 * (1 - k)); c.lineWidth = 1.4; c.beginPath(); c.arc(q.x, q.y, q.r + 2 + 9 * k, 0, 7); c.stroke(); }
  // desks
  let busy = 0;
  TH.forEach((t, i) => { if (t.created > now) return; const p = g.tn[i], r = p.r, hot = S.hover && S.hover.type === 'thread' && S.hover.i === i, foc = S.focus === i;
    if (t.missing) { const q = (r - 1) * 0.7; c.strokeStyle = A(C.mute, 0.8); c.lineWidth = 1; c.beginPath(); c.arc(p.x, p.y, r - 1, 0, 7); c.moveTo(p.x - q, p.y + q); c.lineTo(p.x + q, p.y - q); c.stroke(); if (hot) { c.strokeStyle = C.ink; c.beginPath(); c.arc(p.x, p.y, r + 2.5, 0, 7); c.stroke(); } return; }
    const u = rowAt(t, now), live = inDay(u, now), on = live || (t.self && now >= t.created), dash = live && u.cutOnly, col = FAMCOL[u ? u.fam : t.fam], v = ctxAt(t, now).draw;
    const rec = on ? 1 : Math.exp(-(now - lastAct(t, now)) / 86400 / 0.8);
    if (live) busy++;                                         // counted: threads with tokens on record on this day
    c.beginPath(); c.arc(p.x, p.y, r - 0.8, 0, 7); c.fillStyle = A(C.plate, 0.85); c.fill();
    if (dash) { c.setLineDash(g.small ? [2.2, 2] : [3.4, 2.8]); c.lineCap = 'butt'; }   // a day written only in cut-off turns
    c.strokeStyle = A(col, 0.3 + 0.6 * rec); c.lineWidth = on ? 1.6 : 1.1; c.stroke(); c.setLineDash([]); c.lineCap = 'round';
    const rd = (r - 2) * Math.sqrt(clamp(v / LIMIT, 0, 1));
    if (rd > 0.4) { c.beginPath(); c.arc(p.x, p.y, rd, 0, 7); c.fillStyle = A(col, 0.34 + 0.62 * rec); if (on && !S.calm) { c.shadowColor = col; c.shadowBlur = 12; } c.fill(); c.shadowBlur = 0; }
    let k = 0; for (const cp of t.cp) { if (cp.at > now) break; const a = -Math.PI / 2 + k * 0.22; const n0 = r - (g.small ? 1.5 : 2.6), n1 = r + (g.small ? 0.9 : 1.4); c.strokeStyle = C.loss; c.lineWidth = g.small ? 1 : 1.6; c.beginPath(); c.moveTo(p.x + Math.cos(a) * n0, p.y + Math.sin(a) * n0); c.lineTo(p.x + Math.cos(a) * n1, p.y + Math.sin(a) * n1); c.stroke(); k++; }
    if (foc || hot) { c.strokeStyle = hot ? C.ink : A(C.accent, 0.9); c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, r + 2.5, 0, 7); c.stroke(); } });
  S.busy = busy;
  // pulses: one for each thread on each day on which it wrote, wider and brighter the more it wrote that day
  S.pulses = S.pulses.filter(p => tnow - p.t0 < 1000);
  if (!S.calm) { c.globalCompositeOperation = 'lighter';
    for (const pu of S.pulses) { const k = (tnow - pu.t0) / 1000, p = g.tn[pu.i]; c.strokeStyle = A(pu.col, (1 - k) * (0.25 + 0.75 * pu.amp)); c.lineWidth = 1 + 2.4 * pu.amp * (1 - k); c.beginPath(); c.arc(p.x, p.y, p.r + k * p.r * (1.2 + 2.2 * pu.amp), 0, 7); c.stroke(); }
    c.globalCompositeOperation = 'source-over'; }
}

// ---------------------------------------------------------------- side cards
const elx = {date: $('#nowDate'), time: $('#nowTime'), head: $('#nowHead'), rule: $('#nowRule'), vT: $('#vThreads'), vB: $('#vBusy'), vBL: $('#vBusyL'), sD: $('#stampDate'), sT: $('#stampTime'), vN: $('#vNotes'), vR: $('#vRules'), vO: $('#vOut'), vC: $('#vComp'),
  dTitle: $('#dTitle'), dMeta: $('#dMeta'), dFill: $('#dFill'), dTok: $('#dTok'), dSpark: $('#dSpark'), dMore: $('#dMore'), dSpot: $('#dSpot')};
let lastDay = -99, lastRule = -99, lastFocus = -1, sparkFor = -1;
function side() {
  const now = S.now;
  elx.date.textContent = fDate(now); elx.time.textContent = fWeek(now); elx.sD.textContent = fDate(now); elx.sT.textContent = fWeek(now);
  const di = frontAt(now);
  if (di !== lastDay) { lastDay = di;
    elx.head.innerHTML = di < 0 ? '<b>Covalent\'s front page:</b> none for this day.' : '<b>Covalent\'s front page for ' + dayName(di) + ':</b> <a href="' + esc(DY[di].href) + '" target="_blank" rel="noopener">' + esc(DY[di].head) + '</a>'; }
  let nr = -1, nt = 0, nn = 0, out = 0, comp = 0;
  for (let k = 0; k < RU.length; k++) if (RU[k].t <= now) nr = k;
  if (nr !== lastRule) { lastRule = nr; let shown = -1; for (let k = 0; k <= nr; k++) if (RU[k].label) shown = k;   // only some rules are shown in words; the rest are a date and a count
    elx.rule.innerHTML = nr < 0 ? 'No rule yet.' : 'Newest rule: ' + fDate(RU[nr].t) + '.' + (shown < 0 ? '' : ' One of the ' + RU.filter(r => r.label).length + ' shown in words, from ' + fDate(RU[shown].t) + ': ' + esc(RU[shown].label)); }
  for (const t of TH) if (t.created <= now) nt++;
  for (const n of NO) if (n.first <= now) nn++;
  for (const d of DAYS) { if (d.t > now) break; out += d.out * share(d, now); }
  if (now >= T_LAST) out = ALL_OUT;         // the day totals are rounded, so they add up to a little more or less than the exact total; the last view shows the exact one
  for (const c of CP) if (c.at <= now) comp++;
  elx.vT.textContent = nt; elx.vB.textContent = S.busy || 0; elx.vBL.textContent = (S.busy === 1 ? 'thread' : 'threads') + ' that wrote on this day (most at one moment in the 22 days: ' + F.peak_parallel + ')'; elx.vN.textContent = nn; elx.vR.textContent = nr + 1; elx.vC.textContent = comp;
  elx.vO.textContent = out >= 1e6 ? (out / 1e6).toFixed(1) + ' M' : fmt(out);
  // desk in focus: the thread that wrote most recently, and among several on the same day the one that wrote the most. While playing, each desk is held for a moment so its card can be read.
  if (S.follow && (!S.playing || performance.now() - S.focusAt > 700)) {
    let best = null, bt = -1e18, bo = -1;
    for (const t of TH) { if (t.created > now || t.missing) continue; const u = rowAt(t, now), k = u ? u.t : t.created - 1e7, o = u ? u.out : 0; if (k > bt || (k === bt && o > bo)) { bt = k; bo = o; best = t.i; } }
    if (best != null && best !== S.focus) { S.focus = best; S.focusAt = performance.now(); }
  }
  if (S.focus == null) return;
  const t = TH[S.focus], u = rowAt(t, now), live = inDay(u, now), v = ctxAt(t, now), col = FAMCOL[u ? u.fam : t.fam];
  if (lastFocus !== S.focus) { lastFocus = S.focus; elx.dTitle.textContent = t.title; }
  const mname = D.models[u ? u.model : (t.model == null ? 0 : t.model)].name;
  const born = t.created <= now;
  elx.dMeta.textContent = (born ? mname + ' · started ' : 'Starts ') + fDate(t.created) + (live ? (u.cutOnly ? ' · this day in cut-off turns' : ' · wrote on this day') : '');
  elx.dFill.style.width = (100 * clamp(v.draw / LIMIT, 0, 1)).toFixed(2) + '%'; elx.dFill.style.background = col;
  elx.dTok.textContent = !born ? 'not started yet: 0' : v.read == null ? 'no reading yet' : fmt(v.read);
  let k = 0; for (const c of t.cp) if (c.at <= now) k++;
  const up = live ? wroteOn(u) : '';
  elx.dMore.textContent = t.self ? SELF_NOTE : 'Cleared ' + k + (k === 1 ? ' time' : ' times') + ' so far' + (t.cp.length ? ', of ' + t.cp.length : '') + '.' + (up ? ' It ' + up + '.' : '') +
    ' In all: ' + some(t.out) + ' tokens written on ' + t.rows.length + (t.rows.length === 1 ? ' day' : ' days') + ', ' + some(t.read) + ' re-read.';
  spark(t, now, col);
}
function spark(t, now, col) {
  const sv = elx.dSpark, p = t.pts.filter(x => x[2] < 4);
  if (sparkFor !== t.i) { sparkFor = t.i; sv.innerHTML = ''; if (p.length < 2) return;
    const X = k => 2 + 316 * k / (p.length - 1), Y = v => 70 - 64 * v / LIMIT;
    el('line', {x1: 0, x2: 320, y1: Y(THRESH), y2: Y(THRESH), stroke: C.loss, 'stroke-dasharray': '1 4', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke'}, sv);
    el('path', {d: p.map((q, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join(''), fill: 'none', stroke: C.g700, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke'}, sv);
    el('path', {id: 'sparkNow', d: '', fill: 'none', stroke: col, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke'}, sv);
    sv._p = p; sv._X = X; sv._Y = Y; }
  const q = sv._p; if (!q || q.length < 2) return; let n = 0; while (n < q.length && q[n][0] <= now) n++;
  const path = $('#sparkNow', sv); if (path) { path.setAttribute('d', q.slice(0, n).map((x, k) => (k ? 'L' : 'M') + sv._X(k).toFixed(1) + ' ' + sv._Y(x[1]).toFixed(1)).join('')); path.setAttribute('stroke', col); }
}

// ---------------------------------------------------------------- timeline
const tl = $('#tl'), scrub = $('#scrub'); let TLX = null;
const TA = T_FIRST - DAY * 0.4, TB = T_LAST + 1 + DAY * 0.4;
function buildTimeline() {
  const w = tl.getBoundingClientRect().width, h = 168; if (w < 10) return;
  const inUse = [...tl.querySelectorAll('.daydot')].indexOf(tl.getRootNode().activeElement);      // the dot that has the keyboard, if one has it
  tl.setAttribute('viewBox', '0 0 ' + w + ' ' + h); tl.innerHTML = '';
  const x = t => (t - TA) / (TB - TA) * w, inv = px => TA + clamp(px / w, 0, 1) * (TB - TA); TLX = {x, inv, w};
  // one bar per day: tokens written that day in finished turns by model family (3 values), then tokens of cut-off stretches by family (3 values)
  const top = 26, base = h - 32, max = Math.max(...DAYS.map(d => d.out)), slot = x(DAY) - x(0), nd = Math.round((T_LAST + 1 - T_FIRST) / DAY);
  const defs = el('defs', {}, tl);
  FAMCOL.forEach((col, f) => { const pat = el('pattern', {id: 'stripe' + f, width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'}, defs); el('line', {x1: 1, y1: 0, x2: 1, y2: 4, stroke: col, 'stroke-width': 1.7}, pat); });
  // axis: a line where each day begins, and its date where there is room
  const stepDays = slot < 22 ? 4 : slot < 46 ? 2 : 1;
  for (let dd = 0; dd <= nd; dd++) { const t = T_FIRST + dd * DAY, xx = x(t);
    el('line', {x1: xx, x2: xx, y1: top, y2: base + 4, stroke: C.line2, 'stroke-width': 1}, tl);
    if (dd < nd && dd % stepDays === 0 && xx + 40 < w) el('text', {x: xx + 3, y: h - 8, class: 'ax'}, tl, fDate(t)); }
  el('line', {x1: 0, x2: w, y1: base, y2: base, stroke: C.line, 'stroke-width': 1}, tl);
  el('text', {x: 4, y: top + 11, class: 'ax halo'}, tl, 'tallest bar: ' + words(max) + ' tokens in one day');
  const bw = slot;
  DAYS.forEach(d => { let y = base; const xx = x(d.t);
    d.fin.concat(d.cut).forEach((v, f) => { if (v <= 0) return; const hh = Math.max(1, v / max * (base - top - 4)); y -= hh;
      const a = {x: xx + 1, y, width: Math.max(1, bw - 2), height: Math.max(0.6, hh - 0.6), rx: Math.min(2, bw / 4)};
      if (f < 3) a.fill = FAMCOL[f]; else { a.fill = 'url(#stripe' + (f - 3) + ')'; a.stroke = FAMCOL[f - 3]; a['stroke-width'] = 0.7; }
      el('rect', a, tl); }); });
  // red ticks: one for each clearing of that day, evenly spaced across the day (the file does not say when in a day a clearing fell)
  const perDay = new Map(); for (const c of CP) perDay.set(c[1], (perDay.get(c[1]) || 0) + 1);
  for (const [d, n] of perDay) for (let k = 0; k < n; k++) { const xx = x(d + DAY * (k + 1) / (n + 1));
    el('line', {x1: xx, x2: xx, y1: base + 3, y2: base + 11, stroke: C.loss, 'stroke-width': clamp(slot / (n + 1) * 0.55, 0.5, 1.4)}, tl); }
  // one dot per day that had a front page on the Covalent website, at the middle of that day (Eastern time)
  DY.forEach((d, di) => { const mid = (Math.max(d.t0, TA) + Math.min(d.t1, TB)) / 2, xx = x(mid), name = dayName(di);
    const dot = el('g', {class: 'daydot', tabindex: 0, role: 'button', 'aria-label': 'Covalent front page for ' + name + ': ' + d.head}, tl);
    el('circle', {cx: xx, cy: 11, r: 8, fill: C.ink, 'fill-opacity': 0}, dot);
    el('circle', {cx: xx, cy: 11, r: 4, fill: C.ink}, dot);
    const tipHtml = '<b>Covalent\'s front page for ' + name + '</b>' + esc(d.head) + '<br><span class="mute">' + esc(d.line) + '</span>';
    const show = () => { if (!dot.isConnected) { focusTip = null; hideTip(); return; }   // the timeline was drawn again and this dot is gone
      const r = dot.getBoundingClientRect(); showTip(tipHtml, r.left, r.bottom); };
    dot.addEventListener('pointerenter', show); dot.addEventListener('focus', () => { focusTip = show; show(); });
    dot.addEventListener('pointerleave', () => { if (focusTip !== show) hideTip(); }); dot.addEventListener('blur', () => { if (focusTip === show) focusTip = null; hideTip(); });
    const go = () => { stop(); setNow(mid); show(); };
    dot.addEventListener('click', e => { e.stopPropagation(); go(); });
    dot.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
  el('line', {id: 'ph', x1: 0, x2: 0, y1: 4, y2: base + 12, stroke: C.accent, 'stroke-width': 2}, tl);
  el('circle', {id: 'phk', cx: 0, cy: 4, r: 4.5, fill: C.accent}, tl);
  scrub.min = STILL_MIN; scrub.max = T_LAST; scrub.step = DAY; playhead();
  if (inUse >= 0) tl.querySelectorAll('.daydot')[inUse].focus({preventScroll: true});             // drawn again: the same dot takes the keyboard back, and its headline with it
}
function playhead() { if (!TLX) return; const xx = TLX.x(S.now); const a = $('#ph'), b = $('#phk'); if (a) { a.setAttribute('x1', xx); a.setAttribute('x2', xx); b.setAttribute('cx', xx); } scrub.value = S.now; scrub.setAttribute('aria-valuetext', fDate(S.now)); }
let dragging = false, press = null;
const scrubTo = e => setNow(TLX.inv(e.clientX - tl.getBoundingClientRect().left));
tl.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.daydot')) return;
  press = {x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch'};
  if (!press.touch) { dragging = true; tl.setPointerCapture(e.pointerId); stop(); scrubTo(e); } });
tl.addEventListener('pointermove', e => { if (!press) return;
  if (!dragging && press.touch && Math.abs(e.clientX - press.x) > 6 && Math.abs(e.clientX - press.x) > Math.abs(e.clientY - press.y)) { dragging = true; stop(); try { tl.setPointerCapture(e.pointerId); } catch (err) { /* the browser took the gesture */ } }
  if (dragging) scrubTo(e); });
tl.addEventListener('pointerup', e => { if (press && press.touch && !dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) { stop(); scrubTo(e); } dragging = false; press = null; });
tl.addEventListener('pointercancel', () => { dragging = false; press = null; });
scrub.addEventListener('input', () => { stop(); setNow(+scrub.value); });

// ---------------------------------------------------------------- play
const RATE = (T_LAST - T_FIRST) / 85;      // seconds of record per second of play at normal speed
const STILL_MIN = T_FIRST + DAY - 1;       // a still view shows whole days: everything up to the end of the day it names
function render() { draw(); side(); playhead(); }
function setNow(t) { S.now = clamp(endOfDay(t), STILL_MIN, T_LAST); render(); }
function events(a, b) {                     // what the playback shows between a and b: each thread that wrote on a day pulses once during that day, and a ring opens around a desk on the day its thread starts
  if (S.calm) return; const tnow = performance.now();
  for (const r of ROWS) { if (r.t >= b) break; const at = r.t + r.beat; if (at >= a && at < b) S.pulses.push({i: r.th.i, t0: tnow, amp: r.amp, col: FAMCOL[r.fam]}); }
  for (const t of TH) if (t.created >= a && t.created < b) S.flashes.push({i: t.i, t0: tnow});
  if (S.pulses.length > 400) S.pulses.splice(0, S.pulses.length - 400);
}
let calmTimer = null;
function tick(ts) {
  if (!S.playing) return;
  const dt = Math.min(80, ts - S.lastTs); S.lastTs = ts; const prev = S.now;
  const quiet = !DAT.has(dayOf(prev));       // a day on which no thread wrote plays faster
  S.now = Math.min(T_LAST, prev + dt / 1000 * RATE * S.speed * (quiet ? 6 : 1));
  events(prev, S.now); render();
  if (S.now >= T_LAST) stop(); else requestAnimationFrame(tick);
}
function settle() { if (S.playing) return; if (S.pulses.length || S.flashes.length) { draw(); requestAnimationFrame(settle); } }
function play() {
  if (S.now >= T_LAST - DAY) S.now = T_FIRST;
  S.playing = true; S.follow = true; followBtn(); $('#play').textContent = '❚❚ Pause'; $('#play').setAttribute('aria-pressed', 'true');
  // reduced motion: one still view per day, each showing that day whole
  if (S.calm) { calmTimer = setInterval(() => { const nd = endOfDay(S.now + 1); if (nd >= T_LAST) { S.now = T_LAST; stop(); } else { S.now = nd; render(); } }, 900); return; }
  S.lastTs = performance.now(); requestAnimationFrame(tick);
}
function stop() { if (!S.playing) return; S.playing = false; clearInterval(calmTimer); S.now = clamp(endOfDay(S.now), STILL_MIN, T_LAST); $('#play').textContent = '▶ Play the 22 days'; $('#play').setAttribute('aria-pressed', 'false'); render(); requestAnimationFrame(settle); }
$('#play').addEventListener('click', () => S.playing ? stop() : play());
$('#speed').addEventListener('change', e => { S.speed = +e.target.value; });
$('#calm').addEventListener('change', e => { const was = S.playing; stop(); S.calm = e.target.checked; S.pulses = []; S.flashes = []; motionClass(); render(); if (was) play(); });
const dayStep = n => { stop(); setNow(dayOf(S.now) + n * DAY); };      // a still view of the day before or the day after
$('#prevDay').addEventListener('click', () => dayStep(-1));
$('#nextDay').addEventListener('click', () => dayStep(1));
$('#toFirst').addEventListener('click', () => { stop(); setNow(T_FIRST); });
// the day on which the most tokens were written in threads
const TOPDAY = DAYS.slice().sort((a, b) => b.out - a.out)[0];
$('#toBusy').addEventListener('click', () => { stop(); setNow(TOPDAY.t); });
$('#toEnd').addEventListener('click', () => { stop(); setNow(T_LAST); });
function followBtn() { const b = $('#follow'); b.textContent = S.follow ? 'Following the action' : 'Pinned. Follow the action again'; b.setAttribute('aria-pressed', S.follow); }
$('#follow').addEventListener('click', () => { S.follow = !S.follow; S.focusAt = 0; followBtn(); render(); });


// ---------------------------------------------------------------- hover and tap on the figure
function hit(mx, my) {
  const g = G; if (!g) return null; let best = null, bd = 1e9;
  const tryp = (type, i, x, y, r) => { const d = Math.hypot(mx - x, my - y) - r; if (d < 7 && d < bd) { bd = d; best = {type, i}; } };
  const now = S.now;
  TH.forEach((t, i) => { if (t.created <= now) tryp('thread', i, g.tn[i].x, g.tn[i].y, g.tn[i].r); });
  NO.forEach((n, i) => { if (n.first <= now) tryp('note', i, g.nn[i].x, g.nn[i].y, g.nn[i].r); });
  CH.forEach((c, i) => { if (c.created <= now) tryp('chat', i, g.cn[i].x, g.cn[i].y, 5); });
  const d = g.dial, dx = mx - d.x, dy = my - d.y, rr = Math.hypot(dx, dy);
  if (!best && dy <= 4 && rr > d.R - 8 && rr < d.R + 16) { let a = Math.atan2(dy, dx); if (a < 0) a += Math.PI * 2; const k = clamp(Math.floor((a - Math.PI) / Math.PI * RU.length), 0, RU.length - 1); if (RU[k].t <= now) best = {type: 'rule', i: k}; }
  if (!best) for (const ch of g.chips || []) if (Math.abs(mx - ch.x) < ch.w / 2 && Math.abs(my - ch.y) < ch.h / 2) best = {type: 'model', i: ch.mi};
  return best;
}
const SELF_NOTE = 'This thread read the records for this page. It was still at work then, so it has no finished turn of its own on record.';
function tipFor(h) {
  const now = S.now;
  if (h.type === 'thread') { const t = TH[h.i];
    if (t.missing) return '<b>' + esc(t.title) + '</b>Started ' + fDate(t.created) + '. The record of this thread could not be found, so nothing else is drawn for it.';
    const u = rowAt(t, now), live = inDay(u, now), v = ctxAt(t, now); let k = 0; for (const c of t.cp) if (c.at <= now) k++;
    return '<b>' + esc(t.title) + '</b>Started ' + fDate(t.created) + '<br>' + D.models[u ? u.model : t.model].name + (live ? ' · ' + wroteOn(u) : '') +
      '<br>On the desk at the last reading: <span class="num">' + (v.read == null ? 'no reading yet' : fmt(v.read)) + '</span> of ' + fmt(LIMIT) + ' tokens' + (t.cp.length ? '<br>Cleared <span class="num">' + k + '</span> ' + (k === 1 ? 'time' : 'times') + ' so far, of ' + t.cp.length : '') +
      (t.self ? '<br>' + SELF_NOTE : '<br>In all: ' + some(t.out) + ' tokens written on ' + t.rows.length + (t.rows.length === 1 ? ' day, ' : ' days, ') + some(t.read) + ' re-read' +
        (t.cut != null ? '<br>' + (t.cut === 0 ? 'Under ' + fmt(M.band) : 'About ' + words(t.cut)) + ' of the tokens written came in cut-off turns; only their total is on record' : '') +
        '<br><span class="mute">A thread\'s counts are rounded: tokens to the nearest ' + fmt(M.band) + ', a day\'s last desk reading to the nearest ' + fmt(M.desk) + '.</span>'); }
  if (h.type === 'note') { const n = NO[h.i], past = Math.max(0, n.bytes - CUT);
    return '<b>' + esc(n.label) + '</b><span class="num">' + fmt(n.bytes) + '</span> bytes on Dec 26' + (n.sz.length > 1 ? ' (' + fmt(n.sz[0][1]) + ' in the Dec 23 snapshot)' : '') +
      (past ? '<br><span class="num">' + fmt(past) + '</span> bytes (' + Math.round(100 * past / n.bytes) + '%) sit past the first ' + fmt(CUT) : '<br>Loads whole: within the first ' + fmt(CUT) + ' bytes') +
      '<br>First save on record: ' + fDate(n.first) + '. Only a note\'s last save is kept, so the note may be older' + (n.sz.length > 1 ? '<br>Saved again ' + fDate(n.upd) : '') + (n.gate ? '<br>The index says to read this note before a named kind of work.' : ''); }
  if (h.type === 'chat') { const c = CH[h.i];
    return '<b>Main-chat session ' + (h.i + 1) + ' of ' + CH.length + '</b>Began ' + fDate(c.created) +
      '<br><span class="mute">A session is shown by the day it began and nothing else. Together the ' + CH.length + ' sessions wrote <span class="num">' + words(F.out_chats) + '</span> tokens.</span>'; }
  if (h.type === 'rule') { const r = RU[h.i]; return '<b>Rule ' + (h.i + 1) + ' of ' + RU.length + '</b>' + fDate(r.t) + (r.label ? '<br>' + esc(r.label) + '<br><span class="mute">In short plain words written for this page, not the founder\'s own wording.</span>' : '<br>Its wording is not shown.'); }
  if (h.type === 'model') { const o = F.out_by_model[h.i], tot = F.out_by_model.reduce((a, b) => a + b, 0);
    return '<b>' + D.models[h.i].name + '</b><span class="num">' + words(o) + '</span> tokens written in threads over the 22 days, cut-off turns included: ' + (100 * o / tot).toFixed(1) + '% of ' + words(tot) + '<br>Its letter lights up on every day on which it wrote in a thread (measured day by day). The slab itself is an illustration of the weights.'; }
  return '';
}
function onMove(e) { const r = cv.getBoundingClientRect(), h = hit(e.clientX - r.left, e.clientY - r.top); const same = h && S.hover && h.type === S.hover.type && h.i === S.hover.i;
  S.hover = h; cv.style.cursor = h ? 'pointer' : ''; if (h) showTip(tipFor(h), e.clientX, e.clientY); else hideTip(); if (!same && !S.playing) draw(); }
cv.addEventListener('pointermove', onMove);
cv.addEventListener('pointerleave', () => { S.hover = null; hideTip(); if (!S.playing) draw(); });
cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(), h = hit(e.clientX - r.left, e.clientY - r.top);
  if (h && h.type === 'thread' && !TH[h.i].missing) { S.focus = h.i; S.follow = false; followBtn(); render(); }
  if (h) { S.hover = h; showTip(tipFor(h), e.clientX, e.clientY); draw(); } else { S.hover = null; hideTip(); draw(); } });
addEventListener('scroll', () => { if (focusTip) focusTip(); else hideTip(); }, {passive: true});   // reaching a dot with the Tab key can scroll the page: its tip then moves with it
$$('.co').forEach(b => b.addEventListener('click', () => { const card = document.getElementById('part-' + b.dataset.part); if (!card) return;   // the nine cards are ordinary page blocks, outside the figures
  // a card taller than the window starts under the top bar; any other card comes to the middle
  document.querySelectorAll('.x2 .hot').forEach(p => p.classList.remove('hot')); card.classList.add('hot'); card.scrollIntoView({behavior: S.calm ? 'auto' : 'smooth', block: card.offsetHeight > innerHeight - 200 ? 'start' : 'center'}); card.setAttribute('tabindex', '-1'); card.focus({preventScroll: true}); }));

// ---------------------------------------------------------------- hands and tables
{ const box = $('#hands'), mx = Math.max(...D.tools.fam.map(f => f.n)), tc = D.tools.tool_calls;
  box.innerHTML = D.tools.fam.map(f => '<div class="hand"><span>' + esc(f.name) + '</span><b class="num">' + fmt(f.n) + '</b><span class="bar"><i style="width:' + (100 * f.n / mx).toFixed(1) + '%"></i></span><small>' + (100 * f.n / tc).toFixed(f.n / tc < 0.1 ? 1 : 0) + '% of the ' + fmt(tc) + ' calls. ' + (f.top.length ? 'Most common: ' + f.top.map(t => esc(t[0]) + ' ' + t[1]).join(' · ') : 'Covers ' + esc(f.note) + '.') + '</small></div>').join('');
  const tt = $('#tThreads'); let h = '<thead><tr><th class="n">#</th><th>Started</th><th>Model at last reading</th><th class="n">Days with writing</th><th class="n">Tokens written</th><th class="n">Of those, in cut-off turns</th><th class="n">Tokens re-read</th><th class="n">On the desk at last reading</th><th class="n">Clearings</th></tr></thead><tbody>';
  TH.forEach((t, i) => { h += '<tr><td class="n">' + (i + 1) + '</td><td>' + fDate(t.created) + '</td>' + (t.missing ? '<td colspan="7">record not found</td>' :
    '<td>' + D.models[t.model].name + '</td><td class="n">' + (t.self ? 'in progress' : t.rows.length) + '</td><td class="n">' + tab(t.out) + '</td><td class="n">' + (t.cut == null ? '0' : tab(t.cut)) + '</td><td class="n">' + tab(t.read) + '</td><td class="n">' + fmt(t.ctx) + '</td><td class="n">' + t.cp.length + '</td>') + '</tr>'; });
  tt.innerHTML = h + '</tbody>';
  const tn = $('#tNotes'); h = '<thead><tr><th class="n">#</th><th class="n">Bytes, Dec 26</th><th class="n">Bytes past the first ' + fmt(CUT) + '</th><th>First save on record</th><th>Saved again</th></tr></thead><tbody>';
  NO.forEach((n, i) => { h += '<tr><td class="n">' + (i + 1) + '</td><td class="n">' + fmt(n.bytes) + '</td><td class="n">' + fmt(Math.max(0, n.bytes - CUT)) + '</td><td>' + fDate(n.first) + '</td><td>' + (n.sz.length > 1 ? fDate(n.upd) : '') + '</td></tr>'; });
  tn.innerHTML = h + '</tbody>'; }

// ---------------------------------------------------------------- Fig. 2: one thought, call by call
const RP = D.replay; let rpSel = 0, rpTimer = null;
function buildReplay() {
  const sv = $('#rp'), w = sv.getBoundingClientRect().width; if (w < 10) return; const n = RP.calls.length, small = w < 520;
  const mL = small ? 34 : 46, mR = 6, hT = 64, hD = 170, hK = 58, top = small ? 46 : 30, h = top + hT + 32 + hD + 12 + hK + 26;
  sv.setAttribute('viewBox', '0 0 ' + w + ' ' + h); sv.style.height = h + 'px'; sv.innerHTML = '';
  const cw = (w - mL - mR) / n, X = k => mL + cw * k, maxT = Math.max(...RP.calls.map(c => c.think)), maxD = 200000;
  const y0 = top + hT, y1 = y0 + 32 + hD, y2 = y1 + 12;
  el('text', {x: w - mR, y: small ? 12 : top - 14, class: 'ax', 'text-anchor': 'end'}, sv, 'thinking time in each call, seconds');
  el('text', {x: w - mR, y: y0 + 18, class: 'ax', 'text-anchor': 'end'}, sv, 'tokens on the desk at each call');
  el('text', {x: w - mR, y: y2 + 8, class: 'ax', 'text-anchor': 'end'}, sv, 'tool calls made by each call');
  for (const v of [0, 100000, 200000]) { const yy = y1 - v / maxD * hD; el('line', {x1: mL, x2: w - mR, y1: yy, y2: yy, stroke: C.line2}, sv); el('text', {x: mL - 4, y: yy + 4, class: 'ax', 'text-anchor': 'end'}, sv, v ? v / 1000 + 'k' : '0'); }
  el('line', {x1: mL, x2: w - mR, y1: y0, y2: y0, stroke: C.line2}, sv);
  el('text', {x: mL - 4, y: top + 4, class: 'ax', 'text-anchor': 'end'}, sv, Math.round(maxT / 1000) + ' s');
  RP.calls.forEach((c, k) => { const g = el('g', {class: 'rpc', 'data-k': k}, sv), bx = X(k) + 1, bw = Math.max(2, cw - 2.5);
    if (c.think) { const hh = Math.max(2, c.think / maxT * (hT - 6)); el('rect', {x: bx, y: y0 - hh, width: bw, height: hh, fill: C.accent, rx: 2}, g); }
    const hr = c.reread / maxD * hD, hf = Math.max(1.5, c.fresh / maxD * hD);
    el('rect', {x: bx, y: y1 - hr, width: bw, height: Math.max(0, hr - 1), fill: C.g700}, g);
    el('rect', {x: bx, y: y1 - hr - hf, width: bw, height: hf, fill: C.paper, rx: 1.5}, g);
    c.tools.forEach((t, j) => el('circle', {cx: bx + bw / 2, cy: y2 + 20 + j * 9, r: Math.min(3.4, bw / 2.4), fill: C.soft}, g));
    if (k % (small ? 5 : 2) === 0 || k === n - 1) el('text', {x: bx + bw / 2, y: h - 6, class: 'ax', 'text-anchor': 'middle'}, sv, k + 1);
    const hitr = el('rect', {x: X(k), y: top - 6, width: cw, height: h - top - 14, fill: C.ink, 'fill-opacity': 0, class: 'rph'}, g);
    hitr.addEventListener('click', () => { rpStop(); rpShow(k); }); });
  const ix = X(RP.steer_after_call) - 0.5; el('line', {x1: ix, x2: ix, y1: top - 8, y2: y1, stroke: C.ink, 'stroke-dasharray': '2 3'}, sv);
  el('text', {x: ix + 5, y: top - 14, class: 'ax hi'}, sv, 'the founder adds a short steer');
  el('rect', {id: 'rpsel', x: 0, y: top - 6, width: cw, height: h - top - 14, fill: 'none', stroke: C.accent, 'stroke-width': 1.5, rx: 4, 'pointer-events': 'none'}, sv);
  sv._X = X; rpShow(rpSel);
}
function rpShow(k) {
  rpSel = k; const c = RP.calls[k], sv = $('#rp'); const s = $('#rpsel'); if (s && sv._X) s.setAttribute('x', sv._X(k));
  $('#rpN').textContent = 'Call ' + (k + 1) + ' of ' + RP.calls.length; $('#rpWhen').innerHTML = '+' + c.t.toFixed(1) + ' s <small>after the request</small>';
  $('#rpRead span').innerHTML = (k ? 'Re-read <span class="num">' + fmt(c.reread) + '</span> tokens already on the desk' : 'Read <span class="num">' + fmt(c.reread) + '</span> tokens from the cache, text stored before this thread began,') + ' and took in <span class="num">' + fmt(c.fresh) + '</span> new ones. Desk: ' + fmt(c.ctx) + ' of ' + fmt(LIMIT) + '.';
  const th = $('#rpThink'); th.classList.toggle('off', !c.think); $('span', th).innerHTML = c.think ? 'Thought for <span class="num">' + (c.think / 1000).toFixed(1) + '</span> s. The record keeps the time, not the words.' : 'No thinking block recorded for this call.';
  const act = $('#rpAct'); act.classList.toggle('off', !c.tools.length); $('span', act).innerHTML = c.tools.length ? '<ul>' + c.tools.map(t => '<li><b style="color:#ffffff;font-weight:600">' + esc(t[0]) + ':</b> ' + esc(t[1]) + '</li>').join('') + '</ul>' : 'No tool call.';
  const say = $('#rpSay'); say.classList.toggle('off', !c.said); $('span', say).innerHTML = c.said ? esc(c.said) : 'No message in this call.';
}
function rpStop() { clearInterval(rpTimer); rpTimer = null; $('#rpPlay').textContent = '▶ Play the calls'; $('#rpPlay').setAttribute('aria-pressed', 'false'); }
$('#rpPrev').addEventListener('click', () => { rpStop(); rpShow((rpSel + RP.calls.length - 1) % RP.calls.length); });
$('#rpNext').addEventListener('click', () => { rpStop(); rpShow((rpSel + 1) % RP.calls.length); });
$('#rpPlay').addEventListener('click', () => { if (rpTimer) return rpStop(); if (rpSel >= RP.calls.length - 1) rpShow(0); $('#rpPlay').textContent = '❚❚ Pause'; $('#rpPlay').setAttribute('aria-pressed', 'true');
  rpTimer = setInterval(() => { if (rpSel >= RP.calls.length - 1) return rpStop(); rpShow(rpSel + 1); }, 1500); });

// ---------------------------------------------------------------- Fig. 3 charts
function buildSaw() {
  const sv = $('#saw'), w = sv.getBoundingClientRect().width; if (w < 10) return; const t = TH[+$('#sawPick').value], p = t.pts.filter(x => x[2] < 4), small = w < 520;
  const h = 250, mL = 44, mR = 8, top = 14, base = h - 26; sv.setAttribute('viewBox', '0 0 ' + w + ' ' + h); sv.style.height = h + 'px'; sv.innerHTML = '';
  // evenly spaced slots, one per count on record: a day's last reading, or a clearing. The count just before a clearing and the count just after it share a slot, so each drop is vertical
  const slot = []; let ns = -1; const paired = k => k > 0 && p[k][2] === 3 && p[k - 1][2] === 2;
  p.forEach((q, k) => { if (!paired(k)) ns++; slot.push(ns); });
  const X = k => mL + (w - mL - mR) * slot[k] / Math.max(1, ns), Y = v => base - (base - top) * v / LIMIT;
  for (const v of [0, 100000, 200000, 300000, 400000, 500000]) { el('line', {x1: mL, x2: w - mR, y1: Y(v), y2: Y(v), stroke: C.line2}, sv); el('text', {x: mL - 5, y: Y(v) + 4, class: 'ax', 'text-anchor': 'end'}, sv, v ? v / 1000 + 'k' : '0'); }
  el('line', {x1: mL, x2: w - mR, y1: Y(THRESH), y2: Y(THRESH), stroke: C.loss, 'stroke-dasharray': '2 4'}, sv);
  // a tick where each new day begins; its label moves right when the day before took little room, and is left out when there is none
  let labEnd = -99;
  p.forEach((q, k) => { const d = fDate(q[0]); if (k && fDate(p[k - 1][0]) === d) return;
    el('line', {x1: X(k), x2: X(k), y1: base, y2: base + 4, stroke: C.line}, sv);
    const lx = Math.min(Math.max(X(k), labEnd + 10), w - mR - 40); if (lx < labEnd + 10) return;
    el('text', {x: lx, y: h - 8, class: 'ax'}, sv, d); labEnd = lx + 40; });
  el('path', {d: p.map((q, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join(''), fill: 'none', stroke: FAMCOL[t.fam], 'stroke-width': 2, 'stroke-linejoin': 'round'}, sv);
  for (let k = 1; k < p.length; k++) if (paired(k)) { el('line', {x1: X(k), x2: X(k), y1: Y(p[k - 1][1]), y2: Y(p[k][1]), stroke: C.loss, 'stroke-width': small ? 2 : 2.5}, sv); el('circle', {class: 'drop', cx: X(k), cy: Y(p[k][1]), r: small ? 3 : 4, fill: C.loss, stroke: C.plate, 'stroke-width': small ? 1 : 2}, sv); }
  el('text', {x: mL + 6, y: Y(THRESH) - 6, class: 'ax halo'}, sv, 'most clearings start near ' + fmt(THRESH));
  el('text', {x: mL + 6, y: Y(LIMIT) + 13, class: 'ax halo'}, sv, 'the desk holds ' + fmt(LIMIT));
  const hot = el('circle', {r: 4.5, fill: C.ink, stroke: C.plate, 'stroke-width': 2, visibility: 'hidden'}, sv), ov = el('rect', {x: mL, y: top, width: w - mL - mR, height: base - top, fill: C.ink, 'fill-opacity': 0}, sv);
  ov.addEventListener('pointermove', e => { const r = sv.getBoundingClientRect(), k = slot.lastIndexOf(clamp(Math.round((e.clientX - r.left - mL) / (w - mL - mR) * ns), 0, ns)), q = p[k], m = q[4];
    hot.setAttribute('cx', X(k)); hot.setAttribute('cy', Y(q[1])); hot.setAttribute('visibility', 'visible');
    showTip(paired(k) ? '<b>Cleared, ' + fDate(q[0]) + '</b><span class="num">' + fmt(p[k - 1][1]) + '</span> tokens on the desk just before, <span class="num">' + fmt(q[1]) + '</span> just after: ' + Math.round(100 * (1 - q[1] / p[k - 1][1])) + '% taken off' + (m[4] ? '<br>It fell inside a stretch of cut-off turns' : '')
      : '<b>' + fDate(q[0]) + '</b><span class="num">' + fmt(q[1]) + '</span> tokens on the desk at the last reading of this day, rounded to the nearest ' + fmt(M.desk), e.clientX, e.clientY); });
  ov.addEventListener('pointerleave', () => { hot.setAttribute('visibility', 'hidden'); hideTip(); });
}
{ const pick = $('#sawPick'), opts = TH.filter(t => t.cp.length).sort((a, b) => b.cp.length - a.cp.length || a.i - b.i);
  pick.innerHTML = opts.map(t => '<option value="' + t.i + '">' + esc(t.title) + ' (' + t.cp.length + ')</option>').join(''); pick.addEventListener('change', buildSaw); }
function buildCut() {
  const sv = $('#cut'), w = sv.getBoundingClientRect().width; if (w < 10) return; const ns = NO.map((n, i) => ({n, i})).sort((a, b) => b.n.bytes - a.n.bytes);
  const h = 250, mL = 44, mR = 6, top = 14, base = h - 26, max = 30000; sv.setAttribute('viewBox', '0 0 ' + w + ' ' + h); sv.style.height = h + 'px'; sv.innerHTML = '';
  const bw = (w - mL - mR) / ns.length, Y = v => base - (base - top) * v / max;
  for (const v of [0, 10000, 20000, 30000]) { el('line', {x1: mL, x2: w - mR, y1: Y(v), y2: Y(v), stroke: C.line2}, sv); el('text', {x: mL - 5, y: Y(v) + 4, class: 'ax', 'text-anchor': 'end'}, sv, v ? v / 1000 + 'k' : '0'); }
  el('text', {x: mL + 4, y: top + 6, class: 'ax'}, sv, 'bytes');
  ns.forEach((o, k) => { const b = o.n.bytes, x = mL + bw * k, g = el('g', {}, sv), wv = Math.max(0.8, bw - (bw > 3 ? 1.5 : 0.4));
    el('rect', {x, y: Y(Math.min(b, CUT)), width: wv, height: base - Y(Math.min(b, CUT)), fill: C.paper}, g);
    if (b > CUT) el('rect', {x, y: Y(b), width: wv, height: Math.max(0, Y(CUT) - Y(b) - 1), fill: C.loss}, g);
    const hr = el('rect', {x, y: top, width: bw, height: base - top, fill: C.ink, 'fill-opacity': 0}, g);
    hr.addEventListener('pointermove', e => showTip(tipFor({type: 'note', i: o.i}), e.clientX, e.clientY)); hr.addEventListener('pointerleave', hideTip); });
  el('line', {x1: mL, x2: w - mR, y1: Y(CUT), y2: Y(CUT), stroke: C.ink, 'stroke-dasharray': '2 3'}, sv);
  el('text', {x: w - mR, y: Y(CUT) - 6, class: 'ax hi', 'text-anchor': 'end'}, sv, 'the cut: ' + fmt(CUT) + ' bytes');
  el('text', {x: mL, y: h - 8, class: 'ax'}, sv, 'longest note'); el('text', {x: w - mR, y: h - 8, class: 'ax', 'text-anchor': 'end'}, sv, 'shortest note');
}
function buildBirth() {
  const sv = $('#birth'), w = sv.getBoundingClientRect().width; if (w < 10) return;
  const h = 250, mL = 44, mR = 10, top = 14, base = h - 26, max = 140000; sv.setAttribute('viewBox', '0 0 ' + w + ' ' + h); sv.style.height = h + 'px'; sv.innerHTML = '';
  const X = t => mL + (w - mL - mR) * (t - TA) / (TB - TA), Y = v => base - (base - top) * v / max;
  for (const v of [0, 50000, 100000]) { el('line', {x1: mL, x2: w - mR, y1: Y(v), y2: Y(v), stroke: C.line2}, sv); el('text', {x: mL - 5, y: Y(v) + 4, class: 'ax', 'text-anchor': 'end'}, sv, v ? v / 1000 + 'k' : '0'); }
  for (let dd = 0; dd * DAY <= T_LAST; dd += (w < 520 ? 5 : 3)) { const t = (dd + 0.5) * DAY; el('line', {x1: X(t), x2: X(t), y1: base, y2: base + 4, stroke: C.line}, sv); el('text', {x: X(t), y: h - 8, class: 'ax', 'text-anchor': 'middle'}, sv, fDate(t)); }
  el('text', {x: mL + 4, y: top + 6, class: 'ax'}, sv, 'tokens at the first model call');
  // one dot per day with three new threads or more: the median over the threads started that day (no single thread's first reading is in the file); a larger dot stands for more threads
  for (const [d, v, n] of D.first_ctx) { const cc = el('circle', {cx: X(d + DAY / 2), cy: Y(v), r: 2.6 + Math.sqrt(n), fill: C.accent, 'fill-opacity': 0.8, stroke: C.plate, 'stroke-width': 1}, sv);
    cc.addEventListener('pointermove', e => showTip('<b>' + fDate(d) + '</b><span class="num">' + n + '</span> threads started that day with a first reading on record<br>Median: <span class="num">' + fmt(v) + '</span> tokens on the desk at the first model call, rounded to the nearest ' + fmt(M.desk), e.clientX, e.clientY)); cc.addEventListener('pointerleave', hideTip); }
  const seg = (a, b, v, lab, anchor) => { el('line', {x1: X(a), x2: X(b), y1: Y(v), y2: Y(v), stroke: C.ink, 'stroke-width': 2}, sv); el('text', {x: anchor === 'end' ? X(b) : X(a), y: anchor === 'end' ? Y(v) - 8 : Y(v) + 16, class: 'ax hi halo', 'text-anchor': anchor}, sv, lab); };
  // the two medians the page quotes, rounded like every desk reading: threads started on Dec 4 to 6, and threads started on Dec 16 or later
  seg(T_FIRST, dayNo('2026-12-07') * DAY, F.first_ctx_early[0], 'median about ' + fmt(F.first_ctx_early[0]), 'start'); seg(dayNo('2026-12-16') * DAY, TB, F.first_ctx_late[0], 'median about ' + fmt(F.first_ctx_late[0]), 'end');
}
{ const box = $('#mem200'), mx = 100;
  box.innerHTML = D.mem200.rows.map(r => '<div><span>' + esc(r[0]) + '</span><b class="num v">' + r[1] + '</b><span class="bar"><i style="width:' + (100 * r[1] / mx) + '%"></i></span></div>').join(''); }

// ---------------------------------------------------------------- start
function buildAll() { resize(); buildTimeline(); buildReplay(); buildSaw(); buildCut(); buildBirth(); side(); }
let rz = null; new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(buildAll, 120); }).observe(document.body);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (G) { leaders(); draw(); } });
buildAll(); followBtn();
// the page's "Press play" button leads to Fig. 1 and starts the playback. The drawing sits below a heading, a caption and a key, so
// unless nearly all of it is in the window by then, the page moves on until it stands under the top bar
function showDrawing() { const box = $('#brainwrap'), r = box.getBoundingClientRect(), seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
  if (seen < 0.9 * Math.min(r.height, innerHeight - 80)) box.scrollIntoView({behavior: S.calm ? 'auto' : 'smooth', block: 'start'}); }
document.querySelectorAll('a[href="#days"]').forEach(a => a.addEventListener('click', () => setTimeout(() => { showDrawing(); if (!S.playing) play(); }, 700)));
window.__brain = {D, S, DAY, setNow, play, stop, get G() { return G; }, hit, tipFor, rpShow, ctxAt, rowAt, ROWS, DAYS};
})();
