import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import solc from 'solc';

const source = await readFile(new URL('../contracts/InvoiceRegistry.sol', import.meta.url), 'utf8');
const input = {
  language: 'Solidity', sources: { 'InvoiceRegistry.sol': { content: source } },
  settings: { evmVersion: 'paris', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'evm.methodIdentifiers'] } } },
};
const result = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = (result.errors ?? []).filter(entry => entry.severity === 'error');
if (errors.length) throw new Error(errors.map(entry => entry.formattedMessage).join('\n'));
const { abi, evm } = result.contracts['InvoiceRegistry.sol'].InvoiceRegistry;
const artifact = { compiler: solc.version(), abi, creation: `0x${evm.bytecode.object}`, runtime: `0x${evm.deployedBytecode.object}`, selectors: evm.methodIdentifiers };
const directory = new URL('../src/generated/', import.meta.url);
const path = new URL('invoice-registry.json', directory);
if (process.argv.includes('--check')) {
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), artifact, 'Registry artifact differs from the compiled source. Run npm run registry:compile and review the change.');
} else {
  await mkdir(directory, { recursive: true });
  await writeFile(path, `${JSON.stringify(artifact, null, 2)}\n`);
}
console.log(`Compiled InvoiceRegistry with ${artifact.compiler} (${evm.deployedBytecode.object.length / 2} runtime bytes).`);
