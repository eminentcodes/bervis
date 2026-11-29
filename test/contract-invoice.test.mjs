import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { CONTRACT, SCOPE, SELECTORS, contractShare, calldata, inWei, invoiceUrl, matchesTerms, newTerms, parseState, terms, termsHash, validKey } from '../src/contract-invoice.ts';
import { createHash } from 'node:crypto';

const artifact = JSON.parse(await readFile(new URL('../src/generated/bervis-invoices.json', import.meta.url)));
const issuer = `0x${'11'.repeat(20)}`;
const payer = `0x${'22'.repeat(20)}`;
const id = `0x${'ab'.repeat(32)}`;
const original = newTerms(issuer, id, ' Design delivery ', '2');
const pack = (...words) => '0x' + words.map(value => BigInt(value).toString(16).padStart(64, '0')).join('');

test('checkout encodes selectors and value in the units expected by the compiled contract', () => {
  const names = {issue:'issue',pay:'pay',revise:'revise',cancel:'cancel',read:'invoices'};
  for (const [name, selector] of Object.entries(SELECTORS)) assert.equal(Object.entries(artifact.selectors).find(([signature]) => signature.startsWith(names[name]+'('))[1],selector);
  assert.equal(inWei(original.amount), 2n * 10n ** 18n);
  assert.equal(inWei(newTerms(issuer,id,'Smallest unit','0.000001').amount),10n ** 12n);
  assert.equal(calldata('read',issuer,id), '0x'+SELECTORS.read+pack(issuer,id).slice(2));
  assert.throws(() => calldata('pay',issuer)); assert.throws(() => calldata('read',issuer,-1n));
  assert.throws(() => calldata('read',issuer,2n**256n)); assert.throws(() => calldata('read',issuer,'not-hex'));
});

test('share link keeps title in the fragment and digest binds issuer, ID, amount, revision and domain', async () => {
  const url = new URL(invoiceUrl('https://example.test/other?leak=no', original));
  assert.equal(url.pathname,'/app/contract'); assert.equal(url.search,'');
  assert.deepEqual(terms(JSON.parse(new URLSearchParams(url.hash.slice(1)).get('bill'))),original);
  const digest = await termsHash(original);
  const independent = (...parts) => '0x'+createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  const fields = [issuer,id,1,'Design delivery','2000000'];
  assert.equal(digest,independent(SCOPE,CONTRACT,...fields));
  assert.notEqual(digest,independent(SCOPE,payer,...fields)); assert.notEqual(digest,independent('other-chain',CONTRACT,...fields));
  for(const mutation of [{issuer:payer},{id:`0x${'01'.repeat(32)}`},{revision:2},{amount:'2000001'},{title:'Other work'}]) assert.notEqual(await termsHash({...original,...mutation}),digest);
});

test('invalid or empty invoice references cannot become payable links', () => {
  assert.equal(validKey('0x'+'0'.repeat(40),id),false); assert.equal(validKey(issuer,'0x'+'0'.repeat(64)),false);
  for(const mutation of [{issuer:'test'},{id:'0x1'},{title:'  '},{amount:'0'},{amount:'1e3'},{revision:0},{revision:1.1}]) assert.throws(()=>terms({...original,...mutation}));
  assert.throws(()=>newTerms(issuer,id,'Bill','0.0000001'));
});

test('on-chain readback distinguishes missing, stale, paid and cancelled invoices', async () => {
  const digest = await termsHash(original); const amount = inWei(original.amount);
  assert.equal(parseState(pack(0,0,0,0,0,0)).status,'missing');
  const settled=parseState(pack(digest,amount,payer,1,2,567));
  assert.deepEqual(settled,{digest,amount:amount.toString(),payer,revision:1,status:'paid',paidBlock:'567'});
  assert(await matchesTerms(original,settled));
  for(const changed of [{title:'Other service'},{revision:2},{amount:'123'}]) assert.equal(await matchesTerms({...original,...changed},settled),false);
  assert.equal(parseState(pack(digest,amount,0,1,1,0)).status,'open'); assert.equal(parseState(pack(digest,amount,0,1,3,0)).status,'cancelled');
  assert.throws(()=>parseState('0x')); assert.throws(()=>parseState(pack(digest,amount,0,1,4,0)));
});

test('import opens contract terms on our origin and leaves Native links to the legacy reader',()=>{
  const link=invoiceUrl('https://untrusted.example',original);
  assert.equal(contractShare(link,'https://bervis.example'),invoiceUrl('https://bervis.example',original));
  assert.equal(contractShare('#invoice=old','https://bervis.example'),undefined);
  assert.throws(()=>contractShare('#bill=invalid','https://bervis.example'));
});
