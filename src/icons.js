/* FiTrack — one consistent stroke icon set (24px grid, 1.6 stroke, round caps). No emoji in the UI. */
'use strict';
const ICONS = {
  dash: 'M4 4h7v7H4z M13 4h7v4h-7z M13 10.5h7V20h-7z M4 13h7v7H4z',
  income: 'M3.5 7.5A2.5 2.5 0 0 1 6 5h12.5v3.5 M3.5 7.5V17A2.5 2.5 0 0 0 6 19.5h13.5a1 1 0 0 0 1-1V9.5a1 1 0 0 0-1-1H6a2.5 2.5 0 0 1-2.5-1 M16 14h1.5',
  budget: 'M12 3a9 9 0 1 0 9 9h-9z M15 3.5A9 9 0 0 1 20.5 9H15z',
  expenses: 'M5 8h13l-3-3 M19 16H6l3 3',
  savings: 'M4 7c0-1.1 3.6-2 8-2s8 .9 8 2-3.6 2-8 2-8-.9-8-2z M4 7v5c0 1.1 3.6 2 8 2s8-.9 8-2V7 M4 12v5c0 1.1 3.6 2 8 2s8-.9 8-2v-5',
  goals: 'M6 21V4 M6 5h11l-2 4 2 4H6',
  forecast: 'M3 17l6-6 4 4 8-8 M15 7h6v6',
  rules: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8 12.5l2.7 2.7L16 9.5',
  settings: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 4v6 M9 14v6',
  plus: 'M12 5v14 M5 12h14',
  x: 'M6 6l12 12 M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  chevL: 'M14.5 6l-6 6 6 6',
  chevR: 'M9.5 6l6 6-6 6',
  chevD: 'M6 9.5l6 6 6-6',
  alert: 'M12 4l9 16H3z M12 10v4.5 M12 17.3v.01',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 11v5 M12 7.8v.01',
  undo: 'M9 5L4 10l5 5 M4 10h9.5a5.5 5.5 0 0 1 0 11H10',
  download: 'M12 4v11 M7.5 11L12 15.5 16.5 11 M5 20h14',
  upload: 'M12 15V4.5 M7.5 8.5L12 4l4.5 4.5 M5 20h14',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4-4',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M9.6 9.6a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1.9-1.1 1.7 M12 17v.01',
  trash: 'M5 7h14 M9 7V4.5h6V7 M7 7l1 13h8l1-13',
  edit: 'M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z M14.5 6.5l3 3',
  pause: 'M8.5 5v14 M15.5 5v14',
  play: 'M8 5v14l11-7z',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8z',
  repeat: 'M4 11V9a3 3 0 0 1 3-3h12 M16 3l3 3-3 3 M20 13v2a3 3 0 0 1-3 3H5 M8 21l-3-3 3-3',
  arrowR: 'M5 12h14 M13 6l6 6-6 6',
  arrowL: 'M19 12H5 M11 6l-6 6 6 6',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  calendar: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z M4 10h16 M8 3v4 M16 3v4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M5.3 18.7l1.4-1.4 M17.3 6.7l1.4-1.4',
  bulb: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  lock: 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  flag: 'M6 21V4 M6 5h11l-2 4 2 4H6',
  /* categories & goal kinds */
  home: 'M4 11l8-7 8 7 M6 9.5V20h12V9.5 M10 20v-5h4v5',
  cart: 'M3 4h2.5l2 11h10.5l2-8H7 M9.5 20v.01 M17 20v.01',
  bus: 'M5 5h14a1 1 0 0 1 1 1v10H4V6a1 1 0 0 1 1-1z M4 11h16 M7 19v-3 M17 19v-3 M7.5 13.5v.01 M16.5 13.5v.01',
  bolt: 'M13 3L5 13.5h6L10 21l8-10.5h-6z',
  pulse: 'M3 12h4l2-5 4 10 2-5h6',
  shield: 'M12 3l7 3v5.5c0 4.2-2.9 7.9-7 9.5-4.1-1.6-7-5.3-7-9.5V6z',
  bank: 'M3 9l9-5 9 5 M5.5 9v8 M9.8 9v8 M14.2 9v8 M18.5 9v8 M3 20h18',
  book: 'M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h10',
  utensils: 'M7 3v8 M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3 M7 11v10 M17 21V3c-2.2 1.5-3 4-3 7v3h3',
  film: 'M4 5h16v14H4z M8 5v14 M16 5v14 M4 9.5h4 M4 14.5h4 M16 9.5h4 M16 14.5h4',
  bag: 'M5 8h14l-1 12H6z M9 8V6.5a3 3 0 0 1 6 0V8',
  tv: 'M4 6h16v11H4z M9 21h6 M12 17v4',
  plane: 'M3 13l18-8-5 15-4-6z M12 14l9-9',
  scissors: 'M3.5 7.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M3.5 16.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M8 9l12 9 M8 15L20 6',
  gift: 'M4 10h16v10H4z M3 7h18v3H3z M12 7v13 M12 7c-1-3-5-3.5-5-1.5C7 7 9 7 12 7z M12 7c1-3 5-3.5 5-1.5C17 7 15 7 12 7z',
  tag: 'M3.5 12.5V4.5h8l9 9-8 8z M8 8.5v.01',
  phone: 'M7 3h10v18H7z M11 18h2',
  bike: 'M2.5 16.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M15.5 16.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M5.5 13.5L9 8h5l3.5 5.5 M9 8L7.5 5.5H5 M13 5.5h3',
  cap: 'M2 9l10-5 10 5-10 5z M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5 M22 9v6',
  ring: 'M8 4l-2 3 3 1.5h6L18 7l-2-3z M12 9a6 6 0 1 0 0 12 6 6 0 1 0 0-12',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z M12 11.8v.4',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z',
  coffee: 'M5 8h11v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z M16 9.5h1.5a2.5 2.5 0 0 1 0 5H16 M8 3.5v2 M12 3.5v2',
  paw: 'M8 11a2 2 0 1 0 0-.01 M16 11a2 2 0 1 0 0-.01 M12 8a2 2 0 1 0 0-.01 M7 17c0-2.5 2.2-4 5-4s5 1.5 5 4c0 1.7-1.5 2.5-5 2.5S7 18.7 7 17z',
  car: 'M4 15V11l2-5h12l2 5v4 M3 15h18v3H3z M7 18.5v1.5 M17 18.5v1.5 M7.5 12.5v.01 M16.5 12.5v.01'
};
const CAT_ICONS = ['home', 'cart', 'bus', 'bolt', 'pulse', 'shield', 'bank', 'book', 'utensils', 'coffee', 'film', 'bag', 'tv', 'plane', 'scissors', 'gift', 'phone', 'car', 'paw', 'heart', 'tag', 'more'];
/* old builds stored an emoji; map them so nothing already saved loses its icon */
const LEGACY_ICON = { '🏠': 'home', '🛒': 'cart', '🚌': 'bus', '💡': 'bolt', '🩺': 'pulse', '🛡️': 'shield', '🛡': 'shield', '🏦': 'bank', '📚': 'book', '🍽️': 'utensils', '🍽': 'utensils', '🎬': 'film', '🛍️': 'bag', '🛍': 'bag', '📺': 'tv', '✈️': 'plane', '✈': 'plane', '💇': 'scissors', '🎁': 'gift', '🧩': 'more', '🏷️': 'tag', '🏷': 'tag', '👜': 'bag', '📱': 'phone', '🏍️': 'bike', '🏍': 'bike', '🎓': 'cap', '💍': 'ring', '🎯': 'target', '✦': 'goals' };
function iconKey(v) { v = String(v || '').trim(); if (ICONS[v]) return v; return LEGACY_ICON[v] || 'tag'; }
function ic(name, size = 18, cls = '') {
  const d = ICONS[name] || ICONS.tag;
  return `<svg class="i ${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
}
const ico = (v, size = 18, cls = '') => ic(iconKey(v), size, cls);
if (typeof window !== 'undefined') { window.ICONS = ICONS; }
