import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const extension = resolve(process.argv[2]);
const manifest = JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8'));
assert.equal(manifest.name, 'QoreX');
const browser = process.env.BROWSER_PATH ?? join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1243', 'chrome-win64', 'chrome.exe');
const profile = mkdtempSync(join(tmpdir(), 'qp-qorex-pipe-'));
const chrome = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore','ignore','inherit','pipe','pipe'], windowsHide:true });
const waiting = new Map();
let sequence = 0;
let remainder = '';
chrome.stdio[4].setEncoding('utf8').on('data', part => {
  const messages = (remainder + part).split('\0');
  remainder = messages.pop();
  for (const message of messages) { const reply = JSON.parse(message); waiting.get(reply.id)?.(reply); }
});
function call(method, params = {}, sessionId) {
  return new Promise((resolveCall, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`No browser response to ${method}`)); }, 30000);
    waiting.set(id, reply => { clearTimeout(timer); waiting.delete(id); if (reply.error) reject(new Error(`${method}: ${reply.error.message}`)); else resolveCall(reply.result); });
    chrome.stdio[3].write(JSON.stringify({id, method, params, sessionId}) + '\0');
  });
}
try {
  console.log('Browser:', (await call('Browser.getVersion')).product);
  const loaded = await call('Extensions.loadUnpacked', {path:extension});
  console.log('Loaded QoreX', manifest.version, loaded.id);
  const { targetId } = await call('Target.createTarget', {url:'about:blank'});
  const { sessionId } = await call('Target.attachToTarget', {targetId, flatten:true});
  const evaluate = async expression => (await call('Runtime.evaluate', {expression,returnByValue:true}, sessionId)).result.value;
  await call('Page.navigate', {url:new URL('/app', process.env.SMOKE_URL ?? 'http://127.0.0.1:3000').href}, sessionId);
  let detected;
  for (let attempt = 0; attempt < 80; attempt++) {
    detected = await evaluate(`({provider:typeof window.qorex?.native?.signAndBroadcast,status:document.querySelector('.provider-hint')?.textContent})`);
    if (detected.status === 'QoreX detected') break;
    await delay(200);
  }
  assert.deepEqual(detected,{provider:'function',status:'QoreX detected'});
  const before = new Set((await call('Target.getTargets')).targetInfos.map(target => `${target.targetId}:${target.url}`));
  await evaluate(`document.querySelector('.wallet-trigger button').click()`);
  let result;
  for (let attempt = 0; attempt < 30; attempt++) {
    result = await evaluate(`document.querySelector('dialog [role=alert]')?.textContent`);
    if (result) break;
    const targets = await call('Target.getTargets');
    if (targets.targetInfos.some(target => target.type === 'page' && target.url.startsWith('chrome-extension://'+loaded.id+'/') && !before.has(`${target.targetId}:${target.url}`))) { result='New extension page opened after Connect'; break; }
    await delay(200);
  }
  assert.ok(result, 'Discovery succeeded; no authorization response observed.');
  assert.doesNotMatch(result,/not found|not detected/i);
  console.log('Detected before connect. Authorization response from the clean profile:',result);
} finally { chrome.kill(); }
