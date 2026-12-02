# FiTrack

A private, offline money planner: salary and its variables, budgets, expenses, savings, goals (a ₹2 L bag to a ₹2 Cr house) and a month-by-month forecast from your first paycheque to retirement.

Everything runs in your browser and is saved in its local storage. Nothing is sent anywhere (the page's Content-Security-Policy blocks all network access). Export a backup from Settings regularly.

## Use it

- Double-click `dist/index.html`, or run `npm start` and open http://localhost:5173.
- First visit opens a three-step welcome. Your data lives in that browser on that device.

## Develop

```powershell
npm run build   # src/ -> dist/index.html (single offline file, fonts embedded)
npm test        # 20+ checks on the calculation engine
npm start       # build and serve dist/ on localhost:5173
```

| Path | What it is |
|---|---|
| `src/engine.js` | Pure logic, no DOM: money as integer paise, salary and tax, budget, goals, forecast, health checks, sanitiser |
| `src/core.js` | State, persistence, form and toast primitives, SVG charts |
| `src/icons.js` | One stroke icon set (no emoji in the UI) |
| `src/views.js` | App shell (sidebar, tab bar) and the main pages |
| `src/pages.js` | Welcome, More and 404 pages |
| `src/actions.js` | Forms, events, routing, boot |
| `src/style.css` | Design tokens and components (light and dark) |
| `src/fonts/` | Inter and Fraunces variable fonts (SIL OFL 1.1), embedded at build time |

Pages are hash routes (`#budget`, `#goal/<id>`), so Back, Forward and open-in-new-tab work.

## Design rules this app follows

One accent colour and true neutrals, no gradients or glass, no emoji as UI, Fraunces for headings and Inter for everything else (tabular numbers), real light and dark themes (default: match the device), motion tokens with reduced-motion respected, 44px touch targets, visible focus, skip link, tips shown once and again only on request, empty, error and 404 states, and a three-step first-run flow.

Tax figures are estimates (simplified new regime). Forecasts are projections, not promises. This is not financial advice.
