/* FiTrack — extra pages: first-run welcome (3 short steps), mobile "More", and the 404 */
'use strict';
let wStep = 1, wMethod = '50-30-20';

const steps3 = n => `<div class="steps" role="img" aria-label="Step ${n} of 3">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;
function vWelcome() {
  const hasSal = S.salary.versions.length > 0;
  if (wStep === 1) return `<div class="welcome">${steps3(1)}<h1>Let's set up your money plan</h1><p class="mut" style="margin:0 0 24px">Three short steps, about a minute. You can change everything later.</p>
  <form data-form="w1" novalidate>${tf('name', 'What should we call you? (optional)', S.profile.name, 'Your first name', 40)}${mof('dob', 'Birth month', S.profile.dob)}${nf('retireAge', 'Planned retirement age', S.profile.retireAge || 60)}<div class="err" role="alert"></div><div class="row sb"><button type="button" class="btn ghost" data-act="wskip">Skip setup</button><button class="btn pri">Continue${ic('arrowR', 16)}</button></div></form></div>`;
  if (wStep === 2) return `<div class="welcome">${steps3(2)}<h1>What do you earn?</h1><p class="mut" style="margin:0 0 24px">${hasSal ? 'Your salary plan is saved. Continue when you are ready.' : 'Enter what lands in your bank account each month. You can break it into basic, HRA, bonus and deductions later. Not earning yet? Use the month you expect to start.'}</p>
  ${hasSal ? `<div class="banner i"><span>${ic('check')}<span>Salary plan saved. Take-home is ${F.fmt(F.salaryAt(S, S.salary.versions[0].from).net)} a month from ${esc(monthNice(F.sortedVersions(S)[0].from))}.</span></span></div><div class="row sb"><button class="btn ghost" data-act="wback">${ic('arrowL', 16)}Back</button><button class="btn pri" data-act="wnext">Continue${ic('arrowR', 16)}</button></div>`
    : `<form data-form="w2" novalidate>${mof('from', 'First salary month', nowYm())}${mf('net', 'Monthly in-hand salary', '', 'e.g. 45000, 45k')}${nf('growthPct', 'Expected yearly raise %', 8)}<div class="err" role="alert"></div><div class="row sb"><button type="button" class="btn ghost" data-act="wback">${ic('arrowL', 16)}Back</button><button class="btn pri">Continue${ic('arrowR', 16)}</button></div><div style="margin-top:18px"><button type="button" class="btn sm ghost" data-act="quicksalary">I have a payslip breakdown</button><button type="button" class="btn sm ghost" data-act="wnext">I'll add this later</button></div></form>`}</div>`;
  const methods = [['50-30-20', '50 / 30 / 20', 'Balanced. Needs, wants, savings.'], ['70-20-10', '70 / 20 / 10', 'More room for spending, lighter savings.'], ['60-20-20', '60 / 20 / 20', 'A middle path.'], ['aggressive', 'Aggressive saver', 'For fast goals or early retirement.']].filter(m => F.METHODS[m[0]]);
  return `<div class="welcome">${steps3(3)}<h1>How should we split your pay?</h1><p class="mut" style="margin:0 0 20px">Pick a starting point. We will turn it into a limit for every category, and you can change any of them.</p>
  <div class="stack" role="radiogroup" aria-label="Budgeting method">${methods.map(m => `<button type="button" role="radio" aria-checked="${wMethod === m[0]}" data-act="wmethod" data-id="${m[0]}" class="btn" style="width:100%;justify-content:flex-start;min-height:60px;text-align:left;gap:14px;${wMethod === m[0] ? 'border-color:var(--ac);background:var(--ac-soft)' : ''}"><span style="flex:1;display:block;white-space:normal"><b style="display:block">${m[1]}</b><span class="small mut" style="font-weight:400">${m[2]}</span></span>${wMethod === m[0] ? ic('check', 18, 'pos') : ''}</button>`).join('')}</div>
  <div class="row sb" style="margin-top:24px"><button class="btn ghost" data-act="wback">${ic('arrowL', 16)}Back</button><button class="btn pri" data-act="wfinish">Build my plan</button></div></div>`;
}
function vMore() {
  const items = [['income', 'income', 'Income', 'Salary, variables and tax estimate'], ['savings', 'savings', 'Savings', 'Emergency fund, investments, loans, net worth'], ['forecast', 'forecast', 'Forecast', 'Your first paycheque to retirement'], ['rules', 'rules', 'Rulebook', 'Health check and calculators'], ['settings', 'settings', 'Settings', 'Assumptions, appearance and backups']];
  return head('More', 'The rest of FiTrack.') + `<nav class="mlist" aria-label="More pages">${items.map(i => `<a href="#${i[0]}"><span class="gicon">${ic(i[1], 19)}</span><span class="m"><b>${i[2]}</b><small>${i[3]}</small></span>${ic('chevR', 18)}</a>`).join('')}</nav>`;
}
function vNotFound() {
  return `<div class="nf"><div class="code" aria-hidden="true">404</div><h1>That page doesn't exist</h1><p class="mut">The link may be old or mistyped. Your data is untouched.</p><div class="row" style="margin-top:20px"><a class="btn pri" href="#dash">Go to dashboard</a><button class="btn ghost" onclick="history.back()">Go back</button></div></div>`;
}
Object.assign(VIEWS, { welcome: vWelcome, more: vMore, notfound: vNotFound });

/* ───────── welcome handlers ───────── */
function finishWelcome(toast_) { S.meta.onboarded = true; wStep = 1; commit(); nav('dash'); if (toast_) setTimeout(() => toast(toast_), 120); }
const ACT_EXTRA = {
  wskip: () => finishWelcome(),
  wback: () => { wStep = Math.max(1, wStep - 1); render(); },
  wnext: () => { wStep = Math.min(3, wStep + 1); render(); },
  wmethod: el => { wMethod = el.dataset.id; render(); },
  wfinish: () => {
    const m = F.METHODS[wMethod]; if (m) { S.budget.method = wMethod; S.budget.pcts = { needs: m.needs, wants: m.wants, save: m.save }; }
    const ms = F.monthStats(S, nowYm());
    let msg = 'Setup saved. Add your salary on the Income page to build a budget.';
    if (ms.income > 0 && m) { const b = F.buildBudget(S, ms.income, S.budget.pcts); S.budget.limits = b.limits; S.budget.savePlan = b.savePlan; msg = 'Your plan is ready. Review the limits on the Budget page.'; }
    finishWelcome(msg);
  }
};
document.addEventListener('submit', e => {
  const f = e.target, k = f.dataset && f.dataset.form; if (k !== 'w1' && k !== 'w2') return;
  e.preventDefault(); const v = Object.fromEntries([...new FormData(f).entries()].map(([a, x]) => [a, String(x).trim()])), er = $('.err', f);
  $$('input.bad', f).forEach(i => i.classList.remove('bad'));
  if (k === 'w1') {
    if (!F.isValidYm(v.dob)) { markBad(f, 'dob'); er.textContent = 'Pick your birth month. The forecast needs your age.'; return; }
    const age = F.ageAt(v.dob, nowYm()); if (age < 10 || age > 90) { markBad(f, 'dob'); er.textContent = `That makes you ${age}. Check the birth month.`; return; }
    const ra = needNum(f, v, 'retireAge', 'Retirement age', 30, 80); if (ra.err) { er.textContent = ra.err; return; }
    if (ra.x <= age) { markBad(f, 'retireAge'); er.textContent = 'Retirement age must be above your current age.'; return; }
    S.profile = { name: v.name.slice(0, 40), dob: v.dob, retireAge: Math.round(ra.x) }; wStep = 2; commit(); return;
  }
  if (!F.isValidYm(v.from)) { markBad(f, 'from'); er.textContent = 'Pick the month.'; return; }
  const net = needMoney(f, v, 'net', 'In-hand salary'); if (net.err) { er.textContent = net.err; return; }
  const g = needNum(f, v, 'growthPct', 'Yearly raise', 0, 100); if (g.err) { er.textContent = g.err; return; }
  const ver = { id: uid('v'), from: v.from, comps: [{ id: uid('c'), name: 'Take-home pay', kind: 'earn', calc: 'fixed', value: net.p, freq: 'monthly', payMonth: 3, isBasic: true, grow: true }], taxMode: 'none', manualTds: 0, growthPct: g.x, appraisalMonth: 4 };
  S.salary.versions.push(ver); incVer = ver.id; wStep = 3; commit();
});
