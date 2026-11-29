import test from 'node:test';
import assert from 'node:assert/strict';
import { billingRoute, currentInvoices, stage, viewPath } from '../src/billing.ts';

const origin = 'https://example.test';
const read = path => billingRoute(new URL(path, origin));
test('legacy billing links preserve filter or payment intent and the revision key', () => {
  assert.deepEqual(read('/app?view=awaiting&invoice=a:1'), {view:'invoices', filter:'awaiting', key:'a:1'});
  assert.deepEqual(read('/app?view=receipts'), {view:'payments', filter:'all', key:''});
  assert.deepEqual(read('/app?view=nope&status=nope'), {view:'invoices', filter:'all', key:''});
  for (const view of ['overview','payments','invoices']) assert.equal(read(viewPath(view)).view,view);
  assert.deepEqual(read(viewPath('invoices','a:1','draft')), {view:'invoices',key:'a:1',filter:'draft'});
});
test('current invoices choose highest revision regardless of save order', () => {
  const first = {invoice:{id:'a',revision:1}, payment:'old receipt'};
  const latest = {invoice:{id:'a',revision:2,mode:'signed'}};
  const other = {invoice:{id:'b',revision:1}};
  assert.deepEqual(currentInvoices([latest,other,first]),[latest,other]);
  assert.deepEqual(currentInvoices([first,other,latest]),[latest,other]);
  assert.equal(stage(first),'submitted'); assert.equal(stage(latest),'draft');
  assert.equal(stage({...latest,issuance:'issuer transaction'}),'awaiting'); assert.equal(stage(other),'awaiting');
});
