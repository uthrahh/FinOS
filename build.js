/* FiTrack build: concatenates src/ into one offline file at dist/index.html (fonts embedded, no network). */
const fs = require('fs'), path = require('path');
const r = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const font = (file, family, range) => `@font-face{font-family:"${family}";font-style:normal;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'src', 'fonts', file)).toString('base64')}) format("woff2");unicode-range:${range}}`;
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const fonts = [font('inter-latin-wght-normal.woff2', 'Inter', LATIN), font('inter-latin-ext-wght-normal.woff2', 'Inter', EXT), font('fraunces-latin-wght-normal.woff2', 'Fraunces', LATIN)].join('\n');
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23171614'/%3E%3Cpath d='M9 22V10h10M9 16h7' stroke='%23f1efea' stroke-width='2.6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='22.5' cy='21.5' r='2.4' fill='%238db4f4'/%3E%3C/svg%3E";
const html = `<!doctype html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="description" content="FiTrack: plan your salary, budget, expenses, savings and goals, and forecast your money from your first paycheque to retirement. Private and offline.">
<meta name="color-scheme" content="dark light">
<title>FiTrack</title>
<link rel="icon" href="${icon}">
<style>${fonts}\n${r('style.css')}</style></head>
<body><a class="skip" href="#main">Skip to content</a><div id="app"><div class="app" aria-hidden="true"><div></div><main><div class="skel" style="height:44px;width:280px"></div><div class="skel" style="height:110px;margin-top:28px"></div><div class="skel" style="height:260px;margin-top:16px"></div></main></div></div><div id="modal"></div><div id="toast" role="status" aria-live="polite"></div>
<noscript>FiTrack needs JavaScript. Nothing leaves your device.</noscript>
<script>${r('engine.js')}</script>
<script>${r('icons.js')}\n${r('core.js')}\n${r('views.js')}\n${r('pages.js')}\n${r('actions.js')}</script>
</body></html>`;
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), html);
console.log('built dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
