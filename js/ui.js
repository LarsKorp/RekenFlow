export const modeName = (m) => (m === 'normal' ? 'Normale modus' : 'Gerichte training');
const decimal = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
export const seconds = (n) => (n == null ? '—' : decimal.format(n / 1000) + ' s');
export const percent = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');
export const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};
export const date = (t) =>
  new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).format(t);
export const dateTime = (t) =>
  new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(t);
export const $ = (s, root = document) => root.querySelector(s);
const paths = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  stats: '<path d="M4 20h16M6 16v-5m6 5V4m6 12V8"/>',
  settings:
    '<path d="M4 7h8m4 0h4M4 17h2m4 0h10"/><circle cx="14" cy="7" r="2.4"/><circle cx="8" cy="17" r="2.4"/>',
  timer: '<circle cx="12" cy="14" r="8"/><path d="M12 14l3-3M9 2h6m-3 0v4m6 1 2-2"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 1v5m-4 2h8"/>',
  loop: '<path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5m-4 7a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M19 15A8 8 0 0 1 9 4a8.5 8.5 0 1 0 10 11Z"/>',
  history: '<path d="M3 11a9 9 0 1 1 1.6 6M3 5v6h6m3-4v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  play: '<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  stack: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 5 9 5 9-5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  device: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  bolt: '<path d="M13 2 5 14h6l-1 8 9-13h-7z"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18m6-18v18"/>',
};
export const icon = (name, size = 20) =>
  '<svg class="icon" aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7">' +
  paths[name] +
  '</svg>';
export const mark =
  '<svg class="mark" aria-hidden="true" viewBox="0 0 36 36"><rect width="36" height="36" rx="10" fill="#c7f476"/><path d="m6 20 6-9 6 14 6-14 6 5" fill="none" stroke="#143d2e" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/></svg>';
export function notify(message) {
  const el = $('#notice');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(notify.timeout);
  notify.timeout = setTimeout(() => el.classList.remove('show'), 4800);
}
export function modal(title, body, confirmText = 'Sluiten', cancelText = '') {
  const d = $('#dialog');
  if (d.open) d.close();
  d.innerHTML =
    '<form method="dialog"><h2>' +
    title +
    '</h2>' +
    body +
    '<div class="actions">' +
    (cancelText
      ? '<button class="btn secondary" value="cancel" autofocus>' + cancelText + '</button>'
      : '') +
    '<button class="btn primary" value="ok">' +
    confirmText +
    '</button></div></form>';
  d.returnValue = '';
  d.showModal();
  return new Promise((resolve) =>
    d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true }),
  );
}
export const empty = (title, detail) =>
  '<div class="empty"><span class="empty-icon">' +
  icon('history', 26) +
  '</span><strong>' +
  title +
  '</strong><p>' +
  detail +
  '</p></div>';
