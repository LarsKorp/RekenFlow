const databaseName = 'RekenFlow-' + new URL('../', import.meta.url).pathname;
let connection;
function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function open() {
  if (!connection) {
    const req = indexedDB.open(databaseName, 1);
    req.onupgradeneeded = event => {
      if (event.oldVersion < 1) {
        const games = req.result.createObjectStore('games', { keyPath: 'id' });
        games.createIndex('endedAt', 'endedAt');
        req.result.createObjectStore('attempts'); // Ordered attempt batches keyed by game ID.
      }
    };
    connection = request(req).then(db => {
      db.onversionchange = () => { db.close(); connection = null; };
      return db;
    }).catch(err => { connection = null; throw err; });
  }
  return connection;
}
export async function saveGame({ attempts, ...game }) {
  const db = await open();
  const tx = db.transaction(['games', 'attempts'], 'readwrite');
  const byOperation = {};
  for (const a of attempts) if (a.completed) {
    const group = byOperation[a.operation] ??= { ms: 0, count: 0 };
    group.ms += a.elapsedTimeMs;
    group.count++;
  }
  tx.objectStore('games').put({ ...game, byOperation });
  tx.objectStore('attempts').put(attempts, game.id);
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('Save interrupted.'));
  });
}
export async function summaries() {
  return request((await open()).transaction('games').objectStore('games').getAll());
}
export async function attemptsFor(id) {
  return request((await open()).transaction('attempts').objectStore('attempts').get(id));
}
export async function recentGames(limit) {
  const db = await open();
  const tx = db.transaction(['games', 'attempts']);
  const index = tx.objectStore('games').index('endedAt');
  const batches = [];
  return new Promise((resolve, reject) => {
    const cursor = index.openCursor(null, 'prev');
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      const record = { endedAt: row.value.endedAt, attempts: [] };
      batches.push(record);
      const get = tx.objectStore('attempts').get(row.primaryKey);
      get.onsuccess = () => { record.attempts = get.result; };
      if (batches.length < limit) row.continue();
    };
    tx.oncomplete = () => resolve(batches);
    tx.onabort = () => reject(tx.error);
  });
}
