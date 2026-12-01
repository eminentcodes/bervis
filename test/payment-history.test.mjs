import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bech32 } from '@scure/base';
import { savedPaymentInspection, savePaymentInspection } from '../src/payment-history.ts';
import { parseBundle } from '../src/protocol.ts';

const wallet = value => bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(value)));
const invoice = { id: 'ab'.repeat(16), mode: 'signed', revision: 1, title: 'Design', payee: wallet(1), amount: '1000000' };
const paid = parseBundle({ invoice, issuance: 'CD'.repeat(32), payment: 'EF'.repeat(32) });
const proof = {
  issuance: { hash: paid.issuance, height: '10', time: '', signer: wallet(1) },
  payment: { hash: paid.payment, height: '12', time: '', signer: wallet(2) },
};

function browserStorage() {
  const entries = new Map();
  return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) };
}

test('saved verification applies only to the same terms, revision, and transaction IDs', () => {
  const storage = browserStorage();
  savePaymentInspection(paid, { payment: proof.payment }, storage);
  assert.equal(savedPaymentInspection(paid, storage), undefined);
  savePaymentInspection(paid, proof, storage);
  assert.deepEqual(savedPaymentInspection(parseBundle(JSON.parse(JSON.stringify(paid))), storage), proof);
  for (const different of [
    { ...paid, invoice: { ...paid.invoice, title: 'Changed' } },
    { ...paid, invoice: { ...paid.invoice, revision: 2 } },
    { ...paid, issuance: 'AB'.repeat(32) },
    { ...paid, payment: '12'.repeat(32) },
  ]) assert.equal(savedPaymentInspection(different, storage), undefined);
});

test('an outage preserves a saved proof, but a mismatch removes it', () => {
  const storage = browserStorage();
  savePaymentInspection(paid, proof, storage);
  savePaymentInspection(paid, { problem: 'unavailable', error: 'Offline' }, storage);
  assert.deepEqual(savedPaymentInspection(paid, storage), proof);
  savePaymentInspection(paid, { problem: 'mismatch', error: 'Wrong amount' }, storage);
  assert.equal(savedPaymentInspection(paid, storage), undefined);
});
