import { defaults } from './core/config.js';
import { Game } from './core/game.js';
import { selection } from './core/statistics.js';
import * as db from './storage/database.js';
import { $, icon, mark, modal, notify } from './ui.js';
import { home } from './views/home.js';
import { gamePage, paint } from './views/game.js';
import { results } from './views/results.js';
import { settingsPage, readSettings } from './views/settings.js';
import { statsPage } from './views/statistics.js';

const app = $('#app'),
  prefersDark = matchMedia('(prefers-color-scheme: dark)');
const navigation = [
  ['overzicht', 'Overzicht', 'home'],
  ['statistieken', 'Statistieken', 'stats'],
  ['instellingen', 'Instellingen', 'settings'],
];
let ctx,
  game,
  lastResult,
  frame,
  origin,
  wallOrigin,
  serial = 0,
  saving = false,
  offlineReady = false;
const draftKey = 'rekenflow.session.v1';
function theme(value) {
  document.documentElement.dataset.theme =
    value === 'system' ? (prefersDark.matches ? 'dark' : 'light') : value;
}
prefersDark.addEventListener('change', () => theme(ctx?.settings.theme ?? 'system'));
function shell(route, content) {
  const nav = navigation
    .map(
      ([id, label, i]) =>
        '<a href="#' +
        id +
        '" ' +
        (route === id ? 'aria-current="page"' : '') +
        '>' +
        icon(i) +
        '<span>' +
        label +
        '</span></a>',
    )
    .join('');
  const current = navigation.find(([id]) => id === route)?.[1] ?? 'Resultaat';
  const displayDate = new Intl.DateTimeFormat('nl-NL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  const isDark = document.documentElement.dataset.theme === 'dark';
  return (
    '<aside class="sidebar"><a class="brand" href="#overzicht">' +
    mark +
    'RekenFlow</a><nav aria-label="Hoofdnavigatie">' +
    nav +
    '</nav><div class="side-foot">' +
    icon('device', 18) +
    '<span>Lokale opslag<small>Op dit apparaat</small></span></div></aside>' +
    '<div class="workspace"><header class="topbar"><span class="crumb">' +
    icon('home', 15) +
    '<i>/</i>' +
    current +
    '</span><a class="mobile-brand brand" href="#overzicht">' +
    mark +
    'RekenFlow</a><div class="top-tools"><span class="today">' +
    icon('calendar', 16) +
    displayDate +
    '</span><button class="iconbtn" id="theme" aria-label="' +
    (isDark ? 'Lichte' : 'Donkere') +
    ' modus inschakelen" title="Thema wisselen">' +
    icon(isDark ? 'moon' : 'sun', 18) +
    '</button></div></header>' +
    '<main id="main" tabindex="-1" class="content">' +
    content +
    '</main><footer><span class="status-dot"></span><span id="offline-status">' +
    (offlineReady ? 'Offline beschikbaar' : 'Gegevens blijven op dit apparaat') +
    '</span></footer></div><nav class="bottom-nav" aria-label="Navigatie">' +
    nav +
    '</nav>'
  );
}
async function refresh() {
  const data = await db.overview();
  return {
    ...data,
    pool: selection(data.stats, data.settings),
    unlocked: data.sessions.some((s) => s.mode === 'normal'),
  };
}
async function render() {
  if (game) return;
  const token = ++serial;
  const data = await refresh();
  if (token !== serial || game) return;
  ctx = data;
  theme(ctx.settings.theme);
  let route = location.hash.slice(1) || 'overzicht',
    content,
    bind;
  if (route === 'resultaat' && lastResult) {
    const session = ctx.sessions.find((s) => s.id === lastResult);
    if (session) content = results(session, await db.attemptsFor('sessionId', lastResult), ctx);
  }
  if (token !== serial || game) return;
  if (route === 'instellingen') {
    content = settingsPage(ctx.settings);
    bind = bindSettings;
  } else if (route === 'statistieken') {
    const page = statsPage(ctx);
    content = page.html;
    bind = page.bind;
  } else if (!content) {
    route = 'overzicht';
    content = home(ctx);
  }
  app.innerHTML = shell(route, content);
  bind?.();
  window.scrollTo(0, 0);
  $('#theme').onclick = safe(async () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    const latest = await db.overview();
    await db.saveSettings({ ...latest.settings, theme: next });
    theme(next);
    ctx.settings.theme = next;
    $('#theme').innerHTML = icon(next === 'dark' ? 'moon' : 'sun', 18);
    $('#theme').setAttribute('aria-label', (next === 'dark' ? 'Lichte' : 'Donkere') + ' modus inschakelen');
    if ($('#settings-form')) $('#settings-form').elements.theme.value = next;
  });
}
function safe(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      notify(
        e instanceof SyntaxError
          ? 'Dit bestand bevat geen geldige JSON.'
          : e.name === 'Error'
            ? e.message
            : 'De bewerking is mislukt. Controleer de opslagruimte en probeer opnieuw.',
      );
    }
  };
}
function bindSettings() {
  $('#settings-form').onsubmit = safe(async (e) => {
    e.preventDefault();
    await db.saveSettings(readSettings(e.target));
    await render();
    notify('Instellingen opgeslagen.');
  });
  $('#reset').onclick = safe(async () => {
    if (
      await modal(
        'Standaardinstellingen herstellen?',
        '<p>Je gespeelde sessies blijven bewaard.</p>',
        'Herstellen',
        'Annuleren',
      )
    ) {
      await db.saveSettings(defaults());
      await render();
      notify('Standaardinstellingen hersteld.');
    }
  });
  $('#erase').onclick = safe(async () => {
    if (
      await modal(
        'Alle statistieken wissen?',
        '<p>Je verwijdert alle sessies en metingen op dit apparaat. Dit kan niet ongedaan worden gemaakt.</p>',
        'Alles wissen',
        'Annuleren',
      )
    ) {
      await db.clearHistory();
      lastResult = null;
      await render();
      notify('Statistieken gewist.');
    }
  });
  $('#export').onclick = safe(async () => {
    const data = await db.exportData(),
      url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RekenFlow-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  $('#import').onclick = () => $('#file').click();
  $('#file').onchange = safe(async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const data = JSON.parse(await file.text());
    db.validateBackup(data);
    if (
      await modal(
        'Reservekopie herstellen?',
        '<p>Vervang de huidige gegevens en instellingen door de reservekopie met ' +
          data.sessions.length +
          ' sessies.</p>',
        'Herstellen',
        'Annuleren',
      )
    ) {
      await db.importData(data);
      await render();
      notify('Reservekopie hersteld.');
    }
  });
}
function checkpoint() {
  try {
    if (game) {
      game.checkpointMs = elapsed();
      sessionStorage.setItem(draftKey, JSON.stringify(game));
    } else sessionStorage.removeItem(draftKey);
  } catch {
    notify('Tussentijds bewaren is mislukt. Houd de sessie geopend.');
  }
}
const elapsed = () => Math.max(0, performance.now() - origin);
function reconcileClock() {
  // Some mobile systems suspend the monotonic clock while asleep.
  if (game) origin = performance.now() - Math.max(elapsed(), Date.now() - wallOrigin);
}
function step() {
  if (!game || saving) return;
  const t = elapsed();
  game.tick(t);
  if (game.state === 'finished') {
    void finish();
    return;
  }
  paint(game, t);
  frame = requestAnimationFrame(step);
}
function setHash(route) {
  history.replaceState(null, '', '#' + route);
}
$('.skip').onclick = (e) => {
  e.preventDefault();
  const main = $('#main');
  if (main) {
    main.tabIndex = -1;
    main.focus();
  }
};
function enter(restored = false) {
  cancelAnimationFrame(frame);
  document.body.classList.add('playing');
  app.innerHTML = gamePage(game);
  setHash('spelen');
  window.scrollTo(0, 0);
  const t = restored ? Math.max(game.checkpointMs ?? 0, game.visibleAt, Date.now() - game.startedAt) : 0;
  origin = performance.now() - t;
  wallOrigin = Date.now() - t;
  if (!restored) game.startedAt = wallOrigin;
  checkpoint();
  $('#exit').onclick = askExit;
  $('.keypad').onclick = (e) => {
    const key = e.target.closest('button')?.dataset.key;
    if (key) handleKey(key);
  };
  step();
}
function start(mode) {
  if (game || (mode === 'adaptive' && (!ctx.unlocked || !ctx.pool.length))) return;
  game = new Game(mode, ctx.settings, mode === 'adaptive' ? ctx.pool : []);
  enter();
}
function handleKey(key) {
  if (!game || saving || $('#dialog').open || game.state !== 'playing') return;
  const t = elapsed();
  game.key(key, t);
  if (game.state === 'finished') {
    void finish();
    return;
  }
  paint(game, t);
  checkpoint();
}
async function askExit() {
  if (!game || saving || $('#dialog').open || game.state !== 'playing') return;
  const target = game;
  const leave = await modal(
    'Sessie verlaten?',
    '<p>Deze sessie telt dan niet mee voor je statistieken.</p>',
    'Sessie verlaten',
    'Verder spelen',
  );
  if (!leave || target !== game || saving) return;
  game.tick(elapsed());
  if (game.state === 'finished') {
    void finish();
    return;
  }
  game.cancel();
  game = null;
  cancelAnimationFrame(frame);
  checkpoint();
  document.body.classList.remove('playing');
  setHash('overzicht');
  await render();
}
async function finish() {
  if (saving || !game) return;
  saving = true;
  cancelAnimationFrame(frame);
  checkpoint();
  if ($('#dialog').open) $('#dialog').close();
  try {
    await db.saveSession(game.session(), game.attempts);
  } catch {
    saving = false;
    app.innerHTML =
      '<main class="content"><h1>Opslaan is mislukt</h1><p>Maak opslagruimte vrij en probeer opnieuw. Je resultaat staat nog in dit tabblad.</p><button class="btn primary" id="retry">Opnieuw opslaan</button></main>';
    $('#retry').onclick = finish;
    return;
  }
  lastResult = game.id;
  game = null;
  checkpoint();
  saving = false;
  document.body.classList.remove('playing');
  setHash('resultaat');
  await safe(render)();
}
app.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-start]');
  if (btn && !btn.disabled) start(btn.dataset.start);
});
window.addEventListener('keydown', (e) => {
  if (!game || $('#dialog').open || e.ctrlKey || e.altKey || e.metaKey) return;
  if (/^\d$/.test(e.key) || ['Delete', 'Backspace'].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat) handleKey(e.key);
  }
});
window.addEventListener('hashchange', () => {
  if (game) {
    setHash('spelen');
    void askExit();
  } else void safe(render)();
});
document.addEventListener('visibilitychange', () => {
  if (game && document.visibilityState === 'visible') {
    reconcileClock();
    cancelAnimationFrame(frame);
    step();
  } else if (game) checkpoint();
});
window.addEventListener('pageshow', () => {
  if (game) {
    reconcileClock();
    cancelAnimationFrame(frame);
    step();
  }
});
window.addEventListener('pagehide', () => {
  if (game) checkpoint();
});
window.addEventListener('databaseblocked', () =>
  notify('Sluit andere RekenFlow-tabbladen om de opslag te openen.'),
);
async function boot() {
  try {
    ctx = await refresh();
    theme(ctx.settings.theme);
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(draftKey));
    } catch {}
    if (saved && ['playing', 'finished'].includes(saved.state)) {
      game = Game.restore(saved);
      enter(true);
    } else await render();
  } catch {
    app.innerHTML =
      '<main class="content"><h1>Opslag niet beschikbaar</h1><p>Sta lokale websitegegevens toe en open RekenFlow opnieuw.</p><button id="reload" class="btn primary">Opnieuw proberen</button></main>';
    $('#reload').onclick = () => location.reload();
  }
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('./service-worker.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      offlineReady = true;
      const el = $('#offline-status');
      if (el) el.textContent = 'Offline beschikbaar';
    })
    .catch(() =>
      notify('Offlinegebruik is nog niet beschikbaar. Open de app opnieuw via HTTPS of localhost.'),
    );
}
void boot();
