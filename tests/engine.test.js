const assert = require('assert');
const E = require('../src/engine.js');
let n = 0; const t = (name, fn) => { try { fn(); n++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; } };
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''} expected ~${b} got ${a}`);

t('parseMoney shorthand & validation', () => {
  assert.strictEqual(E.parseMoney('2L'), 20000000);
  assert.strictEqual(E.parseMoney('1.5 cr'), 1500000000);
  assert.strictEqual(E.parseMoney('₹1,20,000'), 12000000);
  assert.strictEqual(E.parseMoney('50k'), 5000000);
  assert.strictEqual(E.parseMoney('0.29'), 29);
  assert.strictEqual(E.parseMoney('1.15'), 115);
  for (const bad of ['abc', '-5', '1e5', '', '  ', '1..2', '5 lakh crore', null, undefined, '99999999999999']) assert.strictEqual(E.parseMoney(bad), null, String(bad));
});
t('fmt Indian grouping', () => {
  assert.strictEqual(E.fmt(12345678), '₹1,23,456.78');
  assert.strictEqual(E.fmt(100000000), '₹10,00,000');
  assert.strictEqual(E.fmt(-5000), '−₹50');
  assert.strictEqual(E.fmtC(20000000), '₹2 L');
  assert.strictEqual(E.fmtC(2e9), '₹2 Cr');
  assert.strictEqual(E.fmt(0), '₹0');
});
t('dates', () => {
  assert.ok(E.isValidDate('2024-02-29')); assert.ok(!E.isValidDate('2025-02-29')); assert.ok(!E.isValidDate('2025-13-01'));
  assert.strictEqual(E.ymAdd('2026-11', 3), '2027-02'); assert.strictEqual(E.ymAdd('2026-01', -1), '2025-12');
  assert.strictEqual(E.ageAt('2006-05', '2026-12'), 20);
});
t('tax new regime', () => {
  assert.strictEqual(E.taxNewRupees(1200000), 0);
  assert.strictEqual(E.taxNewRupees(400000), 0);
  near(E.taxNewRupees(1300000), 78000, 0.01);
  near(E.taxNewRupees(1200100), 100 * 1.04, 0.01, 'marginal relief');
  near(E.taxNewRupees(3000000), 499200, 0.01);
});
const ver = (o = {}) => Object.assign({ id: 'v1', from: '2026-06', taxMode: 'auto', manualTds: 0, growthPct: 8, appraisalMonth: 4, comps: [
  { id: 'b', name: 'Basic', kind: 'earn', calc: 'fixed', value: 5000000, freq: 'monthly', isBasic: true },
  { id: 'h', name: 'HRA', kind: 'earn', calc: 'fixed', value: 2000000, freq: 'monthly' },
  { id: 's', name: 'Special', kind: 'earn', calc: 'fixed', value: 3000000, freq: 'monthly' },
  { id: 'bn', name: 'Bonus', kind: 'earn', calc: 'fixed', value: 12000000, freq: 'yearly', payMonth: 3 },
  { id: 'pf', name: 'PF', kind: 'ded', calc: 'pctBasic', value: 12, freq: 'monthly' }] }, o);
t('monthPay components, bonus month, tax', () => {
  const v = ver({ growthPct: 0 });
  const feb = E.monthPay(v, '2026-08'), mar = E.monthPay(v, '2027-03');
  assert.strictEqual(feb.gross, 10000000); assert.strictEqual(mar.gross, 22000000);
  assert.strictEqual(feb.ded, 600000);
  assert.strictEqual(feb.annualGross, 132000000);
  near(feb.tds, Math.round(4680000 / 12), 1, 'tds'); // 46,800 / 12
  assert.strictEqual(feb.net, feb.gross - feb.ded - feb.tds);
});
t('growth steps', () => {
  const v = ver({ from: '2026-06' });
  assert.strictEqual(E.monthPay(v, '2027-03').growthSteps, 0);
  assert.strictEqual(E.monthPay(v, '2027-04').growthSteps, 1);
  assert.strictEqual(E.monthPay(v, '2028-04').growthSteps, 2);
  assert.strictEqual(E.monthPay(ver({ from: '2026-04' }), '2026-04').growthSteps, 0);
  assert.strictEqual(E.monthPay(ver({ from: '2026-04' }), '2027-04').growthSteps, 1);
  assert.strictEqual(E.monthPay(ver({ from: '2026-04' }), '2027-03').growthSteps, 0);
});
t('salaryAt before start / versions', () => {
  const s = E.defaultState(); s.salary.versions = [ver({ growthPct: 0, taxMode: 'none' }), ver({ id: 'v2', from: '2027-01', growthPct: 0, taxMode: 'none', comps: [{ id: 'b', name: 'Basic', kind: 'earn', calc: 'fixed', value: 9000000, freq: 'monthly', isBasic: true }] })];
  assert.strictEqual(E.salaryAt(s, '2026-05').net, 0);
  assert.strictEqual(E.salaryAt(s, '2026-07').gross, 10000000);
  assert.strictEqual(E.salaryAt(s, '2027-01').gross, 9000000);
});
t('emi', () => { const e = E.emi(800000000, 8.5, 240); assert.ok(e > 6900000 && e < 7000000, e); assert.strictEqual(E.emi(1200000, 0, 12), 100000); assert.strictEqual(E.emi(0, 5, 10), 0); });
const base = () => { const s = E.defaultState(); s.profile.dob = '2006-05'; s.salary.versions = [ver({ growthPct: 0, taxMode: 'none', comps: [{ id: 'b', name: 'Basic', kind: 'earn', calc: 'fixed', value: 10000000, freq: 'monthly', isBasic: true }] })]; return s; };
t('recurring idempotent + day clamp + skip', () => {
  const s = base(); s.recurring.push({ id: 'r1', name: 'Rent', amount: 1500000, cat: 'rent', day: 31, freq: 'monthly', month: 1, start: '2026-01-31', end: '', active: true, method: 'upi' });
  const d1 = E.recurringDue(s, '2026-04-10'); assert.deepStrictEqual(d1.map(x => x.date), ['2026-01-31', '2026-02-28', '2026-03-31']);
  s.txns.push(...d1); assert.strictEqual(E.recurringDue(s, '2026-04-10').length, 0);
  s.txns = s.txns.filter(x => x.date !== '2026-02-28'); s.recSkip['rec:r1:2026-02'] = true; assert.strictEqual(E.recurringDue(s, '2026-04-10').length, 0);
  s.recurring[0].freq = 'yearly'; s.recurring[0].month = 3; s.txns = []; s.recSkip = {}; assert.deepStrictEqual(E.recurringDue(s, '2027-06-01').map(x => x.date), ['2026-03-31', '2027-03-31']);
});
t('buckets & month stats cash-flow identity', () => {
  const s = base(); s.buckets.emergency.opening = 100000;
  s.txns.push({ id: 'a1', type: 'expense', date: '2026-07-05', amount: 200000, cat: 'food', method: 'card' },
    { id: 'a2', type: 'save', date: '2026-07-06', amount: 300000, bucket: 'emergency' },
    { id: 'a3', type: 'withdraw', date: '2026-07-07', amount: 50000, bucket: 'emergency' },
    { id: 'a4', type: 'income', date: '2026-07-08', amount: 100000, source: 'other' });
  assert.strictEqual(E.bucketBalance(s, 'emergency'), 100000 + 300000 - 50000);
  const m = E.monthStats(s, '2026-07');
  assert.strictEqual(m.income, 10000000 + 100000); assert.strictEqual(m.free, m.income + 50000 - 200000 - 300000); assert.strictEqual(m.cardSpend, 200000);
  s.txns.push({ id: 'a5', type: 'income', date: '2026-07-01', amount: 9500000, source: 'salary' });
  assert.strictEqual(E.monthStats(s, '2026-07').salary, 9500000);
});
t('buildBudget sums exactly', () => {
  const s = base(); const net = 9999937; const b = E.buildBudget(s, net, { needs: 50, wants: 30, save: 20 });
  s.budget.limits = b.limits; s.budget.savePlan = b.savePlan; const T = E.budgetTotals(s);
  assert.strictEqual(T.needs, Math.floor(net * 0.5 / 100) * 100); assert.strictEqual(T.wants, Math.floor(net * 0.3 / 100) * 100);
  assert.strictEqual(T.save, Math.floor(net * 0.2 / 100) * 100);
  assert.ok(T.total <= net);
});
t('goal required (0% / 0 inflation)', () => {
  const s = base(); s.goals.push({ id: 'g1', name: 'Bag', kind: 'luxury', icon: '👜', target: 20000000, deadline: '2027-10', opening: 0, plan: 2000000, prio: 1, inflPct: 0, retPct: 0, status: 'active', created: '2026-12', house: null });
  const c = E.goalCalc(s.goals[0], s, '2026-12'); assert.strictEqual(c.n, 10); assert.strictEqual(c.required, 2000000); assert.strictEqual(c.status, 'ontrack'); assert.strictEqual(c.doneYm, '2027-10');
  s.txns.push({ id: 'g', type: 'save', date: '2026-12-01', amount: 5000000, bucket: 'g1' });
  assert.strictEqual(E.goalCalc(s.goals[0], s, '2026-12').required, 1500000);
});
t('goal required with return matches FV', () => {
  const s = base(); const g = { id: 'g1', name: 'X', kind: 'mid', icon: '🎯', target: 100000000, deadline: '2031-12', opening: 0, plan: 0, prio: 1, inflPct: 0, retPct: 12, status: 'active', created: '2026-12', house: null }; s.goals.push(g);
  const c = E.goalCalc(g, s, '2026-12'); const r = 0.01; let b = 0; for (let i = 0; i < 60; i++) b = b * (1 + r) + c.required;
  assert.ok(b >= 100000000 - 1 && b - 100000000 < 20000, 'FV '+b);
});
t('house goal', () => {
  const s = base(); s.goals.push({ id: 'h', name: 'House', kind: 'house', icon: '🏠', target: 0, deadline: '2036-12', opening: 0, plan: 0, prio: 1, inflPct: null, retPct: null, status: 'active', created: '2026-12', house: { price: 20000000000, apprPct: 5, dpPct: 20, costPct: 8, ratePct: 8.5, tenureY: 20, rentSaved: 1500000 } });
  const c = E.goalCalc(s.goals[0], s, '2026-12'); const h = c.house;
  near(h.priceF, 20000000000 * Math.pow(1.05, 10), 100); near(h.upfront, h.priceF * 0.28, 2); assert.strictEqual(h.loan, h.priceF - h.dp); assert.ok(c.required > 0);
});
t('forecast matches closed-form FV', () => {
  const s = base(); s.assumptions = Object.assign(s.assumptions, { inflation: 0, creep: 0, returnInvest: 12, returnCash: 0 });
  s.budget.limits = { food: 6000000 }; s.budget.savePlan = { emergency: 0, invest: 1000000, goals: 0 }; s.profile.retireAge = 60;
  const fc = E.forecast(s, { nowYm: '2026-12' }); assert.ok(!fc.error, fc.error);
  const N = E.ymIdx('2066-05') - E.ymIdx('2026-12'); const r = Math.pow(1.12, 1 / 12) - 1;
  const fv = 1000000 * ((Math.pow(1 + r, N) - 1) / r); const cashAcc = (10000000 - 6000000 - 1000000) * N;
  near(fc.corpus, fv + cashAcc, 5000, 'corpus');
  assert.strictEqual(fc.rows[fc.rows.length - 1].age, 59); assert.strictEqual(fc.deficits, 0);
});
t('forecast flags deficits & extraNeeded', () => {
  const s = base(); s.budget.limits = { food: 11000000 }; s.budget.savePlan = { emergency: 0, invest: 0, goals: 0 };
  const fc = E.forecast(s, { nowYm: '2026-12' }); assert.ok(fc.deficits > 0 && fc.firstDeficit);
  const s2 = base(); s2.budget.limits = { food: 5000000 }; s2.budget.savePlan = { emergency: 0, invest: 500000, goals: 0 };
  const x = E.extraNeeded(s2, { nowYm: '2026-12' }); assert.ok(x === null || x >= 0);
  if (x > 0) { const f2 = E.forecast(s2, { nowYm: '2026-12', extraInvestPct: x }); assert.ok(f2.coverage >= 0.999, f2.coverage); }
});
t('forecast with house + loans does not NaN', () => {
  const s = base(); s.budget.limits = { food: 4000000, rent: 2000000 }; s.budget.savePlan = { emergency: 200000, invest: 1500000, goals: 0 };
  s.loans.push({ id: 'l1', name: 'Edu', outstanding: 50000000, rate: 9, emi: 700000, monthsLeft: 84 });
  s.goals.push({ id: 'h', name: 'House', kind: 'house', icon: '🏠', target: 0, deadline: '2038-12', opening: 0, plan: 0, prio: 1, inflPct: null, retPct: null, status: 'active', created: '2026-12', house: { price: 15000000000, apprPct: 5, dpPct: 20, costPct: 8, ratePct: 8.5, tenureY: 20, rentSaved: 2000000 } });
  const fc = E.forecast(s, { nowYm: '2026-12' });
  for (const r of fc.rows) for (const k of Object.keys(r)) if (typeof r[k] === 'number') assert.ok(Number.isFinite(r[k]), k + ' ' + r.ym);
  assert.ok(Number.isFinite(fc.corpus) && Number.isFinite(fc.needed));
  const row = fc.rows.find(r => r.ym === '2040-12'); assert.ok(row.houseVal > 0 && row.loans > 0);
});
t('normalize rejects junk, never throws', () => {
  for (const j of [null, 5, 'x', [], {}, { txns: 'no' }, { txns: [null, 1, { id: 'a' }] }, { categories: [{}], goals: [{}], recurring: [1], loans: [2] }]) { const r = E.normalize(j); assert.ok(r.state && Array.isArray(r.state.categories)); }
  const raw = E.defaultState(); raw.txns.push({ id: 'ok1', type: 'expense', date: '2026-01-01', amount: 100, cat: 'food' }, { id: 'bad1', type: 'expense', date: '2026-02-30', amount: 100, cat: 'food' }, { id: 'bad2', type: 'expense', date: '2026-01-01', amount: -5, cat: 'food' }, { id: 'bad3', type: 'expense', date: '2026-01-01', amount: 5, cat: 'nope' }, { id: 'ok1', type: 'expense', date: '2026-01-01', amount: 5, cat: 'food' });
  const r = E.normalize(JSON.parse(JSON.stringify(raw))); assert.strictEqual(r.state.txns.length, 1); assert.strictEqual(r.dropped.length, 4);
  const rt = E.normalize(JSON.parse(JSON.stringify(base()))); assert.strictEqual(rt.dropped.length, 0); assert.strictEqual(rt.state.salary.versions.length, 1);
});
t('health checks run on empty and full state', () => {
  let r = E.healthChecks(E.defaultState(), '2026-12', null); assert.ok(Array.isArray(r.checks));
  const s = base(); s.budget.limits = { food: 4000000 }; s.budget.savePlan = { emergency: 0, invest: 1000000, goals: 0 };
  r = E.healthChecks(s, '2026-12', E.forecast(s, { nowYm: '2026-12' })); assert.ok(r.score >= 0 && r.score <= 100);
});
console.log(`\n${n} passed` + (process.exitCode ? ' — WITH FAILURES' : ''));
t('buildBudget funds emergency first when fund is empty', () => {
  const s = base(); const b = E.buildBudget(s, 8500000, { needs: 50, wants: 30, save: 20 });
  assert.ok(b.savePlan.emergency > 0, 'emergency should be >0'); assert.strictEqual(b.savePlan.emergency + b.savePlan.invest + b.savePlan.goals, Math.floor(8500000 * 0.2 / 100) * 100);
  s.buckets.emergency.opening = 1e10; const b2 = E.buildBudget(s, 8500000, { needs: 50, wants: 30, save: 20 }); assert.strictEqual(b2.savePlan.emergency, 0);
});
console.log('done');
t('meta: theme, onboarding flag and tips are sanitised; category icons survive a round trip', () => {
  const s = E.defaultState(); assert.strictEqual(s.meta.theme, 'system'); assert.strictEqual(s.meta.onboarded, false);
  const raw = JSON.parse(JSON.stringify(s)); raw.meta.theme = 'neon'; raw.meta.hints = { ok: true, 'bad key!': true, x: 'yes' }; raw.meta.onboarded = 1;
  const r = E.normalize(raw).state; assert.strictEqual(r.meta.theme, 'system'); assert.deepStrictEqual(r.meta.hints, { ok: true }); assert.strictEqual(r.meta.onboarded, true);
  assert.ok(r.categories.every(c => c.icon && c.icon.length > 0), 'every category keeps an icon');
  raw.categories[0].icon = '🏠'; assert.strictEqual(E.normalize(raw).state.categories[0].icon, '🏠'); // legacy emoji kept; the UI maps it to an icon
});
console.log('done');
