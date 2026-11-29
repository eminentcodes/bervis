import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createEVM } from '@ethereumjs/evm';
import { bytesToHex, createAddressFromString, hexToBytes } from '@ethereumjs/util';

const artifact = JSON.parse(await readFile(new URL('../src/generated/invoice-registry.json', import.meta.url), 'utf8'));
const publisher = createAddressFromString(`0x${'11'.repeat(20)}`);
const other = createAddressFromString(`0x${'22'.repeat(20)}`);
const digest = 'ab'.repeat(32);
const revision = 'cd'.repeat(32);
const zero = '00'.repeat(32);
const recordedTopic = '0x78574ad8bca71d459fb7c8e00e1e661d19e3f7c45fd7f06a58f7738397373882';
const addressWord = address => address.toString().slice(2).padStart(64, '0');

async function setup() {
  const evm = await createEVM();
  evm.common.setHardfork('paris');
  const execute = (block, options) => evm.runCall({ block: { header: { number: BigInt(block) } }, caller: publisher, ...options });
  const deployment = await execute(9, { data: hexToBytes(artifact.creation) });
  assert.equal(deployment.execResult.exceptionError, undefined);
  const address = deployment.createdAddress;
  assert.ok(address);
  assert.equal(bytesToHex(await evm.stateManager.getCode(address)), artifact.runtime);
  const call = (block, data, options = {}) => execute(block, { to: address, data: hexToBytes(data), ...options }).then(result => result.execResult);
  const record = (block, fingerprint, caller = publisher, options = {}) => call(block, `0x${artifact.selectors['record(bytes32)']}${fingerprint}`, { caller, ...options });
  async function firstSeen(block, who, fingerprint) {
    const result = await call(block, `0x${artifact.selectors['firstSeen(address,bytes32)']}${addressWord(who)}${fingerprint}`, { isStatic: true });
    assert.equal(result.exceptionError, undefined);
    return BigInt(bytesToHex(result.returnValue));
  }
  return { address, call, execute, firstSeen, record };
}

function expectRevert(result, data = '0x') {
  assert.equal(result.exceptionError?.error, 'revert');
  assert.equal(bytesToHex(result.returnValue), data);
  assert.deepEqual(result.logs ?? [], []);
}

test('compiled registry records the first block and emits the publisher and digest', async () => {
  const { address, firstSeen, record } = await setup();
  assert.equal(await firstSeen(10, publisher, digest), 0n);
  const result = await record(11, digest);
  assert.equal(result.exceptionError, undefined);
  assert.equal(result.logs.length, 1);
  const [[emitter, topics, data]] = result.logs;
  assert.equal(bytesToHex(emitter), address.toString());
  assert.deepEqual(topics.map(topic => bytesToHex(topic)), [recordedTopic, `0x${addressWord(publisher)}`, `0x${digest}`]);
  assert.equal(data.length, 0);
  expectRevert(await record(12, digest), '0x103b4afe');
  assert.equal(await firstSeen(12, publisher, digest), 11n);
});

test('publisher and revision have independent records; empty digest is rejected', async () => {
  const { firstSeen, record } = await setup();
  expectRevert(await record(10, zero), '0x73ca6097');
  assert.equal(await firstSeen(10, publisher, zero), 0n);
  assert.equal((await record(11, digest)).exceptionError, undefined);
  assert.equal(await firstSeen(11, other, digest), 0n);
  assert.equal((await record(12, digest, other)).exceptionError, undefined);
  assert.equal((await record(13, revision)).exceptionError, undefined);
  assert.equal(await firstSeen(14, publisher, digest), 11n);
  assert.equal(await firstSeen(14, other, digest), 12n);
  assert.equal(await firstSeen(14, publisher, revision), 13n);
  assert.equal(await firstSeen(14, other, revision), 0n);
});

test('ordinary transfers, value-bearing deployments and payable record attempts revert', async () => {
  const { call, execute, firstSeen, record } = await setup();
  const fundedCall = { value: 1n, skipBalance: true };
  expectRevert((await execute(10, { data: hexToBytes(artifact.creation), ...fundedCall })).execResult);
  expectRevert(await call(11, '0x', fundedCall));
  expectRevert(await record(12, digest, publisher, fundedCall));
  assert.equal(await firstSeen(12, publisher, digest), 0n);
});

test('interleaved publishers retain their own first block after same-block and later repeats', async () => {
  const { record, firstSeen } = await setup();
  const publishers = [publisher, other, ...['33', '44'].map(pair => createAddressFromString(`0x${pair.repeat(20)}`))];
  const fingerprints = ['00'.repeat(31) + '01', '01' + '00'.repeat(31), 'ff'.repeat(32), 'ff'.repeat(31) + 'fe'];
  const expected = [];
  for (const [round, caller] of publishers.entries()) {
    for (const [offset, fingerprint] of fingerprints.entries()) {
      expected.push({ caller, fingerprint, block: 10 + ((round + offset) % 3) });
    }
  }
  expected.sort((first, second) => first.block - second.block);
  for (const { caller, fingerprint, block } of expected) {
    assert.equal(await firstSeen(block, caller, fingerprint), 0n);
    assert.equal((await record(block, fingerprint, caller)).exceptionError, undefined);
    expectRevert(await record(block, fingerprint, caller), '0x103b4afe');
  }
  for (const { caller, fingerprint, block } of expected.reverse()) {
    expectRevert(await record(40, fingerprint, caller), '0x103b4afe');
    assert.equal(await firstSeen(40, caller, fingerprint), BigInt(block));
  }
});
