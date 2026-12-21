import { operations, symbols, durations } from './settings.js';
import { statistics } from './statistics.js';

export const $ = id => document.getElementById(id);
export const icon = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
export const expression = p => [p.leftOperand, symbols[p.operation], p.rightOperand].join(' ');
export const seconds = (ms, digits = 2) => ms == null ? '—' : (ms / 1000).toFixed(digits) + ' s';
const title = word => word[0].toUpperCase() + word.slice(1);
const countText = n => n + (n === 1 ? ' problem' : ' problems');
export function segments(values, selected) {
  return values.map(v => '<button data-tab="' + v + '" aria-pressed="' + (v === selected) + '">' + title(v) + '</button>').join('');
}
const dateFormat = new Intl.DateTimeFormat('en-GB', { day:'numeric',month:'short',year:'numeric' });
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour:'2-digit',minute:'2-digit' });
function dateText(epoch) {
  const date = new Date(epoch), today = new Date(), yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const day = date.toDateString() === today.toDateString() ? 'Today' :
    date.toDateString() === yesterday.toDateString() ? 'Yesterday' : dateFormat.format(date);
  return day + ', ' + timeFormat.format(date);
}

export function renderHome(games, pool, filter, limit, ready) {
  $('start').disabled = !ready;
  $('practice').disabled = !pool.length;
  $('pool-count').textContent = pool.length ? countText(pool.length) : 'Solve a problem first';
  $('history-tabs').innerHTML = segments(['all','normal','practice'], filter);
  const visible = games.filter(g => filter === 'all' || g.mode === filter)
    .sort((a,b) => ($('history-sort').value === 'Highest Score' ? b.score - a.score : 0) || b.endedAt - a.endedAt);
  $('history-list').innerHTML = visible.slice(0, limit).map(g =>
    '<button class="history-row" data-game="' + g.id + '"><span><strong>Score: ' + g.score + '</strong> ' +
    (g.mode === 'practice' ? '<span class="badge">Practice</span>' : '') +
    '<small>' + seconds(g.averageAnswerTimeMs) + ' avg' + (g.status === 'exitedEarly' ? ' · Exited early' : '') +
    '</small></span><time datetime="' + new Date(g.endedAt).toISOString() + '">' + dateText(g.endedAt) + '</time></button>'
  ).join('') + (visible.length > limit ? '<button id="more-games" class="link">Show more games</button>' : '') ||
    '<div class="empty"><h3>' + (games.length ? 'No ' + filter + ' games yet' : 'No games yet') +
    '</h3><p>' + (games.length ? 'Choose All to see your game history.' : 'Start your first game to see your results here.') + '</p></div>';
}

function ranges(s, name, symbol) {
  const pair = index => '<span class="operand">(' + [index, index+1].map(i =>
    '<input type="number" min="1" step="1" inputmode="numeric" data-range="' + name + '" data-index="' + i +
    '" aria-label="' + title(name) + ' operand ' + (i < 2 ? 'one' : 'two') + (i % 2 ? ' maximum' : ' minimum') +
    '" value="' + s[name][i] + '">').join(' to ') + ')</span>';
  return '<div class="ranges">Range: ' + pair(0) + ' ' + symbol + ' ' + pair(2) + '</div>';
}
export const durationOptions = (values, selected) => values.map(n =>
  '<option value="' + n + '"' + (n === selected ? ' selected' : '') + '>' + n + ' s</option>').join('');
export function settingsBody(s) {
  const toggles = Object.entries(operations).map(([op,name]) =>
    '<div class="setting"><label class="pair"><span>' + name + '</span><span class="switch"><input type="checkbox" role="switch" data-op="' +
    op + '"' + (s.enabled.includes(op) ? ' checked' : '') + '></span></label>' +
    (op === 'ADD' ? ranges(s, 'addition', '+') : op === 'MUL' ? ranges(s, 'multiplication', '×') :
      '<p>' + (op === 'SUB' ? 'Addition' : 'Multiplication') + ' in reverse</p>') + '</div>').join('');
  return '<h1 id="sheet-title">Settings</h1><h2>Game Settings</h2><form id="settings-form" novalidate>' + toggles +
    '<label class="setting pair">Duration<select name="duration" class="box-select">' + durationOptions(durations,s.duration) + '</select></label>' +
    '<h2>Practice Settings</h2><div class="setting"><label class="pair" for="percentage">Slowest problems<output id="percentage-value">' + s.percentage +
    '%</output></label><input name="percentage" id="percentage" type="range" min="1" max="100" value="' + s.percentage + '"></div>' +
    '<label class="setting pair">Recent games<input name="recent" type="number" inputmode="numeric" min="1" value="' + s.recent + '"></label>' +
    '<div class="setting pair">Appearance<span class="muted">System</span></div>' +
    '<p id="settings-error" class="error" role="alert"></p><button type="button" class="destructive" id="reset-settings">Reset Settings</button></form>';
}
export function resultsBody(g, pool, sort) {
  const keys = new Set(pool.map(p => p.problemKey));
  const list = sort === 'slow' ? [...g.attempts].sort((a,b) => b.elapsedTimeMs - a.elapsedTimeMs) : g.attempts;
  return '<h1 id="sheet-title">Score ' + g.score + '</h1><p class="result-meta">' + seconds(g.averageAnswerTimeMs) +
    ' avg · ' + seconds(g.actualDurationMs, g.status === 'completed' ? 0 : 1) + ' · ' + title(g.mode) +
    (g.status === 'exitedEarly' ? ' · Exited early' : '') + '</p><div class="section-row"><h2>Problems</h2>' +
    '<label class="select-link"><select id="attempt-sort" aria-label="Sort problems"><option value="order">In order</option><option value="slow"' +
    (sort === 'slow' ? ' selected' : '') + '>Slowest first</option></select></label></div>' +
    list.map(a => '<div class="attempt"><span>' + expression(a) + (a.completed ? ' <span class="muted">= ' + a.correctAnswer + '</span>' :
      '<small>Unfinished' + (a.enteredAnswer ? ' · Entered ' + a.enteredAnswer : '') + '</small>') + '</span><span' +
      (keys.has(a.problemKey) ? ' class="slow" title="In practice selection"' : '') + '>' + seconds(a.elapsedTimeMs,3) +
      (keys.has(a.problemKey) ? '<span class="sr-only">, in practice selection</span>' : '') + '</span></div>').join('');
}

function chart(scores) {
  if (!scores.length) return '<p class="muted">Finish a full game to see your score chart.</p>';
  const step = Math.max(1, Math.ceil(Math.max(...scores) / 4));
  const x = i => scores.length === 1 ? 175 : 27 + i * 294 / (scores.length - 1);
  const y = score => 114 - 86 * score / (4 * step);
  const last = scores.length - 1;
  const grid = Array.from({length:5}, (_,i) => '<path d="M24 ' + y(i*step) + 'H333" stroke="var(--line)"/><text x="18" y="' +
    (y(i*step)+4) + '" text-anchor="end">' + i*step + '</text>').join('');
  return '<svg role="img" aria-label="Scores, oldest to newest: ' + scores.join(', ') + '" class="plot" viewBox="0 0 350 122">' + grid +
    '<polyline points="' + scores.map((v,i) => x(i) + ',' + y(v)).join(' ') + '" stroke="var(--link)" fill="none" stroke-width="2.5"/>' +
    '<circle cx="' + x(last) + '" cy="' + y(scores[last]) + '" r="3.5" fill="var(--sheet)" stroke="var(--link)" stroke-width="2"/>' +
    '<rect x="' + (x(last)-14) + '" y="' + (y(scores[last])-23) + '" width="28" height="16" rx="4" fill="var(--blue)"/>' +
    '<text class="point-label" x="' + x(last) + '" y="' + (y(scores[last])-11) + '" text-anchor="middle">' + scores[last] + '</text></svg>';
}
export function statsBody(games, pool, settings, mode, duration, expanded) {
  const data = statistics(games,mode,duration);
  const options = [...new Set([settings.duration,...games.filter(g => g.mode === mode).map(g => g.configuredDurationSeconds)])].sort((a,b)=>a-b);
  const metrics = [['Personal best',data.best],['Avg score', data.average == null ? null : +data.average.toFixed(1)],['Games',data.count]];
  return '<h1 id="sheet-title">Statistics</h1><div id="stats-tabs" class="segments" role="group" aria-label="Statistics mode">' + segments(['normal','practice'],mode) +
    '</div>' + (options.length > 1 ? '<label class="pair">Duration<select id="stats-duration" class="box-select">' + durationOptions(options,duration) + '</select></label>' : '') +
    '<div class="metrics" id="records" tabindex="-1">' + metrics.map(([label,value]) => '<div><small>' + label + '</small><strong>' + (value ?? '—') + '</strong></div>').join('') +
    '</div><section class="stat-section"><div class="section-row"><h2>Score</h2><small>Last 20 games</small></div>' + chart(data.scores) +
    '</section><section class="stat-section"><h2>By operation</h2>' + Object.entries(operations).map(([op,label]) =>
      '<div class="pair"><span>' + label + '</span><span class="muted">' + seconds(data.totals[op] ? data.totals[op].ms / data.totals[op].count : null) + '</span></div>').join('') +
    '</section><section class="stat-section"><h2>Slowest problems <span class="badge">' + settings.percentage +
    '%</span></h2><small>Across both modes · Last ' + settings.recent + ' games</small>' + (pool.length ?
    '<table><thead><tr><th>Problem</th><th>Avg time</th><th>Attempts</th></tr></thead><tbody>' +
    (expanded ? pool : pool.slice(0,2)).map(p => '<tr><td>' + expression(p) + '</td><td>' + seconds(p.averageMs) + '</td><td>' + p.count + '</td></tr>').join('') +
    '</tbody></table>' + (pool.length > 2 ? '<button id="expand-pool" class="link">' + (expanded ? 'Show fewer' : 'View all ' + countText(pool.length)) + '</button>' :
    '<small>' + countText(pool.length) + ' selected</small>') : '<p class="muted">No practice problems yet.</p>') + '</section>';
}

