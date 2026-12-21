import { MAX_SAMPLE, within, question } from './config.js';
export const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
export const rolling = (q, n) => mean(q.recentResponseTimes.slice(-n));
export function addAttempt(previous, a, sample) {
  const q = previous ?? {
    ...question(a.operation, a.operandA, a.operandB),
    totalCompleted: 0,
    totalIncorrectAttempts: 0,
    recentResponseTimes: [],
    recentCompletions: [],
    lastPractisedAt: 0,
    lastOrder: '',
    unresolvedUnfinished: false,
  };
  // The session/sequence suffix gives equal timestamps a repeatable order across tabs and imports.
  const order = a.id;
  if (a.timestamp > q.lastPractisedAt || (a.timestamp === q.lastPractisedAt && order >= q.lastOrder)) {
    q.lastPractisedAt = a.timestamp;
    q.lastOrder = order;
    q.unresolvedUnfinished = !a.completed;
  }
  q.totalIncorrectAttempts += a.incorrectAttempts;
  if (a.completed) {
    q.totalCompleted++;
    q.recentCompletions.push([a.timestamp, order, a.responseTimeMs]);
    q.recentCompletions.sort((x, y) => x[0] - y[0] || (x[1] < y[1] ? -1 : 1));
    q.recentCompletions = q.recentCompletions.slice(-MAX_SAMPLE);
    q.recentResponseTimes = q.recentCompletions.map((x) => x[2]);
  }
  q.rollingAverageMs = rolling(q, sample);
  return q;
}
export function selection(stats, s) {
  const ranked = stats.filter(
    (q) => within(q, s) && (q.unresolvedUnfinished || q.totalCompleted >= s.minimum),
  );
  ranked.sort(
    (a, b) =>
      Number(b.unresolvedUnfinished) - Number(a.unresolvedUnfinished) ||
      (rolling(b, s.sample) ?? 0) - (rolling(a, s.sample) ?? 0) ||
      (a.questionId < b.questionId ? -1 : 1),
  );
  return ranked
    .slice(
      0,
      Math.max(
        Math.ceil((ranked.length * s.percentage) / 100),
        ranked.filter((q) => q.unresolvedUnfinished).length,
      ),
    )
    .map((q) => question(q.operation, q.operandA, q.operandB));
}
export function summary(attempts) {
  const correct = attempts.filter((a) => a.completed);
  return {
    score: correct.length,
    averageResponseTimeMs: mean(correct.map((a) => a.responseTimeMs)),
    incorrectAttempts: attempts.reduce((n, a) => n + a.incorrectAttempts, 0),
    unfinished: attempts.length - correct.length,
    firstCorrect: correct.filter((a) => !a.incorrectAttempts).length,
    presented: attempts.length,
  };
}
export function operationTotals(attempts) {
  return Object.fromEntries(
    ['add', 'sub', 'mul', 'div'].map((k) => [k, summary(attempts.filter((a) => a.operation === k))]),
  );
}
