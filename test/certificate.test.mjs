import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bech32 } from '@scure/base';
import { invoiceDigest, issuerTransfer, parseBundle, paymentTransfer, shareUrl, readShare } from '../src/protocol.ts';
import { inspect, mergeInspection, readbackLabel, verifyIssuance, verifyReceipt } from '../src/receipts.ts';
import { importRecord } from '../src/invoiceState.ts';
import { chainReceipt } from './fixtures/chain-receipt.mjs';

const wallet = byte => bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(byte)));
const invoice = { mode: 'signed', id: '12'.repeat(16), revision: 1, title: 'Screen repair', amount: '10000000', payee: wallet(1), deliverable: '', fileHash: '' };
const issuance = '11'.repeat(32);
const payment = '22'.repeat(32);
const digest = await invoiceDigest(invoice);
const issue = issuerTransfer(invoice, digest);
const pay = paymentTransfer(invoice, digest, wallet(2), issuance);
const issuerTx = chainReceipt(issuance, issue, '510');
const payerTx = chainReceipt(payment, pay, '511');
const record = parseBundle({ invoice, issuance, payment });

test('a Diana outage does not erase verified proof, while a mismatch does', async context => {
  let status = 200;
  context.mock.method(globalThis, 'fetch', async url => status === 200 ? Response.json(url.endsWith(issuance) ? issuerTx : payerTx) : new Response(null, { status }));
  const verified = await inspect(record, undefined, false);
  assert.equal(verified.payment.hash, payment);
  status = 502;
  const outage = await inspect(record, undefined, false);
  assert.equal(readbackLabel(outage.problem), 'Diana unavailable');
  assert.equal(mergeInspection(verified, outage, true), verified);
  assert.equal(mergeInspection(undefined, outage, true).payment, undefined);
  status = 404;
  const pending = await inspect(record, undefined, false);
  assert.equal(readbackLabel(pending.problem), 'Waiting for Diana');
  assert.equal(mergeInspection(verified, pending, true), verified);
  status = 200;
  const mismatch = await inspect({ ...record, invoice: { ...invoice, title: 'Different terms' } }, undefined, false);
  assert.equal(readbackLabel(mismatch.problem), 'Not verified');
  assert.equal(mergeInspection(verified, mismatch, true).payment, undefined);
});

test('issuer signature and payer signature serve different purposes', () => {
  assert.equal(verifyIssuance(issuerTx, issuance, issue).signer, invoice.payee);
  assert.equal(verifyReceipt(payerTx, payment, pay).signer, wallet(2));
  assert.throws(() => verifyReceipt(issuerTx, issuance, issue));
  assert.throws(() => verifyIssuance(payerTx, payment, issue));
  assert.throws(() => verifyIssuance(chainReceipt(issuance, { ...issue, from: wallet(3) }), issuance, issue));
  const missingHybrid = structuredClone(issuerTx); missingHybrid.tx_response.events = [];
  assert.throws(() => verifyIssuance(missingHybrid, issuance, issue));
  assert.throws(() => paymentTransfer(invoice, digest, wallet(2)));
});

test('portable certificate verifies both records; copied payments and changed terms do not verify', async context => {
  const records = new Map([[issuance, issuerTx], [payment, payerTx]]);
  context.mock.method(globalThis, 'fetch', async url => Response.json(records.get(url.split('/').pop()) ?? {}, { status: records.has(url.split('/').pop()) ? 200 : 502 }));
  const shared = readShare(shareUrl(record, 'https://example.org/certificate'));
  assert.equal((await inspect(shared)).payment.hash, payment);
  for (const changed of [{title:'Battery repair'}, {revision:2}, {payee:wallet(3)}, {amount:'10000001'}]) {
    const result = await inspect({ ...shared, invoice:{ ...invoice, ...changed } });
    assert.ok(result.error); assert.equal(result.payment, undefined);
  }
  const otherIssue = '33'.repeat(32); records.set(otherIssue, chainReceipt(otherIssue, issue));
  assert.ok((await inspect({...shared, issuance:otherIssue})).error);
  assert.ok((await inspect({...shared, issuance:'44'.repeat(32)})).error);
  records.set(payment, chainReceipt(payment, pay, '509'));
  assert.match((await inspect(shared)).error, /predates/);
  assert.throws(() => parseBundle({...record,issuance:undefined}));
  assert.throws(() => parseBundle({...record,invoice:{...invoice,mode:'open'}}));
  assert.equal(importRecord([record], {invoice})[0].issuance, issuance);
  assert.throws(() => importRecord([record], {...record,issuance:otherIssue}));
});
