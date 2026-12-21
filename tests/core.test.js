import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, validate, keys, question, within, recordKey } from '../js/core/config.js';
import { randomQuestion, nextTraining } from '../js/core/questions.js';
import { addAttempt, rolling, selection } from '../js/core/statistics.js';
import { Game } from '../js/core/game.js';
import { validateBackup } from '../js/storage/database.js';

const cfg = (k = 'mul', a = [2, 12], b = [2, 12]) => {
  const s = defaults();
  for (const op of keys) s.operations[op].enabled = op === k;
  Object.assign(s.operations[k], { a, b });
  return validate(s);
};
let order = 0;
const attempt = (q, time, completed = true, incorrectAttempts = 0) => ({
  ...q,
  id: String(++order).padStart(9, '0'),
  timestamp: order * 1000,
  responseTimeMs: time,
  incorrectAttempts,
  completed,
});
const stat = (q, time) => addAttempt(null, attempt(q, time), 5);
for (const k of keys)
  test('Inclusive ranges, enabled operation and correct result: ' + k, () => {
    const s = cfg(k, [4, 8], [3, 5]),
      observed = new Set();
    for (let i = 0; i < 600; i++) {
      const q = randomQuestion(s, null);
      assert.equal(q.operation, k);
      assert.ok(within(q, s));
      assert.ok(Number.isInteger(q.correctAnswer) && q.correctAnswer >= 0);
      const { operandA: a, operandB: b, correctAnswer: n } = q;
      assert.equal(n, { add: a + b, sub: a - b, mul: a * b, div: a / b }[k]);
      observed.add(q.questionId);
    }
    assert.ok(observed.has(randomQuestion(s, null, () => 0).questionId));
    assert.ok(observed.has(randomQuestion(s, null, () => 0.99999).questionId));
  });
test('Zero subtraction and zero quotient are supported', () => {
  assert.equal(randomQuestion(cfg('sub', [3, 3], [3, 3])).correctAnswer, 0);
  assert.equal(randomQuestion(cfg('div', [2, 2], [0, 0])).correctAnswer, 0);
});
test('Reject impossible, fractional, inverted, zero-divisor and all-disabled settings', () => {
  for (const mutate of [
    (s) => (s.operations.sub.a = [0, 1]),
    (s) => (s.operations.mul.b = [2.1, 4]),
    (s) => (s.operations.add.a = [5, 4]),
    (s) => (s.operations.div.a = [0, 12]),
    (s) => keys.forEach((k) => (s.operations[k].enabled = false)),
    (s) => (s.duration = 0),
    (s) => (s.sample = 101),
  ]) {
    const s = defaults();
    mutate(s);
    assert.throws(() => validate(s));
  }
});
test('Independent draws give each operation a quarter of the selection interval', () => {
  for (const [i, k] of keys.entries())
    assert.equal(randomQuestion(defaults(), null, () => (i + 0.5) / 4).operation, k);
});
test('Bounded repeat avoidance includes degenerate ranges', () => {
  for (const k of keys) {
    const s = cfg(k, [3, 4], [3, 3]),
      q = randomQuestion(s, null, () => 0);
    assert.notEqual(randomQuestion(s, q.questionId, () => 0).questionId, q.questionId);
  }
  const s = cfg('add', [2, 2], [3, 3]),
    q = randomQuestion(s);
  assert.equal(randomQuestion(s, q.questionId).questionId, q.questionId);
  s.operations.mul.enabled = true;
  assert.equal(randomQuestion(s, q.questionId, () => 0).operation, 'mul');
});
test('Rolling average uses the most recent five correct completions', () => {
  const q = question('mul', 7, 8);
  let row;
  for (const ms of [6400, 5200, 4800, 3400, 2200]) row = addAttempt(row, attempt(q, ms), 5);
  assert.equal(row.rollingAverageMs, 4400);
  row = addAttempt(row, attempt(q, 2000), 5);
  assert.equal(row.rollingAverageMs, 3520);
  row = addAttempt(row, attempt(q, 9000, false, 2), 5);
  assert.equal(row.rollingAverageMs, 3520);
  assert.equal(row.totalCompleted, 6);
  assert.equal(row.totalIncorrectAttempts, 2);
  assert.equal(rolling(row, 1), 2000);
});
test('Single completion qualifies; custom minimum applies', () => {
  const s = defaults(),
    r = stat(question('mul', 7, 8), 2000);
  assert.equal(selection([r], s).length, 1);
  s.minimum = 2;
  assert.deepEqual(selection([r], s), []);
});
for (const [n, want] of [
  [10, 3],
  [25, 8],
  [100, 30],
  [250, 75],
])
  test('Global top fraction rounded up for ' + n, () => {
    const rows = Array.from({ length: n }, (_, i) =>
      stat(question(i % 2 ? 'sub' : 'add', 80 + Math.floor(i / 70), 2 + (i % 70)), i + 1),
    );
    const pool = selection(rows, defaults());
    assert.equal(pool.length, want);
    assert.deepEqual(
      pool.map((q) => q.questionId),
      rows
        .slice(-want)
        .reverse()
        .map((q) => q.questionId),
    );
  });
test('Operand order is significant; ties have deterministic ordering', () => {
  const rows = [stat(question('mul', 7, 8), 100), stat(question('mul', 8, 7), 100)];
  const s = defaults();
  s.percentage = 100;
  assert.deepEqual(selection(rows, s), selection([...rows].reverse(), s));
  assert.notEqual(rows[0].questionId, rows[1].questionId);
});
test('Unfinished questions take priority, overflow quota and resolve on completion', () => {
  const s = defaults(),
    a = question('mul', 3, 4),
    b = question('mul', 4, 3),
    c = question('mul', 5, 5);
  const rows = [
    addAttempt(null, attempt(a, 50, false), 5),
    addAttempt(null, attempt(b, 80, false), 5),
    stat(c, 10000),
  ];
  assert.deepEqual(
    new Set(selection(rows, s).map((q) => q.questionId)),
    new Set([a.questionId, b.questionId]),
  );
  rows[0] = addAttempt(rows[0], attempt(a, 100), 5);
  assert.equal(rows[0].unresolvedUnfinished, false);
  assert.deepEqual(selection(rows, s), [b]);
});
test('Improving times can remove a previously slow question', () => {
  const a = question('mul', 3, 4),
    b = question('mul', 4, 3),
    rows = [stat(a, 9900), stat(b, 4500)];
  assert.deepEqual(selection(rows, defaults()), [a]);
  for (let i = 0; i < 5; i++) addAttempt(rows[0], attempt(a, 300), 5);
  assert.deepEqual(selection(rows, defaults()), [b]);
});
test('Active ranges use displayed operands and divisor/quotient; history survives changes', () => {
  const q = question('div', 72, 8),
    r = stat(q, 900);
  assert.deepEqual(selection([r], cfg('div', [8, 8], [9, 9])), [q]);
  assert.deepEqual(selection([r], cfg('div', [9, 9], [8, 8])), []);
  assert.deepEqual(selection([r], cfg('add')), []);
  assert.equal(r.totalCompleted, 1);
});
test('Shuffled tours visit each frozen question exactly once with safe boundaries', () => {
  const pool = [2, 3, 4].map((n) => question('mul', n, 2)),
    bag = [];
  let previous;
  for (let i = 0; i < 20; i++) {
    const ids = new Set();
    for (let j = 0; j < 3; j++) {
      const q = nextTraining(pool, bag, previous, () => 0.5);
      assert.notEqual(q.questionId, previous);
      ids.add(q.questionId);
      previous = q.questionId;
    }
    assert.equal(ids.size, 3);
  }
  const g = new Game('adaptive', defaults(), pool, 'frozen');
  pool.splice(0);
  assert.equal(g.pool.length, 3);
});
test('Prefix validation, error transitions, correction time, clear and automatic advance', () => {
  const s = cfg('add', [100, 100], [28, 28]),
    g = new Game('normal', s, [], 'prefix', 1000);
  g.key('1', 100);
  assert.equal(g.errors, 0);
  g.key('3', 150);
  g.key('9', 200);
  assert.equal(g.errors, 1);
  g.key('Backspace', 300);
  g.key('Backspace', 310);
  assert.equal(g.input, '1');
  g.key('4', 350);
  assert.equal(g.errors, 2);
  g.key('Delete', 400);
  for (const [i, k] of [...'128'].entries()) g.key(k, 500 + i * 10);
  assert.equal(g.attempts[0].responseTimeMs, 520);
  assert.equal(g.attempts[0].incorrectAttempts, 2);
  assert.equal(g.input, '');
  assert.deepEqual(g.attempts[0].mistakes, [
    { input: '13', elapsedMs: 150 },
    { input: '14', elapsedMs: 350 },
  ]);
});
test('Deadline is exact, final attempt unfinished, duplicate expiration ignored', () => {
  const s = cfg('add', [1, 1], [1, 1]);
  s.duration = 1;
  const g = new Game('normal', s, [], 'clock', 12345);
  g.key('2', 999);
  g.key('2', 1000);
  g.key('2', 1500);
  assert.equal(g.tick(9999), false);
  const sess = g.session();
  assert.equal(sess.score, 1);
  assert.equal(sess.presented, 2);
  assert.equal(g.attempts.at(-1).responseTimeMs, 1);
  assert.equal(sess.completedAt, 13345);
});
test('Cancellation and draft restoration', () => {
  const s = defaults(),
    g = new Game('normal', s, [], 'cancel');
  g.key('1', 25);
  const restored = Game.restore(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(restored, g);
  g.cancel();
  g.tick(200000);
  assert.equal(g.session(), null);
});
test('Records separate settings and mode; appearance and disabled ranges are irrelevant', () => {
  const s = cfg('add'),
    key = recordKey('normal', s);
  s.theme = 'dark';
  s.operations.div.b = [8, 9];
  assert.equal(key, recordKey('normal', s));
  assert.notEqual(key, recordKey('adaptive', s));
  s.duration++;
  assert.notEqual(key, recordKey('normal', s));
});
test('Out-of-order commits retain chronological recent times and unfinished state', () => {
  const q = question('add', 3, 4),
    older = attempt(q, 600),
    newer = attempt(q, 80, false);
  const r = addAttempt(addAttempt(null, newer, 5), older, 5);
  assert.equal(r.unresolvedUnfinished, true);
  assert.equal(r.lastPractisedAt, newer.timestamp);
});
test('Backup validation rebuilds aggregates and rejects corrupted history', () => {
  const s = cfg('add', [2, 2], [3, 3]),
    g = new Game('normal', s, [], 'backup', 3000);
  g.key('5', 250);
  g.tick(120000);
  const data = {
    format: 'RekenFlow',
    version: 1,
    sessions: [g.session()],
    attempts: g.attempts,
    settings: s,
  };
  assert.equal(validateBackup(data).stats[0].rollingAverageMs, 250);
  for (const change of [
    (d) => d.sessions.push(d.sessions[0]),
    (d) => d.attempts.pop(),
    (d) => (d.attempts[0].correctAnswer = 99),
    (d) => (d.attempts[0].responseTimeMs = -1),
    (d) => (d.sessions[0].score = 99),
    (d) => (d.attempts[0].sessionId = 'missing'),
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.throws(() => validateBackup(copy));
  }
});
