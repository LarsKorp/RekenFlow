import { keys, OPS, formula, question, within } from '../core/config.js';
import { rolling } from '../core/statistics.js';
import { attemptsFor } from '../storage/database.js';
import { $, date, dateTime, seconds, percent, modeName, empty, modal, notify } from '../ui.js';

const tabs = ['Scoreverloop', 'Traagste sommen', 'Bewerkingen', 'Warmtekaart'];
const palette = ['add', 'sub', 'mul', 'div'];
const day = 86400000;
const opName = (k) => OPS[k].name;
function options(items, current) {
  return items
    .map(
      ([v, l]) =>
        '<option value="' +
        v +
        '" ' +
        (String(v) === String(current) ? 'selected' : '') +
        '>' +
        l +
        '</option>',
    )
    .join('');
}
function chart(rows) {
  if (!rows.length) return empty('Nog geen scores', 'Voltooi een sessie binnen deze selectie.');
  const w = 720,
    h = 190,
    left = 35,
    top = 16,
    bottom = 153,
    right = 700;
  const sorted = [...rows].reverse(),
    first = sorted[0].completedAt,
    last = sorted.at(-1).completedAt;
  const max = rows.reduce((highest, s) => Math.max(highest, s.score), 1);
  const x = (t) =>
    last === first ? (left + right) / 2 : left + ((t - first) / (last - first)) * (right - left);
  const y = (n) => bottom - (n / max) * (bottom - top);
  const ticks = [...new Set([0, Math.round(max / 2), max])];
  return (
    '<svg class="chart" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" role="img" aria-label="Scoreverloop van ' +
    date(first) +
    ' tot ' +
    date(last) +
    '">' +
    ticks
      .map(
        (n) =>
          '<line class="gridline" x1="' +
          left +
          '" x2="' +
          right +
          '" y1="' +
          y(n) +
          '" y2="' +
          y(n) +
          '"/><text x="5" y="' +
          (y(n) + 4) +
          '">' +
          n +
          '</text>',
      )
      .join('') +
    ['normal', 'adaptive']
      .map((m) => {
        const points = sorted.filter((s) => s.mode === m);
        return (
          '<g class="series ' +
          m +
          '"><polyline points="' +
          points.map((s) => x(s.completedAt) + ',' + y(s.score)).join(' ') +
          '"/>' +
          points
            .map(
              (s) =>
                '<circle cx="' +
                x(s.completedAt) +
                '" cy="' +
                y(s.score) +
                '" r="3"><title>' +
                modeName(m) +
                ' · ' +
                dateTime(s.completedAt) +
                ' · ' +
                s.score +
                ' punten</title></circle>',
            )
            .join('') +
          '</g>'
        );
      })
      .join('') +
    '<text x="' +
    left +
    '" y="181">' +
    date(first) +
    '</text><text text-anchor="end" x="' +
    right +
    '" y="181">' +
    date(last) +
    '</text></svg>'
  );
}
function localDay(timestamp) {
  const d = new Date(timestamp);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
function bounds(sessions, { period, from, through }) {
  if (period === 'custom') {
    const start = new Date(from + 'T00:00:00').getTime();
    const after = new Date(through + 'T00:00:00');
    after.setDate(after.getDate() + 1);
    return { start, end: after.getTime() - 1, prev: start - (after.getTime() - start) };
  }
  const end = Date.now(),
    start =
      period === 'all'
        ? sessions.reduce((first, s) => Math.min(first, s.startedAt), end)
        : end - Number(period) * day;
  return { start, end, prev: start - (end - start) };
}
function filters(state) {
  return (
    '<div class="filters"><label>Periode<select id="period">' +
    options(
      [
        ['7', 'Afgelopen 7 dagen'],
        ['30', 'Afgelopen 30 dagen'],
        ['90', 'Afgelopen 90 dagen'],
        ['all', 'Alle datums'],
        ['custom', 'Eigen datumbereik'],
      ],
      state.period,
    ) +
    '</select></label>' +
    (state.period === 'custom'
      ? '<label>Van<input id="from" type="date" value="' +
        state.from +
        '" max="' +
        state.through +
        '"></label>' +
        '<label>Tot en met<input id="through" type="date" value="' +
        state.through +
        '" min="' +
        state.from +
        '"></label>'
      : '') +
    '<label>Spelmodus<select id="smode">' +
    options(
      [
        ['all', 'Beide modi'],
        ['normal', 'Normale modus'],
        ['adaptive', 'Gerichte training'],
      ],
      state.mode,
    ) +
    '</select></label></div>'
  );
}
function scoreView(rows) {
  const records = new Map();
  for (const s of rows)
    if (!records.has(s.recordKey) || records.get(s.recordKey).score < s.score) records.set(s.recordKey, s);
  return (
    chart(rows) +
    (rows.length
      ? '<div class="chart-legend"><span>● Normale modus</span><span>◆ Gerichte training</span></div><details><summary>Persoonlijke records per configuratie</summary>' +
        [...records.values()]
          .map((s) => {
            const cfg = s.settingsSnapshot;
            return (
              '<p><b>' +
              s.score +
              ' punten</b> · ' +
              modeName(s.mode) +
              ' · ' +
              cfg.duration +
              ' s<br><small>' +
              keys
                .filter((k) => cfg.operations[k].enabled)
                .map(
                  (k) =>
                    OPS[k].sign +
                    ' ' +
                    cfg.operations[k].a.join('–') +
                    ' / ' +
                    cfg.operations[k].b.join('–'),
                )
                .join(' · ') +
              (s.mode === 'adaptive'
                ? ' · ' + cfg.percentage + '% · laatste ' + cfg.sample + ' · minimum ' + cfg.minimum
                : '') +
              '</small></p>'
            );
          })
          .join('') +
        '</details><details><summary>Scores als tabel</summary><div class="table-scroll"><table><thead><tr><th>Datum</th><th>Modus</th><th>Score</th></tr></thead><tbody>' +
        rows
          .map(
            (s) =>
              '<tr><td>' +
              dateTime(s.completedAt) +
              '</td><td>' +
              modeName(s.mode) +
              '</td><td>' +
              s.score +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div></details>'
      : '')
  );
}
const columns = [
  ['questionId', 'Som'],
  ['avg', 'Gemiddelde'],
  ['last', 'Laatste tijd'],
  ['totalCompleted', 'Voltooid'],
  ['totalIncorrectAttempts', 'Fouten'],
  ['lastPractisedAt', 'Geoefend op'],
  ['status', 'Trainingsstatus'],
];
function slowView(ctx, st) {
  if (!ctx.stats.length)
    return empty(
      'Nog geen geoefende sommen',
      'Hier zie je na een sessie welke sommen de meeste tijd kosten.',
    );
  const selected = new Set(ctx.pool.map((q) => q.questionId));
  const rows = ctx.stats.map((q) => ({
    ...q,
    avg: rolling(q, ctx.settings.sample),
    last: q.recentResponseTimes.at(-1),
    status: selected.has(q.questionId)
      ? 'Geselecteerd'
      : within(q, ctx.settings) && q.totalCompleted >= ctx.settings.minimum
        ? 'Beschikbaar'
        : 'Buiten selectie',
  }));
  const key = st.sort;
  rows.sort((a, b) => {
    const av = a[key] ?? -1,
      bv = b[key] ?? -1;
    return (av < bv ? -1 : av > bv ? 1 : 0) * st.dir || a.questionId.localeCompare(b.questionId);
  });
  return (
    '<div class="table-scroll"><table><thead><tr>' +
    columns
      .map(
        ([k, n]) =>
          '<th ' +
          (key === k ? 'aria-sort="' + (st.dir === 1 ? 'ascending' : 'descending') + '"' : '') +
          '><button data-sort="' +
          k +
          '">' +
          n +
          (key === k ? (st.dir === 1 ? ' ↑' : ' ↓') : '') +
          '</button></th>',
      )
      .join('') +
    '</tr></thead><tbody>' +
    rows
      .slice(st.page * 25, st.page * 25 + 25)
      .map(
        (q) =>
          '<tr><td><button class="text-button" data-question="' +
          q.questionId +
          '">' +
          formula(q) +
          '</button></td><td>' +
          seconds(q.avg) +
          '</td><td>' +
          seconds(q.last) +
          '</td><td>' +
          q.totalCompleted +
          '</td><td>' +
          q.totalIncorrectAttempts +
          '</td><td>' +
          date(q.lastPractisedAt) +
          '</td><td>' +
          q.status +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></div><div class="pager"><button data-page="-1" ' +
    (st.page === 0 ? 'disabled' : '') +
    '>Vorige</button><span>Pagina ' +
    (st.page + 1) +
    ' van ' +
    Math.ceil(rows.length / 25) +
    '</span><button data-page="1" ' +
    ((st.page + 1) * 25 >= rows.length ? 'disabled' : '') +
    '>Volgende</button></div>'
  );
}
function byOp(rows, k) {
  let total = 0,
    n = 0,
    first = 0,
    presented = 0;
  for (const s of rows) {
    const o = s.operations[k];
    n += o.score;
    total += (o.averageResponseTimeMs ?? 0) * o.score;
    first += o.firstCorrect;
    presented += o.presented;
  }
  return { n, avg: n ? total / n : null, accuracy: percent(first, presented) };
}
function operations(rows, previous) {
  return (
    '<p>Reactietijd en verandering ten opzichte van de even lange periode ervoor.</p><div class="op-grid">' +
    keys
      .map((k) => {
        const a = byOp(rows, k),
          b = byOp(previous, k),
          delta = a.avg != null && b.avg != null ? b.avg - a.avg : null;
        return (
          '<article><span class="op-symbol">' +
          OPS[k].sign +
          '</span><h3>' +
          opName(k) +
          '</h3><dl><dt>Gem. tijd</dt><dd>' +
          seconds(a.avg) +
          '</dd><dt>Correct</dt><dd>' +
          a.n +
          '</dd><dt>In één keer goed</dt><dd>' +
          a.accuracy +
          '</dd><dt>Vorige periode</dt><dd>' +
          seconds(b.avg) +
          '</dd><dt>Verandering</dt><dd>' +
          (delta == null
            ? '—'
            : delta === 0
              ? 'Gelijk'
              : seconds(Math.abs(delta)) + (delta > 0 ? ' sneller' : ' langzamer')) +
          '</dd></dl></article>'
        );
      })
      .join('') +
    '</div>'
  );
}
const levels = ['Ongeoefend', 'Snel', 'Gemiddeld', 'Langzaam', 'Zeer langzaam'];
const level = (n) => (n == null ? 0 : n < 2000 ? 1 : n < 4000 ? 2 : n < 7000 ? 3 : 4);
function heat(ctx, st) {
  const k = st.op,
    o = ctx.settings.operations[k],
    label = k === 'div' ? ['Deler', 'Quotiënt'] : ['Eerste getal', 'Tweede getal'];
  const axis = (r, start) => Array.from({ length: Math.min(8, r[1] - start + 1) }, (_, i) => i + start);
  const xs = axis(o.a, st.x),
    ys = axis(o.b, st.y),
    map = new Map(ctx.stats.map((q) => [q.questionId, q]));
  return (
    '<div class="filters"><label>Bewerking<select id="operation">' +
    options(
      palette.map((k) => [k, opName(k)]),
      k,
    ) +
    '</select></label>' +
    [
      [o.a, 'x', label[0]],
      [o.b, 'y', label[1]],
    ]
      .map(
        ([r, key, l]) =>
          '<label>' +
          l +
          ' vanaf<input type="number" id="axis-' +
          key +
          '" min="' +
          r[0] +
          '" max="' +
          r[1] +
          '" value="' +
          st[key] +
          '"></label>',
      )
      .join('') +
    '</div>' +
    '<p>Rijen: ' +
    label[0].toLowerCase() +
    ' · Kolommen: ' +
    label[1].toLowerCase() +
    '. Kies een vak voor de metingen.</p>' +
    '<div class="table-scroll"><table class="heat"><thead><tr><th>' +
    OPS[k].sign +
    '</th>' +
    ys.map((b) => '<th>' + b + '</th>').join('') +
    '</tr></thead><tbody>' +
    xs
      .map(
        (a) =>
          '<tr><th>' +
          a +
          '</th>' +
          ys
            .map((b) => {
              if (k === 'sub' && b > a) return '<td>×</td>';
              const q = k === 'div' ? question(k, a * b, a) : question(k, a, b),
                stat = map.get(q.questionId),
                n = stat ? rolling(stat, ctx.settings.sample) : null;
              return (
                '<td><button class="heat-' +
                level(n) +
                '" data-question="' +
                q.questionId +
                '" aria-label="' +
                formula(q) +
                ' · ' +
                (stat && n == null ? 'Onvoltooid' : levels[level(n)]) +
                '">' +
                (n == null ? (stat ? '…' : '–') : seconds(n).replace(' s', '')) +
                '</button></td>'
              );
            })
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div><div class="heat-legend">' +
    ['Geen meting', 'Snel < 2 s', 'Gemiddeld 2–4 s', 'Langzaam 4–7 s', 'Zeer langzaam ≥ 7 s']
      .map((v, i) => '<span><i class="heat-' + i + '"></i>' + v + '</span>')
      .join('') +
    '</div>'
  );
}
export async function questionDetail(ctx, id) {
  const [a, k, b] = id.split(':'),
    q = question(k, Number(a), Number(b)),
    stat = ctx.stats.find((v) => v.questionId === id);
  const rows = stat ? await attemptsFor('questionId', id) : [];
  const body = stat
    ? '<p>Gemiddeld ' +
      seconds(rolling(stat, ctx.settings.sample)) +
      ' · ' +
      stat.totalCompleted +
      ' voltooid · ' +
      stat.totalIncorrectAttempts +
      ' foute pogingen</p><div class="detail-history"><table><thead><tr><th>Geoefend op</th><th>Tijd</th><th>Uitkomst</th></tr></thead><tbody>' +
      rows
        .reverse()
        .map(
          (a) =>
            '<tr><td>' +
            dateTime(a.timestamp) +
            '</td><td>' +
            seconds(a.responseTimeMs) +
            '</td><td>' +
            (a.completed ? 'Correct' : 'Onvoltooid') +
            '</td></tr>',
        )
        .join('') +
      '</tbody></table></div>'
    : '<p>Deze som is nog niet geoefend.</p>';
  await modal(formula(q), body);
}
export function statsPage(ctx) {
  const st = { tab: 0, mode: 'all', period: '30', sort: 'avg', dir: -1, page: 0, op: 'add', x: 0, y: 0 };
  st.from = localDay(Date.now() - 29 * day);
  st.through = localDay(Date.now());
  const resetAxes = () => {
    const o = ctx.settings.operations[st.op];
    st.x = o.a[0];
    st.y = o.b[0];
  };
  resetAxes();
  const render = () => {
    const area = $('#stats-content'),
      range = bounds(ctx.sessions, st);
    const filtered = ctx.sessions.filter((s) => st.mode === 'all' || s.mode === st.mode);
    const rows = filtered.filter((s) => s.completedAt >= range.start && s.completedAt <= range.end);
    const prev = filtered.filter((s) => s.completedAt >= range.prev && s.completedAt < range.start);
    area.innerHTML =
      '<div class="tabs">' +
      tabs
        .map(
          (t, i) => '<button aria-pressed="' + (i === st.tab) + '" data-tab="' + i + '">' + t + '</button>',
        )
        .join('') +
      '</div><section class="panel padded"><h2>' +
      tabs[st.tab] +
      '</h2>' +
      ([0, 2].includes(st.tab) ? filters(st) : '') +
      [() => scoreView(rows), () => slowView(ctx, st), () => operations(rows, prev), () => heat(ctx, st)][
        st.tab
      ]() +
      '</section>';
  };
  return {
    html: '<header class="page-heading"><div><h1>Statistieken</h1><p>Bekijk je scores en ontdek welke sommen meer tijd kosten.</p></div></header><div id="stats-content"></div>',
    bind() {
      render();
      $('#stats-content').onclick = async (e) => {
        const el = e.target.closest('button');
        if (!el) return;
        if (el.dataset.question) {
          try {
            await questionDetail(ctx, el.dataset.question);
          } catch {
            notify('De meetgeschiedenis kon niet worden geopend.');
          }
          return;
        }
        if (el.dataset.tab !== undefined) st.tab = Number(el.dataset.tab);
        else if (el.dataset.sort) {
          st.dir = st.sort === el.dataset.sort ? -st.dir : -1;
          st.sort = el.dataset.sort;
          st.page = 0;
        } else if (el.dataset.page) st.page += Number(el.dataset.page);
        else return;
        render();
        if (el.dataset.tab !== undefined) $('[data-tab="' + st.tab + '"]').focus();
      };
      $('#stats-content').onchange = (e) => {
        const el = e.target;
        if (el.id === 'period') st.period = el.value;
        if (el.id === 'from' || el.id === 'through') {
          if (!el.value || !el.validity.valid) {
            notify('Kies een begindatum die op of vóór de einddatum ligt.');
          } else st[el.id] = el.value;
        }
        if (el.id === 'smode') st.mode = el.value;
        if (el.id === 'operation') {
          st.op = el.value;
          resetAxes();
        }
        if (el.id.startsWith('axis-'))
          st[el.id.slice(-1)] = Math.max(+el.min, Math.min(+el.max, Math.round(+el.value)));
        render();
      };
    },
  };
}
