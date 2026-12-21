export const operations = { ADD: 'Addition', SUB: 'Subtraction', MUL: 'Multiplication', DIV: 'Division' };
export const symbols = { ADD: '+', SUB: '−', MUL: '×', DIV: '÷' };
export const durations = [15, 30, 60, 120, 180, 300, 600];
export const defaults = () => ({
  enabled: Object.keys(operations), addition: [2, 100, 2, 100],
  multiplication: [2, 12, 2, 100], duration: 120, percentage: 10, recent: 100
});
const positive = value => Number.isSafeInteger(value) && value > 0;

export function validate(s) {
  if (!s || !Array.isArray(s.enabled) || !s.enabled.length || s.enabled.some(k => !operations[k]))
    return 'Keep at least one operation enabled.';
  for (const name of ['addition', 'multiplication']) {
    const range = s[name];
    if (!Array.isArray(range) || range.length !== 4 || !range.every(positive))
      return 'Enter positive whole numbers for both ' + name + ' ranges.';
    const [minA, maxA, minB, maxB] = range;
    if (minA > maxA || minB > maxB) return 'Each minimum must be at most its maximum.';
    if (!Number.isSafeInteger(name === 'addition' ? maxA + maxB : maxA * maxB))
      return 'Use smaller operands so answers stay within the safe integer range.';
  }
  if (!durations.includes(s.duration)) return 'Choose one of the available durations.';
  if (!positive(s.percentage) || s.percentage > 100) return 'Choose a percentage from 1 to 100.';
  if (!positive(s.recent)) return 'Recent games must be a positive whole number.';
  return '';
}
const preferenceKey = 'rekenflow:' + new URL('../', import.meta.url).pathname + ':settings-v1';
export function readSettings(storage) {
  try {
    const value = JSON.parse(storage.getItem(preferenceKey));
    return validate(value) ? defaults() : value;
  } catch { return defaults(); }
}
export function writeSettings(storage, s) {
  const error = validate(s);
  if (error) throw new Error(error);
  storage.setItem(preferenceKey, JSON.stringify(s));
}
