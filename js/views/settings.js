import { keys, OPS, validate } from '../core/config.js';
const field = (label, id, value, min, max) =>
  '<label class="field">' +
  label +
  '<input type="number" inputmode="numeric" name="' +
  id +
  '" value="' +
  value +
  '" min="' +
  min +
  '" max="' +
  max +
  '" step="1" required></label>';
export function settingsPage(s) {
  return (
    '<header class="page-heading"><div><h1>Instellingen</h1><p>Stel je sessies, training en weergave in.</p></div></header><form id="settings-form">' +
    '<section class="panel padded"><h2>Bewerkingen en bereiken</h2><p>Beide grenswaarden tellen mee.</p>' +
    keys
      .map((k) => {
        const o = s.operations[k];
        return (
          '<fieldset class="op-fields"><legend><label><input type="checkbox" name="' +
          k +
          '" ' +
          (o.enabled ? 'checked' : '') +
          '> ' +
          OPS[k].name +
          '</label></legend>' +
          ['a', 'b']
            .map(
              (part, i) =>
                '<div><b>' +
                (k === 'div' ? ['Deler', 'Quotiënt'][i] : ['Eerste getal', 'Tweede getal'][i]) +
                '</b><div class="range">' +
                field('Minimum', k + part + '0', o[part][0], k === 'div' && !i ? 1 : 0, 9999) +
                field('Maximum', k + part + '1', o[part][1], k === 'div' && !i ? 1 : 0, 9999) +
                '</div></div>',
            )
            .join('') +
          '</fieldset>'
        );
      })
      .join('') +
    '</section>' +
    '<section class="panel padded"><h2>Sessie en training</h2><div class="fields">' +
    field('Sessieduur (seconden)', 'duration', s.duration, 1, 3600) +
    field('Trainingsselectie (%)', 'percentage', s.percentage, 1, 100) +
    field('Metingen per gemiddelde', 'sample', s.sample, 1, 100) +
    field('Minimum aantal voltooiingen', 'minimum', s.minimum, 1, 1000) +
    '</div></section>' +
    '<section class="panel padded"><h2>Weergave</h2><label class="field">Thema<select name="theme">' +
    [
      ['system', 'Systeem volgen'],
      ['light', 'Licht'],
      ['dark', 'Donker'],
    ]
      .map(
        ([v, l]) =>
          '<option value="' + v + '" ' + (s.theme === v ? 'selected' : '') + '>' + l + '</option>',
      )
      .join('') +
    '</select></label></section>' +
    '<div class="actions"><button class="btn primary">Instellingen opslaan</button><button class="btn secondary" type="button" id="reset">Standaardinstellingen</button></div></form>' +
    '<section class="panel padded"><h2>Gegevens op dit apparaat</h2><p>Bewaar je sessies en instellingen in een reservekopie.</p><div class="actions"><button class="btn secondary" id="export">Gegevens exporteren</button><button class="btn secondary" id="import">Reservekopie herstellen</button><button class="btn danger" id="erase">Statistieken wissen</button></div><input id="file" type="file" accept=".json,application/json" hidden></section>'
  );
}
export function readSettings(form) {
  const f = new FormData(form),
    s = { theme: f.get('theme'), operations: {} };
  for (const key of ['duration', 'percentage', 'sample', 'minimum']) s[key] = Number(f.get(key));
  for (const k of keys)
    s.operations[k] = {
      enabled: f.has(k),
      a: [0, 1].map((i) => Number(f.get(k + 'a' + i))),
      b: [0, 1].map((i) => Number(f.get(k + 'b' + i))),
    };
  return validate(s);
}
