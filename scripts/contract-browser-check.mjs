import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTRACT, SELECTORS, invoiceUrl } from '../src/contract-invoice.ts';

function install(config) {
  if (!['/app','/app/contract'].includes(location.pathname)) return;
  const {issuer,payer,runtime,contract,selectors} = config;
  const read = (key, fallback) => JSON.parse(sessionStorage.getItem('cb-'+key) ?? JSON.stringify(fallback));
  const store = (key, value) => sessionStorage.setItem('cb-'+key,JSON.stringify(value));
  const missing = {digest:'0x'+'0'.repeat(64),amount:'0',payer:'0x'+'0'.repeat(40),revision:0,status:'missing',paidBlock:'0'};
  const realFetch=window.fetch.bind(window);
  window.fetch = (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input,location.href);
    if (url.pathname !== '/api/contract-invoice') return realFetch(input,options);
    const mode=read('readMode','ok');
    if(mode==='unavailable'||mode==='bothDown')return Promise.resolve(Response.json({code:'unavailable'},{status:503}));
    if(mode==='integrity')return Promise.resolve(Response.json({code:'contract',error:'Contract verification failed. Do not sign.'},{status:502}));
    const current=read('invoice',{});
    const entry=url.searchParams.get('id')===current.id && url.searchParams.get('issuer')===issuer ? current : missing;
    return Promise.resolve(Response.json({...entry,submission:url.searchParams.has('tx')?'confirmed':undefined}));
  };
  const provider={request:async ({method,params}) => {
    if(method==='eth_chainId') return '0x2648';
    if(method==='eth_requestAccounts'){store('prompts',read('prompts',0)+1);return [read('native',false)?'0x'+'33'.repeat(20):read('payer',false)?payer:issuer];}
    if(method==='eth_blockNumber'){store('walletReads',read('walletReads',0)+1);if(read('readMode','ok')==='bothDown')throw Error('RPC offline');return '0x1234';}
    if(method==='eth_call'){
      if(params[1]!=='0x1234'||params[0].to!==contract||!params[0].data.startsWith('0x'+selectors.read))throw Error('Invoice call was not pinned to the correct block or contract');
      const current=read('invoice',{}),state=(params[0].data.endsWith(current.id?.slice(2)??'not-an-id')?current:missing);
      return '0x'+[state.digest,state.amount,state.payer,state.revision,{missing:0,open:1,paid:2,cancelled:3}[state.status],state.paidBlock].map(value=>BigInt(value).toString(16).padStart(64,'0')).join('');
    }
    if(method==='eth_getTransactionReceipt')return null;
    if(method==='eth_getCode') return runtime;
    if(method==='eth_estimateGas') return '0x186a0';
    if(method!=='eth_sendTransaction') throw Error('Unexpected wallet method '+method);
    const tx=params[0], fields=tx.data.slice(10).match(/.{64}/g), action=tx.data.slice(2,10);
    if(tx.to!==contract||tx.chainId!=='0x2648')throw Error('Unexpected transaction target');
    if(read('native',false))throw Error('QoreX: this account uses the QoreChain (coin 118) key and cannot send on the EVM lane.');
    if(read('reject',true)){store('reject',false);throw Object.assign(Error('Wallet request declined'),{code:4001});}
    if(action===selectors.issue){
      if(tx.from!==issuer||tx.value!=='0x0'||fields.length!==3)throw Error('Wrong issue request');
      store('invoice',{...missing,id:'0x'+fields[0],digest:'0x'+fields[1],amount:BigInt('0x'+fields[2]).toString(),revision:1,status:'open'});
    }else if(action===selectors.pay){
      const current=read('invoice',{});
      if(current.status!=='open'||tx.from!==payer||fields.length!==4||'0x'+fields[0].slice(-40)!==issuer||'0x'+fields[1]!==current.id||BigInt('0x'+fields[2])!==1n||'0x'+fields[3]!==current.digest||BigInt(tx.value)!==2000000000000000000n)throw Error('Wrong payment request');
      store('invoice',{...current,status:'paid',payer,paidBlock:'4321'});
    }else throw Error('Unexpected action');
    store('actions',[...read('actions',[]),action]); return '0x'+action.padEnd(64,'0');
  }};
  window.addEventListener('eip6963:requestProvider',()=>window.dispatchEvent(new CustomEvent('eip6963:announceProvider',{detail:{info:{rdns:'network.qore.qorex'},provider}})));
}

export async function checkContractBrowser({baseUrl,command,run,click,wait,navigate,capture}) {
  const {runtime}=JSON.parse(readFileSync(new URL('../src/generated/bervis-invoices.json',import.meta.url),'utf8'));
  const issuer='0x'+'11'.repeat(20),payer='0x'+'22'.repeat(20);
  const config={issuer,payer,runtime,contract:CONTRACT,selectors:SELECTORS};
  const script=await command('Page.addScriptToEvaluateOnNewDocument',{source:`(${install.toString()})(${JSON.stringify(config)})`});
  await navigate(new URL('/app/contract',baseUrl).href);await wait(`document.querySelector('a[href="/app?panel=new"]')?.textContent==='start a native invoice'`);await wait(`!!document.querySelector('form input[name=title]')`);
  await run(`document.querySelector('[name=title]').value='Logo delivery';document.querySelector('[name=amount]').value='2'`);
  await run(`sessionStorage.setItem('cb-native','true')`);
  await click('Create invoice');await wait(`document.querySelector('[role=alert]')?.textContent.includes('coin 60')`);
  const draftKey='bervis-contract-editor-9800-v1';
  const refused=await run(`JSON.parse(localStorage.getItem('${draftKey}'))`);
  assert.equal(refused.issuer,undefined);assert.equal(refused.title,'Logo delivery');
  await run(`sessionStorage.setItem('cb-native','false');localStorage.setItem('${draftKey}',JSON.stringify({...JSON.parse(localStorage.getItem('${draftKey}')),issuer:'0x'+'33'.repeat(20)}))`);
  await command('Page.reload');await wait(`document.querySelector('h1')?.textContent==='Edit draft'`);
  await click('Create invoice');await wait(`document.body.innerText.includes('Copy draft for this account')`);
  await click('Copy draft for this account');await wait(`document.body.innerText.includes('Draft copied.')`);
  assert.notEqual(await run(`JSON.parse(localStorage.getItem('${draftKey}')).id`),refused.id);
  assert.deepEqual(await run(`JSON.parse(sessionStorage.getItem('cb-actions')??'[]')`),[]);
  await click('Create invoice');await wait(`document.body.innerText.includes('Draft saved in this browser')`);
  assert.equal(await run(`!!document.querySelector('a[href*="#bill="]')`),false);
  await command('Page.reload');await wait(`document.querySelector('h1')?.textContent==='Edit draft' && document.querySelector('[name=title]')?.value==='Logo delivery'`);
  assert.equal(await run(`document.querySelector('[name=amount]').value`),'2');
  assert.equal(await run(`sessionStorage.getItem('cb-prompts')`),'3','Opening a draft never opens the wallet');
  for(const [width,height,mobile] of [[1440,940,false],[390,844,true],[320,700,true]]){
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    assert(await run(`parseFloat(getComputedStyle(document.querySelector('main h1')).fontSize)<=30 && parseFloat(getComputedStyle(document.querySelector('[name=title]')).fontSize)>=16 && document.documentElement.scrollWidth<=innerWidth`),'Draft typography and layout at '+width);
    if(width!==320)await capture('contract-edit-draft-'+width);
  }
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await run(`sessionStorage.setItem('cb-readMode',JSON.stringify('bothDown'))`);
  await click('Create invoice');await wait(`document.querySelector('[role=alert]')?.textContent.includes('status is unknown')`);
  assert.deepEqual(await run(`JSON.parse(sessionStorage.getItem('cb-actions')??'[]')`),[]);
  const promptsBeforeRead=await run(`sessionStorage.getItem('cb-prompts')`);
  const readsBeforeMismatch=await run(`sessionStorage.getItem('cb-walletReads')`);
  await run(`sessionStorage.setItem('cb-readMode',JSON.stringify('integrity'))`);
  await click('Check Diana');await wait(`document.querySelector('[role=alert]')?.textContent.includes('Do not sign')`);
  assert.equal(await run(`sessionStorage.getItem('cb-walletReads')`),readsBeforeMismatch);
  await run(`sessionStorage.setItem('cb-readMode',JSON.stringify('unavailable'))`);
  await click('Check Diana');await wait(`document.body.innerText.includes('no confirmed invoice for this draft')`);
  assert.equal(await run(`sessionStorage.getItem('cb-prompts')`),promptsBeforeRead);
  assert.deepEqual(await run(`JSON.parse(sessionStorage.getItem('cb-actions')??'[]')`),[]);
  await click('Create invoice');await wait(`document.body.innerText.includes('Awaiting payment') && location.hash.startsWith('#bill=')`);
  await run(`sessionStorage.removeItem('cb-readMode')`);
  const original=await run('location.href');const bill=JSON.parse(new URLSearchParams(new URL(original).hash.slice(1)).get('bill'));
  await run(`sessionStorage.setItem('cb-payer','true')`);await command('Page.reload');
  await wait(`[...document.querySelectorAll('button')].some(item=>item.textContent==='Pay 2.00 test QOR in QoreX')`);
  await click('Pay 2.00 test QOR in QoreX');await wait(`document.querySelector('h1')?.textContent==='Payment receipt'`);
  const prompts=await run(`sessionStorage.getItem('cb-prompts')`);
  await command('Page.removeScriptToEvaluateOnNewDocument',{identifier:script.result.identifier});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:`(${install.toString()})(${JSON.stringify(config)});window.addEventListener('eip6963:requestProvider',e=>e.stopImmediatePropagation(),true);`});
  await command('Page.reload');await wait(`document.querySelector('h1')?.textContent==='Payment receipt' && document.body.innerText.includes('4321')`);
  assert.equal(await run('location.href'),original);assert.equal(await run(`sessionStorage.getItem('cb-prompts')`),prompts);
  assert.deepEqual(await run(`JSON.parse(sessionStorage.getItem('cb-actions'))`),[SELECTORS.issue,SELECTORS.pay]);
  assert.equal(await run(`document.documentElement.scrollWidth<=innerWidth`),true);
  await capture('contract-payment-receipt-test-fixture');
  await navigate(new URL('/app',baseUrl).href);await wait(`[...document.querySelectorAll('.ledger-row')].some(row=>row.textContent.includes('Logo delivery')&&row.textContent.includes('Paid'))`);
  await navigate(new URL('/app?view=payments',baseUrl).href);await wait(`[...document.querySelectorAll('.payment-entry')].some(row=>row.textContent.includes('Logo delivery')&&row.textContent.includes('4321'))`);
  await click('Check a link');
  await wait(`!!document.querySelector('.lookup-address input')`);
  await run(`(() => {const data=new DataTransfer();data.setData('text/plain',${JSON.stringify(original)});document.querySelector('.lookup-address input').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));})()`);
  await wait(`document.querySelector('.workbench .contract-checkout h1')?.textContent==='Payment receipt' && !document.querySelector('.site-header')`);
  await click('Back to payments');
  await wait(`!document.querySelector('.contract-checkout') && !!document.querySelector('.payments-book')`);
  await navigate(invoiceUrl(baseUrl,{...bill,title:'Altered delivery'}));
  await wait(`document.body.innerText.includes('does not match')`);
  assert.equal(await run(`[...document.querySelectorAll('button')].some(item=>item.textContent.startsWith('Pay '))`),false);
  console.log('Contract checkout browser checks passed: declined draft, reload without signing, issue, exact-value pay, wallet-free receipt, altered link. No funds were sent.');
}
