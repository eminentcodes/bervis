import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createEVM } from '@ethereumjs/evm';
import { bytesToHex, createAccount, createAddressFromString, hexToBytes } from '@ethereumjs/util';

const artifact = JSON.parse(await readFile(new URL('../src/generated/bervis-invoices.json', import.meta.url)));
const issuer = createAddressFromString(`0x${'11'.repeat(20)}`);
const payer = createAddressFromString(`0x${'22'.repeat(20)}`);
const id = '10'.repeat(32);
const first = 'ab'.repeat(32);
const second = 'cd'.repeat(32);
const word = value => (typeof value === 'number' ? value.toString(16) : String(value).replace(/^0x/, '')).padStart(64, '0');
const revert = result => assert.equal(result.exceptionError?.error, 'revert');
const ok = result => assert.equal(result.exceptionError, undefined);

async function setup() {
  const evm = await createEVM(); evm.common.setHardfork('paris');
  for (const user of [issuer,payer]) await evm.stateManager.putAccount(user, createAccount({balance:1000n}));
  const block = {header:{number:42n}};
  const deployment = await evm.runCall({caller:issuer,block,data:hexToBytes(artifact.creation)});
  ok(deployment.execResult);
  const address = deployment.createdAddress;
  assert.equal(bytesToHex(await evm.stateManager.getCode(address)),artifact.runtime);
  async function call(caller, method, fields, value = 0n) {
    const data = hexToBytes(`0x${artifact.selectors[method]}${fields.map(word).join('')}`);
    return (await evm.runCall({caller,to:address,block,data,value})).execResult;
  }
  const issue = (caller=issuer, key=id, digest=first, amount=5) => call(caller,'issue(bytes32,bytes32,uint256)',[key,digest,amount]);
  const pay = (amount=5n, revision=1, digest=first, sender=payer) => call(sender,'pay(address,bytes32,uint64,bytes32)',[issuer,id,revision,digest],amount);
  const revise = (caller, revision, digest, amount) => call(caller,'revise(bytes32,uint64,bytes32,uint256)',[id,revision,digest,amount]);
  const cancel = (caller, revision) => call(caller,'cancel(bytes32,uint64)',[id,revision]);
  const balance = async account => (await evm.stateManager.getAccount(account))?.balance ?? 0n;
  async function state() { const result=await call(payer,'invoices(address,bytes32)',[issuer,id]); ok(result); return bytesToHex(result.returnValue).slice(2).match(/.{64}/g).map(part=>BigInt('0x'+part)); }
  return {evm,address,issue,pay,revise,cancel,balance,state};
}

test('contract opens, revises and pays exactly once, and its public state identifies the payment', async () => {
  const {address,issue,pay,revise,cancel,balance,state} = await setup();
  revert(await pay()); revert(await issue(issuer,0)); revert(await issue(issuer,id,0)); revert(await issue(issuer,id,first,0));
  ok(await issue()); revert(await issue());
  revert(await revise(payer,1,second,8)); revert(await cancel(payer,1)); revert(await revise(issuer,2,second,8));
  ok(await revise(issuer,1,second,8)); revert(await pay(8n,1,second)); revert(await pay(8n,2,first));
  revert(await pay(7n,2,second)); revert(await pay(9n,2,second)); revert(await pay(8n,2,second,issuer));
  const oldBalance=await balance(issuer);
  const paid=await pay(8n,2,second); ok(paid); assert.equal(paid.logs.length,1);
  assert.deepEqual(await state(),[BigInt('0x'+second),8n,BigInt(payer.toString()),2n,2n,42n]);
  assert.equal(await balance(issuer),oldBalance+8n); assert.equal(await balance(address),0n);
  revert(await pay(8n,2,second)); revert(await revise(issuer,2,first,5)); revert(await cancel(issuer,2));
});

test('cancellation is terminal and invoice IDs are scoped to their issuer', async () => {
  const {issue,cancel,pay,state}=await setup();ok(await issue()); ok(await issue(payer)); revert(await cancel(issuer,2));
  ok(await cancel(issuer,1)); revert(await pay()); revert(await issue()); assert.equal((await state())[4],3n);
});

test('a rejected payout neither charges the payer nor marks the invoice as paid', async () => {
  const {evm,address,issue,pay,balance,state}=await setup();ok(await issue());
  await evm.stateManager.putCode(issuer,hexToBytes('0x60006000fd'));
  const before=await balance(payer); const attempt=await pay(); revert(attempt);
  assert.deepEqual(attempt.logs??[],[]); assert.equal(await balance(payer),before); assert.equal(await balance(address),0n);
  assert.deepEqual((await state()).slice(2),[0n,1n,1n,0n]);
});
