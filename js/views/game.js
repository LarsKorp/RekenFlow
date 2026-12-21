import { formula } from '../core/config.js';
import { icon, $, modeName, clock } from '../ui.js';
export function gamePage(g) {
  return (
    '<main class="arena" id="main"><div class="game-top"><span class="game-mode">' +
    icon(g.mode === 'normal' ? 'bolt' : 'target') +
    modeName(g.mode) +
    '</span><button id="exit" class="iconbtn" aria-label="Sessie verlaten">' +
    icon('close') +
    '</button></div>' +
    '<div class="game-info"><div><small>Resterende tijd</small><strong id="time"></strong></div><div><small>Score</small><strong id="score"></strong></div></div>' +
    '<div class="progress" role="presentation"><div id="progress"></div></div><div class="problem"><h1 id="problem" aria-live="polite"></h1><div class="answer" aria-label="Huidig antwoord"><span id="answer"></span><i></i></div><small id="feedback" aria-live="polite"></small></div>' +
    '<div class="keypad" aria-label="Cijfertoetsen">' +
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫']
      .map(
        (k) =>
          '<button data-key="' +
          (k === 'C' ? 'Delete' : k === '⌫' ? 'Backspace' : k) +
          '" aria-label="' +
          (k === 'C' ? 'Antwoord wissen' : k === '⌫' ? 'Laatste cijfer wissen' : k) +
          '">' +
          k +
          '</button>',
      )
      .join('') +
    '</div></main>'
  );
}
export function paint(g, t) {
  const values = {
    '#problem': formula(g.current),
    '#score': String(g.attempts.length),
    '#time': clock(g.durationMs - t),
    '#answer': g.input,
  };
  const invalid = !String(g.current.correctAnswer).startsWith(g.input);
  values['#feedback'] = invalid ? 'Corrigeer je antwoord' : '';
  for (const [selector, value] of Object.entries(values)) {
    const el = $(selector);
    if (el.textContent !== value) el.textContent = value;
  }
  $('.answer').classList.toggle('invalid', invalid);
  $('#progress').style.transform = 'scaleX(' + Math.max(0, 1 - t / g.durationMs) + ')';
}
