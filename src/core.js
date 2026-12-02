/* FiTrack — core: state, persistence, UI primitives, charts */
'use strict';
const F = window.FE;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => F.todayStr();
const nowYm = () => F.todayStr().slice(0, 7);
const rupStr = p => (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ───────── persistence ───────── */
const KEY = 'financeos.v1', SNAPK = 'financeos.snaps';
let S, storageOk = true, loadNote = '', staleTab = false, viewYm = nowYm(), route = 'dash';

function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { storageOk = false; return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function loadState() {
  const raw = lsGet(KEY);
  if (!raw) { S = F.defaultState(); return; }
  let obj;
  try { obj = JSON.parse(raw); } catch (e) {
    lsSet(KEY + '.corrupt.' + Date.now(), raw);
    loadNote = 'Your saved data could not be read. A raw copy was kept in this browser (key financeos.v1.corrupt.*). Starting empty — import a backup if you have one.';
    S = F.defaultState(); return;
  }
  const r = F.normalize(obj); S = r.state;
  if (r.dropped.length) {
    lsSet(KEY + '.preclean', raw); // never lose the original when something had to be dropped
    loadNote = `${r.dropped.length} invalid item(s) were ignored while loading (original kept as financeos.v1.preclean).`;
  }
}
function save() {
  S.meta.lastSaved = Date.now();
  storageOk = lsSet(KEY, JSON.stringify(S));
  if (storageOk) snapshotDaily();
}
function snapshotDaily() {
  try {
    const snaps = JSON.parse(lsGet(SNAPK) || '[]'); const d = today();
    if (snaps.length && snaps[snaps.length - 1].day === d) { snaps[snaps.length - 1].json = JSON.stringify(S); }
    else { snaps.push({ day: d, ts: Date.now(), json: JSON.stringify(S) }); }
    while (snaps.length > 7) snaps.shift();
    lsSet(SNAPK, JSON.stringify(snaps));
  } catch (e) { /* quota: snapshots are best-effort, main save already happened */ }
}
function getSnaps() { try { return JSON.parse(lsGet(SNAPK) || '[]'); } catch (e) { return []; } }
function commit() { postRecurring(); save(); render(); }
window.addEventListener('storage', e => { if (e.key === KEY && e.newValue !== JSON.stringify(S)) { staleTab = true; render(); } });

/* ───────── UI primitives ───────── */
function toast(msg, undo, ms) {
  const box = $('#toast'); const el = document.createElement('div'); el.className = 'toast';
  const long = /could not|can't|cannot|blocked|not saving|failed|over budget/i.test(msg);
  el.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button class="btn sm">Undo</button>' : '');
  for (const o of $$('.toast', box)) if (o.firstChild.textContent === msg) o.remove(); // never stack a repeat
  box.appendChild(el); let t, done = false;
  const kill = () => { if (done) return; done = true; clearTimeout(t); el.classList.add('out'); setTimeout(() => el.remove(), 180); };
  const arm = () => { clearTimeout(t); t = setTimeout(kill, ms || (undo ? 8000 : long ? 9000 : 4000)); };
  if (undo) $('button', el).onclick = () => { undo(); kill(); };
  el.addEventListener('mouseenter', () => clearTimeout(t)); el.addEventListener('mouseleave', arm);
  el.addEventListener('focusin', () => clearTimeout(t)); el.addEventListener('focusout', arm);
  arm();
}
let lastFocus = null;
function closeModal() {
  const had = $('#modal').firstChild; $('#modal').innerHTML = ''; document.body.style.overflow = '';
  if (had && lastFocus && document.contains(lastFocus)) { try { lastFocus.focus(); } catch (e) { /* element is gone */ } }
  lastFocus = null;
}
function parseNum(s, lo = -Infinity, hi = Infinity) {
  s = String(s == null ? '' : s).trim().replace(/%/g, ''); if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const v = Number(s); return v < lo || v > hi ? null : v;
}
const mf = (name, label, val, ph) => `<label class="f">${label}<input class="money" name="${name}" inputmode="decimal" autocomplete="off" placeholder="${esc(ph || 'e.g. 25000, 50k, 2L, 1.5cr')}" value="${val != null && val !== '' ? esc(rupStr(val)) : ''}"><div class="mp"></div></label>`;
const nf = (name, label, val, ph = '') => `<label class="f">${label}<input name="${name}" inputmode="decimal" autocomplete="off" placeholder="${esc(ph)}" value="${val != null && val !== '' ? esc(val) : ''}"></label>`;
const tf = (name, label, val, ph = '', max = 40) => `<label class="f">${label}<input name="${name}" maxlength="${max}" autocomplete="off" placeholder="${esc(ph)}" value="${esc(val || '')}"></label>`;
const df = (name, label, val) => `<label class="f">${label}<input type="date" name="${name}" value="${esc(val || '')}"></label>`;
const mof = (name, label, val) => `<label class="f">${label}<input type="month" name="${name}" value="${esc(val || '')}"></label>`;
const sel = (name, label, opts, val) => `<label class="f">${label}<select name="${name}">${opts.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(val) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
const chk = (name, label, on) => `<label class="chk"><input type="checkbox" name="${name}"${on ? ' checked' : ''}> ${label}</label>`;
const MONTH_OPTS = MON.map((m, i) => [i + 1, m]);

function openForm({ title, body, submit = 'Save', wide = false, onSubmit, note }) {
  closeModal(); lastFocus = document.activeElement;
  const bg = document.createElement('div'); bg.className = 'modalbg';
  bg.innerHTML = `<form class="modal${wide ? ' wide' : ''}" novalidate role="dialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">${esc(title)}</h2>${note ? `<p class="mut small">${note}</p>` : ''}${body}<div class="err" role="alert"></div><div class="mfoot"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn pri">${esc(submit)}</button></div></form>`;
  $('#modal').appendChild(bg); document.body.style.overflow = 'hidden';
  const form = $('form', bg);
  bg.addEventListener('mousedown', e => { if (e.target === bg) closeModal(); });
  $('[data-close]', bg).onclick = closeModal;
  form.addEventListener('submit', e => {
    e.preventDefault(); const fd = new FormData(form); const v = {};
    for (const [k, val] of fd.entries()) v[k] = typeof val === 'string' ? val.trim() : val;
    $$('input[type=checkbox]', form).forEach(c => { v[c.name] = c.checked; });
    $$('input.bad', form).forEach(i => i.classList.remove('bad'));
    let err; try { err = onSubmit(v, form); } catch (ex) { console.error(ex); err = 'Something went wrong: ' + ex.message; }
    if (err) { $('.err', form).textContent = err; const first = $('input.bad', form); if (first) first.focus(); return; }
    closeModal(); commit();
  });
  const first = $('input:not([type=hidden]),select', form); if (first) setTimeout(() => first.focus(), 30);
  return form;
}
function confirmBox({ title, msg, ok = 'Confirm', danger = false, onOk }) {
  closeModal(); lastFocus = document.activeElement;
  const bg = document.createElement('div'); bg.className = 'modalbg dlg';
  bg.innerHTML = `<div class="modal dialog" role="alertdialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">${esc(title)}</h2><p>${msg}</p><div class="mfoot"><button class="btn ghost" data-no>Cancel</button><button class="btn ${danger ? 'dng' : 'pri'}" data-yes>${esc(ok)}</button></div></div>`;
  $('#modal').appendChild(bg); document.body.style.overflow = 'hidden';
  $('[data-no]', bg).onclick = closeModal; bg.addEventListener('mousedown', e => { if (e.target === bg) closeModal(); });
  $('[data-yes]', bg).onclick = () => { closeModal(); onOk(); };
  $('[data-no]', bg).focus();
}
// returns value in paise or flags the input; used by every form
function needMoney(form, v, name, label, { allowZero = false, required = true } = {}) {
  const raw = (v[name] || '').trim();
  if (!raw) { if (required) { markBad(form, name); return { err: `${label}: enter an amount.` }; } return { p: 0 }; }
  const p = F.parseMoney(raw);
  if (p == null) { markBad(form, name); return { err: `${label}: "${raw}" is not a valid amount. Use digits like 25000, 1.5L or 2cr.` }; }
  if (p === 0 && !allowZero) { markBad(form, name); return { err: `${label}: must be greater than zero.` }; }
  return { p };
}
function needNum(form, v, name, label, lo, hi) {
  const x = parseNum(v[name], lo, hi);
  if (x == null) { markBad(form, name); return { err: `${label}: enter a number between ${lo} and ${hi}.` }; }
  return { x };
}
function markBad(form, name) { const i = $(`[name="${name}"]`, form); if (i) i.classList.add('bad'); }
const firstErr = (...rs) => rs.find(r => r && r.err);

/* ───────── charts (pure SVG) ───────── */
const PAL = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)'];
function donut(segs, size = 170, center = '') {
  const tot = segs.reduce((a, s) => a + s.v, 0), r = 62, C = 2 * Math.PI * r; let off = 0;
  let arcs = `<circle cx="80" cy="80" r="${r}" fill="none" style="stroke:var(--line)" stroke-width="16"/>`;
  if (tot > 0) for (const s of segs) { if (s.v <= 0) continue; const len = Math.max((s.v / tot) * C - 1.5, 0.5); arcs += `<circle cx="80" cy="80" r="${r}" fill="none" style="stroke:${s.color}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}"><title>${esc(s.label)}: ${F.fmt(s.v)}</title></circle>`; off += (s.v / tot) * C; }
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 160 160" width="${size}" height="${size}" style="transform:rotate(-90deg)" role="img" aria-label="Spending by category">${arcs}</svg><div class="c"><div>${center}</div></div></div>`;
}
function scoreRing(score) {
  const r = 54, C = 2 * Math.PI * r, col = score >= 75 ? 'var(--ok)' : score >= 50 ? 'var(--wn)' : 'var(--bad)';
  return `<div class="ring"><svg viewBox="0 0 140 140" width="132" height="132" style="transform:rotate(-90deg)" role="img" aria-label="Health score ${score} out of 100"><circle cx="70" cy="70" r="${r}" fill="none" style="stroke:var(--line)" stroke-width="10"/><circle cx="70" cy="70" r="${r}" fill="none" style="stroke:${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(score / 100) * C} ${C}"/></svg><div class="c"><div><b style="color:${col}">${score}</b><br><span>out of 100</span></div></div></div>`;
}
function lineChart({ series, xs, markers = [], w = 760, h = 300 }) {
  const L = 62, R = 14, T = 14, B = 30; const all = series.flatMap(s => s.ys); const ymax = Math.max(1, ...all), ymin = Math.min(0, ...all);
  const X = i => L + (xs.length > 1 ? (i / (xs.length - 1)) * (w - L - R) : 0), Y = v => T + (1 - (v - ymin) / (ymax - ymin || 1)) * (h - T - B);
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = ymin + ((ymax - ymin) * k) / 4, y = Y(v); g += `<line class="gl" x1="${L}" x2="${w - R}" y1="${y}" y2="${y}"/><text x="${L - 8}" y="${y + 4}" text-anchor="end">${esc(F.fmtC(v))}</text>`; }
  const step = Math.max(1, Math.ceil(xs.length / 9)); xs.forEach((x, i) => { if (i % step === 0 || i === xs.length - 1) g += `<text x="${X(i)}" y="${h - 8}" text-anchor="middle">${esc(x)}</text>`; });
  for (const m of markers) { const i = xs.indexOf(m.x); if (i < 0) continue; g += `<line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${h - B}" style="stroke:${m.color || 'var(--wn)'}" stroke-dasharray="4 4" opacity=".7"/><text x="${X(i) + 4}" y="${T + 11}" style="fill:${m.color || 'var(--wn)'}">${esc(m.label)}</text>`; }
  series.forEach((s, si) => {
    const pts = s.ys.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    if (si === 0) g += `<polygon points="${X(0)},${Y(0)} ${pts} ${X(s.ys.length - 1)},${Y(0)}" style="fill:${s.color}" opacity=".08"/>`;
    g += `<polyline points="${pts}" fill="none" style="stroke:${s.color}" stroke-width="2.2" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="6 5"' : ''}/>`;
  });
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Projection chart">${g}</svg>`;
}
function bars(items, { h = 120 } = {}) { // items: [{label,v,color}]
  const max = Math.max(1, ...items.map(i => i.v)); const bw = 100 / items.length;
  return `<svg viewBox="0 0 100 ${h}" width="100%" height="${h}" preserveAspectRatio="none" class="chart" role="img" aria-label="Monthly bar chart">${items.map((it, i) => { const bh = (it.v / max) * (h - 22); return `<rect x="${i * bw + bw * 0.18}" y="${h - 16 - bh}" width="${bw * 0.64}" height="${Math.max(bh, 0.5)}" rx="1.5" style="fill:${it.color || 'var(--ac)'}"><title>${esc(it.label)}: ${esc(it.tip || '')}</title></rect>`; }).join('')}</svg><div class="row sb small dim">${items.map(i => `<span>${esc(i.label)}</span>`).join('')}</div>`;
}
function bar(p, cls = '') { return `<div class="bar"><i class="${cls}" style="width:${Math.max(0, Math.min(100, p)).toFixed(1)}%"></i></div>`; }
function barCls(p) { return p > 100 ? 'd' : p >= 85 ? 'w' : 'ok'; }
const chip = (st, txt) => `<span class="chip ${st}">${esc(txt)}</span>`;
const STATUS_TXT = { pass: 'Good', warn: 'Watch', fail: 'Fix', na: 'n/a', ontrack: 'On track', close: 'Slightly behind', behind: 'Behind', overdue: 'Overdue', achieved: 'Achieved' };
const catLabel = id => { const c = F.catById(S, id); return c ? `<span class="row" style="display:inline-flex;gap:8px;flex-wrap:nowrap">${ico(c.icon, 16)}${esc(c.name)}</span>` : '<span class="dim">(deleted category)</span>'; };
const iconPick = (name, val, list = CAT_ICONS) => `<fieldset style="border:0;margin:0;padding:0"><legend class="small mut" style="font-weight:550;padding:0">Icon</legend><div class="iconpick">${list.map(k => `<label title="${k}"><input type="radio" name="${name}" value="${k}"${iconKey(val) === k ? ' checked' : ''}><span class="vh">${k}</span>${ic(k, 20)}</label>`).join('')}</div></fieldset>`;
/* hints: shown the first time a person meets a screen, and again only when they press Help */
let helpOn = false; const hintsSeen = new Set();
function hint(id, text) {
  if (S.meta.hints[id] && !helpOn) return '';
  hintsSeen.add(id);
  return `<div class="hint" role="note">${ic('info', 18)}<span>${text}</span><button class="btn sm ghost x" data-act="hidehint" data-id="${id}" aria-label="Dismiss tip">${ic('x', 16)}</button></div>`;
}
function emptyBox(t, btn, icon = 'info', title = '') { return `<div class="empty"><div class="eic">${ic(icon, 20)}</div>${title ? `<b>${title}</b>` : ''}<span>${t}</span>${btn || ''}</div>`; }
const monthNice = ym => F.monthLabel(ym);
const METHOD_LBL = { upi: 'UPI', card: 'Credit card', cash: 'Cash', bank: 'Bank/Debit' };
