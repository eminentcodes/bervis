import 'server-only';
import { get } from 'node:https';

const DIANA_LCD = 'https://api-testnet.qore.host';

export function dianaGet(path: string): Promise<Response> {
  if (!path.startsWith('/cosmos/')) throw new Error('Unexpected Diana API path.');
  return new Promise((resolve, reject) => {
    const request = get(`${DIANA_LCD}${path}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) }, incoming => {
      const status = incoming.statusCode ?? 502;
      if (status < 200 || status >= 300) {
        incoming.resume();
        resolve(new Response(null, { status }));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      incoming.on('error', reject);
      incoming.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 16 * 1024 * 1024) { request.destroy(new Error('Diana response exceeded the read limit.')); return; }
        chunks.push(chunk);
      });
      incoming.on('end', () => resolve(new Response(Buffer.concat(chunks).toString('utf8'), { status, headers: { 'Content-Type': 'application/json' } })));
    });
    request.on('error', reject);
  });
}
