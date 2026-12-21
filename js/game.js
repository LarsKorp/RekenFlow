// A monotonic elapsed clock that also counts time spent in device sleep.
export function elapsedClock(monotonic = () => performance.now(), wall = Date.now) {
  const origin = monotonic(), epoch = wall();
  let last = 0;
  return () => (last = Math.max(last, monotonic() - origin, wall() - epoch));
}

export class Game {
  constructor(mode, settings, next, now = elapsedClock(), startedAt = Date.now(), id = crypto.randomUUID()) {
    this.id = id;
    this.mode = mode;
    this.settings = structuredClone(settings);
    this.limit = settings.duration * 1000;
    this.startedAt = startedAt;
    this.now = now;
    this.next = next;
    this.current = next();
    this.since = 0;
    this.answer = '';
    this.attempts = [];
    this.score = 0;
    this.result = null;
  }
  record(at, completed) {
    const sequenceNumber = this.attempts.length + 1;
    this.attempts.push({ ...this.current, id: this.id + ':' + sequenceNumber, gameId: this.id,
      sequenceNumber, enteredAnswer: this.answer, elapsedTimeMs: at - this.since, completed,
      startedAt: this.startedAt + this.since, endedAt: this.startedAt + at });
  }
  input(key) {
    const at = this.now();
    if (this.result || at >= this.limit) { this.finish(at); return; }
    if (key === 'clear') this.answer = '';
    else if (key === 'back') this.answer = this.answer.slice(0, -1);
    else if (/^[0-9]$/.test(key) && this.answer.length < 18) this.answer += key;
    else return;
    if (Number(this.answer) === this.current.correctAnswer) {
      this.record(at, true);
      this.score++;
      this.current = this.next();
      this.answer = '';
      this.since = at;
    }
  }
  finish(at = this.now()) {
    if (this.result) return this.result;
    const actualDurationMs = Math.min(at, this.limit);
    const total = this.attempts.reduce((sum, a) => sum + a.elapsedTimeMs, 0);
    this.record(actualDurationMs, false);
    return this.result = {
      id: this.id, startedAt: this.startedAt, endedAt: this.startedAt + actualDurationMs,
      mode: this.mode, status: at >= this.limit ? 'completed' : 'exitedEarly',
      configuredDurationSeconds: this.settings.duration, actualDurationMs, score: this.score,
      averageAnswerTimeMs: this.score ? total / this.score : null,
      settingsSnapshot: this.settings, attempts: this.attempts
    };
  }
}
