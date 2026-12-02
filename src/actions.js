/* FiTrack — actions, forms, events, boot */
'use strict';
const uid = p => p + F.uid();
function postRecurring() { const due = F.recurringDue(S, today()); if (due.length) S.txns.push(...due); return due.length; }
/* routing: #name or #name/arg (e.g. #goal/g123). Real hash links, so Back, Forward and "open in new tab" all work. */
function parseHash() { const h = location.hash.replace(/^#\/?/, ''); const i = h.indexOf('/'); return i < 0 ? { name: h || 'dash', arg: '' } : { name: h.slice(0, i), arg: decodeURIComponent(h.slice(i + 1)) }; }
function showRoute(name, arg) {
  for (const id of hintsSeen) S.meta.hints[id] = true; // a tip is shown once, then only when asked for
  helpOn = false; closeModal();
  route = VIEWS[name] ? name : 'notfound'; routeArg = arg || '';
  if (route === 'welcome' && S.meta.onboarded) { route = 'dash'; }
  animateNext = true; render();
}
function nav(path) { if (location.hash.slice(1) !== path) location.hash = path; else showRoute(...Object.values(parseHash())); }
// destructive ops: snapshot → mutate → offer Undo
function withUndo(label, fn) {
  const before = JSON.stringify(S); fn(); commit();
  toast(label, () => { S = F.normalize(JSON.parse(before)).state; commit(); });
}
function twoStep(form, key, msg) { if (form.dataset['ok' + key]) return null; form.dataset['ok' + key] = '1'; return msg; }
function bucketName(k) { return k === 'emergency' ? 'Emergency fund' : k === 'invest' ? 'Investments' : k === 'general' ? 'General savings' : ((S.goals.find(g => g.id === k) || {}).name || 'goal'); }
function openingOf(k) { return (k === 'emergency' || k === 'invest' || k === 'general') ? S.buckets[k].opening : ((S.goals.find(g => g.id === k) || {}).opening || 0); }
// chronological check: no savings pot may ever go below zero
function ledgerBad(txns) {
  for (const k of F.bucketKeys(S)) {
    let bal = openingOf(k);
    const items = txns.filter(t => t.bucket === k && ['save', 'withdraw', 'goalspend'].includes(t.type)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.type === 'save' ? 0 : 1) - (b.type === 'save' ? 0 : 1)));
    for (const t of items) { bal += t.type === 'save' ? t.amount : -t.amount; if (bal < 0) return k; }
  }
  return null;
}
const bucketOpts = (extra) => [['emergency', 'Emergency fund'], ['invest', 'Investments'], ['general', 'General savings'], ...S.goals.filter(g => g.status !== 'achieved' || g.id === extra).map(g => [g.id, `Goal: ${g.name}`])];
const catOptsAll = (keep) => S.categories.filter(c => !c.archived || c.id === keep).map(c => [c.id, c.name]);

/* ───────── transactions ───────── */
function checkDate(form, v) {
  if (!F.isValidDate(v.date)) { markBad(form, 'date'); return 'Pick a valid date.'; }
  if (v.date > today()) { markBad(form, 'date'); return 'That date is in the future. Log it on the day it happens (use Recurring for scheduled bills).'; }
  return null;
}
function txnForm(type, t, preset = {}) {
  const T = { expense: 'expense', income: 'income', save: 'Move money to savings', withdraw: 'Withdraw from savings' };
  let body = mf('amount', 'Amount', t ? t.amount : '');
  if (type === 'expense' && !t) { // recognition over recall: one tap on a recent category
    const recent = []; for (const x of S.txns.slice().reverse()) { if (x.type === 'expense' && !recent.includes(x.cat) && F.catById(S, x.cat) && !F.catById(S, x.cat).archived) recent.push(x.cat); if (recent.length >= 5) break; }
    if (recent.length) body += `<div class="chips" style="margin:-4px 0 14px" role="group" aria-label="Recent categories">${recent.map(id => `<button type="button" data-qcat="${id}">${ico(F.catById(S, id).icon, 16)}${esc(F.catById(S, id).name)}</button>`).join('')}</div>`;
  }
  if (type === 'expense') body += sel('cat', 'Category', catOptsAll(t && t.cat), t ? t.cat : (preset.cat || (S.txns.length ? ([...S.txns].reverse().find(x => x.type === 'expense') || {}).cat : '') || 'food'));
  if (type === 'income') body += sel('source', 'Type', [['other', 'Other income (gift, freelance, interest)'], ['salary', 'Actual salary credit (replaces the plan for that month)']], t ? t.source : (preset.source || 'other'));
  if (type === 'save' || type === 'withdraw') body += sel('bucket', 'Which pot?', bucketOpts(t && t.bucket), t ? t.bucket : (preset.bucket || 'emergency'));
  body += df('date', 'Date', t ? t.date : today()) + tf('note', 'Note (optional)', t ? t.note : '', '', 80);
  if (type === 'expense') body += sel('method', 'Paid via', Object.entries(METHOD_LBL), t ? t.method : 'upi');
  openForm({
    title: (t ? 'Edit ' : 'Add ') + T[type], body, submit: t ? 'Save changes' : 'Add', onSubmit: (v, form) => {
      const a = needMoney(form, v, 'amount', 'Amount'); if (a.err) return a.err;
      const de = checkDate(form, v); if (de) return de;
      const nt = { id: t ? t.id : uid('t'), type, date: v.date, amount: a.p, note: (v.note || '').slice(0, 80), method: type === 'expense' ? v.method : (t ? t.method : 'bank') };
      if (t && t.recId) nt.recId = t.recId;
      if (type === 'expense') {
        if (!F.catById(S, v.cat)) return 'Pick a category.'; nt.cat = v.cat;
        if (!t) {
          const dup = S.txns.some(x => x.type === 'expense' && x.date === nt.date && x.amount === nt.amount && x.cat === nt.cat && (x.note || '') === nt.note);
          if (dup) { const m = twoStep(form, 'dup', 'This looks identical to an entry you already added. Press the button again if it really is a second one.'); if (m) return m; }
          const c = F.catById(S, nt.cat), inc = F.monthStats(S, nt.date.slice(0, 7)).income;
          if (c.bucket === 'wants' && inc > 0 && nt.amount >= inc * 0.05) { const m = twoStep(form, 'wait', `That is ${F.pct(nt.amount, inc).toFixed(0)}% of this month's income on a want. The 24-hour rule says to wait a day. Still sure? Press the button again to confirm.`); if (m) return m; }
        }
      }
      if (type === 'income') nt.source = v.source === 'salary' ? 'salary' : 'other';
      if (type === 'save' || type === 'withdraw') { nt.bucket = v.bucket; }
      const list = t ? S.txns.map(x => (x.id === t.id ? nt : x)) : S.txns.concat([nt]);
      if (type === 'save' || type === 'withdraw') { const bad = ledgerBad(list); if (bad) return `This would take "${bucketName(bad)}" below zero on some date. You can't withdraw more than is saved.`; }
      if (t && t.type === 'save') { const bad = ledgerBad(list); if (bad) return `Changing this would take "${bucketName(bad)}" below zero.`; }
      S.txns = list;
      if (type === 'expense' && !t) { const ym = nt.date.slice(0, 7), st = F.monthStats(S, ym), lim = S.budget.limits[nt.cat] || 0; if (lim && (st.byCat[nt.cat] || 0) > lim) setTimeout(() => toast(`${F.catById(S, nt.cat).name} is now over budget by ${F.fmt(st.byCat[nt.cat] - lim)}.`), 100); }
    }
  });
}
/* ───────── goal form ───────── */
const GOAL_KINDS = [['luxury', 'bag', 'Luxury or lifestyle item'], ['gadget', 'phone', 'Gadget'], ['vehicle', 'bike', 'Vehicle'], ['trip', 'plane', 'Trip or experience'], ['education', 'cap', 'Education or course'], ['wedding', 'ring', 'Wedding or event'], ['house', 'home', 'House or property'], ['other', 'target', 'Something else']];
const GOAL_ICONS = ['bag', 'phone', 'bike', 'car', 'plane', 'cap', 'ring', 'home', 'target', 'gift', 'heart', 'shield'];
function goalForm(g) {
  const h = (g && g.house) || {}; const isH = g ? !!g.house : false; const kind = g ? g.kind : 'luxury';
  const body = sel('kind', 'What kind of goal?', GOAL_KINDS.map(k => [k[0], k[2]]), kind) + tf('name', 'Name', g ? g.name : '', 'e.g. Gucci bag', 40) + iconPick('icon', g ? g.icon : 'bag', GOAL_ICONS) + `
  <div id="nbox" style="display:${isH ? 'none' : 'block'}">${mf('target', "Price today (we add price inflation for you)", g && !g.house ? g.target : '')}</div>
  <div id="hbox" style="display:${isH ? 'block' : 'none'}"><div class="two">${mf('hprice', 'House price today', h.price || '')}${mf('rentSaved', 'Rent you stop paying (per month, today)', h.rentSaved || '')}${nf('dpPct', 'Down payment %', h.dpPct != null ? h.dpPct : 20)}${nf('costPct', 'Stamp duty + registration + fees %', h.costPct != null ? h.costPct : 8)}${nf('ratePct', 'Home-loan interest % p.a.', h.ratePct != null ? h.ratePct : 8.5)}${nf('tenureY', 'Loan tenure (years)', h.tenureY || 20)}${nf('apprPct', 'Property price growth % / yr', h.apprPct != null ? h.apprPct : 5)}</div></div>
  <div class="two">${mof('deadline', 'Deadline (month)', g ? g.deadline : F.ymAdd(nowYm(), 12))}${mf('opening', g ? 'Saved before you started logging' : 'Already saved for this', g ? g.opening || '' : '')}</div>
  ${mf('plan', 'How much will you put in each month? (optional — see suggestions after saving)', g ? g.plan || '' : '')}
  <details><summary class="small mut" style="cursor:pointer;min-height:32px">Advanced: override assumptions</summary><div class="two" style="margin-top:8px">${nf('inflPct', 'Price inflation % / yr (blank = default)', g && g.inflPct != null ? g.inflPct : '')}${nf('retPct', 'Expected return % / yr (blank = auto by horizon)', g && g.retPct != null ? g.retPct : '')}</div></details>`;
  openForm({
    title: g ? 'Edit goal' : 'New goal', body, submit: g ? 'Save goal' : 'Create goal', wide: true, onSubmit: (v, form) => {
      const name = (v.name || '').trim(); if (!name) { markBad(form, 'name'); return 'Give the goal a name.'; }
      if (!F.isValidYm(v.deadline)) { markBad(form, 'deadline'); return 'Pick a valid deadline month.'; }
      if (!g && v.deadline <= nowYm()) { markBad(form, 'deadline'); return 'Deadline must be a future month.'; }
      const op = needMoney(form, v, 'opening', 'Already saved', { required: false, allowZero: true }); if (op.err) return op.err;
      const pl = needMoney(form, v, 'plan', 'Monthly plan', { required: false, allowZero: true }); if (pl.err) return pl.err;
      let infl = null, ret = null;
      if (v.inflPct !== '') { const x = needNum(form, v, 'inflPct', 'Inflation', 0, 30); if (x.err) return x.err; infl = x.x; }
      if (v.retPct !== '') { const x = needNum(form, v, 'retPct', 'Return', 0, 30); if (x.err) return x.err; ret = x.x; }
      const ng = { id: g ? g.id : uid('g'), name, kind: v.kind, icon: (v.icon || '').trim() || (GOAL_KINDS.find(k => k[0] === v.kind) || [0, 'target'])[1], target: 0, deadline: v.deadline, opening: op.p, plan: pl.p, prio: g ? g.prio : 5, inflPct: infl, retPct: ret, status: g ? g.status : 'active', created: g ? g.created : nowYm(), notes: g ? g.notes : '', achieved: g ? g.achieved : null, house: null };
      if (v.kind === 'house') {
        const pr = needMoney(form, v, 'hprice', 'House price'); if (pr.err) return pr.err;
        const rs = needMoney(form, v, 'rentSaved', 'Rent saved', { required: false, allowZero: true }); if (rs.err) return rs.err;
        const e = firstErr(needNum(form, v, 'dpPct', 'Down payment %', 0, 100), needNum(form, v, 'costPct', 'Fees %', 0, 30), needNum(form, v, 'ratePct', 'Interest %', 0, 30), needNum(form, v, 'tenureY', 'Tenure', 1, 40), needNum(form, v, 'apprPct', 'Price growth %', 0, 20)); if (e) return e.err;
        ng.house = { price: pr.p, rentSaved: rs.p, dpPct: +v.dpPct, costPct: +v.costPct, ratePct: +v.ratePct, tenureY: Math.round(+v.tenureY), apprPct: +v.apprPct }; ng.target = pr.p;
      } else { const t = needMoney(form, v, 'target', 'Price'); if (t.err) return t.err; ng.target = t.p; }
      if (g) S.goals = S.goals.map(x => (x.id === g.id ? ng : x)); else S.goals.push(ng);
      setTimeout(() => toast(g ? 'Goal updated' : 'Goal created. Check the monthly amount it needs.'), 80);
    }
  });
}
/* ───────── other forms ───────── */
function profileForm() {
  openForm({
    title: 'Profile', body: tf('name', 'Your name (optional)', S.profile.name) + mof('dob', 'Birth month', S.profile.dob) + nf('retireAge', 'Planned retirement age', S.profile.retireAge), onSubmit: (v, form) => {
      if (v.dob && !F.isValidYm(v.dob)) { markBad(form, 'dob'); return 'Enter a valid birth month.'; }
      if (v.dob) { const age = F.ageAt(v.dob, nowYm()); if (age < 10 || age > 90) { markBad(form, 'dob'); return `That makes you ${age}. Check the birth month.`; } }
      const ra = needNum(form, v, 'retireAge', 'Retirement age', 30, 80); if (ra.err) return ra.err;
      if (v.dob && ra.x <= F.ageAt(v.dob, nowYm())) { markBad(form, 'retireAge'); return 'Retirement age must be above your current age.'; }
      S.profile = { name: v.name.slice(0, 40), dob: v.dob || '', retireAge: Math.round(ra.x) };
    }
  });
}
function quickSalary() {
  const body = `<div class="small mut" style="margin-bottom:10px">Enter MONTHLY amounts. You can add any other variable (bonus, allowances, NPS, insurance…) afterwards.</div>${mof('from', 'First salary month (or month this takes effect)', F.ymAdd(nowYm(), 0))}<div class="two">${mf('basic', 'Basic pay / month', '')}${mf('hra', 'HRA / month', '')}${mf('other', 'Special / other allowances / month', '')}${mf('bonus', 'Annual bonus / variable pay', '')}${sel('bonusMonth', 'Bonus paid in', MONTH_OPTS, 3)}${nf('pf', 'Employee PF % of basic', 12)}${mf('ptax', 'Professional tax / month', '')}${sel('taxMode', 'Income tax (TDS)', [['auto', 'Auto-estimate (new regime)'], ['manual', 'I will enter monthly TDS'], ['none', 'Ignore tax']], 'auto')}${mf('manualTds', 'Manual TDS / month (if chosen)', '')}${nf('growthPct', 'Expected yearly raise %', 8)}${sel('appraisalMonth', 'Raise happens in', MONTH_OPTS, 4)}</div>`;
  openForm({
    title: 'Set up salary', body, wide: true, submit: 'Create salary plan', onSubmit: (v, form) => {
      if (!F.isValidYm(v.from)) { markBad(form, 'from'); return 'Pick the month.'; }
      const b = needMoney(form, v, 'basic', 'Basic pay'); if (b.err) return b.err;
      const h = needMoney(form, v, 'hra', 'HRA', { required: false, allowZero: true }), o = needMoney(form, v, 'other', 'Other allowances', { required: false, allowZero: true }), bo = needMoney(form, v, 'bonus', 'Bonus', { required: false, allowZero: true }), pt = needMoney(form, v, 'ptax', 'Professional tax', { required: false, allowZero: true }), mt = needMoney(form, v, 'manualTds', 'Manual TDS', { required: false, allowZero: true });
      const e = firstErr(h, o, bo, pt, mt, needNum(form, v, 'pf', 'PF %', 0, 100), needNum(form, v, 'growthPct', 'Raise %', 0, 100)); if (e) return e.err;
      const comps = [{ id: uid('c'), name: 'Basic', kind: 'earn', calc: 'fixed', value: b.p, freq: 'monthly', payMonth: 3, isBasic: true, grow: true }];
      if (h.p) comps.push({ id: uid('c'), name: 'HRA', kind: 'earn', calc: 'fixed', value: h.p, freq: 'monthly', payMonth: 3, grow: true });
      if (o.p) comps.push({ id: uid('c'), name: 'Special allowance', kind: 'earn', calc: 'fixed', value: o.p, freq: 'monthly', payMonth: 3, grow: true });
      if (bo.p) comps.push({ id: uid('c'), name: 'Annual bonus', kind: 'earn', calc: 'fixed', value: bo.p, freq: 'yearly', payMonth: +v.bonusMonth, grow: true });
      if (+v.pf > 0) comps.push({ id: uid('c'), name: 'Employee PF', kind: 'ded', calc: 'pctBasic', value: +v.pf, freq: 'monthly', payMonth: 3, grow: false });
      if (pt.p) comps.push({ id: uid('c'), name: 'Professional tax', kind: 'ded', calc: 'fixed', value: pt.p, freq: 'monthly', payMonth: 3, grow: false });
      const ver = { id: uid('v'), from: v.from, comps, taxMode: v.taxMode, manualTds: mt.p, growthPct: +v.growthPct, appraisalMonth: +v.appraisalMonth };
      S.salary.versions.push(ver); incVer = ver.id;
      const net = F.monthPay(ver, v.from).net; if (net <= 0) { S.salary.versions.pop(); return 'Take-home would be zero or negative. Check amounts.'; }
    }
  });
}
function compForm(c) {
  const ver = curVer(); if (!ver) return;
  const body = tf('name', 'Name', c ? c.name : '', 'e.g. Bonus, NPS, Travel allowance', 30) + `<div class="two">${sel('kind', 'Is it…', [['earn', 'Earning (adds to pay)'], ['ded', 'Deduction (reduces pay)']], c ? c.kind : 'earn')}${sel('calc', 'Calculated as', [['fixed', 'Fixed amount'], ['pctBasic', '% of basic pay'], ['pctGross', '% of monthly gross (deductions only)']], c ? c.calc : 'fixed')}${mf('amount', 'Amount (if fixed)', c && c.calc === 'fixed' ? c.value : '')}${nf('percent', 'Percent (if %)', c && c.calc !== 'fixed' ? c.value : '')}${sel('freq', 'Paid', [['monthly', 'Every month'], ['yearly', 'Once a year']], c ? c.freq : 'monthly')}${sel('payMonth', 'Month (if yearly)', MONTH_OPTS, c ? c.payMonth : 3)}</div>${chk('isBasic', 'This is my Basic pay (used for "% of basic")', c && c.isBasic)}${chk('grow', 'Grows with my yearly raise', c ? c.grow !== false : true)}`;
  openForm({
    title: c ? 'Edit variable' : 'Add variable', body, onSubmit: (v, form) => {
      const name = v.name.trim(); if (!name) { markBad(form, 'name'); return 'Name it.'; }
      if (ver.comps.some(x => x.name.toLowerCase() === name.toLowerCase() && (!c || x.id !== c.id))) { markBad(form, 'name'); return 'A variable with that name already exists.'; }
      let value;
      if (v.calc === 'fixed') { const a = needMoney(form, v, 'amount', 'Amount', { allowZero: true }); if (a.err) return a.err; value = a.p; }
      else { const p = needNum(form, v, 'percent', 'Percent', 0, 100); if (p.err) return p.err; value = p.x; }
      if (v.calc === 'pctGross' && (v.kind !== 'ded' || v.freq !== 'monthly')) return '"% of gross" works only for monthly deductions.';
      const isBasic = v.isBasic && v.kind === 'earn' && v.calc === 'fixed' && v.freq === 'monthly';
      if (v.isBasic && !isBasic) return 'Basic must be a fixed, monthly earning.';
      const nc = { id: c ? c.id : uid('c'), name, kind: v.kind, calc: v.calc, value, freq: v.freq, payMonth: +v.payMonth, isBasic, grow: !!v.grow };
      let comps = c ? ver.comps.map(x => (x.id === c.id ? nc : x)) : ver.comps.concat([nc]);
      if (isBasic) comps = comps.map(x => (x.id !== nc.id ? Object.assign({}, x, { isBasic: false }) : x));
      if (comps.some(x => x.calc === 'pctBasic') && !comps.some(x => x.isBasic)) return 'Some variables are "% of basic" — mark one earning as Basic first.';
      const trial = Object.assign({}, ver, { comps });
      if (F.monthPay(trial, trial.from).net <= 0) return 'That would make take-home zero or negative.';
      ver.comps = comps;
    }
  });
}
const curVer = () => { const vs = F.sortedVersions(S); return vs.find(v => v.id === incVer) || vs.filter(v => v.from <= viewYm).pop() || vs[0]; };
function catForm(c) {
  const body = `${tf('name', 'Name', c ? c.name : '', 'e.g. Pets', 30)}${iconPick('icon', c ? c.icon : 'tag')}${sel('bucket', 'Is it a need or a want?', [['needs', 'Need (rent, food, bills…)'], ['wants', 'Want (fun, shopping…)']], c ? c.bucket : 'wants')}${nf('weight', 'Share inside its bucket for auto-budget (1–100)', c ? c.weight : 5)}${chk('housing', 'Counts as housing (rent / home) for the 30% rule', c && c.housing)}${chk('isEmi', 'Is loan EMIs (kept out of lifestyle forecasts)', c && c.isEmi)}${c ? chk('archived', 'Archived (hidden from lists, history kept)', c.archived) + `<button type="button" class="btn sm dng" data-act="delcat" data-id="${c.id}">Delete category…</button>` : ''}`;
  openForm({
    title: c ? 'Edit category' : 'New category', body, onSubmit: (v, form) => {
      const name = v.name.trim(); if (!name) { markBad(form, 'name'); return 'Name it.'; }
      if (S.categories.some(x => x.name.toLowerCase() === name.toLowerCase() && (!c || x.id !== c.id))) { markBad(form, 'name'); return 'That category already exists.'; }
      const w = needNum(form, v, 'weight', 'Share', 1, 100); if (w.err) return w.err;
      const nc = { id: c ? c.id : uid('c_'), name, icon: iconKey(v.icon), bucket: v.bucket, weight: w.x, archived: c ? !!v.archived : false, housing: !!v.housing, isEmi: !!v.isEmi };
      if (c) S.categories = S.categories.map(x => (x.id === c.id ? nc : x)); else S.categories.push(nc);
    }
  });
}
function recForm(r) {
  const body = tf('name', 'Name', r ? r.name : '', 'e.g. Netflix, Rent', 40) + `<div class="two">${mf('amount', 'Amount', r ? r.amount : '')}${sel('cat', 'Category', catOptsAll(r && r.cat), r ? r.cat : 'subs')}${sel('freq', 'Repeats', [['monthly', 'Every month'], ['yearly', 'Once a year']], r ? r.freq : 'monthly')}${sel('month', 'Month (if yearly)', MONTH_OPTS, r ? r.month : 1)}${nf('day', 'Day of month (1–31; short months use last day)', r ? r.day : 1)}${sel('method', 'Paid via', Object.entries(METHOD_LBL), r ? r.method : 'upi')}${df('start', 'Starts on', r ? r.start : today())}${df('end', 'Ends on (optional)', r ? r.end : '')}</div><div class="small warn">If the start date is in the past, every missed month up to today is posted immediately.</div>`;
  openForm({
    title: r ? 'Edit recurring' : 'New recurring', body, onSubmit: (v, form) => {
      const name = v.name.trim(); if (!name) { markBad(form, 'name'); return 'Name it.'; }
      const a = needMoney(form, v, 'amount', 'Amount'); if (a.err) return a.err;
      const d = needNum(form, v, 'day', 'Day', 1, 31); if (d.err) return d.err;
      if (!F.isValidDate(v.start)) { markBad(form, 'start'); return 'Valid start date needed.'; }
      if (v.end && (!F.isValidDate(v.end) || v.end < v.start)) { markBad(form, 'end'); return 'End date must be valid and after the start.'; }
      const nr = { id: r ? r.id : uid('r'), name, amount: a.p, cat: v.cat, day: Math.round(d.x), freq: v.freq, month: +v.month, start: v.start, end: v.end || '', active: r ? r.active : true, method: v.method };
      if (r) S.recurring = S.recurring.map(x => (x.id === r.id ? nr : x)); else S.recurring.push(nr);
    }
  });
}
function loanForm(l) {
  const body = tf('name', 'Loan name', l ? l.name : '', 'e.g. Education loan', 40) + `<div class="two">${mf('outstanding', 'Outstanding principal', l ? l.outstanding : '')}${nf('rate', 'Interest % p.a.', l ? l.rate : '')}${mf('emi', 'EMI / month', l ? l.emi : '')}${nf('monthsLeft', 'Months left', l ? l.monthsLeft : '')}</div>`;
  openForm({
    title: l ? 'Edit loan' : 'Add loan', body, onSubmit: (v, form) => {
      const name = v.name.trim(); if (!name) { markBad(form, 'name'); return 'Name it.'; }
      const o = needMoney(form, v, 'outstanding', 'Outstanding'), e = needMoney(form, v, 'emi', 'EMI'); const x = firstErr(o, e, needNum(form, v, 'rate', 'Interest', 0, 60), needNum(form, v, 'monthsLeft', 'Months left', 1, 600)); if (x) return x.err;
      if (e.p < (o.p * +v.rate) / 1200 - 1) { markBad(form, 'emi'); return 'This EMI is smaller than the monthly interest — the loan would never shrink. Check the numbers.'; }
      const nl = { id: l ? l.id : uid('l'), name, outstanding: o.p, rate: +v.rate, emi: e.p, monthsLeft: Math.round(+v.monthsLeft) };
      if (l) S.loans = S.loans.map(y => (y.id === l.id ? nl : y)); else S.loans.push(nl);
    }
  });
}

/* ───────── backup / restore ───────── */
function download(name, text, mime) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function forceSnap(label) { try { const s = getSnaps(); s.push({ day: today() + ' ' + label, ts: Date.now(), json: JSON.stringify(S) }); while (s.length > 9) s.shift(); lsSet(SNAPK, JSON.stringify(s)); } catch (e) { /* best effort */ } }
const csvCell = x => { let s = String(x == null ? '' : x); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

/* ───────── ACTIONS ───────── */
const ACT = {
  mprev: () => { viewYm = F.ymAdd(viewYm, -1); render(); }, mnext: () => { viewYm = F.ymAdd(viewYm, 1); render(); }, mnow: () => { viewYm = nowYm(); render(); },
  reload: () => location.reload(), dismissnote: () => { loadNote = ''; render(); },
  theme: el => { const t = el.dataset.id; S.meta.theme = t === 'light' || t === 'dark' ? t : 'system'; commit(); },
  help: () => { helpOn = !helpOn; render(); }, hidehint: el => { S.meta.hints[el.dataset.id] = true; commit(); },
  resethints: () => { S.meta.hints = {}; commit(); toast('Tips will show again as you visit each page.'); },
  addexpense: () => txnForm('expense', null),
  export: () => { S.meta.lastBackup = Date.now(); save(); download(`fitrack-backup-${today()}.json`, JSON.stringify(S, null, 1), 'application/json'); render(); toast('Backup downloaded. Keep it somewhere safe, like a cloud drive or an email to yourself.'); },
  exportcsv: () => {
    const rows = [['date', 'type', 'category_or_pot', 'note', 'paid_via', 'amount_inr']].concat(S.txns.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).map(t => [t.date, t.type, t.type === 'expense' ? ((F.catById(S, t.cat) || {}).name || t.cat) : (t.bucket ? bucketName(t.bucket) : t.source), t.note, t.method, (t.amount / 100).toFixed(2)]));
    download(`fitrack-transactions-${today()}.csv`, rows.map(r => r.map(csvCell).join(',')).join('\n'), 'text/csv');
  },
  restoresnap: el => { const s = getSnaps()[+el.dataset.id]; if (!s) return; confirmBox({ title: 'Restore snapshot?', msg: `Replace your current data with the snapshot from <b>${esc(s.day)}</b>? Your current data is snapshotted first, so this is reversible.`, ok: 'Restore', onOk: () => { forceSnap('before-restore'); S = F.normalize(JSON.parse(s.json)).state; commit(); toast('Snapshot restored'); } }); },
  reset: () => openForm({ title: 'Erase everything?', body: '<p class="neg">This permanently deletes all your data from this browser (a safety snapshot is kept for restore). Type ERASE to confirm.</p>' + tf('t', 'Type ERASE', ''), submit: 'Erase all', onSubmit: v => { if (v.t !== 'ERASE') return 'Type ERASE exactly.'; forceSnap('before-erase'); S = F.defaultState(); } }),
  editprofile: () => profileForm(), quicksalary: () => quickSalary(),
  addcomp: () => compForm(null), editcomp: el => compForm(curVer().comps.find(c => c.id === el.dataset.id)),
  delcomp: el => { const ver = curVer(), c = ver.comps.find(x => x.id === el.dataset.id); if (!c) return; if (c.isBasic && ver.comps.some(x => x.calc === 'pctBasic')) return toast('Other variables use "% of basic". Change those first.'); confirmBox({ title: 'Remove variable?', msg: `Remove <b>${esc(c.name)}</b> from this salary plan?`, ok: 'Remove', danger: true, onOk: () => withUndo('Variable removed', () => { ver.comps = ver.comps.filter(x => x.id !== c.id); }) }); },
  pickver: el => { incVer = el.value; render(); },
  editsal: () => { const ver = curVer(); openForm({ title: 'Tax & yearly raise', body: sel('taxMode', 'Income tax (TDS)', [['auto', 'Auto-estimate (new regime)'], ['manual', 'Manual monthly TDS'], ['none', 'Ignore tax']], ver.taxMode) + mf('manualTds', 'Manual TDS / month', ver.manualTds || '') + nf('growthPct', 'Expected yearly raise %', ver.growthPct) + sel('appraisalMonth', 'Raise happens in', MONTH_OPTS, ver.appraisalMonth), onSubmit: (v, form) => { const m = needMoney(form, v, 'manualTds', 'Manual TDS', { required: false, allowZero: true }), g = needNum(form, v, 'growthPct', 'Raise %', 0, 100); const e = firstErr(m, g); if (e) return e.err; Object.assign(ver, { taxMode: v.taxMode, manualTds: m.p, growthPct: g.x, appraisalMonth: +v.appraisalMonth }); } }); },
  revise: () => {
    const ver = curVer(); const last = F.sortedVersions(S).pop();
    openForm({ title: 'Revise salary', note: 'Starts a new version from a month you choose, so past months keep their old numbers.', body: mof('from', 'Effective from', F.ymAdd(last.from > nowYm() ? last.from : nowYm(), 1)) + chk('carry', 'Start from the amounts I would be earning that month (includes raises so far)', true), onSubmit: (v, form) => {
      if (!F.isValidYm(v.from)) { markBad(form, 'from'); return 'Pick a month.'; }
      if (F.sortedVersions(S).some(x => x.from === v.from)) { markBad(form, 'from'); return 'A version already starts that month.'; }
      const k = v.carry ? F.monthPay(ver, v.from).growthSteps : 0, gf = Math.pow(1 + ver.growthPct / 100, v.from > ver.from ? k : 0);
      const comps = ver.comps.map(c => Object.assign({}, c, { id: uid('c'), value: c.calc === 'fixed' && c.kind === 'earn' && c.grow !== false ? Math.round(c.value * gf) : c.value }));
      const nv = Object.assign({}, ver, { id: uid('v'), from: v.from, comps }); S.salary.versions.push(nv); incVer = nv.id;
    } });
  },
  delver: () => { const ver = curVer(); if (S.salary.versions.length < 2) return; confirmBox({ title: 'Delete this salary version?', msg: `Delete the version effective <b>${esc(monthNice(ver.from))}</b>? Months it covered will use the previous version (or become zero if it is the first).`, ok: 'Delete', danger: true, onOk: () => withUndo('Salary version deleted', () => { S.salary.versions = S.salary.versions.filter(v => v.id !== ver.id); incVer = null; }) }); },
  method: el => { const k = el.dataset.id; S.budget.method = k; if (k !== 'custom') S.budget.pcts = { needs: F.METHODS[k].needs, wants: F.METHODS[k].wants, save: F.METHODS[k].save }; commit(); toast('Method set. Press "Auto-build" to apply it to your category limits.'); },
  autofill: () => {
    const ms = F.monthStats(S, viewYm); if (ms.income <= 0) return toast('Set up your salary first (Income tab) — the budget is built from take-home pay.');
    const p = S.budget.pcts; if (p.needs + p.wants + p.save !== 100) return toast('Your percentages must add up to 100.');
    const run = () => withUndo('Budget rebuilt', () => { const b = F.buildBudget(S, ms.income, p); S.budget.limits = b.limits; S.budget.savePlan = b.savePlan; });
    if (Object.values(S.budget.limits).some(x => x) || S.budget.savePlan.invest) confirmBox({ title: 'Replace current limits?', msg: `Rebuild every category limit and the savings plan from ${F.fmt(ms.income)} take-home using ${p.needs}/${p.wants}/${p.save}? You can Undo.`, ok: 'Rebuild', onOk: run }); else run();
  },
  addcat: () => catForm(null), editcat: el => catForm(F.catById(S, el.dataset.id)),
  restorecat: el => { const c = F.catById(S, el.dataset.id); if (c) { c.archived = false; commit(); } },
  delcat: el => { const c = F.catById(S, el.dataset.id); if (!c) return; if (S.txns.some(t => t.cat === c.id) || S.recurring.some(r => r.cat === c.id)) return toast('This category has history — archive it instead (tick "Archived").'); if (S.categories.length < 2) return; closeModal(); withUndo('Category deleted', () => { S.categories = S.categories.filter(x => x.id !== c.id); delete S.budget.limits[c.id]; }); },
  addincome: () => txnForm('income', null), addsalary: () => txnForm('income', null, { source: 'salary' }),
  addsave: el => txnForm('save', null, { bucket: el && el.dataset.id }), addwithdraw: el => txnForm('withdraw', null, { bucket: el && el.dataset.id }),
  edittx: el => { const t = S.txns.find(x => x.id === el.dataset.id); if (!t) return; if (t.type === 'goalspend') return toast('Purchases are edited from the Goals page (delete, then log again).'); txnForm(t.type, t); },
  deltx: el => { const t = S.txns.find(x => x.id === el.dataset.id); if (!t) return; const rest = S.txns.filter(x => x.id !== t.id); if (t.type === 'save') { const bad = ledgerBad(rest); if (bad) return toast(`Can't delete: later withdrawals/purchases from "${bucketName(bad)}" depend on this deposit.`); }
    withUndo('Entry deleted', () => { S.txns = rest; if (t.recId) S.recSkip[t.id] = true; if (t.type === 'goalspend') { const g = S.goals.find(x => x.id === t.bucket); if (g && g.status === 'achieved') { g.status = 'active'; g.achieved = null; } } }); },
  addrec: () => recForm(null), editrec: el => recForm(S.recurring.find(r => r.id === el.dataset.id)),
  toggrec: el => { const r = S.recurring.find(x => x.id === el.dataset.id); if (r) { r.active = !r.active; commit(); } },
  delrec: el => { const r = S.recurring.find(x => x.id === el.dataset.id); if (r) confirmBox({ title: 'Delete recurring item?', msg: `Stop <b>${esc(r.name)}</b>? Entries already posted stay in your history.`, ok: 'Delete', danger: true, onOk: () => withUndo('Recurring item deleted', () => { S.recurring = S.recurring.filter(x => x.id !== r.id); }) }); },
  opening: el => { const k = el.dataset.id; openForm({ title: `Opening balance — ${bucketName(k)}`, note: 'Money you already had here before you started logging. It does not count as income or savings this month.', body: mf('amount', 'Amount', openingOf(k)), onSubmit: (v, form) => { const a = needMoney(form, v, 'amount', 'Amount', { allowZero: true, required: false }); if (a.err) return a.err; const old = S.buckets[k].opening; S.buckets[k].opening = a.p; const bad = ledgerBad(S.txns); if (bad) { S.buckets[k].opening = old; return 'That would make a pot go negative given your logged withdrawals.'; } } }); },
  addloan: () => loanForm(null), editloan: el => loanForm(S.loans.find(l => l.id === el.dataset.id)),
  delloan: el => { const l = S.loans.find(x => x.id === el.dataset.id); if (l) confirmBox({ title: 'Remove loan?', msg: `Remove <b>${esc(l.name)}</b> from tracking?`, ok: 'Remove', danger: true, onOk: () => withUndo('Loan removed', () => { S.loans = S.loans.filter(x => x.id !== l.id); }) }); },
  goaladd_new: () => goalForm(null), goaledit: el => goalForm(S.goals.find(g => g.id === el.dataset.id)),
  goaladd: el => { const g = S.goals.find(x => x.id === el.dataset.id); const c = F.goalCalc(g, S, nowYm()); txnForm('save', null, { bucket: g.id }); const f = $('.modal form') || $('form.modal'); if (f) { const n = document.createElement('div'); n.className = 'small mut'; n.textContent = `Suggested this month: ${F.fmt(c.required)}`; f.insertBefore(n, f.children[1]); } },
  goalplan: el => { const g = S.goals.find(x => x.id === el.dataset.id), c = F.goalCalc(g, S, nowYm()); openForm({ title: `Monthly plan — ${g.name}`, note: `To reach ${F.fmt(c.ft)} by ${monthNice(g.deadline)} you need about <b>${F.fmt(c.required)}/month</b> (at ${c.ret}% return).`, body: mf('plan', 'I will put in / month', g.plan || c.required), onSubmit: (v, form) => { const a = needMoney(form, v, 'plan', 'Plan', { allowZero: true }); if (a.err) return a.err; g.plan = a.p; } }); },
  goalpause: el => { const g = S.goals.find(x => x.id === el.dataset.id); g.status = g.status === 'paused' ? 'active' : 'paused'; commit(); },
  goalach: el => {
    const g = S.goals.find(x => x.id === el.dataset.id), bal = F.bucketBalance(S, g.id);
    openForm({ title: `Mark as bought: ${g.name}`, note: `This goal's fund holds <b>${F.fmt(bal)}</b>.`, body: mf('cost', 'What you actually paid', g.house ? g.house.price : g.target) + mf('fromFund', 'Paid out of this goal fund', bal) + df('date', 'Date', today()) + chk('sweep', 'Move any leftover fund to General savings', true), onSubmit: (v, form) => {
      const c = needMoney(form, v, 'cost', 'Cost'), f = needMoney(form, v, 'fromFund', 'From fund', { allowZero: true, required: false }); const e = firstErr(c, f); if (e) return e.err;
      const de = checkDate(form, v); if (de) return de;
      if (f.p > bal) { markBad(form, 'fromFund'); return `The fund only has ${F.fmt(bal)}.`; }
      if (f.p > c.p) { markBad(form, 'fromFund'); return 'Fund payment cannot exceed the cost.'; }
      if (f.p > 0) S.txns.push({ id: uid('t'), type: 'goalspend', date: v.date, amount: f.p, bucket: g.id, note: g.name, method: 'bank' });
      const left = bal - f.p; if (v.sweep && left > 0) { S.txns.push({ id: uid('t'), type: 'withdraw', date: v.date, amount: left, bucket: g.id, note: 'Leftover → general', method: 'bank' }, { id: uid('t'), type: 'save', date: v.date, amount: left, bucket: 'general', note: 'Leftover from ' + g.name, method: 'bank' }); }
      g.status = 'achieved'; g.achieved = { date: v.date, cost: c.p };
      if (c.p > f.p) setTimeout(() => toast(`Log the remaining ${F.fmt(c.p - f.p)} as an expense if it came from this month's cash.`), 120);
    } });
  },
  goaldel: el => { const g = S.goals.find(x => x.id === el.dataset.id); const bal = F.bucketBalance(S, g.id); confirmBox({ title: 'Delete goal?', msg: `Delete <b>${esc(g.name)}</b>?${bal > 0 ? ` Its saved ${F.fmt(bal)} moves to General savings — nothing is lost.` : ''}`, ok: 'Delete', danger: true, onOk: () => { withUndo('Goal deleted', () => { S.buckets.general.opening += g.opening || 0; S.txns.forEach(t => { if (t.bucket === g.id) t.bucket = 'general'; }); S.goals = S.goals.filter(x => x.id !== g.id); }); if (route === 'goal') nav('goals'); } }); },
  applyalloc: () => { const ms = F.monthStats(S, viewYm), T = F.budgetTotals(S); const left = ms.income - T.needs - T.wants - S.budget.savePlan.emergency - S.budget.savePlan.invest; const al = F.allocateFree(S, nowYm(), left); confirmBox({ title: 'Apply suggested plan?', msg: 'Set each active goal\'s monthly plan to the amount the allocator suggests.', ok: 'Apply', onOk: () => withUndo('Goal plans updated', () => { for (const r of al.rows) { const g = S.goals.find(x => x.id === r.id); if (g) g.plan = r.give; } }) }); }
};
Object.assign(ACT, ACT_EXTRA);

/* ───────── rule-book calculators ───────── */
const rv = id => { const e = document.getElementById(id); return e ? e.value : ''; };
function calcAll() {
  const o72 = $('#r72o'); if (o72) { const r = parseNum(rv('r72'), 0.1, 100); o72.innerHTML = r == null ? '<span class="neg">Enter 0.1–100</span>' : `Quick rule: <b>${(72 / r).toFixed(1)} years</b> to double · exact ${F.rule72(r).exact.toFixed(1)} years.`; }
  const so = $('#sip-o'); if (so) {
    const a = F.parseMoney(rv('sip-a')), y = parseNum(rv('sip-y'), 1, 60), r = parseNum(rv('sip-r'), 0, 40), st = parseNum(rv('sip-s'), 0, 50);
    if (a == null || y == null || r == null || st == null) so.innerHTML = '<span class="neg">Check inputs</span>';
    else { const mr = Math.pow(1 + r / 100, 1 / 12) - 1; let bal = 0, inv = 0, amt = a; for (let m = 0; m < Math.round(y) * 12; m++) { if (m > 0 && m % 12 === 0) amt = Math.round(amt * (1 + st / 100)); bal = bal * (1 + mr) + amt; inv += amt; } const real = bal / Math.pow(1 + S.assumptions.inflation / 100, Math.round(y)); so.innerHTML = `Invested <b>${F.fmtC(inv)}</b> → <b class="pos">${F.fmtC(bal)}</b><br>= <b>${F.fmtC(real)}</b> in today's money (at ${S.assumptions.inflation}% inflation).`; }
  }
  const eo = $('#emi-o'); if (eo) { const p = F.parseMoney(rv('emi-p')), r = parseNum(rv('emi-r'), 0, 60), y = parseNum(rv('emi-y'), 1, 40); if (p == null || r == null || y == null) eo.innerHTML = '<span class="neg">Check inputs</span>'; else { const e = F.emi(p, r, Math.round(y * 12)); eo.innerHTML = `EMI <b>${F.fmt(e)}</b>/month · total interest ${F.fmtC(e * Math.round(y * 12) - p)} · total paid ${F.fmtC(e * Math.round(y * 12))}`; } }
  const co = $('#ca-out'); if (co) {
    const raw = rv('ca-p'); if (!raw.trim()) { co.textContent = 'Enter a price to test it against your income, budget and the waiting rules.'; return; }
    const p = F.parseMoney(raw); if (!p) { co.innerHTML = '<span class="neg">Not a valid amount</span>'; return; }
    const ms = F.monthStats(S, nowYm()), T = F.budgetTotals(S), I = ms.income; const left = I - T.needs - T.wants - S.budget.savePlan.emergency - S.budget.savePlan.invest;
    if (I <= 0) { co.innerHTML = 'Set your salary first.'; return; }
    const pct = F.pct(p, I); const months = left > 0 ? Math.ceil(p / left) : null;
    const rule = pct < 2 ? 'Small. Fine if it fits your wants budget.' : pct < 10 ? 'Apply the <b>24-hour rule</b>.' : pct < 30 ? 'Wait <b>7 days</b>. Make it a goal if you still want it.' : 'Wait <b>30 days</b> and make it a <b>goal</b>. Do not buy it from this month\'s cash.';
    co.innerHTML = `It is <b>${pct.toFixed(0)}%</b> of one month's take-home.<br>${months ? `Saving all your leftover (${F.fmtC(left)} a month) takes <b>${months} month(s)</b>.` : '<span class="neg">You have nothing left after budget and savings, so it would come from debt or your future.</span>'}<br>${p <= ms.free ? 'This month\'s unassigned cash covers it.' : 'This month\'s unassigned cash (' + F.fmtC(Math.max(ms.free, 0)) + ') does not cover it.'}<br><b>${rule}</b>`;
  }
}

/* ───────── events ───────── */
document.addEventListener('click', e => {
  if (['SELECT', 'OPTION', 'INPUT'].includes(e.target.tagName)) return;
  const go = e.target.closest('[data-go]'); if (go) { nav(go.dataset.go); return; }
  const qc = e.target.closest('[data-qcat]'); if (qc) { const f = qc.closest('form') || document, s = $('select[name=cat]', f); if (s) { s.value = qc.dataset.qcat; $$('[data-qcat]', f).forEach(b => b.classList.toggle('on', b === qc)); const am = $('input[name=amount]', f); if (am && !am.value) am.focus(); } return; }
  const a = e.target.closest('[data-act]'); if (!a) return; const fn = ACT[a.dataset.act]; if (!fn) return;
  e.preventDefault(); try { fn(a); } catch (ex) { console.error(ex); toast('Error: ' + ex.message); }
});
document.addEventListener('change', e => {
  const t = e.target;
  try {
    if (t.matches('select[data-act]')) return ACT[t.dataset.act](t);
    if (t.id === 'importfile') return handleImport(t);
    if (t.dataset.limit) { const v = t.value.trim(), p = v === '' ? 0 : F.parseMoney(v); if (p == null) { t.classList.add('bad'); toast(`"${v}" is not a valid amount.`); return; } S.budget.limits[t.dataset.limit] = p; commit(); return; }
    if (t.dataset.save) { const v = t.value.trim(), p = v === '' ? 0 : F.parseMoney(v); if (p == null) { t.classList.add('bad'); toast(`"${v}" is not a valid amount.`); return; } S.budget.savePlan[t.dataset.save] = p; commit(); return; }
    if (t.dataset.pct) { const x = parseNum(t.value, 0, 100); if (x == null) { toast('Enter a number from 0 to 100.'); render(); return; } const np = Object.assign({}, S.budget.pcts, { [t.dataset.pct]: x }); S.budget.pcts = np; const sum = np.needs + np.wants + np.save; if (sum !== 100) toast(`Percentages add up to ${sum}. They must total 100 to build a budget.`); commit(); return; }
    if (t.name === 'kind' && $('#hbox')) { const h = t.value === 'house'; $('#hbox').style.display = h ? 'block' : 'none'; $('#nbox').style.display = h ? 'none' : 'block'; const k = GOAL_KINDS.find(x => x[0] === t.value); const cur = $('input[name=icon]:checked', t.closest('form')); if (k && (!cur || GOAL_KINDS.some(x => x[1] === cur.value))) { const r = $(`input[name=icon][value="${k[1]}"]`, t.closest('form')); if (r) r.checked = true; } return; }
    if (t.id === 'fcat') { fcat = t.value; renderTxList(); return; } if (t.id === 'ftype') { ftype = t.value; renderTxList(); return; }
  } catch (ex) { console.error(ex); toast('Error: ' + ex.message); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.classList.contains('money')) { t.classList.remove('bad'); const mp = t.parentElement && t.parentElement.querySelector('.mp'); if (mp) { const raw = t.value.trim(); if (!raw) mp.textContent = ''; else { const p = F.parseMoney(raw); mp.textContent = p == null ? 'Not a valid amount' : '= ' + F.fmt(p) + (p >= 10000000 ? ' · ' + F.fmtC(p) : ''); mp.style.color = p == null ? 'var(--bad)' : ''; } } }
  if (t.id === 'fq') { fq = t.value; renderTxList(); }
  if (t.id === 'fc-ret') { const v = +t.value; fcOv.retireAge = v === S.profile.retireAge ? null : v; $('#lv-ret').textContent = v; renderForecastOut(); }
  if (t.id === 'fc-ex') { fcOv.extra = +t.value; $('#lv-ex').textContent = '+' + t.value + '%'; renderForecastOut(); }
  if (/^(r72|sip-|emi-|ca-)/.test(t.id || '')) calcAll();
});
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.id === 'qadd') {
    e.preventDefault(); const fd = new FormData(f), v = Object.fromEntries([...fd.entries()].map(([k, x]) => [k, String(x).trim()])); const err = $('#qerr');
    const a = needMoney(f, v, 'amount', 'Amount'); if (a.err) { err.textContent = a.err; return; }
    const de = checkDate(f, v); if (de) { err.textContent = de; return; }
    const nt = { id: uid('t'), type: 'expense', date: v.date, amount: a.p, cat: v.cat, note: v.note.slice(0, 80), method: v.method };
    if (!F.catById(S, nt.cat)) { err.textContent = 'Pick a category.'; return; }
    if (S.txns.some(x => x.type === 'expense' && x.date === nt.date && x.amount === nt.amount && x.cat === nt.cat && (x.note || '') === nt.note)) { const m = twoStep(f, 'dup', 'Looks identical to an entry you already added. Press Add again if it is a genuine second one.'); if (m) { err.textContent = m; return; } }
    const c = F.catById(S, nt.cat), inc = F.monthStats(S, nt.date.slice(0, 7)).income;
    if (c.bucket === 'wants' && inc > 0 && nt.amount >= inc * 0.05) { const m = twoStep(f, 'wait', `That is ${F.pct(nt.amount, inc).toFixed(0)}% of this month's income on a want. The 24-hour rule says to wait a day. Still sure? Press Add again to confirm.`); if (m) { err.textContent = m; return; } }
    S.txns.push(nt); if (nt.date.slice(0, 7) !== viewYm) viewYm = nt.date.slice(0, 7); commit();
    const st = F.monthStats(S, nt.date.slice(0, 7)), lim = S.budget.limits[nt.cat] || 0;
    toast(lim && (st.byCat[nt.cat] || 0) > lim ? `Added. ${c.name} is over budget by ${F.fmt(st.byCat[nt.cat] - lim)}.` : `Added ${F.fmt(nt.amount)} to ${c.name}`);
    const am = $('#qadd input[name=amount]'); if (am) am.focus();
    return;
  }
  if (f.dataset.form === 'assump') {
    e.preventDefault(); const v = Object.fromEntries([...new FormData(f).entries()].map(([k, x]) => [k, String(x).trim()])); const er = $('.err', f);
    const chk2 = [needNum(f, v, 'inflation', 'Inflation', 0, 25), needNum(f, v, 'returnInvest', 'Investment return', 0, 30), needNum(f, v, 'returnCash', 'Cash return', 0, 15), needNum(f, v, 'creep', 'Lifestyle creep', 0, 15), needNum(f, v, 'swr', 'Withdrawal rate', 1, 10), needNum(f, v, 'replacement', 'Retirement lifestyle', 20, 200), needNum(f, v, 'emergencyMonths', 'Emergency months', 1, 24), needMoney(f, v, 'creditLimit', 'Credit limit', { required: false, allowZero: true })];
    const bad = firstErr(...chk2); if (bad) { er.textContent = bad.err; return; }
    S.assumptions = { inflation: chk2[0].x, returnInvest: chk2[1].x, returnCash: chk2[2].x, creep: chk2[3].x, swr: chk2[4].x, replacement: chk2[5].x, emergencyMonths: Math.round(chk2[6].x), creditLimit: chk2[7].p }; commit(); toast('Assumptions saved'); return;
  }
  if (f.dataset.form === 'insur') {
    e.preventDefault(); const fd = new FormData(f), v = Object.fromEntries([...fd.entries()].map(([k, x]) => [k, String(x).trim()])); const er = $('.err', f);
    const h = needMoney(f, v, 'health', 'Health cover', { required: false, allowZero: true }), t = needMoney(f, v, 'term', 'Term cover', { required: false, allowZero: true }); const bad = firstErr(h, t); if (bad) { er.textContent = bad.err; return; }
    S.insurance = { health: h.p, term: t.p, dependents: fd.has('dependents') }; commit(); toast('Saved'); return;
  }
});
function handleImport(inp) {
  const file = inp.files && inp.files[0]; inp.value = ''; if (!file) return;
  if (file.size > 20 * 1024 * 1024) return toast('That file is too large to be a FiTrack backup.');
  const rd = new FileReader();
  rd.onerror = () => toast('Could not read the file.');
  rd.onload = () => {
    let obj; try { obj = JSON.parse(rd.result); } catch (e) { return toast('That is not a valid JSON file — nothing was changed.'); }
    const r = F.normalize(obj); if (r.fatal) return toast('Not a FiTrack backup — nothing was changed.');
    const s = r.state;
    confirmBox({ title: 'Import this backup?', msg: `Found <b>${s.txns.length}</b> transactions, <b>${s.goals.length}</b> goals, <b>${s.salary.versions.length}</b> salary version(s).${r.dropped.length ? `<br><span class="warn">${r.dropped.length} invalid item(s) will be skipped.</span>` : ''}<br><br>This <b>replaces</b> everything currently in the app (a snapshot of your current data is kept).`, ok: 'Replace my data', danger: true, onOk: () => { forceSnap('before-import'); S = s; incVer = null; commit(); toast('Backup imported'); } });
  };
  rd.readAsText(file);
}
document.addEventListener('keydown', e => {
  const m = $('#modal .modal');
  if (e.key === 'Escape' && m) { closeModal(); return; }
  if (e.key === 'Tab' && m) { // keep focus inside an open sheet or dialog
    const f = $$('button:not([disabled]),input:not([type=hidden]):not([disabled]),select,textarea,a[href],[tabindex]:not([tabindex="-1"])', m).filter(x => x.offsetParent !== null || x === document.activeElement);
    if (!f.length) return; const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !m.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !m.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    return;
  }
  // N = add an expense from anywhere (keyboard-driven, so no animation)
  if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey && !m && route !== 'welcome' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) && !e.target.isContentEditable) { e.preventDefault(); txnForm('expense', null); }
});
window.addEventListener('hashchange', () => { const p = parseHash(); showRoute(p.name, p.arg); });
if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (S.meta.theme === 'system') render(); }); } catch (e) { /* older browsers */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (postRecurring()) { save(); } render(); } });

/* ───────── boot ───────── */
(function boot() {
  loadState();
  const n = postRecurring(); if (n) save();
  const p = parseHash(); const hasData = S.txns.length || S.salary.versions.length || S.goals.length || S.profile.dob;
  if (hasData && !S.meta.onboarded) { S.meta.onboarded = true; save(); }
  if (!S.meta.onboarded && !location.hash) { location.replace('#welcome'); }
  const q = parseHash(); route = VIEWS[q.name] ? q.name : 'notfound'; routeArg = q.arg;
  if (route === 'welcome' && S.meta.onboarded) route = 'dash';
  render();
  if (n) toast(`Posted ${n} recurring entr${n === 1 ? 'y' : 'ies'} that came due.`);
  if (!storageOk) toast('Browser storage is unavailable, so changes will not be saved. Export backups often.');
  window.__fin = { get S() { return S; }, F, ACT, nav, render };
})();
