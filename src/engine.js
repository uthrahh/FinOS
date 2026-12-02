/* FiTrack engine — pure logic, no DOM. All money is INTEGER PAISE (1 rupee = 100 paise). */
(function (root) {
'use strict';
const E = {};
const MAXP = 1e12; // ₹1,000 Cr hard cap on any single amount
E.MAXP = MAXP;

/* ───────── dates (never uses Date parsing of strings → no timezone bugs) ───────── */
const pad = n => String(n).padStart(2, '0');
E.todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
E.isValidYm = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
E.ymIdx = ym => { const [y, m] = ym.split('-').map(Number); return y * 12 + m - 1; };
E.idxYm = i => `${String(Math.floor(i / 12)).padStart(4, '0')}-${pad((i % 12) + 1)}`;
E.ymAdd = (ym, n) => E.idxYm(E.ymIdx(ym) + n);
E.daysIn = (y, m) => new Date(y, m, 0).getDate(); // m = 1..12
E.isValidDate = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  return y >= 1990 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= E.daysIn(y, m);
};
E.monthLabel = ym => {
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [y, m] = ym.split('-').map(Number); return `${M[m - 1]} ${y}`;
};
E.ageAt = (dobYm, ym) => Math.floor((E.ymIdx(ym) - E.ymIdx(dobYm)) / 12);

/* ───────── money ───────── */
// Accepts "2L", "1.5 cr", "50k", "₹1,20,000", "1200.50". Returns paise (int) or null if invalid.
E.parseMoney = input => {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return null;
    const p = Math.round(input * 100); return p > MAXP ? null : p;
  }
  if (input == null) return null;
  const s = String(input).toLowerCase().replace(/₹|,|\s|rs\.?|inr/g, '');
  const m = s.match(/^(\d+(?:\.\d+)?|\.\d+)(k|lakhs?|lacs?|lac|l|crores?|cr)?$/);
  if (!m) return null;
  const mult = { k: 1e3, l: 1e5, lac: 1e5, lacs: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7, crores: 1e7 }[m[2]] || 1;
  const p = Math.round(parseFloat(m[1]) * mult * 100);
  if (!Number.isFinite(p) || p < 0 || p > MAXP) return null;
  return p;
};
const indian = n => {
  const s = String(n); if (s.length <= 3) return s;
  return s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3);
};
E.fmt = (p, o = {}) => {
  p = Math.round(p || 0); const neg = p < 0; const a = Math.abs(p);
  const rup = Math.floor(a / 100), ps = a % 100;
  let s = indian(rup); if (ps || o.dec) s += '.' + pad(ps);
  return (neg ? '−' : '') + '₹' + s;
};
E.fmtC = p => {
  p = Math.round(p || 0); const neg = p < 0 ? '−' : ''; const r = Math.abs(p) / 100;
  const t = x => String(Number(x.toFixed(2)));
  if (r >= 1e7) return `${neg}₹${t(r / 1e7)} Cr`;
  if (r >= 1e5) return `${neg}₹${t(r / 1e5)} L`;
  if (r >= 1e4) return `${neg}₹${t(r / 1e3)}K`;
  return E.fmt(p);
};
E.pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);
E.uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);

/* ───────── income tax (India, NEW regime, salaried) — estimate only ───────── */
E.TAX = {
  label: 'New regime, FY 2026-27 (verify with official notification)',
  stdDed: 75000,
  slabs: [[400000, 0], [800000, 0.05], [1200000, 0.10], [1600000, 0.15], [2000000, 0.20], [2400000, 0.25], [Infinity, 0.30]],
  rebateLimit: 1200000, rebateMax: 60000, cess: 0.04
};
// taxableRupees → tax in RUPEES (float, incl. cess & basic surcharge)
E.taxNewRupees = taxable => {
  taxable = Math.max(0, taxable);
  let tax = 0, prev = 0;
  for (const [cap, rate] of E.TAX.slabs) {
    if (taxable > prev) tax += (Math.min(taxable, cap) - prev) * rate;
    prev = cap; if (taxable <= cap) break;
  }
  if (taxable <= E.TAX.rebateLimit) tax = Math.max(0, tax - E.TAX.rebateMax);
  else tax = Math.min(tax, taxable - E.TAX.rebateLimit); // marginal relief
  let sur = 0;
  if (taxable > 20000000) sur = 0.25; else if (taxable > 10000000) sur = 0.15; else if (taxable > 5000000) sur = 0.10;
  return tax * (1 + sur) * (1 + E.TAX.cess);
};

/* ───────── salary engine ───────── */
// component: {id,name,kind:'earn'|'ded',calc:'fixed'|'pctBasic'|'pctGross',value (paise if fixed else percent),
//             freq:'monthly'|'yearly',payMonth:1-12,isBasic?,grow?}
function growthCount(ver, ym) {
  const idx = E.ymIdx(ym), from = E.ymIdx(ver.from), a = (ver.appraisalMonth || 4) - 1;
  const f = from + 1, first = f + ((a - (f % 12)) + 12) % 12;
  return idx >= first ? Math.floor((idx - first) / 12) + 1 : 0;
}
E.monthPay = (ver, ym) => {
  const k = growthCount(ver, ym);
  const gf = Math.pow(1 + (ver.growthPct || 0) / 100, k);
  const mo = Number(ym.slice(5, 7));
  const comps = ver.comps || [];
  const basic = comps.find(c => c.kind === 'earn' && c.isBasic && c.calc === 'fixed' && c.freq === 'monthly');
  const basicM = basic ? Math.round(basic.value * gf) : 0;
  const amt = (c, gross) => {
    let v;
    if (c.calc === 'fixed') v = c.value * (c.kind === 'earn' && c.grow !== false ? gf : 1);
    else if (c.calc === 'pctBasic') v = (basicM * (c.freq === 'yearly' ? 12 : 1) * c.value) / 100;
    else v = (gross * c.value) / 100; // pctGross (monthly only)
    return Math.round(v);
  };
  let ME = 0, YE = 0, yearlyThisMonth = 0; const lines = [];
  for (const c of comps) if (c.kind === 'earn' && c.calc !== 'pctGross') {
    const a = amt(c, 0);
    if (c.freq === 'yearly') { YE += a; if (c.payMonth === mo) yearlyThisMonth += a; lines.push({ id: c.id, name: c.name, kind: 'earn', amount: c.payMonth === mo ? a : 0 }); }
    else { ME += a; lines.push({ id: c.id, name: c.name, kind: 'earn', amount: a }); }
  }
  let ded = 0;
  for (const c of comps) if (c.kind === 'ded') {
    const a = amt(c, ME);
    if (c.freq === 'yearly') { if (c.payMonth === mo) ded += a; lines.push({ id: c.id, name: c.name, kind: 'ded', amount: c.payMonth === mo ? a : 0 }); }
    else { ded += a; lines.push({ id: c.id, name: c.name, kind: 'ded', amount: a }); }
  }
  const gross = ME + yearlyThisMonth;
  const annualGross = ME * 12 + YE;
  let tds = 0, annualTax = 0;
  if (ver.taxMode === 'auto') {
    const taxable = Math.max(0, annualGross / 100 - E.TAX.stdDed);
    annualTax = Math.round(E.taxNewRupees(taxable) * 100);
    tds = Math.round(annualTax / 12);
  } else if (ver.taxMode === 'manual') { tds = Math.max(0, ver.manualTds || 0); annualTax = tds * 12; }
  return { gross, ded, tds, net: gross - ded - tds, annualGross, annualTax, growthSteps: k, lines };
};
E.sortedVersions = st => (st.salary.versions || []).slice().sort((a, b) => (a.from < b.from ? -1 : 1));
E.salaryAt = (st, ym) => {
  const vs = E.sortedVersions(st);
  const zero = { gross: 0, ded: 0, tds: 0, net: 0, annualGross: 0, annualTax: 0, growthSteps: 0 };
  if (!vs.length || ym < vs[0].from) return zero;
  let v = vs[0]; for (const x of vs) if (x.from <= ym) v = x;
  return E.monthPay(v, ym);
};

/* ───────── categories / buckets ───────── */
E.catById = (st, id) => st.categories.find(c => c.id === id);
E.bucketKeys = st => ['emergency', 'invest', 'general', ...st.goals.map(g => g.id)];
E.bucketBalance = (st, key) => {
  let bal = 0;
  if (key === 'emergency' || key === 'invest' || key === 'general') bal = st.buckets[key].opening;
  else { const g = st.goals.find(x => x.id === key); if (g) bal = g.opening || 0; }
  for (const t of st.txns) {
    if (t.bucket !== key) continue;
    if (t.type === 'save') bal += t.amount;
    else if (t.type === 'withdraw' || t.type === 'goalspend') bal -= t.amount;
  }
  return bal;
};

/* ───────── month statistics ───────── */
E.monthStats = (st, ym) => {
  const r = { ym, expense: 0, byCat: {}, needs: 0, wants: 0, otherInc: 0, salaryActual: 0, saved: 0, withdrawn: 0, savedBy: {}, cardSpend: 0, count: 0 };
  for (const t of st.txns) {
    if (t.date.slice(0, 7) !== ym) continue;
    r.count++;
    if (t.type === 'expense') {
      r.expense += t.amount; r.byCat[t.cat] = (r.byCat[t.cat] || 0) + t.amount;
      if (t.method === 'card') r.cardSpend += t.amount;
      const c = E.catById(st, t.cat); if (c) { if (c.bucket === 'needs') r.needs += t.amount; else r.wants += t.amount; }
    } else if (t.type === 'income') { if (t.source === 'salary') r.salaryActual += t.amount; else r.otherInc += t.amount; }
    else if (t.type === 'save') { r.saved += t.amount; r.savedBy[t.bucket] = (r.savedBy[t.bucket] || 0) + t.amount; }
    else if (t.type === 'withdraw') r.withdrawn += t.amount;
  }
  r.planned = E.salaryAt(st, ym);
  r.salary = r.salaryActual > 0 ? r.salaryActual : r.planned.net;
  r.salaryIsActual = r.salaryActual > 0;
  r.income = r.salary + r.otherInc;
  r.free = r.income + r.withdrawn - r.expense - r.saved; // money not yet assigned a job
  return r;
};

/* ───────── budget ───────── */
E.activeCats = st => st.categories.filter(c => !c.archived);
E.budgetTotals = st => {
  let needs = 0, wants = 0;
  for (const c of E.activeCats(st)) { const l = st.budget.limits[c.id] || 0; if (c.bucket === 'needs') needs += l; else wants += l; }
  const sp = st.budget.savePlan; const save = sp.emergency + sp.invest + sp.goals;
  return { needs, wants, save, total: needs + wants + save };
};
E.METHODS = {
  '50-30-20': { needs: 50, wants: 30, save: 20, label: '50 / 30 / 20 — needs / wants / save' },
  '70-20-10': { needs: 70, wants: 10, save: 20, label: '70 / 20 / 10 — spend / save / extra' },
  '60-20-20': { needs: 60, wants: 20, save: 20, label: '60 / 20 / 20 — heavier needs' },
  'aggressive': { needs: 50, wants: 20, save: 30, label: '50 / 20 / 30 — aggressive saver' },
  'custom': { needs: 50, wants: 30, save: 20, label: 'Custom' }
};
// Builds limits for income `net` by method; returns {limits, savePlan}
E.buildBudget = (st, net, pcts) => {
  const limits = {}; const cats = E.activeCats(st);
  for (const b of ['needs', 'wants']) {
    const pool = Math.floor((net * pcts[b]) / 100 / 100) * 100;
    const cs = cats.filter(c => c.bucket === b); const wsum = cs.reduce((a, c) => a + (c.weight || 1), 0) || 1;
    let used = 0; let biggest = null;
    for (const c of cs) {
      const v = Math.floor((pool * (c.weight || 1)) / wsum / 100) * 100; limits[c.id] = v; used += v;
      if (!biggest || v > limits[biggest]) biggest = c.id;
    }
    if (biggest) limits[biggest] += pool - used; // remainder to largest so total is exact
  }
  const save = Math.floor((net * pcts.save) / 100 / 100) * 100;
  let needsTotal = 0; for (const c of E.activeCats(st)) if (c.bucket === 'needs') needsTotal += limits[c.id] || 0;
  const emTarget = needsTotal * (st.assumptions.emergencyMonths || 6);
  const emFull = emTarget > 0 && E.bucketBalance(st, 'emergency') >= emTarget;
  const em = emFull ? 0 : Math.floor(save * 0.4 / 100) * 100;
  const goals = Math.floor(save * (emFull ? 0.3 : 0.2) / 100) * 100;
  const savePlan = { emergency: em, invest: save - em - goals, goals };
  return { limits, savePlan };
};
E.essentialMonthly = st => {
  // essentials = budgeted needs; fall back to actual last-3-month needs average
  const b = E.budgetTotals(st).needs; if (b > 0) return b;
  const ym = E.todayStr().slice(0, 7); let s = 0, n = 0;
  for (let i = 0; i < 3; i++) { const m = E.monthStats(st, E.ymAdd(ym, -i)); if (m.needs) { s += m.needs; n++; } }
  return n ? Math.round(s / n) : 0;
};
E.emergencyTarget = st => E.essentialMonthly(st) * (st.assumptions.emergencyMonths || 6);
E.baselineExpense = st => {
  let s = 0; for (const c of E.activeCats(st)) if (!c.isEmi) s += st.budget.limits[c.id] || 0; return s;
};

/* ───────── loans & EMI ───────── */
E.emi = (P, ratePct, months) => {
  if (P <= 0 || months <= 0) return 0;
  const r = ratePct / 1200; if (r === 0) return Math.round(P / months);
  const f = Math.pow(1 + r, months); return Math.round((P * r * f) / (f - 1));
};
E.loanEmiTotal = st => st.loans.reduce((a, l) => a + (l.monthsLeft > 0 ? l.emi : 0), 0);

/* ───────── goals ───────── */
E.defaultReturn = (months, A) => (months <= 12 ? A.returnCash : months <= 36 ? 6.5 : months <= 84 ? 9 : A.returnInvest);
E.goalParams = (g, st, nowYm) => {
  const A = st.assumptions;
  const n = E.ymIdx(g.deadline) - E.ymIdx(nowYm);
  const infl = g.house ? g.house.apprPct : (g.inflPct != null ? g.inflPct : A.inflation);
  const ret = g.retPct != null ? g.retPct : E.defaultReturn(Math.max(n, 0), A);
  return { n, infl, ret };
};
// nominal upfront amount needed `m` months from now
E.targetAfter = (g, st, nowYm, m) => {
  const { infl } = E.goalParams(g, st, nowYm); const f = Math.pow(1 + infl / 100, Math.max(m, 0) / 12);
  if (g.house) { const h = g.house; return Math.round(h.price * f * (h.dpPct + h.costPct) / 100); }
  return Math.round(g.target * f);
};
E.houseAt = (g, st, nowYm) => {
  const h = g.house; const { n, infl } = E.goalParams(g, st, nowYm);
  const priceF = Math.round(h.price * Math.pow(1 + infl / 100, Math.max(n, 0) / 12));
  const dp = Math.round(priceF * h.dpPct / 100), costs = Math.round(priceF * h.costPct / 100);
  const loan = priceF - dp; const emi = E.emi(loan, h.ratePct, h.tenureY * 12);
  return { priceF, dp, costs, loan, emi, upfront: dp + costs };
};
E.goalCalc = (g, st, nowYm) => {
  const bal = E.bucketBalance(st, g.id);
  const { n, infl, ret } = E.goalParams(g, st, nowYm);
  const ft = E.targetAfter(g, st, nowYm, n);
  const r = ret / 1200;
  let required;
  if (n <= 0) required = Math.max(0, ft - bal);
  else if (r === 0) required = Math.max(0, Math.round((ft - bal) / n));
  else {
    const gf = Math.pow(1 + r, n);
    required = Math.max(0, Math.round(((ft - bal * gf) * r) / (gf - 1)));
  }
  required = Math.ceil(required / 100) * 100; // whole rupees, rounded UP so paying it always reaches the target
  const plan = g.plan || 0;
  // projection with planned contribution
  let proj = bal; for (let i = 0; i < Math.max(n, 0); i++) proj = proj * (1 + r) + plan;
  const progress = ft > 0 ? Math.min(100, (bal / ft) * 100) : 100;
  let status;
  if (g.status === 'achieved') status = 'achieved';
  else if (n <= 0 && bal < ft) status = 'overdue';
  else if (proj >= ft) status = 'ontrack';
  else if (proj >= ft * 0.9) status = 'close';
  else status = 'behind';
  // earliest completion with current plan (target inflates too)
  let doneYm = null, b = bal;
  if (b >= E.targetAfter(g, st, nowYm, 0)) doneYm = nowYm;
  else if (plan > 0 || bal > 0) for (let m = 1; m <= 720; m++) {
    b = b * (1 + r) + plan;
    if (b >= E.targetAfter(g, st, nowYm, m)) { doneYm = E.ymAdd(nowYm, m); break; }
  }
  const out = { bal, n, infl, ret, ft, required, plan, proj, progress, status, doneYm };
  if (g.house) out.house = E.houseAt(g, st, nowYm);
  return out;
};
// Spread monthly free cash across active goals, earliest deadline first.
E.allocateFree = (st, nowYm, freeCash) => {
  const act = st.goals.filter(g => g.status === 'active').sort((a, b) => (a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : (a.prio || 9) - (b.prio || 9)));
  let left = Math.max(0, freeCash); const rows = []; let needTotal = 0;
  for (const g of act) {
    const c = E.goalCalc(g, st, nowYm); needTotal += c.required;
    const give = Math.min(left, c.required); left -= give;
    rows.push({ id: g.id, required: c.required, give, short: c.required - give });
  }
  return { rows, needTotal, leftover: left };
};

/* ───────── recurring (idempotent) ───────── */
E.recurringDue = (st, today) => {
  const out = []; const have = new Set(st.txns.map(t => t.id));
  const tYm = today.slice(0, 7);
  for (const r of st.recurring) {
    if (!r.active) continue;
    const startYm = r.start.slice(0, 7); let guard = 0;
    for (let ym = startYm; ym <= tYm && guard < 600; ym = E.ymAdd(ym, 1), guard++) {
      const [y, m] = ym.split('-').map(Number);
      if (r.freq === 'yearly' && m !== r.month) continue;
      const day = Math.min(r.day, E.daysIn(y, m));
      const date = `${ym}-${pad(day)}`;
      if (date < r.start || date > today) continue;
      if (r.end && date > r.end) continue;
      const id = `rec:${r.id}:${ym}`;
      if (have.has(id) || st.recSkip[id]) continue;
      out.push({ id, type: 'expense', date, amount: r.amount, cat: r.cat, note: r.name, method: r.method || 'upi', recId: r.id });
    }
  }
  return out;
};

/* ───────── forecast (month-by-month, start of career → retirement) ───────── */
E.retirementIdx = st => E.ymIdx(st.profile.dob) + st.profile.retireAge * 12;
E.forecast = (st, ov = {}) => {
  const A = Object.assign({}, st.assumptions, ov.assumptions || {});
  const nowYm = ov.nowYm || E.todayStr().slice(0, 7);
  const vs = E.sortedVersions(st);
  if (!E.isValidYm(st.profile.dob || '')) return { error: 'Set your birth month in Income → Profile.' };
  if (!vs.length) return { error: 'Add your salary in Income first.' };
  const retAge = ov.retireAge != null ? ov.retireAge : st.profile.retireAge;
  const retIdx = E.ymIdx(st.profile.dob) + retAge * 12;
  const nowIdx = E.ymIdx(nowYm), startIdx = Math.max(nowIdx, E.ymIdx(vs[0].from));
  if (retIdx <= startIdx) return { error: 'Retirement age must be after your first salary month.' };
  const refNet = E.salaryAt(st, E.idxYm(startIdx)).net;
  let baseExp = ov.baseExp != null ? ov.baseExp : E.baselineExpense(st), fallback = false;
  if (baseExp <= 0) { baseExp = Math.round(refNet * 0.6); fallback = true; }
  const mf = x => Math.pow(1 + x / 100, 1 / 12);
  const gE = mf(A.inflation + A.creep), rInv = mf(A.returnInvest) - 1, rCash = mf(A.returnCash) - 1, rDebt = mf(12) - 1; // overdrawn cash is effectively borrowing at ~12% p.a.
  let ratio = refNet > 0 ? st.budget.savePlan.invest / refNet : 0.1;
  ratio = Math.min(0.95, Math.max(0, ratio));
  if (ov.investRatio != null) ratio = ov.investRatio;
  const emPlan = st.budget.savePlan.emergency;
  const goals = st.goals.filter(g => g.status === 'active').map(g => {
    const c = E.goalCalc(g, st, nowYm);
    const dIdx = E.ymIdx(g.deadline);
    return { g, c, dIdx, contrib: g.plan > 0 ? g.plan : c.required, pool: c.bal, r: (c.ret / 1200), houseVal: 0, loan: 0, emi: 0, emiEnd: 0, done: false, hv: c.house || null };
  });
  const loans = st.loans.map(l => ({ bal: l.outstanding, r: l.rate / 1200, emi: l.emi, left: l.monthsLeft }));
  let inv = E.bucketBalance(st, 'invest'), cash = E.bucketBalance(st, 'general'), em = E.bucketBalance(st, 'emergency');
  let houseVal = 0, houseLoan = 0;
  const rows = []; let yInc = 0, yExp = 0, yInv = 0, firstDeficit = null, deficits = 0, fiIdx = null, minCash = Infinity;
  const essNow = E.essentialMonthly(st);
  for (let idx = startIdx; idx < retIdx; idx++) {
    const ym = E.idxYm(idx), t = idx - nowIdx, gf = Math.pow(gE, t);
    const pay = E.salaryAt(st, ym).net;
    let exp = baseExp * gf;
    for (const x of goals) if (x.hv && idx > x.dIdx) exp -= (x.g.house.rentSaved || 0) * gf;
    exp = Math.max(0, Math.round(exp));
    // loans
    let emi = 0;
    for (const l of loans) if (l.left > 0 && idx - nowIdx < l.left) { emi += l.emi; l.bal = Math.max(0, l.bal * (1 + l.r) - l.emi); }
    for (const x of goals) if (x.hv && x.done && idx > x.dIdx && x.hEmiLeft > 0) emi += x.hv.emi;
    // goal contributions
    let gC = 0; for (const x of goals) if (idx <= x.dIdx) gC += x.contrib;
    const invC = Math.round(pay * ratio);
    const emTarget = Math.round(essNow * gf * A.emergencyMonths);
    const emC = em < emTarget ? Math.min(emPlan, emTarget - em) : 0;
    // what-if lever: extra investing comes from idle cash first, then from cutting lifestyle spend (never from debt)
    const extraC = Math.round(pay * (ov.extraInvestPct || 0) / 100);
    const freeBase = pay - exp - emi - invC - emC - gC;
    const free = freeBase - extraC + Math.max(0, extraC - Math.max(freeBase, 0));
    if (free < 0) { deficits++; if (!firstDeficit) firstDeficit = ym; }
    cash = cash * (1 + (cash < 0 ? rDebt : rCash)) + free; em = em * (1 + rCash) + emC; inv = inv * (1 + rInv) + invC + extraC;
    // pools & purchases
    for (const x of goals) {
      if (!x.done && idx <= x.dIdx) x.pool = x.pool * (1 + x.r) + x.contrib;
      if (!x.done && idx === x.dIdx) {
        const need = E.targetAfter(x.g, st, nowYm, x.dIdx - nowIdx);
        cash += x.pool - need; x.pool = 0; x.done = true;
        if (x.hv) { x.val = x.hv.priceF; x.loanBal = x.hv.loan; x.houseAppr = mf(x.c.infl); x.hLoanR = x.g.house.ratePct / 1200; x.hEmiLeft = x.g.house.tenureY * 12; }
      }
    }
    // house after purchase: value grows, loan amortises
    for (const x of goals) if (x.hv && x.done && idx > x.dIdx) {
      x.val *= x.houseAppr;
      if (x.hEmiLeft > 0) { x.loanBal = Math.max(0, x.loanBal * (1 + x.hLoanR) - x.hv.emi); x.hEmiLeft--; if (x.hEmiLeft === 0) x.loanBal = 0; }
    }
    houseVal = goals.reduce((a, x) => a + (x.val || 0), 0);
    houseLoan = goals.reduce((a, x) => a + (x.loanBal || 0), 0);
    minCash = Math.min(minCash, cash);
    yInc += pay; yExp += exp + emi; yInv += invC + extraC;
    // financial-independence check
    const needNow = (exp * 12 * (A.replacement / 100)) / (A.swr / 100);
    if (fiIdx == null && inv >= needNow && needNow > 0) fiIdx = idx;
    if ((idx + 1) % 12 === 0 || idx === retIdx - 1) {
      const pools = goals.reduce((a, x) => a + (x.done ? 0 : x.pool), 0);
      const loansBal = loans.reduce((a, l) => a + l.bal, 0) + houseLoan;
      const real = Math.pow(1 + A.inflation / 100, t / 12);
      const nw = inv + cash + em + pools + houseVal - loansBal;
      rows.push({ ym, age: E.ageAt(st.profile.dob, ym), income: yInc, spend: yExp, invested: yInv, inv, cash: cash + em, houseVal, loans: loansBal, nw, nwReal: nw / real, invReal: inv / real });
      yInc = 0; yExp = 0; yInv = 0;
    }
  }
  const tEnd = retIdx - nowIdx, gfEnd = Math.pow(gE, tEnd);
  const loansEnd = loans.reduce((a, l) => a + l.bal, 0) + houseLoan;
  const corpus = Math.round(inv + cash + em); // negative cash = debt, deducted
  const annualRetExp = Math.round(baseExp * gfEnd * 12 * (A.replacement / 100));
  const needed = Math.round(annualRetExp / (A.swr / 100) + loansEnd);
  const realEnd = Math.pow(1 + A.inflation / 100, tEnd / 12);
  return {
    rows, corpus, needed, coverage: needed > 0 ? Math.max(0, corpus) / needed : 0,
    corpusReal: Math.round(corpus / realEnd), neededReal: Math.round(needed / realEnd),
    monthlyRetExpNominal: Math.round(annualRetExp / 12), monthlyRetExpReal: Math.round(annualRetExp / 12 / realEnd),
    fiAge: fiIdx != null ? Math.floor((fiIdx - E.ymIdx(st.profile.dob)) / 12) : null,
    fiYm: fiIdx != null ? E.idxYm(fiIdx) : null,
    deficits, firstDeficit, minCash: Number.isFinite(minCash) ? Math.round(minCash) : 0,
    ratio, fallback, startYm: E.idxYm(startIdx), retYm: E.idxYm(retIdx), baseExp
  };
};
// extra % of income that must be invested every month for corpus >= needed (null if impossible)
E.extraNeeded = (st, ov = {}) => {
  const base = E.forecast(st, ov); if (base.error) return null; if (base.coverage >= 1) return 0;
  let lo = 0, hi = 80;
  const cov = x => E.forecast(st, Object.assign({}, ov, { extraInvestPct: x })).coverage;
  if (cov(hi) < 1) return null;
  for (let i = 0; i < 28; i++) { const mid = (lo + hi) / 2; if (cov(mid) >= 1) hi = mid; else lo = mid; }
  return Math.ceil(hi * 10) / 10;
};

/* ───────── rule-book / health checks ───────── */
E.healthChecks = (st, ym, fc) => {
  const A = st.assumptions, out = []; const ms = E.monthStats(st, ym);
  const add = (id, title, status, detail, rule) => out.push({ id, title, status, detail, rule });
  const I = ms.income;
  const noIncome = I <= 0;
  const spent = ms.expense;
  if (noIncome) add('spend', 'Spend less than you earn', 'na', 'No income recorded or planned for this month yet.', 'Spend less than you earn');
  else add('spend', 'Spend less than you earn', spent + ms.saved <= I ? 'pass' : 'fail',
    spent + ms.saved <= I ? `Spent ${E.fmtC(spent)} + saved ${E.fmtC(ms.saved)} of ${E.fmtC(I)} income.` : `Outflow ${E.fmtC(spent + ms.saved)} exceeds income ${E.fmtC(I)} — you are ${E.fmtC(spent + ms.saved - I)} over.`, 'Spend less than you earn');
  // 50/30/20
  const m = E.METHODS[st.budget.method] || E.METHODS['50-30-20']; const pc = st.budget.pcts || m;
  if (noIncome || ms.count === 0) add('split', `${pc.needs}/${pc.wants}/${pc.save} split`, 'na', 'Log some expenses to see your actual split.', 'Budget split rule');
  else {
    const nP = E.pct(ms.needs, I), wP = E.pct(ms.wants, I), sP = E.pct(ms.saved, I);
    const ok = nP <= pc.needs + 2 && wP <= pc.wants + 2 && sP >= pc.save - 2;
    const warn = nP <= pc.needs + 10 && wP <= pc.wants + 10 && sP >= pc.save - 10;
    add('split', `${pc.needs}/${pc.wants}/${pc.save} split`, ok ? 'pass' : warn ? 'warn' : 'fail', `Needs ${nP.toFixed(0)}% · Wants ${wP.toFixed(0)}% · Saved ${sP.toFixed(0)}% (target ${pc.needs}/${pc.wants}/${pc.save}).`, 'Budget split rule');
  }
  // pay yourself first
  const plan = st.budget.savePlan.emergency + st.budget.savePlan.invest;
  if (plan <= 0) add('pyf', 'Pay yourself first', 'warn', 'No savings plan set in Budget. Decide the amount before you spend.', 'Pay yourself first');
  else { const done = (ms.savedBy.emergency || 0) + (ms.savedBy.invest || 0); add('pyf', 'Pay yourself first', done >= plan ? 'pass' : (ym < E.todayStr().slice(0, 7) ? 'fail' : 'warn'), `Logged ${E.fmtC(done)} of planned ${E.fmtC(plan)} to emergency + investments.`, 'Pay yourself first'); }
  // emergency fund
  const ess = E.essentialMonthly(st), emBal = E.bucketBalance(st, 'emergency');
  if (ess <= 0) add('em', 'Emergency fund', 'na', 'Set needs budget to compute your monthly essentials.', 'Emergency fund 3–6 months');
  else { const mo = emBal / ess; add('em', `Emergency fund (${A.emergencyMonths} months target)`, mo >= A.emergencyMonths ? 'pass' : mo >= 3 ? 'warn' : 'fail', `${mo.toFixed(1)} months covered — ${E.fmtC(emBal)} of ${E.fmtC(ess * A.emergencyMonths)}.`, 'Emergency fund 3–6 months'); }
  // EMI load
  const emi = E.loanEmiTotal(st), net = E.salaryAt(st, ym).net || I;
  if (!st.loans.length) add('emi', 'EMI load (≤ 40% of income)', 'pass', 'No loans tracked. Debt-free is the best EMI ratio.', 'EMI ≤ 40% of income');
  else if (net <= 0) add('emi', 'EMI load', 'na', 'Need income to compute.', 'EMI ≤ 40% of income');
  else { const p = E.pct(emi, net); add('emi', 'EMI load (≤ 40% of income)', p <= 30 ? 'pass' : p <= 40 ? 'warn' : 'fail', `EMIs ${E.fmtC(emi)} = ${p.toFixed(0)}% of take-home.`, 'EMI ≤ 40% of income'); }
  // credit card
  if (!A.creditLimit) add('cc', 'Credit card use (< 30% of limit)', 'na', 'Set your credit limit in Settings to track utilisation. Always pay in full.', 'Pay cards in full; utilisation < 30%');
  else { const p = E.pct(ms.cardSpend, A.creditLimit); add('cc', 'Credit card use (< 30% of limit)', p <= 30 ? 'pass' : p <= 50 ? 'warn' : 'fail', `Card spend ${E.fmtC(ms.cardSpend)} = ${p.toFixed(0)}% of limit. Pay the full bill by the due date.`, 'Pay cards in full; utilisation < 30%'); }
  // housing
  const housing = st.categories.filter(c => c.housing).reduce((a, c) => a + (ms.byCat[c.id] || 0), 0);
  if (I > 0 && housing > 0) { const p = E.pct(housing, I); add('house', 'Housing ≤ 30% of income', p <= 30 ? 'pass' : p <= 40 ? 'warn' : 'fail', `Housing costs are ${p.toFixed(0)}% of income.`, 'Rent/housing ≤ 30%'); }
  // insurance
  const ins = st.insurance;
  add('health', 'Health insurance', ins.health >= 1000000 ? 'pass' : ins.health >= 500000 * 100 ? 'warn' : 'fail', ins.health > 0 ? `Cover ${E.fmtC(ins.health)} (aim ≥ ₹10 L in metros; employer cover alone ends with the job).` : 'No health cover recorded. One hospital stay can wipe out years of savings.', 'Protect with insurance');
  const annualInc = E.salaryAt(st, ym).annualGross;
  if (!ins.dependents) add('term', 'Term life cover', 'na', 'Needed once someone depends on your income. Re-check when that changes.', 'Protect with insurance');
  else add('term', 'Term life cover (≥ 10× annual income)', annualInc > 0 && ins.term >= annualInc * 10 ? 'pass' : ins.term > 0 ? 'warn' : 'fail', `Cover ${E.fmtC(ins.term)} vs suggested ${E.fmtC(annualInc * 10)}.`, 'Protect with insurance');
  // lifestyle creep (last 3 vs prev 3 months)
  const ex = k => E.monthStats(st, E.ymAdd(ym, -k));
  const a = [0, 1, 2].map(ex), b = [3, 4, 5].map(ex);
  const sA = a.reduce((s, x) => s + x.expense, 0), sB = b.reduce((s, x) => s + x.expense, 0);
  const iA = a.reduce((s, x) => s + x.income, 0), iB = b.reduce((s, x) => s + x.income, 0);
  if (sB > 0 && iB > 0 && sA > 0) {
    const eg = (sA / sB - 1) * 100, ig = (iA / iB - 1) * 100;
    add('creep', 'Lifestyle creep', eg <= Math.max(ig, 0) + 3 ? 'pass' : eg <= Math.max(ig, 0) + 10 ? 'warn' : 'fail', `Spending ${eg >= 0 ? '+' : ''}${eg.toFixed(0)}% vs previous 3 months; income ${ig >= 0 ? '+' : ''}${ig.toFixed(0)}%.`, 'Avoid lifestyle inflation');
  } else add('creep', 'Lifestyle creep', 'na', 'Needs 6 months of history.', 'Avoid lifestyle inflation');
  // wants over budget
  let over = 0, tot = 0; for (const c of E.activeCats(st)) if (c.bucket === 'wants') { const l = st.budget.limits[c.id] || 0; tot += l; if (l > 0 && (ms.byCat[c.id] || 0) > l) over += (ms.byCat[c.id] - l); }
  if (tot > 0) add('wants', 'Wants within budget', over === 0 ? 'pass' : over < tot * 0.15 ? 'warn' : 'fail', over === 0 ? 'All want-categories within limit.' : `Over by ${E.fmtC(over)} across want-categories.`, 'Budget discipline');
  // goals
  const act = st.goals.filter(g => g.status === 'active');
  if (act.length) { const al = E.allocateFree(st, ym, Math.max(0, ms.free + ms.saved - (ms.savedBy.emergency || 0) - (ms.savedBy.invest || 0))); const planned = act.reduce((s, g) => s + (g.plan || 0), 0);
    const bad = act.filter(g => ['behind', 'overdue'].includes(E.goalCalc(g, st, ym).status));
    add('goals', 'Goals on track', bad.length === 0 ? 'pass' : bad.length < act.length ? 'warn' : 'fail', bad.length ? `${bad.length} of ${act.length} goals behind: ${bad.map(g => g.name).join(', ')}.` : `All ${act.length} goals on track (planned ${E.fmtC(planned)}/mo).`, 'Goal-based saving'); }
  // retirement
  if (fc && !fc.error) add('ret', 'Retirement on track', fc.coverage >= 1 ? 'pass' : fc.coverage >= 0.7 ? 'warn' : 'fail', `Projected corpus covers ${(fc.coverage * 100).toFixed(0)}% of what you will need (today's money: ${E.fmtC(fc.corpusReal)} vs ${E.fmtC(fc.neededReal)}).`, 'Invest consistently; 25–30× rule');
  // backup
  const days = st.meta.lastBackup ? Math.floor((Date.now() - st.meta.lastBackup) / 864e5) : null;
  add('backup', 'Data backup', days != null && days <= 30 ? 'pass' : days != null ? 'warn' : 'warn', days == null ? 'You have never exported a backup. Your data lives only in this browser.' : `Last backup ${days} day(s) ago.`, 'Back up your data');
  const sc = out.filter(o => o.status !== 'na'); const score = sc.length ? Math.round((sc.reduce((a, o) => a + (o.status === 'pass' ? 1 : o.status === 'warn' ? 0.5 : 0), 0) / sc.length) * 100) : 0;
  return { checks: out, score };
};
E.rule72 = r => (r > 0 ? { quick: 72 / r, exact: Math.log(2) / Math.log(1 + r / 100) } : null);

/* ───────── state: defaults, normalisation (used for load AND import) ───────── */
E.CAT_DEFAULTS = [
  { id: 'rent', name: 'Rent / Housing', icon: 'home', bucket: 'needs', weight: 35, housing: true },
  { id: 'food', name: 'Groceries & Food', icon: 'cart', bucket: 'needs', weight: 20 },
  { id: 'transport', name: 'Transportation', icon: 'bus', bucket: 'needs', weight: 8 },
  { id: 'utilities', name: 'Utilities & Bills', icon: 'bolt', bucket: 'needs', weight: 8 },
  { id: 'health', name: 'Health & Medical', icon: 'pulse', bucket: 'needs', weight: 5 },
  { id: 'insurance', name: 'Insurance Premiums', icon: 'shield', bucket: 'needs', weight: 6 },
  { id: 'emi', name: 'Loan EMIs', icon: 'bank', bucket: 'needs', weight: 10, isEmi: true },
  { id: 'edu', name: 'Education & Courses', icon: 'book', bucket: 'needs', weight: 8 },
  { id: 'dining', name: 'Dining & Cafés', icon: 'utensils', bucket: 'wants', weight: 20 },
  { id: 'ent', name: 'Entertainment', icon: 'film', bucket: 'wants', weight: 15 },
  { id: 'shop', name: 'Shopping', icon: 'bag', bucket: 'wants', weight: 22 },
  { id: 'subs', name: 'Subscriptions', icon: 'tv', bucket: 'wants', weight: 8 },
  { id: 'travel', name: 'Travel & Trips', icon: 'plane', bucket: 'wants', weight: 15 },
  { id: 'personal', name: 'Personal Care', icon: 'scissors', bucket: 'wants', weight: 6 },
  { id: 'gifts', name: 'Gifts & Giving', icon: 'gift', bucket: 'wants', weight: 6 },
  { id: 'misc', name: 'Miscellaneous', icon: 'more', bucket: 'wants', weight: 8 }
];
E.SCHEMA = 1;
E.defaultState = () => ({
  schema: E.SCHEMA,
  profile: { name: '', dob: '', retireAge: 60 },
  salary: { versions: [] },
  categories: E.CAT_DEFAULTS.map(c => Object.assign({ archived: false }, c)),
  budget: { method: '50-30-20', pcts: { needs: 50, wants: 30, save: 20 }, limits: {}, savePlan: { emergency: 0, invest: 0, goals: 0 } },
  txns: [], recurring: [], recSkip: {},
  buckets: { emergency: { opening: 0 }, invest: { opening: 0 }, general: { opening: 0 } },
  loans: [], goals: [],
  assumptions: { inflation: 6, returnInvest: 11, returnCash: 3.5, swr: 3.5, replacement: 100, creep: 1, emergencyMonths: 6, creditLimit: 0 },
  insurance: { health: 0, term: 0, dependents: false },
  meta: { created: Date.now(), lastBackup: 0, lastSaved: 0, theme: 'system', onboarded: false, hints: {} }
});
const num = (v, d, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const money = v => { v = Math.round(Number(v)); return Number.isFinite(v) && v >= 0 && v <= MAXP ? v : 0; };
const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const idOk = v => typeof v === 'string' && /^[A-Za-z0-9:_-]{1,60}$/.test(v);
// Returns {state, dropped:[...messages]}; NEVER throws on junk.
E.normalize = raw => {
  const d = E.defaultState(); const dropped = [];
  if (!raw || typeof raw !== 'object') return { state: d, dropped: ['Not a valid data file'], fatal: true };
  if (raw.schema && raw.schema > E.SCHEMA) dropped.push('File is from a newer app version; some data may be ignored.');
  const s = d;
  const p = raw.profile || {};
  s.profile = { name: str(p.name, 40), dob: E.isValidYm(p.dob) ? p.dob : '', retireAge: num(p.retireAge, 60, 30, 80) };
  // categories
  if (Array.isArray(raw.categories)) {
    const seen = new Set(), cats = [];
    for (const c of raw.categories) {
      if (!c || !idOk(c.id) || seen.has(c.id) || !str(c.name, 30)) { dropped.push('A category was invalid and skipped'); continue; }
      seen.add(c.id);
      cats.push({ id: c.id, name: str(c.name, 30), icon: str(c.icon, 12) || 'tag', bucket: c.bucket === 'wants' ? 'wants' : 'needs', weight: num(c.weight, 5, 1, 100), archived: !!c.archived, housing: !!c.housing, isEmi: !!c.isEmi });
    }
    if (cats.length) s.categories = cats;
  }
  const catIds = new Set(s.categories.map(c => c.id));
  // salary
  if (raw.salary && Array.isArray(raw.salary.versions)) {
    for (const v of raw.salary.versions) {
      if (!v || !E.isValidYm(v.from)) { dropped.push('A salary version had a bad date and was skipped'); continue; }
      const comps = [];
      for (const c of Array.isArray(v.comps) ? v.comps : []) {
        if (!c || !str(c.name, 30)) continue;
        const calc = ['fixed', 'pctBasic', 'pctGross'].includes(c.calc) ? c.calc : 'fixed';
        const kind = c.kind === 'ded' ? 'ded' : 'earn'; const freq = c.freq === 'yearly' ? 'yearly' : 'monthly';
        comps.push({ id: idOk(c.id) ? c.id : E.uid(), name: str(c.name, 30), kind, calc: (calc === 'pctGross' && (kind === 'earn' || freq === 'yearly')) ? 'fixed' : calc, value: calc === 'fixed' ? money(c.value) : num(c.value, 0, 0, 100), freq, payMonth: num(c.payMonth, 3, 1, 12) | 0, isBasic: !!c.isBasic && kind === 'earn' && freq === 'monthly' && calc === 'fixed', grow: c.grow !== false });
      }
      s.salary.versions.push({ id: idOk(v.id) ? v.id : E.uid(), from: v.from, comps, taxMode: ['auto', 'manual', 'none'].includes(v.taxMode) ? v.taxMode : 'auto', manualTds: money(v.manualTds), growthPct: num(v.growthPct, 8, 0, 100), appraisalMonth: num(v.appraisalMonth, 4, 1, 12) | 0 });
    }
  }
  // budget
  const b = raw.budget || {};
  s.budget.method = E.METHODS[b.method] ? b.method : '50-30-20';
  const bp = b.pcts || {}; const dm = E.METHODS[s.budget.method];
  s.budget.pcts = { needs: num(bp.needs, dm.needs, 0, 100), wants: num(bp.wants, dm.wants, 0, 100), save: num(bp.save, dm.save, 0, 100) };
  for (const [k, v] of Object.entries(b.limits || {})) if (catIds.has(k)) s.budget.limits[k] = money(v);
  const sp = b.savePlan || {}; s.budget.savePlan = { emergency: money(sp.emergency), invest: money(sp.invest), goals: money(sp.goals) };
  // goals
  const gids = new Set();
  for (const g of Array.isArray(raw.goals) ? raw.goals : []) {
    if (!g || !idOk(g.id) || gids.has(g.id) || !str(g.name, 40) || !E.isValidYm(g.deadline)) { dropped.push('A goal was invalid and skipped'); continue; }
    gids.add(g.id);
    const ng = { id: g.id, name: str(g.name, 40), kind: str(g.kind, 12) || 'custom', icon: str(g.icon, 12) || 'target', target: money(g.target), deadline: g.deadline, opening: money(g.opening), plan: money(g.plan), prio: num(g.prio, 5, 1, 9) | 0, inflPct: g.inflPct == null || g.inflPct === '' ? null : num(g.inflPct, 6, 0, 30), retPct: g.retPct == null || g.retPct === '' ? null : num(g.retPct, 8, 0, 30), status: ['active', 'achieved', 'paused'].includes(g.status) ? g.status : 'active', created: E.isValidYm(g.created) ? g.created : E.todayStr().slice(0, 7), notes: str(g.notes, 200), achieved: g.achieved && E.isValidDate(g.achieved.date) ? { date: g.achieved.date, cost: money(g.achieved.cost) } : null, house: null };
    if (g.house && typeof g.house === 'object') {
      const h = g.house; ng.house = { price: money(h.price), apprPct: num(h.apprPct, 5, 0, 20), dpPct: num(h.dpPct, 20, 0, 100), costPct: num(h.costPct, 8, 0, 30), ratePct: num(h.ratePct, 8.5, 0, 30), tenureY: num(h.tenureY, 20, 1, 40) | 0 || 20, rentSaved: money(h.rentSaved) };
      ng.target = ng.house.price;
    }
    s.goals.push(ng);
  }
  s.buckets = { emergency: { opening: money((raw.buckets || {}).emergency && raw.buckets.emergency.opening) }, invest: { opening: money((raw.buckets || {}).invest && raw.buckets.invest.opening) }, general: { opening: money((raw.buckets || {}).general && raw.buckets.general.opening) } };
  // transactions
  const tids = new Set(); const today = E.todayStr();
  for (const t of Array.isArray(raw.txns) ? raw.txns : []) {
    const ok = t && idOk(t.id) && !tids.has(t.id) && ['expense', 'income', 'save', 'withdraw', 'goalspend'].includes(t.type) && E.isValidDate(t.date) && Number.isFinite(Number(t.amount)) && Number(t.amount) > 0 && Number(t.amount) <= MAXP;
    if (!ok) { dropped.push('A transaction was invalid and skipped'); continue; }
    const nt = { id: t.id, type: t.type, date: t.date, amount: Math.round(Number(t.amount)), note: str(t.note, 80), method: ['upi', 'card', 'cash', 'bank'].includes(t.method) ? t.method : 'upi' };
    if (t.type === 'expense') { if (!catIds.has(t.cat)) { dropped.push('An expense had an unknown category and was skipped'); continue; } nt.cat = t.cat; if (t.recId && idOk(t.recId)) nt.recId = t.recId; }
    if (t.type === 'income') nt.source = t.source === 'salary' ? 'salary' : 'other';
    if (['save', 'withdraw', 'goalspend'].includes(t.type)) {
      const bk = t.bucket; if (!(['emergency', 'invest', 'general'].includes(bk) || gids.has(bk))) { dropped.push('A savings entry pointed to a missing goal and was skipped'); continue; }
      nt.bucket = bk;
    }
    tids.add(t.id); s.txns.push(nt);
  }
  s.txns.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // recurring
  for (const r of Array.isArray(raw.recurring) ? raw.recurring : []) {
    if (!r || !idOk(r.id) || !catIds.has(r.cat) || !E.isValidDate(r.start) || !str(r.name, 40) || !(Number(r.amount) > 0)) { dropped.push('A recurring item was invalid and skipped'); continue; }
    s.recurring.push({ id: r.id, name: str(r.name, 40), amount: money(r.amount), cat: r.cat, day: num(r.day, 1, 1, 31) | 0, freq: r.freq === 'yearly' ? 'yearly' : 'monthly', month: num(r.month, 1, 1, 12) | 0, start: r.start, end: E.isValidDate(r.end) ? r.end : '', active: r.active !== false, method: ['upi', 'card', 'cash', 'bank'].includes(r.method) ? r.method : 'upi' });
  }
  for (const k of Object.keys(raw.recSkip || {})) if (/^rec:[A-Za-z0-9_-]+:\d{4}-\d{2}$/.test(k)) s.recSkip[k] = true;
  for (const l of Array.isArray(raw.loans) ? raw.loans : []) {
    if (!l || !idOk(l.id) || !str(l.name, 40)) { dropped.push('A loan was invalid and skipped'); continue; }
    s.loans.push({ id: l.id, name: str(l.name, 40), outstanding: money(l.outstanding), rate: num(l.rate, 10, 0, 60), emi: money(l.emi), monthsLeft: num(l.monthsLeft, 0, 0, 600) | 0 });
  }
  const a = raw.assumptions || {}, da = s.assumptions;
  s.assumptions = { inflation: num(a.inflation, da.inflation, 0, 25), returnInvest: num(a.returnInvest, da.returnInvest, 0, 30), returnCash: num(a.returnCash, da.returnCash, 0, 15), swr: num(a.swr, da.swr, 1, 10), replacement: num(a.replacement, da.replacement, 20, 200), creep: num(a.creep, da.creep, 0, 15), emergencyMonths: num(a.emergencyMonths, 6, 1, 24) | 0, creditLimit: money(a.creditLimit) };
  const i = raw.insurance || {}; s.insurance = { health: money(i.health), term: money(i.term), dependents: !!i.dependents };
  const m = raw.meta || {}; s.meta = { created: num(m.created, Date.now(), 0, 9e15), lastBackup: num(m.lastBackup, 0, 0, 9e15), lastSaved: num(m.lastSaved, 0, 0, 9e15), theme: m.theme === 'light' ? 'light' : m.theme === 'dark' ? 'dark' : 'system', onboarded: !!m.onboarded, hints: (m.hints && typeof m.hints === 'object') ? Object.fromEntries(Object.entries(m.hints).slice(0, 40).filter(([k, v]) => /^[a-z0-9_-]{1,24}$/i.test(k) && v === true)) : {} };
  return { state: s, dropped };
};

if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.FE = E;
})(typeof window !== 'undefined' ? window : globalThis);
