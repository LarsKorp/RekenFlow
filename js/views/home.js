import { keys, recordKey } from '../core/config.js';
import { icon, seconds, clock, modeName, empty, dateTime } from '../ui.js';
export function wave() {
  // A ruled mathematical surface. The mesh is an abstract identity element, never a data chart.
  const point = (u, v) => {
    const ridge =
      54 * Math.exp(-((u - 0.9 * v - 0.55) ** 2) / 0.065) -
      39 * Math.exp(-((u + 0.5 * v - 0.36) ** 2) / 0.035);
    return [
      (u * 240 + v * 134).toFixed(1),
      (114 + v * 96 - ridge - 55 * u + 11 * Math.sin(5 * u + v)).toFixed(1),
    ].join(',');
  };
  const line = (rows, cols, transpose) =>
    Array.from(
      { length: rows + 1 },
      (_, i) =>
        '<polyline points="' +
        Array.from({ length: cols + 1 }, (_, j) =>
          transpose ? point(i / rows, j / cols) : point(j / cols, i / rows),
        ).join(' ') +
        '"/>',
    ).join('');
  return (
    '<svg class="wave" viewBox="-8 0 390 230" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".85">' +
    line(24, 52, false) +
    line(38, 30, true) +
    '</g></svg>'
  );
}
export function metrics(items) {
  return (
    '<div class="metrics">' +
    items
      .map(
        ([name, value, unit, glyph]) =>
          '<article class="metric"><div><span>' +
          name +
          '</span>' +
          icon(glyph, 19) +
          '</div><strong>' +
          value +
          '</strong> <small>' +
          unit +
          '</small></article>',
      )
      .join('') +
    '</div>'
  );
}
export function sessionRows(rows) {
  return (
    '<div class="session-list">' +
    rows
      .map(
        (s) =>
          '<div><span class="tile small">' +
          icon(s.mode === 'normal' ? 'bolt' : 'target') +
          '</span><span><b>' +
          modeName(s.mode) +
          '</b><small>' +
          dateTime(s.completedAt) +
          '</small></span><span class="score">' +
          s.score +
          ' pnt</span><span class="row-time">' +
          seconds(s.averageResponseTimeMs) +
          '</span></div>',
      )
      .join('') +
    '</div>'
  );
}
export function home({ sessions, settings, pool, unlocked }) {
  const eligible = sessions.filter((s) => s.recordKey === recordKey('normal', settings));
  const best = eligible.reduce((m, s) => Math.max(m ?? 0, s.score), null);
  const recent = sessions.slice(0, 5),
    count = recent.reduce((v, s) => v + s.score, 0);
  const avg = count
    ? recent.reduce((v, s) => v + (s.averageResponseTimeMs ?? 0) * s.score, 0) / count
    : null;
  const available = unlocked && pool.length > 0;
  return (
    '<header class="page-heading"><div><h1>Trainingsoverzicht</h1><p>Kies een training en werk aan je rekensnelheid.</p></div></header>' +
    '<div class="modes"><article class="mode normal">' +
    wave() +
    '<span class="tile lime">' +
    icon('bolt', 23) +
    '</span><div class="mode-copy"><h2>Normale modus</h2><p>Reken tegen de klok met een mix van willekeurige sommen.</p></div>' +
    '<div class="mode-meta"><span>' +
    icon('timer', 15) +
    clock(settings.duration * 1000) +
    '</span><i></i><span>' +
    keys.filter((k) => settings.operations[k].enabled).length +
    ' bewerkingen</span></div>' +
    '<button class="btn start" data-start="normal">' +
    icon('play', 16) +
    'Start sessie' +
    icon('arrow', 17) +
    '</button></article>' +
    '<article class="mode adaptive"><span class="tile soft">' +
    icon('target', 23) +
    '</span><div class="mode-copy"><h2>Gerichte training</h2><p>Oefen de sommen waar je de meeste tijd voor nodig hebt.</p></div><div class="mode-meta"><span>' +
    icon('stack', 15) +
    pool.length +
    ' geselecteerde ' +
    (pool.length === 1 ? 'som' : 'sommen') +
    '</span></div>' +
    '<button class="btn train" data-start="adaptive" ' +
    (available ? '' : 'disabled') +
    '>' +
    icon(available ? 'play' : 'lock', 16) +
    (available ? 'Start training' : 'Training vergrendeld') +
    '</button>' +
    (!available
      ? '<small class="lock-note">' +
        (unlocked ? 'Speel een sessie met je huidige bereiken.' : 'Rond eerst één normale sessie af.') +
        '</small>'
      : '') +
    '</article></div>' +
    '<section><div class="section-head"><h2>Je prestaties</h2><a href="#statistieken">Statistieken ' +
    icon('arrow', 16) +
    '</a></div>' +
    metrics([
      ['Persoonlijk record', best ?? '—', 'punten', 'trophy'],
      ['Gem. reactietijd', avg == null ? '—' : seconds(avg).split(' ')[0], 'seconden', 'timer'],
      ['Voltooide sessies', sessions.length, 'sessies', 'stack'],
    ]) +
    '</section>' +
    '<section><div class="section-head"><h2>Recente sessies</h2>' +
    icon('history', 19) +
    '</div><div class="panel">' +
    (sessions.length
      ? sessionRows(sessions.slice(0, 5))
      : empty('Nog geen sessies', 'Na je eerste training verschijnen je resultaten hier.')) +
    '</div></section>'
  );
}
