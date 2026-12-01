import artifact from '../../../../src/generated/bervis-invoices.json';
import { attestDeployment, DeploymentMismatch, evmHash, type Rpc } from '../../../../src/registry';

const readDiana: Rpc = async (method, params) => {
  const response = await fetch('https://evm-testnet.qore.host', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), cache: 'no-store', signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error('Diana RPC unavailable.');
  const reply = await response.json();
  if (reply.error || !Object.hasOwn(reply, 'result')) throw new Error('No valid response from Diana.');
  return reply.result;
};

export async function GET(_request: Request, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  if (!evmHash.test(hash)) return Response.json({ error: 'Invalid deployment transaction ID.' }, { status: 400 });
  try {
    const proof = await attestDeployment(readDiana, hash, artifact);
    return proof ? Response.json(proof) : Response.json({ pending: true }, { status: 202 });
  } catch (error) {
    if (error instanceof DeploymentMismatch) return Response.json({ error: error.message }, { status: 422 });
    return Response.json({ error: 'Diana could not return deployment evidence.' }, { status: 502 });
  }
}
