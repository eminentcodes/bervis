import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { invoiceDigest, paymentTransfer, readShare } from '../src/protocol.ts';
import { chainReceipt } from '../test/fixtures/chain-receipt.mjs';
import { bech32 } from '@scure/base';

const baseUrl = process.env.SMOKE_URL ?? 'http://127.0.0.1:3000/';
const browser = process.env.BROWSER_PATH ?? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright', 'chromium-1243', 'chrome-win64', 'chrome.exe');
assert(existsSync(browser), 'Set BROWSER_PATH to a Chromium executable.');
const profile = mkdtempSync(join(tmpdir(), 'qp-invoice-browser-'));
const endpointFile = join(profile, 'DevToolsActivePort');
const child = spawn(browser, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
let socket;
let launchError;
child.on('error', error => { launchError = error; });

try {
  let port;
  for (let attempt = 0; attempt < 60 && !port; attempt++) {
    if (launchError) throw launchError;
    try {
      const candidate = readFileSync(endpointFile, 'utf8').split('\n')[0].trim();
      if (/^\d+$/.test(candidate)) port = candidate;
    } catch (error) {
      if (!['ENOENT', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
    }
    if (!port) await delay(250);
  }
  assert(port, 'Chromium did not publish its debugging port.');
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const waiting = new Map();
  let counter = 0;
  socket.onmessage = ({ data }) => {
    const reply = JSON.parse(data);
    const respond = waiting.get(reply.id);
    if (respond) { waiting.delete(reply.id); respond(reply); }
  };
  function command(method, params = {}) {
    return new Promise(resolve => {
      const id = ++counter;
      waiting.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function run(expression) {
    const reply = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description ?? 'Browser evaluation failed.');
    return reply.result?.result?.value;
  }
  async function wait(expression) {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (await run(expression)) return;
      await delay(200);
    }
    throw new Error(`Timed out: ${expression}. Page: ${await run('(document.querySelector("dialog[open]") ?? document.body)?.innerText?.slice(0, 1100)')}`);
  }
  const click = label => run(`(()=>{const parent=document.querySelector('dialog[open]')??document;const button=[...parent.querySelectorAll('button')].find(item=>item.textContent.trim()===${JSON.stringify(label)});if(!button||button.disabled)throw Error('Button unavailable: '+${JSON.stringify(label)});button.click();return true})()`);
  const closeDialog = () => run(`document.querySelector('dialog .icon-button').click()`);
  const navigate = async url => {
    const response = await command('Page.navigate', { url });
    assert(!response.result?.errorText, response.result?.errorText);
  };
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 940, deviceScaleFactor: 1, mobile: false });
  async function checkBrand(title) {
    await wait(`document.title === ${JSON.stringify(title)}`);
    await wait(`Array.from(document.querySelectorAll('.wordmark')).some(link => link.getBoundingClientRect().width > 0 && link.textContent === 'Bervis' && link.getAttribute('aria-label') === 'Bervis home' && link.pathname === '/' && link.querySelector('img')?.naturalWidth > 0)`);
    const icon = await run(`document.querySelector('link[rel=icon][type="image/svg+xml"]')?.href`);
    assert(icon, 'Bervis SVG favicon is declared');
    const response = await fetch(icon);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /image\/svg\+xml/);
    const logo = await run(`document.querySelector('.wordmark img').currentSrc`);
    assert.equal(await response.text(), await (await fetch(logo)).text(), 'The rendered logo and declared favicon share one mark');
  }
  async function capture(name) {
    await run(`document.fonts.ready.then(()=>true)`);
    const image = await command('Page.captureScreenshot', { format: 'png' });
    const path = join(profile, `${name}.png`);
    writeFileSync(path, Buffer.from(image.result.data, 'base64'));
    console.log(path);
  }
  if (process.env.QP_CAPTURE_ONLY) {
    await navigate(new URL('/app', baseUrl).href);
    await wait(`!!document.querySelector('h1') && document.readyState==='complete'`);
    await capture('workspace-before');
  } else {
  await navigate(new URL('/icon.svg', baseUrl).href);
  await wait(`document.documentElement.tagName === 'svg' && !!document.querySelector('.stub')`);
  const palettes = [];
  for (const theme of ['light', 'dark']) {
    await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await wait(`matchMedia('(prefers-color-scheme: ${theme})').matches`);
    palettes.push(await run(`Array.from(document.querySelectorAll('path'), path => getComputedStyle(path).fill)`));
  }
  assert.notDeepEqual(palettes[0], palettes[1], 'Favicon adapts to the browser theme');
  await command('Emulation.setEmulatedMedia', { features: [] });
  await navigate(baseUrl);
  await wait(`document.querySelector('h1')?.textContent==='Get paid for your work.'`);
  await wait(`document.readyState==='complete' && Object.keys(document.querySelector('.role-picker button')??{}).some(key=>key.startsWith('__reactProps'))`);
  await checkBrand('Bervis — Get paid for your work');
  assert.equal(await run(`document.querySelector('.hero h1').getAttribute('aria-label')`),'Get paid for your work.');
  assert.deepEqual(await run(`Array.from(document.querySelectorAll('.hero .payment-diagram li'), item => item.textContent)`), ['Send an invoice link','Client pays in QoreX','Verify the receipt']);
  const letters = await run(`Array.from(document.querySelectorAll('.type-letter'), element => [getComputedStyle(element).animationName, parseFloat(getComputedStyle(element).animationDelay)])`);
  assert(letters.length > 15 && letters[0][0] === 'letter-in' && letters.at(-1)[1] > letters[0][1]);
  assert.equal(await run(`document.querySelector('.guide-button').getAttribute('href')`),'/docs#invoice');
  assert.equal(await run(`document.querySelectorAll('#faq details').length`),8);
  const scrollScene = async fraction => {
    await run(`(() => { const rect = document.querySelector('.signing-layout').getBoundingClientRect(); window.scrollBy(0,rect.top + rect.height * ${fraction} - innerHeight * .6); })()`);
    await run(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
    return run(`getComputedStyle(document.querySelector('.signature-cool')).transform`);
  };
  const early = await scrollScene(.05);
  const late = await scrollScene(.8);
  assert.notEqual(early,late,'Signature geometry follows scrolling');
  assert.equal(await scrollScene(.05),early,'Scrolling back restores the drawing');
  await run(`document.querySelector('#receipts header').scrollIntoView()`);
  await wait(`!!document.querySelector('#receipts header[data-entered]')`);
  assert.equal(await run(`getComputedStyle(document.querySelector('#receipts header')).animationName`),'section-in');
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await run(`getComputedStyle(document.querySelector('.hero h1')).animationName`),'none');
  assert.equal(await run(`getComputedStyle(document.querySelector('#receipts header')).animationName`),'none');
  assert.equal(await run(`getComputedStyle(document.querySelector('.type-letter')).animationName`),'none');
  assert.equal(await run(`getComputedStyle(document.querySelector('.signature-warm')).transform`),'none');
  assert.equal(await run(`getComputedStyle(document.querySelector('.payment-diagram li'),'::before').animationName`),'none');
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await click('Client');
  await wait(`document.querySelector('.handoff-copy h3')?.textContent==='Pay the invoice directly.'`);
  assert.equal(await run(`document.querySelector('.guide-button').getAttribute('href')`),'/docs#settle');
  assert.equal(await run(`document.querySelector('#file-check')`),null);
  await run(`document.querySelector('#faq summary').click()`);
  assert(await run(`!!document.querySelector('#faq details[open]')`));
  await run(`document.fonts.ready.then(()=>true)`);
  await run('window.scrollTo(0,0)');
  const screenshot = await command('Page.captureScreenshot', { format: 'png' });
  const screenshotFile = join(profile, 'landing.png');
  writeFileSync(screenshotFile, Buffer.from(screenshot.result.data, 'base64'));
  console.log('Landing screenshot:', screenshotFile);
  await navigate(new URL('/docs', baseUrl).href);
  await wait(`document.querySelector('h1')?.textContent==='Documentation'`);
  await checkBrand('Documentation | Bervis');
  assert(await run(`[...document.querySelectorAll('.doc-index a')].every(link=>document.getElementById(link.hash.slice(1)))`));
  await navigate(new URL('/app', baseUrl).href);
  await wait(`document.body?.innerText.includes('No invoices yet')`);
  await checkBrand('Invoices | Bervis');
  assert(!/workspace/i.test(await run(`document.title + ' ' + document.body.innerText`)));
  await capture('workspace');
  await click('Connect QoreX');
  await wait(`!!document.querySelector('dialog[open]')`);
  await wait(`document.querySelector('.wallet-choice small')?.textContent==='QoreX not detected'`);
  await capture('connect-wallet');
  await click('Check again');
  await wait(`document.querySelector('.wallet-choice small')?.textContent==='QoreX not detected'`);
  await closeDialog();
  await click('Open invoice link');
  await wait(`!!document.querySelector('dialog textarea')`);
  await run(`(()=>{const field=document.querySelector('dialog textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'invalid');field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await click('Open invoice');
  await wait(`!!document.querySelector('dialog [role=alert]')`);
  await closeDialog();
  await click('New invoice');
  await wait(`!!document.querySelector('dialog[open]')`);
  const addresses = [1, 2, 3].map(value => bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(value))));
  assert.equal(await run(`!!document.querySelector('input[name=treasury]')`),false);
  assert.equal(await run(`!!document.querySelector('input[name=reviewer]')`),false);
  assert.equal(await run(`!!document.querySelector('input[name=requireReview]')`),false);
  await run(`(()=>{const form=document.querySelector('dialog form');const values=${JSON.stringify({ title: 'Smoke test deliverable', amount: '0.0123', payee: addresses[0] })};for(const [key,value] of Object.entries(values))form.elements[key].value=value;const file=new DataTransfer();file.items.add(new File(['approved work'],'notes.txt'));form.elements.file.files=file.files;form.requestSubmit();return true})()`);
  await wait(`document.querySelector('.paper h2')?.textContent==='Smoke test deliverable'`);
  assert(await run(`document.querySelector('.status').textContent==='Awaiting payment'`));
  await capture('invoice-details');
  await click('Add transaction ID');
  await wait(`!!document.querySelector('dialog[open] input[name=payment]')`);
  await click('Check Diana');
  await wait(`!!document.querySelector('dialog [role=alert]')`);
  if (process.env.SMOKE_UNRELATED_TX) {
    assert.match(process.env.SMOKE_UNRELATED_TX, /^[0-9a-f]{64}$/i);
    await run(`document.querySelector('dialog input[name=payment]').value=${JSON.stringify(process.env.SMOKE_UNRELATED_TX)}`);
    await click('Check Diana');
    await wait(`document.querySelector('dialog [role=alert]')?.textContent && !document.querySelector('dialog [role=alert]').textContent.includes('Enter a payment')`);
    const rejection = await run(`document.querySelector('dialog [role=alert]').textContent`);
    assert.match(rejection,/does not match/,`Live proof recovery returned: ${rejection}`);
  }
  await closeDialog();
  const checkFile = content => run(`(()=>{const input=document.querySelector('.file-check input');const files=new DataTransfer();files.items.add(new File([${JSON.stringify(content)}],'notes.txt'));input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await checkFile('wrong file');
  await wait(`document.body.innerText.includes('File does not match')`);
  assert(await run(`[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Connect to pay' && !button.disabled)`));
  await checkFile('approved work');
  await wait(`document.body.innerText.includes('File matches')`);
  await click('Share invoice');
  const link = await run(`document.querySelector('dialog textarea')?.value`);
  assert(link?.includes('#invoice='));
  await closeDialog();
  await click('New revision');
  await wait(`!!document.querySelector('dialog[open] input[name=title]')`);
  await run(`document.querySelector('input[name=amount]').value='0.015'`);
  await click('Create revision');
  await wait(`document.querySelector('.paper .kicker')?.textContent.includes('REVISION 02')`);
  await run(`document.querySelector('.revision-diff summary').click()`);
  await wait(`document.querySelector('.diff-list')?.innerText.includes('0.015 QOR')`);
  await click('All invoices');
  await wait(`document.querySelectorAll('.ledger-row').length===2`);
  await click('With receipts');
  await wait(`document.querySelector('.ledger-empty h2')?.textContent==='No matching invoices'`);
  await click('Clear filters');
  await wait(`document.querySelectorAll('.ledger-row').length===2`);
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert(await run('document.documentElement.scrollWidth <= window.innerWidth'), 'Mobile horizontal overflow');
  await checkBrand('Invoices | Bervis');
  await capture('mobile-invoices');
  await click('New invoice');
  await wait(`!!document.querySelector('dialog form')`);
  await run(`(()=>{const form=document.querySelector('dialog form');const values=${JSON.stringify({ title:'Client logo', amount:'3', payee:addresses[0] })};for(const [key,value] of Object.entries(values))form.elements[key].value=value;form.requestSubmit()})()`);
  await wait(`document.querySelector('.paper h2')?.textContent==='Client logo'`);
  assert(await run(`!document.querySelector('.file-check') && document.querySelector('.status').textContent==='Awaiting payment'`));
  await click('Connect to pay');
  await wait(`!!document.querySelector('dialog.dialog-connect[open]')`);
  await closeDialog();
  await click('Add transaction ID');
  await wait(`!!document.querySelector('input[name=payment]')`);
  assert.equal(await run(`!!document.querySelector('input[name=approval]')`),false);
  await closeDialog();
  await run(`document.querySelector('.rail-item[href*=awaiting]').click()`);
  await wait(`document.querySelector('h1')?.textContent==='Awaiting payment' && document.querySelectorAll('.ledger-row').length===3`);
  await run(`document.querySelector('.rail-item[href*=receipts]').click()`);
  await wait(`document.querySelector('h1')?.textContent==='Receipts' && document.querySelectorAll('.ledger-row').length===0`);
  await run(`history.back()`);
  await wait(`document.querySelector('h1')?.textContent==='Awaiting payment'`);
  await run('localStorage.clear()');
  await navigate(link);
  await wait(`document.querySelector('.paper .kicker')?.textContent.includes('REVISION 01')`);
  const { invoice } = readShare(link);
  assert.equal(invoice.mode, 'open');
  assert.equal(invoice.treasury, undefined);
  const hash = 'AB'.repeat(32);
  const sample = chainReceipt(hash,paymentTransfer(invoice,await invoiceDigest(invoice),addresses[2]),'401');
  sample.tx_response.timestamp = '2026-11-28T10:00:00Z';
  await run(`(() => { const original = window.fetch; window.fetch = (url, options) => {
    if (url !== '/api/tx/${hash}') return original(url, options);
    return new Promise(resolve => { window.releaseReceipt = () => { window.fetch = original; resolve(Response.json(${JSON.stringify(sample)})); }; });
  }; })()`);
  await run(`(() => {
    window.testWalletRequests=[];
    window.qorex={native:{enable:async()=>{},getKey:async()=>({bech32Address:${JSON.stringify(addresses[2])}}),signDirect:()=>{throw Error('Not a hybrid request')},signAndBroadcast:async request=>{window.testWalletRequests.push(request);return {code:0,txHash:'${hash}'};}}};
    window.dispatchEvent(new Event('focus'));
  })()`);
  await wait(`document.querySelector('.provider-hint')?.textContent==='QoreX detected'`);
  await click('Connect QoreX');
  await wait(`document.querySelector('.account-line code')?.textContent===${JSON.stringify(addresses[2])}`);
  await closeDialog();
  await click('Pay in QoreX');
  await wait(`document.querySelector('dialog[open]')?.innerText.includes(${JSON.stringify(addresses[2])})`);
  await click('Continue to QoreX');
  await wait(`window.testWalletRequests.length===1`);
  assert.equal(await run(`window.testWalletRequests[0].memo`),sample.tx.body.memo);
  await wait(`document.querySelector('.transaction-id code')?.textContent===${JSON.stringify(hash)} && !!window.releaseReceipt`);
  assert(await run(`document.querySelector('.status').textContent.includes('checking Diana') && !document.querySelector('.verified-evidence') && !document.querySelector('.step-action')`));
  await run(`window.releaseReceipt()`);
  await wait(`document.querySelector('.status')?.textContent==='Paid'`);
  const proofText = await run(`document.querySelector('.verified-evidence').textContent`);
  for (const term of [invoice.payee,addresses[2],'401',sample.tx_response.timestamp,'0.0123 test QOR','ML-DSA-87']) assert(proofText.includes(term));
  assert(await run(`document.documentElement.scrollWidth <= window.innerWidth`),'Mobile receipt overflow');
  await capture('verified-receipt-test-fixture');
  for (const route of ['/', '/deploy', '/docs']) {
    await navigate(new URL(route, baseUrl).href);
    await wait(`document.readyState==='complete' && !!document.querySelector('.site-header')`);
    await checkBrand(({ '/': 'Bervis — Get paid for your work', '/deploy': 'Diana deployment | Bervis', '/docs': 'Documentation | Bervis' })[route]);
    assert(await run('document.documentElement.scrollWidth <= window.innerWidth'), `Mobile overflow at ${route}`);
    assert(!/workspace/i.test(await run(`document.title + ' ' + document.body.innerText`)));
    if (route === '/') {
      assert(await run(`Array.from(document.querySelectorAll('.payment-diagram li span')).every(label => { const rect = label.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth && rect.height > 0; })`), 'Mobile hero captions fit the viewport');
      await capture('mobile-payment-flow');
      assert.notEqual(await scrollScene(.05),await scrollScene(.4),'Mobile signature drawing follows scroll');
      await run(`document.querySelector('.guide-button').scrollIntoView({block:'center'})`);
      await capture('mobile-invoice-guide');
    }
  }
  await run(`document.querySelector('.menu-toggle').click()`);
  await wait(`document.querySelector('.menu-toggle')?.getAttribute('aria-expanded')==='true'`);
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait(`document.querySelector('.menu-toggle').getAttribute('aria-expanded')==='false' && document.activeElement.matches('.menu-toggle')`);
  await run(`document.querySelector('.menu-toggle').click();document.querySelector('#site-nav a[href*=faq]').click()`);
  await wait(`location.pathname==='/' && location.hash==='#faq' && document.querySelector('.menu-toggle').getAttribute('aria-expanded')==='false'`);
  console.log('Browser checks passed: landing, docs, mobile navigation, wallet detection, draft creation, revisions, file checks, share import, proof recovery and a test-only pending-to-verified receipt. Checkout used an isolated test wallet. No funds were sent.');
  }
} finally {
  socket?.close();
  child.kill();
}
