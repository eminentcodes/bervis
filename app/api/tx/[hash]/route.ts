import { dianaGet } from '../../../../src/diana-server';

export const maxDuration = 20;

export async function GET(_request: Request, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  if (!/^[0-9a-f]{64}$/i.test(hash)) return Response.json({ error: 'Invalid transaction ID.' }, { status: 400 });
  try {
    const upstream = await dianaGet(`/cosmos/tx/v1beta1/txs/${hash.toUpperCase()}`);
    if (upstream.status === 404) return Response.json({ error: 'Transaction not found on Diana.' }, { status: 404 });
    if (upstream.ok) return Response.json(await upstream.json(), { headers: { 'Cache-Control': 'no-store' } });
  } catch {}
  return Response.json({ error: 'Diana readback is unavailable.' }, { status: 502 });
}
