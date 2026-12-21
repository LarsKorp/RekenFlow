import { defaults, validate, question, keys, within, integer, recordKey } from '../core/config.js';
import { addAttempt, rolling, summary, operationTotals } from '../core/statistics.js';

const stores = ['sessions', 'attempts', 'questions', 'settings'];
let connection;
function database() {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open('rekenflow-vault', 1);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        if (event.oldVersion < 1) {
          const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
          sessions.createIndex('completedAt', 'completedAt');
          sessions.createIndex('recordKey', 'recordKey');
          const attempts = db.createObjectStore('attempts', { keyPath: 'id' });
          attempts.createIndex('sessionId', 'sessionId');
          attempts.createIndex('questionId', 'questionId');
          db.createObjectStore('questions', { keyPath: 'questionId' });
          db.createObjectStore('settings');
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          connection = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        connection = null;
        reject(request.error);
      };
      request.onblocked = () => window.dispatchEvent(new Event('databaseblocked'));
    });
  return connection;
}
const result = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
async function transaction(names, mode, work) {
  const db = await database(),
    tx = db.transaction(names, mode);
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error ?? Error('Opslaan is afgebroken.'));
  });
  done.catch(() => {});
  try {
    const value = await work(Object.fromEntries(names.map((n) => [n, tx.objectStore(n)])));
    await done;
    return value;
  } catch (error) {
    try {
      tx.abort();
    } catch {}
    throw error;
  }
}
export function overview() {
  return transaction(['sessions', 'questions', 'settings'], 'readonly', async (s) => {
    const [sessions, stats, settings] = await Promise.all([
      result(s.sessions.index('completedAt').getAll()),
      result(s.questions.getAll()),
      result(s.settings.get('current')),
    ]);
    return { sessions: sessions.reverse(), stats, settings: settings ?? defaults() };
  });
}
export function saveSettings(settings) {
  validate(settings);
  return transaction(['settings', 'questions'], 'readwrite', async (s) => {
    const old = await result(s.settings.get('current'));
    s.settings.put(settings, 'current');
    if ((old ?? defaults()).sample !== settings.sample) {
      for (const q of await result(s.questions.getAll())) {
        q.rollingAverageMs = rolling(q, settings.sample);
        s.questions.put(q);
      }
    }
  });
}
export function saveSession(session, attempts) {
  if (!session?.completed) return Promise.resolve(false);
  return transaction(stores, 'readwrite', async (s) => {
    if (await result(s.sessions.getKey(session.id))) return false;
    const settings = (await result(s.settings.get('current'))) ?? defaults();
    const ids = [...new Set(attempts.map((a) => a.questionId))];
    const existing = await Promise.all(ids.map((id) => result(s.questions.get(id))));
    const map = new Map(ids.map((id, i) => [id, existing[i]]));
    for (const a of attempts) {
      s.attempts.add(a);
      map.set(a.questionId, addAttempt(map.get(a.questionId), a, settings.sample));
    }
    for (const q of map.values()) s.questions.put(q);
    s.sessions.add(session);
    return true;
  });
}
export function attemptsFor(index, id) {
  return transaction(['attempts'], 'readonly', (s) =>
    result(s.attempts.index(index).getAll(id)).then((rows) =>
      rows.sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id)),
    ),
  );
}
export function clearHistory() {
  return transaction(stores.slice(0, 3), 'readwrite', (s) =>
    Object.values(s).forEach((store) => store.clear()),
  );
}
export function exportData() {
  return transaction(['sessions', 'attempts', 'settings'], 'readonly', async (s) => {
    const [sessions, attempts, settings] = await Promise.all([
      result(s.sessions.getAll()),
      result(s.attempts.getAll()),
      result(s.settings.get('current')),
    ]);
    return { format: 'RekenFlow', version: 1, settings: settings ?? defaults(), sessions, attempts };
  });
}

const invalid = () => {
  throw Error('Ongeldige of onvolledige reservekopie. Je huidige gegevens zijn behouden.');
};
const time = (n) => Number.isFinite(n) && n >= 0 && n <= 8640000000000000;
export function validateBackup(data) {
  if (
    data?.format !== 'RekenFlow' ||
    data.version !== 1 ||
    !Array.isArray(data.sessions) ||
    !Array.isArray(data.attempts)
  )
    invalid();
  validate(data.settings);
  const groups = new Map(),
    sessions = [],
    stats = new Map();
  for (const s of data.sessions) {
    validate(s.settingsSnapshot);
    if (
      typeof s.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(s.id) ||
      groups.has(s.id) ||
      s.completed !== true ||
      !['normal', 'adaptive'].includes(s.mode) ||
      !time(s.startedAt) ||
      !time(s.completedAt) ||
      s.durationMs !== s.settingsSnapshot.duration * 1000 ||
      s.completedAt !== s.startedAt + s.durationMs
    )
      invalid();
    groups.set(s.id, { session: s, attempts: [] });
  }
  for (const a of data.attempts) {
    const group = groups.get(a.sessionId);
    if (
      !group ||
      !keys.includes(a.operation) ||
      !integer(a.operandA, 0, 9999 * 9999) ||
      !integer(a.operandB, 0, 9999)
    )
      invalid();
    const q = question(a.operation, a.operandA, a.operandB);
    if (
      q.questionId !== a.questionId ||
      q.correctAnswer !== a.correctAnswer ||
      !Number.isSafeInteger(q.correctAnswer) ||
      !within(q, group.session.settingsSnapshot) ||
      typeof a.completed !== 'boolean' ||
      !integer(a.incorrectAttempts, 0, Number.MAX_SAFE_INTEGER) ||
      !time(a.timestamp) ||
      !Number.isFinite(a.responseTimeMs) ||
      a.responseTimeMs < 0 ||
      a.responseTimeMs > group.session.durationMs ||
      a.timestamp < group.session.startedAt ||
      a.timestamp > group.session.completedAt
    )
      invalid();
    if (
      a.mistakes !== undefined &&
      (!Array.isArray(a.mistakes) ||
        a.mistakes.length !== a.incorrectAttempts ||
        a.mistakes.some(
          (m) =>
            typeof m?.input !== 'string' ||
            !/^\d{1,12}$/.test(m.input) ||
            String(q.correctAnswer).startsWith(m.input) ||
            !time(m.elapsedMs) ||
            m.elapsedMs > a.responseTimeMs,
        ))
    )
      invalid();
    group.attempts.push(a);
  }
  for (const { session: s, attempts: rows } of groups.values()) {
    rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (!rows.length) invalid();
    let previous = s.startedAt;
    rows.forEach((a, i) => {
      if (
        a.id !== s.id + '/' + String(i).padStart(9, '0') ||
        a.completed !== i < rows.length - 1 ||
        a.timestamp < previous ||
        Math.abs(a.timestamp - previous - a.responseTimeMs) > 1
      )
        invalid();
      previous = a.timestamp;
      stats.set(a.questionId, addAttempt(stats.get(a.questionId), a, data.settings.sample));
    });
    const computed = summary(rows);
    if (
      previous !== s.completedAt ||
      s.score !== computed.score ||
      s.incorrectAttempts !== computed.incorrectAttempts ||
      s.averageResponseTimeMs !== computed.averageResponseTimeMs
    )
      invalid();
    sessions.push({
      ...s,
      ...computed,
      operations: operationTotals(rows),
      recordKey: recordKey(s.mode, s.settingsSnapshot),
    });
  }
  return { sessions, attempts: data.attempts, stats: [...stats.values()], settings: data.settings };
}
export function importData(data) {
  const checked = validateBackup(data);
  return transaction(stores, 'readwrite', (s) => {
    for (const store of Object.values(s)) store.clear();
    for (const row of checked.sessions) s.sessions.add(row);
    for (const row of checked.attempts) s.attempts.add(row);
    for (const row of checked.stats) s.questions.add(row);
    s.settings.put(checked.settings, 'current');
  });
}
