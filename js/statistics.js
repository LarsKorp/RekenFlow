export function statistics(history, mode, duration) {
  const games = history.filter(g => g.mode === mode && g.configuredDurationSeconds === duration);
  const ranked = games.filter(g => g.status === 'completed').sort((a,b) => a.endedAt - b.endedAt);
  const totals = {};
  for (const g of games) for (const [op, value] of Object.entries(g.byOperation)) {
    const t = totals[op] ??= { ms: 0, count: 0 };
    t.ms += value.ms;
    t.count += value.count;
  }
  return { count: games.length, best: ranked.length ? ranked.reduce((n,g) => Math.max(n,g.score), 0) : null,
    average: ranked.length ? ranked.reduce((n,g) => n + g.score, 0) / ranked.length : null,
    scores: ranked.slice(-20).map(g => g.score), totals };
}
