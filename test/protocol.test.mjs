import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { bech32 } from '@scure/base';
import { address, formatQor, invoiceDigest, parseInvoice, parseBundle, paymentTerms, paymentTransfer, readShare, shareUrl, toAtomic } from '../src/protocol.ts';
import { chainReceipt } from './fixtures/chain-receipt.mjs';
import { createHash } from 'node:crypto';
import { importRecord, loadRecords, saveRecords, STORAGE_KEY } from '../src/invoiceState.ts';
import { fetchReceipt, verifyReceipt } from '../src/receipts.ts';

const encoded = number => bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(number)));
const hex = number => Buffer.alloc(32, number).toString('hex');

const paymentHash = hex(101).toUpperCase();
const invoice = parseInvoice({
  id: hex(9).slice(0, 32), revision: 1, title: 'Contributor work', deliverable: 'file.txt',
  fileHash: hex(5), payee: encoded(1), mode: 'direct', treasury: encoded(3), amount: '1000020',
});
const digest = await invoiceDigest(invoice);
const payment = paymentTransfer(invoice, digest);

test('QOR converts to atomic units without floating point rounding', () => {
  assert.equal(toAtomic('1.000020'), '1000020');
  assert.equal(toAtomic('0.000001'), '1');
  assert.equal(formatQor('1000020'), '1.00002');
  assert.throws(() => toAtomic('1.0000009'));
  assert.throws(() => toAtomic('0.00'));
});

test('a direct invoice has two wallets, no required file, and one verifiable payment', async () => {
  const direct = parseInvoice({ ...invoice, mode:'direct', reviewer:undefined, deliverable:undefined, fileHash:undefined });
  const directDigest = await invoiceDigest(direct);
  const transfer = paymentTransfer(direct, directDigest);
  assert.equal(transfer.from, invoice.treasury);
  assert.equal(transfer.to, invoice.payee);
  assert.equal(transfer.memo, `qp:v1:direct:${directDigest}`);
  const saved = readShare(shareUrl({invoice:direct, payment:paymentHash}, 'https://example.org/app'));
  assert.equal(saved.invoice.mode, 'direct');
  assert.equal(saved.approval, undefined);
  assert.equal(verifyReceipt(chainReceipt(paymentHash,transfer),paymentHash,transfer).hash,paymentHash);
  assert.throws(() => parseBundle({...saved,approval:paymentHash}));
  assert.throws(() => parseInvoice({...direct,reviewer:encoded(5)}));
  assert.throws(() => verifyReceipt(chainReceipt(paymentHash,payment),paymentHash,transfer),/revision and action/);
});

test('direct digest remains stable and obsolete invoice links are rejected', () => {
  const terms = ['qp-direct-invoice-v1','qorechain-diana',invoice.id,invoice.revision,invoice.title,invoice.deliverable,invoice.fileHash,invoice.payee,null,invoice.treasury,'uqor',invoice.amount];
  assert.equal(digest, createHash('sha256').update(JSON.stringify(terms)).digest('hex'));
  const obsolete = {invoice:{...invoice,mode:undefined,reviewer:encoded(4)}};
  assert.throws(() => readShare('#'+new URLSearchParams({invoice:JSON.stringify(obsolete)})), /no longer supported/);
});

test('migration keeps the original browser archive untouched', context => {
  const archive = JSON.stringify([{invoice},{invoice:{...invoice,mode:undefined,reviewer:encoded(4)}}]);
  const values = new Map([['qp-invoice-workspace-v1',archive]]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)}});
  context.after(()=>{ delete globalThis.localStorage; });
  assert.equal(loadRecords().length,1);
  saveRecords(loadRecords());
  assert.equal(values.get('qp-invoice-workspace-v1'),archive);
  assert.equal(JSON.parse(values.get(STORAGE_KEY)).length,1);
});

test('validate role addresses and require distinct wallets', () => {
  assert.equal(address(invoice.payee.toUpperCase()), invoice.payee);
  assert.throws(() => address(`${invoice.payee.slice(0, -1)}!`));
  assert.throws(() => parseInvoice({ ...invoice, payee: invoice.treasury }), /distinct/);
});

test('every material edit creates a different payment commitment', async () => {
  for (const terms of [{ revision: 2 }, { fileHash: hex(6) }, { payee: encoded(9) }, { amount: '2000000' }, { title: 'Edited invoice' }]) {
    assert.notEqual(await invoiceDigest({ ...invoice, ...terms }), digest);
  }
});

test('share links round-trip and older links cannot remove recorded proof', () => {
  const record = { invoice, payment: paymentHash };
  assert.deepEqual(readShare(shareUrl(record, 'https://example.test/')), record);
  assert.deepEqual(importRecord([record], { invoice }), [record]);
  assert.throws(() => importRecord([record], { invoice: { ...invoice, amount: '50' } }), /changes an existing revision/);
});

test('accept only the exact invoice transfer and committed block', () => {
  const settlement = verifyReceipt(chainReceipt(paymentHash, payment), paymentHash, payment);
  assert.deepEqual(settlement,{hash:paymentHash,height:'120',time:'',signer:invoice.treasury});
  for (const changes of [{from:encoded(7)},{to:encoded(7)},{amount:'12'},{memo:payment.memo.replace(digest,hex(8))}]) {
    assert.throws(()=>verifyReceipt(chainReceipt(paymentHash,{...payment,...changes}),paymentHash,payment));
  }
});

test('an indexing delay retries only the read, and a failed read never settles', async context => {
  let reads = 0;
  const fetch = context.mock.method(globalThis,'fetch',async (url, options) => {
    assert.equal(url,`/api/tx/${paymentHash}`);
    assert.equal(options.method ?? 'GET','GET');
    return ++reads === 1 ? new Response(null,{status:404}) : Response.json(chainReceipt(paymentHash,payment));
  });
  assert.equal((await fetchReceipt(paymentHash,payment,undefined,true)).hash,paymentHash);
  assert.equal(reads,2);
  fetch.mock.mockImplementation(async()=>new Response(null,{status:503}));
  await assert.rejects(fetchReceipt(paymentHash,payment),/unavailable/);
});

test('refuse missing hybrid evidence or failed Diana results', () => {
  const noClassicalSignature = chainReceipt(paymentHash, payment);
  noClassicalSignature.tx.signatures = [];
  assert.throws(() => verifyReceipt(noClassicalSignature, paymentHash, payment), /classical/);
  const withoutEvent = chainReceipt(paymentHash, payment);
  withoutEvent.tx_response.events = [];
  assert.throws(() => verifyReceipt(withoutEvent, paymentHash, payment), /did not verify/);
  const rejected = chainReceipt(paymentHash, payment);
  rejected.tx_response.code = 13;
  assert.throws(() => verifyReceipt(rejected, paymentHash, payment), /successful/);
});

test('an open invoice gets its payer from the signed transfer, not from the link', async () => {
  const open = parseInvoice({...invoice, mode:'open', treasury:undefined});
  const openDigest = await invoiceDigest(open);
  assert.notEqual(openDigest, digest);
  const terms = paymentTerms(open,openDigest);
  assert.equal(terms.memo, `qp:v1:open:${openDigest}`);
  assert.equal(readShare(shareUrl({invoice:open},'https://example.test/app')).invoice.treasury,undefined);
  for (const payer of [encoded(3),encoded(4)]) {
    const transfer = paymentTransfer(open,openDigest,payer);
    const payload = chainReceipt(paymentHash,transfer);
    assert.equal(verifyReceipt(payload,paymentHash,terms).signer,payer);
    payload.tx_response.events[0].attributes[0].value=encoded(7);
    assert.throws(()=>verifyReceipt(payload,paymentHash,terms), /did not verify/);
  }
  assert.throws(()=>paymentTransfer(open,openDigest));
  assert.throws(()=>paymentTransfer(open,openDigest,open.payee));
  assert.throws(()=>verifyReceipt(chainReceipt(paymentHash,{...terms,from:open.payee}),paymentHash,terms));
  assert.throws(()=>verifyReceipt(chainReceipt(paymentHash,payment),paymentHash,terms), /revision/);
  assert.throws(()=>parseInvoice({...open,treasury:encoded(4)}));
  assert.throws(()=>parseInvoice({...invoice,treasury:undefined}));
  assert.throws(()=>paymentTransfer(invoice,digest,encoded(4)));
});
