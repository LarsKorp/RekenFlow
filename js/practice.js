import { problem } from './arithmetic.js';

export function selectPractice(games, { recent, percentage }) {
  const groups = new Map();
  for (const game of [...games].sort((a, b) => b.endedAt - a.endedAt).slice(0, recent)) {
    for (const a of game.attempts) {
      if (!a.completed) continue;
      let group = groups.get(a.problemKey);
      if (!group) {
        group = { ...problem(a.operation, a.leftOperand, a.rightOperand, a.correctAnswer), count: 0, totalMs: 0 };
        groups.set(a.problemKey, group);
      }
      group.count++;
      group.totalMs += a.elapsedTimeMs;
    }
  }
  return [...groups.values()].map(p => ({ ...p, averageMs: p.totalMs / p.count }))
    .sort((a, b) => b.averageMs - a.averageMs || (a.problemKey < b.problemKey ? -1 : 1))
    .slice(0, Math.ceil(groups.size * percentage / 100));
}

export function practiceDeck(selection, random = Math.random) {
  if (!selection.length) throw new Error('No completed problems to practice.');
  const snapshot = selection.map(p => problem(p.operation, p.leftOperand, p.rightOperand, p.correctAnswer));
  let deck = [], previous;
  return () => {
    if (!deck.length) {
      deck = snapshot.slice();
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const last = deck.length - 1;
      if (last && deck[last].problemKey === previous) {
        const other = Math.floor(random() * last);
        [deck[other], deck[last]] = [deck[last], deck[other]];
      }
    }
    const next = deck.pop();
    previous = next.problemKey;
    return next;
  };
}
