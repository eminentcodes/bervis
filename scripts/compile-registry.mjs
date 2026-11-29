import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import solc from 'solc';

for (const [name, filename] of [['InvoiceRegistry', 'invoice-registry.json'], ['BervisInvoices', 'bervis-invoices.json']]) {
  const source = await readFile(new URL(`../contracts/${name}.sol`, import.meta.url), 'utf8');
  const input = {
    language: 'Solidity', sources: { [`${name}.sol`]: { content: source } },
    settings: { evmVersion: 'paris', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'evm.methodIdentifiers'] } } },
  };
  const result = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (result.errors ?? []).filter(entry => entry.severity === 'error');
  if (errors.length) throw new Error(errors.map(entry => entry.formattedMessage).join('\n'));
  const { abi, evm } = result.contracts[`${name}.sol`][name];
  const artifact = { compiler: solc.version(), abi, creation: `0x${evm.bytecode.object}`, runtime: `0x${evm.deployedBytecode.object}`, selectors: evm.methodIdentifiers };
  const directory = new URL('../src/generated/', import.meta.url);
  const path = new URL(filename, directory);
  if (process.argv.includes('--check')) {
    assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), artifact, 'Registry artifact differs from the compiled source. Run npm run registry:compile and review the change.');
  } else {
    await mkdir(directory, { recursive: true });
    await writeFile(path, `${JSON.stringify(artifact, null, 2)}\n`);
  }
  console.log(`Compiled ${name} with ${artifact.compiler} (${evm.deployedBytecode.object.length / 2} runtime bytes).`);
}
