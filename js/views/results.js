import { icon, modeName, seconds, percent } from '../ui.js';
import { formula } from '../core/config.js';
import { metrics } from './home.js';
export function results(s, attempts, { sessions, pool }) {
  const previous = sessions.filter(
    (x) => x.id !== s.id && x.recordKey === s.recordKey && x.completedAt <= s.completedAt,
  );
  const record = s.score > 0 && previous.every((x) => x.score < s.score);
  const sorted = attempts.filter((a) => a.completed).sort((a, b) => b.responseTimeMs - a.responseTimeMs);
  const seen = new Set(),
    slow = sorted.filter((a) => !seen.has(a.questionId) && seen.add(a.questionId)).slice(0, 5);
  return (
    '<header class="page-heading"><div><h1>Sessieresultaat</h1><p>' +
    modeName(s.mode) +
    ' · ' +
    s.settingsSnapshot.duration +
    ' seconden</p></div></header>' +
    '<article class="result-hero"><span class="tile lime">' +
    icon('trophy') +
    '</span><div><small>Eindscore</small><h2>' +
    s.score +
    ' <span>punten</span></h2></div>' +
    (record ? '<b>Persoonlijk record</b>' : '') +
    '</article>' +
    metrics([
      ['Gem. reactietijd', seconds(s.averageResponseTimeMs), '', 'timer'],
      ['In één keer goed', percent(s.firstCorrect, s.presented), '', 'target'],
      ['Foute pogingen', s.incorrectAttempts, '', 'loop'],
    ]) +
    '<section class="panel padded"><h2>Traagste sommen</h2>' +
    (slow.length
      ? '<ol class="slow-list">' +
        slow
          .map((a) => '<li><b>' + formula(a) + '</b><span>' + seconds(a.responseTimeMs) + '</span></li>')
          .join('') +
        '</ol>'
      : '<p>Je hebt deze sessie geen som afgemaakt.</p>') +
    '<p>Onvoltooide sommen: ' +
    s.unfinished +
    ' · Geselecteerd voor training: ' +
    pool.length +
    '</p></section>' +
    '<div class="actions"><button class="btn primary" data-start="' +
    s.mode +
    '" ' +
    (s.mode === 'adaptive' && !pool.length ? 'disabled' : '') +
    '>Opnieuw spelen</button><button class="btn secondary" data-start="adaptive" ' +
    (!pool.length ? 'disabled' : '') +
    '>Start gerichte training</button><a class="btn secondary" href="#statistieken">Statistieken</a><a class="btn secondary" href="#overzicht">Naar overzicht</a></div>'
  );
}
