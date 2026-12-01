import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { bech32 } from '@scure/base';
import { broadcast, connectWallet, rememberWallet, remembersWallet, restoreWallet } from '../src/wallet.ts';
import { CHAIN_ID, MSG_SEND } from '../src/protocol.ts';
import { watchWallet } from '../src/wallet-discovery.ts';
import { setTimeout as delay } from 'node:timers/promises';

const payer = bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(4)));
const treasury = bech32.encode('qor', bech32.toWords(new Uint8Array(20).fill(5)));
const transfer = { from: payer, to: treasury, amount: '1', memo: `qp:v1:direct:${'ab'.repeat(32)}` };

test('remembering a connection stores only opt-in and disconnect clears it', context => {
  const storage = new Map();
  globalThis.window = { localStorage: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage), removeItem: storage.delete.bind(storage) } };
  context.after(() => { delete globalThis.window; });
  assert.equal(remembersWallet(), false);
  rememberWallet(true);
  assert.deepEqual([...storage.values()], ['1']);
  assert.equal(remembersWallet(), true);
  rememberWallet(false);
  assert.equal(remembersWallet(), false);
});

test('restore reads the active authorized account without connecting or signing', async context => {
  const native = {
    enable: assert.fail, getKey: assert.fail, signDirect: assert.fail, signAndBroadcast: assert.fail,
    listAccounts: async () => ({ activeIndex: 3, accounts: [{ index: 0, address: treasury }, { index: 3, address: payer }] }),
  };
  globalThis.window = Object.assign(new EventTarget(), { qorex: { native } });
  context.after(() => { delete globalThis.window; });
  assert.equal(await restoreWallet(), payer);
  native.listAccounts = async () => { throw new Error('Site not connected'); };
  await assert.rejects(restoreWallet(), /Site not connected/);
});

test('a late-injected Native wallet is detected without requesting account access', async context => {
  const browser = new EventTarget();
  globalThis.window = browser;
  context.after(() => { delete globalThis.window; });
  const states = [];
  const stop = watchWallet(state => states.push(state), 500);
  context.after(stop);
  browser.qorex = { native: { getKey: assert.fail, enable: assert.fail, signDirect: assert.fail, signAndBroadcast: assert.fail } };
  await delay(180);
  assert.deepEqual(states, ['checking','ready']);
});

test('distinguishes no provider, another extension, an EVM-only QoreX and an outdated Native provider', context => {
  for (const [injected, expected] of [[{},'missing'],[{ethereum:{}},'missing'],[{ethereum:{request:assert.fail}},'other'],[{qorex:{evm:{request:assert.fail}}},'evm'],[{qorex:{native:{getKey:assert.fail, signDirect:assert.fail}}},'update']]) {
    globalThis.window = Object.assign(new EventTarget(),injected);
    const states = [];
    const stop = watchWallet(state => states.push(state), 0);
    stop();
    assert.deepEqual(states,[expected]);
  }
  context.after(() => { delete globalThis.window; });
});

test('names a separately announced wallet without mistaking it for the Native signer', context => {
  const browser = new EventTarget();
  globalThis.window = browser;
  context.after(() => { delete globalThis.window; });
  browser.addEventListener('eip6963:requestProvider', () => browser.dispatchEvent(new CustomEvent('eip6963:announceProvider', {detail:{info:{name:'Other Wallet',rdns:'example.other'},provider:{request:assert.fail}}})));
  let detection;
  const stop = watchWallet((state,names) => { detection = [state,names]; }, 0);
  stop();
  assert.deepEqual(detection,['other',['Other Wallet']]);
});

test('QoreX adapter requires the selected Diana signer and passes a Native MsgSend to QoreX', async context => {
  const calls = [];
  const native = {
    async enable(chain) { assert.equal(chain, CHAIN_ID); },
    async getKey(chain) { assert.equal(chain, CHAIN_ID); return { bech32Address: payer }; },
    async signDirect() { assert.fail('The app must request hybrid signing, not signDirect.'); },
    async signAndBroadcast(request) { calls.push(request); return { code: 0, txHash: 'ab'.repeat(32) }; },
  };
  globalThis.window = Object.assign(new EventTarget(), { qorex: { native } });
  context.after(() => { delete globalThis.window; });
  assert.equal(await connectWallet(), payer);
  await assert.rejects(broadcast({ ...transfer, from: treasury }), /assigned/);
  assert.equal(calls.length, 0);
  assert.equal(await broadcast(transfer), 'AB'.repeat(32));
  const payload = calls[0];
  assert.equal(payload.chainId, CHAIN_ID);
  assert.equal(payload.memo, transfer.memo);
  assert.equal(payload.messages[0].typeUrl, MSG_SEND);
  const addressBytes = [...Buffer.from(payer)];
  assert.deepEqual(payload.messages[0].value, [10, addressBytes.length, ...addressBytes, 18, treasury.length, ...Buffer.from(treasury), 26, 9, 10, 4, ...Buffer.from('uqor'), 18, 1, 49]);
  native.signAndBroadcast = async () => ({ code: 5, txHash: 'cd'.repeat(32) });
  await assert.rejects(broadcast(transfer), /code 5/);
  native.signAndBroadcast = async () => { throw new Error('User rejected payment'); };
  await assert.rejects(broadcast(transfer), /rejected/);
  native.enable = async () => { throw new Error('User rejected request'); };
  await assert.rejects(connectWallet(), /rejected/);
});
