import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { attestDeployment, DIANA_EVM, sendOnDiana } from '../src/registry.ts';

const artifact = JSON.parse(await readFile(new URL('../src/generated/invoice-registry.json', import.meta.url), 'utf8'));
const hash = `0x${'ab'.repeat(32)}`;
const address = `0x${'cd'.repeat(20)}`;
const from = `0x${'ef'.repeat(20)}`;
const blockHash = `0x${'11'.repeat(32)}`;
const receipt = { blockHash, contractAddress: address, transactionHash: hash, status: '0x1', to: null, from, blockNumber: '0x7d' };
const tx = { hash, blockHash, blockNumber: receipt.blockNumber, input: artifact.creation, from, to: null };
const responses = { eth_chainId: DIANA_EVM, eth_getTransactionReceipt: receipt, eth_getTransactionByHash: tx, eth_getCode: artifact.runtime };
const rpc = overrides => async method => ({ ...responses, ...overrides })[method];

test('deployment evidence requires matching creation and runtime on Diana', async () => {
  const result = await attestDeployment(rpc({}), hash, artifact);
  assert.deepEqual(result, { chainId: 9800, address, deployer: from, transaction: hash, block: '125' });
  assert.equal(await attestDeployment(rpc({ eth_getTransactionReceipt: null }), hash, artifact), null);
  for (const overrides of [{ eth_chainId:'0x2649' }, { eth_getCode:'0x' }, { eth_getTransactionReceipt:{...receipt,status:'0x0'} }, { eth_getTransactionByHash:{...tx,input:'0x12'} }]) {
    await assert.rejects(attestDeployment(rpc(overrides),hash,artifact));
  }
});

test('does not certify mismatched or unmined transaction evidence', async () => {
  for (const changes of [{hash: blockHash}, {blockHash: hash}, {blockHash: null}, {blockNumber: '0x7e'}]) {
    await assert.rejects(attestDeployment(rpc({eth_getTransactionByHash: {...tx, ...changes}}), hash, artifact), /inconsistent/);
  }
});

test('creation asks QoreX for a zero-value transaction only on funded Diana', async () => {
  let sends = 0;
  const wallet = (chain, balance, changed = false) => {
    let checks = 0;
    return async (method, params) => {
      if (method === 'eth_chainId') return changed && ++checks > 1 ? '0x2649' : chain;
      if (method === 'eth_requestAccounts') return [from];
      if (method === 'eth_getBalance') return balance;
      assert.equal(method, 'eth_sendTransaction'); sends++;
      assert.deepEqual(params,[{chainId:DIANA_EVM,from,value:'0x0',data:artifact.creation}]); return hash;
    };
  };
  await assert.rejects(sendOnDiana(wallet('0x2649','0x1'),artifact.creation));
  await assert.rejects(sendOnDiana(wallet(DIANA_EVM,'0x0'),artifact.creation));
  await assert.rejects(sendOnDiana(wallet(DIANA_EVM,'0x1',true),artifact.creation));
  assert.equal(sends,0);
  assert.equal(await sendOnDiana(wallet(DIANA_EVM,'0xff'),artifact.creation),hash);
  assert.equal(sends,1);
});
