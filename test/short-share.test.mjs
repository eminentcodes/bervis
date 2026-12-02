import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bech32 } from '@scure/base';
import { findShare, reportShareStoreError, saveVerifiedShare } from '../src/share-store.ts';
import { verifyShare } from '../src/share-verify.ts';
import { readSharedPayment, shortPath } from '../src/short-share.ts';
import { invoiceDigest, issuerTransfer, parseBundle, paymentTransfer } from '../src/protocol.ts';
import { chainReceipt } from './fixtures/chain-receipt.mjs';

delete process.env.DATABASE_URL;
delete process.env.DATABASE_URL_UNPOOLED;
process.env.BERVIS_SHARE_DB = join(mkdtempSync(join(tmpdir(),'bervis-links-')), 'shares.sqlite');
const wallet = value => bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(value)));
const issued = parseBundle({ invoice: { id: 'aa'.repeat(16), mode: 'signed', revision: 1, title: 'Delivery', payee: wallet(1), amount: '1000000' }, issuance: 'BB'.repeat(32) });
const paid = { ...issued, payment: 'CC'.repeat(32) };
const digest = await invoiceDigest(issued.invoice);
const issue = chainReceipt(issued.issuance, issuerTransfer(issued.invoice, digest), '100');
const transfer = paymentTransfer(issued.invoice, digest, wallet(2), issued.issuance);
const payment = chainReceipt(paid.payment, transfer, '101');
const read = async hash => hash === issued.issuance ? issue : payment;
const connectionUrl = headers => {
  const url = new URL(new Headers(headers).get('Neon-Connection-String'));
  url.searchParams.delete('application_name');
  return url.href;
};

test('one unguessable link per signed revision; sharing an unpaid copy cannot erase its receipt', async () => {
  const token = await saveVerifiedShare(await verifyShare(issued, read));
  assert.match(token,/^[A-Za-z0-9_-]{22}$/);
  assert.deepEqual(await findShare(token), issued);
  assert.equal(await saveVerifiedShare(await verifyShare(paid, read)),token);
  assert.equal(await saveVerifiedShare(issued),token);
  assert.deepEqual(await findShare(token),paid);
  await assert.rejects(saveVerifiedShare({...paid, payment:'DD'.repeat(32)}));
  assert.deepEqual(await findShare(token),paid);
  assert.equal(await findShare('missing'),undefined);
});

test('serverless hosting does not fall back to a local SQLite file', async (context) => {
  const previous = process.env.VERCEL;
  process.env.VERCEL = '1';
  context.after(() => {
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  });
  await assert.rejects(saveVerifiedShare(issued), /persistent DATABASE_URL/);
  await assert.rejects(findShare('x'.repeat(22)), /persistent DATABASE_URL/);
});

test('Neon unpooled credentials work and the first save initializes a missing table', async context => {
  const url = 'postgresql://test:password@db.example/neondb?sslmode=require';
  process.env.DATABASE_URL_UNPOOLED = url;
  context.after(() => { delete process.env.DATABASE_URL_UNPOOLED; });
  const schema = readFileSync(new URL('../db/share-links.sql', import.meta.url), 'utf8');
  const normalize = sql => sql.trim().replace(/\s+/g, ' ').replace(/;$/, '');
  const result = (fields = [], rows = []) => ({ fields, rows });
  const text = name => ({ name, dataTypeID: 25 });
  let initialized = false;
  let token;
  const operations = [];
  context.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(connectionUrl(options.headers), url);
    const request = JSON.parse(options.body);
    if (request.queries) {
      operations.push('initialize');
      assert.equal(request.queries.length, 2);
      assert.match(request.queries[0].query, /pg_advisory_xact_lock/);
      assert.equal(normalize(request.queries[1].query), normalize(schema));
      initialized = true;
      return Response.json({ results: [result(), result()] });
    }
    const isSave = /INSERT INTO bervis_shares/.test(request.query);
    operations.push(isSave ? 'save' : 'read');
    if (!initialized) return Response.json({ code: '42P01', message: 'relation does not exist' }, { status: 400 });
    if (isSave) {
      const [newToken, issuance, invoice, paymentHash] = request.params;
      assert.equal(issuance, paid.issuance);
      assert.deepEqual(JSON.parse(invoice), paid.invoice);
      assert.equal(paymentHash, paid.payment);
      token = newToken;
      return Response.json(result([text('token')], [[token]]));
    }
    assert.deepEqual(request.params, [token]);
    return Response.json(result([text('issuance'), { name: 'invoice', dataTypeID: 3802 }, text('payment')], [[paid.issuance, JSON.stringify(paid.invoice), paid.payment]]));
  });
  await assert.rejects(findShare('x'.repeat(22)), { code: '42P01' });
  assert.deepEqual(operations, ['read']);
  assert.match(await saveVerifiedShare(paid), /^[A-Za-z0-9_-]{22}$/);
  assert.deepEqual(await findShare(token), paid);
  assert.deepEqual(operations, ['read', 'save', 'initialize', 'save', 'read']);
});

test('a rejected primary Neon connection is logged without credentials or switching databases', async context => {
  const primary = 'postgresql://test:private-password@primary.example/neondb';
  process.env.DATABASE_URL = primary;
  process.env.DATABASE_URL_UNPOOLED = 'postgresql://test:password@fallback.example/neondb';
  context.after(() => { delete process.env.DATABASE_URL; delete process.env.DATABASE_URL_UNPOOLED; });
  const fetchMock = context.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(connectionUrl(options.headers), primary);
    return Response.json({ code: '28P01', message: primary }, { status: 400 });
  });
  const errorLog = context.mock.method(console, 'error', () => {});
  await assert.rejects(saveVerifiedShare(issued), error => {
    assert.equal(error.code, '28P01');
    reportShareStoreError('save', error);
    return true;
  });
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.deepEqual(errorLog.mock.calls[0].arguments, ['Bervis short-link save failed: postgres_28P01']);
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

test('checkout reads an existing payment and refuses an unavailable or different shared invoice', async context => {
  const token = 'x'.repeat(22);
  let state = { issuance: issued.issuance, payment: null };
  let status = 200;
  context.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, `/api/share?token=${token}`);
    return Response.json(state, { status });
  });
  assert.equal(await readSharedPayment(issued, `/i/${token}`), undefined);
  state.payment = paid.payment.toLowerCase();
  assert.equal(await readSharedPayment(issued, `/i/${token}`), paid.payment);
  state.issuance = 'AA'.repeat(32);
  await assert.rejects(readSharedPayment(issued, `/i/${token}`), /does not match/);
  status = 503;
  await assert.rejects(readSharedPayment(issued, `/i/${token}`), /Could not check/);
});
