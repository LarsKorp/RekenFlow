import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, validate, readSettings, writeSettings } from '../js/settings.js';
import { generate, problem } from '../js/arithmetic.js';
import { selectPractice, practiceDeck } from '../js/practice.js';
import { Game, elapsedClock } from '../js/game.js';
import { statistics } from '../js/statistics.js';

for (const op of ['ADD','SUB','MUL','DIV']) {
  test(op + ' respects independent inclusive ranges, exact inverses and enabled operations', () => {
    const config = { ...defaults(), enabled:[op], addition:[2,8,13,47], multiplication:[2,8,13,47] };
    for (const a of [2,5,8]) for (const b of [13,24,47]) {
      const values = [0.99,(a-2+0.1)/7,(b-13+0.1)/35];
      const p = generate(config, () => values.shift());
      const expected = { ADD:[a,b,a+b], SUB:[a+b,a,b], MUL:[a,b,a*b], DIV:[a*b,a,b] }[op];
      assert.deepEqual(p, problem(op,...expected));
      assert(Number.isInteger(p.correctAnswer));
    }
    config.addition = config.multiplication = [8,8,47,47];
    assert.deepEqual(generate(config,()=>0),generate(config,()=>.99));
  });
}
test('enabled operations occupy equal random intervals', () => {
  assert.deepEqual([.12,.37,.62,.87].map(r => generate(defaults(),()=>r).operation), defaults().enabled);
});
const a = problem('MUL',8,12,96), b = problem('MUL',12,8,96), c = problem('DIV',96,8,12);
const attempt = (p,elapsedTimeMs,completed=true) => ({...p, elapsedTimeMs, completed});
const game = (endedAt,attempts,mode='normal') => ({endedAt,attempts,mode});
const select = (games,percentage=100,recent=100) => selectPractice(games,{recent,percentage});
test('global ranking groups exact keys and uses completed attempt means across both modes', () => {
  const rows = [game(1,[attempt(a,9000),attempt(a,7000),attempt(b,6500),attempt(c,8000)]),
    game(2,[attempt(a,2000),attempt(a,100000,false)],'practice')];
  const result = select(rows);
  assert.deepEqual(result.map(p=>p.problemKey),[c,b,a].map(p=>p.problemKey));
  assert.equal(result[2].averageMs,6000);
  assert.equal(result[2].count,3);
  assert.equal(result[0].count,1);
});
test('percentage rounds upward over unique problems and handles empty histories', () => {
  for (const n of [0,1,10,84,500,1000]) {
    const attempts = Array.from({length:n},(_,i)=>attempt(problem('ADD',i+1,1,i+2),1));
    assert.equal(select([game(1,attempts)],10).length,Math.ceil(n*.1));
  }
  assert.deepEqual(select([]),[]);
});
test('ties sort by exact key and window selection preserves older games', () => {
  const rows = [game(3,[attempt(b,8),attempt(a,8)]),game(1,[attempt(c,15)]),game(2,[attempt(c,10)])];
  const keys = select(rows,100,1).map(p=>p.problemKey);
  assert.deepEqual(keys,[a.problemKey,b.problemKey].sort());
  assert.equal(rows.length,3);
  assert.equal(rows[1].attempts[0].elapsedTimeMs,15);
});
test('practice improvements remove a problem and later ranking changes bring it back', () => {
  const rows = [game(1,[attempt(a,9000),attempt(b,7000)])];
  assert.equal(select(rows,10)[0].problemKey,a.problemKey);
  rows.push(game(2,[attempt(a,1000)],'practice'));
  assert.equal(select(rows,10)[0].problemKey,b.problemKey);
  rows.push(game(3,[attempt(b,1000)],'practice'));
  assert.equal(select(rows,10)[0].problemKey,a.problemKey);
});
test('each shuffle cycle covers its snapshot without repeats across boundaries', () => {
  const items = [a,b,c];
  const next = practiceDeck(items);
  items.pop();
  let last;
  for (let i=0;i<30;i++) {
    const cycle = [next(),next(),next()].map(p=>p.problemKey);
    assert.notEqual(cycle[0],last);
    assert.equal(new Set(cycle).size,3);
    last = cycle.at(-1);
  }
  const single = practiceDeck([a]);
  assert.deepEqual(single(),single());
});
function session() {
  let t = 0;
  const g = new Game('normal',{...defaults(),duration:15},()=>a,()=>t,1000,'test');
  return {g,at:ms=>{t=ms;}};
}
test('corrections, clear and backspace preserve the original answer timer', () => {
  const {g,at} = session();
  at(1200); g.input('2'); g.input('1'); g.input('back');
  assert.equal(g.answer,'2'); assert.equal(g.score,0);
  g.input('clear'); assert.equal(g.answer,'');
  at(2300); g.input('9'); at(4350.75); g.input('6');
  assert.equal(g.score,1); assert.equal(g.answer,'');
  at(5000); g.input('8');
  const result = g.finish();
  assert.equal(result.status,'exitedEarly'); assert.equal(result.actualDurationMs,5000);
  assert.equal(result.averageAnswerTimeMs,4350.75);
  assert.equal(result.attempts[0].enteredAnswer,'96');
  assert.equal(result.attempts[1].elapsedTimeMs,649.25);
  assert.equal(result.attempts[1].enteredAnswer,'8');
  assert.equal(result.attempts[1].completed,false);
  assert.equal(g.finish(),result); assert.equal(g.attempts.length,2);
});
test('deadline rejects further input and caps unfinished elapsed time', () => {
  const {g,at} = session();
  at(100); g.input('9'); at(15000); g.input('6'); at(30000); g.input('6');
  assert.equal(g.result.status,'completed'); assert.equal(g.result.score,0);
  assert.equal(g.result.averageAnswerTimeMs,null);
  assert.equal(g.result.attempts[0].elapsedTimeMs,15000);
  assert.equal(g.result.attempts[0].enteredAnswer,'9');
});
test('elapsed time catches up after sleep and never goes backwards', () => {
  let mono=0,wall=12000;
  const now = elapsedClock(()=>mono,()=>wall);
  mono=125.5; assert.equal(now(),125.5);
  wall+=16000; assert.equal(now(),16000);
  wall-=2000; assert.equal(now(),16000);
});
test('settings reject invalid ranges, unsafe results and empty operations', () => {
  for (const change of [{enabled:[]},{addition:[0,1,1,1]},{addition:[3,2,1,1]},
    {multiplication:[1,Number.MAX_SAFE_INTEGER,1,2]},{recent:1.3},{percentage:101},{duration:5}])
    assert.ok(validate({...defaults(),...change}));
  assert.equal(validate(defaults()),'');
});
test('valid preferences round trip, reset to defaults and recover from bad data', () => {
  let raw;
  const store = {getItem:()=>raw,setItem:(_,v)=>{raw=v;}};
  const s = {...defaults(),recent:9};
  writeSettings(store,s); assert.deepEqual(readSettings(store),s);
  writeSettings(store,defaults()); assert.deepEqual(readSettings(store),defaults());
  raw='{'; assert.deepEqual(readSettings(store),defaults());
});
test('statistics compare completed scores of the same mode and duration and weight attempts individually', () => {
  const row = {mode:'normal',configuredDurationSeconds:15,status:'completed',score:5,endedAt:1,byOperation:{ADD:{count:2,ms:10000}}};
  const rows = [row,{...row,status:'exitedEarly',score:99,byOperation:{ADD:{count:1,ms:2000}}},
    {...row,configuredDurationSeconds:30},{...row,mode:'practice'}];
  const stats = statistics(rows,'normal',15);
  assert.equal(stats.count,2); assert.equal(stats.best,5); assert.equal(stats.average,5);
  assert.deepEqual(stats.scores,[5]); assert.deepEqual(stats.totals.ADD,{count:3,ms:12000});
});

