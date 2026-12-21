import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';

const root = fileURLToPath(new URL('../', import.meta.url)),
  base = '/RekenFlow/';
const browser = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]
  .filter(Boolean)
  .find(existsSync);
assert.ok(browser, 'Set CHROME_PATH to an installed Chromium browser');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};
let testRelease = false;
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/observer') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><title>Test</title>');
      return;
    }
    if (!url.pathname.startsWith(base)) throw Error();
    const path = resolve(root, decodeURIComponent(url.pathname.slice(base.length)) || 'index.html');
    if (!path.startsWith(resolve(root) + sep)) throw Error();
    const data = await readFile(path);
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'text/plain' });
    if (testRelease && url.pathname === base + 'service-worker.js') {
      res.end(
        data.toString().replace('const version = prefix +', "const version = prefix + 'release-test-' +"),
      );
    } else res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port + base;
const profile = await mkdtemp(join(tmpdir(), 'rekenflow-test-'));
const child = spawn(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-extensions',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
);
let socket;
const failures = [];
let log = '';
child.stderr.on('data', (d) => {
  log = (log + d).slice(-5000);
});
try {
  let port;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw Error('Browser exited: ' + log);
    try {
      port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
      break;
    } catch {
      await pause(100);
    }
  }
  assert.ok(port, 'Chrome did not start: ' + log);
  const targets = () =>
    fetch('http://127.0.0.1:' + port + '/json/list').then((response) => response.json());
  const initial = (await targets()).find((t) => t.type === 'page');
  const attach = async (target) => {
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((ok, fail) => {
      socket.onopen = ok;
      socket.onerror = fail;
    });
  };
  await attach(initial);
  const pending = new Map();
  let sequence = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      clearTimeout(p.timeout);
      if (m.error) p.reject(Error(m.error.message));
      else p.resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown')
      failures.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence,
        timeout = setTimeout(() => {
          pending.delete(id);
          reject(Error('Browser timeout: ' + method));
        }, 20000);
      pending.set(id, { resolve, reject, timeout });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails)
      throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const wait = async (expression, ms = 12000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await evaluate(expression)) return;
      await pause(70);
    }
    throw Error('Timed out: ' + expression);
  };
  const click = (selector) => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const route = async (hash, selector) => {
    await evaluate('location.hash=' + JSON.stringify(hash));
    await wait('!!document.querySelector(' + JSON.stringify(selector) + ')');
  };
  const key = async (k, code = k) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code });
  };
  const open = async () => {
    await send('Page.navigate', { url });
    await wait('!!document.querySelector("[data-start=normal]")');
  };
  const layout = async (w, h) => {
    await send('Emulation.setDeviceMetricsOverride', {
      width: w,
      height: h,
      deviceScaleFactor: 1,
      mobile: w < 600,
    });
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await open();
  assert.ok(await evaluate('document.querySelector("[data-start=adaptive]").disabled'));
  assert.ok(await evaluate('document.body.innerText.includes("Nog geen sessies")'));
  assert.equal(await evaluate('JSON.parse(JSON.stringify(document.documentElement.lang))'), 'nl');
  await wait('!!navigator.serviceWorker.controller');
  assert.equal(await evaluate('navigator.serviceWorker.ready.then(r=>r.scope)'), url);
  console.log('PASS clean installation, locked training, cached subdirectory');
  console.log(
    'PASS ' + (await evaluate("import('./tests/storage.browser.js').then(m=>m.verifyStorage())")),
  );
  for (const [w, h] of [
    [375, 667],
    [390, 844],
    [430, 932],
    [1366, 768],
    [1920, 1080],
  ]) {
    await layout(w, h);
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'), 'Home overflow ' + w);
    if (w === 1366 && process.env.REKENFLOW_SCREENSHOT) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      await writeFile(process.env.REKENFLOW_SCREENSHOT, Buffer.from(shot.data, 'base64'));
    }
    await click('[data-start=normal]');
    await wait('!!document.querySelector(".keypad")');
    assert.ok(
      await evaluate(
        'document.querySelector(".keypad").getBoundingClientRect().bottom<=innerHeight+1 && document.documentElement.scrollHeight<=innerHeight+1',
      ),
      'Keypad overflow ' + w,
    );
    assert.ok(
      await evaluate(
        '[...document.querySelectorAll(".keypad button")].every(b=>b.getBoundingClientRect().height>=44)',
      ),
    );
    await click('#exit');
    await click('dialog button[value=ok]');
    await wait('!!document.querySelector("[data-start=normal]")');
    await route('statistieken', '#stats-content');
    await click('[data-tab="3"]');
    assert.ok(
      await evaluate(
        'document.documentElement.scrollWidth<=innerWidth && document.querySelectorAll(".heat button").length<=64',
      ),
    );
    await route('instellingen', '#settings-form');
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
    await route('overzicht', '[data-start=normal]');
    console.log('PASS responsive home, game, settings and heatmap ' + w + ' x ' + h);
  }
  await layout(390, 844);
  await route('instellingen', '#settings-form');
  // A short deterministic fixture exercises error correction and indexed history.
  const duration = 4;
  await evaluate(
    `(()=>{const f=document.querySelector('#settings-form');for(const k of ['sub','mul','div'])f.elements[k].checked=false;
    for(const key of ['adda0','adda1'])f.elements[key].value=100;for(const key of ['addb0','addb1'])f.elements[key].value=28;
    f.elements.duration.value=` +
      duration +
      `;f.elements.theme.value='dark';f.requestSubmit();})()`,
  );
  await wait('document.documentElement.dataset.theme==="dark"');
  await route('overzicht', '[data-start=normal]');
  await click('[data-start=normal]');
  await key('1', 'Digit1');
  await key('3', 'Digit3');
  await key('9', 'Digit9');
  assert.equal(await evaluate('document.querySelector("#feedback").textContent'), 'Corrigeer je antwoord');
  await key('Backspace');
  await key('Delete');
  await key('1', 'Numpad1');
  await key('2', 'Numpad2');
  await key('8', 'Numpad8');
  await click('[data-key="1"]');
  await click('[data-key="2"]');
  await click('[data-key="8"]');
  assert.equal(await evaluate('document.querySelector("#score").textContent'), '2');
  await send('Page.reload');
  await wait('document.querySelector("#score")?.textContent==="2"');
  await wait('!!document.querySelector(".result-hero")', duration * 1000 + 6000);
  let stored = await evaluate("import('./js/storage/database.js').then(m=>m.exportData())");
  assert.equal(stored.sessions.length, 1);
  assert.equal(stored.sessions[0].score, 2);
  assert.equal(stored.sessions[0].incorrectAttempts, 1);
  assert.equal(stored.attempts.length, 3);
  assert.equal(stored.attempts.at(-1).completed, false);
  console.log('PASS keyboard, touch buttons, interruption recovery, deadline, atomic session, results');
  await click('[data-start=adaptive]');
  await wait('document.querySelector("#problem")?.textContent==="100 + 28"');
  await key('1');
  await key('2');
  await key('8');
  await wait('!!document.querySelector(".result-hero")', duration * 1000 + 6000);
  stored = await evaluate("import('./js/storage/database.js').then(m=>m.exportData())");
  assert.equal(stored.sessions.length, 2);
  assert.equal(stored.sessions.find((s) => s.mode === 'adaptive').score, 1);
  await route('statistieken', '#stats-content');
  assert.ok(await evaluate('document.querySelectorAll(".series circle").length===2'));
  await click('[data-tab="1"]');
  await click('[data-question]');
  await wait('document.querySelectorAll(".detail-history tbody tr").length===5');
  await click('dialog button');
  await click('[data-tab="2"]');
  assert.equal(await evaluate('document.querySelectorAll(".op-grid article").length'), 4);
  await click('[data-tab="3"]');
  await click('.heat button');
  await wait('document.querySelector("dialog").open');
  await click('dialog button');
  console.log('PASS adaptive replay, combined history, statistics and heatmap selection');
  await send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  await open();
  assert.ok(await evaluate('!document.querySelector("[data-start=adaptive]").disabled'));
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');
  await click('[data-start=adaptive]');
  await wait('!!document.querySelector("#problem")');
  await key('1');
  await key('2');
  await key('8');
  assert.equal(await evaluate('document.querySelector("#score").textContent'), '1');
  await click('#exit');
  await click('dialog button[value=ok]');
  await wait('!!document.querySelector("[data-start=normal]")');
  console.log('PASS offline navigation, offline training, saved settings and history');
  await send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  const manifest = await send('Page.getAppManifest');
  assert.deepEqual(manifest.errors, []);
  assert.equal(JSON.parse(manifest.data).display, 'standalone');
  const install = await send('Page.getInstallabilityErrors');
  assert.deepEqual(install.installabilityErrors, []);
  await evaluate(
    "import('./js/storage/database.js').then(async db=>{const s=(await db.overview()).settings;s.duration=120;await db.saveSettings(s);})",
  );
  await open();
  await click('[data-start=normal]');
  testRelease = true;
  await evaluate('navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)');
  await wait('navigator.serviceWorker.ready.then(r=>!!r.waiting)');
  await key('1');
  await key('2');
  await key('8');
  assert.equal(await evaluate('document.querySelector("#score").textContent'), '1');
  await click('#exit');
  await click('dialog button[value=ok]');
  await wait('!!document.querySelector("[data-start=normal]")');
  // Closing the client releases it even when the browser's back/forward cache is enabled.
  const observer = await send('Target.createTarget', { url: new URL('/observer', url).href });
  const receiver = socket.onmessage;
  socket.close();
  await attach((await targets()).find((target) => target.id === observer.targetId));
  socket.onmessage = receiver;
  await send('Target.closeTarget', { targetId: initial.id });
  await send('Runtime.enable');
  await wait("caches.keys().then(keys=>keys.length===1 && keys[0].includes('release-test-'))");
  await open();
  assert.equal(
    await evaluate(
      "import('./js/storage/database.js').then(async db=>(await db.overview()).sessions.length)",
    ),
    2,
  );
  console.log('PASS installability, deferred update during play and preserved IndexedDB');
  if (process.env.REKENFLOW_FULL_RUN === '1') {
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await evaluate(
      "Promise.all([import('./js/storage/database.js'),import('./js/core/config.js')]).then(async ([db,c])=>{await db.clearHistory();await db.saveSettings(c.defaults());})",
    );
    await open();
    await click('[data-start=normal]');
    await wait('document.querySelector("#time")?.textContent==="02:00"');
    const answerCurrent = async () => {
      const expression = await evaluate('document.querySelector("#problem").textContent');
      const [a, op, b] = expression.split(' '),
        n = Number(a),
        m = Number(b);
      for (const digit of String({ '+': n + m, '−': n - m, '×': n * m, '÷': n / m }[op])) await key(digit);
      return expression;
    };
    for (let i = 0; i < 12; i++) await answerCurrent();
    await wait('!!document.querySelector(".result-hero")', 125000);
    const pool = await evaluate(
      "Promise.all([import('./js/storage/database.js'),import('./js/core/statistics.js'),import('./js/core/config.js')]).then(async ([db,s,c])=>{const v=await db.overview();return s.selection(v.stats,v.settings).map(c.formula);})",
    );
    assert.ok(pool.length >= 2);
    console.log('PASS default 120-second normal session, 12 correct completions and unfinished priority');
    await click('[data-start=adaptive]');
    const seen = [];
    for (let i = 0; i < pool.length * 2; i++) seen.push(await answerCurrent());
    for (const tour of [seen.slice(0, pool.length), seen.slice(pool.length)])
      assert.deepEqual([...tour].sort(), [...pool].sort());
    await wait('!!document.querySelector(".result-hero")', 125000);
    assert.equal(
      await evaluate(
        "import('./js/storage/database.js').then(async db=>(await db.overview()).sessions.length)",
      ),
      2,
    );
    console.log(
      'PASS default 120-second adaptive session, two complete frozen tours and persisted results',
    );
  }
  assert.deepEqual(failures, []);
  console.log('PASS no uncaught browser errors');
} finally {
  socket?.close();
  child.kill();
  if (child.exitCode === null) await Promise.race([once(child, 'exit'), pause(2000)]);
  server.closeAllConnections();
  server.close();
  if (resolve(profile).startsWith(resolve(tmpdir()) + sep + 'rekenflow-test-'))
    await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
}
