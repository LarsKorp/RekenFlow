import * as repo from '../js/storage/database.js';
import { defaults } from '../js/core/config.js';
import { Game } from '../js/core/game.js';
const check = (condition, text) => {
  if (!condition) throw Error(text);
};
export async function verifyStorage() {
  // The runner supplies a fresh browser profile and loopback origin exclusively for this suite.
  const original = await repo.exportData(),
    s = defaults();
  s.theme = 'dark';
  s.sample = 2;
  s.duration = 3;
  const q = { questionId: '7:mul:8', operation: 'mul', operandA: 7, operandB: 8, correctAnswer: 56 };
  const game = new Game('adaptive', s, [q], 'storage-fixture', 2000);
  for (const t of [200, 800, 2100]) {
    game.key('5', t - 20);
    game.key('6', t);
  }
  game.tick(3000);
  try {
    await repo.saveSettings(s);
    const commits = await Promise.all([
      repo.saveSession(game.session(), game.attempts),
      repo.saveSession(game.session(), game.attempts),
    ]);
    check(commits.filter(Boolean).length === 1, 'Duplicate session');
    const view = await repo.overview(),
      row = view.stats.find((r) => r.questionId === q.questionId);
    check(view.settings.theme === 'dark', 'Settings persistence');
    check(
      row.totalCompleted === 3 && row.rollingAverageMs === 950 && row.unresolvedUnfinished,
      'Derived statistics',
    );
    const rows = await repo.attemptsFor('questionId', q.questionId);
    check(rows.length === 4, 'Complete history');
    s.sample = 1;
    await repo.saveSettings(s);
    check(
      (await repo.overview()).stats.find((r) => r.questionId === q.questionId).rollingAverageMs === 1300,
      'Rolling sample refresh',
    );
    const backup = await repo.exportData();
    await repo.clearHistory();
    check((await repo.overview()).sessions.length === 0, 'Clear');
    await repo.importData(backup);
    check(JSON.stringify(await repo.exportData()) === JSON.stringify(backup), 'Lossless round trip');
    const invalid = structuredClone(backup);
    invalid.attempts[0].responseTimeMs = -50;
    let failed = false;
    try {
      await repo.importData(invalid);
    } catch {
      failed = true;
    }
    check(
      failed && JSON.stringify(await repo.exportData()) === JSON.stringify(backup),
      'Invalid import preserved data',
    );
    // Exercise rollback on an IndexedDB cloning failure after replacement has started.
    const unstoreable = structuredClone(backup);
    unstoreable.attempts[0].extra = () => {};
    failed = false;
    try {
      await repo.importData(unstoreable);
    } catch {
      failed = true;
    }
    check(
      failed && JSON.stringify(await repo.exportData()) === JSON.stringify(backup),
      'Transaction rollback',
    );
    return 'Session commits, derived stats, settings, full history, backup restoration and rollback';
  } finally {
    await repo.importData(original);
  }
}
