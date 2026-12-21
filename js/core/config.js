export const OPS = {
  add: { name: 'Optellen', sign: '+' },
  sub: { name: 'Aftrekken', sign: '−' },
  mul: { name: 'Vermenigvuldigen', sign: '×' },
  div: { name: 'Delen', sign: '÷' },
};
export const keys = Object.keys(OPS);
export const MAX_SAMPLE = 100;
export function defaults() {
  return {
    duration: 120,
    percentage: 30,
    sample: 5,
    minimum: 1,
    theme: 'system',
    operations: Object.fromEntries(
      keys.map((k) => [
        k,
        {
          enabled: true,
          a: [2, ['add', 'sub'].includes(k) ? 100 : 12],
          b: [2, ['add', 'sub'].includes(k) ? 100 : 12],
        },
      ]),
    ),
  };
}
export const integer = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
export function validate(s) {
  if (
    !s ||
    !integer(s.duration, 1, 3600) ||
    !integer(s.percentage, 1, 100) ||
    !integer(s.sample, 1, MAX_SAMPLE) ||
    !integer(s.minimum, 1, 1000) ||
    !['system', 'light', 'dark'].includes(s.theme)
  )
    throw Error('Controleer de sessieduur en trainingsinstellingen.');
  for (const k of keys) {
    const o = s.operations?.[k];
    if (typeof o?.enabled !== 'boolean') throw Error('Controleer de bewerkingen.');
    for (const field of ['a', 'b']) {
      const r = o[field],
        min = k === 'div' && field === 'a' ? 1 : 0;
      if (!Array.isArray(r) || r.length !== 2 || !integer(r[0], min, 9999) || !integer(r[1], r[0], 9999))
        throw Error(OPS[k].name + ' heeft een ongeldig getalbereik.');
    }
    if (k === 'sub' && o.a[1] < o.b[0])
      throw Error('Aftrekken moet minstens één niet-negatieve uitkomst toelaten.');
  }
  if (!keys.some((k) => s.operations[k].enabled)) throw Error('Kies minstens één bewerking.');
  return s;
}
export function recordKey(mode, s) {
  const parts = [
    mode,
    s.duration,
    ...keys
      .filter((k) => s.operations[k].enabled)
      .map((k) => [k, ...s.operations[k].a, ...s.operations[k].b]),
  ];
  if (mode === 'adaptive') parts.push(s.percentage, s.sample, s.minimum);
  return JSON.stringify(parts);
}
export function question(operation, a, b) {
  const correctAnswer =
    operation === 'add' ? a + b : operation === 'sub' ? a - b : operation === 'mul' ? a * b : a / b;
  return { questionId: [a, operation, b].join(':'), operation, operandA: a, operandB: b, correctAnswer };
}
export function within(q, s) {
  const o = s.operations[q.operation];
  const [a, b] = q.operation === 'div' ? [q.operandB, q.correctAnswer] : [q.operandA, q.operandB];
  return !!o?.enabled && a >= o.a[0] && a <= o.a[1] && b >= o.b[0] && b <= o.b[1] && q.correctAnswer >= 0;
}
export const formula = (q) => q.operandA + ' ' + OPS[q.operation].sign + ' ' + q.operandB;
