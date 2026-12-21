import { defaults, readSettings, validate, writeSettings } from './settings.js';
import { generate } from './arithmetic.js';
import { practiceDeck, selectPractice } from './practice.js';
import { Game } from './game.js';
import { saveGame, summaries, attemptsFor, recentGames } from './database.js';
import { $, icon, expression, renderHome, settingsBody, resultsBody, statsBody } from './views.js';

let settings;
try { settings = readSettings(localStorage); } catch { settings = defaults(); }
let games = [], recent = [], pool = [], filter = 'all', pageSize = 60, ready = false;
let page = 'home', active = null, frame = 0, result = null, opener, onConfirm;
let mode = 'normal', duration = settings.duration, expanded = false, attemptSort = 'order';
let readVersion = 0, pendingSave = null, saveInProgress = false;
const sheet = $('sheet'), confirmBox = $('confirm'), body = $('sheet-body');
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('RekenFlow:' + location.pathname) : null;

function home() { renderHome(games, pool, filter, pageSize, ready); }
function message(text) {
  const notice = $('notice');
  (sheet.open ? body : document.body).append(notice);
  notice.textContent = text;
  notice.hidden = false;
}
function calculatePool() {
  pool = selectPractice(recent, settings);
  home();
}
async function refresh() {
  const version = ++readVersion;
  try {
    const [historyRows, batches] = await Promise.all([summaries(), recentGames(settings.recent)]);
    if (version !== readVersion) return;
    games = historyRows;
    recent = batches;
    ready = true;
    calculatePool();
    if (page === 'stats' || page === 'results') drawSheet();
  } catch {
    ready = true;
    home();
    message('Game history could not be loaded. Check browser storage and reload to try again.');
  }
}
function closeConfirmation() {
  if (confirmBox.open) confirmBox.close();
  onConfirm = null;
}
function ask(heading, copy, cancel, accept, action) {
  if (confirmBox.open) return;
  $('confirm-title').textContent = heading;
  $('confirm-copy').textContent = copy;
  $('cancel-confirm').textContent = cancel;
  $('accept-confirm').textContent = accept;
  onConfirm = action;
  confirmBox.showModal();
  $('cancel-confirm').focus();
}
$('cancel-confirm').onclick = closeConfirmation;
$('accept-confirm').onclick = () => { const action = onConfirm; closeConfirmation(); action?.(); };
confirmBox.oncancel = event => { event.preventDefault(); closeConfirmation(); };

function saveRoute() {
  if (page === 'home') {
    opener = document.activeElement;
    history.pushState({ rekenflow: true }, '');
  }
}
function returnHome() {
  closeConfirmation();
  if (sheet.open) sheet.close();
  page = 'home';
  $('game').hidden = true;
  $('home').hidden = false;
  document.body.classList.remove('locked');
  home();
  (opener?.isConnected ? opener : $('start')).focus({preventScroll:true});
}
function dismiss() {
  if (page === 'settings' && $('settings-error')?.textContent) {
    $('settings-error').scrollIntoView({block:'nearest'});
    return;
  }
  if (history.state?.rekenflow) history.back();
  else returnHome();
}
window.addEventListener('popstate', () => {
  if (page === 'game' || confirmBox.open) {
    history.pushState({ rekenflow: true }, '');
    if (confirmBox.open) closeConfirmation();
    else requestExit();
  } else returnHome();
});
// A refresh always starts at Home. Adopt a fresh base state for subsequent sheets.
history.replaceState(null, '');
sheet.oncancel = event => { event.preventDefault(); dismiss(); };
let touch;
sheet.addEventListener('touchstart', event => {
  const target = event.target;
  touch = body.scrollTop <= 0 && !target.closest('input,select,button') ?
    [event.touches[0].clientX,event.touches[0].clientY] : null;
}, {passive:true});
sheet.addEventListener('touchend', event => {
  if (touch && event.changedTouches[0].clientY - touch[1] > 80 &&
    Math.abs(event.changedTouches[0].clientX - touch[0]) < 55 && body.scrollTop <= 0) dismiss();
  touch = null;
}, {passive:true});

function drawSheet() {
  // Move the shared notice out before replacing sheet content.
  document.body.append($('notice'));
  const isResult = page === 'results';
  $('sheet-bar').innerHTML = isResult ? '<button id="done" class="icon-button close" aria-label="Close results">' + icon('cross') + '</button>' :
    '<button id="done" class="link">Done</button>';
  sheet.dataset.page = page;
  if (page === 'settings') body.innerHTML = settingsBody(settings);
  if (page === 'stats') body.innerHTML = statsBody(games,pool,settings,mode,duration,expanded);
  if (isResult) body.innerHTML = resultsBody(result,pool,attemptSort);
  $('sheet-footer').innerHTML = isResult ? '<div class="footer-actions">' +
    (pendingSave ? '<p class="error" role="alert">Game is only in memory. <button id="retry-save" class="link">Retry save</button></p>' : '') +
    '<button class="primary" id="again"' + (pendingSave || result.mode === 'practice' && !pool.length ? ' disabled' : '') + '>' + icon('play') +
    'Play Again</button><button class="link" id="close-result">Close</button></div>' : '';
}
function showSheet(name) {
  saveRoute();
  page = name;
  $('game').hidden = true;
  $('home').hidden = false;
  document.body.classList.add('locked');
  drawSheet();
  body.scrollTop = 0;
  if (!sheet.open) sheet.showModal();
  $('done').focus({preventScroll:true});
}
function showStatistics(records = false) {
  mode = 'normal'; duration = settings.duration; expanded = false;
  showSheet('stats');
  if (records) $('records').focus({preventScroll:true});
}
$('settings-button').onclick = () => showSheet('settings');
$('records-button').onclick = () => showStatistics(true);
$('stats-button').onclick = () => showStatistics();
$('history-sort').onchange = home;
$('history-tabs').onclick = e => {
  if (!e.target.dataset.tab) return;
  filter = e.target.dataset.tab; pageSize = 60; home();
  $('history-tabs').querySelector('[aria-pressed=true]').focus({preventScroll:true});
};
$('history-list').onclick = async e => {
  if (e.target.id === 'more-games') { pageSize += 60; home(); return; }
  const id = e.target.closest('[data-game]')?.dataset.game;
  if (!id) return;
  try {
    const attempts = await attemptsFor(id);
    if (page !== 'home') return;
    result = { ...games.find(g => g.id === id), attempts };
    attemptSort = 'order';
    showSheet('results');
  } catch { message('This game could not be read. Try opening it again.'); }
};

function updateSettings(form) {
  const candidate = defaults();
  candidate.enabled = [...form.querySelectorAll('[data-op]:checked')].map(el => el.dataset.op);
  for (const el of form.querySelectorAll('[data-range]')) candidate[el.dataset.range][el.dataset.index] = el.valueAsNumber;
  for (const key of ['duration','percentage','recent']) candidate[key] = Number(form.elements[key].value);
  $('percentage-value').textContent = candidate.percentage + '%';
  const error = validate(candidate);
  $('settings-error').textContent = error;
  if (error) {
    const field = document.activeElement;
    if (form.contains(field)) {
      field.setAttribute('aria-invalid','true');
      field.setAttribute('aria-describedby','settings-error');
      field.closest('.setting')?.append($('settings-error'));
    }
    return;
  }
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  const old = settings;
  settings = candidate;
  try { writeSettings(localStorage,settings); }
  catch { message('Settings apply for this visit. Browser storage is unavailable.'); }
  if (old.recent !== settings.recent) {
    pool = [];
    home();
    refresh();
  }
  else if (old.percentage !== settings.percentage) calculatePool();
}
sheet.addEventListener('input', e => { if (e.target.form?.id === 'settings-form') updateSettings(e.target.form); });
sheet.addEventListener('submit', e => e.preventDefault());
sheet.addEventListener('change', e => {
  if (e.target.id === 'attempt-sort') { attemptSort = e.target.value; drawSheet(); $('attempt-sort').focus(); }
  if (e.target.id === 'stats-duration') { duration = Number(e.target.value); drawSheet(); $('stats-duration').focus(); }
});
sheet.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  if (['done','close-result'].includes(button.id)) dismiss();
  if (button.id === 'again') start(result.mode);
  if (button.id === 'retry-save') persist(pendingSave);
  if (button.id === 'reset-settings') ask('Reset settings?', 'Restore the default game and practice settings. Your games will be kept.',
    'Cancel','Reset Settings', () => {
      settings = defaults(); drawSheet(); updateSettings($('settings-form')); refresh(); $('reset-settings').focus();
    });
  if (button.closest('#stats-tabs')) {
    mode = button.dataset.tab; duration = settings.duration; drawSheet();
    $('stats-tabs').querySelector('[aria-pressed=true]').focus();
  }
  if (button.id === 'expand-pool') { expanded = !expanded; drawSheet(); $('expand-pool').focus(); }
});

$('keypad').innerHTML = ['1','2','3','4','5','6','7','8','9','clear','0','back'].map(key =>
  '<button data-key="' + key + '"' + (key === 'back' ? ' aria-label="Backspace"' : key === 'clear' ? ' aria-label="Clear answer"' : '') +
  '>' + (key === 'back' ? icon('backspace') : key === 'clear' ? 'C' : key) + '</button>').join('');
function updateQuestion() {
  const g = active;
  $('expression').textContent = expression(g.current);
  $('expression').style.fontSize = expression(g.current).length > 17 ? 'clamp(21px,5vw,35px)' : '';
  $('score').textContent = g.score;
  $('answer').textContent = g.answer;
}
function start(gameMode) {
  if (page === 'game' || saveInProgress || !ready) return;
  if (pendingSave) { result = pendingSave; attemptSort = 'order'; showSheet('results'); return; }
  if (gameMode === 'practice' && !pool.length) return;
  const config = structuredClone(settings);
  const next = gameMode === 'practice' ? practiceDeck(pool) : () => generate(config);
  saveRoute();
  if (sheet.open) sheet.close();
  page = 'game'; active = null;
  $('expression').textContent = '';
  $('answer').textContent = '';
  $('notice').hidden = true;
  $('home').hidden = true; $('game').hidden = false;
  document.body.classList.add('locked');
  $('exit-game').focus({preventScroll:true});
  navigator.storage?.persist?.().catch(() => {});
  frame = requestAnimationFrame(() => {
    active = new Game(gameMode,config,next);
    updateQuestion(); tick();
  });
}
$('start').onclick = () => start('normal');
$('practice').onclick = () => start('practice');
function tick() {
  if (!active) return;
  const remaining = active.limit - active.now();
  if (remaining <= 0) { finish(); return; }
  const sec = Math.ceil(remaining / 1000);
  const value = [Math.floor(sec / 60),sec % 60].map(v => String(v).padStart(2,'0')).join(':');
  if ($('time').textContent !== value) $('time').textContent = value;
  $('progress').style.transform = 'scaleX(' + remaining / active.limit + ')';
  frame = requestAnimationFrame(tick);
}
async function persist(record) {
  if (!record || saveInProgress) return;
  saveInProgress = true;
  try {
    await saveGame(record);
    pendingSave = null;
    await refresh();
    channel?.postMessage('saved');
  } catch { pendingSave = record; }
  finally { saveInProgress = false; }
  if (page === 'game') showSheet('results');
  else if (page === 'results') drawSheet();
}
function finish() {
  if (!active) return;
  cancelAnimationFrame(frame);
  result = active.finish();
  active = null;
  closeConfirmation();
  attemptSort = 'order';
  persist(result);
}
function keyInput(key) {
  if (!active || confirmBox.open) return;
  const score = active.score;
  active.input(key);
  if (active.result) { finish(); return; }
  if (score !== active.score) updateQuestion();
  else $('answer').textContent = active.answer;
}
function requestExit() {
  if (!active) return;
  if (active.now() >= active.limit) { finish(); return; }
  ask('End game?', 'Your progress will be saved.', 'Continue Playing', 'End Game', finish);
}
$('keypad').addEventListener('click', e => { const key = e.target.closest('[data-key]')?.dataset.key; if (key) keyInput(key); });
$('exit-game').onclick = requestExit;
document.addEventListener('keydown', e => {
  if (page !== 'game' || confirmBox.open || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') { e.preventDefault(); requestExit(); return; }
  const key = { Backspace:'back', Delete:'clear' }[e.key] || e.key;
  if (key === 'back' || key === 'clear' || /^\d$/.test(key)) { e.preventDefault(); keyInput(key); }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (active) { cancelAnimationFrame(frame); tick(); }
  else if (page === 'home') refresh();
});
if (channel) channel.onmessage = refresh;
window.addEventListener('storage', () => {
  if (page === 'settings') return;
  settings = readSettings(localStorage);
  refresh();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => message('Offline setup failed. Reopen online to try again.'));
refresh();

