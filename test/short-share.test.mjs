import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bech32 } from '@scure/base';
import { findShare, saveVerifiedShare } from '../src/share-store.ts';
import { verifyShare } from '../src/share-verify.ts';
import { shortPath } from '../src/short-share.ts';
import { invoiceDigest, issuerTransfer, parseBundle, paymentTransfer } from '../src/protocol.ts';
import { chainReceipt } from './fixtures/chain-receipt.mjs';

process.env.BERVIS_SHARE_DB = join(mkdtempSync(join(tmpdir(),'bervis-links-')), 'shares.sqlite');
const wallet = value => bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(value)));
const issued = parseBundle({ invoice: { id: 'aa'.repeat(16), mode: 'signed', revision: 1, title: 'Delivery', payee: wallet(1), amount: '1000000' }, issuance: 'BB'.repeat(32) });
const paid = { ...issued, payment: 'CC'.repeat(32) };
const digest = await invoiceDigest(issued.invoice);
const issue = chainReceipt(issued.issuance, issuerTransfer(issued.invoice, digest), '100');
const transfer = paymentTransfer(issued.invoice, digest, wallet(2), issued.issuance);
const payment = chainReceipt(paid.payment, transfer, '101');
const read = async hash => hash === issued.issuance ? issue : payment;

test('one unguessable link per signed revision; sharing an unpaid copy cannot erase its receipt', async () => {
  const token = saveVerifiedShare(await verifyShare(issued, read));
  assert.match(token,/^[A-Za-z0-9_-]{22}$/);
  assert.deepEqual(findShare(token), issued);
  assert.equal(saveVerifiedShare(await verifyShare(paid, read)),token);
  assert.equal(saveVerifiedShare(issued),token);
  assert.deepEqual(findShare(token),paid);
  assert.throws(() => saveVerifiedShare({...paid, payment:'DD'.repeat(32)}));
  assert.deepEqual(findShare(token),paid);
  assert.equal(findShare('missing'),undefined);
});

test('draft, altered title, unconfirmed payment and earlier payment cannot be published', async () => {
  await assert.rejects(verifyShare({invoice:issued.invoice},read));
  await assert.rejects(verifyShare({...paid,invoice:{...paid.invoice,title:'Changed'}},read));
  await assert.rejects(verifyShare(paid, async hash => hash === issued.issuance ? issue : {}));
  await assert.rejects(verifyShare(paid, async hash => hash === issued.issuance ? issue : chainReceipt(paid.payment,transfer,'99')),/predates/);
});

test('invoice import accepts only a clean local short link', () => {
  const path='/i/'+ 'x'.repeat(22), origin='https://bervis.example';
  assert.equal(shortPath(origin+path,origin),path);
  for(const value of ['https://example.org'+path,path+'?redirect=foo',path+'#other','/i/no']) assert.equal(shortPath(value,origin),undefined);
});
