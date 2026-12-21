import { randomQuestion, nextTraining } from './questions.js';
import { summary, operationTotals } from './statistics.js';
import { recordKey } from './config.js';

// t is elapsed monotonic time since the first question appeared, in milliseconds.
export class Game {
  constructor(mode, settings, pool = [], id = crypto.randomUUID(), startedAt = Date.now()) {
    this.mode = mode;
    this.settings = structuredClone(settings);
    this.pool = structuredClone(pool);
    this.id = id;
    this.startedAt = startedAt;
    this.durationMs = settings.duration * 1000;
    this.bag = [];
    this.attempts = [];
    this.state = 'playing';
    this.show(0);
  }
  show(t) {
    const prev = this.current?.questionId;
    this.current =
      this.mode === 'normal'
        ? randomQuestion(this.settings, prev)
        : nextTraining(this.pool, this.bag, prev);
    this.input = '';
    this.errors = 0;
    this.mistakes = [];
    this.visibleAt = t;
  }
  record(t, completed) {
    this.attempts.push({
      ...this.current,
      id: this.id + '/' + String(this.attempts.length).padStart(9, '0'),
      sessionId: this.id,
      responseTimeMs: Math.max(0, t - this.visibleAt),
      incorrectAttempts: this.errors,
      mistakes: this.mistakes,
      completed,
      timestamp: this.startedAt + t,
    });
  }
  tick(t) {
    if (this.state === 'playing' && t >= this.durationMs) {
      this.record(this.durationMs, false);
      this.state = 'finished';
      return true;
    }
    return false;
  }
  key(key, t) {
    this.tick(t);
    if (this.state !== 'playing') return;
    const target = String(this.current.correctAnswer),
      wasPrefix = target.startsWith(this.input);
    if (key === 'Backspace') this.input = this.input.slice(0, -1);
    else if (key === 'Delete') this.input = '';
    else if (/^\d$/.test(key) && this.input.length < 12) this.input += key;
    else return;
    if (this.input === target) {
      this.record(t, true);
      this.show(t);
    } else if (wasPrefix && !target.startsWith(this.input)) {
      this.errors++;
      this.mistakes.push({ input: this.input, elapsedMs: t - this.visibleAt });
    }
  }
  cancel() {
    if (this.state === 'playing') this.state = 'cancelled';
  }
  session() {
    if (this.state !== 'finished') return null;
    return {
      id: this.id,
      mode: this.mode,
      startedAt: this.startedAt,
      completedAt: this.startedAt + this.durationMs,
      durationMs: this.durationMs,
      settingsSnapshot: this.settings,
      completed: true,
      recordKey: recordKey(this.mode, this.settings),
      ...summary(this.attempts),
      operations: operationTotals(this.attempts),
    };
  }
  static restore(data) {
    return Object.assign(Object.create(Game.prototype), data);
  }
}
