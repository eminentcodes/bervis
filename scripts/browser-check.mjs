import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { invoiceDigest, issuerTransfer, paymentTransfer, readShare, shareUrl } from '../src/protocol.ts';
import { chainReceipt } from '../test/fixtures/chain-receipt.mjs';
import { checkContractBrowser } from './contract-browser-check.mjs';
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
  await command('Page.enable');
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
  if (process.env.SMOKE_SHARE_PATH) {
    assert.match(process.env.SMOKE_SHARE_PATH, /^\/i\/[A-Za-z0-9_-]{22}$/);
    await navigate(new URL(process.env.SMOKE_SHARE_PATH, baseUrl).href);
    await wait(`document.querySelector('.certificate-status')?.textContent.includes('Both signatures verified')`);
    assert.equal(await run(`location.pathname`),process.env.SMOKE_SHARE_PATH);
    assert.equal(await run(`typeof window.qorex`),'undefined');
    assert.equal(await run(`document.querySelectorAll('.certificate-sheet dl a').length`),2);
    console.log('Confirmed both Diana transactions from a short receipt link without a wallet.');
  }
  await navigate(new URL('/icon.svg', baseUrl).href);
  await wait(`document.documentElement?.tagName === 'svg' && !!document.querySelector('.stub')`);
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
  await wait(`document.querySelector('dialog[open] .connect-help')?.textContent.includes('Allow QoreX on this site')`);
  await closeDialog();
  await click('Check a link');
  const pasteLink = value => run(`(() => {
    const data = new DataTransfer(); data.setData('text/plain', ${JSON.stringify(value)});
    document.querySelector('.lookup-address input').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  })()`);
  await wait(`document.querySelector('.link-lookup h2')?.textContent==='Find an invoice or receipt'`);
  await pasteLink('invalid');
  await wait(`document.querySelector('.link-lookup[data-state=missing] h2')?.textContent==='Link not found'`);
  await run(`(() => { const original=window.fetch; window.fetch=(url,options)=>String(url).startsWith('/api/share?token=') ? new Promise(resolve=>{window.finishLookup=status=>resolve(new Response(null,{status}));}) : original(url,options); })()`);
  await pasteLink(new URL('/i/'+ 'x'.repeat(22),baseUrl).href);
  await wait(`window.finishLookup && document.querySelector('.link-lookup[data-state=checking] h2')?.textContent==='Checking your link…'`);
  await run(`window.finishLookup(503)`);
  await wait(`!!document.querySelector('.link-lookup[data-state=unavailable] [role=alert]')`);
  await click('Try again');
  await wait(`!!document.querySelector('.link-lookup[data-state=checking]')`);
  await run(`window.finishLookup(404)`);
  await wait(`document.querySelector('.link-lookup[data-state=missing] h2')?.textContent==='Link not found'`);
  await capture('link-not-found');
  await click('Back');
  const addresses = [1, 2, 3].map(value => bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(value))));
  const openOldDraft=async (id,title,amount,deliverable='',fileHash='')=>{
    const link=shareUrl({invoice:{id:id.repeat(16),title,amount,payee:addresses[0],deliverable,fileHash,mode:'signed',revision:1}},new URL('/app',baseUrl).href);
    await run(`location.hash=${JSON.stringify(new URL(link).hash)}`);
    await wait(`document.querySelector('.composer-form input[name=title]')?.value===${JSON.stringify(title)}`);
  };
  await navigate(new URL('/app?panel=new',baseUrl).href);
  await wait(`location.pathname==='/app' && document.querySelector('.tool-page h1')?.textContent==='New invoice'`);
  await click('Back');

  assert.equal(await run(`!!document.querySelector('input[name=treasury]')`),false);
  assert.equal(await run(`!!document.querySelector('input[name=reviewer]')`),false);
  assert.equal(await run(`!!document.querySelector('input[name=requireReview]')`),false);
  await run(`(() => {
    window.testIssuerRequests=[];
    window.qorex={native:{enable:async()=>{},getKey:async()=>({bech32Address:${JSON.stringify(addresses[0])}}),signDirect:()=>{throw Error('Not a hybrid request')},signAndBroadcast:request=>{window.testIssuerRequests.push(request);return new Promise((resolve,reject)=>{window.finishIssuer=txHash=>resolve({code:0,txHash});window.rejectIssuer=()=>reject(new Error('Signature declined'));});}}};
    window.dispatchEvent(new Event('focus'));
  })()`);
  await wait(`document.querySelector('.provider-hint')?.textContent==='QoreX detected'`);
  await click('Connect QoreX');
  await wait(`document.querySelector('dialog[open] .account-line code')?.textContent===${JSON.stringify(addresses[0])}`);
  await closeDialog();
  await click('New invoice');
  await wait(`location.pathname==='/app' && document.querySelector('input[name=payee]')?.value===${JSON.stringify(addresses[0])}`);
  assert(await run(`document.querySelector('input[name=payee]').readOnly && document.querySelector('.wallet-trigger button').textContent.startsWith('qor1')`));
  await run(`(()=>{const form=document.querySelector('.tool-page form');const values=${JSON.stringify({ title: 'Smoke test deliverable', amount: '0.0123' })};for(const [key,value] of Object.entries(values))form.elements[key].value=value;const file=new DataTransfer();file.items.add(new File(['approved work'],'notes.txt'));form.elements.file.files=file.files;form.elements.title.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await wait(`document.querySelector('.invoice-preview h2')?.textContent==='Smoke test deliverable'`);
  await capture('invoice-composer');
  await click('Create invoice');
  await wait(`window.testIssuerRequests.length===1 && document.querySelector('.composer-form fieldset').disabled`);
  await run(`document.querySelector('.composer-form').requestSubmit()`);
  assert.equal(await run(`window.testIssuerRequests.length`),1);
  assert.equal(await run(`window.testIssuerRequests[0].chainId`),'qorechain-diana');
  const issuerHash = 'CD'.repeat(32);
  const draft = await run("JSON.parse(localStorage.getItem('qp-invoice-workspace-v2'))[0].invoice");
  const terms = issuerTransfer(draft, await invoiceDigest(draft));
  const issuerSample = chainReceipt(issuerHash,terms,'400');
  const fixtureRead = (id,data) => `(() => {const previous=window.fetch;window.fetch=(url,opts)=>url===${JSON.stringify('/api/tx/'+id)}?Promise.resolve(Response.json(${JSON.stringify(data)})):previous(url,opts);})()`;
  const issuerRead = fixtureRead(issuerHash,issuerSample);
  await command('Page.addScriptToEvaluateOnNewDocument',{source:issuerRead});
  await run(issuerRead);
  await run(`window.finishIssuer('${issuerHash}')`);
  await wait("document.querySelector('.status').textContent==='Awaiting payment'");
  assert.equal(await run('window.testIssuerRequests[0].memo'),terms.memo);
  await capture('invoice-details');
  await click('Add transaction ID');
  await wait(`!!document.querySelector('.tool-page input[name=payment]')`);
  await click('Check Diana');
  await wait(`!!document.querySelector('.tool-page [role=alert]')`);
  if (process.env.SMOKE_UNRELATED_TX) {
    assert.match(process.env.SMOKE_UNRELATED_TX, /^[0-9a-f]{64}$/i);
    await run(`document.querySelector('.tool-page input[name=payment]').value=${JSON.stringify(process.env.SMOKE_UNRELATED_TX)}`);
    await click('Check Diana');
    await wait(`document.querySelector('.tool-page [role=alert]')?.textContent && !document.querySelector('.tool-page [role=alert]').textContent.includes('Enter a payment')`);
    const rejection = await run(`document.querySelector('.tool-page [role=alert]').textContent`);
    assert.match(rejection,/does not match/,`Live proof recovery returned: ${rejection}`);
  }
  await click('Back');
  const checkFile = content => run(`(()=>{const input=document.querySelector('input[aria-label="Check deliverable"]');const files=new DataTransfer();files.items.add(new File([${JSON.stringify(content)}],'notes.txt'));input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await checkFile('wrong file');
  await wait(`document.body.innerText.includes('File does not match')`);
  assert(await run(`new URL(document.querySelector('.step-action').href).searchParams.has('checkout')`));
  await checkFile('approved work');
  await wait(`document.body.innerText.includes('File matches')`);
  await click('Share invoice');
  await wait(`document.querySelector('.tool-page')?.textContent.includes('Create short link')`);
  assert(!await run(`document.querySelector('.tool-page')?.textContent.includes('Portable link')`));
  const testShortPath = '/i/abcdefghijk123456789AB';
  await run(`(() => {const previous=window.fetch; window.fetch=(url,opts)=>url==='/api/share' && opts?.method==='POST'?Promise.resolve(Response.json({path:${JSON.stringify(testShortPath)}})):previous(url,opts); window.restoreShareFetch=()=>{window.fetch=previous;};})()`);
  await click('Create short link');
  await wait(`document.querySelector('.tool-page input[readonly]')?.value===${JSON.stringify(new URL(testShortPath,baseUrl).href)}`);
  assert.equal(await run(`document.querySelectorAll('.tool-page input[readonly]').length`),1);
  await run(`window.restoreShareFetch(); localStorage.removeItem(${JSON.stringify(`bervis:shared:${issuerHash}`)});`);
  const link = shareUrl({invoice: draft, issuance: issuerHash},new URL('/app',baseUrl).href);
  await click('Back');
  await click('New revision');
  await wait(`!!document.querySelector('.tool-page input[name=title]')`);
  await run(`document.querySelector('input[name=amount]').value='0.015'`);
  await click('Create revision');
  await wait(`window.testIssuerRequests.length===2`);
  const revised=await run("JSON.parse(localStorage.getItem('qp-invoice-workspace-v2'))[0].invoice");
  const revisionHash='EF'.repeat(32);
  const revisionTerms=issuerTransfer(revised,await invoiceDigest(revised));
  assert.notEqual(revisionTerms.memo,terms.memo);
  assert.equal(await run('window.testIssuerRequests[1].memo'),revisionTerms.memo);
  await run(fixtureRead(revisionHash,chainReceipt(revisionHash,revisionTerms,'402')));
  await run(`window.finishIssuer('${revisionHash}')`);
  await wait(`document.querySelector('.paper .kicker')?.textContent.includes('REVISION 02')`);
  await run(`document.querySelector('.revision-diff summary').click()`);
  await wait(`document.querySelector('.diff-list')?.innerText.includes('0.015 QOR')`);
  await click('All invoices');
  await wait(`document.querySelectorAll('.ledger-row').length===1`);
  await run(`document.querySelector('.ledger-row').click()`);
  await wait(`document.querySelector('.revision-picker select')?.selectedOptions[0].textContent.includes('Latest')`);
  await run(`const picker=document.querySelector('.revision-picker select');picker.selectedIndex=1;picker.dispatchEvent(new Event('change',{bubbles:true}))`);
  await wait(`document.querySelector('.paper .kicker')?.textContent.includes('REVISION 01')`);
  await click('All invoices');
  await click('Payment attached');
  await wait(`document.querySelector('.ledger-empty h2')?.textContent==='No matching invoices'`);
  await click('Clear filters');
  await wait(`document.querySelectorAll('.ledger-row').length===1`);
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert(await run('document.documentElement.scrollWidth <= window.innerWidth'), 'Mobile horizontal overflow');
  await checkBrand('Invoices | Bervis');
  await capture('mobile-invoices');
  await openOldDraft('b2','Client logo','3000000');
  await run(`(()=>{const form=document.querySelector('.tool-page form');const values=${JSON.stringify({ title:'Client logo', amount:'3', payee:addresses[0] })};for(const [key,value] of Object.entries(values))form.elements[key].value=value;form.requestSubmit()})()`);
  await wait(`window.testIssuerRequests.length===3`);
  await run(`window.rejectIssuer()`);
  await wait(`document.title==='Edit draft | Bervis' && document.querySelector('.banner.notice')?.textContent.includes('Draft saved')`);
  assert.equal(await run(`document.querySelector('.composer-form input[name=title]').value`),'Client logo');
  assert(!await run(`!!document.querySelector('.paper-actions') || /Issuer signature|Sign invoice terms|Recover signed terms/i.test(document.body.innerText)`));
  assert(!await run(`document.querySelector('.draft-help').open`));
  await capture('mobile-saved-draft');
  await run(`document.querySelector('.draft-help summary').click()`);
  await click('Use a transaction ID');
  await wait(`!!document.querySelector('input[name=payment]')`);
  await run(`document.querySelector('input[name=payment]').value=${JSON.stringify(issuerHash)}`);
  await click('Check Diana');
  await wait(`!!document.querySelector('.tool-page [role=alert]')`);
  assert.equal(await run('window.testIssuerRequests.length'),3);
  await click('Back');
  await run(`document.querySelector('.rail-item[href*=overview]').click()`);
  await wait(`document.title==='Overview | Bervis' && document.querySelector('.folio-count')?.textContent==='2'`);
  assert.equal(await run(`document.querySelector('.task-row b').textContent`),'1');
  assert(await run('document.documentElement.scrollWidth <= innerWidth'), 'Mobile overview fits');
  await capture('mobile-overview');
  await run(`document.querySelector('.task-row').click()`);
  await wait(`location.search.includes('status=draft') && document.querySelectorAll('.ledger-row').length===1`);
  await run(`document.querySelector('.rail-item[href*=payments]').click()`);
  await wait(`document.title==='Payments | Bervis' && document.querySelector('.ledger-empty h2')?.textContent==='No payments recorded'`);
  await run(`history.back()`);
  await wait(`document.querySelector('.list-tabs [aria-pressed=true]')?.textContent==='Drafts'`);
  await run(`history.forward()`);
  await wait(`document.querySelector('h1')?.textContent==='Payments'`);
  await run(`document.querySelector('.rail-item[href="/app"]').click()`);
  await wait(`document.querySelectorAll('.ledger-row').length===2`);
  await run(`[...document.querySelectorAll('.ledger-row')].find(item=>item.textContent.includes('Client logo')).click()`);
  await wait(`Number(document.querySelector('.composer-form input[name=amount]')?.value)===3`);
  assert.equal(await run('window.testIssuerRequests.length'),3,'Opening a draft never opens the wallet');
  await click('Create invoice');
  await wait(`window.testIssuerRequests.length===4`);
  assert.equal(await run('window.testIssuerRequests[3].memo===window.testIssuerRequests[2].memo'),true,'An unchanged draft signs exactly the saved revision');
  await run(`window.rejectIssuer()`);
  await wait(`document.querySelector('.banner.notice')?.textContent.includes('Draft saved')`);
  await run(`document.querySelector('.composer-form input[name=amount]').value='4'`);
  await click('Create invoice');
  await wait(`window.testIssuerRequests.length===5`);
  const edited=await run("JSON.parse(localStorage.getItem('qp-invoice-workspace-v2')).find(item=>item.invoice.title==='Client logo' && item.invoice.revision===2).invoice");
  assert.equal(edited.amount,'4000000');
  const editedHash='A9'.repeat(32);
  const editedTerms=issuerTransfer(edited,await invoiceDigest(edited));
  assert.equal(await run('window.testIssuerRequests[4].memo'),editedTerms.memo);
  await run(fixtureRead(editedHash,chainReceipt(editedHash,editedTerms,'403')));
  await run(`window.finishIssuer('${editedHash}')`);
  await wait(`document.querySelector('.status')?.textContent==='Awaiting payment' && !document.querySelector('.composer-form')`);
  assert(!await run(`/Issuer signature|Sign invoice terms|Recover signed terms/i.test(document.body.innerText)`));
  await run('localStorage.clear()');
  const overviewUrl = new URL('/app?view=overview', baseUrl).href;
  const shareFixture = `(() => {const previous=window.fetch; window.fetch=(url,opts)=> {
    if (url===${JSON.stringify(`/api/share?token=${testShortPath.slice(3)}`)}) return Promise.resolve(Response.json(window.testSharedRecord));
    if (url==='/api/share' && opts?.method==='POST') return Promise.resolve(Response.json({path:${JSON.stringify(testShortPath)}}));
    return previous(url,opts);
  }; window.testSharedRecord=${JSON.stringify({ issuance: issuerHash, payment: null, record: readShare(link) })}; })()`;
  await command('Page.addScriptToEvaluateOnNewDocument', {source: shareFixture});
  await navigate(overviewUrl);
  await wait(`document.querySelector('.link-lookup[data-compact] h2')?.textContent==='Pay an invoice'`);
  assert(await run(`document.documentElement.scrollWidth <= window.innerWidth`),'Overview paste bar fits mobile');
  await capture('overview-pay-a-link');
  await run(`window.overviewStillMounted=true`);
  await pasteLink(new URL(testShortPath,baseUrl).href);
  const checkoutIsReady = `location.pathname==='/app' && document.querySelector('.checkout-proof')?.textContent.includes('verified') && !!document.querySelector('.workspace-rail') && !document.querySelector('.site-header')`;
  await wait(checkoutIsReady);
  assert.equal(await run('window.overviewStillMounted'),true,'Pasting a short link does not reload the app');
  await command('Page.reload');
  await wait(`${checkoutIsReady} && !window.overviewStillMounted`);
  await click('Back to overview');
  await wait(`location.href===${JSON.stringify(overviewUrl)} && !!document.querySelector('.link-lookup[data-compact]')`);
  await navigate(new URL('/app?panel=import', baseUrl).href);
  await wait(`!!document.querySelector('.lookup-address input')`);
  await pasteLink(link);
  await wait(checkoutIsReady);
  const { invoice } = readShare(link);
  assert.equal(invoice.mode, 'signed');
  assert.equal(invoice.treasury, undefined);
  const hash = 'AB'.repeat(32);
  const sample = chainReceipt(hash,paymentTransfer(invoice,await invoiceDigest(invoice),addresses[2],issuerHash),'401');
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
  await wait(`!!document.querySelector('dialog[open] .account-line')`);
  await closeDialog();
  await wait(`document.querySelector('.checkout-payment code')?.textContent===${JSON.stringify(addresses[2])}`);
  await checkFile('wrong file');
  await wait(`document.querySelector('.checkout-actions button.primary')?.disabled`);
  await checkFile('approved work');
  await wait(`document.querySelector('.checkout-actions button.primary')?.disabled===false`);
  await click('Pay in QoreX');
  await wait(`window.testWalletRequests.length===1`);
  assert.equal(await run(`window.testWalletRequests[0].memo`),sample.tx.body.memo);
  await wait(`document.querySelector('.checkout-payment code')?.textContent===${JSON.stringify(hash)} && !!window.releaseReceipt`);
  assert(await run(`document.querySelector('.checkout-payment-head').textContent.includes('Checking Diana') && !document.querySelector('dialog[open]') && !document.querySelector('.checkout-payment .button.primary')`));
  await run(`window.releaseReceipt()`);
  await wait(`document.querySelector('.checkout-payment-head [role=status]')?.textContent==='Payment verified'`);
  assert(await run(`document.documentElement.scrollWidth <= window.innerWidth`),'Mobile checkout overflow');
  await capture('verified-checkout-test-fixture');
  const paidRecord = { ...readShare(link), payment: hash };
  const certificate = shareUrl(paidRecord, new URL('/receipt',baseUrl).href);
  await command('Page.addScriptToEvaluateOnNewDocument',{source:fixtureRead(hash,sample)});
  await run(fixtureRead(hash,sample));
  await click('View payment receipt');
  await wait(`!!document.querySelector('.app-receipt .receipt-stamp') && !document.querySelector('.site-header')`);
  await click('Back to checkout');
  await wait(`document.querySelector('.checkout-payment-head [role=status]')?.textContent==='Payment verified'`);
  await navigate(overviewUrl);
  await wait(`!!document.querySelector('.link-lookup[data-compact]')`);
  await run(`window.testSharedRecord=${JSON.stringify({ issuance: issuerHash, payment: hash, record: paidRecord })}`);
  await pasteLink(new URL(testShortPath,baseUrl).href);
  await wait(`!!document.querySelector('.app-receipt .receipt-stamp') && !document.querySelector('.checkout-payment') && !document.querySelector('.site-header')`);
  await click('Back to overview');
  await wait(`location.href===${JSON.stringify(overviewUrl)} && !!document.querySelector('.link-lookup[data-compact]')`);
  const paymentsUrl = new URL('/app?view=payments',baseUrl).href;
  await navigate(paymentsUrl);
  await wait(`document.querySelector('.payment-entry code')?.textContent===${JSON.stringify(hash)} && document.querySelector('.proof-status')?.textContent==='Verified · Block 401'`);
  await run(`Object.keys(localStorage).filter(key=>key.startsWith('bervis:verified-payment:')).forEach(key=>localStorage.removeItem(key))`);
  await command('Page.reload');
  await wait(`document.querySelector('.payment-entry code')?.textContent===${JSON.stringify(hash)} && document.querySelector('.proof-status')?.textContent==='Needs verification'`);
  assert(!await run(`!!document.querySelector('.payment-entry a[href*=receipt]')`));
  await click('Verify on Diana');
  await wait(`document.querySelector('.proof-status')?.textContent==='Verified · Block 401'`);
  const appReceipt = await run(`document.querySelector('.payment-entry a[href*=receipt]').href`);
  assert.equal(new URL(appReceipt).pathname,'/app');
  assert.equal(new URL(appReceipt).searchParams.get('view'),'payments');
  assert(new URL(appReceipt).searchParams.get('receipt'));
  const offline = await command('Page.addScriptToEvaluateOnNewDocument',{source:`(() => {const previous=window.fetch; window.proofReads=0; window.fetch=(url,opts)=>String(url).startsWith('/api/tx/') ? (window.proofReads++,Promise.resolve(new Response(null,{status:502}))) : previous(url,opts);})()`});
  await command('Page.reload');
  await wait(`document.querySelector('.proof-status')?.textContent==='Verified · Block 401'`);
  assert.equal(await run(`document.querySelector('.payment-entry a[href*=receipt]').href`),appReceipt);
  assert.equal(await run(`document.querySelector('.payment-entry a[href*="explore.qore.network"]').href`),`https://explore.qore.network/tx/${hash}?network=testnet`);
  assert(!await run(`document.querySelector('.transfer-actions button')`));
  assert.equal(await run('window.proofReads'),0);
  await command('Page.removeScriptToEvaluateOnNewDocument',{identifier:offline.result.identifier});
  assert(await run('document.documentElement.scrollWidth <= innerWidth'),'Mobile payment ID fits');
  await capture('mobile-payment-log');
  await run(`document.querySelector('.payment-entry a[href*=receipt]').click()`);
  await wait(`document.querySelector('.app-receipt .certificate-status')?.textContent.includes('Both signatures verified')`);
  assert(await run(`location.pathname==='/app' && !!document.querySelector('.workspace-rail') && !!document.querySelector('.wallet-trigger') && !document.querySelector('.site-header')`));
  assert(await run(`document.documentElement.scrollWidth <= innerWidth`),'In-app receipt fits mobile');
  await capture('in-app-receipt-test-fixture');
  await click('Back to payments');
  await wait(`!document.querySelector('.app-receipt') && document.querySelector('.payment-entry')?.getBoundingClientRect().height > 0`);
  await run(`history.forward()`);
  await wait(`!!document.querySelector('.app-receipt .receipt-stamp')`);
  await click('Back to payments');
  await wait(`!document.querySelector('.app-receipt')`);
  await navigate(paymentsUrl);
  await wait(`!!document.querySelector('.payment-entry h3 button')`);
  await run(`document.querySelector('.payment-entry h3 button').click()`);
  await wait(`!!document.querySelector('.trail a[href*=receipt]')`);
  await run(`document.querySelector('.trail a[href*=receipt]').click()`);
  await wait(`!!document.querySelector('.app-receipt .receipt-stamp')`);
  await click('Back to invoice');
  await wait(`!document.querySelector('.app-receipt') && document.querySelector('.invoice-page-title')?.getBoundingClientRect().height > 0`);
  await navigate(certificate); await wait(`document.querySelector('.certificate-status')?.textContent.includes('Both signatures verified')`);
  assert.equal(await run(`typeof window.qorex`),'undefined');
  assert.equal(await run(`document.querySelector('h1').textContent`),'Payment receipt');
  assert.equal(await run(`document.querySelector('.receipt-stamp strong').textContent`),'VERIFIED');
  assert(await run(`document.documentElement.scrollWidth <= innerWidth`),'Printable receipt fits mobile');
  await navigate(certificate.replace('/receipt#','/certificate#'));
  await wait(`document.querySelector('.certificate-status')?.textContent.includes('Both signatures verified') && document.title==='Payment receipt | Bervis'`);
  await capture('receipt-test-fixture');
  const altered = readShare(certificate); altered.invoice.title = 'A different bill for the same amount';
  await navigate(shareUrl(altered,certificate)); await wait(`document.querySelector('.certificate-sheet h2')?.textContent==='Not verified'`);
  assert.equal(await run(`!!document.querySelector('.certificate-status')`),false);
  assert.equal(await run(`!!document.querySelector('.receipt-stamp')`),false);
  await checkContractBrowser({baseUrl,command,run,click,wait,navigate,capture});
  const oldContractRoute = await fetch(new URL('/deploy?tx=example',baseUrl), { redirect: 'manual' });
  assert.equal(oldContractRoute.status,308);
  assert.equal(oldContractRoute.headers.get('location'),'/contract?tx=example');
  for (const route of ['/', '/contract', '/docs']) {
    await navigate(new URL(route, baseUrl).href);
    await wait(`document.readyState==='complete' && !!document.querySelector('.site-header')`);
    await checkBrand(({ '/': 'Bervis — Get paid for your work', '/contract': 'Invoice contract | Bervis', '/docs': 'Documentation | Bervis' })[route]);
    assert(await run(`!!document.querySelector('.site-footer a[href="/contract"]')`));
    if (route === '/contract') {
      assert(!await run(`document.querySelector('.registry-panel input') || document.querySelector('.registry-panel')?.textContent.includes('Deploy with QoreX')`));
      assert(!await run(`document.querySelector('.registry-panel a[href*=faucet]')`));
    }
    assert(await run('document.documentElement.scrollWidth <= window.innerWidth'), `Mobile overflow at ${route}`);
    assert(!/workspace/i.test(await run(`document.title + ' ' + document.body.innerText`)));
    if (route === '/') {
      assert.equal(await run(`document.querySelector('.hero-copy a[href="/app"]').textContent.trim()`),'Launch app');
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
  await run(`localStorage.removeItem('bervis:qorex:reconnect'); sessionStorage.removeItem('walletTestApprovals');`);
  await command('Page.addScriptToEvaluateOnNewDocument', {source: `
    window.qorex={native:{
      enable:async()=>sessionStorage.setItem('walletTestApprovals',String(Number(sessionStorage.getItem('walletTestApprovals'))+1)),
      getKey:async()=>({bech32Address:${JSON.stringify(addresses[0])}}),
      listAccounts:async()=>({activeIndex:0,accounts:[{index:0,address:${JSON.stringify(addresses[0])}}]}),
      signDirect:()=>{throw Error('Must not sign during reconnection');},
      signAndBroadcast:async()=>{throw Error('Must not sign during reconnection');}
    }};
  `});
  await navigate(new URL('/app',baseUrl).href);
  await wait(`document.querySelector('.provider-hint')?.textContent==='QoreX detected'`);
  await click('Connect QoreX');
  await wait(`!!document.querySelector('dialog[open] .account-line code')`);
  await navigate(new URL('/docs',baseUrl).href);
  await navigate(new URL('/app',baseUrl).href);
  await wait(`document.querySelector('.provider-hint')?.textContent==='Connected'`);
  assert.equal(await run(`sessionStorage.getItem('walletTestApprovals')`),'1');
  await run(`document.querySelector('.wallet-trigger button').click()`);
  await click('Disconnect');
  await navigate(new URL('/app',baseUrl).href);
  await wait(`document.querySelector('.wallet-trigger button')?.textContent==='Connect QoreX'`);
  assert.equal(await run(`localStorage.getItem('bervis:qorex:reconnect')`),null);
  console.log('Browser checks passed: landing, docs, mobile navigation, wallet detection, draft creation, revisions, file checks, share import, proof recovery and a test-only pending-to-verified receipt. Checkout used an isolated test wallet. No funds were sent.');
  }
} finally {
  socket?.close();
  child.kill();
}
