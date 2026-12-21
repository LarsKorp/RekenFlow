// Optional developer test. All games are played in a temporary browser profile.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const root = new URL('../',import.meta.url);
const shots = new URL('./screenshots/',import.meta.url);
await mkdir(shots,{recursive:true});
const types = { js:'text/javascript',css:'text/css',html:'text/html',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json' };
let release = 1;
let originAvailable = true;
const server = createServer(async (req,res) => {
  if (!originAvailable) { req.socket.destroy(); return; }
  const path = new URL(req.url,'http://localhost').pathname.replace(/^\/(?:RekenFlow\/)?/,'') || 'index.html';
  if (!/^(index\.html|sw\.js|manifest\.webmanifest|js\/[a-z-]+\.js|css\/app\.css|assets\/icons\/[\w-]+\.(png|svg))$/.test(path)) {
    res.writeHead(404).end(); return;
  }
  try {
    let data = await readFile(new URL(path,root));
    if (path === 'sw.js' && release === 2) data = data.toString().replace(/prefix \+ 'v\d+'/, "prefix + 'test-update'");
    res.writeHead(200,{'Content-Type':types[path.split('.').pop()],'Cache-Control':'no-store'}).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  const engine = process.env.REKENFLOW_BROWSER || 'chromium';
  browser = await (engine === 'webkit' ? webkit : chromium).launch(
    engine !== 'webkit' && process.env.REKENFLOW_CHANNEL ? {channel:process.env.REKENFLOW_CHANNEL} : {});
  const ctx = await browser.newContext({ viewport:{width:390,height:844},deviceScaleFactor:1,
    isMobile:true,hasTouch:true,colorScheme:'dark', reducedMotion:'reduce' });
  let p = await ctx.newPage();
  const errors = [];
  ctx.on('page',page=>page.on('pageerror',err=>errors.push(err.message)));
  p.on('pageerror',err=>errors.push(err.message));
  const url = origin + '/RekenFlow/';
  const snap = async name => {
    if (await p.locator('#sheet').isVisible()) await p.locator('#sheet-title').click();
    await p.screenshot({path:fileURLToPath(new URL(name + '.png',shots))});
  };
  const click = id => p.locator('#' + id).click();
  const text = id => p.locator('#' + id).innerText();
  const until = (fn,arg) => p.waitForFunction(fn,arg,{timeout:10000});
  const home = () => p.locator('#sheet').waitFor({state:'hidden'});
  const end = async () => { await p.keyboard.press('Escape'); await click('accept-confirm'); await p.waitForSelector('#again'); };
  const answer = async () => {
    await p.waitForSelector('#expression:not(:empty)');
    const [left,op,right] = (await text('expression')).split(' ');
    const a = +left,b = +right;
    const value = ({'+':a+b,'−':a-b,'×':a*b,'÷':a/b})[op];
    assert(Number.isSafeInteger(value));
    await p.keyboard.type(String(value));
  };
  await p.goto(url);
  // The Windows WebKit port applies host display scaling to the emulated window.
  // Calibrate to CSS pixels so each test actually exercises the requested size.
  const scale = 390 / await p.evaluate(()=>innerWidth);
  const resize = (width,height) => p.setViewportSize({width:Math.round(width*scale),height:Math.round(height*scale)});
  await resize(390,844);
  await until(()=>!document.getElementById('start').disabled);
  assert(await p.locator('#practice').isDisabled());
  assert.match(await text('history-list'),/No games yet/);
  await until(()=>Boolean(navigator.serviceWorker.controller));
  await click('settings-button');
  await snap('settings');
  await p.locator('[name=recent]').fill('0'); assert.match(await text('settings-error'),/positive/);
  await p.locator('[name=recent]').fill('100');
  await p.locator('[name=duration]').selectOption('15');
  await click('done'); await home(); await p.reload();
  await click('settings-button'); assert.equal(await p.locator('[name=duration]').inputValue(),'15');
  await p.goBack(); await home();
  console.log('PASS empty history, settings validation, persistence and browser Back');

  await p.clock.install();
  for (const target of [3,5,4]) {
    await click('start'); await p.waitForSelector('#expression:not(:empty)');
    if (target === 3) {
      for (const [width,height] of [[375,667],[375,812],[390,844],[393,852],[402,874],[430,932],[440,956],[1280,800]]) {
        await resize(width,height);
        await until(([width,height])=>{
          const pad=document.querySelector('#keypad').getBoundingClientRect();
          return Math.abs(innerWidth-width)<=1 && Math.abs(innerHeight-height)<=1 &&
            pad.left>=-1 && pad.right<=innerWidth+1 && pad.bottom <= innerHeight+1 &&
            [...document.querySelectorAll('#keypad button')].every(k=>k.offsetHeight>=44 && k.offsetWidth>=44);
        },[width,height]).catch(async error=>{
          console.error('Viewport',width,height,await p.evaluate(()=>({
            viewport:[innerWidth,innerHeight], width:document.documentElement.scrollWidth,
            keypad:document.querySelector('#keypad').getBoundingClientRect().toJSON(),
            key:document.querySelector('#keypad button').getBoundingClientRect().toJSON()
          })));
          throw error;
        });
      }
      await resize(390,844);
      const zero = await p.locator('[data-key="0"]').boundingBox();
      await p.touchscreen.tap((zero.x+zero.width/2)*scale,(zero.y+zero.height/2)*scale);
      assert.equal(await text('answer'),'0');
      await p.keyboard.press('Backspace'); assert.equal(await text('answer'),'');
      await snap('game');
    }
    for (let i=0;i<target;i++) {
      await p.clock.fastForward(350 + i*80);
      await answer(); assert.equal(await text('score'),String(i+1));
    }
    await p.clock.fastForward(16000);
    await p.waitForSelector('#again');
    assert.equal(await text('sheet-title'),'Score ' + target);
    assert.match(await text('sheet-body'),/Unfinished/);
    if (target === 5) await snap('results');
    await click('close-result'); await home();
  }
  console.log('PASS all seven iPhone viewports and desktop layout, touch keypad, keyboard, timed games and results');
  await click('practice'); await answer(); await p.keyboard.press('Escape');
  await click('cancel-confirm'); await end();
  assert.match(await text('sheet-body'),/Exited early/);
  await p.locator('#attempt-sort').selectOption('slow');
  await click('again'); await answer(); await end(); await click('close-result'); await home();
  await snap('home');
  await p.locator('#history-sort').selectOption('Highest Score');
  assert.match(await p.locator('.history-row').first().innerText(),/Score: 5/);
  await p.locator('#history-tabs [data-tab=practice]').click();
  assert.equal(await p.locator('.history-row').count(),2);
  await p.locator('.history-row').first().click();
  assert.match(await text('sheet-body'),/Practice/);
  await click('done'); await home();
  await click('records-button');
  assert.equal(await p.locator('#records strong').first().innerText(),'5');
  await snap('statistics');
  await p.locator('#stats-tabs [data-tab=practice]').click();
  assert.equal(await p.locator('#records strong').first().innerText(),'—');
  await click('done'); await home();
  console.log('PASS practice, early exit, replay, history filters and score statistics');

  // Deny every origin request. Windows WebKit's offline emulation can abort
  // navigation before the service worker receives it, so use the dead origin there.
  originAvailable = false;
  if (engine !== 'webkit') await ctx.setOffline(true);
  await p.reload();
  await until(()=>!document.getElementById('practice').disabled);
  assert.equal(await p.locator('.history-row').count(),5);
  await click('practice'); await answer(); await end(); await click('done'); await home();
  await click('start'); await answer(); await end(); await click('done'); await home();
  await click('settings-button'); await click('reset-settings'); await click('accept-confirm');
  assert.equal(await p.locator('[name=duration]').inputValue(),'120');
  await click('done'); await home(); await p.reload();
  await until(()=>document.querySelectorAll('.history-row').length===7);
  await p.evaluate(async()=>{
    const {summaries,attemptsFor,saveGame} = await import('./js/database.js');
    const [g] = await summaries();
    const record = {...g,attempts:await attemptsFor(g.id)};
    await Promise.all([saveGame(record),saveGame(record)]);
    if ((await summaries()).length !== 7 || (await attemptsFor(g.id)).length !== record.attempts.length)
      throw new Error('Retrying save duplicated a game or attempt.');
  });
  await click('stats-button'); await p.locator('#stats-duration').selectOption('15');
  assert.equal(await p.locator('#records strong').first().innerText(),'5');
  await click('done'); await home();
  await p.emulateMedia({colorScheme:'light'});
  assert.equal(await p.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
  console.log('PASS offline reload, both modes, saves, statistics, settings reset and light theme');

  originAvailable = true;
  if (engine !== 'webkit') await ctx.setOffline(false);
  release = 2;
  await p.evaluate(async()=>{ const r=await navigator.serviceWorker.ready; await r.update(); });
  await until(async()=>Boolean((await navigator.serviceWorker.ready).waiting));
  await p.close(); p = await ctx.newPage(); await p.goto(url);
  await until(()=>document.querySelectorAll('.history-row').length===7);
  await until(async()=>(await caches.keys()).some(key=>key.endsWith(':test-update')));
  await p.locator('.history-row').first().click(); await p.waitForSelector('#sheet[open] .attempt');
  assert.match(await text('sheet-body'),/Unfinished/);
  await p.goto(origin + '/'); await until(()=>!document.getElementById('start').disabled);
  assert.match(await text('history-list'),/No games yet/);
  await until(()=>Boolean(navigator.serviceWorker.controller));
  assert.deepEqual(errors,[]);
  console.log('PASS cache upgrade preserves history and attempts, root and Pages subpath launches, no page errors');
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}

