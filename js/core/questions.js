import { keys, question } from './config.js';
const pick = (lo, hi, rng) => lo + Math.floor(rng() * (hi - lo + 1));
function generate(k, o, rng) {
  const a = pick(k === 'sub' ? Math.max(o.a[0], o.b[0]) : o.a[0], o.a[1], rng);
  const b = pick(o.b[0], k === 'sub' ? Math.min(o.b[1], a) : o.b[1], rng);
  return k === 'div' ? question(k, a * b, a) : question(k, a, b);
}
function alternative(k, o, q) {
  const a = k === 'div' ? q.operandB : q.operandA,
    b = k === 'div' ? q.correctAnswer : q.operandB;
  const lo = k === 'sub' ? Math.max(o.a[0], o.b[0]) : o.a[0];
  const highB = k === 'sub' ? Math.min(a, o.b[1]) : o.b[1];
  let x = a,
    y = b;
  if (o.b[0] !== highB) y = b === highB ? o.b[0] : b + 1;
  else if (lo !== o.a[1]) {
    x = a === o.a[1] ? lo : a + 1;
    y = o.b[0];
  }
  return k === 'div' ? question(k, x * y, x) : question(k, x, y);
}
export function randomQuestion(s, previous, rng = Math.random) {
  const enabled = keys.filter((k) => s.operations[k].enabled);
  const k = enabled[pick(0, enabled.length - 1, rng)],
    o = s.operations[k];
  let q = generate(k, o, rng);
  if (q.questionId !== previous) return q;
  for (let i = 0; i < 4; i++) {
    q = generate(k, o, rng);
    if (q.questionId !== previous) return q;
  }
  q = alternative(k, o, q);
  if (q.questionId !== previous || enabled.length === 1) return q;
  const others = enabled.filter((key) => key !== k),
    other = others[pick(0, others.length - 1, rng)];
  return generate(other, s.operations[other], rng);
}
export function nextTraining(pool, bag, previous, rng = Math.random) {
  if (!pool.length) throw Error('De trainingsselectie is leeg.');
  if (!bag.length) {
    for (let i = 0; i < pool.length; i++) bag.push(i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = pick(0, i, rng);
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    const last = bag.length - 1;
    if (last > 0 && pool[bag[last]].questionId === previous) [bag[0], bag[last]] = [bag[last], bag[0]];
  }
  return pool[bag.pop()];
}
