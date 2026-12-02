import { dianaGet } from '../../../src/diana-server';
import { findShare, reportShareStoreError, saveVerifiedShare } from '../../../src/share-store';
import { verifyShare } from '../../../src/share-verify';

export const maxDuration = 40;

class ReadUnavailable extends Error {}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && URL.parse(origin)?.host !== request.headers.get('host')) return new Response(null, { status: 403 });
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return new Response(null, { status: 415 });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const chunks: Uint8Array[] = [];
  let length = 0;
  let verified;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.length;
      if (length > 8192) { await reader.cancel(); return new Response(null, { status: 413 }); }
      chunks.push(next.value);
    }
    verified = await verifyShare(JSON.parse(Buffer.concat(chunks).toString('utf8')), async hash => {
      const response = await dianaGet(`/cosmos/tx/v1beta1/txs/${hash}`).catch(() => { throw new ReadUnavailable(); });
      if (!response.ok) throw new ReadUnavailable();
      return response.json();
    });
  } catch (error) {
    return Response.json({ error: error instanceof ReadUnavailable ? 'Diana could not confirm the transaction yet. Try the link again later; do not pay again.' : 'The invoice or payment does not match its signed transaction.' }, { status: error instanceof ReadUnavailable ? 503 : 422 });
  }
  try { return Response.json({ path: `/i/${await saveVerifiedShare(verified)}` }, { headers: { 'Cache-Control': 'no-store' } }); }
  catch (error) {
    reportShareStoreError('save', error);
    return Response.json({ error: 'Could not save the short link. Your signed invoice is still valid.' }, { status: 503 });
  }
}

export async function GET(request: Request) {
  try {
    const record = await findShare(new URL(request.url).searchParams.get('token') ?? '');
    if (!record) return new Response(null, { status: 404 });
    return Response.json({ issuance: record.issuance, payment: record.payment ?? null, record }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    reportShareStoreError('read', error);
    return new Response(null, { status: 503 });
  }
}
