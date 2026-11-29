import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const artifact = JSON.parse(await readFile(new URL(process.argv.includes('--ledger') ? '../src/generated/bervis-invoices.json' : '../src/generated/invoice-registry.json', import.meta.url), 'utf8'));
async function read(method, params) {
  const response = await fetch('https://evm-testnet.qore.host', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Diana RPC HTTP ${response.status}`);
  const result = await response.json();
  if (result.error) throw new Error(result.error.message);
  return result.result;
}
assert.equal(await read('eth_chainId', []), '0x2648');
const block = await read('eth_blockNumber', []);
const code = await read('eth_call', [{ data: artifact.creation }, block]);
assert.equal(code, artifact.runtime);
console.log(`Diana EVM 9800, block ${BigInt(block)}: simulated creation returned the exact compiled runtime. No transaction was submitted.`);
