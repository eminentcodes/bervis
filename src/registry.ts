export const DIANA_EVM = '0x2648';
export const evmHash = /^0x[0-9a-f]{64}$/i;
export const evmAddress = /^0x[0-9a-f]{40}$/i;
export type Rpc = (method: string, params: unknown[]) => Promise<unknown>;
export type RegistryProof = { chainId: 9800; address: string; deployer: string; transaction: string; block: string };
export class DeploymentMismatch extends Error {}

function fields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
}

export async function attestDeployment(rpc: Rpc, hash: string, artifact: { creation: string; runtime: string }): Promise<RegistryProof | null> {
  if (!evmHash.test(hash)) throw new Error('Enter the full EVM deployment transaction ID (0x and 64 hex digits).');
  if (await rpc('eth_chainId', []) !== DIANA_EVM) throw new Error('The RPC is not Diana testnet.');
  const raw = await rpc('eth_getTransactionReceipt', [hash]);
  if (raw === null) return null;
  const receipt = fields(raw);
  const address = String(receipt.contractAddress);
  const deployer = String(receipt.from);
  if (String(receipt.transactionHash).toLowerCase() !== hash.toLowerCase() || receipt.status !== '0x1' || receipt.to !== null || !evmAddress.test(address) || !evmAddress.test(deployer) || !/^0x[1-9a-f][0-9a-f]*$/i.test(String(receipt.blockNumber))) throw new DeploymentMismatch('Not a successful contract creation on Diana.');
  const [rawTx, code] = await Promise.all([rpc('eth_getTransactionByHash', [hash]), rpc('eth_getCode', [address, 'latest'])]);
  const tx = fields(rawTx);
  if (String(tx.hash).toLowerCase() !== hash.toLowerCase() || !evmHash.test(String(receipt.blockHash)) || String(tx.blockHash).toLowerCase() !== String(receipt.blockHash).toLowerCase() || String(tx.blockNumber).toLowerCase() !== String(receipt.blockNumber).toLowerCase()) throw new Error('Diana returned inconsistent transaction and receipt details. Check this ID again.');
  if (tx.to !== null || String(tx.from).toLowerCase() !== deployer.toLowerCase() || String(tx.input).toLowerCase() !== artifact.creation || String(code).toLowerCase() !== artifact.runtime) throw new DeploymentMismatch('The deployed bytecode does not match this contract build.');
  return { chainId: 9800, address, deployer, transaction: hash.toLowerCase(), block: BigInt(String(receipt.blockNumber)).toString() };
}

export async function sendOnDiana(rpc: Rpc, data: string, to?: string): Promise<string> {
  if (await rpc('eth_chainId', []) !== DIANA_EVM) throw new Error('Select Diana EVM testnet (chain ID 9800) in QoreX. No transaction was sent.');
  const accounts = await rpc('eth_requestAccounts', []);
  const from = Array.isArray(accounts) ? String(accounts[0]) : '';
  if (!evmAddress.test(from)) throw new Error('Unlock a QoreX EVM account and allow this site.');
  if (BigInt(String(await rpc('eth_getBalance', [from, 'latest']))) === 0n) throw new Error(`Fund ${from} with Diana test QOR for gas first.`);
  if (await rpc('eth_chainId', []) !== DIANA_EVM) throw new Error('The network changed. No transaction was sent.');
  const hash = String(await rpc('eth_sendTransaction', [{ chainId: DIANA_EVM, from, ...(to ? { to } : {}), value: '0x0', data }]));
  if (!evmHash.test(hash)) throw new Error('No transaction ID was returned. Check QoreX activity before trying again.');
  return hash;
}
